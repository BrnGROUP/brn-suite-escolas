import React from 'react';
import { SupplierInvoiceRecord } from '../../lib/supplierPortalUtils';
import { formatCurrency } from '../../lib/printUtils';

interface SupplierInvoicesListProps {
  invoices: SupplierInvoiceRecord[];
  hasMultipleSuppliers?: boolean;
  onPrintDoc: (inv: SupplierInvoiceRecord, docType: 'ata' | 'consolidacao' | 'ordem' | 'recibo' | 'todos') => void;
  onOpenDocs: (inv: SupplierInvoiceRecord) => void;
}

const formatDateBR = (iso?: string | null): string => {
  if (!iso) return '—';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

const SupplierInvoicesList: React.FC<SupplierInvoicesListProps> = ({
  invoices,
  hasMultipleSuppliers = false,
  onPrintDoc,
  onOpenDocs,
}) => {
  if (invoices.length === 0) {
    return (
      <div className="py-16 text-center space-y-2">
        <span className="material-symbols-outlined text-5xl text-slate-600">receipt_long</span>
        <p className="text-sm font-bold text-slate-300">
          Nenhum fornecimento encontrado com os filtros selecionados.
        </p>
        <p className="text-xs text-slate-500">
          Ajuste a empresa, o período, a escola ou o status de pagamento para ver outros registros.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {invoices.map((inv) => {
        const isPaid = inv.paymentState === 'pago';
        const isEstornado = inv.paymentState === 'estornado';

        return (
          <div
            key={inv.id}
            className={`p-4 md:p-5 rounded-2xl border transition-all ${
              isEstornado
                ? 'bg-black/20 border-white/5 opacity-60'
                : isPaid
                  ? 'bg-white/[0.02] border-white/10 hover:border-emerald-500/30'
                  : 'bg-amber-950/10 border-amber-500/20 hover:border-amber-500/40'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              {/* Left Info */}
              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                    isEstornado
                      ? 'bg-slate-500/10 border-slate-500/20 text-slate-400'
                      : isPaid
                        ? 'bg-emerald-500/15 border-emerald-500/25 text-emerald-400'
                        : 'bg-amber-500/15 border-amber-500/25 text-amber-400'
                  }`}
                >
                  <span className="material-symbols-outlined text-xl">
                    {isEstornado ? 'block' : isPaid ? 'check_circle' : 'schedule'}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3
                      className={`text-sm font-black uppercase tracking-tight leading-snug ${
                        isEstornado ? 'line-through text-slate-400' : 'text-white'
                      }`}
                    >
                      {inv.description}
                    </h3>
                    {hasMultipleSuppliers && inv.supplierName && (
                      <span
                        title={inv.supplierCnpj ? `${inv.supplierName} — ${inv.supplierCnpj}` : inv.supplierName}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-500/15 border border-teal-500/30 text-[9px] font-black uppercase text-teal-300"
                      >
                        <span className="material-symbols-outlined text-[11px]">storefront</span>
                        {inv.supplierName}
                      </span>
                    )}
                    {inv.documentNumber && (
                      <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[10px] font-mono font-bold text-slate-200">
                        NF {inv.documentNumber}
                      </span>
                    )}
                    {inv.isRateio && (
                      <span
                        title="Nota fiscal rateada entre rubricas da escola — valor consolidado da nota"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-500/25 text-[9px] font-black uppercase text-cyan-300"
                      >
                        <span className="material-symbols-outlined text-[11px]">call_split</span>
                        Nota Unificada
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1 font-bold text-cyan-300">
                      <span className="material-symbols-outlined text-[14px]">school</span>
                      {inv.schoolName}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px] text-slate-500">account_balance</span>
                      {inv.programName}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <span className="material-symbols-outlined text-[14px] text-slate-500">calendar_today</span>
                      NF: {formatDateBR(inv.invoiceDate || inv.date)}
                    </span>
                    {inv.paymentDate && (
                      <span className="inline-flex items-center gap-1 font-mono text-emerald-300/90">
                        <span className="material-symbols-outlined text-[14px]">paid</span>
                        Pago em: {formatDateBR(inv.paymentDate)}
                        {inv.paymentMethod ? ` (${inv.paymentMethod})` : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {inv.hasComprovante && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-[9px] font-black uppercase text-emerald-300">
                        <span className="material-symbols-outlined text-[11px]">verified</span>
                        Comprovante Disponível
                      </span>
                    )}
                    {inv.hasPrestacaoCompleta && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[9px] font-black uppercase text-emerald-300">
                        <span className="material-symbols-outlined text-[11px]">folder_zip</span>
                        Prestação Completa
                      </span>
                    )}
                    {!inv.hasProcess && !isEstornado && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-[9px] font-bold text-amber-200/90">
                        <span className="material-symbols-outlined text-[11px]">hourglass_top</span>
                        Prestação de contas em preparação pela escola
                      </span>
                    )}
                    {inv.hasProcess && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[9px] font-bold uppercase text-slate-300">
                        Prestação: {inv.processStatus || 'Montada'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Value & Actions */}
              <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center justify-between lg:items-end xl:items-center gap-3 shrink-0 border-t lg:border-t-0 border-white/5 pt-3 lg:pt-0">
                <div className="flex flex-col items-start lg:items-end">
                  <span
                    className={`text-lg font-black font-mono ${
                      isEstornado ? 'line-through text-slate-500' : isPaid ? 'text-emerald-400' : 'text-white'
                    }`}
                  >
                    {formatCurrency(inv.value)}
                  </span>
                  <span
                    className={`mt-0.5 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border ${
                      isEstornado
                        ? 'bg-slate-500/15 text-slate-400 border-slate-500/25'
                        : isPaid
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    }`}
                  >
                    {isEstornado ? 'Estornado' : isPaid ? 'Pago' : 'A Receber'}
                  </span>
                </div>

                {/* Action buttons — View, Download & Print ALL documents of own invoices */}
                <div className="flex flex-wrap items-center gap-1 bg-black/30 border border-white/10 p-1.5 rounded-2xl">
                  {inv.hasProcess && (
                    <>
                      <button
                        type="button"
                        onClick={() => onPrintDoc(inv, 'ata')}
                        title="Imprimir Ata de Assembleia"
                        className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition-all"
                      >
                        <span className="material-symbols-outlined text-[18px]">description</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPrintDoc(inv, 'consolidacao')}
                        title="Imprimir Consolidação de Preços"
                        className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition-all"
                      >
                        <span className="material-symbols-outlined text-[18px]">analytics</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPrintDoc(inv, 'ordem')}
                        title="Imprimir Ordem de Compra / Serviço"
                        className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition-all"
                      >
                        <span className="material-symbols-outlined text-[18px]">shopping_cart</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => onPrintDoc(inv, 'recibo')}
                    title={inv.hasProcess ? 'Imprimir Recibo' : 'Imprimir Recibo Avulso'}
                    className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition-all"
                  >
                    <span className="material-symbols-outlined text-[18px]">payments</span>
                  </button>

                  {inv.hasProcess && (
                    <button
                      type="button"
                      onClick={() => onPrintDoc(inv, 'todos')}
                      title="Imprimir Todos os Documentos da Prestação (Ata, Ordem, Consolidação, Recibo e Cotações)"
                      className="p-2 rounded-xl bg-sky-500/10 hover:bg-sky-500 text-sky-300 hover:text-slate-950 border border-sky-500/25 transition-all"
                    >
                      <span className="material-symbols-outlined text-[18px]">print</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenDocs(inv)}
                    title="Abrir central de documentos (Ata, Consolidação, Ordem, Recibo, Cotações 1-3 e todos os anexos)"
                    className={`px-2.5 py-2 rounded-xl flex items-center gap-1 text-[10px] font-black uppercase tracking-wider transition-all ${
                      inv.attachments.length > 0
                        ? 'bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-slate-950 border border-cyan-500/30'
                        : 'bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">folder_open</span>
                    <span className="font-mono">{inv.attachments.length}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default SupplierInvoicesList;
