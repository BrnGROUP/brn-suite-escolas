import React, { useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useQuery } from '@tanstack/react-query';
import { useToast } from '../../context/ToastContext';
import { printDocument, getContractPrintTitle, getDocumentPrintTitle } from '../../lib/printUtils';
import {
    generateAtaHTML,
    generateOrdemHTML,
    generateConsolidacaoHTML,
    generateReciboHTML,
    generateCotacaoHTML,
    generateContratoServicoHTML,
    generateAditivoHTML,
    generateContratoGasHTML,
    generateAllDocumentsHTML
} from '../../lib/documentTemplates';
import { resolveOrdemAuthorizationText } from '../../lib/orderAuthorizationText';
import { useOrderAuthorizationRules } from '../../hooks/useOrderAuthorizationRules';
import { hasFullAccountabilityPacketAttachment } from '../../lib/entryValidation';
import { UserRole } from '../../types';

interface EntryDocsModalProps {
    isOpen: boolean;
    onClose: () => void;
    entry: any | null;
    userRole?: UserRole;
}

const EntryDocsModal: React.FC<EntryDocsModalProps> = ({ isOpen, onClose, entry }) => {
    const { addToast } = useToast();
    const { customRules: orderAuthRules } = useOrderAuthorizationRules();
    const [isGeneratingReceipt, setIsGeneratingReceipt] = useState(false);

    const { data: process, isLoading } = useQuery({
        queryKey: ['accountability_process_for_entry', entry?.id, entry?.batch_id || null],
        queryFn: async () => {
            if (!entry?.id) return null;

            const selectClause = `
                *, 
                schools(name),
                financial_entries(*, schools(*), programs(name), rubrics(name), suppliers(*), payment_methods(name), supplier_contracts(*, schools(*), programs(name), rubrics(name), suppliers(*))),
                supplier_contracts(*, schools(*), programs(name), rubrics(name), suppliers(*)),
                accountability_items(*),
                accountability_quotes(*, suppliers(*), accountability_quote_items(*))
            `;

            let batchRows: any[] | null = null;
            if (entry.batch_id) {
                const { data: siblings } = await supabase
                    .from('financial_entries')
                    .select('id, batch_id, value, nature, description, rubric_id, status, is_reconciled, rubrics(name), programs(name)')
                    .eq('batch_id', entry.batch_id);
                batchRows = siblings || null;
            }

            let { data, error } = await supabase
                .from('accountability_processes')
                .select(selectClause)
                .eq('financial_entry_id', entry.id)
                .maybeSingle();

            if (error) throw error;

            // If this entry is a rateio sibling, resolve the unified process linked to any sibling in the same batch
            if (!data && batchRows && batchRows.length > 1) {
                const siblingIds = batchRows.map((row: any) => row.id).filter(Boolean);
                const { data: batchProc, error: batchProcErr } = await supabase
                    .from('accountability_processes')
                    .select(selectClause)
                    .in('financial_entry_id', siblingIds)
                    .limit(1)
                    .maybeSingle();

                if (batchProcErr) throw batchProcErr;
                data = batchProc;
            }

            if (!data) return null;
            return {
                ...data,
                contract: (data as any).supplier_contracts || (data as any).financial_entries?.supplier_contracts || null,
                ...(batchRows && batchRows.length > 1 ? { batch_entries: batchRows } : {})
            };
        },
        enabled: !!entry?.id && isOpen
    });

    if (!isOpen) return null;

    const handlePrint = (printProcess: any, type: string) => {
        try {
            let html = '';
            switch (type) {
                case 'ata':
                    html = generateAtaHTML(printProcess);
                    break;
                case 'ordem':
                    html = generateOrdemHTML(printProcess, { customRules: orderAuthRules });
                    break;
                case 'consolidacao':
                    html = generateConsolidacaoHTML(printProcess);
                    break;
                case 'recibo':
                    html = generateReciboHTML(printProcess);
                    break;
                case 'cotacao1':
                    html = generateCotacaoHTML(printProcess, 0);
                    break;
                case 'cotacao2':
                    html = generateCotacaoHTML(printProcess, 1);
                    break;
                case 'cotacao3':
                    html = generateCotacaoHTML(printProcess, 2);
                    break;
                case 'contrato':
                    html = generateContratoServicoHTML(printProcess);
                    break;
                case 'todos':
                    html = generateAllDocumentsHTML(printProcess, { customRules: orderAuthRules });
                    break;
                default:
                    return;
            }
            if (type === 'ordem' || type === 'todos') {
                const firstWarning = resolveOrdemAuthorizationText(printProcess, { customRules: orderAuthRules }).warnings[0];
                if (firstWarning) {
                    addToast(firstWarning, 'warning');
                }
            }
            const printTitle = type === 'contrato'
                ? getContractPrintTitle(printProcess)
                : getDocumentPrintTitle(printProcess, type);
            printDocument(html, printTitle);
        } catch (error: any) {
            addToast(error.message, 'error');
        }
    };

    const handlePrintDirectReceipt = async () => {
        if (!entry || isGeneratingReceipt) return;
        setIsGeneratingReceipt(true);
        try {
            const [entryRes, batchRes] = await Promise.all([
                supabase
                    .from('financial_entries')
                    .select('*, schools(*), programs(name), rubrics(name), suppliers(*), payment_methods(name)')
                    .eq('id', entry.id)
                    .maybeSingle(),
                entry.batch_id
                    ? supabase
                          .from('financial_entries')
                          .select('id, batch_id, value, nature, description, rubric_id, status, is_reconciled, rubrics(name), programs(name)')
                          .eq('batch_id', entry.batch_id)
                    : Promise.resolve({ data: null, error: null })
            ]);

            if (entryRes.error) throw entryRes.error;

            const hydratedEntry = entryRes.data || entry;
            const batchEntries = batchRes.data && batchRes.data.length > 1 ? batchRes.data : undefined;

            const mockProcess = {
                id: 'mock',
                financial_entries: [hydratedEntry],
                ...(batchEntries ? { batch_entries: batchEntries } : {}),
                quotes: [],
                discount: 0
            };
            handlePrint(mockProcess, 'recibo');
        } catch (error: any) {
            addToast(`Erro ao carregar dados completos do recibo: ${error?.message || 'falha inesperada'}`, 'error');
        } finally {
            setIsGeneratingReceipt(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
            <div className="bg-surface-dark border border-white/10 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden relative z-10 flex flex-col animate-in zoom-in-95 duration-200">
                <div className="flex justify-between items-center p-6 border-b border-white/5">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center">
                            <span className="material-symbols-outlined">description</span>
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-white uppercase tracking-tight">Documentos</h2>
                            <p className="text-xs text-slate-400">Prestação de contas do lançamento</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 flex items-center justify-center transition-all">
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>

                <div className="p-6 flex flex-col gap-6">
                    {isLoading ? (
                        <div className="flex flex-col items-center justify-center py-8 gap-4">
                            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                            <p className="text-sm text-slate-400">Buscando processo...</p>
                        </div>
                    ) : process ? (
                        <div className="flex flex-col gap-4">
                            <p className="text-xs text-slate-400 text-center uppercase tracking-widest font-bold">
                                Documentos da Prestação
                            </p>

                            <div className="grid grid-cols-2 gap-3">
                                <button onClick={() => handlePrint(process, 'ata')} className="p-4 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/5 hover:border-white/10 rounded-2xl transition-all flex flex-col items-center gap-2 group">
                                    <span className="material-symbols-outlined text-3xl group-hover:scale-110 transition-transform">description</span>
                                    <span className="text-[10px] font-black uppercase tracking-widest">Ata de Assembleia</span>
                                </button>
                                <button onClick={() => handlePrint(process, 'ordem')} className="p-4 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/5 hover:border-white/10 rounded-2xl transition-all flex flex-col items-center gap-2 group">
                                    <span className="material-symbols-outlined text-3xl group-hover:scale-110 transition-transform">shopping_cart</span>
                                    <span className="text-[10px] font-black uppercase tracking-widest">Ordem de Compra</span>
                                </button>
                                <button onClick={() => handlePrint(process, 'consolidacao')} className="p-4 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/5 hover:border-white/10 rounded-2xl transition-all flex flex-col items-center gap-2 group">
                                    <span className="material-symbols-outlined text-3xl group-hover:scale-110 transition-transform">analytics</span>
                                    <span className="text-[10px] font-black uppercase tracking-widest">Consolidação</span>
                                </button>
                                <button onClick={() => handlePrint(process, 'recibo')} className="p-4 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-2xl transition-all flex flex-col items-center gap-2 group">
                                    <span className="material-symbols-outlined text-3xl group-hover:scale-110 transition-transform">payments</span>
                                    <span className="text-[10px] font-black uppercase tracking-widest">Recibo Pagto</span>
                                </button>
                            </div>

                            <div className="w-full h-px bg-white/5 my-2"></div>
                            <p className="text-xs text-slate-400 text-center uppercase tracking-widest font-bold">
                                Cotações (Pesquisa de Preço)
                            </p>

                            <div className="grid grid-cols-3 gap-3">
                                <button onClick={() => handlePrint(process, 'cotacao1')} className="p-3 bg-white/5 hover:bg-primary/20 text-slate-300 hover:text-primary border border-white/5 hover:border-primary/20 rounded-xl transition-all flex flex-col items-center gap-1 group">
                                    <span className="material-symbols-outlined text-2xl group-hover:scale-110 transition-transform">request_quote</span>
                                    <span className="text-[9px] font-black uppercase tracking-widest">Cotação 1</span>
                                </button>
                                <button onClick={() => handlePrint(process, 'cotacao2')} className="p-3 bg-white/5 hover:bg-primary/20 text-slate-300 hover:text-primary border border-white/5 hover:border-primary/20 rounded-xl transition-all flex flex-col items-center gap-1 group">
                                    <span className="material-symbols-outlined text-2xl group-hover:scale-110 transition-transform">request_quote</span>
                                    <span className="text-[9px] font-black uppercase tracking-widest">Cotação 2</span>
                                </button>
                                <button onClick={() => handlePrint(process, 'cotacao3')} className="p-3 bg-white/5 hover:bg-primary/20 text-slate-300 hover:text-primary border border-white/5 hover:border-primary/20 rounded-xl transition-all flex flex-col items-center gap-1 group">
                                    <span className="material-symbols-outlined text-2xl group-hover:scale-110 transition-transform">request_quote</span>
                                    <span className="text-[9px] font-black uppercase tracking-widest">Cotação 3</span>
                                </button>
                            </div>

                            {(() => {
                                const mergedAttachments = [
                                    ...((process as any).attachments || []),
                                    ...((entry as any)?.attachments || []),
                                ].filter((att, idx, arr) => {
                                    if (!att?.url) return false;
                                    return arr.findIndex(a => a?.url === att.url) === idx;
                                });
                                if (mergedAttachments.length === 0) return null;
                                return (
                                    <>
                                        <div className="w-full h-px bg-white/5 my-1"></div>
                                        <p className="text-xs text-slate-400 text-center uppercase tracking-widest font-bold">Anexos para Download</p>
                                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 custom-scrollbar">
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
                                                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs transition-all ${
                                                            isFullPacket
                                                                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-100 font-bold'
                                                                : 'bg-white/[0.03] hover:bg-white/10 border-white/5 text-slate-200'
                                                        }`}
                                                    >
                                                        <span className="truncate flex items-center gap-2">
                                                            <span className={`material-symbols-outlined text-sm shrink-0 ${isFullPacket ? 'text-emerald-400' : 'text-primary'}`}>
                                                                {isFullPacket ? 'folder_zip' : 'download'}
                                                            </span>
                                                            <span className="truncate">{att.name || att.category || 'Documento Anexo'}</span>
                                                        </span>
                                                        {att.category && (
                                                            <span className={`text-[9px] font-black uppercase shrink-0 ${isFullPacket ? 'text-emerald-300' : 'text-slate-500'}`}>
                                                                {att.category}
                                                            </span>
                                                        )}
                                                    </a>
                                                );
                                            })}
                                        </div>
                                    </>
                                );
                            })()}

                            <div className="w-full h-px bg-white/5 my-2"></div>

                            <button onClick={() => handlePrint(process, 'todos')} className="w-full p-4 bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/20 rounded-2xl transition-all flex items-center justify-center gap-3 group">
                                <span className="material-symbols-outlined text-2xl group-hover:scale-110 transition-transform">print</span>
                                <span className="text-[11px] font-black uppercase tracking-widest">Imprimir Todos de uma vez</span>
                            </button>

                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center py-4 gap-4 text-center">
                            <div className="w-full p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3 text-left">
                                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                                    <span className="material-symbols-outlined text-2xl">warning</span>
                                </div>
                                <div className="space-y-1 min-w-0">
                                    <h3 className="text-amber-200 font-black text-xs uppercase tracking-wider">
                                        Prestação de Contas ainda não criada
                                    </h3>
                                    <p className="text-xs text-amber-100/80 leading-relaxed">
                                        Este lançamento ainda não possui um processo de prestação de contas vinculado.
                                        Ata, Ordem de Compra, Consolidação e Cotações só ficam disponíveis após criar a
                                        prestação na aba <strong>Prestação de Contas</strong>.
                                    </p>
                                </div>
                            </div>

                            <p className="text-[11px] text-slate-400 max-w-sm leading-relaxed">
                                Precisa apenas do recibo agora? Você pode emitir um <strong>recibo avulso</strong> abaixo
                                — os dados completos da escola e do fornecedor (incluindo CNPJ e carimbo) serão carregados automaticamente.
                            </p>

                            <button
                                onClick={handlePrintDirectReceipt}
                                disabled={isGeneratingReceipt}
                                className="w-full p-4 bg-primary/10 hover:bg-primary/20 disabled:opacity-60 disabled:cursor-wait text-primary border border-primary/20 rounded-2xl transition-all flex items-center justify-center gap-3 group"
                            >
                                {isGeneratingReceipt ? (
                                    <>
                                        <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                        <span className="text-[11px] font-black uppercase tracking-widest">Carregando dados do recibo...</span>
                                    </>
                                ) : (
                                    <>
                                        <span className="material-symbols-outlined text-2xl group-hover:scale-110 transition-transform">payments</span>
                                        <span className="text-[11px] font-black uppercase tracking-widest">Gerar Recibo Avulso</span>
                                    </>
                                )}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default EntryDocsModal;
