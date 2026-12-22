import { Permission, PermissionResource, RolePermission, User, UserPermission, UserRole } from '../types';

export interface PermissionResourceMeta {
  key: PermissionResource;
  label: string;
  description: string;
}

export const PERMISSION_RESOURCES: PermissionResourceMeta[] = [
  { key: 'entries', label: 'Lançamentos', description: 'Movimentação financeira e saldos reprogramados' },
  { key: 'reports', label: 'Prestação de Contas', description: 'Processos, cotações, documentos e contratos' },
  { key: 'reconciliation', label: 'Conciliação Bancária', description: 'Extratos OFX/PDF e vínculo de movimentações' },
  { key: 'vault', label: 'Cofre Docs', description: 'Repositório digital de documentos das escolas' },
  { key: 'fechamento', label: 'Fechamento Semestral', description: 'Consolidação, encerramento e documentos SEDUC/FNDE' },
  { key: 'planning', label: 'Planejamento Anual', description: 'Previsão de créditos, destinação de recursos e previsto × realizado' },
  { key: 'schools', label: 'Escolas', description: 'Cadastro de unidades escolares e dados do conselho' },
  { key: 'suppliers', label: 'Fornecedores', description: 'Cadastro de empresas, carimbos e representantes' },
  { key: 'settings', label: 'Configurações', description: 'Parâmetros do sistema, rubricas, contas e modelos' },
  { key: 'users', label: 'Usuários', description: 'Gestão de colaboradores, aprovações e permissões' },
];

export const ROLE_METADATA: Record<UserRole, { label: string; description: string; linkType: 'none' | 'school' | 'gee' | 'supplier' }> = {
  [UserRole.ADMIN]: {
    label: 'Administrador',
    description: 'Controle total do sistema, exclusões definitivas, permissões e auditoria.',
    linkType: 'none',
  },
  [UserRole.OPERADOR]: {
    label: 'Operador',
    description: 'Operação multi-escola: cria, edita e suspende registros (sem exclusão definitiva por padrão).',
    linkType: 'none',
  },
  [UserRole.DIRETOR]: {
    label: 'Diretor',
    description: 'Gestão da própria escola: cria, edita e suspende lançamentos e prestações da unidade.',
    linkType: 'school',
  },
  [UserRole.TECNICO_GEE]: {
    label: 'Técnico GEE',
    description: 'Acompanhamento em modo consulta das escolas vinculadas à regional (GEE).',
    linkType: 'gee',
  },
  [UserRole.CLIENTE]: {
    label: 'Cliente',
    description: 'Acompanhamento em modo consulta da própria escola e Faturamento BRN.',
    linkType: 'school',
  },
  [UserRole.FORNECEDOR]: {
    label: 'Fornecedor',
    description: 'Acesso exclusivo aos próprios lançamentos e prestações (somente visualizar, baixar e imprimir).',
    linkType: 'supplier',
  },
};

export const DEFAULT_ROLE_PERMISSIONS: RolePermission[] = [
  // Administrador
  ...PERMISSION_RESOURCES.map(r => ({
    role: UserRole.ADMIN,
    resource: r.key,
    can_view: true,
    can_create: true,
    can_edit: true,
    can_suspend: true,
    can_delete: true,
  })),
  // Operador
  { role: UserRole.OPERADOR, resource: 'entries', can_view: true, can_create: true, can_edit: true, can_suspend: true, can_delete: false },
  { role: UserRole.OPERADOR, resource: 'reports', can_view: true, can_create: true, can_edit: true, can_suspend: true, can_delete: false },
  { role: UserRole.OPERADOR, resource: 'reconciliation', can_view: true, can_create: true, can_edit: true, can_suspend: true, can_delete: false },
  { role: UserRole.OPERADOR, resource: 'vault', can_view: true, can_create: true, can_edit: true, can_suspend: true, can_delete: false },
  { role: UserRole.OPERADOR, resource: 'fechamento', can_view: true, can_create: true, can_edit: true, can_suspend: true, can_delete: false },
  { role: UserRole.OPERADOR, resource: 'planning', can_view: true, can_create: true, can_edit: true, can_suspend: true, can_delete: false },
  { role: UserRole.OPERADOR, resource: 'schools', can_view: true, can_create: true, can_edit: true, can_suspend: true, can_delete: false },
  { role: UserRole.OPERADOR, resource: 'suppliers', can_view: true, can_create: true, can_edit: true, can_suspend: true, can_delete: false },
  { role: UserRole.OPERADOR, resource: 'settings', can_view: true, can_create: true, can_edit: true, can_suspend: true, can_delete: false },
  { role: UserRole.OPERADOR, resource: 'users', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  // Diretor
  { role: UserRole.DIRETOR, resource: 'entries', can_view: true, can_create: true, can_edit: true, can_suspend: true, can_delete: false },
  { role: UserRole.DIRETOR, resource: 'reports', can_view: true, can_create: true, can_edit: true, can_suspend: true, can_delete: false },
  { role: UserRole.DIRETOR, resource: 'reconciliation', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.DIRETOR, resource: 'vault', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.DIRETOR, resource: 'fechamento', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.DIRETOR, resource: 'planning', can_view: true, can_create: true, can_edit: true, can_suspend: true, can_delete: false },
  { role: UserRole.DIRETOR, resource: 'schools', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.DIRETOR, resource: 'suppliers', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.DIRETOR, resource: 'settings', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.DIRETOR, resource: 'users', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  // Técnico GEE
  { role: UserRole.TECNICO_GEE, resource: 'entries', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.TECNICO_GEE, resource: 'reports', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.TECNICO_GEE, resource: 'reconciliation', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.TECNICO_GEE, resource: 'vault', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.TECNICO_GEE, resource: 'fechamento', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.TECNICO_GEE, resource: 'planning', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.TECNICO_GEE, resource: 'schools', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.TECNICO_GEE, resource: 'suppliers', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.TECNICO_GEE, resource: 'settings', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.TECNICO_GEE, resource: 'users', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  // Cliente
  { role: UserRole.CLIENTE, resource: 'entries', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.CLIENTE, resource: 'reports', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.CLIENTE, resource: 'reconciliation', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.CLIENTE, resource: 'vault', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.CLIENTE, resource: 'fechamento', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.CLIENTE, resource: 'planning', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.CLIENTE, resource: 'schools', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.CLIENTE, resource: 'suppliers', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.CLIENTE, resource: 'settings', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.CLIENTE, resource: 'users', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  // Fornecedor
  { role: UserRole.FORNECEDOR, resource: 'entries', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.FORNECEDOR, resource: 'reports', can_view: true, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.FORNECEDOR, resource: 'reconciliation', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.FORNECEDOR, resource: 'vault', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.FORNECEDOR, resource: 'fechamento', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.FORNECEDOR, resource: 'planning', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.FORNECEDOR, resource: 'schools', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.FORNECEDOR, resource: 'suppliers', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.FORNECEDOR, resource: 'settings', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
  { role: UserRole.FORNECEDOR, resource: 'users', can_view: false, can_create: false, can_edit: false, can_suspend: false, can_delete: false },
];

export const EMPTY_PERMISSION: Permission = {
  canView: false,
  canCreate: false,
  canEdit: false,
  canSuspend: false,
  canDelete: false,
};

export const FULL_PERMISSION: Permission = {
  canView: true,
  canCreate: true,
  canEdit: true,
  canSuspend: true,
  canDelete: true,
};

export function getDefaultRolePermission(role: UserRole, resource: PermissionResource): Permission {
  if (role === UserRole.ADMIN) return FULL_PERMISSION;
  const found = DEFAULT_ROLE_PERMISSIONS.find(rp => rp.role === role && rp.resource === resource);
  if (!found) return EMPTY_PERMISSION;
  return {
    canView: found.can_view,
    canCreate: found.can_create,
    canEdit: found.can_edit,
    canSuspend: found.can_suspend,
    canDelete: found.can_delete,
  };
}

/**
 * Resolves effective permissions for a user on a resource:
 * 1. Administrador always has full access.
 * 2. Non-null user_permissions override role_permissions.
 * 3. Falls back to role_permissions, then DEFAULT_ROLE_PERMISSIONS.
 */
export function resolveEffectivePermission(
  user: Pick<User, 'id' | 'role' | 'active'> | null | undefined,
  resource: PermissionResource,
  rolePermissions: RolePermission[] = [],
  userPermissions: UserPermission[] = []
): Permission {
  if (!user || user.active === false) return EMPTY_PERMISSION;
  if (user.role === UserRole.ADMIN) return FULL_PERMISSION;

  const rolePerm = rolePermissions.find(rp => rp.role === user.role && rp.resource === resource);
  const fallback = getDefaultRolePermission(user.role, resource);
  const userPerm = userPermissions.find(up => up.user_id === user.id && up.resource === resource);

  const pick = (override: boolean | null | undefined, base: boolean | undefined, def: boolean): boolean => {
    if (override !== null && override !== undefined) return Boolean(override);
    if (base !== undefined && base !== null) return Boolean(base);
    return def;
  };

  return {
    canView: pick(userPerm?.can_view, rolePerm?.can_view, fallback.canView),
    canCreate: pick(userPerm?.can_create, rolePerm?.can_create, fallback.canCreate),
    canEdit: pick(userPerm?.can_edit, rolePerm?.can_edit, fallback.canEdit),
    canSuspend: pick(userPerm?.can_suspend, rolePerm?.can_suspend, fallback.canSuspend),
    canDelete: pick(userPerm?.can_delete, rolePerm?.can_delete, fallback.canDelete),
  };
}

/**
 * Guards against an admin revoking or modifying their own permissions.
 */
export function canModifyUserPermissions(currentUser: User | null | undefined, targetUserId: string): boolean {
  if (!currentUser || currentUser.role !== UserRole.ADMIN) return false;
  if (!targetUserId || currentUser.id === targetUserId) return false;
  return true;
}

/**
 * Returns all unique supplier IDs linked to a user (supporting both legacy single supplierId and assignedSuppliers).
 */
export function getUserSupplierIds(user: Pick<User, 'supplierId' | 'assignedSuppliers'> | null | undefined): string[] {
  if (!user) return [];
  const ids = new Set<string>();
  if (user.supplierId) ids.add(user.supplierId);
  if (Array.isArray(user.assignedSuppliers)) {
    user.assignedSuppliers.forEach((id) => {
      if (id) ids.add(id);
    });
  }
  return Array.from(ids);
}

/**
 * Checks if a user still needs approval / entity linking before entering the main app.
 */
export function isUserPendingApproval(user: Pick<User, 'role' | 'active' | 'schoolId' | 'assignedSchools' | 'supplierId' | 'assignedSuppliers'> | null | undefined): boolean {
  if (!user) return true;
  if (user.active === false) return true;
  if (user.role === UserRole.ADMIN || user.role === UserRole.OPERADOR) return false;
  if (user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE) return !user.schoolId;
  if (user.role === UserRole.TECNICO_GEE) return !(user.assignedSchools && user.assignedSchools.length > 0);
  if (user.role === UserRole.FORNECEDOR) return getUserSupplierIds(user).length === 0;
  return true;
}

/**
 * Default landing route for each role after login.
 */
export function getDefaultRouteForRole(role: UserRole): string {
  if (role === UserRole.FORNECEDOR) return '/portal-fornecedor';
  return '/dashboard';
}
