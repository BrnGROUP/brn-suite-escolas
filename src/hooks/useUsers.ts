import { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import {
    User,
    UserRole,
    School,
    Supplier,
    RolePermission,
    UserPermission,
    PermissionResource
} from '../types';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    canModifyUserPermissions,
    DEFAULT_ROLE_PERMISSIONS,
    isUserPendingApproval
} from '../lib/permissions';
import { computeFieldDiff, logAuditEvent } from '../lib/auditLogger';

export interface SupportRequest {
    id: string;
    user_id?: string;
    name: string;
    email: string;
    phone?: string;
    message: string;
    status: 'Pendente' | 'Em Atendimento' | 'Resolvido';
    created_at: string;
}

export interface UserForm {
    id?: string;
    name: string;
    email: string;
    role: UserRole;
    schoolId?: string;
    supplierId?: string;
    assignedSuppliers?: string[];
    gee?: string;
    assignedSchools?: string[];
    active: boolean;
    avatar_url?: string;
}

type PermissionFieldKey = 'canView' | 'canCreate' | 'canEdit' | 'canSuspend' | 'canDelete';

const fieldToDbColumn = (field: PermissionFieldKey): keyof Pick<RolePermission, 'can_view' | 'can_create' | 'can_edit' | 'can_suspend' | 'can_delete'> => {
    switch (field) {
        case 'canView': return 'can_view';
        case 'canCreate': return 'can_create';
        case 'canEdit': return 'can_edit';
        case 'canSuspend': return 'can_suspend';
        case 'canDelete': return 'can_delete';
    }
};

export const useUsers = (currentUser: User) => {
    const queryClient = useQueryClient();
    const { addToast } = useToast();
    const { confirm } = useConfirm();
    const [showModal, setShowModal] = useState(false);
    const [editingUser, setEditingUser] = useState<UserForm | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterRole, setFilterRole] = useState<string>('all');
    const [filterStatus, setFilterStatus] = useState<string>('all');
    const [uploading, setUploading] = useState(false);
    const [activeTab, setActiveTab] = useState<'users' | 'approvals' | 'permissions' | 'support' | 'announcements' | 'closure'>('users');
    const [announcement, setAnnouncement] = useState({ title: '', message: '', target: 'all' as UserRole | 'all' });
    const [sendingNotice, setSendingNotice] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<{ isOpen: boolean; userId: string | null }>({ isOpen: false, userId: null });
    const [closurePeriodName, setClosurePeriodName] = useState('');

    // Queries
    const { data: users = [], isLoading: isLoadingUsers } = useQuery({
        queryKey: ['users'],
        queryFn: async () => {
            const { data, error } = await supabase.from('users').select('*').order('name');
            if (error) throw error;
            return (data || []).map(u => {
                const mergedSuppliers = Array.from(
                    new Set([
                        ...(u.supplier_id ? [u.supplier_id] : []),
                        ...(Array.isArray((u as any).assigned_suppliers) ? (u as any).assigned_suppliers.filter(Boolean) : []),
                    ])
                );
                return {
                    id: u.id,
                    name: u.name,
                    email: u.email,
                    role: u.role as UserRole,
                    schoolId: u.school_id,
                    supplierId: u.supplier_id || mergedSuppliers[0],
                    assignedSuppliers: mergedSuppliers,
                    assignedSchools: u.assigned_schools,
                    active: u.active ?? true,
                    gee: u.gee,
                    avatar_url: u.avatar_url
                };
            }) as User[];
        }
    });

    const { data: supportRequests = [], isLoading: isLoadingSupport } = useQuery({
        queryKey: ['support_requests'],
        queryFn: async () => {
            const { data, error } = await supabase.from('support_requests').select('*').order('created_at', { ascending: false });
            if (error) throw error;
            return (data || []) as SupportRequest[];
        }
    });

    const { data: schools = [] } = useQuery({
        queryKey: ['schools'],
        queryFn: async () => {
            const { data, error } = await supabase.from('schools').select('*').order('name');
            if (error) throw error;
            return (data || []) as School[];
        }
    });

    const { data: suppliers = [] } = useQuery({
        queryKey: ['suppliers_for_users'],
        queryFn: async () => {
            const { data, error } = await supabase.from('suppliers').select('id, name, cnpj').order('name');
            if (error) throw error;
            return (data || []) as Supplier[];
        }
    });

    const { data: rolePermissions = [], isLoading: isLoadingPerms } = useQuery({
        queryKey: ['role_permissions'],
        queryFn: async () => {
            const { data, error } = await supabase.from('role_permissions').select('*').order('role', { ascending: true });
            if (error) throw error;
            return (data || []) as RolePermission[];
        }
    });

    const { data: userPermissions = [], isLoading: isLoadingUserPerms } = useQuery({
        queryKey: ['user_permissions'],
        queryFn: async () => {
            const { data, error } = await supabase.from('user_permissions').select('*');
            if (error) throw error;
            return (data || []) as UserPermission[];
        }
    });

    const { data: closureSummary = [], isLoading: isCalculatingClosure } = useQuery({
        queryKey: ['closure_summary'],
        queryFn: async () => {
            const [entriesRes, reprogRes] = await Promise.all([
                supabase.from('financial_entries').select('school_id, program_id, value, type, is_suspended'),
                supabase.from('reprogrammed_balances').select('school_id, program_id, value')
            ]);
            const entries = (entriesRes.data || []).filter((e: any) => !e.is_suspended);
            const reprogs = reprogRes.data || [];
            const map = new Map();

            reprogs.forEach(r => {
                const key = `${r.school_id}-${r.program_id}`;
                if (!map.has(key)) map.set(key, { school_id: r.school_id, program_id: r.program_id, balance: 0 });
                map.get(key).balance += Number(r.value);
            });

            entries.forEach(e => {
                const key = `${e.school_id}-${e.program_id}`;
                if (!map.has(key)) map.set(key, { school_id: e.school_id, program_id: e.program_id, balance: 0 });
                const val = Number(e.value);
                if (e.type === 'Entrada') map.get(key).balance += val;
                else map.get(key).balance -= Math.abs(val);
            });

            return Array.from(map.values());
        },
        enabled: activeTab === 'closure'
    });

    // Mutations
    const saveUserMutation = useMutation({
        mutationFn: async ({ userData, previous }: { userData: any; previous?: User }) => {
            if (userData.id) {
                const { error } = await supabase.from('users').update(userData).eq('id', userData.id);
                if (error) throw error;
                const wasPending = previous ? isUserPendingApproval(previous) : false;
                const nextPending = isUserPendingApproval({
                    role: userData.role,
                    active: userData.active,
                    schoolId: userData.school_id,
                    supplierId: userData.supplier_id,
                    assignedSuppliers: userData.assigned_suppliers,
                    assignedSchools: userData.assigned_schools,
                });
                await logAuditEvent({
                    user: currentUser,
                    action: wasPending && !nextPending ? 'APPROVE_USER' : 'UPDATE',
                    entityType: 'user',
                    entityId: userData.id,
                    schoolId: userData.school_id || null,
                    summary: wasPending && !nextPending
                        ? `Usuário aprovado e vinculado: ${userData.name} (${userData.role})`
                        : `Usuário atualizado: ${userData.name} (${userData.role})`,
                    changes: previous ? computeFieldDiff(
                        {
                            name: previous.name,
                            role: previous.role,
                            school_id: previous.schoolId || null,
                            supplier_id: previous.supplierId || null,
                            assigned_suppliers: previous.assignedSuppliers || [],
                            gee: previous.gee || null,
                            active: previous.active ?? true,
                        },
                        userData,
                        ['name', 'role', 'school_id', 'supplier_id', 'assigned_suppliers', 'gee', 'active']
                    ) : null,
                });
            } else {
                const { id, ...insertData } = userData;
                const { data: inserted, error } = await supabase.from('users').insert([insertData]).select('id').single();
                if (error) throw error;
                await logAuditEvent({
                    user: currentUser,
                    action: 'CREATE',
                    entityType: 'user',
                    entityId: inserted?.id || null,
                    schoolId: userData.school_id || null,
                    summary: `Novo usuário criado: ${userData.name} (${userData.role})`,
                });
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            setShowModal(false);
            setEditingUser(null);
        }
    });

    const deleteUserMutation = useMutation({
        mutationFn: async (userId: string) => {
            const target = users.find(u => u.id === userId);
            await supabase.from('contract_signatures').delete().eq('user_id', userId);
            await supabase.from('notifications').delete().eq('user_id', userId);
            await supabase.from('accountability_notifications').delete().eq('user_id', userId);
            await supabase.from('support_requests').delete().eq('user_id', userId);
            await supabase.from('user_permissions').delete().eq('user_id', userId);

            const { error } = await supabase.from('users').delete().eq('id', userId);

            if (error) {
                if (error.code === '23503') {
                    throw new Error('Não foi possível excluir o usuário pois ele possui registros vinculados que não puderam ser removidos automaticamente. Recomendamos desativar o usuário.');
                }
                throw error;
            }

            await logAuditEvent({
                user: currentUser,
                action: 'DELETE',
                entityType: 'user',
                entityId: userId,
                summary: `Usuário excluído: ${target?.name || userId} (${target?.email || '-'})`,
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            setConfirmDelete({ isOpen: false, userId: null });
        }
    });

    const toggleStatusMutation = useMutation({
        mutationFn: async ({ userId, active }: { userId: string; active: boolean }) => {
            const target = users.find(u => u.id === userId);
            const { error } = await supabase.from('users').update({ active }).eq('id', userId);
            if (error) throw error;
            await logAuditEvent({
                user: currentUser,
                action: active ? 'REACTIVATE' : 'SUSPEND',
                entityType: 'user',
                entityId: userId,
                summary: active
                    ? `Usuário reativado: ${target?.name || userId}`
                    : `Usuário desativado: ${target?.name || userId}`,
                changes: { active: { old: !active, new: active } },
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
        }
    });

    const updateSupportStatusMutation = useMutation({
        mutationFn: async ({ id, status }: { id: string; status: SupportRequest['status'] }) => {
            const { error } = await supabase.from('support_requests').update({ status }).eq('id', id);
            if (error) throw error;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['support_requests'] });
        }
    });

    const togglePermissionMutation = useMutation({
        mutationFn: async ({ role, resource, field }: { role: UserRole; resource: PermissionResource; field: PermissionFieldKey }) => {
            if (role === UserRole.ADMIN) {
                throw new Error('As permissões do cargo Administrador são protegidas e não podem ser alteradas.');
            }
            const dbField = fieldToDbColumn(field);
            const existing = rolePermissions.find(rp => rp.role === role && rp.resource === resource);
            const oldValue = existing ? Boolean((existing as any)[dbField]) : false;
            const newValue = !oldValue;

            if (existing?.id) {
                const { error } = await supabase.from('role_permissions').update({ [dbField]: newValue }).eq('id', existing.id);
                if (error) throw error;
            } else {
                const base = DEFAULT_ROLE_PERMISSIONS.find(rp => rp.role === role && rp.resource === resource) || {
                    role,
                    resource,
                    can_view: false,
                    can_create: false,
                    can_edit: false,
                    can_suspend: false,
                    can_delete: false,
                };
                const { error } = await supabase
                    .from('role_permissions')
                    .upsert([{ ...base, [dbField]: newValue }], { onConflict: 'role, resource' });
                if (error) throw error;
            }

            await logAuditEvent({
                user: currentUser,
                action: 'UPDATE_ROLE_PERMISSION',
                entityType: 'permission',
                entityId: `${role}:${resource}`,
                summary: `Permissão do cargo ${role} alterada em "${resource}" (${dbField}: ${oldValue ? 'Sim' : 'Não'} → ${newValue ? 'Sim' : 'Não'})`,
                changes: { [`${resource}.${dbField}`]: { old: oldValue, new: newValue } },
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['role_permissions'] });
            queryClient.invalidateQueries({ queryKey: ['effective_permissions'] });
        }
    });

    const setUserPermissionMutation = useMutation({
        mutationFn: async ({
            targetUserId,
            resource,
            field,
            value
        }: {
            targetUserId: string;
            resource: PermissionResource;
            field: PermissionFieldKey;
            value: boolean | null;
        }) => {
            if (!canModifyUserPermissions(currentUser, targetUserId)) {
                throw new Error('Você não pode alterar suas próprias permissões.');
            }
            const targetUser = users.find(u => u.id === targetUserId);
            const dbField = fieldToDbColumn(field);
            const existing = userPermissions.find(up => up.user_id === targetUserId && up.resource === resource);
            const oldValue = existing ? (existing as any)[dbField] : null;

            const payload: any = {
                user_id: targetUserId,
                resource,
                can_view: existing?.can_view ?? null,
                can_create: existing?.can_create ?? null,
                can_edit: existing?.can_edit ?? null,
                can_suspend: existing?.can_suspend ?? null,
                can_delete: existing?.can_delete ?? null,
                [dbField]: value,
                updated_at: new Date().toISOString(),
                updated_by: currentUser.id,
            };

            const { error } = await supabase
                .from('user_permissions')
                .upsert([payload], { onConflict: 'user_id, resource' });
            if (error) throw error;

            await logAuditEvent({
                user: currentUser,
                action: 'UPDATE_USER_PERMISSION',
                entityType: 'permission',
                entityId: `${targetUserId}:${resource}`,
                summary: `Permissão individual de ${targetUser?.name || targetUserId} alterada em "${resource}" (${dbField}: ${oldValue === null ? 'Padrão' : oldValue ? 'Sim' : 'Não'} → ${value === null ? 'Padrão' : value ? 'Sim' : 'Não'})`,
                changes: { [`${resource}.${dbField}`]: { old: oldValue, new: value } },
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['user_permissions'] });
            queryClient.invalidateQueries({ queryKey: ['effective_permissions'] });
        }
    });

    const resetUserPermissionsMutation = useMutation({
        mutationFn: async (targetUserId: string) => {
            if (!canModifyUserPermissions(currentUser, targetUserId)) {
                throw new Error('Você não pode alterar suas próprias permissões.');
            }
            const targetUser = users.find(u => u.id === targetUserId);
            const { error } = await supabase.from('user_permissions').delete().eq('user_id', targetUserId);
            if (error) throw error;

            await logAuditEvent({
                user: currentUser,
                action: 'RESET_PERMISSIONS',
                entityType: 'permission',
                entityId: targetUserId,
                summary: `Permissões individuais de ${targetUser?.name || targetUserId} restauradas para o padrão do cargo (${targetUser?.role || '-'})`,
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['user_permissions'] });
            queryClient.invalidateQueries({ queryKey: ['effective_permissions'] });
        }
    });

    const resetPermissionsMutation = useMutation({
        mutationFn: async () => {
            const nonAdminDefaults = DEFAULT_ROLE_PERMISSIONS.filter(rp => rp.role !== UserRole.ADMIN);
            const { error } = await supabase.from('role_permissions').upsert(nonAdminDefaults, { onConflict: 'role, resource' });
            if (error) throw error;

            await logAuditEvent({
                user: currentUser,
                action: 'RESET_PERMISSIONS',
                entityType: 'permission',
                entityId: 'role_permissions',
                summary: 'Permissões padrão de todos os cargos restauradas para a configuração inicial de segurança.',
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['role_permissions'] });
            queryClient.invalidateQueries({ queryKey: ['effective_permissions'] });
        }
    });

    const executeClosureMutation = useMutation({
        mutationFn: async () => {
            const inserts = closureSummary
                .filter((c: any) => c.balance > 0)
                .map((c: any) => ({ school_id: c.school_id, program_id: c.program_id, period: closurePeriodName, value: c.balance, nature: 'Custeio' }));

            if (inserts.length > 0) {
                const { error } = await supabase.from('reprogrammed_balances').insert(inserts);
                if (error) throw error;
            }

            await supabase.from('periods').insert([{ name: closurePeriodName, is_active: true }]);
            await logAuditEvent({
                user: currentUser,
                action: 'CLOSE_SEMESTER',
                entityType: 'closure',
                entityId: closurePeriodName,
                summary: `Encerramento de exercício realizado para o período ${closurePeriodName} (${inserts.length} saldos reprogramados).`,
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['closure_summary'] });
            setClosurePeriodName('');
            addToast('Encerramento realizado!', 'success');
        }
    });

    // Helper counts
    const counts = {
        pendingUsers: users.filter(u => isUserPendingApproval(u)).length,
        pendingSupport: supportRequests.filter(r => r.status === 'Pendente').length
    };

    // Public Handlers
    const handleSaveUser = async () => {
        if (!editingUser) return;
        if (!editingUser.name.trim() || !editingUser.email.trim()) return addToast('Nome e Email são obrigatórios', 'warning');

        const normalizedSuppliers = Array.from(
            new Set([
                ...(Array.isArray(editingUser.assignedSuppliers) ? editingUser.assignedSuppliers.filter(Boolean) : []),
                ...(editingUser.supplierId ? [editingUser.supplierId] : []),
            ])
        );

        if (editingUser.active) {
            if ((editingUser.role === UserRole.DIRETOR || editingUser.role === UserRole.CLIENTE) && !editingUser.schoolId) {
                return addToast(`Selecione uma escola para vincular ao cargo ${editingUser.role}.`, 'warning');
            }
            if (editingUser.role === UserRole.FORNECEDOR && normalizedSuppliers.length === 0) {
                return addToast('Selecione ao menos um fornecedor cadastrado para vincular a este usuário.', 'warning');
            }
            if (editingUser.role === UserRole.TECNICO_GEE && (!editingUser.assignedSchools || editingUser.assignedSchools.length === 0)) {
                return addToast('Selecione ao menos uma escola da GEE para este Técnico.', 'warning');
            }
        }

        const userData: any = {
            name: editingUser.name.trim(),
            email: editingUser.email.trim().toLowerCase(),
            role: editingUser.role,
            school_id: (editingUser.role === UserRole.DIRETOR || editingUser.role === UserRole.CLIENTE) ? (editingUser.schoolId || null) : null,
            supplier_id: editingUser.role === UserRole.FORNECEDOR ? (normalizedSuppliers[0] || null) : null,
            assigned_suppliers: editingUser.role === UserRole.FORNECEDOR ? normalizedSuppliers : [],
            gee: editingUser.role === UserRole.TECNICO_GEE ? (editingUser.gee || null) : null,
            assigned_schools: editingUser.role === UserRole.TECNICO_GEE ? (editingUser.assignedSchools || []) : null,
            active: editingUser.active,
            avatar_url: editingUser.avatar_url
        };

        if (editingUser.id) {
            userData.id = editingUser.id;
        }

        const previous = editingUser.id ? users.find(u => u.id === editingUser.id) : undefined;
        saveUserMutation.mutate({ userData, previous }, {
            onError: (err: any) => addToast('Erro ao salvar: ' + err.message, 'error'),
            onSuccess: () => addToast('Usuário salvo com sucesso!', 'success')
        });
    };

    const processDelete = async () => {
        if (!confirmDelete.userId) return;
        deleteUserMutation.mutate(confirmDelete.userId, {
            onError: (err: any) => addToast('Erro ao excluir: ' + err.message, 'error'),
            onSuccess: () => addToast('Usuário excluído!', 'success')
        });
    };

    const handleToggleStatus = async (userId: string, currentStatus: boolean) => {
        if (userId === currentUser.id) return;
        toggleStatusMutation.mutate({ userId, active: !currentStatus }, {
            onError: (err: any) => addToast('Erro ao alterar status: ' + err.message, 'error'),
            onSuccess: () => addToast('Status alterado!', 'success')
        });
    };

    const handleSupportStatus = (id: string, status: SupportRequest['status']) => {
        updateSupportStatusMutation.mutate({ id, status }, {
            onError: (err: any) => addToast('Erro ao atualizar suporte: ' + err.message, 'error'),
            onSuccess: () => addToast('Status de suporte atualizado!', 'success')
        });
    };

    const handleTogglePermission = (role: UserRole, resource: PermissionResource, field: PermissionFieldKey) => {
        togglePermissionMutation.mutate({ role, resource, field }, {
            onError: (err: any) => addToast('Erro ao salvar permissão: ' + err.message, 'error')
        });
    };

    const handleSetUserPermission = (targetUserId: string, resource: PermissionResource, field: PermissionFieldKey, value: boolean | null) => {
        setUserPermissionMutation.mutate({ targetUserId, resource, field, value }, {
            onError: (err: any) => addToast('Erro ao salvar permissão individual: ' + err.message, 'error')
        });
    };

    const handleResetUserPermissions = async (targetUserId: string) => {
        if (!canModifyUserPermissions(currentUser, targetUserId)) {
            return addToast('Você não pode alterar suas próprias permissões.', 'warning');
        }
        if (!await confirm({
            title: 'Restaurar Permissões do Usuário',
            message: 'Remover todas as exceções individuais deste usuário e voltar a herdar 100% as permissões do cargo?',
        })) return;
        resetUserPermissionsMutation.mutate(targetUserId, {
            onError: (err: any) => addToast('Erro ao restaurar permissões: ' + err.message, 'error'),
            onSuccess: () => addToast('Permissões do usuário restauradas para o padrão do cargo!', 'success')
        });
    };

    const handleResetPermissions = async () => {
        if (!await confirm({
            title: 'Redefinir Permissões dos Cargos',
            message: 'Deseja redefinir todas as permissões padrão de cargos (somente ADM com exclusão)? Esta ação afetará todos os cargos imediatamente.',
            isDestructive: true
        })) return;
        resetPermissionsMutation.mutate(undefined, {
            onError: (err: any) => addToast('Erro ao resetar permissões: ' + err.message, 'error'),
            onSuccess: () => addToast('Permissões redefinidas!', 'success')
        });
    };

    const handleSendAnnouncement = async () => {
        if (!announcement.title || !announcement.message) return addToast('Preencha o título e a mensagem.', 'warning');
        setSendingNotice(true);
        try {
            let targetUsers = users;
            if (announcement.target !== 'all') targetUsers = users.filter(u => u.role === announcement.target);
            const notifications = targetUsers.map(u => ({ user_id: u.id, title: announcement.title, message: announcement.message, type: 'info' }));
            const { error } = await supabase.from('notifications').insert(notifications);
            if (error) throw error;
            addToast('Comunicado enviado!', 'success');
            setAnnouncement({ title: '', message: '', target: 'all' });
        } catch (error: any) {
            addToast('Erro: ' + error.message, 'error');
        } finally {
            setSendingNotice(false);
        }
    };

    const handleExecuteClosure = async () => {
        if (!closurePeriodName.trim()) return addToast('Informe o nome do novo período', 'warning');
        if (!await confirm({
            title: 'Encerrar Exercício Atual',
            message: 'Deseja realmente realizar o encerramento do exercício atual? Esta é uma operação administrativa de alta criticidade.',
            isDestructive: true
        })) return;
        executeClosureMutation.mutate(undefined, {
            onError: (err: any) => addToast('Erro: ' + err.message, 'error')
        });
    };

    return {
        users, schools, suppliers, supportRequests, rolePermissions, userPermissions, closureSummary,
        loading: isLoadingUsers || isLoadingSupport,
        isLoadingPerms: isLoadingPerms || isLoadingUserPerms,
        isCalculatingClosure,
        showModal, setShowModal,
        editingUser, setEditingUser,
        searchTerm, setSearchTerm,
        filterRole, setFilterRole,
        filterStatus, setFilterStatus,
        uploading, setUploading,
        activeTab, setActiveTab,
        announcement, setAnnouncement,
        sendingNotice,
        confirmDelete, setConfirmDelete,
        closurePeriodName, setClosurePeriodName,
        counts,
        handleSupportStatus,
        handleTogglePermission,
        handleSetUserPermission,
        handleResetUserPermissions,
        handleResetPermissions,
        handleSendAnnouncement,
        handleSaveUser,
        processDelete,
        handleToggleStatus,
        handleExecuteClosure
    };
};
