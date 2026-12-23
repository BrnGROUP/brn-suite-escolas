
import React from 'react';
import { TransactionStatus, User } from '../../types';
import { FinancialEntryExtended } from '../../hooks/useFinancialEntries';
import { hasPaymentVoucherAttachment } from '../../lib/entryValidation';
import Skeleton from '../common/Skeleton';

interface FinancialTableProps {
    entries: FinancialEntryExtended[];
    totalCount?: number;
    loading: boolean;
    selectedIds: string[];
    canEdit: boolean;
    canSuspend?: boolean;
    canDelete?: boolean;
    isAdmin: boolean;
    onToggleSelect: (id: string) => void;
    onToggleSelectAll: () => void;
    onEdit: (entry: FinancialEntryExtended) => void;
    onDelete: (entry: FinancialEntryExtended) => void;
    onSuspend?: (entry: FinancialEntryExtended) => void;
    onReactivate?: (entry: FinancialEntryExtended) => void;
    onManageDocs: (entry: FinancialEntryExtended) => void;
    onConciliate: (id: string, currentStatus: string) => void;
}

const FinancialTable: React.FC<FinancialTableProps> = ({
    entries,
    totalCount,
    loading,
    selectedIds,
    canEdit,
    canSuspend = false,
    canDelete = false,
    isAdmin,
    onToggleSelect,
    onToggleSelectAll,
    onEdit,
    onDelete,
    onSuspend,
    onReactivate,
    onManageDocs,
    onConciliate
}) => {
    const showCheckboxes = canEdit || canDelete;
    const [notePreviewEntry, setNotePreviewEntry] = React.useState<FinancialEntryExtended | null>(null);

    React.useEffect(() => {
        if (!notePreviewEntry) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setNotePreviewEntry(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [notePreviewEntry]);

    const filteredSummary = React.useMemo(() => {
        let inflows = 0;
        let outflows = 0;
        let suspendedCount = 0;
        for (const e of entries) {
            if (e.is_suspended) {
                suspendedCount++;
                continue;
            }
            const val = Number(e.value) || 0;
            if (e.type === 'Entrada') inflows += val;
            else outflows += Math.abs(val);
        }
        return { inflows, outflows, suspendedCount };
    }, [entries]);

    if (loading) {
        return (
            <div className="bg-surface-dark border border-surface-border rounded-2xl overflow-hidden min-h-[400px]">
                <div className="animate-pulse">
                    {[1, 2, 3, 4, 5, 6].map(i => (
                        <div key={i} className="flex border-b border-surface-border p-4 gap-4 items-center">
                            <Skeleton variant="rect" width={20} height={20} className="rounded" />
                            <div className="flex-1 space-y-2">
                                <Skeleton variant="text" width="60%" />
                                <Skeleton variant="text" width="40%" />
                            </div>
                            <Skeleton variant="rect" width={80} height={24} className="rounded-lg" />
                            <Skeleton variant="rect" width={100} height={24} className="rounded-lg" />
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    const StatusBadge = ({ s }: { s: string }) => (
        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border border-white/10 ${s === TransactionStatus.PAGO || s === TransactionStatus.RECEBIDO ? 'text-green-500 bg-green-500/10' :
            s === TransactionStatus.PENDENTE ? 'text-yellow-500 bg-yellow-500/10' :
                s === TransactionStatus.CONSOLIDADO ? 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' :
                    'text-blue-500 bg-blue-500/10'
            }`}>
            {s}
        </span>
    );

    const hasTotalComparison = typeof totalCount === 'number' && totalCount > 0 && totalCount !== entries.length;

    return (
        <div className="bg-surface-dark border border-surface-border rounded-2xl overflow-hidden shadow-2xl min-h-[400px]">
            {/* Filtered Results Count & Quick Sum Strip */}
            <div className="px-4 md:px-5 py-3 bg-[#111a22]/90 border-b border-surface-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                    <span className="material-symbols-outlined text-[16px] text-cyan-400">format_list_numbered</span>
                    <span className="text-slate-300 font-medium">
                        Exibindo <strong className="text-white font-black">{entries.length}</strong>
                        {hasTotalComparison && (
                            <> de <strong className="text-slate-200 font-bold">{totalCount}</strong></>
                        )}{' '}
                        {entries.length === 1 ? 'lançamento' : 'lançamentos'}
                    </span>
                    {hasTotalComparison && (
                        <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[9px] font-black uppercase tracking-wider">
                            Filtro ativo
                        </span>
                    )}
                </div>

                {entries.length > 0 && (
                    <div className="flex items-center gap-3 flex-wrap text-[11px] font-mono">
                        {filteredSummary.inflows !== 0 && (
                            <span className="text-emerald-400 font-bold whitespace-nowrap">
                                Entradas: {filteredSummary.inflows.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </span>
                        )}
                        {filteredSummary.outflows > 0 && (
                            <span className="text-rose-400 font-bold whitespace-nowrap">
                                Saídas: {(-filteredSummary.outflows).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            </span>
                        )}
                        {filteredSummary.suspendedCount > 0 && (
                            <span className="text-slate-500 text-[10px] font-sans">
                                ({filteredSummary.suspendedCount} {filteredSummary.suspendedCount === 1 ? 'suspenso fora da soma' : 'suspensos fora da soma'})
                            </span>
                        )}
                    </div>
                )}
            </div>

            {/* Mobile View: Cards */}
            <div className="md:hidden flex flex-col divide-y divide-surface-border/30">
                {entries.length === 0 ? (
                    <div className="p-20 text-center text-slate-500 italic">
                        Nenhum lançamento encontrado para os filtros selecionados.
                    </div>
                ) : (
                    entries.map((entry) => {
                        const displayDate = entry.payment_date || entry.invoice_date || entry.date;
                        const hasPaymentData = !!(entry.payment_date && entry.auth_number);
                        const hasPaymentVoucher = hasPaymentVoucherAttachment(entry.attachments);

                        return (
                            <div key={entry.id} className={`p-4 flex flex-col gap-4 transition-colors relative overflow-hidden group ${entry.is_suspended ? 'bg-rose-500/[0.06] border-l-4 border-l-rose-500' : 'hover:bg-white/[0.02]'}`}>
                                {/* Subtle background glow for entry type */}
                                <div className={`absolute -right-4 -top-4 w-16 h-16 rounded-full blur-2xl opacity-10 transition-opacity ${entry.type === 'Entrada' ? 'bg-green-500' : 'bg-red-500'}`} />

                                <div className="flex justify-between items-start relative z-10">
                                    <div className="flex flex-col gap-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className={`text-[10px] font-black uppercase tracking-[0.1em] px-2 py-0.5 rounded-md border ${entry.type === 'Entrada' ? 'text-green-400 bg-green-500/10 border-green-500/20' : 'text-orange-400 bg-orange-500/10 border-orange-500/20'}`}>
                                                {entry.type}
                                            </span>
                                            <span className="text-xs text-slate-400 font-bold bg-white/5 px-2 py-0.5 rounded-md" title={entry.payment_date ? 'Data do Pagamento' : (entry.invoice_date ? 'Data da Nota' : 'Data do Lançamento')}>
                                                {new Date(displayDate + 'T12:00:00').toLocaleDateString('pt-BR')}
                                            </span>
                                            {entry.document_number?.trim() && (
                                                <span
                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/10 border border-sky-500/25 text-sky-300 text-[10px] font-black font-mono"
                                                    title={`Nota Fiscal / Documento Nº ${entry.document_number.trim()}`}
                                                >
                                                    <span className="material-symbols-outlined text-[12px]">receipt_long</span>
                                                    NF {entry.document_number.trim()}
                                                </span>
                                            )}
                                        </div>
                                        <h4 className="text-sm text-white font-bold leading-tight mt-1 line-clamp-2 flex items-center gap-2 flex-wrap">
                                            <span className={entry.is_suspended ? 'line-through text-slate-400' : ''}>{entry.description}</span>
                                            {entry.is_suspended && (
                                                <span
                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-black uppercase tracking-wider shrink-0"
                                                    title={entry.suspension_reason ? `Suspenso${entry.suspended_by_name ? ` por ${entry.suspended_by_name}` : ''}: ${entry.suspension_reason}` : 'Lançamento suspenso (fora dos cálculos)'}
                                                >
                                                    <span className="material-symbols-outlined text-[12px]">pause_circle</span>
                                                    Suspenso
                                                </span>
                                            )}
                                            {entry.batch_id && (entry.batch_count || 0) > 1 && (
                                                <span
                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[9px] font-black uppercase tracking-wider shrink-0"
                                                    title={`Rateio (${entry.batch_count} partes) • Total da Nota: ${(entry.batch_total_value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`}
                                                >
                                                    <span className="material-symbols-outlined text-[12px]">call_split</span>
                                                    Rateio ({entry.batch_count})
                                                </span>
                                            )}
                                            {entry.attachments && entry.attachments.length > 0 && (
                                                <span className="material-symbols-outlined text-[16px] text-primary shrink-0">attachment</span>
                                            )}
                                            {entry.notes?.trim() && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); setNotePreviewEntry(entry); }}
                                                    title={entry.notes.trim()}
                                                    aria-label="Ver observação/aviso do lançamento"
                                                    className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 hover:bg-amber-500 hover:text-black transition-all shrink-0"
                                                >
                                                    <span className="material-symbols-outlined text-[15px]">notification_important</span>
                                                </button>
                                            )}
                                        </h4>
                                    </div>
                                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                                        <div className={`text-base font-black tracking-tight ${entry.is_suspended ? 'line-through text-slate-500' : (entry.value < 0 || entry.type === 'Saída' ? 'text-red-400' : 'text-green-400')}`}>
                                            {(entry.type === 'Saída' ? -Math.abs(entry.value) : entry.value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                        </div>
                                        {entry.batch_id && entry.batch_total_value && (entry.batch_count || 0) > 1 && (
                                            <div className="text-[9px] font-black text-cyan-400 whitespace-nowrap">
                                                Total NF: {entry.batch_total_value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                            </div>
                                        )}
                                        <div className="flex items-center gap-2">
                                            <StatusBadge s={entry.status} />
                                            {entry.is_reconciled && (
                                                <span className="material-symbols-outlined text-[14px] text-emerald-500" title="Verificado pelo Banco">verified</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-col gap-2 bg-black/20 p-3 rounded-xl border border-white/[0.03]">
                                    <div className="flex items-center gap-4 text-[10px]">
                                        <div className="flex items-center gap-1.5 text-slate-400 font-medium truncate">
                                            <span className="material-symbols-outlined text-[14px] text-primary">store</span>
                                            {entry.supplier || 'Sem Fornecedor'}
                                        </div>
                                        <div className="flex items-center gap-1.5 text-slate-400 font-medium truncate">
                                            <span className="material-symbols-outlined text-[14px] text-primary">school</span>
                                            {entry.school.substring(0, 15)}...
                                        </div>
                                    </div>
                                    {entry.type === 'Saída' && entry.category !== 'Tarifa Bancária' && (
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className={`text-[8px] font-bold uppercase flex items-center gap-1 ${hasPaymentData ? 'text-emerald-500/80' : 'text-slate-500'}`} title={hasPaymentData ? 'Dados de pagamento completos' : 'Faltam dados de pagamento (data e número)'}>
                                                <span className="material-symbols-outlined text-[10px]">{hasPaymentData ? 'task_alt' : 'hourglass_empty'}</span>
                                                Dados Pgto
                                            </span>
                                            <span className={`text-[8px] font-bold uppercase flex items-center gap-1 ${hasPaymentVoucher ? 'text-emerald-500/80' : 'text-slate-500'}`} title={hasPaymentVoucher ? 'Comprovante anexado' : 'Falta anexo do comprovante'}>
                                                <span className="material-symbols-outlined text-[10px]">{hasPaymentVoucher ? 'verified_user' : 'error'}</span>
                                                Comprovante
                                            </span>
                                        </div>
                                    )}
                                    <div className="h-px bg-white/[0.05] w-full" />
                                    <div className="flex items-center justify-between">
                                        <div className="flex flex-col gap-0.5">
                                            <span className="text-xs text-blue-400 font-black uppercase tracking-wider">{entry.program}</span>
                                            <span className="text-xs text-slate-500 font-medium line-clamp-1">{entry.rubric}</span>
                                        </div>
                                        <div className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${entry.nature === 'Custeio' ? 'text-sky-400 bg-sky-500/10' : 'text-amber-400 bg-amber-500/10'}`}>
                                            {entry.nature}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex justify-between items-center bg-white/[0.02] -mx-4 -mb-4 px-4 py-3 border-t border-white/5">
                                    <div className="text-[10px] text-slate-500 font-bold flex items-center gap-1.5">
                                        <span className="material-symbols-outlined text-sm">payments</span>
                                        {entry.payment_method}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button onClick={() => onManageDocs(entry)} className="w-11 h-11 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center transition-all active:scale-95 shadow-sm border border-blue-500/20" title="Documentos (Recibo, Ata, etc)">
                                            <span className="material-symbols-outlined text-[20px]">description</span>
                                        </button>
                                        {canEdit && (
                                            <button onClick={() => onEdit(entry)} className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center transition-all active:scale-95 shadow-sm border border-primary/20" title="Editar">
                                                <span className="material-symbols-outlined text-[20px]">edit</span>
                                            </button>
                                        )}
                                        {canSuspend && (entry.is_suspended ? onReactivate : onSuspend) && (
                                            <button
                                                onClick={() => entry.is_suspended ? onReactivate?.(entry) : onSuspend?.(entry)}
                                                className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all active:scale-95 shadow-sm border ${entry.is_suspended ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-amber-500/10 text-amber-400 border-amber-500/20'}`}
                                                title={entry.is_suspended ? 'Reativar Lançamento' : 'Suspender Lançamento'}
                                            >
                                                <span className="material-symbols-outlined text-[20px]">{entry.is_suspended ? 'play_circle' : 'pause_circle'}</span>
                                            </button>
                                        )}
                                        {(canDelete || isAdmin) && (
                                            <button onClick={() => onDelete(entry)} className="w-11 h-11 rounded-xl bg-red-500/10 text-red-400 flex items-center justify-center transition-all active:scale-95 shadow-sm border border-red-500/20" title="Excluir permanentemente">
                                                <span className="material-symbols-outlined text-[20px]">delete_forever</span>
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* Desktop View: Table */}
            <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[1000px]">
                    <thead className="bg-[#111a22]/80 backdrop-blur-md sticky top-0 z-10">
                        <tr className="border-b border-surface-border">
                            {showCheckboxes && (
                                <th className="p-5 w-12">
                                    <input
                                        type="checkbox"
                                        aria-label="Selecionar todos"
                                        checked={selectedIds.length === entries.length && entries.length > 0}
                                        onChange={onToggleSelectAll}
                                        className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-primary focus:ring-primary focus:ring-offset-background-dark"
                                    />
                                </th>
                            )}
                            <th className="p-5 text-[10px] font-black uppercase tracking-widest text-slate-500">Fluxo</th>
                            <th className="p-5 text-[10px] font-black uppercase tracking-widest text-slate-500">Descrição / Contexto</th>
                            <th className="p-5 text-[10px] font-black uppercase tracking-widest text-slate-500">Recurso & Natureza</th>
                            <th className="p-5 text-[10px] font-black uppercase tracking-widest text-slate-500 text-right">Valor</th>
                            <th className="p-5 text-[10px] font-black uppercase tracking-widest text-slate-500 text-center">Status</th>
                            <th className="p-5 text-[10px] font-black uppercase tracking-widest text-slate-500 text-center">Gestão</th>
                        </tr>
                    </thead>
                    <tbody>
                        {entries.length === 0 ? (
                            <tr>
                                <td colSpan={showCheckboxes ? 7 : 6} className="p-20 text-center text-slate-500 italic">
                                    Nenhum lançamento encontrado para os filtros selecionados.
                                </td>
                            </tr>
                        ) : (
                            entries.map((entry) => {
                                const displayDate = entry.payment_date || entry.invoice_date || entry.date;
                                const hasPaymentData = !!(entry.payment_date && entry.auth_number);
                                const hasPaymentVoucher = hasPaymentVoucherAttachment(entry.attachments);

                                return (
                                    <tr key={entry.id} className={`border-b border-surface-border/50 transition-colors group ${entry.is_suspended ? 'bg-rose-500/[0.06] border-l-4 border-l-rose-500 hover:bg-rose-500/[0.10]' : selectedIds.includes(entry.id) ? 'bg-primary/5 hover:bg-white/5' : 'hover:bg-white/5'}`}>
                                        {showCheckboxes && (
                                            <td className="p-5 w-12">
                                                <input
                                                    type="checkbox"
                                                    aria-label="Selecionar"
                                                    checked={selectedIds.includes(entry.id)}
                                                    onChange={() => onToggleSelect(entry.id)}
                                                    className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-primary"
                                                />
                                            </td>
                                        )}
                                        <td className="p-5">
                                            <div className="flex flex-col">
                                                <span className={`text-[10px] font-black uppercase tracking-tighter ${entry.type === 'Entrada' ? 'text-green-500' : 'text-orange-500'}`}>
                                                    {entry.type}
                                                </span>
                                                <span className="text-xs text-slate-300 font-mono mt-0.5" title={entry.payment_date ? 'Data do Pagamento' : (entry.invoice_date ? 'Data da Nota' : 'Data do Lançamento')}>
                                                    {new Date(displayDate + 'T12:00:00').toLocaleDateString('pt-BR')}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="p-5">
                                            <div className="flex flex-col gap-0.5">
                                                <span className="text-sm text-white font-bold flex items-center gap-2 flex-wrap">
                                                    <span className={`line-clamp-1 ${entry.is_suspended ? 'line-through text-slate-400' : ''}`}>{entry.description}</span>
                                                    {entry.document_number?.trim() && (
                                                        <span
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/10 border border-sky-500/25 text-sky-300 text-[10px] font-black font-mono shrink-0"
                                                            title={`Nota Fiscal / Documento Nº ${entry.document_number.trim()}`}
                                                        >
                                                            <span className="material-symbols-outlined text-[12px]">receipt_long</span>
                                                            NF {entry.document_number.trim()}
                                                        </span>
                                                    )}
                                                    {entry.is_suspended && (
                                                        <span
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-black uppercase tracking-wider shrink-0"
                                                            title={entry.suspension_reason ? `Suspenso${entry.suspended_by_name ? ` por ${entry.suspended_by_name}` : ''}: ${entry.suspension_reason}` : 'Lançamento suspenso (fora dos cálculos)'}
                                                        >
                                                            <span className="material-symbols-outlined text-[12px]">pause_circle</span>
                                                            Suspenso
                                                        </span>
                                                    )}
                                                    {entry.batch_id && (entry.batch_count || 0) > 1 && (
                                                        <span
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[9px] font-black uppercase tracking-wider shrink-0"
                                                            title={`Rateio (${entry.batch_count} partes) • Total da Nota: ${(entry.batch_total_value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`}
                                                        >
                                                            <span className="material-symbols-outlined text-[12px]">call_split</span>
                                                            Rateio ({entry.batch_count})
                                                        </span>
                                                    )}
                                                    {entry.attachments && entry.attachments.length > 0 && (
                                                        <span className="material-symbols-outlined text-[16px] text-primary shrink-0" title={`${entry.attachments.length} anexo(s)`}>attachment</span>
                                                    )}
                                                    {entry.notes?.trim() && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => { e.stopPropagation(); setNotePreviewEntry(entry); }}
                                                            title={entry.notes.trim()}
                                                            aria-label="Ver observação/aviso do lançamento"
                                                            className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 hover:bg-amber-500 hover:text-black transition-all shrink-0"
                                                        >
                                                            <span className="material-symbols-outlined text-[15px]">notification_important</span>
                                                        </button>
                                                    )}
                                                </span>
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-[10px] text-slate-500 font-medium flex items-center gap-1">
                                                        <span className="material-symbols-outlined text-[12px]">store</span>
                                                        {entry.supplier}
                                                    </span>
                                                    <span className="text-slate-700 text-[10px]">•</span>
                                                    <span className="text-[10px] text-slate-500 font-medium flex items-center gap-1">
                                                        <span className="material-symbols-outlined text-[12px]">school</span>
                                                        {entry.school}
                                                    </span>
                                                    {entry.type === 'Saída' && entry.category !== 'Tarifa Bancária' && (
                                                        <>
                                                            <span className="text-slate-700 text-[10px]">•</span>
                                                            <span className={`text-[8px] font-bold uppercase flex items-center gap-1 ${hasPaymentData ? 'text-emerald-500/80' : 'text-slate-500'}`} title={hasPaymentData ? 'Dados de pagamento completos' : 'Faltam dados de pagamento (data e número)'}>
                                                                <span className="material-symbols-outlined text-[10px]">{hasPaymentData ? 'task_alt' : 'hourglass_empty'}</span>
                                                                Dados Pgto
                                                            </span>
                                                            <span className="text-slate-700 text-[10px]">•</span>
                                                            <span className={`text-[8px] font-bold uppercase flex items-center gap-1 ${hasPaymentVoucher ? 'text-emerald-500/80' : 'text-slate-500'}`} title={hasPaymentVoucher ? 'Comprovante anexado' : 'Falta anexo do comprovante'}>
                                                                <span className="material-symbols-outlined text-[10px]">{hasPaymentVoucher ? 'verified_user' : 'error'}</span>
                                                                Comprovante
                                                            </span>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-5">
                                            <div className="flex flex-col">
                                                <span className="text-xs text-blue-400 font-bold">{entry.program}</span>
                                                <div className="flex items-center gap-1.5 mt-0.5">
                                                    <span className="text-[10px] text-slate-400">{entry.rubric}</span>
                                                    <span className="w-1 h-1 rounded-full bg-slate-700"></span>
                                                    <span className={`text-[10px] font-black uppercase ${entry.nature === 'Custeio' ? 'text-sky-400' : 'text-amber-400'}`}>
                                                        {entry.nature}
                                                    </span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-5 text-right font-mono">
                                            <div className={`text-sm font-black whitespace-nowrap ${entry.is_suspended ? 'line-through text-slate-500' : (entry.value < 0 || entry.type === 'Saída' ? 'text-red-400' : 'text-green-400')}`}>
                                                {(entry.type === 'Saída' ? -Math.abs(entry.value) : entry.value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                            </div>
                                            {entry.batch_id && entry.batch_total_value && (entry.batch_count || 0) > 1 && (
                                                <div className="text-[9px] font-black text-cyan-400 mt-0.5 whitespace-nowrap">
                                                    Total NF: {entry.batch_total_value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                                </div>
                                            )}
                                            <div className="text-[9px] text-slate-500 mt-0.5 font-bold uppercase tracking-tighter">
                                                {entry.payment_method}
                                            </div>
                                        </td>
                                        <td className="p-5 text-center">
                                            <div className="flex flex-col items-center gap-1.5">
                                                <div className="flex items-center gap-1.5">
                                                    <StatusBadge s={entry.status} />
                                                    {entry.is_reconciled && (
                                                        <span className="material-symbols-outlined text-[16px] text-emerald-500" title="Auditado: Conciliado com extrato bancário">verified</span>
                                                    )}
                                                </div>
                                                {canEdit && entry.type === 'Saída' && (
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); onConciliate(entry.id, entry.status); }}
                                                        className={`text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-lg transition-all ${entry.status === TransactionStatus.CONCILIADO ? 'bg-blue-500 text-white' : 'text-slate-500 hover:text-white hover:bg-white/10'}`}
                                                    >
                                                        {entry.status === TransactionStatus.CONCILIADO ? 'Conciliado' : 'Conciliar'}
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                        <td className="p-5">
                                            <div className="flex items-center justify-center gap-2">
                                                <button onClick={() => onManageDocs(entry)} className="w-8 h-8 rounded-lg bg-blue-500/10 hover:bg-blue-500 hover:text-white text-blue-400 flex items-center justify-center transition-all" title="Documentos (Recibo, Ata, etc)">
                                                    <span className="material-symbols-outlined text-[18px]">description</span>
                                                </button>
                                                {canEdit && (
                                                    <button onClick={() => onEdit(entry)} className="w-8 h-8 rounded-lg bg-white/5 hover:bg-primary/20 text-slate-400 hover:text-primary transition-all flex items-center justify-center" title="Editar">
                                                        <span className="material-symbols-outlined text-[18px]">edit</span>
                                                    </button>
                                                )}
                                                {canSuspend && (entry.is_suspended ? onReactivate : onSuspend) && (
                                                    <button
                                                        onClick={() => entry.is_suspended ? onReactivate?.(entry) : onSuspend?.(entry)}
                                                        className={`w-8 h-8 rounded-lg bg-white/5 transition-all flex items-center justify-center ${entry.is_suspended ? 'hover:bg-emerald-500/20 text-emerald-400' : 'hover:bg-amber-500/20 text-amber-400'}`}
                                                        title={entry.is_suspended ? 'Reativar Lançamento' : 'Suspender Lançamento'}
                                                    >
                                                        <span className="material-symbols-outlined text-[18px]">
                                                            {entry.is_suspended ? 'play_circle' : 'pause_circle'}
                                                        </span>
                                                    </button>
                                                )}
                                                {(canDelete || isAdmin) && (
                                                    <button onClick={() => onDelete(entry)} className="w-8 h-8 rounded-lg bg-white/5 hover:bg-red-500/20 text-slate-400 hover:text-red-500 transition-all flex items-center justify-center" title="Excluir permanentemente">
                                                        <span className="material-symbols-outlined text-[18px]">delete_forever</span>
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {notePreviewEntry && (
                <div
                    className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
                    onClick={() => setNotePreviewEntry(null)}
                >
                    <div
                        className="w-full max-w-lg bg-[#0f172a] border border-amber-500/30 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between p-5 border-b border-white/5 bg-amber-500/[0.06]">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                                    <span className="material-symbols-outlined text-[22px]">notification_important</span>
                                </div>
                                <div className="min-w-0">
                                    <h3 className="text-sm font-black text-white uppercase tracking-wider">Observação / Aviso</h3>
                                    <p className="text-xs text-slate-400 truncate">{notePreviewEntry.description}</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setNotePreviewEntry(null)}
                                aria-label="Fechar observação"
                                className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-all shrink-0"
                            >
                                <span className="material-symbols-outlined text-[18px]">close</span>
                            </button>
                        </div>

                        <div className="p-5 flex flex-col gap-4">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                                <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 font-bold text-slate-300">
                                    {notePreviewEntry.school}
                                </span>
                                <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 font-bold text-blue-400">
                                    {notePreviewEntry.program}
                                </span>
                                <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 font-mono">
                                    {new Date((notePreviewEntry.payment_date || notePreviewEntry.invoice_date || notePreviewEntry.date) + 'T12:00:00').toLocaleDateString('pt-BR')}
                                </span>
                            </div>

                            <div className="bg-[#111a22] border border-amber-500/20 rounded-2xl p-4 text-sm text-slate-100 leading-relaxed whitespace-pre-wrap break-words max-h-[50vh] overflow-y-auto">
                                {notePreviewEntry.notes}
                            </div>

                            <div className="flex justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setNotePreviewEntry(null)}
                                    className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold transition-all"
                                >
                                    Fechar
                                </button>
                                {canEdit && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const target = notePreviewEntry;
                                            setNotePreviewEntry(null);
                                            onEdit(target);
                                        }}
                                        className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold flex items-center gap-1.5 transition-all"
                                    >
                                        <span className="material-symbols-outlined text-[16px]">edit</span>
                                        Editar Lançamento
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default FinancialTable;
