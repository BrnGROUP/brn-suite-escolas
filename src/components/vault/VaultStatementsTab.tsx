import React, { useMemo, useState } from 'react';
import { VaultStatementRecord } from '../../lib/documentSafeUtils';
import { formatCurrency } from '../../lib/printUtils';
import { VaultPagination } from './VaultPagination';

interface VaultStatementsTabProps {
    statements: VaultStatementRecord[];
    loading: boolean;
    onExportStatementsZip: (items: VaultStatementRecord[]) => void;
    isExportingZip: boolean;
}

const MONTH_NAMES = [
    '', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export const VaultStatementsTab: React.FC<VaultStatementsTabProps> = ({
    statements,
    loading,
    onExportStatementsZip,
    isExportingZip,
}) => {
    const [accountTypeFilter, setAccountTypeFilter] = useState<'all' | 'corrente' | 'investimento' | 'exempt'>('all');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    const filtered = useMemo(() => {
        return statements.filter((s) => {
            if (accountTypeFilter === 'corrente') {
                return !s.account_type.toLowerCase().includes('invest');
            }
            if (accountTypeFilter === 'investimento') {
                return s.account_type.toLowerCase().includes('invest');
            }
            if (accountTypeFilter === 'exempt') {
                return s.no_movement || s.pdf_url === 'EXEMPT' || s.file_url === 'EXEMPT';
            }
            return true;
        });
    }, [statements, accountTypeFilter]);

    const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                    {[
                        { id: 'all', label: `Todos (${statements.length})` },
                        { id: 'corrente', label: 'Conta Corrente' },
                        { id: 'investimento', label: 'Conta Investimento' },
                        { id: 'exempt', label: 'Sem Movimento / Dispensados' },
                    ].map((opt) => (
                        <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                                setAccountTypeFilter(opt.id as any);
                                setPage(1);
                            }}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                                accountTypeFilter === opt.id
                                    ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                                    : 'bg-card-dark/50 border-white/10 text-slate-400 hover:text-white'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    disabled={filtered.length === 0 || isExportingZip}
                    onClick={() => onExportStatementsZip(filtered)}
                    className="h-9 px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/30 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all disabled:opacity-40"
                >
                    <span className="material-symbols-outlined text-[16px]">folder_zip</span>
                    Baixar Extratos (.zip)
                </button>
            </div>

            {loading ? (
                <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                        <div key={i} className="h-24 bg-card-dark/50 rounded-2xl animate-pulse" />
                    ))}
                </div>
            ) : filtered.length === 0 ? (
                <div className="bg-card-dark/40 border border-surface-border rounded-3xl p-12 text-center flex flex-col items-center gap-2 text-slate-500">
                    <span className="material-symbols-outlined text-4xl opacity-40">account_balance</span>
                    <p className="text-sm font-bold">Nenhum extrato bancário encontrado para o recorte selecionado.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {paged.map((st) => {
                        const isInvest = st.account_type.toLowerCase().includes('invest');
                        const hasPdf = Boolean(st.pdf_url && st.pdf_url !== 'EXEMPT');
                        const hasData = Boolean(st.file_url && st.file_url !== 'EXEMPT');
                        const isExempt = st.no_movement || st.pdf_url === 'EXEMPT' || st.file_url === 'EXEMPT';
                        const monthLabel = MONTH_NAMES[st.month] || String(st.month);

                        return (
                            <div
                                key={st.id}
                                className="bg-card-dark border border-surface-border hover:border-cyan-500/30 rounded-2xl p-4 flex flex-col gap-3 transition-all"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-xs font-black text-white uppercase">
                                                {monthLabel} / {st.year}
                                            </span>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                                                    isInvest
                                                        ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                                                        : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                                }`}
                                            >
                                                {st.account_type}
                                            </span>
                                            {isExempt && (
                                                <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-500/15 border border-amber-500/30 text-amber-300">
                                                    Dispensado / Sem Mov.
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs font-bold text-slate-200 mt-1 truncate">{st.school_name}</p>
                                        <p className="text-[11px] text-slate-400 truncate">
                                            <span className="text-sky-400 font-semibold">{st.program_name}</span> • {st.bank_account_label}
                                        </p>
                                    </div>
                                    {st.reported_balance != null && (
                                        <div className="text-right shrink-0">
                                            <span className="text-[9px] font-black uppercase text-slate-500 block">Saldo Extrato</span>
                                            <span className="text-xs font-black font-mono text-white">
                                                {formatCurrency(st.reported_balance)}
                                            </span>
                                        </div>
                                    )}
                                </div>

                                {st.no_movement_reason && (
                                    <p className="text-[11px] text-amber-200/80 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-1.5">
                                        Motivo: {st.no_movement_reason}
                                    </p>
                                )}

                                <div className="flex flex-wrap gap-2 pt-1 border-t border-white/5">
                                    {hasPdf && (
                                        <a
                                            href={st.pdf_url!}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="flex-1 min-w-[140px] h-9 px-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/25 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all"
                                        >
                                            <span className="material-symbols-outlined text-base">picture_as_pdf</span>
                                            <span className="truncate">{st.pdf_name || 'Extrato PDF'}</span>
                                        </a>
                                    )}
                                    {hasData && (
                                        <a
                                            href={st.file_url!}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="flex-1 min-w-[140px] h-9 px-3 rounded-xl bg-cyan-500/10 hover:bg-cyan-500 text-cyan-300 hover:text-slate-950 border border-cyan-500/25 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all"
                                        >
                                            <span className="material-symbols-outlined text-base">database</span>
                                            <span className="truncate">{st.file_name || 'Arquivo OFX/CSV'}</span>
                                        </a>
                                    )}
                                    {!hasPdf && !hasData && (
                                        <span className="text-[11px] text-slate-500 italic py-1">
                                            Registro sem arquivo anexado (dispensa / declaração de sem movimento).
                                        </span>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            <VaultPagination
                page={page}
                pageSize={pageSize}
                totalItems={filtered.length}
                itemLabel="extratos bancários"
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
            />
        </div>
    );
};
