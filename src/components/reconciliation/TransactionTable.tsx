import React, { useState } from 'react';
import { BankTransaction } from '../../types';
import { getBatchBaseDescription } from '../../lib/batchRateioUtils';

interface TransactionTableProps {
    transactions: BankTransaction[];
    systemEntries: any[];
    suppliers?: any[];
    isMatching: boolean;
    onFileUpload: (file: File) => void;
    onBulkReconcile: () => void;
    onConfirmMatch: (bt: BankTransaction) => void;
    onQuickCreateStart: (bt: BankTransaction) => void;
    onManualMatchStart: (bt: BankTransaction) => void;
    onShowReport: () => void;
    onClear: () => void;
    onUnlink?: (bt: BankTransaction) => void;
    onToggleIgnore?: (bt: BankTransaction) => void;
}

const TransactionTable: React.FC<TransactionTableProps> = ({
    transactions, systemEntries, suppliers = [], isMatching,
    onFileUpload, onBulkReconcile, onConfirmMatch, onQuickCreateStart, onManualMatchStart, onShowReport, onClear,
    onUnlink, onToggleIgnore
}) => {
    const [showIgnored, setShowIgnored] = useState(false);

    const ignoredCount = transactions.filter(t => t.status === 'ignored').length;
    const reviewCount = transactions.filter(t => t.status === 'review').length;
    const visibleTransactions = showIgnored
        ? transactions
        : transactions.filter(t => t.status !== 'ignored');

    const batchInfoById = React.useMemo(() => {
        const map = new Map<string, { count: number; total: number }>();
        systemEntries.forEach((e: any) => {
            if (!e.batch_id) return;
            const prev = map.get(e.batch_id) || { count: 0, total: 0 };
            map.set(e.batch_id, {
                count: prev.count + 1,
                total: Number((prev.total + Math.abs(Number(e.value) || 0)).toFixed(2)),
            });
        });
        return map;
    }, [systemEntries]);

    const supplierNameById = React.useMemo(() => {
        const map = new Map<string, string>();
        suppliers.forEach((s: any) => {
            if (s?.id && s?.name) map.set(s.id, s.name);
        });
        return map;
    }, [suppliers]);

    const getEntrySupplierName = (entry: any): string => {
        if (!entry) return '';
        if (entry.supplier_name) return String(entry.supplier_name);
        if (entry.supplier_id) return supplierNameById.get(entry.supplier_id) || '';
        return '';
    };

    const formatEntryDate = (entry: any): string => {
        const raw = entry?.payment_date || entry?.date;
        if (!raw) return '';
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
    };

    const getReviewPreview = (bt: BankTransaction) => {
        const candidateIds = bt.candidate_entry_ids || [];
        if (candidateIds.length === 0) return null;
        const candidates = candidateIds
            .map(id => systemEntries.find(e => e.id === id))
            .filter(Boolean);
        if (candidates.length === 0) return null;

        if (bt.review_reason === 'rateio_batch') {
            const desc = getBatchBaseDescription(candidates) || candidates[0]?.description || '';
            const supplier = getEntrySupplierName(candidates[0]);
            const date = formatEntryDate(candidates[0]);
            return { desc, supplier, date };
        }
        if (bt.review_reason === 'reversed_only' && candidates.length === 1) {
            return {
                desc: candidates[0]?.description || '',
                supplier: getEntrySupplierName(candidates[0]),
                date: formatEntryDate(candidates[0]),
            };
        }
        return null;
    };

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) onFileUpload(file);
    };

    return (
        <div className="bg-card-dark rounded-3xl border border-white/5 overflow-hidden shadow-2xl">
            <div className="p-4 md:p-6 bg-white/5 border-b border-white/5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="flex flex-col md:flex-row items-start md:items-center gap-4 w-full md:w-auto">
                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Movimentações do Extrato</span>
                    <div className="flex flex-wrap gap-2 w-full md:w-auto">
                        <label className="text-[9px] md:text-[10px] bg-emerald-500/10 text-emerald-400 px-3 py-1.5 rounded-full font-black uppercase tracking-widest cursor-pointer hover:bg-emerald-500/20 transition-all flex items-center gap-1.5 flex-1 md:flex-none justify-center">
                            <span className="material-symbols-outlined text-sm">add</span>
                            Extrato
                            <input type="file" className="hidden" accept=".ofx,.csv" onChange={handleFileChange} />
                        </label>
                        {transactions.some(t => t.status === 'matched') && !isMatching && (
                            <button
                                onClick={onBulkReconcile}
                                className="text-[9px] md:text-[10px] bg-primary/10 text-primary px-4 py-1.5 rounded-full font-black uppercase tracking-widest hover:bg-primary/20 transition-all flex items-center gap-1.5 flex-1 md:flex-none justify-center"
                            >
                                <span className="material-symbols-outlined text-[14px]">done_all</span>
                                Conciliar {transactions.filter(t => t.status === 'matched').length}
                            </button>
                        )}
                        {reviewCount > 0 && (
                            <span className="text-[9px] md:text-[10px] bg-amber-500/15 text-amber-400 border border-amber-500/30 px-3 py-1.5 rounded-full font-black uppercase tracking-widest flex items-center gap-1.5 justify-center">
                                <span className="material-symbols-outlined text-[14px]">rule</span>
                                {reviewCount} p/ Conferir
                            </span>
                        )}
                        {ignoredCount > 0 && (
                            <button
                                onClick={() => setShowIgnored(v => !v)}
                                title="Mostrar ou ocultar movimentações internas de Aplicação e Resgate (não afetam o saldo)"
                                className={`text-[9px] md:text-[10px] px-3 py-1.5 rounded-full font-black uppercase tracking-widest transition-all flex items-center gap-1.5 flex-1 md:flex-none justify-center ${
                                    showIgnored
                                        ? 'bg-slate-500/20 text-slate-200 border border-slate-500/40'
                                        : 'bg-slate-500/10 text-slate-400 hover:bg-slate-500/20 hover:text-slate-200 border border-slate-500/20'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[14px]">{showIgnored ? 'visibility_off' : 'visibility'}</span>
                                {ignoredCount} {ignoredCount === 1 ? 'Aplicação / Resgate' : 'Aplicações / Resgates'}
                            </button>
                        )}
                    </div>
                </div>
                <div className="flex items-center justify-between w-full md:w-auto gap-4 md:gap-6 border-t md:border-t-0 border-white/5 pt-3 md:pt-0">
                    <button
                        onClick={onShowReport}
                        disabled={transactions.length === 0}
                        className="text-[10px] text-emerald-400 font-bold uppercase hover:underline disabled:opacity-50"
                    >
                        Gerar Termo
                    </button>
                    <button onClick={onClear} className="text-[10px] text-slate-400 font-bold uppercase hover:text-white transition-colors">Fechar Extrato</button>
                </div>
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left">
                    <thead>
                        <tr className="border-b border-white/5 bg-black/20">
                            <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Data</th>
                            <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Descrição no Banco</th>
                            <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Valor</th>
                            <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest">Status / Correspondência</th>
                            <th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest text-right">Ação</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                        {visibleTransactions.map(bt => {
                            const matchedEntry = systemEntries.find(e => e.id === bt.matched_entry_id);
                            const matchedBatchInfo = matchedEntry?.batch_id ? batchInfoById.get(matchedEntry.batch_id) : undefined;
                            const isMatchedRateio = Boolean(matchedBatchInfo && matchedBatchInfo.count > 1);
                            const matchedSupplier = getEntrySupplierName(matchedEntry);
                            const reviewPreview = bt.status === 'review' ? getReviewPreview(bt) : null;

                            // Ignored row: internal investment application/redemption — no balance impact
                            if (bt.status === 'ignored') {
                                const movementKind = bt.type === 'C' ? 'Resgate Automático' : 'Aplicação Financeira';
                                return (
                                    <tr key={bt.id} className="opacity-65 hover:opacity-95 transition-opacity bg-slate-900/20">
                                        <td className="px-6 py-3 whitespace-nowrap">
                                            <div className="flex flex-col gap-1">
                                                <span className="text-xs text-slate-400 font-mono">{new Date(bt.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</span>
                                                <span className="text-[8px] font-black uppercase tracking-tighter px-1.5 py-0.5 rounded-md w-fit bg-slate-500/10 text-slate-400 border border-slate-500/20">
                                                    {bt.extract_type === 'Conta Corrente' ? 'C. Corrente' : 'Investimento'}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-3">
                                            <div className="flex flex-col min-w-0">
                                                <span className="text-xs text-slate-300 font-bold line-clamp-1">{bt.description}</span>
                                                <span className="text-[9px] text-slate-500 font-mono">{bt.fitid}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-3">
                                            <span className="text-xs font-black text-slate-400">
                                                {bt.type === 'C' ? '+' : '-'} {bt.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                            </span>
                                        </td>
                                        <td className="px-6 py-3">
                                            <div className="flex flex-col gap-0.5 text-slate-400 p-2.5 border border-dashed border-slate-700 rounded-xl bg-black/20">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="material-symbols-outlined text-sm text-slate-400">swap_horiz</span>
                                                    <span className="text-[10px] font-black uppercase tracking-wide text-slate-300">{movementKind}</span>
                                                </div>
                                                <span className="text-[9px] text-slate-500">Movimentação interna • Não afeta o saldo</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-3 text-right">
                                            <div className="flex flex-col items-end gap-1">
                                                <span className="text-[9px] text-slate-500 font-black uppercase">Desconsiderada</span>
                                                {onToggleIgnore && (
                                                    <button
                                                        type="button"
                                                        onClick={() => onToggleIgnore(bt)}
                                                        className="text-[9px] text-cyan-400 hover:text-cyan-300 font-black uppercase tracking-wider transition-colors"
                                                    >
                                                        Incluir na conciliação
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            }

                            return (
                                <tr key={bt.id} className="group hover:bg-white/[0.02] transition-all">
                                    <td className="px-6 py-4 whitespace-nowrap">
                                        <div className="flex flex-col gap-1">
                                            <span className="text-xs text-white font-mono">{new Date(bt.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</span>
                                            <span className={`text-[8px] font-black uppercase tracking-tighter px-1.5 py-0.5 rounded-md w-fit ${bt.extract_type === 'Conta Corrente' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'}`}>
                                                {bt.extract_type === 'Conta Corrente' ? 'C. Corrente' : 'Investimento'}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="flex flex-col min-w-0">
                                                <span className="text-xs text-white font-bold line-clamp-1">{bt.description}</span>
                                                <span className="text-[9px] text-slate-600 font-mono">{bt.fitid}</span>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className={`text-xs font-black ${bt.type === 'C' ? 'text-emerald-400' : 'text-red-400'}`}>
                                            {bt.type === 'C' ? '+' : '-'} {bt.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4">
                                        {bt.status === 'reconciled' && matchedEntry ? (
                                            <div className="flex flex-col gap-2 bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-2xl relative group/card overflow-hidden">
                                                <div className="absolute top-0 right-0 px-1.5 py-0.5 bg-emerald-500/20 text-[8px] font-black text-emerald-400 uppercase tracking-tighter rounded-bl-lg">
                                                    {String(matchedEntry.status || '').toLowerCase().includes('estornado') ? 'Conciliado (Estornado)' : 'Conciliado'}
                                                </div>
                                                <div className="flex items-center gap-2.5 pr-20 min-w-0">
                                                    <div className="w-6 h-6 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                                                        <span className="material-symbols-outlined text-[14px]">verified</span>
                                                    </div>
                                                    <div className="flex flex-col min-w-0 flex-1">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <span
                                                                title={matchedEntry.description}
                                                                className="text-[10px] text-white font-black truncate"
                                                            >
                                                                {matchedEntry.description}
                                                            </span>
                                                            {isMatchedRateio && (
                                                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[8px] font-black uppercase shrink-0">
                                                                    <span className="material-symbols-outlined text-[10px]">call_split</span>
                                                                    Rateio ({matchedBatchInfo!.count})
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-2 mt-0.5 min-w-0 flex-wrap">
                                                            {matchedSupplier ? (
                                                                <span
                                                                    title={matchedSupplier}
                                                                    className="inline-flex items-center gap-1 text-[9px] text-slate-400 font-semibold uppercase tracking-wide min-w-0 max-w-full"
                                                                >
                                                                    <span className="material-symbols-outlined text-emerald-400/70 shrink-0" style={{ fontSize: '12px' }}>storefront</span>
                                                                    <span className="truncate">{matchedSupplier}</span>
                                                                </span>
                                                            ) : (
                                                                <span className="text-[8px] text-emerald-500/60 font-black uppercase tracking-widest">Lançamento no Sistema</span>
                                                            )}
                                                            {formatEntryDate(matchedEntry) && (
                                                                <span className="inline-flex items-center gap-1 text-[9px] text-slate-500 font-mono shrink-0">
                                                                    <span className="text-white/15">•</span>
                                                                    <span className="material-symbols-outlined text-slate-500 shrink-0" style={{ fontSize: '11px' }}>calendar_today</span>
                                                                    {formatEntryDate(matchedEntry)}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        ) : bt.status === 'reconciled' && !matchedEntry ? (
                                            <div className="flex flex-col gap-1.5 bg-amber-500/10 border border-amber-500/20 p-3 rounded-2xl">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-6 h-6 rounded-lg bg-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
                                                        <span className="material-symbols-outlined text-[14px]">link_off</span>
                                                    </div>
                                                    <div className="flex flex-col min-w-0">
                                                        <span className="text-[10px] text-amber-400 font-black uppercase tracking-wide">Lançamento removido</span>
                                                        <span className="text-[8px] text-amber-300/50 font-bold mt-0.5">O registro vinculado foi apagado</span>
                                                    </div>
                                                </div>
                                            </div>
                                        ) : bt.status === 'matched' && matchedEntry ? (
                                            <div className="flex flex-col gap-2 bg-emerald-500/5 border border-emerald-500/20 p-3 rounded-2xl relative group/card overflow-hidden">
                                                <div className="absolute top-0 right-0 px-2 py-0.5 bg-emerald-600 text-[8px] font-black text-white uppercase tracking-tighter rounded-bl-lg">
                                                    {bt.match_reason || 'Correspondência'}
                                                </div>
                                                <div className="flex items-center gap-2 pr-20 min-w-0">
                                                    <div className="w-6 h-6 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                                                        <span className="material-symbols-outlined text-[14px]">account_balance_wallet</span>
                                                    </div>
                                                    <div className="flex flex-col min-w-0 flex-1">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <span
                                                                title={matchedEntry.description}
                                                                className="text-[10px] text-emerald-400 font-bold uppercase truncate"
                                                            >
                                                                {matchedEntry.description}
                                                            </span>
                                                            {isMatchedRateio && (
                                                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[8px] font-black uppercase shrink-0">
                                                                    <span className="material-symbols-outlined text-[10px]">call_split</span>
                                                                    Rateio ({matchedBatchInfo!.count})
                                                                </span>
                                                            )}
                                                        </div>
                                                        {matchedSupplier && (
                                                            <span
                                                                title={matchedSupplier}
                                                                className="inline-flex items-center gap-1 text-[9px] text-slate-400 font-semibold uppercase tracking-wide mt-0.5 min-w-0"
                                                            >
                                                                <span className="material-symbols-outlined text-emerald-400/70 shrink-0" style={{ fontSize: '12px' }}>storefront</span>
                                                                <span className="truncate">{matchedSupplier}</span>
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="flex justify-between items-center text-[9px]">
                                                    <span className="text-slate-500 flex items-center gap-1">
                                                        <span className="material-symbols-outlined text-[10px]">calendar_today</span>
                                                        {new Date(matchedEntry.payment_date || matchedEntry.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
                                                    </span>
                                                    <span className="text-emerald-500 font-black">
                                                        {Number(matchedEntry.value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                                    </span>
                                                </div>
                                            </div>
                                        ) : bt.status === 'review' ? (
                                            <div className={`flex flex-col gap-1.5 p-3 rounded-2xl border ${bt.review_reason === 'reversed_only' ? 'bg-red-500/10 border-red-500/30' : bt.review_reason === 'rateio_batch' ? 'bg-cyan-500/10 border-cyan-500/30' : 'bg-amber-500/10 border-amber-500/30'}`}>
                                                <div className="flex items-center gap-2">
                                                    <span className={`material-symbols-outlined text-base shrink-0 ${bt.review_reason === 'reversed_only' ? 'text-red-400' : bt.review_reason === 'rateio_batch' ? 'text-cyan-400' : 'text-amber-400'}`}>
                                                        {bt.review_reason === 'reversed_only' ? 'history' : bt.review_reason === 'rateio_batch' ? 'call_split' : 'rule'}
                                                    </span>
                                                    <span className={`text-[10px] font-black uppercase tracking-wide ${bt.review_reason === 'reversed_only' ? 'text-red-300' : bt.review_reason === 'rateio_batch' ? 'text-cyan-300' : 'text-amber-300'}`}>
                                                        {bt.review_reason === 'reversed_only'
                                                            ? 'Conferir (Estornado)'
                                                            : bt.review_reason === 'rateio_batch'
                                                                ? `Rateio Detectado (${bt.candidate_entry_ids?.length || 2} partes)`
                                                                : `Conferir (Empate • ${bt.candidate_entry_ids?.length || 2} candidatos)`}
                                                    </span>
                                                </div>
                                                {reviewPreview ? (
                                                    <div className="flex flex-col gap-0.5 min-w-0">
                                                        {reviewPreview.desc && (
                                                            <span title={reviewPreview.desc} className="text-[10px] text-white/90 font-bold uppercase truncate">
                                                                {reviewPreview.desc}
                                                            </span>
                                                        )}
                                                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                                            {reviewPreview.supplier ? (
                                                                <span title={reviewPreview.supplier} className="inline-flex items-center gap-1 text-[9px] text-slate-300 font-semibold uppercase min-w-0 max-w-full">
                                                                    <span className={`material-symbols-outlined shrink-0 ${bt.review_reason === 'rateio_batch' ? 'text-cyan-400/80' : 'text-red-400/80'}`} style={{ fontSize: '12px' }}>storefront</span>
                                                                    <span className="truncate">{reviewPreview.supplier}</span>
                                                                </span>
                                                            ) : (
                                                                <span className="text-[9px] text-slate-300 leading-snug">
                                                                    {bt.review_reason === 'rateio_batch'
                                                                        ? 'A soma das partes deste rateio corresponde ao valor total do extrato. Vincule o lote.'
                                                                        : 'Apenas lançamento Estornado compatível. Confirme se este valor realmente saiu no extrato.'}
                                                                </span>
                                                            )}
                                                            {reviewPreview.date && (
                                                                <span className="inline-flex items-center gap-1 text-[9px] text-slate-400 font-mono shrink-0">
                                                                    <span className="text-white/15">•</span>
                                                                    <span className="material-symbols-outlined text-slate-400 shrink-0" style={{ fontSize: '11px' }}>calendar_today</span>
                                                                    {reviewPreview.date}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span className="text-[9px] text-slate-300 leading-snug">
                                                        {bt.review_reason === 'reversed_only'
                                                            ? 'Apenas lançamento Estornado compatível. Confirme se este valor realmente saiu no extrato.'
                                                            : bt.review_reason === 'rateio_batch'
                                                                ? 'A soma das partes deste rateio corresponde ao valor total do extrato. Vincule o lote.'
                                                                : 'Mais de um lançamento compatível. Escolha qual corresponde a esta movimentação.'}
                                                    </span>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-2 text-amber-500/50 italic p-3 border border-dashed border-amber-500/20 rounded-2xl">
                                                <span className="material-symbols-outlined text-sm">search</span>
                                                <span className="text-[10px] font-medium uppercase tracking-tighter">Nenhuma correspondência exata</span>
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex flex-col gap-1">
                                            {bt.status === 'reconciled' && matchedEntry ? (
                                                <div className="flex flex-col items-end gap-1">
                                                    <div className="flex items-center gap-2 text-emerald-500 p-2">
                                                        <span className="text-[10px] font-black uppercase">Conciliado</span>
                                                        <span className="material-symbols-outlined text-lg">check_circle</span>
                                                    </div>
                                                    <button
                                                        onClick={() => onUnlink?.(bt)}
                                                        className="text-[9px] text-slate-600 hover:text-rose-400 font-black uppercase tracking-widest transition-colors"
                                                    >
                                                        Desvincular
                                                    </button>
                                                </div>
                                            ) : bt.status === 'reconciled' && !matchedEntry ? (
                                                <button
                                                    onClick={() => onQuickCreateStart(bt)}
                                                    className="px-4 py-2 bg-amber-500/10 hover:bg-amber-500 hover:text-white text-amber-400 border border-amber-500/20 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap"
                                                >
                                                    Criar Lançamento
                                                </button>
                                            ) : (
                                                <>
                                                    {bt.status === 'matched' ? (
                                                        <button
                                                            onClick={() => onConfirmMatch(bt)}
                                                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 whitespace-nowrap"
                                                        >
                                                            Confirmar Lançamento
                                                        </button>
                                                    ) : bt.status === 'review' ? (
                                                        <button
                                                            onClick={() => onManualMatchStart(bt)}
                                                            className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 whitespace-nowrap ${
                                                                bt.review_reason === 'rateio_batch'
                                                                    ? 'bg-cyan-500 hover:bg-cyan-600 text-slate-950'
                                                                    : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                                                            }`}
                                                        >
                                                            {bt.review_reason === 'reversed_only'
                                                                ? 'Conferir / Vincular'
                                                                : bt.review_reason === 'rateio_batch'
                                                                    ? 'Vincular Rateio'
                                                                    : 'Escolher Lançamento'}
                                                        </button>
                                                    ) : (
                                                        <button
                                                            onClick={() => onQuickCreateStart(bt)}
                                                            className="px-4 py-2 bg-cyan-500/10 hover:bg-cyan-500 hover:text-white text-cyan-400 border border-cyan-500/25 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap"
                                                        >
                                                            Criar Novo Lançamento
                                                        </button>
                                                    )}
                                                    {bt.status === 'review' ? (
                                                        <button
                                                            onClick={() => onQuickCreateStart(bt)}
                                                            className="px-4 py-1 text-slate-500 hover:text-white text-[9px] font-black uppercase tracking-widest transition-all"
                                                        >
                                                            Criar Novo Lançamento
                                                        </button>
                                                    ) : (
                                                        <button
                                                            onClick={() => onManualMatchStart(bt)}
                                                            className="px-4 py-1 text-slate-500 hover:text-white text-[9px] font-black uppercase tracking-widest transition-all"
                                                        >
                                                            Vincular Manualmente
                                                        </button>
                                                    )}
                                                    {onToggleIgnore && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onToggleIgnore(bt)}
                                                            title="Ocultar como movimentação interna de Aplicação ou Resgate (não altera saldo)"
                                                            className="px-4 py-0.5 text-slate-600 hover:text-slate-300 text-[9px] font-bold uppercase tracking-wider transition-colors"
                                                        >
                                                            Ignorar (Aplic./Resg.)
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                        {visibleTransactions.length === 0 && ignoredCount > 0 && (
                            <tr>
                                <td colSpan={5} className="px-6 py-10 text-center">
                                    <div className="flex flex-col items-center gap-2">
                                        <span className="material-symbols-outlined text-2xl text-emerald-400">check_circle</span>
                                        <p className="text-xs font-bold text-slate-300">
                                            Nenhuma movimentação pendente neste extrato.
                                        </p>
                                        <p className="text-[11px] text-slate-500">
                                            {ignoredCount} {ignoredCount === 1 ? 'movimentação interna de Aplicação / Resgate está oculta' : 'movimentações internas de Aplicação / Resgate estão ocultas'} (não afetam o saldo).
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => setShowIgnored(true)}
                                            className="mt-1 px-3 py-1.5 rounded-lg bg-slate-500/15 hover:bg-slate-500/25 text-slate-300 text-[10px] font-black uppercase tracking-wider transition-all"
                                        >
                                            Visualizar {ignoredCount === 1 ? 'Aplicação / Resgate' : 'Aplicações / Resgates'}
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-white/5 p-4 space-y-4">
                {visibleTransactions.map(bt => {
                    const matchedEntry = systemEntries.find(e => e.id === bt.matched_entry_id);
                    const matchedBatchInfo = matchedEntry?.batch_id ? batchInfoById.get(matchedEntry.batch_id) : undefined;
                    const isMatchedRateio = Boolean(matchedBatchInfo && matchedBatchInfo.count > 1);
                    const matchedSupplier = getEntrySupplierName(matchedEntry);
                    const reviewPreview = bt.status === 'review' ? getReviewPreview(bt) : null;

                    // Ignored card: internal investment application/redemption
                    if (bt.status === 'ignored') {
                        const movementKind = bt.type === 'C' ? 'Resgate Automático' : 'Aplicação Financeira';
                        return (
                            <div key={bt.id} className="bg-white/[0.02] rounded-2xl p-4 space-y-2 border border-dashed border-slate-700 opacity-70">
                                <div className="flex justify-between items-center">
                                    <span className="text-[9px] text-slate-400 font-mono">{new Date(bt.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</span>
                                    <span className="text-xs font-black text-slate-400">
                                        {bt.type === 'C' ? '+' : '-'} {bt.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                    </span>
                                </div>
                                <span className="text-xs text-slate-300 font-bold block">{bt.description}</span>
                                <div className="flex items-center justify-between gap-2 pt-1">
                                    <div className="flex items-center gap-1.5 text-slate-400">
                                        <span className="material-symbols-outlined text-sm">swap_horiz</span>
                                        <span className="text-[9px] font-black uppercase tracking-widest">{movementKind} • Não afeta saldo</span>
                                    </div>
                                    {onToggleIgnore && (
                                        <button
                                            type="button"
                                            onClick={() => onToggleIgnore(bt)}
                                            className="text-[9px] text-cyan-400 font-black uppercase tracking-wider shrink-0"
                                        >
                                            Incluir
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    }

                    return (
                        <div key={bt.id} className="bg-white/5 rounded-2xl p-5 space-y-4 border border-white/5">
                            <div className="flex justify-between items-start">
                                <div className="flex flex-col">
                                    <span className="text-xs text-white font-mono">{new Date(bt.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</span>
                                    <span className={`text-[8px] font-black uppercase tracking-tighter px-1.5 py-0.5 rounded-md w-fit mt-1 ${bt.extract_type === 'Conta Corrente' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'}`}>
                                        {bt.extract_type === 'Conta Corrente' ? 'C. Corrente' : 'Investimento'}
                                    </span>
                                </div>
                                <span className={`text-sm font-black p-2 rounded-xl bg-black/40 ${bt.type === 'C' ? 'text-emerald-400' : 'text-red-400'}`}>
                                    {bt.type === 'C' ? '+' : '-'} {bt.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                </span>
                            </div>

                            <div className="flex flex-col gap-2">
                                <div className="flex flex-col gap-1">
                                    <span className="text-xs text-white font-bold leading-tight">{bt.description}</span>
                                    <span className="text-[9px] text-slate-600 font-mono break-all">{bt.fitid}</span>
                                </div>
                            </div>

                            {/* Matching Section */}
                            <div className="pt-2">
                                {bt.status === 'reconciled' && matchedEntry ? (
                                    <div className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-xl">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                                                <span className="material-symbols-outlined text-[18px]">verified</span>
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="text-[10px] text-white font-bold uppercase truncate">{matchedEntry.description}</span>
                                                    {isMatchedRateio && (
                                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[8px] font-black uppercase">
                                                            <span className="material-symbols-outlined text-[10px]">call_split</span>
                                                            Rateio ({matchedBatchInfo!.count})
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                                    {matchedSupplier ? (
                                                        <span className="inline-flex items-center gap-1 text-[9px] text-slate-300 font-semibold uppercase max-w-full">
                                                            <span className="material-symbols-outlined text-emerald-400/70 shrink-0" style={{ fontSize: '12px' }}>storefront</span>
                                                            <span className="truncate">{matchedSupplier}</span>
                                                        </span>
                                                    ) : (
                                                        <span className="text-[9px] text-emerald-500/60 font-medium">Lançamento Conciliado</span>
                                                    )}
                                                    {formatEntryDate(matchedEntry) && (
                                                        <span className="inline-flex items-center gap-1 text-[9px] text-slate-400 font-mono shrink-0">
                                                            <span className="text-white/15">•</span>
                                                            <span className="material-symbols-outlined text-slate-400 shrink-0" style={{ fontSize: '11px' }}>calendar_today</span>
                                                            {formatEntryDate(matchedEntry)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ) : bt.status === 'reconciled' && !matchedEntry ? (
                                    <div className="bg-amber-500/10 border border-amber-500/20 p-3 rounded-xl">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
                                                <span className="material-symbols-outlined text-[18px]">link_off</span>
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <span className="text-[10px] text-amber-400 font-bold uppercase truncate block">Lançamento removido</span>
                                                <span className="text-[9px] text-amber-300/50 font-medium">O registro vinculado foi apagado</span>
                                            </div>
                                        </div>
                                    </div>
                                ) : bt.status === 'matched' && matchedEntry ? (
                                    <div className="bg-emerald-500/5 border border-emerald-500/20 p-3 rounded-xl relative overflow-hidden">
                                        {bt.match_reason && (
                                            <span className="inline-block mb-1.5 px-2 py-0.5 bg-emerald-600/80 text-[8px] font-black text-white uppercase rounded">
                                                {bt.match_reason}
                                            </span>
                                        )}
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                                                <span className="material-symbols-outlined text-[18px]">account_balance_wallet</span>
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="text-[10px] text-emerald-400 font-bold uppercase truncate">{matchedEntry.description}</span>
                                                    {isMatchedRateio && (
                                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[8px] font-black uppercase">
                                                            <span className="material-symbols-outlined text-[10px]">call_split</span>
                                                            Rateio ({matchedBatchInfo!.count})
                                                        </span>
                                                    )}
                                                </div>
                                                {matchedSupplier && (
                                                    <span className="inline-flex items-center gap-1 text-[9px] text-slate-300 font-semibold uppercase mt-0.5 max-w-full">
                                                        <span className="material-symbols-outlined text-emerald-400/70 shrink-0" style={{ fontSize: '12px' }}>storefront</span>
                                                        <span className="truncate">{matchedSupplier}</span>
                                                    </span>
                                                )}
                                                <div className="flex justify-between items-center text-[9px] mt-1">
                                                    <span className="text-slate-500">{new Date(matchedEntry.payment_date || matchedEntry.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</span>
                                                    <span className="text-emerald-500 font-black">{Number(matchedEntry.value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ) : bt.status === 'review' ? (
                                    <div className={`p-3 rounded-xl border space-y-1 ${bt.review_reason === 'reversed_only' ? 'bg-red-500/10 border-red-500/30' : bt.review_reason === 'rateio_batch' ? 'bg-cyan-500/10 border-cyan-500/30' : 'bg-amber-500/10 border-amber-500/30'}`}>
                                        <span className={`text-[10px] font-black uppercase flex items-center gap-1.5 ${bt.review_reason === 'reversed_only' ? 'text-red-300' : bt.review_reason === 'rateio_batch' ? 'text-cyan-300' : 'text-amber-300'}`}>
                                            <span className="material-symbols-outlined text-sm">
                                                {bt.review_reason === 'reversed_only' ? 'history' : bt.review_reason === 'rateio_batch' ? 'call_split' : 'rule'}
                                            </span>
                                            {bt.review_reason === 'reversed_only'
                                                ? 'Conferir (Estornado)'
                                                : bt.review_reason === 'rateio_batch'
                                                    ? `Rateio Detectado (${bt.candidate_entry_ids?.length || 2} partes)`
                                                    : `Conferir (Empate • ${bt.candidate_entry_ids?.length || 2} candidatos)`}
                                        </span>
                                        {reviewPreview ? (
                                            <div className="flex flex-col gap-0.5 min-w-0">
                                                {reviewPreview.desc && (
                                                    <span className="text-[10px] text-white/90 font-bold uppercase truncate">{reviewPreview.desc}</span>
                                                )}
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    {reviewPreview.supplier && (
                                                        <span className="inline-flex items-center gap-1 text-[9px] text-slate-300 font-semibold uppercase min-w-0 max-w-full">
                                                            <span className={`material-symbols-outlined shrink-0 ${bt.review_reason === 'rateio_batch' ? 'text-cyan-400/80' : 'text-red-400/80'}`} style={{ fontSize: '12px' }}>storefront</span>
                                                            <span className="truncate">{reviewPreview.supplier}</span>
                                                        </span>
                                                    )}
                                                    {reviewPreview.date && (
                                                        <span className="inline-flex items-center gap-1 text-[9px] text-slate-400 font-mono shrink-0">
                                                            <span className="text-white/15">•</span>
                                                            <span className="material-symbols-outlined text-slate-400 shrink-0" style={{ fontSize: '11px' }}>calendar_today</span>
                                                            {reviewPreview.date}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        ) : (
                                            <p className="text-[9px] text-slate-300">
                                                {bt.review_reason === 'reversed_only'
                                                    ? 'Apenas lançamento Estornado compatível.'
                                                    : bt.review_reason === 'rateio_batch'
                                                        ? 'A soma das partes deste rateio corresponde ao valor total do extrato.'
                                                        : 'Mais de um lançamento compatível; escolha qual corresponde.'}
                                            </p>
                                        )}
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2 text-amber-500/50 italic p-3 border border-dashed border-amber-500/20 rounded-xl bg-black/20">
                                        <span className="material-symbols-outlined text-sm">search</span>
                                        <span className="text-[9px] font-medium uppercase tracking-tighter">Nenhuma correspondência exata</span>
                                    </div>
                                )}
                            </div>

                            {/* Actions */}
                            <div className="flex flex-col gap-2 pt-2 border-t border-white/5">
                                {bt.status === 'reconciled' && matchedEntry ? (
                                    <div className="flex flex-col gap-1">
                                        <div className="w-full py-3 bg-emerald-500/10 text-emerald-500 rounded-xl text-[10px] font-black uppercase tracking-widest text-center border border-emerald-500/20 flex items-center justify-center gap-2">
                                            <span className="material-symbols-outlined text-base">check_circle</span>
                                            Conciliado
                                        </div>
                                        <button
                                            onClick={() => onUnlink?.(bt)}
                                            className="w-full py-2 text-slate-600 hover:text-rose-400 text-[9px] font-black uppercase tracking-widest transition-colors"
                                        >
                                            Desvincular
                                        </button>
                                    </div>
                                ) : bt.status === 'reconciled' && !matchedEntry ? (
                                    <button
                                        onClick={() => onQuickCreateStart(bt)}
                                        className="w-full h-11 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2"
                                    >
                                        <span className="material-symbols-outlined text-base">add_circle</span>
                                        Criar Lançamento
                                    </button>
                                ) : (
                                    <>
                                        {bt.status === 'matched' ? (
                                            <button
                                                onClick={() => onConfirmMatch(bt)}
                                                className="w-full h-11 bg-emerald-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all"
                                            >
                                                Confirmar Lançamento
                                            </button>
                                        ) : bt.status === 'review' ? (
                                            <button
                                                onClick={() => onManualMatchStart(bt)}
                                                className={`w-full h-11 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                                                    bt.review_reason === 'rateio_batch'
                                                        ? 'bg-cyan-500 text-slate-950'
                                                        : 'bg-amber-500 text-slate-950'
                                                }`}
                                            >
                                                {bt.review_reason === 'reversed_only'
                                                    ? 'Conferir / Vincular'
                                                    : bt.review_reason === 'rateio_batch'
                                                        ? 'Vincular Rateio'
                                                        : 'Escolher Lançamento'}
                                            </button>
                                        ) : (
                                            <button
                                                onClick={() => onQuickCreateStart(bt)}
                                                className="w-full h-11 bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all"
                                            >
                                                Criar Novo Lançamento
                                            </button>
                                        )}
                                        {bt.status === 'review' ? (
                                            <button
                                                onClick={() => onQuickCreateStart(bt)}
                                                className="w-full py-2 text-slate-500 text-[9px] font-black uppercase tracking-widest"
                                            >
                                                Criar Novo Lançamento
                                            </button>
                                        ) : (
                                            <button
                                                onClick={() => onManualMatchStart(bt)}
                                                className="w-full py-2 text-slate-500 text-[9px] font-black uppercase tracking-widest"
                                            >
                                                Vincular Manualmente
                                            </button>
                                        )}
                                        {onToggleIgnore && (
                                            <button
                                                type="button"
                                                onClick={() => onToggleIgnore(bt)}
                                                className="w-full py-1.5 text-slate-600 hover:text-slate-300 text-[9px] font-bold uppercase tracking-wider"
                                            >
                                                Ignorar (Aplic./Resg.)
                                            </button>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    );
                })}
                {visibleTransactions.length === 0 && ignoredCount > 0 && (
                    <div className="bg-white/[0.02] rounded-2xl p-5 text-center space-y-2 border border-dashed border-slate-700">
                        <p className="text-xs font-bold text-slate-300">Nenhuma movimentação pendente.</p>
                        <p className="text-[10px] text-slate-500">
                            {ignoredCount} {ignoredCount === 1 ? 'Aplicação / Resgate oculta' : 'Aplicações / Resgates ocultas'} (não afetam o saldo).
                        </p>
                        <button
                            type="button"
                            onClick={() => setShowIgnored(true)}
                            className="px-3 py-1.5 rounded-lg bg-slate-500/15 text-slate-300 text-[10px] font-black uppercase tracking-wider"
                        >
                            Visualizar
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default TransactionTable;
