import { describe, it, expect } from 'vitest';
import { User, UserRole, RolePermission, UserPermission } from '../types';
import {
  canModifyUserPermissions,
  DEFAULT_ROLE_PERMISSIONS,
  getDefaultRouteForRole,
  getUserSupplierIds,
  isUserPendingApproval,
  resolveEffectivePermission,
} from './permissions';
import { computeFieldDiff } from './auditLogger';

const makeUser = (overrides: Partial<User>): User => ({
  id: 'user-1',
  name: 'Teste',
  email: 'teste@brn.com',
  role: UserRole.OPERADOR,
  active: true,
  ...overrides,
});

describe('permissions RBAC engine', () => {
  it('garante que por padrao apenas Administrador pode excluir registros', () => {
    const nonAdminRoles = [
      UserRole.OPERADOR,
      UserRole.DIRETOR,
      UserRole.TECNICO_GEE,
      UserRole.CLIENTE,
      UserRole.FORNECEDOR,
    ];

    for (const role of nonAdminRoles) {
      const entriesPerm = resolveEffectivePermission(makeUser({ role }), 'entries', DEFAULT_ROLE_PERMISSIONS);
      const reportsPerm = resolveEffectivePermission(makeUser({ role }), 'reports', DEFAULT_ROLE_PERMISSIONS);
      expect(entriesPerm.canDelete).toBe(false);
      expect(reportsPerm.canDelete).toBe(false);
    }

    const adminPerm = resolveEffectivePermission(makeUser({ role: UserRole.ADMIN }), 'entries', DEFAULT_ROLE_PERMISSIONS);
    expect(adminPerm.canDelete).toBe(true);
    expect(adminPerm.canSuspend).toBe(true);
  });

  it('permite Operador e Diretor criarem, editarem e suspenderem sem excluir', () => {
    for (const role of [UserRole.OPERADOR, UserRole.DIRETOR]) {
      const perm = resolveEffectivePermission(makeUser({ role }), 'entries', DEFAULT_ROLE_PERMISSIONS);
      expect(perm).toEqual({
        canView: true,
        canCreate: true,
        canEdit: true,
        canSuspend: true,
        canDelete: false,
      });
    }
  });

  it('restringe Fornecedor estritamente a visualizar lancamentos e prestacoes', () => {
    const supplierUser = makeUser({ role: UserRole.FORNECEDOR, supplierId: 'sup-1' });
    expect(resolveEffectivePermission(supplierUser, 'entries', DEFAULT_ROLE_PERMISSIONS)).toEqual({
      canView: true,
      canCreate: false,
      canEdit: false,
      canSuspend: false,
      canDelete: false,
    });
    expect(resolveEffectivePermission(supplierUser, 'reports', DEFAULT_ROLE_PERMISSIONS)).toEqual({
      canView: true,
      canCreate: false,
      canEdit: false,
      canSuspend: false,
      canDelete: false,
    });
    expect(resolveEffectivePermission(supplierUser, 'reconciliation', DEFAULT_ROLE_PERMISSIONS).canView).toBe(false);
    expect(resolveEffectivePermission(supplierUser, 'planning', DEFAULT_ROLE_PERMISSIONS).canView).toBe(false);
    expect(resolveEffectivePermission(supplierUser, 'fechamento', DEFAULT_ROLE_PERMISSIONS).canView).toBe(false);
    expect(resolveEffectivePermission(supplierUser, 'schools', DEFAULT_ROLE_PERMISSIONS).canView).toBe(false);
    expect(resolveEffectivePermission(supplierUser, 'users', DEFAULT_ROLE_PERMISSIONS).canView).toBe(false);
    expect(getDefaultRouteForRole(UserRole.FORNECEDOR)).toBe('/portal-fornecedor');
  });

  it('aplica sobrescrita individual de usuario (user_permissions) sobre permissao do cargo', () => {
    const opUser = makeUser({ id: 'op-42', role: UserRole.OPERADOR });
    const overrides: UserPermission[] = [
      {
        user_id: 'op-42',
        resource: 'entries',
        can_view: null,
        can_create: null,
        can_edit: false, // revoke edit
        can_suspend: null,
        can_delete: true, // grant delete individually
      },
    ];

    const effective = resolveEffectivePermission(opUser, 'entries', DEFAULT_ROLE_PERMISSIONS, overrides);
    expect(effective.canView).toBe(true); // inherited
    expect(effective.canCreate).toBe(true); // inherited
    expect(effective.canEdit).toBe(false); // overridden
    expect(effective.canSuspend).toBe(true); // inherited
    expect(effective.canDelete).toBe(true); // overridden
  });

  it('bloqueia alteracao de permissoes do proprio ADM logado e de nao-ADMs', () => {
    const admin = makeUser({ id: 'adm-1', role: UserRole.ADMIN });
    const operator = makeUser({ id: 'op-1', role: UserRole.OPERADOR });

    expect(canModifyUserPermissions(admin, 'adm-1')).toBe(false);
    expect(canModifyUserPermissions(admin, 'op-1')).toBe(true);
    expect(canModifyUserPermissions(operator, 'op-2')).toBe(false);
  });

  it('retém usuarios pendentes sem vinculo (Escola, GEE ou Fornecedor) na aprovacao', () => {
    expect(isUserPendingApproval(makeUser({ role: UserRole.FORNECEDOR, supplierId: undefined, assignedSuppliers: [] }))).toBe(true);
    expect(isUserPendingApproval(makeUser({ role: UserRole.FORNECEDOR, supplierId: 'sup-99' }))).toBe(false);
    expect(isUserPendingApproval(makeUser({ role: UserRole.FORNECEDOR, supplierId: undefined, assignedSuppliers: ['sup-1', 'sup-2'] }))).toBe(false);
    expect(getUserSupplierIds(makeUser({ role: UserRole.FORNECEDOR, supplierId: 'sup-1', assignedSuppliers: ['sup-1', 'sup-2'] }))).toEqual(['sup-1', 'sup-2']);
    expect(isUserPendingApproval(makeUser({ role: UserRole.CLIENTE, schoolId: undefined }))).toBe(true);
    expect(isUserPendingApproval(makeUser({ role: UserRole.CLIENTE, schoolId: 'sch-1' }))).toBe(false);
    expect(isUserPendingApproval(makeUser({ role: UserRole.TECNICO_GEE, assignedSchools: [] }))).toBe(true);
    expect(isUserPendingApproval(makeUser({ role: UserRole.TECNICO_GEE, assignedSchools: ['sch-1'] }))).toBe(false);
    expect(isUserPendingApproval(makeUser({ role: UserRole.OPERADOR, active: false }))).toBe(true);
    expect(isUserPendingApproval(makeUser({ role: UserRole.OPERADOR, active: true }))).toBe(false);
  });

  it('Administrador sempre mantem acesso total mesmo se houver role_permissions restritiva', () => {
    const restrictiveRole: RolePermission[] = [
      {
        role: UserRole.ADMIN,
        resource: 'entries',
        can_view: false,
        can_create: false,
        can_edit: false,
        can_suspend: false,
        can_delete: false,
      },
    ];
    const perm = resolveEffectivePermission(makeUser({ role: UserRole.ADMIN }), 'entries', restrictiveRole);
    expect(perm.canView).toBe(true);
    expect(perm.canDelete).toBe(true);
  });

  it('computeFieldDiff gera diff exato entre valores antigos e novos', () => {
    const diff = computeFieldDiff(
      { description: 'Antiga', value: 100, status: 'Pendente' },
      { description: 'Nova', value: 100, status: 'Pago' },
      ['description', 'value', 'status']
    );
    expect(diff).toEqual({
      description: { old: 'Antiga', new: 'Nova' },
      status: { old: 'Pendente', new: 'Pago' },
    });
    expect(computeFieldDiff({ a: 1 }, { a: 1 }, ['a'])).toBeNull();
  });
});
