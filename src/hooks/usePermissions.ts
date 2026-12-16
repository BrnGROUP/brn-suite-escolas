import { useQuery } from '@tanstack/react-query';
import { Permission, PermissionResource, RolePermission, User, UserPermission, UserRole } from '../types';
import { supabase } from '../lib/supabaseClient';
import { resolveEffectivePermission } from '../lib/permissions';

interface EffectivePermissionsBundle {
  rolePermissions: RolePermission[];
  userPermissions: UserPermission[];
}

export function usePermissionsBundle(user: User | null) {
  return useQuery<EffectivePermissionsBundle>({
    queryKey: ['effective_permissions', user?.id, user?.role],
    queryFn: async () => {
      if (!user) return { rolePermissions: [], userPermissions: [] };
      if (user.role === UserRole.ADMIN) {
        return { rolePermissions: [], userPermissions: [] };
      }

      const [roleRes, userRes] = await Promise.all([
        supabase.from('role_permissions').select('*').eq('role', user.role),
        supabase.from('user_permissions').select('*').eq('user_id', user.id),
      ]);

      return {
        rolePermissions: (roleRes.data || []) as RolePermission[],
        userPermissions: (userRes.data || []) as UserPermission[],
      };
    },
    staleTime: 1000 * 60 * 5, // 5 minutes
    enabled: !!user,
  });
}

export function usePermissions(user: User | null, resource: PermissionResource): Permission {
  const { data } = usePermissionsBundle(user);
  return resolveEffectivePermission(user, resource, data?.rolePermissions || [], data?.userPermissions || []);
}

export function useAllPermissions(user: User | null) {
  const { data, isLoading } = usePermissionsBundle(user);
  const get = (resource: PermissionResource): Permission =>
    resolveEffectivePermission(user, resource, data?.rolePermissions || [], data?.userPermissions || []);
  return { get, isLoading };
}

export function useSchoolAccess(user: User | null, schoolId: string): boolean {
  if (!user) return false;
  if (user.role === UserRole.ADMIN || user.role === UserRole.OPERADOR) return true;
  if (user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE) return user.schoolId === schoolId;
  if (user.role === UserRole.TECNICO_GEE) return user.assignedSchools?.includes(schoolId) || false;
  return false;
}

export function useAccessibleSchools(user: User | null, allSchools: any[]): any[] {
  if (!user) return [];
  if (user.role === UserRole.ADMIN || user.role === UserRole.OPERADOR) return allSchools;
  if (user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE) {
    return allSchools.filter(school => school.id === user.schoolId);
  }
  if (user.role === UserRole.TECNICO_GEE) {
    if (!user.assignedSchools || user.assignedSchools.length === 0) return [];
    return allSchools.filter(school => user.assignedSchools?.includes(school.id));
  }
  return [];
}
