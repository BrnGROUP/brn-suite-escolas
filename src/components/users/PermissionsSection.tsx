import React, { useMemo, useState } from 'react';
import {
    PermissionResource,
    RolePermission,
    School,
    Supplier,
    User,
    UserPermission,
    UserRole
} from '../../types';
import { getRoleBadgeColor } from './UserListSection';
import {
    canModifyUserPermissions,
    PERMISSION_RESOURCES,
    resolveEffectivePermission,
    ROLE_METADATA
} from '../../lib/permissions';

type PermissionFieldKey = 'canView' | 'canCreate' | 'canEdit' | 'canSuspend' | 'canDelete';

interface PermissionsSectionProps {
    currentUser: User;
    users: User[];
    schools: School[];
    suppliers: Supplier[];
    rolePermissions: RolePermission[];
    userPermissions: UserPermission[];
    onTogglePermission: (role: UserRole, resource: PermissionResource, field: PermissionFieldKey) => void;
    onSetUserPermission: (targetUserId: string, resource: PermissionResource, field: PermissionFieldKey, value: boolean | null) => void;
    onResetUserPermissions: (targetUserId: string) => void;
    onReset: () => void;
}

const ACTION_COLUMNS: { key: PermissionFieldKey; dbCol: keyof Pick<RolePermission, 'can_view' | 'can_create' | 'can_edit' | 'can_suspend' | 'can_delete'>; label: string; short: string }[] = [
    { key: 'canView', dbCol: 'can_view', label: 'Visualizar', short: 'Ver' },
    { key: 'canCreate', dbCol: 'can_create', label: 'Criar', short: 'Criar' },
    { key: 'canEdit', dbCol: 'can_edit', label: 'Editar', short: 'Editar' },
    { key: 'canSuspend', dbCol: 'can_suspend', label: 'Suspender', short: 'Susp.' },
    { key: 'canDelete', dbCol: 'can_delete', label: 'Excluir', short: 'Excl.' },
];

const PermissionsSection: React.FC<PermissionsSectionProps> = ({
    currentUser,
    users,
    schools,
    suppliers,
    rolePermissions,
    userPermissions,
    onTogglePermission,
    onSetUserPermission,
    onResetUserPermissions,
    onReset
}) => {
    const [mode, setMode] = useState<'roles' | 'users'>('roles');
    const [selectedRole, setSelectedRole] = useState<UserRole>(UserRole.OPERADOR);
    const [userSearch, setUserSearch] = useState('');
    const [selectedUserId, setSelectedUserId] = useState<string>('');

    const filteredUsers = useMemo(() => {
        const q = userSearch.trim().toLowerCase();
        return users.filter(u => {
            if (!q) return true;
            return (
                u.name.toLowerCase().includes(q) ||
                (u.email || '').toLowerCase().includes(q) ||
                u.role.toLowerCase().includes(q)
            );
        });
    }, [users, userSearch]);

    const selectedUser = useMemo(
        () => users.find(u => u.id === selectedUserId) || null,
        [users, selectedUserId]
    );

    const getEntityLabel = (u: User) => {
        if (u.role === UserRole.FORNECEDOR && u.supplierId) {
            return suppliers.find(s => s.id === u.supplierId)?.name || 'Fornecedor vinculado';
        }
        if ((u.role === UserRole.DIRETOR || u.role === UserRole.CLIENTE) && u.schoolId) {
            return schools.find(s => s.id === u.schoolId)?.name || 'Escola vinculada';
        }
        if (u.role === UserRole.TECNICO_GEE && u.gee) {
            return `${u.gee} (${u.assignedSchools?.length || 0} escolas)`;
        }
        return ROLE_METADATA[u.role]?.label || u.role;
    };

    const userOverrideCount = useMemo(() => {
        const map = new Map<string, number>();
        for (const up of userPermissions) {
            const count = [up.can_view, up.can_create, up.can_edit, up.can_suspend, up.can_delete]
                .filter(v => v !== null && v !== undefined).length;
            if (count > 0) {
                map.set(up.user_id, (map.get(up.user_id) || 0) + count);
            }
        }
        return map;
    }, [userPermissions]);

    const selectedUserOverrides = useMemo(
        () => userPermissions.filter(up => up.user_id === selectedUserId),
        [userPermissions, selectedUserId]
    );

    const isSelfAdmin = selectedUser ? !canModifyUserPermissions(currentUser, selectedUser.id) : false;

    return (
        <div className="space-y-6">
            {/* Mode Switcher + Reset */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="inline-flex bg-white/50 dark:bg-slate-800/70 p-1 rounded-2xl border border-slate-200/50 dark:border-slate-700/60 w-fit gap-1">
                    <button
                        type="button"
                        onClick={() => setMode('roles')}
                        className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all ${
                            mode === 'roles' ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <span className="material-symbols-outlined text-[16px]">badge</span>
                        Por Cargo (Padrão)
                    </button>
                    <button
                        type="button"
                        onClick={() => setMode('users')}
                        className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all ${
                            mode === 'users' ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <span className="material-symbols-outlined text-[16px]">person_check</span>
                        Por Usuário (Individual)
                    </button>
                </div>

                {mode === 'roles' && (
                    <button
                        type="button"
                        onClick={onReset}
                        className="text-xs text-slate-400 hover:text-white font-bold uppercase tracking-widest flex items-center gap-2 self-start sm:self-auto"
                    >
                        <span className="material-symbols-outlined text-sm">restart_alt</span>
                        Restaurar Padrões dos Cargos
                    </button>
                )}
            </div>

            {mode === 'roles' ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Role Selector Column */}
                    <div className="lg:col-span-4 space-y-2">
                        {Object.values(UserRole).map(role => {
                            const isSelected = selectedRole === role;
                            const isAdminRole = role === UserRole.ADMIN;
                            return (
                                <button
                                    key={role}
                                    type="button"
                                    onClick={() => setSelectedRole(role)}
                                    className={`w-full text-left p-4 rounded-2xl border transition-all flex flex-col gap-1.5 ${
                                        isSelected
                                            ? 'bg-primary/15 border-primary/40 shadow-lg shadow-primary/10'
                                            : 'bg-white/[0.02] border-white/5 hover:border-white/15'
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${getRoleBadgeColor(role)}`}>
                                            {role}
                                        </span>
                                        {isAdminRole && (
                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                                                <span className="material-symbols-outlined text-[14px]">lock</span>
                                                Protegido
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-slate-400 leading-relaxed">
                                        {ROLE_METADATA[role]?.description}
                                    </p>
                                </button>
                            );
                        })}
                    </div>

                    {/* Role Resource Matrix */}
                    <div className="lg:col-span-8 card p-5 sm:p-6 overflow-x-auto space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/10">
                            <div>
                                <h3 className="text-base font-black text-white flex items-center gap-2">
                                    Permissões do Cargo: <span className={`px-2 py-0.5 rounded-md text-[11px] uppercase ${getRoleBadgeColor(selectedRole)}`}>{selectedRole}</span>
                                </h3>
                                <p className="text-xs text-slate-400 mt-1">
                                    {selectedRole === UserRole.ADMIN
                                        ? 'O cargo Administrador possui acesso integral permanente e não pode ser restringido.'
                                        : 'Alterações valem imediatamente para todos os usuários deste cargo (exceto quem tiver exceção individual).'}
                                </p>
                            </div>
                        </div>

                        <table className="w-full text-left min-w-[560px]">
                            <thead>
                                <tr className="text-[10px] text-slate-400 uppercase font-black border-b border-white/10">
                                    <th className="py-3 pr-4">Módulo</th>
                                    {ACTION_COLUMNS.map(col => (
                                        <th key={col.key} className="py-3 px-2 text-center">{col.label}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {PERMISSION_RESOURCES.map(res => {
                                    const perm = rolePermissions.find(rp => rp.role === selectedRole && rp.resource === res.key);
                                    const isLocked = selectedRole === UserRole.ADMIN;
                                    return (
                                        <tr key={res.key} className="hover:bg-white/[0.02]">
                                            <td className="py-3.5 pr-4">
                                                <div className="font-bold text-sm text-white">{res.label}</div>
                                                <div className="text-[11px] text-slate-500">{res.description}</div>
                                            </td>
                                            {ACTION_COLUMNS.map(col => {
                                                const checked = isLocked ? true : Boolean(perm ? (perm as any)[col.dbCol] : false);
                                                return (
                                                    <td key={col.key} className="py-3.5 px-2 text-center">
                                                        <input
                                                            type="checkbox"
                                                            aria-label={`${selectedRole} - ${res.label} - ${col.label}`}
                                                            checked={checked}
                                                            disabled={isLocked}
                                                            onChange={() => onTogglePermission(selectedRole, res.key, col.key)}
                                                            className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-primary focus:ring-primary disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                                        />
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* User Selector */}
                    <div className="lg:col-span-4 space-y-3">
                        <input
                            type="text"
                            value={userSearch}
                            onChange={e => setUserSearch(e.target.value)}
                            placeholder="Buscar usuário por nome ou e-mail..."
                            aria-label="Buscar usuário para permissões individuais"
                            className="input-field w-full"
                        />
                        <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1 custom-scrollbar">
                            {filteredUsers.map(u => {
                                const isMe = u.id === currentUser.id;
                                const isSel = u.id === selectedUserId;
                                const overrides = userOverrideCount.get(u.id) || 0;
                                return (
                                    <button
                                        key={u.id}
                                        type="button"
                                        onClick={() => setSelectedUserId(u.id)}
                                        className={`w-full text-left p-3.5 rounded-2xl border transition-all ${
                                            isSel
                                                ? 'bg-primary/15 border-primary/40 shadow-lg shadow-primary/10'
                                                : 'bg-white/[0.02] border-white/5 hover:border-white/15'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-bold text-sm text-white truncate">{u.name}</span>
                                            {isMe ? (
                                                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0">
                                                    Você (Protegido)
                                                </span>
                                            ) : overrides > 0 ? (
                                                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shrink-0">
                                                    {overrides} exceção(ões)
                                                </span>
                                            ) : null}
                                        </div>
                                        <p className="text-[11px] text-slate-400 truncate mt-0.5">{u.email}</p>
                                        <div className="flex items-center gap-2 mt-2">
                                            <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${getRoleBadgeColor(u.role)}`}>
                                                {u.role}
                                            </span>
                                            <span className="text-[10px] text-slate-500 truncate">{getEntityLabel(u)}</span>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* User Override Matrix */}
                    <div className="lg:col-span-8 card p-5 sm:p-6 overflow-x-auto space-y-4">
                        {!selectedUser ? (
                            <div className="py-16 text-center text-slate-500 space-y-2">
                                <span className="material-symbols-outlined text-4xl opacity-30">person_search</span>
                                <p className="text-sm font-bold text-slate-300">Selecione um usuário à esquerda</p>
                                <p className="text-xs text-slate-500 max-w-md mx-auto">
                                    Você pode personalizar permissões pontuais para qualquer colaborador (exceto o seu próprio usuário Administrador).
                                </p>
                            </div>
                        ) : (
                            <>
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <h3 className="text-base font-black text-white">{selectedUser.name}</h3>
                                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${getRoleBadgeColor(selectedUser.role)}`}>
                                                {selectedUser.role}
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-400 mt-0.5">{selectedUser.email} • {getEntityLabel(selectedUser)}</p>
                                    </div>
                                    {!isSelfAdmin && selectedUser.role !== UserRole.ADMIN && (userOverrideCount.get(selectedUser.id) || 0) > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => onResetUserPermissions(selectedUser.id)}
                                            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 border border-white/10 shrink-0"
                                        >
                                            <span className="material-symbols-outlined text-sm">restart_alt</span>
                                            Voltar ao Padrão do Cargo
                                        </button>
                                    )}
                                </div>

                                {isSelfAdmin ? (
                                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
                                        <span className="material-symbols-outlined text-amber-400 text-2xl shrink-0">shield_lock</span>
                                        <div>
                                            <p className="text-xs font-black uppercase tracking-wider text-amber-300">
                                                Proteção contra auto-bloqueio
                                            </p>
                                            <p className="text-xs text-amber-100/80 mt-1">
                                                Você não pode modificar ou revogar as permissões do próprio usuário Administrador logado.
                                            </p>
                                        </div>
                                    </div>
                                ) : selectedUser.role === UserRole.ADMIN ? (
                                    <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-3">
                                        <span className="material-symbols-outlined text-emerald-400 text-2xl shrink-0">verified_user</span>
                                        <div>
                                            <p className="text-xs font-black uppercase tracking-wider text-emerald-300">
                                                Acesso Integral (Administrador)
                                            </p>
                                            <p className="text-xs text-emerald-100/80 mt-1">
                                                Usuários com cargo Administrador têm acesso completo por padrão. Para restringir este usuário, altere o cargo dele primeiro na aba Colaboradores.
                                            </p>
                                        </div>
                                    </div>
                                ) : null}

                                <table className="w-full text-left min-w-[560px]">
                                    <thead>
                                        <tr className="text-[10px] text-slate-400 uppercase font-black border-b border-white/10">
                                            <th className="py-3 pr-4">Módulo</th>
                                            {ACTION_COLUMNS.map(col => (
                                                <th key={col.key} className="py-3 px-2 text-center">{col.label}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5">
                                        {PERMISSION_RESOURCES.map(res => {
                                            const effective = resolveEffectivePermission(selectedUser, res.key, rolePermissions, selectedUserOverrides);
                                            const overrideRow = selectedUserOverrides.find(up => up.resource === res.key);
                                            const locked = isSelfAdmin || selectedUser.role === UserRole.ADMIN;

                                            return (
                                                <tr key={res.key} className="hover:bg-white/[0.02]">
                                                    <td className="py-3.5 pr-4">
                                                        <div className="font-bold text-sm text-white">{res.label}</div>
                                                        <div className="text-[11px] text-slate-500">{res.description}</div>
                                                    </td>
                                                    {ACTION_COLUMNS.map(col => {
                                                        const overrideVal = overrideRow ? (overrideRow as any)[col.dbCol] : null;
                                                        const isCustomized = overrideVal !== null && overrideVal !== undefined;
                                                        const effectiveVal = effective[col.key];
                                                        return (
                                                            <td key={col.key} className="py-3.5 px-2 text-center">
                                                                <div className="flex flex-col items-center gap-1">
                                                                    <input
                                                                        type="checkbox"
                                                                        aria-label={`${selectedUser.name} - ${res.label} - ${col.label}`}
                                                                        checked={effectiveVal}
                                                                        disabled={locked}
                                                                        onChange={() => onSetUserPermission(selectedUser.id, res.key, col.key, !effectiveVal)}
                                                                        className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-primary focus:ring-primary disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                                                    />
                                                                    {!locked && (
                                                                        <span className={`text-[8px] font-black uppercase tracking-wider ${isCustomized ? 'text-cyan-400' : 'text-slate-600'}`}>
                                                                            {isCustomized ? 'Custom' : 'Cargo'}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default PermissionsSection;
