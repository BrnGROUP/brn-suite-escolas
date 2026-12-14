import React, { useEffect, useState } from 'react';
import {
    ProgramClosureDocExtras,
    ProgramClosureDocumentBundle,
    ReconciliationAdjustmentItem,
} from '../../lib/closure';
import { formatCurrency } from '../../lib/printUtils';

interface ClosureDocExtrasModalProps {
    isOpen: boolean;
    onClose: () => void;
    bundle: ProgramClosureDocumentBundle;
    initialExtras: ProgramClosureDocExtras;
    isSaving: boolean;
    onSave: (extras: ProgramClosureDocExtras) => Promise<void>;
}

const ClosureDocExtrasModal: React.FC<ClosureDocExtrasModalProps> = ({
    isOpen,
    onClose,
    bundle,
    initialExtras,
    isSaving,
    onSave,
}) => {
    const [form, setForm] = useState<ProgramClosureDocExtras>({});

    useEffect(() => {
        if (isOpen) {
            setForm({
                memoNumber: initialExtras.memoNumber || '',
                issueDate: initialExtras.issueDate || new Date().toISOString().split('T')[0],
                ownResourcesCusteio: initialExtras.ownResourcesCusteio || 0,
                ownResourcesCapital: initialExtras.ownResourcesCapital || 0,
                returnedBalanceCusteio: initialExtras.returnedBalanceCusteio || 0,
                returnedBalanceCapital: initialExtras.returnedBalanceCapital || 0,
                bankStatementBalance:
                    initialExtras.bankStatementBalance !== undefined && initialExtras.bankStatementBalance !== null
                        ? initialExtras.bankStatementBalance
                        : bundle.summary.finalBalanceTotal,
                unlistedCredits: initialExtras.unlistedCredits || [],
                unlistedDebits: initialExtras.unlistedDebits || [],
                restosAPagar: initialExtras.restosAPagar || [],
                syntheticPeriodMode:
                    initialExtras.syntheticPeriodMode || (bundle.semesterNumber === 1 ? '1º SEMESTRE' : '2º SEMESTRE'),
                managementType: initialExtras.managementType || 'DESCENTRALIZADA',
                studentsPublic: initialExtras.studentsPublic || 0,
                studentsPhilanthropic: initialExtras.studentsPhilanthropic || 0,
                daysServed: initialExtras.daysServed || 0,
                mealsServed: initialExtras.mealsServed ?? null,
            });
        }
    }, [isOpen, initialExtras, bundle.summary.finalBalanceTotal, bundle.semesterNumber]);

    if (!isOpen) return null;

    const addAdjustment = (key: 'unlistedCredits' | 'unlistedDebits' | 'restosAPagar') => {
        setForm((prev) => ({
            ...prev,
            [key]: [...(prev[key] || []), { history: '', value: 0 }],
        }));
    };

    const updateAdjustment = (
        key: 'unlistedCredits' | 'unlistedDebits' | 'restosAPagar',
        idx: number,
        field: keyof ReconciliationAdjustmentItem,
        value: string | number
    ) => {
        setForm((prev) => {
            const list = [...(prev[key] || [])];
            list[idx] = { ...list[idx]!, [field]: value };
            return { ...prev, [key]: list };
        });
    };

    const removeAdjustment = (key: 'unlistedCredits' | 'unlistedDebits' | 'restosAPagar', idx: number) => {
        setForm((prev) => ({
            ...prev,
            [key]: (prev[key] || []).filter((_, i) => i !== idx),
        }));
    };

    const totalCredits = (form.unlistedCredits || []).reduce((s, i) => s + (Number(i.value) || 0), 0);
    const totalDebits = (form.unlistedDebits || []).reduce((s, i) => s + (Number(i.value) || 0), 0);
    const totalRestos = (form.restosAPagar || []).reduce((s, i) => s + (Number(i.value) || 0), 0);
    const previewAccountingBalance =
        Number(form.bankStatementBalance || 0) + totalCredits - (totalDebits + totalRestos);

    const studentsTotal = (Number(form.studentsPublic) || 0) + (Number(form.studentsPhilanthropic) || 0);
    const computedMeals =
        form.mealsServed !== null && form.mealsServed !== undefined
            ? Number(form.mealsServed)
            : studentsTotal * (Number(form.daysServed) || 0);

    const handleSubmit = async () => {
        await onSave(form);
        onClose();
    };

    const renderAdjustmentList = (
        title: string,
        key: 'unlistedCredits' | 'unlistedDebits' | 'restosAPagar'
    ) => (
        <div className="space-y-2">
            <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">{title}</span>
                <button
                    type="button"
                    onClick={() => addAdjustment(key)}
                    className="text-[10px] font-black uppercase text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
                >
                    <span className="material-symbols-outlined text-sm">add</span> Adicionar
                </button>
            </div>
            {(form[key] || []).map((item, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                        type="text"
                        placeholder="Histórico (ex.: Recomposição de saldo...)"
                        value={item.history}
                        onChange={(e) => updateAdjustment(key, idx, 'history', e.target.value)}
                        className="sm:col-span-8 bg-[#111a22] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-primary"
                    />
                    <input
                        type="number"
                        step="0.01"
                        placeholder="0,00"
                        value={item.value || ''}
                        onChange={(e) => updateAdjustment(key, idx, 'value', parseFloat(e.target.value) || 0)}
                        className="sm:col-span-3 bg-[#111a22] border border-white/10 rounded-xl px-3 py-2 text-xs text-white text-right font-mono outline-none focus:border-primary"
                    />
                    <button
                        type="button"
                        onClick={() => removeAdjustment(key, idx)}
                        className="sm:col-span-1 h-9 rounded-xl bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white flex items-center justify-center"
                        title="Remover item"
                    >
                        <span className="material-symbols-outlined text-sm">delete</span>
                    </button>
                </div>
            ))}
        </div>
    );

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
            <div className="w-full max-w-2xl max-h-[90vh] bg-[#0f172a] border border-white/10 rounded-3xl overflow-hidden shadow-2xl flex flex-col">
                <div className="px-6 py-5 border-b border-white/10 bg-white/[0.03] flex items-center justify-between gap-4">
                    <div>
                        <h3 className="text-base font-black text-white uppercase tracking-wide">
                            Dados Complementares — {bundle.programName}
                        </h3>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            {bundle.school.name} • {bundle.semesterLabel}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center"
                    >
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
                    {/* 1. Memorando & Datas */}
                    <div className="space-y-3">
                        <h4 className="text-[11px] font-black uppercase tracking-widest text-primary">
                            1. Memorando e Emissão
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Nº do Memorando</label>
                                <input
                                    type="text"
                                    placeholder="Ex: 01/2026"
                                    value={form.memoNumber || ''}
                                    onChange={(e) => setForm((p) => ({ ...p, memoNumber: e.target.value }))}
                                    className="w-full bg-[#111a22] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Data de Emissão dos Documentos</label>
                                <input
                                    type="date"
                                    value={form.issueDate || ''}
                                    onChange={(e) => setForm((p) => ({ ...p, issueDate: e.target.value }))}
                                    className="w-full bg-[#111a22] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-primary"
                                />
                            </div>
                        </div>
                    </div>

                    {/* 2. Conciliação Bancária FNDE */}
                    <div className="space-y-3 pt-4 border-t border-white/10">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-[11px] font-black uppercase tracking-widest text-cyan-400">
                                2. Conciliação Bancária (Modelo FNDE)
                            </h4>
                            <span className="text-[10px] font-mono text-slate-400">
                                Saldo no Sistema: <strong className="text-emerald-400">{formatCurrency(bundle.summary.finalBalanceTotal)}</strong>
                            </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                            <div>
                                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                                    Campo 11 — Saldo do Extrato Bancário (R$)
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={form.bankStatementBalance ?? ''}
                                    onChange={(e) =>
                                        setForm((p) => ({
                                            ...p,
                                            bankStatementBalance: e.target.value === '' ? null : parseFloat(e.target.value),
                                        }))
                                    }
                                    className="w-full bg-[#111a22] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono outline-none focus:border-primary"
                                />
                            </div>
                            <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex justify-between items-center text-xs">
                                <span className="text-slate-400 text-[10px] font-bold uppercase">Campo 15 — Saldo Contábil</span>
                                <span className="font-mono font-black text-emerald-400">{formatCurrency(previewAccountingBalance)}</span>
                            </div>
                        </div>

                        {renderAdjustmentList('Campo 12 — Créditos não demonstrados no extrato', 'unlistedCredits')}
                        {renderAdjustmentList('Campo 13 — Débitos não demonstrados no extrato', 'unlistedDebits')}
                        {renderAdjustmentList('Campo 14 — Restos a pagar processados', 'restosAPagar')}
                    </div>

                    {/* 3. Execução Física (Somente PNAE / Mais Merenda) */}
                    {(bundle.isPnae || bundle.isMaisMerenda) && (
                        <div className="space-y-3 pt-4 border-t border-white/10">
                            <h4 className="text-[11px] font-black uppercase tracking-widest text-emerald-400">
                                3. Execução Física — Demonstrativo Sintético ({bundle.isPnae ? 'PNAE' : 'Mais Merenda'})
                            </h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Período Marcado</label>
                                    <select
                                        value={form.syntheticPeriodMode || '1º SEMESTRE'}
                                        onChange={(e) => setForm((p) => ({ ...p, syntheticPeriodMode: e.target.value as any }))}
                                        className="w-full bg-[#111a22] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white outline-none focus:border-primary"
                                    >
                                        <option value="1º SEMESTRE">1º SEMESTRE</option>
                                        <option value="2º SEMESTRE">2º SEMESTRE</option>
                                        <option value="ANUAL">ANUAL</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Forma de Gestão</label>
                                    <select
                                        value={form.managementType || 'DESCENTRALIZADA'}
                                        onChange={(e) => setForm((p) => ({ ...p, managementType: e.target.value as any }))}
                                        className="w-full bg-[#111a22] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white outline-none focus:border-primary"
                                    >
                                        <option value="DESCENTRALIZADA">DESCENTRALIZADA</option>
                                        <option value="CENTRALIZADA">CENTRALIZADA</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">15.1 — Alunos Atendidos (Rede Pública)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={form.studentsPublic || ''}
                                        onChange={(e) => setForm((p) => ({ ...p, studentsPublic: parseInt(e.target.value, 10) || 0 }))}
                                        className="w-full bg-[#111a22] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono outline-none focus:border-primary"
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">16 — Nº de Dias Atendidos</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={form.daysServed || ''}
                                        onChange={(e) => setForm((p) => ({ ...p, daysServed: parseInt(e.target.value, 10) || 0 }))}
                                        className="w-full bg-[#111a22] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono outline-none focus:border-primary"
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                                        17 — Nº de Refeições (vazio = Alunos × Dias)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        placeholder={String(studentsTotal * (Number(form.daysServed) || 0))}
                                        value={form.mealsServed ?? ''}
                                        onChange={(e) =>
                                            setForm((p) => ({
                                                ...p,
                                                mealsServed: e.target.value === '' ? null : parseInt(e.target.value, 10) || 0,
                                            }))
                                        }
                                        className="w-full bg-[#111a22] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono outline-none focus:border-primary"
                                    />
                                </div>
                                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex flex-col justify-center">
                                    <span className="text-[9px] text-emerald-300 font-black uppercase">18 — Custo Médio Estimado</span>
                                    <span className="text-sm font-mono font-black text-white">
                                        {computedMeals > 0
                                            ? formatCurrency((bundle.syntheticMeal?.foodExpense || 0) / computedMeals)
                                            : 'R$ 0,00'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                <div className="px-6 py-4 border-t border-white/10 bg-white/[0.02] flex justify-end gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold uppercase"
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        disabled={isSaving}
                        onClick={handleSubmit}
                        className="px-6 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-black uppercase tracking-wider disabled:opacity-50 inline-flex items-center gap-2"
                    >
                        <span className="material-symbols-outlined text-base">{isSaving ? 'sync' : 'save'}</span>
                        {isSaving ? 'Salvando...' : 'Salvar Dados'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ClosureDocExtrasModal;
