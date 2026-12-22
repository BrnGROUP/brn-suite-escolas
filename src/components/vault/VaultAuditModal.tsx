import React, { useEffect, useState } from 'react';
import {
    FULL_PASS_CHECKLIST,
    VaultChecklist,
    VaultDocument,
    formatIsoDateBR,
    getChecklistPassedCount,
    isPreviewableImage,
    isPreviewablePdf,
} from '../../lib/documentSafeUtils';
import { formatCurrency } from '../../lib/printUtils';

interface VaultAuditModalProps {
    isOpen: boolean;
    docsQueue: VaultDocument[];
    currentIndex: number;
    onSelectIndex: (idx: number) => void;
    onClose: () => void;
    onSaveChecklist: (doc: VaultDocument, checklist: VaultChecklist) => Promise<boolean>;
    isSaving: boolean;
}

const EMPTY_CHECKLIST: VaultChecklist = {
    has_signature: false,
    has_stamp: false,
    is_legible: false,
    is_correct_value: false,
    is_correct_date: false,
    notes: '',
};

const CRITERIA: Array<{ key: keyof Omit<VaultChecklist, 'notes' | 'updated_at'>; label: string }> = [
    { key: 'has_signature', label: 'Possui Assinatura do Diretor / Responsáveis?' },
    { key: 'has_stamp', label: 'Possui Carimbo do Conselho / Atesto?' },
    { key: 'is_legible', label: 'Documento está legível e íntegro?' },
    { key: 'is_correct_value', label: 'Valor bate com o lançamento no sistema?' },
    { key: 'is_correct_date', label: 'Data está compatível com o semestre?' },
];

export const VaultAuditModal: React.FC<VaultAuditModalProps> = ({
    isOpen,
    docsQueue,
    currentIndex,
    onSelectIndex,
    onClose,
    onSaveChecklist,
    isSaving,
}) => {
    const doc = docsQueue[currentIndex] || null;
    const [draft, setDraft] = useState<VaultChecklist>(EMPTY_CHECKLIST);

    useEffect(() => {
        if (!doc) return;
        setDraft(doc.checklist ? { ...doc.checklist } : { ...EMPTY_CHECKLIST });
    }, [doc?.id]);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const inInput = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
            if (e.key === 'Escape') onClose();
            if (!inInput && e.key === 'ArrowRight' && currentIndex < docsQueue.length - 1) {
                onSelectIndex(currentIndex + 1);
            }
            if (!inInput && e.key === 'ArrowLeft' && currentIndex > 0) {
                onSelectIndex(currentIndex - 1);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, currentIndex, docsQueue.length, onClose, onSelectIndex]);

    if (!isOpen || !doc) return null;

    const hasPrev = currentIndex > 0;
    const hasNext = currentIndex < docsQueue.length - 1;
    const passedCount = getChecklistPassedCount(draft);
    const isPdf = isPreviewablePdf(doc.url, doc.name);
    const isImg = isPreviewableImage(doc.url, doc.name);

    const handleApproveAndNext = async () => {
        const nextChecklist: VaultChecklist = {
            ...FULL_PASS_CHECKLIST,
            notes: draft.notes || '',
        };
        setDraft(nextChecklist);
        const ok = await onSaveChecklist(doc, nextChecklist);
        if (ok) {
            if (hasNext) onSelectIndex(currentIndex + 1);
            else onClose();
        }
    };

    const handleSaveOnly = async () => {
        const ok = await onSaveChecklist(doc, draft);
        if (ok) {
            if (hasNext) onSelectIndex(currentIndex + 1);
            else onClose();
        }
    };

    return (
        <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-2 sm:p-4 bg-black/90 backdrop-blur-md"
            onClick={onClose}
        >
            <div
                className="w-full max-w-6xl h-[92vh] bg-[#0b121b] border border-cyan-500/25 rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-5 py-4 border-b border-white/10 bg-[#0f172a] flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${doc.has_full_packet ? 'bg-emerald-500/20 text-emerald-400' : 'bg-cyan-500/15 text-cyan-400'}`}>
                            <span className="material-symbols-outlined">{doc.has_full_packet ? 'folder_zip' : 'fact_check'}</span>
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-sm sm:text-base font-black text-white truncate max-w-[280px] sm:max-w-[460px]">
                                    {doc.name}
                                </h3>
                                <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${doc.has_full_packet ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-cyan-500/15 text-cyan-300'}`}>
                                    {doc.category}
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400 truncate">
                                {doc.school_name} • {doc.program_name} • {formatCurrency(doc.value)}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <div className="inline-flex items-center gap-1 bg-black/40 border border-white/10 rounded-xl p-1">
                            <button
                                type="button"
                                disabled={!hasPrev}
                                onClick={() => onSelectIndex(currentIndex - 1)}
                                className="w-8 h-8 rounded-lg hover:bg-white/10 text-slate-300 disabled:opacity-30 flex items-center justify-center transition-all"
                                title="Arquivo anterior (←)"
                            >
                                <span className="material-symbols-outlined text-lg">chevron_left</span>
                            </button>
                            <span className="px-2 text-[11px] font-black text-slate-300 font-mono">
                                {currentIndex + 1} / {docsQueue.length}
                            </span>
                            <button
                                type="button"
                                disabled={!hasNext}
                                onClick={() => onSelectIndex(currentIndex + 1)}
                                className="w-8 h-8 rounded-lg hover:bg-white/10 text-slate-300 disabled:opacity-30 flex items-center justify-center transition-all"
                                title="Próximo arquivo (→)"
                            >
                                <span className="material-symbols-outlined text-lg">chevron_right</span>
                            </button>
                        </div>

                        <a
                            href={doc.url}
                            target="_blank"
                            rel="noreferrer"
                            className="h-9 px-3 rounded-xl bg-white/5 hover:bg-white/15 text-slate-200 text-[11px] font-bold flex items-center gap-1.5 border border-white/10 transition-all"
                        >
                            <span className="material-symbols-outlined text-base">open_in_new</span>
                            <span className="hidden sm:inline">Nova Aba</span>
                        </a>

                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Fechar estação de conferência"
                            className="w-9 h-9 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
                        >
                            <span className="material-symbols-outlined">close</span>
                        </button>
                    </div>
                </div>

                {/* Split Body */}
                <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
                    {/* Left 7 cols: Live Preview */}
                    <div className="lg:col-span-7 bg-[#060a0f] border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col min-h-[300px] lg:min-h-0 overflow-hidden">
                        {isPdf ? (
                            <iframe
                                key={doc.url}
                                src={`${doc.url}#toolbar=1&navpanes=0`}
                                title={doc.name}
                                className="w-full h-full flex-1 border-0 bg-slate-950"
                            />
                        ) : isImg ? (
                            <div className="flex-1 overflow-auto flex items-center justify-center p-4 bg-black/50">
                                <img
                                    src={doc.url}
                                    alt={doc.name}
                                    className="max-w-full max-h-full object-contain rounded-xl shadow-2xl"
                                />
                            </div>
                        ) : (
                            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-4">
                                <div className="w-16 h-16 rounded-2xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
                                    <span className="material-symbols-outlined text-4xl">description</span>
                                </div>
                                <div className="space-y-1 max-w-sm">
                                    <p className="text-sm font-bold text-white">{doc.name}</p>
                                    <p className="text-xs text-slate-400">
                                        Este formato não possui visualização embutida direta. Clique abaixo para abrir ou baixar o arquivo.
                                    </p>
                                </div>
                                <a
                                    href={doc.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="px-5 h-10 rounded-xl bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all"
                                >
                                    <span className="material-symbols-outlined text-base">download</span>
                                    Abrir / Baixar Arquivo
                                </a>
                            </div>
                        )}
                    </div>

                    {/* Right 5 cols: Context + Checklist */}
                    <div className="lg:col-span-5 flex flex-col min-h-0 overflow-y-auto p-5 sm:p-6 gap-5 custom-scrollbar bg-[#0f172a]">
                        {/* Context Summary */}
                        <div className="bg-black/30 border border-white/5 rounded-2xl p-4 space-y-2 text-xs">
                            <p className="font-black text-white uppercase leading-snug">{doc.entry_description}</p>
                            <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                                <div>
                                    <span className="text-slate-500 block text-[9px] font-black uppercase">Fornecedor</span>
                                    <span className="text-slate-200 font-bold truncate block">{doc.supplier_name}</span>
                                </div>
                                <div>
                                    <span className="text-slate-500 block text-[9px] font-black uppercase">Data / Valor</span>
                                    <span className="text-slate-200 font-mono font-bold">
                                        {formatIsoDateBR(doc.entry_date)} • {formatCurrency(doc.value)}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Checklist Items */}
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                    Critérios de Conferência ({passedCount}/5)
                                </h4>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setDraft((d) => ({
                                            ...(passedCount === 5 ? EMPTY_CHECKLIST : FULL_PASS_CHECKLIST),
                                            notes: d.notes,
                                        }))
                                    }
                                    className="text-[10px] font-black text-cyan-400 hover:text-cyan-300 uppercase tracking-wider"
                                >
                                    {passedCount === 5 ? 'Desmarcar todos' : 'Marcar todos'}
                                </button>
                            </div>

                            {CRITERIA.map((c) => {
                                const isChecked = Boolean(draft[c.key]);
                                return (
                                    <label
                                        key={c.key}
                                        className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${
                                            isChecked
                                                ? 'bg-emerald-500/10 border-emerald-500/30 text-white'
                                                : 'bg-white/[0.02] border-white/5 text-slate-300 hover:border-white/15'
                                        }`}
                                    >
                                        <span className="text-xs font-semibold pr-3">{c.label}</span>
                                        <input
                                            type="checkbox"
                                            checked={isChecked}
                                            onChange={(e) =>
                                                setDraft((prev) => ({ ...prev, [c.key]: e.target.checked }))
                                            }
                                            className="w-4 h-4 rounded accent-emerald-500 shrink-0 cursor-pointer"
                                        />
                                    </label>
                                );
                            })}
                        </div>

                        {/* Notes */}
                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="vault_audit_notes" className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                Observações / Ressalvas Técnicas
                            </label>
                            <textarea
                                id="vault_audit_notes"
                                rows={3}
                                value={draft.notes || ''}
                                onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
                                placeholder="Ex: Faltou assinatura do 2º conselheiro ou carimbo de quitação..."
                                className="bg-black/30 border border-white/10 rounded-xl p-3 text-xs text-white placeholder:text-slate-600 outline-none focus:border-cyan-500 resize-none"
                            />
                        </div>

                        {/* Action Buttons */}
                        <div className="mt-auto pt-2 flex flex-col gap-2.5">
                            <button
                                type="button"
                                disabled={isSaving}
                                onClick={handleApproveAndNext}
                                className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black uppercase tracking-wider text-xs shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                            >
                                <span className="material-symbols-outlined text-lg">verified</span>
                                {isSaving
                                    ? 'Salvando...'
                                    : hasNext
                                        ? 'Aprovar Tudo (5/5) e Próximo'
                                        : 'Aprovar Tudo (5/5) e Concluir'}
                            </button>

                            <button
                                type="button"
                                disabled={isSaving}
                                onClick={handleSaveOnly}
                                className="w-full h-10 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 font-bold text-xs uppercase tracking-wider transition-all disabled:opacity-50"
                            >
                                {hasNext ? 'Salvar Conferência Atual e Avançar' : 'Salvar Conferência Atual'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
