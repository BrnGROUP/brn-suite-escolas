import React, { useMemo, useState } from 'react';
import { VaultGapRecord, formatIsoDateBR } from '../../lib/documentSafeUtils';
import { formatCurrency } from '../../lib/printUtils';
import { VaultPagination } from './VaultPagination';

interface VaultGapsTabProps {
    gaps: VaultGapRecord[];
    loading: boolean;
    onGoToEntries: () => void;
    onGoToReports: () => void;
}

type GapTypeFilter = 'all' | 'Nota Fiscal' | 'Comprovante' | 'Certidões / CNPJ' | 'Prestação Completa';

export const VaultGapsTab: React.FC<VaultGapsTabProps> = ({
    gaps,
    loading,
    onGoToEntries,
    onGoToReports,
}) => {
    const [gapType, setGapType] = useState<GapTypeFilter>('all');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    const counts = useMemo(() => {
        let nf = 0;
        let comp = 0;
        let certs = 0;
        let full = 0;
        for (const g of gaps) {
            if (g.missingDocs.includes('Nota Fiscal')) nf++;
            if (g.missingDocs.includes('Comprovante')) comp++;
            if (g.missingDocs.includes('Certidões / CNPJ')) certs++;
            if (g.missingDocs.includes('Prestação Completa')) full++;
        }
        return { nf, comp, certs, full };
    }, [gaps]);

    const filtered = useMemo(() => {
        if (gapType === 'all') return gaps;
        return gaps.filter((g) => g.missingDocs.includes(gapType));
    }, [gaps, gapType]);

    const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

    const chips: Array<{ id: GapTypeFilter; label: string; count: number; tone: string }> = [
        { id: 'all', label: 'Todas as Lacunas', count: gaps.length, tone: 'cyan' },
        { id: 'Nota Fiscal', label: 'Sem Nota Fiscal', count: counts.nf, tone: 'rose' },
        { id: 'Comprovante', label: 'Pagos Sem Comprovante', count: counts.comp, tone: 'rose' },
        { id: 'Certidões / CNPJ', label: 'Sem Certidões/CNPJ', count: counts.certs, tone: 'amber' },
        { id: 'Prestação Completa', label: 'Sem Prestação Completa', count: counts.full, tone: 'sky' },
    ];

    return (
        <div className="space-y-4">
            {/* Gap Filter Chips */}
            <div className="flex flex-wrap gap-2">
                {chips.map((c) => {
                    const active = gapType === c.id;
                    return (
                        <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                                setGapType(c.id);
                                setPage(1);
                            }}
                            className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all ${
                                active
                                    ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                                    : 'bg-card-dark/50 border-white/10 text-slate-400 hover:text-white hover:border-white/20'
                            }`}
                        >
                            <span>{c.label}</span>
                            <span
                                className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                                    c.tone === 'rose' && c.count > 0
                                        ? 'bg-rose-500/20 text-rose-300'
                                        : c.tone === 'amber' && c.count > 0
                                            ? 'bg-amber-500/20 text-amber-300'
                                            : 'bg-white/10 text-slate-200'
                                }`}
                            >
                                {c.count}
                            </span>
                        </button>
                    );
                })}
            </div>

            {loading ? (
                <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                        <div key={i} className="h-24 bg-card-dark/50 rounded-2xl animate-pulse" />
                    ))}
                </div>
            ) : filtered.length === 0 ? (
                <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-3xl p-12 text-center flex flex-col items-center gap-2">
                    <span className="material-symbols-outlined text-4xl text-emerald-400">verified</span>
                    <p className="text-sm font-black text-emerald-300">
                        Nenhuma pendência documental encontrada neste recorte!
                    </p>
                </div>
            ) : (
                <div className="space-y-2.5">
                    {paged.map((gap) => (
                        <div
                            key={gap.entry_id}
                            className="bg-card-dark border border-surface-border hover:border-amber-500/35 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-all"
                        >
                            <div className="min-w-0 flex-1 space-y-1.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-sm font-black text-white uppercase truncate">
                                        {gap.description}
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-bold text-slate-300 uppercase">
                                        {gap.status}
                                    </span>
                                    {gap.document_number && (
                                        <span className="text-[10px] font-mono text-slate-400">NF {gap.document_number}</span>
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                                    <span className="font-bold text-slate-200 flex items-center gap-1">
                                        <span className="material-symbols-outlined text-[14px] text-cyan-400">school</span>
                                        {gap.school_name}
                                    </span>
                                    <span className="text-sky-400 font-bold">{gap.program_name}</span>
                                    <span>{gap.supplier_name}</span>
                                    <span className="font-mono">{formatIsoDateBR(gap.date)}</span>
                                    <span className="font-mono font-black text-white">{formatCurrency(gap.value)}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                    <span className="text-[9px] font-black uppercase text-slate-500 tracking-wider mr-1">
                                        Faltando:
                                    </span>
                                    {gap.missingDocs.map((m) => (
                                        <span
                                            key={m}
                                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                                                m === 'Nota Fiscal' || m === 'Comprovante'
                                                    ? 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                                                    : m === 'Certidões / CNPJ'
                                                        ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                                                        : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                                            }`}
                                        >
                                            {m}
                                        </span>
                                    ))}
                                </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={onGoToEntries}
                                    className="px-3 h-9 rounded-xl bg-white/5 hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-300 border border-white/10 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all"
                                >
                                    <span className="material-symbols-outlined text-[15px]">receipt_long</span>
                                    Lançamentos
                                </button>
                                <button
                                    type="button"
                                    onClick={onGoToReports}
                                    className="px-3 h-9 rounded-xl bg-white/5 hover:bg-emerald-500/20 text-slate-300 hover:text-emerald-300 border border-white/10 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all"
                                >
                                    <span className="material-symbols-outlined text-[15px]">assignment_turned_in</span>
                                    Prestação
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <VaultPagination
                page={page}
                pageSize={pageSize}
                totalItems={filtered.length}
                itemLabel="despesas com pendências"
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
            />
        </div>
    );
};
