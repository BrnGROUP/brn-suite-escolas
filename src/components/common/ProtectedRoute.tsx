import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { PermissionResource, UserRole } from '../../types';
import { getDefaultRouteForRole, isUserPendingApproval } from '../../lib/permissions';
import { usePermissionsBundle } from '../../hooks/usePermissions';
import { resolveEffectivePermission } from '../../lib/permissions';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  requiredResource?: PermissionResource;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles, requiredResource }) => {
  const { currentUser, loading, needsSignature } = useAuth();
  const location = useLocation();
  const { data: permBundle, isLoading: loadingPerms } = usePermissionsBundle(currentUser);

  if (loading || (requiredResource && currentUser && currentUser.role !== UserRole.ADMIN && loadingPerms)) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-[#0f172a] text-white">
        <div className="flex flex-col items-center gap-2">
          <span className="material-symbols-outlined text-4xl animate-spin text-primary">sync</span>
          <span className="text-sm font-medium text-slate-400">Carregando permissões...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/" replace />;
  }

  const isWaiting = isUserPendingApproval(currentUser);

  if (isWaiting) {
    if (location.pathname !== '/waiting') {
      return <Navigate to="/waiting" replace />;
    }
    return <>{children}</>;
  }

  const defaultRoute = getDefaultRouteForRole(currentUser.role);

  if (location.pathname === '/waiting') {
    return <Navigate to={defaultRoute} replace />;
  }

  if (needsSignature) {
    if (location.pathname !== '/contract') {
      return <Navigate to="/contract" replace />;
    }
    return <>{children}</>;
  }

  if (location.pathname === '/contract') {
    return <Navigate to={defaultRoute} replace />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(currentUser.role)) {
    return <Navigate to={defaultRoute} replace />;
  }

  if (requiredResource) {
    const perm = resolveEffectivePermission(
      currentUser,
      requiredResource,
      permBundle?.rolePermissions || [],
      permBundle?.userPermissions || []
    );
    if (!perm.canView) {
      return <Navigate to={defaultRoute} replace />;
    }
  }

  return <>{children}</>;
};

export default ProtectedRoute;
