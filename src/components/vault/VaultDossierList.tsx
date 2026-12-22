import React, { useState } from 'react';
import {
    VaultDocument,
    VaultDossier,
    formatIsoDateBR,
    getChecklistPassedCount,
    getChecklistStatus,
} from '../../lib/documentSafeUtils';
import { formatCurrency } from '../../lib/printUtils';

interface VaultDossierListProps {
    dossiers: VaultDossier[];
    loading: boolean;
    page: number;
    pageSize: number;
    selectedDocIds: Set<string>;
    onToggleSelectDoc: (id: string) => void;
    onOpenAudit: (doc: VaultDocument, siblings: VaultDocument[]) => void;
    onValidateDossier: (dossier: VaultDossier) => void;
    onExportDossierZip: (dossier: VaultDossier) => void;
    isSaving: boolean;
    isExportingZip: boolean;
}

const CompletenessChip: React.FC<{ label: string; ok: boolean; highlight?: boolean }> = ({
    label,
    ok,
    highlight = false,
}) => (
    <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border ${
            ok
                ? highlight
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                    : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
                : 'bg-white/[0.02] border-white/5 text-slate-600'
        }`}
    >
        <span className="material-symbols-outlined text-[11px]">{ok ? 'check_circle' : 'radio_button_unchecked'}</span>
        {label}
    </span>
);

const DocStatusPill: React.FC<{ doc: VaultDocument }> = ({ doc }) => {
    const status = getChecklistStatus(doc.checklist);
    if (status === 'validado') {
        return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-black uppercase">
                <span className="material-symbols-outlined text-[13px]">verified</span>
                Validado
            </span>
        );
    }
    if (status === 'ressalvas') {
        const count = getChecklistPassedCount(doc.checklist);
        return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[10px] font-black uppercase">
                <span className="material-symbols-outlined text-[13px]">gpp_maybe</span>
                Ressalvas ({count}/5)
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-500/10 border border-slate-500/20 text-slate-400 text-[10px] font-black uppercase">
            <span className="material-symbols-outlined text-[13px]">pending</span>
            Pendente
        </span>
    );
};

export const VaultDossierList: React.FC<VaultDossierListProps> = ({
    dossiers,
    loading,
    page,
    pageSize,
    selectedDocIds,
    onToggleSelectDoc,
    onOpenAudit,
    onValidateDossier,
    onExportDossierZip,
    isSaving,
    isExportingZip,
}) => {
    const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

    const toggleExpand = (key: string) => {
        setExpandedKeys((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    if (loading) {
        return (
            <div className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-28 rounded-2xl bg-card-dark/50 border border-white/5 animate-pulse" />
                ))}
            </div>
        );
    }

    if (dossiers.length === 0) {
        return (
            <div className="bg-card-dark/40 border border-surface-border rounded-3xl p-14 text-center flex flex-col items-center gap-3">
                <span className="material-symbols-outlined text-4xl text-slate-600">folder_off</span>
                <p className="text-sm font-bold text-slate-400">Nenhum dossiê encontrado para os filtros aplicados.</p>
            </div>
        );
    }

    const start = (page - 1) * pageSize;
    const paged = dossiers.slice(start, start + pageSize);

    return (
        <div className="space-y-3">
            {paged.map((dossier) => {
                const isExpanded = expandedKeys.has(dossier.key);
                const totalDocs = dossier.documents.length;
                const allValidated = totalDocs > 0 && dossier.validatedCount === totalDocs;

                return (
                    <div
                        key={dossier.key}
                        className={`bg-card-dark border rounded-2xl overflow-hidden transition-all ${
                            dossier.is_suspended
                                ? 'border-rose-500/40 border-l-4 border-l-rose-500'
                                : dossier.completeness.hasFullPacket
                                    ? 'border-emerald-500/25 hover:border-emerald-500/45'
                                    : 'border-surface-border hover:border-cyan-500/30'
                        }`}
                    >
                        {/* Dossier Header */}
                        <div
                            role="button"
                            tabIndex={0}
                            onClick={() => toggleExpand(dossier.key)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    toggleExpand(dossier.key);
                                }
                            }}
                            className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer hover:bg-white/[0.02] transition-colors"
                        >
                            <div className="flex items-start gap-3.5 min-w-0 flex-1">
                                <div
                                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                                        allValidated
                                            ? 'bg-emerald-500/15 text-emerald-400'
                                            : dossier.completeness.hasFullPacket
                                                ? 'bg-emerald-500/10 text-emerald-300'
                                                : 'bg-cyan-500/10 text-cyan-400'
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-2xl">
                                        {allValidated ? 'task_alt' : dossier.completeness.hasFullPacket ? 'folder_zip' : 'folder_open'}
                                    </span>
                                </div>

                                <div className="min-w-0 flex-1 space-y-1.5">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className={`text-sm font-black uppercase truncate ${dossier.is_suspended ? 'line-through text-slate-400' : 'text-white'}`}>
                                            {dossier.description}
                                        </h3>
                                        {dossier.is_suspended && (
                                            <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-black uppercase">
                                                Suspenso
                                            </span>
                                        )}
                                        {dossier.completeness.hasFullPacket && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[9px] font-black uppercase">
                                                <span className="material-symbols-outlined text-[11px]">folder_zip</span>
                                                Prestação Completa
                                            </span>
                                        )}
                                        <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-300 text-[9px] font-black uppercase">
                                            {totalDocs} {totalDocs === 1 ? 'arquivo' : 'arquivos'}
                                        </span>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                                        <span className="flex items-center gap-1 font-bold text-slate-200">
                                            <span className="material-symbols-outlined text-[14px] text-cyan-400">school</span>
                                            {dossier.school_name}
                                        </span>
                                        <span className="flex items-center gap-1 text-sky-400 font-bold">
                                            <span className="material-symbols-outlined text-[14px]">account_balance</span>
                                            {dossier.program_name}
                                        </span>
                                        {dossier.supplier_name !== 'Sem fornecedor' && (
                                            <span className="flex items-center gap-1">
                                                <span className="material-symbols-outlined text-[14px]">store</span>
                                                {dossier.supplier_name}
                                            </span>
                                        )}
                                        <span className="flex items-center gap-1 font-mono">
                                            <span className="material-symbols-outlined text-[14px]">calendar_today</span>
                                            {formatIsoDateBR(dossier.date)}
                                        </span>
                                        {dossier.document_number && (
                                            <span className="font-mono text-slate-300">NF {dossier.document_number}</span>
                                        )}
                                    </div>

                                    {/* Completeness strip */}
                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                        <CompletenessChip label="NF" ok={dossier.completeness.hasInvoice || dossier.completeness.hasFullPacket} />
                                        <CompletenessChip label="Comprovante" ok={dossier.completeness.hasVoucher} />
                                        <CompletenessChip label="Certidões" ok={dossier.completeness.hasCerts || dossier.completeness.hasFullPacket} />
                                        <CompletenessChip label="CNPJ" ok={dossier.completeness.hasCnpj || dossier.completeness.hasFullPacket} />
                                        <CompletenessChip label="Dossiê Final" ok={dossier.completeness.hasFullPacket} highlight />
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-2 shrink-0 border-t lg:border-t-0 border-white/5 pt-3 lg:pt-0">
                                <div className="flex items-center gap-2.5">
                                    <span className="text-base font-black text-white font-mono">
                                        {formatCurrency(dossier.value)}
                                    </span>
                                    <span
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                            allValidated
                                                ? 'bg-emerald-500/15 text-emerald-400'
                                                : dossier.issuesCount > 0
                                                    ? 'bg-amber-500/15 text-amber-400'
                                                    : 'bg-slate-800 text-slate-300'
                                        }`}
                                    >
                                        {dossier.validatedCount}/{totalDocs} validados
                                    </span>
                                </div>

                                <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                    {!allValidated && (
                                        <button
                                            type="button"
                                            disabled={isSaving}
                                            onClick={() => onValidateDossier(dossier)}
                                            title="Aprovar 5/5 todos os arquivos deste dossiê"
                                            className="px-2.5 h-8 rounded-lg bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-slate-950 border border-emerald-500/25 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all disabled:opacity-50"
                                        >
                                            <span className="material-symbols-outlined text-[14px]">done_all</span>
                                            <span className="hidden sm:inline">Validar Dossiê</span>
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        disabled={isExportingZip}
                                        onClick={() => onExportDossierZip(dossier)}
                                        title="Baixar todos os arquivos deste dossiê em ZIP"
                                        className="px-2.5 h-8 rounded-lg bg-cyan-500/10 hover:bg-cyan-500 text-cyan-300 hover:text-slate-950 border border-cyan-500/25 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all disabled:opacity-50"
                                    >
                                        <span className="material-symbols-outlined text-[14px]">folder_zip</span>
                                        <span className="hidden sm:inline">ZIP</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => toggleExpand(dossier.key)}
                                        aria-label={isExpanded ? 'Recolher arquivos' : 'Expandir arquivos'}
                                        className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-all"
                                    >
                                        <span className={`material-symbols-outlined text-lg transition-transform ${isExpanded ? 'rotate-180' : ''}`}>
                                            expand_more
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Expanded Dossier Files */}
                        {isExpanded && (
                            <div className="border-t border-white/5 bg-black/25 p-3 sm:p-4 space-y-2 animate-in fade-in duration-150">
                                {dossier.documents.map((doc) => {
                                    const checked = selectedDocIds.has(doc.id);
                                    return (
                                        <div
                                            key={doc.id}
                                            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border transition-all ${
                                                doc.has_full_packet
                                                    ? 'bg-emerald-500/10 border-emerald-500/35'
                                                    : checked
                                                        ? 'bg-cyan-500/10 border-cyan-500/35'
                                                        : 'bg-surface-dark/80 border-white/5 hover:border-white/15'
                                            }`}
                                        >
                                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                                <input
                                                    type="checkbox"
                                                    aria-label={`Selecionar ${doc.name}`}
                                                    checked={checked}
                                                    onChange={() => onToggleSelectDoc(doc.id)}
                                                    className="w-4 h-4 rounded border-slate-600 bg-slate-900 accent-cyan-500 shrink-0 cursor-pointer"
                                                />
                                                <div
                                                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                                                        doc.has_full_packet
                                                            ? 'bg-emerald-500/20 text-emerald-400'
                                                            : 'bg-white/5 text-slate-400'
                                                    }`}
                                                >
                                                    <span className="material-symbols-outlined text-lg">
                                                        {doc.has_full_packet ? 'folder_zip' : 'description'}
                                                    </span>
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className={`text-xs font-bold truncate ${doc.has_full_packet ? 'text-emerald-100' : 'text-white'}`}>
                                                        {doc.name}
                                                    </p>
                                                    <div className="flex items-center gap-2 flex-wrap mt-0.5">
                                                        <span
                                                            className={`text-[9px] font-black uppercase tracking-wider ${
                                                                doc.has_full_packet
                                                                    ? 'px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                                                    : 'text-cyan-400'
                                                            }`}
                                                        >
                                                            {doc.category}
                                                        </span>
                                                        {doc.checklist?.notes?.trim() && (
                                                            <span
                                                                title={doc.checklist.notes}
                                                                className="text-[10px] text-amber-300 italic truncate max-w-[260px]"
                                                            >
                                                                Obs: {doc.checklist.notes}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pl-7 sm:pl-0">
                                                <DocStatusPill doc={doc} />
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => onOpenAudit(doc, dossier.documents)}
                                                        className="px-3 h-9 rounded-lg bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-slate-950 border border-cyan-500/30 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all"
                                                        title="Abrir Visualizador + Checklist"
                                                    >
                                                        <span className="material-symbols-outlined text-[16px]">fact_check</span>
                                                        Conferir
                                                    </button>
                                                    <a
                                                        href={doc.url}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white flex items-center justify-center border border-white/5 transition-all"
                                                        title="Abrir em nova aba"
                                                    >
                                                        <span className="material-symbols-outlined text-[17px]">open_in_new</span>
                                                    </a>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
};
