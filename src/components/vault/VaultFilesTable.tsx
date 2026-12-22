import React from 'react';
import {
    VaultDocument,
    formatIsoDateBR,
    getChecklistPassedCount,
    getChecklistStatus,
} from '../../lib/documentSafeUtils';
import { formatCurrency } from '../../lib/printUtils';

interface VaultFilesTableProps {
    documents: VaultDocument[];
    loading: boolean;
    page: number;
    pageSize: number;
    selectedDocIds: Set<string>;
    onToggleSelectDoc: (id: string) => void;
    onToggleSelectPage: (pageDocs: VaultDocument[]) => void;
    onOpenAudit: (doc: VaultDocument, list: VaultDocument[]) => void;
}

const ChecklistBadge: React.FC<{ doc: VaultDocument }> = ({ doc }) => {
    const status = getChecklistStatus(doc.checklist);
    if (status === 'validado') {
        return (
            <span className="inline-flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                <span className="material-symbols-outlined text-[14px]">verified</span>
                Validado
            </span>
        );
    }
    if (status === 'ressalvas') {
        const passed = getChecklistPassedCount(doc.checklist);
        return (
            <span
                title={doc.checklist?.notes || `${passed}/5 critérios atendidos`}
                className="inline-flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/25 text-amber-400 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider"
            >
                <span className="material-symbols-outlined text-[14px]">gpp_maybe</span>
                Ressalvas ({passed}/5)
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1.5 bg-slate-500/10 border border-slate-500/20 text-slate-400 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
            <span className="material-symbols-outlined text-[14px]">pending</span>
            Pendente
        </span>
    );
};

export const VaultFilesTable: React.FC<VaultFilesTableProps> = ({
    documents,
    loading,
    page,
    pageSize,
    selectedDocIds,
    onToggleSelectDoc,
    onToggleSelectPage,
    onOpenAudit,
}) => {
    const start = (page - 1) * pageSize;
    const paged = documents.slice(start, start + pageSize);
    const allPageSelected = paged.length > 0 && paged.every((d) => selectedDocIds.has(d.id));

    return (
        <div className="bg-card-dark rounded-3xl border border-surface-border overflow-hidden shadow-2xl">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left">
                    <thead>
                        <tr className="bg-surface-dark/60 border-b border-surface-border">
                            <th className="pl-5 pr-2 py-4 w-10">
                                <input
                                    type="checkbox"
                                    aria-label="Selecionar página atual"
                                    checked={allPageSelected}
                                    onChange={() => onToggleSelectPage(paged)}
                                    className="w-4 h-4 rounded border-slate-600 bg-slate-900 accent-cyan-500 cursor-pointer"
                                />
                            </th>
                            <th className="px-4 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Documento</th>
                            <th className="px-4 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Escola / Programa</th>
                            <th className="px-4 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Lançamento / Valor</th>
                            <th className="px-4 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-center">Checklist</th>
                            <th className="px-5 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-right">Ações</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-border/70">
                        {loading ? (
                            [1, 2, 3, 4].map((i) => (
                                <tr key={i} className="animate-pulse">
                                    <td colSpan={6} className="px-6 py-7">
                                        <div className="h-4 bg-surface-dark rounded w-full" />
                                    </td>
                                </tr>
                            ))
                        ) : paged.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-6 py-14 text-center text-slate-500 italic">
                                    Nenhum documento encontrado com os filtros aplicados.
                                </td>
                            </tr>
                        ) : (
                            paged.map((doc) => {
                                const isSelected = selectedDocIds.has(doc.id);
                                return (
                                    <tr
                                        key={doc.id}
                                        className={`group transition-colors ${
                                            doc.has_full_packet
                                                ? 'bg-emerald-500/[0.04] hover:bg-emerald-500/[0.08]'
                                                : isSelected
                                                    ? 'bg-cyan-500/[0.06] hover:bg-cyan-500/[0.09]'
                                                    : 'hover:bg-white/[0.02]'
                                        }`}
                                    >
                                        <td className="pl-5 pr-2 py-4">
                                            <input
                                                type="checkbox"
                                                aria-label={`Selecionar ${doc.name}`}
                                                checked={isSelected}
                                                onChange={() => onToggleSelectDoc(doc.id)}
                                                className="w-4 h-4 rounded border-slate-600 bg-slate-900 accent-cyan-500 cursor-pointer"
                                            />
                                        </td>
                                        <td className="px-4 py-4 max-w-[340px]">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div
                                                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                                        doc.has_full_packet
                                                            ? 'bg-emerald-500/20 text-emerald-400'
                                                            : 'bg-slate-800 text-slate-400 group-hover:text-cyan-400'
                                                    }`}
                                                >
                                                    <span className="material-symbols-outlined">
                                                        {doc.has_full_packet ? 'folder_zip' : 'description'}
                                                    </span>
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <span className={`text-sm font-bold block truncate ${doc.has_full_packet ? 'text-emerald-100' : 'text-white'}`}>
                                                        {doc.name}
                                                    </span>
                                                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                                        <span
                                                            className={`text-[9px] font-black uppercase tracking-wider ${
                                                                doc.has_full_packet
                                                                    ? 'px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                                                    : 'text-slate-400'
                                                            }`}
                                                        >
                                                            {doc.category}
                                                        </span>
                                                        {doc.supplier_name !== 'Sem fornecedor' && (
                                                            <>
                                                                <span className="text-slate-700">•</span>
                                                                <span className="text-[10px] text-cyan-400/80 font-bold uppercase truncate max-w-[160px]">
                                                                    {doc.supplier_name}
                                                                </span>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-4">
                                            <div className="flex flex-col min-w-0">
                                                <span className="text-xs text-white font-bold line-clamp-1">{doc.school_name}</span>
                                                <span className="text-[10px] text-sky-400 font-semibold flex items-center gap-1 mt-0.5 truncate">
                                                    <span className="material-symbols-outlined text-[12px]">account_balance</span>
                                                    {doc.program_name}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-4">
                                            <div className="flex flex-col">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs text-white font-mono font-bold">
                                                        {formatIsoDateBR(doc.entry_date)}
                                                    </span>
                                                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-black font-mono ${doc.entry_type === 'Entrada' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-white/5 text-slate-200'}`}>
                                                        {formatCurrency(doc.value)}
                                                    </span>
                                                </div>
                                                <span className="text-[10px] text-slate-400 italic line-clamp-1 max-w-[200px] mt-1">
                                                    {doc.entry_description}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-4 text-center">
                                            <ChecklistBadge doc={doc} />
                                        </td>
                                        <td className="px-5 py-4 text-right">
                                            <div className="flex items-center justify-end gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => onOpenAudit(doc, documents)}
                                                    className="w-9 h-9 rounded-xl bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500 hover:text-slate-950 transition-all flex items-center justify-center border border-cyan-500/25"
                                                    title="Visualizar & Conferir (Split-Screen)"
                                                >
                                                    <span className="material-symbols-outlined text-[19px]">fact_check</span>
                                                </button>
                                                <a
                                                    href={doc.url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="w-9 h-9 rounded-xl bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white transition-all flex items-center justify-center border border-white/5"
                                                    title="Abrir em nova aba"
                                                >
                                                    <span className="material-symbols-outlined text-[18px]">open_in_new</span>
                                                </a>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden p-4 space-y-3">
                {loading ? (
                    [1, 2, 3].map((i) => <div key={i} className="h-36 bg-white/5 rounded-2xl animate-pulse" />)
                ) : paged.length === 0 ? (
                    <div className="py-12 text-center text-slate-500 italic">Nenhum documento encontrado.</div>
                ) : (
                    paged.map((doc) => {
                        const isSelected = selectedDocIds.has(doc.id);
                        return (
                            <div
                                key={doc.id}
                                className={`rounded-2xl p-4 space-y-3 border ${
                                    doc.has_full_packet
                                        ? 'bg-emerald-500/10 border-emerald-500/35'
                                        : isSelected
                                            ? 'bg-cyan-500/10 border-cyan-500/35'
                                            : 'bg-white/[0.03] border-white/5'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-start gap-2.5 min-w-0">
                                        <input
                                            type="checkbox"
                                            aria-label={`Selecionar ${doc.name}`}
                                            checked={isSelected}
                                            onChange={() => onToggleSelectDoc(doc.id)}
                                            className="mt-1 w-4 h-4 rounded border-slate-600 bg-slate-900 accent-cyan-500 shrink-0"
                                        />
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold text-white truncate">{doc.name}</p>
                                            <p className="text-[10px] font-black uppercase text-cyan-400">{doc.category}</p>
                                        </div>
                                    </div>
                                    <ChecklistBadge doc={doc} />
                                </div>

                                <div className="text-xs text-slate-300 space-y-1 pt-2 border-t border-white/5">
                                    <p className="font-bold truncate">{doc.school_name}</p>
                                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                                        <span>{formatIsoDateBR(doc.entry_date)} • {doc.program_name}</span>
                                        <span className="font-mono font-black text-white">{formatCurrency(doc.value)}</span>
                                    </div>
                                </div>

                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => onOpenAudit(doc, documents)}
                                        className="flex-1 h-10 bg-cyan-500/15 border border-cyan-500/30 rounded-xl text-cyan-300 font-bold text-xs flex items-center justify-center gap-1.5"
                                    >
                                        <span className="material-symbols-outlined text-base">fact_check</span>
                                        Conferir
                                    </button>
                                    <a
                                        href={doc.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="w-11 h-10 bg-slate-800 rounded-xl flex items-center justify-center text-white border border-white/5"
                                    >
                                        <span className="material-symbols-outlined text-lg">open_in_new</span>
                                    </a>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
};
