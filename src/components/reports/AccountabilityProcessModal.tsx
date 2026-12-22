import React from 'react';
import { User, Supplier } from '../../types';
import { formatCurrency, printDocument, getContractPrintTitle, roundCurrency, sumItemTotals } from '../../lib/printUtils';
import { generateContratoServicoHTML, generateAditivoHTML } from '../../lib/documentTemplates';
import { getBatchItemRubricLabel, isReversedEntryStatus } from '../../lib/batchRateioUtils';
import { hasFullAccountabilityPacketAttachment } from '../../lib/entryValidation';
import { useAccountabilityProcess } from '../../hooks/useAccountabilityProcess';
import { ProcessChecklist } from './ProcessChecklist';
import { ImportModal } from './ImportModal';
import { AccountabilityItemsTable } from './AccountabilityItemsTable';
import { useToast } from '../../context/ToastContext';

interface AccountabilityProcessModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  editingId: string | null;
  activeFilterLabel?: string;
  auxData: {
    schools: any[];
    programs: any[];
    suppliers: Supplier[];
    templateUrl: string | null;
    availableEntries: any[];
  };
  onSave: () => void;
  onDismissAccountability?: (entry: any) => Promise<void> | void;
}

const ACCOUNTABILITY_DOC_CATEGORIES = [
  'Ata de Assembleia',
  'Consolidação',
  'Ordem de Compra / Serviço',
  'Pesquisa de Preços (Cotações)',
  'Certidões',
  'CNPJ',
  'Nota Fiscal',
  'Recibo / Quitação',
  'Comprovante de Pagamento',
  'Justificativa / Complementar',
  'Prestação Completa',
  'Outros'
];

const AccountabilityProcessModal: React.FC<AccountabilityProcessModalProps> = ({
  isOpen,
  onClose,
  user,
  editingId,
  activeFilterLabel,
  auxData,
  onSave,
  onDismissAccountability
}) => {
  const { addToast } = useToast();
  const [dismissingEntryId, setDismissingEntryId] = React.useState<string | null>(null);
  const {
    loading,
    selectedEntry,
    setSelectedEntry,
    processStatus,
    setProcessStatus,
    isAutoConcluded,
    isContractBased,
    setIsContractBased,
    isChamadaPublica,
    setIsChamadaPublica,
    discount,
    setDiscount,
    showDiscountInDocs,
    setShowDiscountInDocs,
    checklist,
    setChecklist,
    items,
    setItems,
    processAttachments,
    setProcessAttachments,
    isUploadingDoc,
    competitorQuotes,
    setCompetitorQuotes,
    showSupplierModal,
    setShowSupplierModal,
    showEntryModal,
    setShowEntryModal,
    showImportModal,
    setShowImportModal,
    linkedContract,
    setLinkedContract,
    schoolContracts,
    batchSiblings,
    partialBalanceChildren,
    checkingDocId,
    setCheckingDocId,
    supplierSearch,
    setSupplierSearch,
    entrySearch,
    setEntrySearch,
    importText,
    setImportText,
    xmlInputRef,
    handleAddItem,
    handleRemoveItem,
    handleSelectSupplier,
    handleSave,
    processImport,
    handleXMLImport,
    handleUploadAttachment,
    handleRemoveAttachment,
    downloadTemplate
  } = useAccountabilityProcess({ isOpen, onClose, user, editingId, auxData, onSave });

  const ValueCounter = () => {
    const siblingTotal = batchSiblings.reduce((acc, s) => acc + Math.abs(Number(s.value)), 0);
    const partialTotal = partialBalanceChildren.reduce((acc, c) => acc + Math.abs(Number(c.value)), 0);
    const target = roundCurrency(selectedEntry ? Math.abs(selectedEntry.value) + siblingTotal + partialTotal : (linkedContract?.total_value || 0));
    const subtotal = sumItemTotals(items, it => it.quantity, it => it.winner_unit_price);
    const totalAfterDiscount = roundCurrency(subtotal - discount);
    const remaining = roundCurrency(target - totalAfterDiscount);
    const isOk = Math.abs(remaining) < 0.01;

    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3 bg-white/[0.02] p-3.5 sm:p-5 rounded-2xl md:rounded-3xl border border-white/5 shadow-2xl">
        <div className="flex flex-col gap-1.5 p-3 bg-black/20 rounded-xl md:rounded-2xl border border-white/5 min-w-0">
          <span className="text-[8px] uppercase font-black text-slate-500 tracking-widest leading-none truncate">
            {selectedEntry ? (batchSiblings.length > 0 || partialBalanceChildren.length > 0 ? 'Total da Nota' : 'Lançamento') : 'Valor Contrato'}
          </span>
          <span className="text-xs sm:text-[13px] font-bold text-white whitespace-nowrap">{formatCurrency(target)}</span>
          {batchSiblings.length > 0 && <span className="text-[7px] text-cyan-400 font-bold">Rateio ({batchSiblings.length + 1} rubricas)</span>}
          {partialBalanceChildren.length > 0 && <span className="text-[7px] text-amber-400 font-bold">+{partialBalanceChildren.length} pagto(s) complementar(es)</span>}
        </div>
        <div className="flex flex-col gap-1.5 p-3 bg-black/20 rounded-xl md:rounded-2xl border border-white/5 min-w-0">
          <span className="text-[8px] uppercase font-black text-slate-500 tracking-widest leading-none truncate">Soma Itens</span>
          <span className="text-xs sm:text-[13px] font-bold text-white whitespace-nowrap">{formatCurrency(subtotal)}</span>
        </div>
        <div className="flex flex-col gap-1.5 p-3 bg-amber-500/5 rounded-xl md:rounded-2xl border border-amber-500/10 min-w-0">
          <span className="text-[8px] uppercase font-black text-amber-500/70 tracking-widest leading-none truncate">Desconto</span>
          <span className="text-xs sm:text-[13px] font-bold text-amber-500 whitespace-nowrap">
            {discount > 0 ? `– ${formatCurrency(discount)}` : 'R$ 0,00'}
          </span>
        </div>
        <div className="flex flex-col gap-1.5 p-3 bg-primary/5 rounded-xl md:rounded-2xl border border-primary/10 min-w-0">
          <span className="text-[8px] uppercase font-black text-primary/70 tracking-widest leading-none truncate">Líquido</span>
          <span className={`text-xs sm:text-[13px] font-bold whitespace-nowrap ${isOk ? 'text-green-400' : 'text-primary'}`}>{formatCurrency(totalAfterDiscount)}</span>
        </div>
        <div className={`flex flex-col gap-1.5 p-3 rounded-xl md:rounded-2xl border col-span-2 sm:col-span-2 lg:col-span-1 min-w-0 transition-all ${isOk ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/5 border-red-500/10'}`}>
          <span className={`text-[8px] uppercase font-black tracking-widest leading-none truncate ${isOk ? 'text-green-500' : 'text-red-400'}`}>Pendente</span>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs sm:text-[13px] font-black whitespace-nowrap ${isOk ? 'text-green-400' : 'text-red-400'}`}>{formatCurrency(remaining)}</span>
            {isOk && <span className="material-symbols-outlined text-green-500 text-sm shrink-0">verified</span>}
          </div>
        </div>
      </div>
    );
  };

  if (!isOpen) return null;

  const filteredModalEntries = auxData.availableEntries.filter(e => {
    const q = entrySearch.trim().toLowerCase();
    if (!q) return true;
    const displayVal = (e as any).batch_total_value ?? Math.abs(Number(e.value) || 0);
    const formattedVal = formatCurrency(displayVal).toLowerCase();
    const batchRubricsText = Array.isArray((e as any).batch_rubrics) ? (e as any).batch_rubrics.join(' ').toLowerCase() : '';
    const baseDesc = ((e as any).batch_display_description || '').toLowerCase();
    return (
      e.description?.toLowerCase().includes(q) ||
      baseDesc.includes(q) ||
      batchRubricsText.includes(q) ||
      e.programs?.name?.toLowerCase().includes(q) ||
      e.program?.toLowerCase().includes(q) ||
      e.suppliers?.name?.toLowerCase().includes(q) ||
      e.supplier?.toLowerCase().includes(q) ||
      e.schools?.name?.toLowerCase().includes(q) ||
      e.school?.toLowerCase().includes(q) ||
      formattedVal.includes(q) ||
      String(displayVal).includes(q)
    );
  });

  return (
    <>
    <div className="fixed inset-0 z-[100] flex items-start justify-center p-0 sm:p-4 lg:p-6 bg-black/95 backdrop-blur-xl overflow-y-auto sm:pt-8 lg:pt-12">
      <div className="w-full max-w-[1360px] bg-[#0a0f14] border-x sm:border border-white/10 rounded-none sm:rounded-3xl lg:rounded-[36px] shadow-2xl flex flex-col animate-in zoom-in-95 duration-300 relative min-h-screen sm:min-h-0 overflow-x-clip">
        {/* Header */}
        <div className="p-4 sm:p-6 lg:px-8 lg:py-6 border-b border-white/5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-[#0a0f14] rounded-t-none sm:rounded-t-3xl lg:rounded-t-[36px] sticky top-0 z-20">
          <div className="flex flex-col gap-1 w-full sm:w-auto min-w-0">
            <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-white flex items-center gap-2.5 sm:gap-3">
              <span className="material-symbols-outlined text-primary text-2xl sm:text-3xl shrink-0">assignment_turned_in</span>
              <span className="truncate">{editingId ? 'Editar Processo' : 'Novo Processo'}</span>
            </h2>
            <p className="text-[9px] sm:text-[11px] text-slate-500 uppercase font-black tracking-widest sm:tracking-[0.2em] truncate">
              {isChamadaPublica ? 'Fluxo: Lançamento • Chamada Pública • Checklist' : 'Fluxo: Lançamento • Cotações • Checklist'}
            </p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto shrink-0">
            <button onClick={onClose} className="flex-1 sm:flex-none h-10 sm:h-12 px-4 sm:px-6 rounded-xl sm:rounded-2xl text-slate-400 font-bold hover:bg-white/5 transition-all text-[10px] sm:text-xs uppercase tracking-widest whitespace-nowrap">Descartar</button>
            <button onClick={handleSave} disabled={loading} className="flex-[2] sm:flex-none h-10 sm:h-12 px-4 sm:px-8 rounded-xl sm:rounded-2xl bg-primary text-white font-black text-[10px] sm:text-xs uppercase tracking-widest shadow-2xl shadow-primary/30 hover:bg-primary-hover active:scale-95 transition-all disabled:opacity-50 whitespace-nowrap">
              {loading ? 'Sincronizando...' : 'Finalizar Processo'}
            </button>
          </div>
        </div>

        <div className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 lg:space-y-8 min-w-0">
          <ValueCounter />

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 xl:gap-8 items-start">
            {/* Section 1 & 3 */}
            <div className="xl:col-span-5 space-y-6 min-w-0">
              <section className="bg-white/[0.02] p-4 sm:p-6 rounded-2xl md:rounded-3xl border border-white/5 shadow-2xl space-y-4 sm:space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-4">
                  <div className="sm:col-span-8 min-w-0">
                    <label htmlFor="entry_select" className="text-[9px] sm:text-[10px] font-black uppercase text-primary tracking-widest sm:tracking-[0.2em] mb-2 block opacity-70">1. Lançamento Base</label>
                    <button id="entry_select" onClick={() => setShowEntryModal(true)} className="w-full bg-black/40 border border-white/10 rounded-xl h-12 px-3.5 sm:px-4 flex items-center justify-between gap-2 hover:border-primary/40 hover:bg-black/60 transition-all group/btn min-w-0">
                      <span className={`text-[11px] truncate uppercase tracking-tight ${selectedEntry || linkedContract ? 'text-white font-black' : 'text-slate-600 italic font-bold'}`}>
                        {selectedEntry ? ((selectedEntry as any).batch_display_description || selectedEntry.description) : linkedContract ? `COTAÇÃO INICIAL: ${linkedContract.description.substring(0, 30)}...` : 'Selecionar...'}
                      </span>
                      <span className="material-symbols-outlined text-primary/40 group-hover/btn:text-primary transition-all text-base shrink-0">receipt</span>
                    </button>
                  </div>
                  <div className="sm:col-span-4 min-w-0">
                    <label htmlFor="process_status" className="text-[9px] sm:text-[10px] font-black uppercase text-slate-500 tracking-widest sm:tracking-[0.2em] mb-2 block opacity-70">Status</label>
                    <select title="Selecionar Status do Processo" aria-label="Selecionar Status do Processo" id="process_status" value={processStatus} onChange={e => setProcessStatus(e.target.value as any)} className={`w-full bg-black/40 border rounded-xl h-12 px-3 text-[11px] font-black focus:border-primary outline-none transition-all ${processStatus === 'Concluído' ? 'border-emerald-500/40 text-emerald-300' : 'border-white/10 text-white'}`}>
                      <option value="Em Andamento">Em Andamento</option>
                      <option value="Concluído">Concluído</option>
                    </select>
                    {isAutoConcluded && processStatus === 'Concluído' && (
                      <p className="mt-1.5 text-[9px] font-bold text-emerald-400 flex items-center gap-1 leading-tight">
                        <span className="material-symbols-outlined text-[13px] shrink-0">verified</span>
                        <span>Automático (Pago + Prestação Completa)</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-4 items-end">
                  <div className="sm:col-span-8 min-w-0">
                    {(selectedEntry || linkedContract) && (
                      <>
                        <span className="text-[9px] sm:text-[10px] font-black uppercase text-primary/70 tracking-widest sm:tracking-[0.2em] mb-2 block">Fornecedor Vencedor</span>
                        <div className="h-12 px-3.5 bg-primary/5 border border-primary/15 rounded-xl flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center text-primary shrink-0">
                            <span className="material-symbols-outlined text-[16px] font-black">verified</span>
                          </div>
                          <span className="text-[11px] font-black text-white uppercase truncate block min-w-0">
                            {(selectedEntry as any)?.suppliers?.name || linkedContract?.suppliers?.name || 'N/A'}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="sm:col-span-4 min-w-0">
                    <label htmlFor="discount_input" className="text-[9px] sm:text-[10px] font-black uppercase text-amber-500/70 tracking-widest sm:tracking-[0.2em] mb-2 block">Desconto (R$)</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-500/50 font-black text-[10px]">R$</span>
                      <input id="discount_input" type="number" step="any" value={discount} onChange={e => setDiscount(Number(e.target.value))} className="w-full bg-black/40 border border-amber-500/20 rounded-xl h-12 pl-9 pr-3 text-amber-500 text-xs font-black focus:border-amber-500 outline-none transition-all" />
                    </div>
                  </div>
                </div>

                {discount > 0 && (
                  <div
                    role="switch"
                    aria-checked={showDiscountInDocs}
                    tabIndex={0}
                    className={`flex items-center gap-3 p-3.5 border rounded-2xl cursor-pointer transition-all mt-3 ${
                      showDiscountInDocs
                        ? 'bg-amber-500/10 border-amber-500/30 hover:bg-amber-500/15'
                        : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06]'
                    }`}
                    onClick={() => setShowDiscountInDocs(!showDiscountInDocs)}
                    onKeyDown={(ev) => {
                      if (ev.key === 'Enter' || ev.key === ' ') {
                        ev.preventDefault();
                        setShowDiscountInDocs(!showDiscountInDocs);
                      }
                    }}
                  >
                    <div className={`w-10 h-5 rounded-full relative transition-all shrink-0 ${showDiscountInDocs ? 'bg-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.45)]' : 'bg-slate-700'}`}>
                      <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-all ${showDiscountInDocs ? 'left-6' : 'left-1'}`} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[10px] font-black text-white uppercase tracking-widest leading-none mb-1">
                        Exibir Desconto nos Documentos
                      </span>
                      <span className="text-[8px] text-slate-400 font-bold uppercase">
                        {showDiscountInDocs
                          ? 'Mostra o desconto em vermelho na Ordem, Consolidação e Cotação'
                          : 'Desconto oculto: exibe apenas o valor total final já com desconto'}
                      </span>
                    </div>
                  </div>
                )}

                {/* Batch Siblings (Rateio entre Rubricas na Mesma Nota Fiscal) */}
                {batchSiblings.length > 0 && selectedEntry && (
                  <div className="mt-4 p-4 bg-cyan-500/5 border border-cyan-500/20 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="material-symbols-outlined text-cyan-400 text-sm shrink-0">call_split</span>
                        <span className="text-[9px] font-black text-cyan-400 uppercase tracking-widest truncate">
                          Rateio entre Rubricas — Mesma Nota Fiscal
                        </span>
                      </div>
                      <span className="text-[8px] font-black px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/25 uppercase shrink-0">
                        {batchSiblings.length + 1} partes
                      </span>
                    </div>
                    <div className="space-y-2">
                      {[selectedEntry, ...batchSiblings].map((part: any, idx: number) => (
                        <div key={part.id || idx} className="flex items-center justify-between gap-2 p-2.5 bg-black/30 rounded-xl border border-white/5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="material-symbols-outlined text-cyan-400 text-xs shrink-0">label</span>
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold text-slate-200 uppercase truncate block">
                                {getBatchItemRubricLabel(part)}
                              </span>
                              {part.nature && (
                                <span className="text-[8px] font-bold text-slate-500 uppercase">
                                  {part.nature}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] font-black text-white whitespace-nowrap shrink-0">
                            {formatCurrency(Math.abs(Number(part.value) || 0))}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-cyan-500/15">
                      <span className="text-[8px] font-black text-cyan-400/70 uppercase tracking-widest">Valor Total da Nota Fiscal</span>
                      <span className="text-[12px] font-black text-cyan-400">
                        {formatCurrency(Math.abs(selectedEntry.value) + batchSiblings.reduce((acc, s) => acc + Math.abs(Number(s.value)), 0))}
                      </span>
                    </div>
                  </div>
                )}

                {/* Linked Partial Payments ([SALDO]) */}
                {partialBalanceChildren.length > 0 && selectedEntry && (
                  <div className="mt-4 p-4 bg-amber-500/5 border border-amber-500/20 rounded-2xl space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="material-symbols-outlined text-amber-400 text-sm shrink-0">payments</span>
                        <span className="text-[9px] font-black text-amber-300 uppercase tracking-widest truncate">
                          Pagamento em Partes ([SALDO] Vinculado)
                        </span>
                      </div>
                      <span className="text-[8px] font-black px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/25 uppercase shrink-0">
                        {partialBalanceChildren.length + 1} pagamentos
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {[selectedEntry, ...partialBalanceChildren].map((part: any, idx: number) => (
                        <div key={part.id || idx} className="flex items-center justify-between gap-2 p-2 bg-black/30 rounded-xl border border-white/5 text-[10px]">
                          <div className="min-w-0">
                            <span className="font-bold text-slate-200 uppercase truncate block">
                              {idx === 0 ? 'Pagamento Principal' : part.description}
                            </span>
                            <span className="text-[9px] text-slate-500">
                              {(part.payment_date || part.date)
                                ? new Date((part.payment_date || part.date) + 'T12:00:00').toLocaleDateString('pt-BR')
                                : 'Sem data'}
                            </span>
                          </div>
                          <span className="font-black text-white whitespace-nowrap shrink-0">
                            {formatCurrency(Math.abs(Number(part.value) || 0))}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-amber-500/15">
                      <span className="text-[8px] font-black text-amber-400/80 uppercase tracking-widest">Total Consolidado da Nota</span>
                      <span className="text-[12px] font-black text-amber-300">
                        {formatCurrency(
                          Math.abs(Number(selectedEntry.value) || 0) +
                          partialBalanceChildren.reduce((acc, c) => acc + Math.abs(Number(c.value) || 0), 0)
                        )}
                      </span>
                    </div>
                  </div>
                )}

                <div
                  className="flex items-center gap-3 p-4 bg-primary/5 border border-white/5 rounded-2xl cursor-pointer hover:bg-primary/10 transition-all mt-4"
                  onClick={() => {
                    const next = !isContractBased;
                    setIsContractBased(next);
                    if (next) setIsChamadaPublica(false);
                  }}
                >
                  <div className={`w-10 h-5 rounded-full relative transition-all shrink-0 ${isContractBased ? 'bg-primary shadow-[0_0_15px_rgba(var(--primary-rgb),0.5)]' : 'bg-slate-700'}`}>
                    <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-all ${isContractBased ? 'left-6' : 'left-1'}`} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[10px] font-black text-white uppercase tracking-widest leading-none mb-1">Serviço Recorrente (Contrato)</span>
                    <span className="text-[8px] text-slate-500 font-bold uppercase">Dispensar cotações mensais para este fornecedor</span>
                  </div>
                </div>

                <div
                  className={`flex items-center gap-3 p-4 border rounded-2xl cursor-pointer transition-all mt-3 ${
                    isChamadaPublica
                      ? 'bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/15'
                      : 'bg-primary/5 border-white/5 hover:bg-primary/10'
                  }`}
                  onClick={() => {
                    const next = !isChamadaPublica;
                    setIsChamadaPublica(next);
                    if (next) setIsContractBased(false);
                  }}
                >
                  <div className={`w-10 h-5 rounded-full relative transition-all shrink-0 ${isChamadaPublica ? 'bg-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.5)]' : 'bg-slate-700'}`}>
                    <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-all ${isChamadaPublica ? 'left-6' : 'left-1'}`} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[10px] font-black text-white uppercase tracking-widest leading-none mb-1">Chamada Pública (Agricultura Familiar)</span>
                    <span className="text-[8px] text-slate-500 font-bold uppercase">Dispensar concorrentes e aplicar fundamentação da Chamada Pública</span>
                  </div>
                </div>

                {isContractBased && (
                  <div className="mt-4 p-4 bg-white/5 rounded-2xl border border-white/5 space-y-3">
                    <label className="text-[8px] font-black uppercase text-slate-500 tracking-widest mb-2 block">
                      Vincular Contrato
                    </label>
                    <select
                      title="Selecionar Contrato"
                      aria-label="Selecionar Contrato"
                      value={linkedContract?.id || ''}
                      onChange={e => {
                        const contractId = e.target.value;
                        const contract = schoolContracts.find(c => c.id === contractId);
                        setLinkedContract(contract || null);
                      }}
                      className="w-full bg-black/40 border border-white/10 rounded-xl h-12 px-4 text-white outline-none focus:border-primary transition-all text-xs"
                    >
                      <option value="">Nenhum contrato selecionado</option>
                      {schoolContracts.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.contract_number ? `${c.contract_number} - ` : ''}{c.suppliers?.name} ({c.description.substring(0, 50)}...)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {isContractBased && linkedContract && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
                    <button
                      onClick={() => {
                        try {
                          const printData = {
                            id: selectedEntry?.id || 'temp',
                            financial_entry: selectedEntry,
                            contract: linkedContract,
                            discount: discount
                          };
                          printDocument(generateContratoServicoHTML(printData), getContractPrintTitle(printData));
                        } catch (error: any) {
                          addToast(error.message, 'error');
                        }
                      }}
                      className="w-full flex items-center justify-center gap-2 p-4 bg-white/5 border border-primary/20 hover:bg-primary/10 hover:border-primary/50 text-primary rounded-2xl transition-all font-black uppercase text-[10px] tracking-widest"
                    >
                      <span className="material-symbols-outlined text-sm">print</span>
                      Contrato Original
                    </button>
                    <button
                      onClick={() => {
                        try {
                          const printData = {
                            id: selectedEntry?.id || 'temp',
                            financial_entry: selectedEntry,
                            contract: linkedContract,
                            discount: discount
                          };
                          printDocument(generateAditivoHTML(printData), getContractPrintTitle(printData));
                        } catch (error: any) {
                          addToast(error.message, 'error');
                        }
                      }}
                      className="w-full flex items-center justify-center gap-2 p-4 bg-white/5 border border-amber-500/20 hover:bg-amber-500/10 hover:border-amber-500/50 text-amber-500 rounded-2xl transition-all font-black uppercase text-[10px] tracking-widest"
                    >
                      <span className="material-symbols-outlined text-sm">history_edu</span>
                      Imprimir Aditivo
                    </button>
                  </div>
                )}
              </section>

              <ProcessChecklist
                checklist={checklist}
                setChecklist={setChecklist}
                isContractBased={isContractBased}
                isChamadaPublica={isChamadaPublica}
                selectedEntry={selectedEntry}
              />
            </div>

            {/* Items Section */}
            <section className="xl:col-span-7 space-y-5 min-w-0">
              <div className="flex flex-col sm:flex-row sm:flex-wrap justify-between items-start sm:items-center gap-3">
                <h4 className="text-[11px] sm:text-xs font-black uppercase text-white tracking-widest sm:tracking-[0.18em]">
                  {isChamadaPublica ? '2. Itens da Chamada Pública' : '2. Itens e Cotações'}
                </h4>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <input
                    type="file"
                    accept=".xml"
                    ref={xmlInputRef}
                    className="hidden"
                    onChange={handleXMLImport}
                    aria-label="Selecionar arquivo XML de Nota Fiscal"
                    title="Selecionar arquivo XML de Nota Fiscal"
                  />
                  <button
                    onClick={() => xmlInputRef.current?.click()}
                    className="flex-1 sm:flex-none h-10 px-3.5 rounded-xl bg-orange-500/10 text-orange-400 text-[10px] font-black uppercase tracking-wider border border-orange-500/25 hover:bg-orange-500 hover:text-white transition-all flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[16px] shrink-0">upload_file</span>
                    <span>Nota XML</span>
                  </button>
                  <button
                    onClick={() => setShowImportModal(true)}
                    className="flex-1 sm:flex-none h-10 px-3.5 rounded-xl bg-emerald-500/10 text-emerald-400 text-[10px] font-black uppercase tracking-wider border border-emerald-500/25 hover:bg-emerald-500 hover:text-white transition-all flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[16px] shrink-0">table_view</span>
                    <span>Planilha</span>
                  </button>
                  <button
                    onClick={handleAddItem}
                    className="flex-1 sm:flex-none h-10 px-3.5 rounded-xl bg-primary/15 text-primary text-[10px] font-black uppercase tracking-wider border border-primary/30 hover:bg-primary hover:text-white transition-all flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[16px] shrink-0">add</span>
                    <span>Novo Item</span>
                  </button>
                </div>
              </div>

              <AccountabilityItemsTable
                items={items}
                setItems={setItems}
                competitorQuotes={competitorQuotes}
                setCompetitorQuotes={setCompetitorQuotes}
                isContractBased={isContractBased}
                isChamadaPublica={isChamadaPublica}
                handleRemoveItem={handleRemoveItem}
                setShowSupplierModal={setShowSupplierModal}
              />
            </section>
          </div>

          {/* Attachments */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 xl:gap-8 pb-6">
            <section className="bg-white/[0.02] p-4 sm:p-6 rounded-2xl md:rounded-3xl border border-white/5 shadow-2xl space-y-5 min-w-0">
              <h4 className="text-[10px] md:text-[12px] font-black uppercase text-white tracking-widest md:tracking-[0.2em] flex items-center gap-3"><span className="material-symbols-outlined text-primary text-lg">cloud_upload</span> 4. Anexos Técnicos</h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 md:gap-3">
                {ACCOUNTABILITY_DOC_CATEGORIES.map(cat => {
                  const isFullPacket = cat === 'Prestação Completa';
                  return (
                  <label
                    key={cat}
                    title={isFullPacket ? 'Anexar todos os documentos juntos da prestação analisada, paga e assinada' : `Upload de ${cat}`}
                    className={`flex flex-col items-center justify-center p-2 md:p-3 h-20 md:h-24 border rounded-xl md:rounded-2xl text-[7px] md:text-[8px] font-black uppercase tracking-tight text-center cursor-pointer transition-all gap-1.5 md:gap-2 group/up ${
                      isFullPacket
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950'
                        : 'bg-black/40 border-white/5 text-slate-500 hover:bg-primary hover:text-white'
                    }`}
                  >
                    <span className={`material-symbols-outlined text-base md:text-lg transition-all ${
                      isFullPacket
                        ? 'opacity-90 group-hover/up:scale-110'
                        : 'opacity-40 group-hover/up:opacity-100 group-hover/up:scale-110'
                    }`}>{isFullPacket ? 'folder_zip' : 'upload'}</span>
                    <span className="line-clamp-2 leading-tight">{cat}</span>
                    <input
                      type="file"
                      className="hidden"
                      disabled={isUploadingDoc}
                      aria-label={`Upload de ${cat}`}
                      title={`Upload de ${cat}`}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          await handleUploadAttachment(file, cat);
                        } finally {
                          e.target.value = '';
                        }
                      }} />
                  </label>
                  );
                })}
              </div>
              <div className="space-y-3">
                {[...processAttachments]
                  .sort((a, b) => (hasFullAccountabilityPacketAttachment([a]) ? 0 : 1) - (hasFullAccountabilityPacketAttachment([b]) ? 0 : 1))
                  .map(att => {
                  const isFullPacket = hasFullAccountabilityPacketAttachment([att]);
                  return (
                  <div
                    key={att.id}
                    className={`flex flex-col gap-3 p-4 rounded-2xl border group/itematt transition-all ${
                      isFullPacket
                        ? 'bg-emerald-500/10 border-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.12)]'
                        : 'bg-primary/5 border-primary/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-transform shrink-0 ${
                          isFullPacket ? 'bg-emerald-500/20 text-emerald-400' : 'bg-primary/10 text-primary'
                        }`}>
                          <span className="material-symbols-outlined">{isFullPacket ? 'folder_zip' : 'attachment'}</span>
                        </div>
                        <div className="min-w-0">
                          <span className={`text-[11px] font-black block truncate ${isFullPacket ? 'text-emerald-50' : 'text-white'}`}>{att.name}</span>
                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span className={`text-[8px] font-black uppercase ${
                              isFullPacket
                                ? 'px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'text-primary opacity-60'
                            }`}>{att.category}</span>
                            {isFullPacket && (
                              <span className="text-[8px] font-black bg-emerald-400/15 text-emerald-200 px-1.5 py-0.5 rounded uppercase tracking-wider">Dossiê Final</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setCheckingDocId(checkingDocId === att.id ? null : att.id)}
                          className={`w-9 h-9 flex items-center justify-center rounded-xl transition-all ${att.audit_done ? 'bg-green-500 text-white' : 'bg-amber-500/10 text-amber-500 hover:bg-amber-500 hover:text-white'}`}
                          title="Realizar Conferência de Auditoria"
                        >
                          <span className="material-symbols-outlined text-[18px]">{att.audit_done ? 'verified' : 'fact_check'}</span>
                        </button>
                        <a href={att.url} target="_blank" rel="noopener noreferrer" className="w-9 h-9 flex items-center justify-center bg-black/40 hover:bg-primary text-slate-500 hover:text-white rounded-xl transition-all"><span className="material-symbols-outlined text-[18px]">visibility</span></a>
                        <button type="button" onClick={() => handleRemoveAttachment(att)} title="Excluir anexo (também remove do lançamento vinculado)" className="w-9 h-9 flex items-center justify-center bg-black/40 hover:bg-red-500 text-slate-500 hover:text-white rounded-xl transition-all"><span className="material-symbols-outlined text-[18px]">delete</span></button>
                      </div>
                    </div>

                    {/* Audit Checklist Drawer */}
                    {checkingDocId === att.id && (
                      <div className="mt-2 p-4 bg-black/40 rounded-xl border border-white/5 space-y-4 animate-in slide-in-from-top-2 duration-200">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-[9px] font-black text-amber-500 uppercase tracking-widest">Conferência de Auditoria: {att.category}</span>
                        </div>
                        <div className="grid grid-cols-1 gap-3">
                          {(() => {
                            const cat = att.category;
                            const checks = att.checks || {};

                            const renderCheck = (id: string, label: string) => (
                              <label key={id} className="flex items-center gap-3 cursor-pointer group/chk">
                                <input
                                  type="checkbox"
                                  className="hidden"
                                  checked={!!checks[id]}
                                  onChange={e => {
                                    const updated = processAttachments.map((a: any) => {
                                      if (a.id === att.id) {
                                        const newChecks = { ...checks, [id]: e.target.checked };
                                        return { ...a, checks: newChecks, audit_done: Object.values(newChecks).some(v => v === true) };
                                      }
                                      return a;
                                    });
                                    setProcessAttachments(updated);
                                  }}
                                />
                                <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all ${checks[id] ? 'bg-primary border-primary text-white' : 'border-white/20 group-hover/chk:border-primary/50'}`}>
                                  {checks[id] && <span className="material-symbols-outlined text-xs">check</span>}
                                </div>
                                <span className="text-[10px] font-bold text-slate-300 uppercase leading-none">{label}</span>
                              </label>
                            );

                            const renderInput = (id: string, label: string, type: string) => (
                              <div key={id} className="flex flex-col gap-1.5">
                                <label className="text-[8px] font-black text-slate-500 uppercase tracking-widest">{label}</label>
                                <input
                                  type={type}
                                  aria-label={label}
                                  placeholder={label}
                                  value={checks[id] || ''}
                                  onChange={e => {
                                    const updated = processAttachments.map((a: any) => {
                                      if (a.id === att.id) {
                                        return { ...a, checks: { ...checks, [id]: e.target.value } };
                                      }
                                      return a;
                                    });
                                    setProcessAttachments(updated);
                                  }}
                                  className="bg-black/40 border border-white/10 rounded-lg h-8 px-3 text-[10px] text-white outline-none focus:border-primary/50"
                                />
                              </div>
                            );

                            const fields = [];
                            if (cat === 'Ata de Assembleia') {
                              fields.push(renderCheck('ata_complete', 'ATA: Assinatura de no mín. 6 conselheiros (inc. Secretário e Diretor)'));
                            } else if (cat === 'Consolidação') {
                              fields.push(renderCheck('president', 'CONSOLIDAÇÃO: Assinatura do presidente (diretor)'));
                            } else if (cat === 'Ordem de Compra / Serviço') {
                              fields.push(renderCheck('president', 'ORDEM DE COMPRA/SERVIÇO: Assinatura do presidente (diretor)'));
                            } else if (cat === 'Pesquisa de Preços (Cotações)') {
                              fields.push(renderCheck('supplier_sig_stamp', 'COTAÇÕES: Assinatura e carimbo do fornecedor'));
                            } else if (cat === 'Certidões' || cat === 'CNPJ') {
                              fields.push(renderCheck('president_sig', 'CERTIDÕES: Assinatura do presidente (diretor)'));
                              fields.push(renderInput('president_matr', 'Matrícula do Diretor', 'text'));
                            } else if (cat === 'Recibo / Quitação') {
                              fields.push(renderCheck('recibo_check', 'RECIBO: Assinatura e carimbo do fornecedor'));
                            } else if (cat === 'Comprovante de Pagamento') {
                              fields.push(renderCheck('counselor_confere', 'CONFERE COM O ORIGINAL: Assinatura 1º ou 2º Conselheiro'));
                              fields.push(renderInput('stamp_date', 'Data do Carimbo', 'date'));
                            } else if (cat === 'Nota Fiscal') {
                              fields.push(renderCheck('atesto_recebimento', 'ATESTO RECEBIMENTO: Assinatura e Matrícula 1º e 2º Conselheiros'));
                              fields.push(renderCheck('atesto_quitacao', 'ATESTO QUITAÇÃO: Assinatura Fornecedor'));
                              fields.push(renderCheck('resource_id', 'IDENTIFICAÇÃO RECURSO: Carimbo com recurso pago'));
                              fields.push(renderInput('stamps_date', 'Data nos Carimbos', 'date'));
                            } else if (cat === 'Prestação Completa') {
                              fields.push(renderCheck('all_docs_merged', 'DOSSIÊ COMPLETO: Todos os documentos reunidos (Ata, Cotações, Consolidação, Ordem, NF, Comprovante e Recibo)'));
                              fields.push(renderCheck('all_signatures', 'ASSINATURAS: Presidente, Secretário, Conselheiros e Fornecedor conferidos'));
                              fields.push(renderCheck('payment_verified', 'PAGAMENTO: Valor e data do comprovante conferem com a NF e extrato'));
                            } else {
                              fields.push(<p key="na" className="text-[9px] text-slate-500 italic">Nenhum requisito específico para esta categoria.</p>);
                            }

                            return fields;
                          })()}
                        </div>
                        <button
                          onClick={() => {
                            const updated = processAttachments.map((a: any) => {
                              if (a.id === att.id) return { ...a, audit_done: true };
                              return a;
                            });
                            setProcessAttachments(updated);
                            setCheckingDocId(null);
                          }}
                          className="w-full py-2 bg-primary/20 text-primary rounded-lg text-[9px] font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all"
                        >
                          Finalizar Conferência
                        </button>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            </section>

            <section className="bg-white/[0.02] p-4 sm:p-6 rounded-2xl md:rounded-3xl border border-white/5 border-dashed shadow-2xl space-y-5 min-w-0">
              <h4 className="text-[11px] sm:text-xs font-black uppercase text-slate-400 tracking-widest sm:tracking-[0.2em] flex items-center gap-3"><span className="material-symbols-outlined">history_edu</span> Anexos Financeiros</h4>
              <div className="space-y-3">
                {selectedEntry?.attachments && selectedEntry.attachments.length > 0 ? (
                  [...selectedEntry.attachments]
                    .sort((a: any, b: any) => (hasFullAccountabilityPacketAttachment([a]) ? 0 : 1) - (hasFullAccountabilityPacketAttachment([b]) ? 0 : 1))
                    .map((att: any) => {
                    const isFullPacket = hasFullAccountabilityPacketAttachment([att]);
                    return (
                      <div
                        key={att.id}
                        className={`flex items-center justify-between p-4 rounded-2xl border transition-all ${
                          isFullPacket
                            ? 'bg-emerald-500/10 border-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.12)]'
                            : 'bg-black/40 border-white/5 opacity-70'
                        }`}
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            isFullPacket ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/5 text-slate-600'
                          }`}>
                            <span className="material-symbols-outlined">{isFullPacket ? 'folder_zip' : 'receipt_long'}</span>
                          </div>
                          <div className="min-w-0">
                            <span className={`text-[11px] font-black block truncate ${isFullPacket ? 'text-emerald-50' : 'text-white'}`}>{att.name}</span>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              <span className={`text-[8px] font-black uppercase ${
                                isFullPacket
                                  ? 'px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : 'text-slate-500'
                              }`}>{att.category || 'FINANCEIRO'}</span>
                              {isFullPacket && (
                                <span className="text-[8px] font-black bg-emerald-400/15 text-emerald-200 px-1.5 py-0.5 rounded uppercase tracking-wider">Dossiê Final</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`w-9 h-9 flex items-center justify-center rounded-xl transition-all shrink-0 ${
                              isFullPacket
                                ? 'bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950'
                                : 'bg-white/5 hover:bg-white/20 text-slate-500 hover:text-white'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[18px]">visibility</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleRemoveAttachment(att)}
                            title="Excluir anexo (também remove do lançamento vinculado)"
                            className="w-9 h-9 flex items-center justify-center bg-white/5 hover:bg-red-500 text-slate-500 hover:text-white rounded-xl transition-all shrink-0"
                          >
                            <span className="material-symbols-outlined text-[18px]">delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center py-10 text-slate-700 text-[10px] font-black uppercase tracking-widest">Nenhum anexo.</div>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>

      {/* Entry Selection Modal (rendered outside backdrop-blur scroll container so fixed stays viewport-centered) */}
      {showEntryModal && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setShowEntryModal(false)}
        >
          <div
            className="bg-[#0f172a] border border-white/10 w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[90dvh] sm:max-h-[85vh] overflow-hidden"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="px-4 py-3.5 sm:px-6 sm:py-5 border-b border-white/10 flex items-center justify-between gap-3 bg-[#111a22] shrink-0">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-lg font-black text-white uppercase tracking-wider">Selecionar Lançamento</h3>
                  <span className="px-2 py-0.5 rounded-full bg-primary/15 border border-primary/25 text-primary text-[10px] font-black uppercase tracking-wider shrink-0">
                    {filteredModalEntries.length} {filteredModalEntries.length === 1 ? 'disponível' : 'disponíveis'}
                  </span>
                </div>
                {activeFilterLabel && (
                  <p className="text-[10px] sm:text-xs text-slate-400 font-medium truncate mt-1" title={activeFilterLabel}>
                    Filtro ativo: <span className="text-slate-200 font-bold">{activeFilterLabel}</span>
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Fechar seleção de lançamento"
                onClick={() => setShowEntryModal(false)}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-3.5 sm:p-6 flex-1 min-h-0 flex flex-col gap-3 sm:gap-4 overflow-hidden">
              <div className="relative shrink-0">
                <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-lg pointer-events-none">search</span>
                <input
                  aria-label="Buscar lançamento"
                  placeholder="Buscar por descrição, programa, fornecedor, escola ou valor..."
                  className="w-full bg-black/40 border border-white/10 rounded-xl h-11 sm:h-12 pl-10 pr-4 text-xs sm:text-sm text-white placeholder:text-slate-500 outline-none focus:border-primary transition-all"
                  value={entrySearch}
                  onChange={e => setEntrySearch(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1 custom-scrollbar">
                {filteredModalEntries.length === 0 ? (
                  <div className="py-12 px-4 text-center flex flex-col items-center gap-2 text-slate-400">
                    <span className="material-symbols-outlined text-3xl text-slate-600">inbox</span>
                    <p className="text-xs sm:text-sm font-bold text-slate-300">
                      Nenhum lançamento aguardando prestação encontrado.
                    </p>
                    <p className="text-[11px] text-slate-500 max-w-sm">
                      Verifique a busca ou os filtros de escola/programa selecionados na página de Prestação de Contas.
                    </p>
                  </div>
                ) : (
                  filteredModalEntries.map(e => {
                    const isBatch = ((e as any).batch_count || 0) > 1;
                    const displayTitle = (e as any).batch_display_description || e.description;
                    const displayValue = (e as any).batch_total_value ?? Math.abs(e.value);
                    const batchRubrics: string[] = (e as any).batch_rubrics || [];
                    const isReversed = isReversedEntryStatus(e.status);
                    const isDismissing = dismissingEntryId === e.id;
                    const handleSelectThisEntry = () => {
                      setSelectedEntry(e);
                      setCompetitorQuotes([
                        { supplier_id: '', supplier_name: '', supplier_cnpj: '', items: items.map(it => ({ ...it, unit_price: 0 })) },
                        { supplier_id: '', supplier_name: '', supplier_cnpj: '', items: items.map(it => ({ ...it, unit_price: 0 })) }
                      ]);
                      setShowEntryModal(false);
                      setEntrySearch('');
                    };
                    return (
                    <div
                      role="button"
                      tabIndex={0}
                      key={e.id}
                      onClick={handleSelectThisEntry}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.preventDefault();
                          handleSelectThisEntry();
                        }
                      }}
                      className={`w-full p-3.5 sm:p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 transition-all text-left group cursor-pointer ${
                        isReversed
                          ? 'bg-amber-500/[0.04] border border-amber-500/25 hover:bg-amber-500/10 hover:border-amber-500/40'
                          : 'bg-white/[0.04] border border-white/10 hover:bg-primary/10 hover:border-primary/30'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="text-xs sm:text-sm font-bold text-white leading-snug break-words line-clamp-2 group-hover:text-primary-light transition-colors">
                            {displayTitle}
                          </span>
                          <span className="bg-primary/20 text-primary text-[9px] font-black px-2 py-0.5 rounded uppercase tracking-tight shrink-0">
                            {e.programs?.name || e.program || 'SEM PROGRAMA'}
                          </span>
                          {isReversed && (
                            <span className="bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[9px] font-black px-2 py-0.5 rounded uppercase tracking-tight shrink-0">
                              Estornado • Opcional
                            </span>
                          )}
                          {isBatch && (
                            <span className="bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 text-[9px] font-black px-2 py-0.5 rounded uppercase tracking-tight shrink-0 flex items-center gap-1">
                              <span className="material-symbols-outlined" style={{ fontSize: '12px' }}>call_split</span>
                              Rateio ({(e as any).batch_count} rubricas)
                            </span>
                          )}
                        </div>
                        {isBatch && batchRubrics.length > 0 && (
                          <div className="text-[10px] text-cyan-300/80 font-bold uppercase truncate">
                            {batchRubrics.join(' • ')}
                          </div>
                        )}
                        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-y-0.5 sm:gap-x-2 text-[10px] sm:text-[11px] text-slate-400 uppercase">
                          <span className="truncate max-w-full" title={e.suppliers?.name || e.supplier || 'SEM FORNECEDOR'}>
                            {e.suppliers?.name || e.supplier || 'SEM FORNECEDOR'}
                          </span>
                          <span className="hidden sm:inline text-slate-600">•</span>
                          <span className="truncate max-w-full text-slate-300/90 font-semibold" title={e.schools?.name || e.school}>
                            {e.schools?.name || e.school}
                          </span>
                        </div>
                      </div>
                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1.5 shrink-0 pt-2 sm:pt-0 border-t border-white/5 sm:border-t-0">
                        <div className="flex sm:flex-col items-center sm:items-end gap-2 sm:gap-0.5">
                          <span className="text-sm sm:text-base font-black text-white whitespace-nowrap">
                            {formatCurrency(displayValue)}
                          </span>
                          <span className="text-[10px] sm:text-[11px] text-slate-400 font-medium whitespace-nowrap">
                            {new Date(e.payment_date || e.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
                          </span>
                        </div>
                        {isReversed && onDismissAccountability && (
                          <button
                            type="button"
                            disabled={isDismissing}
                            onClick={async (ev) => {
                              ev.stopPropagation();
                              setDismissingEntryId(e.id);
                              try {
                                await onDismissAccountability(e);
                              } finally {
                                setDismissingEntryId(null);
                              }
                            }}
                            title="Marcar este lançamento estornado/cancelado para não fazer prestação de contas"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[10px] font-black uppercase tracking-wider transition-colors whitespace-nowrap disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>event_busy</span>
                            {isDismissing ? 'Salvando...' : 'Não fazer prestação'}
                          </button>
                        )}
                      </div>
                    </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Supplier Selection Modal */}
      {showSupplierModal.open && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setShowSupplierModal({ open: false, quoteIdx: -1 })}
        >
          <div
            className="bg-[#0f172a] border border-white/10 w-full max-w-md rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[85dvh] sm:max-h-[75vh] overflow-hidden"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="px-4 py-3.5 sm:px-6 sm:py-5 border-b border-white/10 flex justify-between items-center bg-[#111a22] shrink-0">
              <h3 className="text-sm sm:text-lg font-black text-white uppercase tracking-wider">Selecionar Fornecedor</h3>
              <button
                type="button"
                aria-label="Fechar seleção de fornecedor"
                onClick={() => setShowSupplierModal({ open: false, quoteIdx: -1 })}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="p-3.5 sm:p-6 flex-1 min-h-0 flex flex-col gap-3 sm:gap-4 overflow-hidden">
              <input aria-label="Buscar fornecedor por nome ou CNPJ" placeholder="Buscar por nome ou CNPJ..." className="w-full shrink-0 bg-black/40 border border-white/10 rounded-xl h-11 sm:h-12 px-4 text-xs sm:text-sm text-white outline-none focus:border-primary transition-all" value={supplierSearch} onChange={e => setSupplierSearch(e.target.value)} autoFocus />
              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                {auxData.suppliers.filter(s => {
                  const searchLower = supplierSearch.toLowerCase();
                  const searchDigits = supplierSearch.replace(/\D/g, '');
                  const matchesSearch = s.name.toLowerCase().includes(searchLower) ||
                    (searchDigits.length > 0 && s.cnpj && s.cnpj.replace(/\D/g, '').includes(searchDigits));
                  if (!matchesSearch) return false;

                  const winningSupplierId = selectedEntry?.supplier_id || linkedContract?.supplier_id;
                  if (winningSupplierId && s.id === winningSupplierId) return false;

                  if (showSupplierModal.quoteIdx !== -1) {
                    const otherIdx = showSupplierModal.quoteIdx === 0 ? 1 : 0;
                    const otherCompetitorId = competitorQuotes[otherIdx]?.supplier_id;
                    if (otherCompetitorId && s.id === otherCompetitorId) return false;
                  }

                  return true;
                }).map(s => (
                  <button type="button" key={s.id} onClick={() => handleSelectSupplier(s)} className="w-full p-3.5 sm:p-4 bg-white/5 border border-white/5 rounded-2xl text-left hover:bg-primary/10 hover:border-primary/30 transition-all">
                    <span className="text-xs sm:text-sm font-bold text-white block break-words">{s.name}</span>
                    <span className="text-[10px] text-slate-400">{s.cnpj || 'SEM CNPJ'}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import Modal */}
      <ImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        importText={importText}
        setImportText={setImportText}
        processImport={processImport}
        downloadTemplate={downloadTemplate}
      />
    </>
  );
};

export default AccountabilityProcessModal;
