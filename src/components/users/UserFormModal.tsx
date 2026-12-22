import React, { useMemo, useState } from 'react';
import { UserRole, School, Supplier } from '../../types';
import { UserForm } from '../../hooks/useUsers';
import { supabase } from '../../lib/supabaseClient';
import { useToast } from '../../context/ToastContext';
import { compressImage } from '../../lib/imageUtils';
import { ROLE_METADATA } from '../../lib/permissions';

interface UserFormModalProps {
    editingUser: UserForm;
    setEditingUser: (u: UserForm) => void;
    schools: School[];
    suppliers: Supplier[];
    uploading: boolean;
    setUploading: (u: boolean) => void;
    onSave: () => void;
    onClose: () => void;
}

const UserFormModal: React.FC<UserFormModalProps> = ({
    editingUser, setEditingUser, schools, suppliers, uploading, setUploading, onSave, onClose
}) => {
    const { addToast } = useToast();
    const [supplierQuery, setSupplierQuery] = useState('');
    const geeList = Array.from(new Set(schools.map(s => s.gee).filter(Boolean))) as string[];
    const schoolsByGee = editingUser.gee ? schools.filter(s => s.gee === editingUser.gee) : [];

    const selectedSupplierIds = useMemo(() => {
        const list = Array.isArray(editingUser.assignedSuppliers) ? editingUser.assignedSuppliers : [];
        if (list.length > 0) return list;
        return editingUser.supplierId ? [editingUser.supplierId] : [];
    }, [editingUser.assignedSuppliers, editingUser.supplierId]);

    const filteredSuppliers = useMemo(() => {
        const q = supplierQuery.trim().toLowerCase();
        const qDigits = q.replace(/\D/g, '');
        if (!q) return suppliers;
        return suppliers.filter(s => {
            if (s.name.toLowerCase().includes(q)) return true;
            if ((s.cnpj || '').toLowerCase().includes(q)) return true;
            if (qDigits.length >= 2 && (s.cnpj || '').replace(/\D/g, '').includes(qDigits)) return true;
            return false;
        });
    }, [suppliers, supplierQuery]);

    const handleToggleSupplier = (supplierId: string) => {
        const exists = selectedSupplierIds.includes(supplierId);
        const next = exists
            ? selectedSupplierIds.filter((id) => id !== supplierId)
            : [...selectedSupplierIds, supplierId];
        setEditingUser({
            ...editingUser,
            assignedSuppliers: next,
            supplierId: next[0] || undefined,
            active: next.length > 0 ? true : editingUser.active,
        });
    };

    const handleAssignedSchoolsChange = (schoolId: string, checked: boolean) => {
        const currentSchools = editingUser.assignedSchools || [];
        const newSchools = checked ? [...currentSchools, schoolId] : currentSchools.filter(id => id !== schoolId);
        setEditingUser({ ...editingUser, assignedSchools: newSchools });
    };

    const handleSelectAllSchools = () => {
        if (!editingUser.gee) return;
        const allGeeSchoolIds = schoolsByGee.map(s => s.id);
        const currentAssigned = editingUser.assignedSchools || [];
        const allSelected = allGeeSchoolIds.every(id => currentAssigned.includes(id));

        if (allSelected) {
            setEditingUser({ ...editingUser, assignedSchools: currentAssigned.filter(id => !allGeeSchoolIds.includes(id)) });
        } else {
            const others = currentAssigned.filter(id => !allGeeSchoolIds.includes(id));
            setEditingUser({ ...editingUser, assignedSchools: [...others, ...allGeeSchoolIds] });
        }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            setUploading(true);
            const processedFile = file.type.startsWith('image/') ? await compressImage(file) : file;
            const fileExt = file.name.split('.').pop();
            const fileName = `${Math.random()}.${fileExt}`;
            const filePath = `avatars/${fileName}`;
            const { error: uploadError } = await supabase.storage.from('avatars').upload(filePath, processedFile);
            if (uploadError) throw uploadError;
            const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(filePath);
            setEditingUser({ ...editingUser, avatar_url: publicUrl });
        } catch (err) {
            console.error(err);
            addToast('Erro no upload', 'error');
        } finally {
            setUploading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 text-slate-800 dark:text-slate-100">
            <div className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden animate-in zoom-in-95">
                <div className="p-6 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center">
                    <h2 className="text-xl font-bold">{editingUser.id ? 'Editar / Vincular Usuário' : 'Novo Usuário'}</h2>
                    <button onClick={onClose} className="material-symbols-outlined text-slate-400">close</button>
                </div>
                <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto custom-scrollbar">
                    <div className="flex flex-col items-center gap-4 py-4 border-b border-slate-100 dark:border-slate-700">
                        <div className="relative group">
                            <div className="w-20 h-20 rounded-2xl bg-slate-100 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 overflow-hidden">
                                {editingUser.avatar_url ? <img src={editingUser.avatar_url} alt="Avatar" className="w-full h-full object-cover" /> : <span className="material-symbols-outlined text-4xl text-slate-300 flex items-center justify-center h-full">person</span>}
                            </div>
                            <label className="absolute -bottom-2 -right-2 w-8 h-8 bg-primary rounded-lg flex items-center justify-center text-white cursor-pointer shadow-lg hover:scale-110">
                                <span className="material-symbols-outlined text-sm">{uploading ? 'sync' : 'photo_camera'}</span>
                                <input type="file" className="hidden" accept="image/*" disabled={uploading} onChange={handleFileUpload} />
                            </label>
                        </div>
                        <p className="text-[10px] font-black uppercase text-slate-400">Foto do Perfil</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <label htmlFor="user-name" className="text-[10px] font-black text-slate-400 uppercase">Nome</label>
                            <input id="user-name" type="text" value={editingUser.name} onChange={e => setEditingUser({ ...editingUser, name: e.target.value })} className="input-field" />
                        </div>
                        <div className="space-y-1">
                            <label htmlFor="user-email" className="text-[10px] font-black text-slate-400 uppercase">Email</label>
                            <input id="user-email" type="email" value={editingUser.email} onChange={e => setEditingUser({ ...editingUser, email: e.target.value })} className="input-field" disabled={!!editingUser.id} />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="user-role" className="text-[10px] font-black text-slate-400 uppercase">Função / Cargo</label>
                        <select
                            title="Selecione a Função"
                            aria-label="Selecione a Função"
                            id="user-role"
                            value={editingUser.role}
                            onChange={e =>
                                setEditingUser({
                                    ...editingUser,
                                    role: e.target.value as UserRole,
                                    schoolId: undefined,
                                    supplierId: undefined,
                                    assignedSuppliers: [],
                                    gee: undefined,
                                    assignedSchools: []
                                })
                            }
                            className="input-field"
                        >
                            {Object.values(UserRole).map(role => <option key={role} value={role}>{role}</option>)}
                        </select>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                            {ROLE_METADATA[editingUser.role]?.description}
                        </p>
                    </div>

                    {(editingUser.role === UserRole.DIRETOR || editingUser.role === UserRole.CLIENTE) && (
                        <div className="space-y-1">
                            <label htmlFor="user-school" className="text-[10px] font-black text-slate-400 uppercase">Escola Vinculada</label>
                            <select
                                title="Selecione a Escola"
                                aria-label="Selecione a Escola"
                                id="user-school"
                                value={editingUser.schoolId || ''}
                                onChange={e => setEditingUser({ ...editingUser, schoolId: e.target.value, active: true })}
                                className="input-field"
                            >
                                <option value="">Selecione uma escola</option>
                                {schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </select>
                        </div>
                    )}

                    {editingUser.role === UserRole.TECNICO_GEE && (
                        <div className="space-y-4">
                            <div className="space-y-1">
                                <label htmlFor="user-gee" className="text-[10px] font-black text-slate-400 uppercase">GEE de Atuação</label>
                                <select
                                    title="Selecione a Regional (GEE)"
                                    aria-label="Selecione a Regional (GEE)"
                                    id="user-gee"
                                    value={editingUser.gee || ''}
                                    onChange={e => setEditingUser({ ...editingUser, gee: e.target.value, assignedSchools: [] })}
                                    className="input-field"
                                >
                                    <option value="">Selecione a Regional</option>
                                    {geeList.map(gee => <option key={gee} value={gee}>{gee}</option>)}
                                </select>
                            </div>
                            {editingUser.gee && (
                                <div className="space-y-2">
                                    <div className="flex justify-between items-center">
                                        <label className="text-[10px] font-black text-slate-400 uppercase">Escolas sob Supervisão</label>
                                        <button onClick={handleSelectAllSchools} type="button" className="text-[9px] font-black uppercase text-primary">
                                            {(editingUser.assignedSchools || []).length === schoolsByGee.length ? 'Desmarcar Todas' : 'Selecionar Todas'}
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-1 gap-1 max-h-40 overflow-y-auto p-3 bg-slate-50 dark:bg-slate-900/30 rounded-xl border border-slate-100 dark:border-slate-700">
                                        {schoolsByGee.map(s => (
                                            <label key={s.id} className="flex items-center gap-3 p-2 hover:bg-white dark:hover:bg-slate-800 rounded-lg cursor-pointer">
                                                <input type="checkbox" checked={editingUser.assignedSchools?.includes(s.id)} onChange={e => handleAssignedSchoolsChange(s.id, e.target.checked)} className="rounded border-slate-300" />
                                                <span className="text-sm font-medium">{s.name}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {editingUser.role === UserRole.FORNECEDOR && (
                        <div className="space-y-3 p-4 rounded-2xl bg-teal-500/5 border border-teal-500/20">
                            <div className="flex items-center justify-between gap-2">
                                <label className="text-[10px] font-black text-teal-400 uppercase tracking-wider">
                                    Empresas / Fornecedores Vinculados ({selectedSupplierIds.length})
                                </label>
                                {selectedSupplierIds.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setEditingUser({ ...editingUser, assignedSuppliers: [], supplierId: undefined })}
                                        className="text-[10px] font-black uppercase text-rose-400 hover:text-rose-300"
                                    >
                                        Limpar
                                    </button>
                                )}
                            </div>

                            {selectedSupplierIds.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                    {selectedSupplierIds.map((sid) => {
                                        const sup = suppliers.find((s) => s.id === sid);
                                        if (!sup) return null;
                                        return (
                                            <span
                                                key={sid}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-teal-500/15 border border-teal-500/30 text-[11px] font-bold text-teal-200"
                                            >
                                                <span className="truncate max-w-[200px]">{sup.name}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleSupplier(sid)}
                                                    className="text-teal-300 hover:text-white leading-none"
                                                    aria-label={`Remover ${sup.name}`}
                                                >
                                                    <span className="material-symbols-outlined text-[14px]">close</span>
                                                </button>
                                            </span>
                                        );
                                    })}
                                </div>
                            )}

                            <input
                                type="text"
                                value={supplierQuery}
                                onChange={e => setSupplierQuery(e.target.value)}
                                placeholder="Buscar empresa por nome ou CNPJ..."
                                className="input-field text-xs"
                            />

                            <div className="max-h-48 overflow-y-auto p-2 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-200/50 dark:border-slate-700 space-y-1 custom-scrollbar">
                                {filteredSuppliers.length === 0 ? (
                                    <p className="text-xs text-slate-500 italic text-center py-4">Nenhuma empresa encontrada.</p>
                                ) : (
                                    filteredSuppliers.map((s) => {
                                        const checked = selectedSupplierIds.includes(s.id);
                                        return (
                                            <label
                                                key={s.id}
                                                className={`flex items-start gap-2.5 p-2 rounded-lg cursor-pointer transition-colors ${
                                                    checked
                                                        ? 'bg-teal-500/15 text-slate-900 dark:text-white'
                                                        : 'hover:bg-white dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300'
                                                }`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => handleToggleSupplier(s.id)}
                                                    className="mt-0.5 rounded border-slate-400 text-teal-500 focus:ring-teal-500"
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <div className="text-xs font-bold leading-snug truncate">{s.name}</div>
                                                    {s.cnpj && (
                                                        <div className="text-[10px] text-slate-400 font-mono">{s.cnpj}</div>
                                                    )}
                                                </div>
                                            </label>
                                        );
                                    })
                                )}
                            </div>

                            <p className="text-[11px] text-slate-400 leading-relaxed">
                                Você pode vincular <strong>uma ou mais empresas</strong> à mesma conta. Este usuário terá acesso <strong>somente leitura</strong> (visualizar, baixar e imprimir todos os documentos) às notas, prestações e contratos dessas empresas.
                            </p>
                        </div>
                    )}

                    <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200/50 dark:border-slate-700 cursor-pointer">
                        <div>
                            <span className="text-xs font-black uppercase text-slate-700 dark:text-slate-200 block">Conta Ativa</span>
                            <span className="text-[11px] text-slate-400">Usuários inativos ficam retidos na tela de espera.</span>
                        </div>
                        <input
                            type="checkbox"
                            checked={editingUser.active}
                            onChange={e => setEditingUser({ ...editingUser, active: e.target.checked })}
                            className="w-4 h-4 rounded text-primary"
                        />
                    </label>
                </div>
                <div className="p-6 bg-slate-50 dark:bg-slate-900/50 flex justify-end gap-3">
                    <button onClick={onClose} className="px-6 py-2 rounded-xl text-sm font-bold text-slate-500">Cancelar</button>
                    <button onClick={onSave} className="btn-primary px-8">Salvar</button>
                </div>
            </div>
        </div>
    );
};

export default UserFormModal;
