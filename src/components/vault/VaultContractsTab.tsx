import React, { useMemo, useState } from 'react';
import { VaultContractRecord, formatIsoDateBR } from '../../lib/documentSafeUtils';
import { formatCurrency } from '../../lib/printUtils';
import { VaultPagination } from './VaultPagination';

interface VaultContractsTabProps {
    contracts: VaultContractRecord[];
    loading: boolean;
}

export const VaultContractsTab: React.FC<VaultContractsTabProps> = ({
    contracts,
    loading,
}) => {
    const [statusFilter, setStatusFilter] = useState<'all' | 'Ativo' | 'Encerrado' | 'Suspenso'>('all');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    const filtered = useMemo(() => {
        if (statusFilter === 'all') return contracts;
        return contracts.filter((c) => c.status === statusFilter);
    }, [contracts, statusFilter]);

    const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
                {(['all', 'Ativo', 'Encerrado', 'Suspenso'] as const).map((st) => (
                    <button
                        key={st}
                        type="button"
                        onClick={() => {
                            setStatusFilter(st);
                            setPage(1);
                        }}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                            statusFilter === st
                                ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                                : 'bg-card-dark/50 border-white/10 text-slate-400 hover:text-white'
                        }`}
                    >
                        {st === 'all' ? `Todos (${contracts.length})` : st}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                        <div key={i} className="h-28 bg-card-dark/50 rounded-2xl animate-pulse" />
                    ))}
                </div>
            ) : filtered.length === 0 ? (
                <div className="bg-card-dark/40 border border-surface-border rounded-3xl p-12 text-center flex flex-col items-center gap-2 text-slate-500">
                    <span className="material-symbols-outlined text-4xl opacity-40">history_edu</span>
                    <p className="text-sm font-bold">Nenhum contrato encontrado para o recorte selecionado.</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {paged.map((c) => (
                        <div
                            key={c.id}
                            className="bg-card-dark border border-surface-border hover:border-cyan-500/30 rounded-2xl p-4 sm:p-5 space-y-3 transition-all"
                        >
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                <div className="min-w-0 space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        {c.contract_number && (
                                            <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[10px] font-black font-mono">
                                                Contrato {c.contract_number}
                                            </span>
                                        )}
                                        <h3 className="text-sm font-black text-white uppercase truncate">
                                            {c.description}
                                        </h3>
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                                                c.status === 'Ativo'
                                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                                    : c.status === 'Suspenso'
                                                        ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                                                        : 'bg-slate-500/15 border-slate-500/30 text-slate-400'
                                            }`}
                                        >
                                            {c.status}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                                        <span className="font-bold text-slate-200 flex items-center gap-1">
                                            <span className="material-symbols-outlined text-[14px] text-cyan-400">school</span>
                                            {c.school_name}
                                        </span>
                                        <span className="text-sky-400 font-bold">{c.program_name}</span>
                                        <span>{c.supplier_name}</span>
                                        <span className="font-mono">
                                            Vigência: {formatIsoDateBR(c.start_date)} → {formatIsoDateBR(c.end_date)}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex items-center gap-4 shrink-0 text-right">
                                    {c.monthly_value > 0 && (
                                        <div>
                                            <span className="text-[9px] font-black uppercase text-slate-500 block">Mensal</span>
                                            <span className="text-xs font-bold font-mono text-slate-300">
                                                {formatCurrency(c.monthly_value)}
                                            </span>
                                        </div>
                                    )}
                                    <div>
                                        <span className="text-[9px] font-black uppercase text-slate-500 block">Valor Total</span>
                                        <span className="text-sm font-black font-mono text-white">
                                            {formatCurrency(c.total_value)}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {c.attachments.length > 0 ? (
                                <div className="pt-3 border-t border-white/5 flex flex-wrap gap-2">
                                    {c.attachments.map((att, idx) => (
                                        <a
                                            key={att.id || idx}
                                            href={att.url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-cyan-500/20 border border-white/10 hover:border-cyan-500/35 text-xs text-slate-200 transition-all"
                                        >
                                            <span className="material-symbols-outlined text-sm text-cyan-400">description</span>
                                            <span className="max-w-[220px] truncate font-semibold">
                                                {att.name || att.category || 'Documento'}
                                            </span>
                                            {att.category && (
                                                <span className="text-[9px] font-black uppercase text-slate-400">
                                                    ({att.category})
                                                </span>
                                            )}
                                        </a>
                                    ))}
                                </div>
                            ) : (
                                <p className="pt-2 border-t border-white/5 text-[11px] text-slate-500 italic">
                                    Nenhum documento técnico anexado à cotação inicial deste contrato ainda.
                                </p>
                            )}
                        </div>
                    ))}
                </div>
            )}

            <VaultPagination
                page={page}
                pageSize={pageSize}
                totalItems={filtered.length}
                itemLabel="contratos"
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
            />
        </div>
    );
};
