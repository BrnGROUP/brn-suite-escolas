
import React from 'react';
import { AccountabilityProcess } from '../../types';
import { formatCurrency } from '../../lib/printUtils';
import { isChamadaPublicaEntry } from '../../lib/orderAuthorizationText';
import { getBatchBaseDescription } from '../../lib/batchRateioUtils';
import { hasFullAccountabilityPacketAttachment, isEntryStatusPaidLike } from '../../lib/entryValidation';

interface ReportsTableProps {
    processes: AccountabilityProcess[];
    onEdit: (process: AccountabilityProcess) => void;
    onDelete: (id: string) => void;
    onSuspend?: (process: AccountabilityProcess) => void;
    onReactivate?: (process: AccountabilityProcess) => void;
    onPrint: (process: AccountabilityProcess, template: string) => void;
    onEditEntry?: (entry: any) => void;
    canEdit?: boolean;
    canSuspend?: boolean;
    canDelete?: boolean;
    canEditEntry?: boolean;
    isSupplier?: boolean;
}

const ReportsTable: React.FC<ReportsTableProps> = ({
    processes,
    onEdit,
    onDelete,
    onSuspend,
    onReactivate,
    onPrint,
    onEditEntry,
    canEdit = false,
    canSuspend = false,
    canDelete = false,
    canEditEntry = false,
    isSupplier = false
}) => {
    const [attachmentsProcessId, setAttachmentsProcessId] = React.useState<string | null>(null);
    return (
        <div className="grid grid-cols-1 gap-4">
            {processes.length === 0 ? (
                <div className="bg-surface-dark border border-surface-border rounded-2xl p-12 text-center text-slate-500 flex flex-col items-center gap-3">
                    <span className="material-symbols-outlined text-4xl opacity-20">search_off</span>
                    <p>Nenhuma prestação de contas encontrada com os filtros selecionados.</p>
                </div>
            ) : processes.map(process => {
                const entry = (process as any).financial_entries;
                const isAwardProcess = !entry && process.contract_id;
                const isChamadaPublica = isChamadaPublicaEntry(entry, process);
                const batchEntries: any[] = (process as any).batch_entries || [];
                const isRateioBatch = batchEntries.length > 1;
                const batchRubrics: string[] = (process as any).batch_rubrics || [];
                const schoolName = entry?.schools?.name || (process as any).schools?.name || '---';
                const description =
                    (isRateioBatch ? getBatchBaseDescription(batchEntries) : null) ||
                    entry?.description ||
                    (process as any).description ||
                    (isAwardProcess ? 'Documentação Inicial de Contrato' : 'Processo sem descrição');
                const supplierName = entry?.suppliers?.name || (process as any).accountability_quotes?.find((q: any) => q.is_winner)?.supplier_name || '---';
                const dateStr = entry?.date || (process as any).created_at;
                const winnerTotal = (process as any).accountability_quotes?.find((q: any) => q.is_winner)?.total_value;
                const value = Math.abs(
                    (process as any).batch_total_value ||
                    (winnerTotal ? winnerTotal - (process.discount || 0) : 0) ||
                    entry?.value ||
                    0
                );

                const mergedAttachments = [
                    ...((process as any).attachments || []),
                    ...(entry?.attachments || []),
                ].filter((att: any, idx: number, arr: any[]) => {
                    if (!att?.url) return false;
                    return arr.findIndex((a: any) => a?.url === att.url) === idx;
                });
                const hasFullSignedDossier = hasFullAccountabilityPacketAttachment(mergedAttachments);
                const isEntryPaid = Boolean(entry?.status && isEntryStatusPaidLike(entry.status));
                const isSuspended = Boolean((process as any).is_suspended);

                return (
                    <div key={process.id} className={`bg-surface-dark border ${isSuspended ? 'border-rose-500/40 border-l-4 border-l-rose-500 bg-rose-500/[0.04]' : isAwardProcess ? 'border-primary/20 bg-primary/[0.02]' : 'border-surface-border'} rounded-2xl p-4 md:p-6 hover:border-primary/40 transition-all flex flex-col gap-4 group overflow-hidden`}>
                        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">

                        <div className="flex items-start md:items-center gap-4 w-full lg:flex-1 min-w-0">
                            <div className={`w-12 h-12 shrink-0 rounded-xl flex items-center justify-center ${process.status === 'Concluído' ? 'bg-green-500/10 text-green-400' : 'bg-primary/10 text-primary'}`}>
                                <span className="material-symbols-outlined text-3xl font-light">
                                    {process.status === 'Concluído' ? 'check_circle' : 'pending'}
                                </span>
                            </div>
                            <div className="flex flex-col gap-1 min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h3 className={`font-bold group-hover:text-primary transition-colors truncate text-sm md:text-base ${isSuspended ? 'line-through text-slate-400' : 'text-white'}`}>{description}</h3>
                                    {isSuspended && (
                                        <span
                                            className="text-[8px] bg-rose-500/20 text-rose-300 px-2 py-0.5 rounded border border-rose-500/40 font-black uppercase whitespace-nowrap flex items-center gap-1"
                                            title={(process as any).suspension_reason ? `Suspensa${(process as any).suspended_by_name ? ` por ${(process as any).suspended_by_name}` : ''}: ${(process as any).suspension_reason}` : 'Prestação suspensa (aguardando revisão do ADM)'}
                                        >
                                            <span className="material-symbols-outlined text-[10px]">pause_circle</span> Suspensa
                                        </span>
                                    )}
                                    {isAwardProcess && (
                                        <span className="text-[8px] bg-primary/20 text-primary px-2 py-0.5 rounded border border-primary/20 font-black uppercase whitespace-nowrap flex items-center gap-1">
                                            <span className="material-symbols-outlined text-[10px]">history_edu</span> Cotação de Contrato
                                        </span>
                                    )}
                                    {isChamadaPublica && (
                                        <span className="text-[8px] bg-emerald-500/15 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/25 font-black uppercase whitespace-nowrap flex items-center gap-1">
                                            <span className="material-symbols-outlined text-[10px]">agriculture</span> Chamada Pública
                                        </span>
                                    )}
                                    {isRateioBatch && (
                                        <span
                                            className="text-[8px] bg-cyan-500/15 text-cyan-300 px-2 py-0.5 rounded border border-cyan-500/25 font-black uppercase whitespace-nowrap flex items-center gap-1"
                                            title={batchRubrics.join(' / ')}
                                        >
                                            <span className="material-symbols-outlined text-[10px]">call_split</span> Rateio ({batchEntries.length} rubricas)
                                        </span>
                                    )}
                                    {hasFullSignedDossier && (
                                        <span
                                            className="text-[8px] bg-emerald-500/15 text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/30 font-black uppercase whitespace-nowrap flex items-center gap-1"
                                            title="Prestação de contas completa (analisada, paga e assinada) anexada"
                                        >
                                            <span className="material-symbols-outlined text-[10px]">folder_zip</span> Prestação Completa
                                        </span>
                                    )}
                                    <span className="text-[9px] bg-white/5 text-slate-400 px-2 py-0.5 rounded border border-white/10 font-black uppercase whitespace-nowrap">{entry?.nature || 'LICITAÇÃO'}</span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:flex lg:flex-wrap gap-x-4 gap-y-2 mt-2">
                                    <span className="text-[10px] uppercase font-black text-slate-300 flex items-center gap-1.5 min-w-0">
                                        <span className="material-symbols-outlined text-sm text-primary shrink-0">school</span>
                                        <span className="truncate">{schoolName}</span>
                                    </span>
                                    <span className="text-[10px] uppercase font-black text-slate-500 flex items-center gap-1.5 min-w-0">
                                        <span className="material-symbols-outlined text-sm shrink-0">person</span>
                                        <span className="truncate">{supplierName}</span>
                                    </span>
                                    <span className="text-[10px] uppercase font-black text-slate-500 flex items-center gap-1.5 whitespace-nowrap">
                                        <span className="material-symbols-outlined text-sm shrink-0">calendar_month</span>
                                        {dateStr ? new Date(dateStr).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '---'}
                                    </span>
                                    <span className="text-[10px] uppercase font-black text-primary flex items-center gap-1.5 min-w-0">
                                        <span className="material-symbols-outlined text-sm shrink-0">account_balance</span>
                                        <span className="truncate">{entry?.programs?.name || (process as any).programs?.name || '---'}</span>
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between lg:justify-end gap-5 w-full lg:w-auto pt-5 lg:pt-0 border-t lg:border-t-0 border-white/5 min-w-0">
                             <div className="flex flex-row md:flex-col items-center md:items-end justify-between md:justify-center gap-1.5 px-1 md:px-0 shrink-0">
                                <span className={`text-xl font-black ${isSuspended ? 'line-through text-slate-500' : 'text-white'}`}>{formatCurrency(value)}</span>
                                <span
                                    title={
                                        !isSuspended && process.status !== 'Concluído' && hasFullSignedDossier && !isEntryPaid
                                            ? 'Prestação Completa anexada — será concluída automaticamente assim que o lançamento for marcado como Pago'
                                            : undefined
                                    }
                                    className={`text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg ${isSuspended ? 'bg-rose-500/15 text-rose-300' : process.status === 'Concluído' ? 'bg-green-500/10 text-green-500' : 'bg-primary/10 text-primary'}`}
                                >
                                    {isSuspended ? 'Suspensa' : process.status}
                                </span>
                            </div>

                            <div className="flex flex-col gap-2 w-full lg:flex-row lg:items-center lg:gap-1 lg:bg-black/40 lg:p-1.5 lg:rounded-2xl lg:border lg:border-white/10 lg:w-auto">
                                {/* Primary Actions: Edit, Suspend & Delete */}
                                {(canEdit || (canEditEntry && onEditEntry && entry && !isAwardProcess) || canSuspend || canDelete) && (
                                    <>
                                        <div className="flex items-center gap-2 w-full lg:w-auto lg:p-0">
                                            {canEdit && (
                                                <button
                                                    onClick={() => onEdit(process)}
                                                    className="flex-1 lg:flex-none p-3 lg:p-2.5 bg-primary/20 hover:bg-primary text-primary hover:text-white rounded-xl transition-all flex items-center justify-center gap-2"
                                                    title="Editar / Visualizar"
                                                >
                                                    <span className="material-symbols-outlined text-[20px]">edit_document</span>
                                                    <span className="lg:hidden text-[10px] font-black uppercase tracking-widest">Editar</span>
                                                </button>
                                            )}

                                            {canEditEntry && onEditEntry && entry && !isAwardProcess && (
                                                <button
                                                    onClick={() => onEditEntry(entry)}
                                                    className="flex-1 lg:flex-none p-3 lg:p-2.5 bg-sky-500/10 hover:bg-sky-500 text-sky-400 hover:text-white rounded-xl transition-all flex items-center justify-center gap-2"
                                                    title="Editar Lançamento"
                                                >
                                                    <span className="material-symbols-outlined text-[20px]">edit_square</span>
                                                    <span className="lg:hidden text-[10px] font-black uppercase tracking-widest">Lançamento</span>
                                                </button>
                                            )}

                                            {canSuspend && (isSuspended ? onReactivate : onSuspend) && (
                                                <button
                                                    onClick={() => isSuspended ? onReactivate?.(process) : onSuspend?.(process)}
                                                    className={`flex-1 lg:flex-none p-3 lg:p-2.5 rounded-xl transition-all flex items-center justify-center gap-2 ${isSuspended ? 'bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white' : 'bg-amber-500/10 hover:bg-amber-500 text-amber-400 hover:text-slate-950'}`}
                                                    title={isSuspended ? 'Reativar Prestação' : 'Suspender Prestação'}
                                                >
                                                    <span className="material-symbols-outlined text-[20px]">{isSuspended ? 'play_circle' : 'pause_circle'}</span>
                                                    <span className="lg:hidden text-[10px] font-black uppercase tracking-widest">{isSuspended ? 'Reativar' : 'Suspender'}</span>
                                                </button>
                                            )}

                                            {canDelete && (
                                                <button
                                                    onClick={() => onDelete(process.id)}
                                                    className="flex-1 lg:flex-none p-3 lg:p-2.5 bg-red-500/10 hover:bg-red-500 text-slate-400 hover:text-white rounded-xl transition-all flex items-center justify-center gap-2"
                                                    title="Excluir Processo Permanentemente"
                                                >
                                                    <span className="material-symbols-outlined text-[20px]">delete_forever</span>
                                                    <span className="lg:hidden text-[10px] font-black uppercase tracking-widest">Excluir</span>
                                                </button>
                                            )}
                                        </div>

                                        <div className="hidden lg:block w-px h-6 bg-white/10 mx-1 shrink-0"></div>
                                        <div className="lg:hidden h-px bg-white/5 my-1"></div>
                                    </>
                                )}

                                {/* Secondary Actions: Print Templates & Attachments */}
                                <div className="bg-black/20 lg:bg-transparent p-2 lg:p-0 rounded-xl lg:rounded-none border border-white/5 lg:border-none">
                                    <div className="grid grid-cols-4 sm:flex sm:items-center gap-1">
                                        {!isSupplier && (
                                            <button onClick={() => onPrint(process, 'ata')} className="p-2.5 hover:bg-white/10 text-slate-400 hover:text-white rounded-xl transition-all flex items-center justify-center" title="Ata de Assembleia">
                                                <span className="material-symbols-outlined text-[20px]">description</span>
                                            </button>
                                        )}
                                        <button onClick={() => onPrint(process, 'ordem')} className="p-2.5 hover:bg-white/10 text-slate-400 hover:text-white rounded-xl transition-all flex items-center justify-center" title="Ordem de Compra">
                                            <span className="material-symbols-outlined text-[20px]">shopping_cart</span>
                                        </button>
                                        {!isSupplier && (
                                            <button onClick={() => onPrint(process, 'consolidacao')} className="p-2.5 hover:bg-white/10 text-slate-400 hover:text-white rounded-xl transition-all flex items-center justify-center" title="Consolidação de Preços">
                                                <span className="material-symbols-outlined text-[20px]">analytics</span>
                                            </button>
                                        )}
                                        <button onClick={() => onPrint(process, 'recibo')} className="p-2.5 hover:bg-white/10 text-slate-400 hover:text-white rounded-xl transition-all flex items-center justify-center" title="Recibo de Pagamento">
                                            <span className="material-symbols-outlined text-[20px]">payments</span>
                                        </button>

                                        <div className="hidden lg:block w-px h-4 bg-white/5 mx-1 shrink-0"></div>

                                        <div className="col-span-4 mt-1 sm:mt-0 sm:col-auto flex items-center gap-0.5 px-1 bg-white/5 rounded-lg py-0.5 justify-around sm:justify-start">
                                            <button onClick={() => onPrint(process, 'cotacao1')} className="p-2 shrink-0 hover:bg-primary/20 text-slate-400 hover:text-primary rounded-lg transition-all flex flex-col items-center" title={isSupplier ? 'Minha Cotação' : 'Cotação 1'}>
                                                <span className="material-symbols-outlined text-[16px]">request_quote</span>
                                                <span className="text-[7px] font-black">{isSupplier ? 'COT' : '1'}</span>
                                            </button>
                                            {!isSupplier && (
                                                <>
                                                    <button onClick={() => onPrint(process, 'cotacao2')} className="p-2 shrink-0 hover:bg-primary/20 text-slate-400 hover:text-primary rounded-lg transition-all flex flex-col items-center" title="Cotação 2">
                                                        <span className="material-symbols-outlined text-[16px]">request_quote</span>
                                                        <span className="text-[7px] font-black">2</span>
                                                    </button>
                                                    <button onClick={() => onPrint(process, 'cotacao3')} className="p-2 shrink-0 hover:bg-primary/20 text-slate-400 hover:text-primary rounded-lg transition-all flex flex-col items-center" title="Cotação 3">
                                                        <span className="material-symbols-outlined text-[16px]">request_quote</span>
                                                        <span className="text-[7px] font-black">3</span>
                                                    </button>
                                                </>
                                            )}
                                        </div>

                                        {mergedAttachments.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setAttachmentsProcessId(attachmentsProcessId === process.id ? null : process.id)}
                                                className={`p-2.5 rounded-xl transition-all flex items-center justify-center gap-1 ${attachmentsProcessId === process.id ? 'bg-teal-500 text-slate-950' : 'bg-teal-500/10 hover:bg-teal-500/20 text-teal-400'}`}
                                                title={`Baixar anexos (${mergedAttachments.length})`}
                                            >
                                                <span className="material-symbols-outlined text-[18px]">attach_file</span>
                                                <span className="text-[10px] font-black">{mergedAttachments.length}</span>
                                            </button>
                                        )}

                                        {!isSupplier && (
                                            <>
                                                <div className="hidden lg:block w-px h-4 bg-white/5 mx-1 shrink-0"></div>
                                                <button onClick={() => onPrint(process, 'todos')} className="p-2.5 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-xl transition-all flex items-center justify-center col-span-4 sm:col-auto mt-1 sm:mt-0" title="Imprimir Todos os Documentos">
                                                    <span className="material-symbols-outlined text-[20px]">print</span>
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                        </div>

                        {attachmentsProcessId === process.id && mergedAttachments.length > 0 && (
                            <div className="pt-3 border-t border-white/5 flex flex-wrap gap-2">
                                {[...mergedAttachments]
                                    .sort((a: any, b: any) => (hasFullAccountabilityPacketAttachment([a]) ? 0 : 1) - (hasFullAccountabilityPacketAttachment([b]) ? 0 : 1))
                                    .map((att: any, idx: number) => {
                                    const isFullPacket = hasFullAccountabilityPacketAttachment([att]);
                                    return (
                                        <a
                                            key={att.id || idx}
                                            href={att.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs transition-all ${
                                                isFullPacket
                                                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-100 font-bold'
                                                    : 'bg-white/[0.04] hover:bg-primary/20 border-white/10 text-slate-200'
                                            }`}
                                        >
                                            <span className={`material-symbols-outlined text-sm ${isFullPacket ? 'text-emerald-400' : 'text-primary'}`}>
                                                {isFullPacket ? 'folder_zip' : 'download'}
                                            </span>
                                            <span className="max-w-[240px] truncate">{att.name || att.category || 'Documento'}</span>
                                            {att.category && (
                                                <span className={`text-[9px] font-black uppercase ${isFullPacket ? 'text-emerald-300' : 'text-slate-500'}`}>
                                                    ({att.category})
                                                </span>
                                            )}
                                        </a>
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

export default ReportsTable;
