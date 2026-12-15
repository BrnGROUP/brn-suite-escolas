import React from 'react';
import { AccountabilityItem, AccountabilityQuoteItem } from '../../types';
import { calcItemTotal, formatCurrency } from '../../lib/printUtils';

interface AccountabilityItemsTableProps {
  items: Partial<AccountabilityItem>[];
  setItems: (items: Partial<AccountabilityItem>[]) => void;
  competitorQuotes: {
    supplier_id: string;
    supplier_name: string;
    supplier_cnpj: string;
    items: Partial<AccountabilityQuoteItem>[];
  }[];
  setCompetitorQuotes: (quotes: any[]) => void;
  isContractBased: boolean;
  isChamadaPublica?: boolean;
  handleRemoveItem: (idx: number) => void;
  setShowSupplierModal: (state: { open: boolean; quoteIdx: number }) => void;
}

export const AccountabilityItemsTable: React.FC<AccountabilityItemsTableProps> = ({
  items,
  setItems,
  competitorQuotes,
  setCompetitorQuotes,
  isContractBased,
  isChamadaPublica = false,
  handleRemoveItem,
  setShowSupplierModal
}) => {
  return (
    <div className="space-y-4 max-h-[560px] overflow-y-auto pr-1 custom-scrollbar">
      {items.map((item, idx) => (
        <div
          key={idx}
          className="bg-white/[0.02] border border-white/5 p-4 sm:p-5 rounded-2xl md:rounded-3xl space-y-4 relative overflow-hidden group/item"
        >
          <div className="grid grid-cols-12 sm:grid-cols-[minmax(0,1fr)_76px_72px_116px_42px] gap-2.5 sm:gap-3 items-end">
            <div className="col-span-12 sm:col-span-1 min-w-0">
              <label
                htmlFor={`desc_${idx}`}
                className="text-[9px] font-black text-slate-500 uppercase mb-1.5 block tracking-widest opacity-70"
              >
                Descrição
              </label>
              <input
                id={`desc_${idx}`}
                value={item.description || ''}
                onChange={e => {
                  const it = [...items];
                  const targetItem = it[idx];
                  if (targetItem) {
                    targetItem.description = e.target.value;
                    setItems(it);
                  }

                  const cq = [...competitorQuotes];
                  cq.forEach(q => {
                    const quoteItem = q.items[idx];
                    if (quoteItem) {
                      quoteItem.description = e.target.value;
                    }
                  });
                  setCompetitorQuotes(cq);
                }}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-10 sm:h-11 px-3 text-[11px] text-white focus:border-primary/50 transition-all outline-none"
              />
            </div>

            <div className="col-span-3 sm:col-span-1 min-w-0">
              <label
                htmlFor={`qty_${idx}`}
                className="text-[9px] font-black text-slate-500 uppercase mb-1.5 block tracking-widest opacity-70 text-center"
              >
                Qtd
              </label>
              <input
                id={`qty_${idx}`}
                type="number"
                step="any"
                value={item.quantity || 0}
                onChange={e => {
                  const it = [...items];
                  const targetItem = it[idx];
                  if (targetItem) {
                    targetItem.quantity = Number(e.target.value);
                    setItems(it);
                  }

                  const cq = [...competitorQuotes];
                  cq.forEach(q => {
                    const quoteItem = q.items[idx];
                    if (quoteItem) {
                      quoteItem.quantity = Number(e.target.value);
                    }
                  });
                  setCompetitorQuotes(cq);
                }}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-10 sm:h-11 px-2 text-center text-[11px] text-white focus:border-primary/50 outline-none"
              />
            </div>

            <div className="col-span-3 sm:col-span-1 min-w-0">
              <label
                htmlFor={`unit_${idx}`}
                className="text-[9px] font-black text-slate-500 uppercase mb-1.5 block tracking-widest opacity-70 text-center"
              >
                Unid
              </label>
              <input
                id={`unit_${idx}`}
                value={item.unit || ''}
                onChange={e => {
                  const it = [...items];
                  const targetItem = it[idx];
                  if (targetItem) {
                    targetItem.unit = e.target.value;
                    setItems(it);
                  }

                  const cq = [...competitorQuotes];
                  cq.forEach(q => {
                    const quoteItem = q.items[idx];
                    if (quoteItem) {
                      quoteItem.unit = e.target.value;
                    }
                  });
                  setCompetitorQuotes(cq);
                }}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-10 sm:h-11 px-2 text-center text-[11px] text-white uppercase focus:border-primary/50 outline-none"
              />
            </div>

            <div className="col-span-6 sm:col-span-1 min-w-0">
              <label
                htmlFor={`win_price_${idx}`}
                className="text-[9px] font-black text-primary uppercase mb-1.5 block tracking-widest text-center whitespace-nowrap"
              >
                Preço R$
              </label>
              <input
                id={`win_price_${idx}`}
                type="number"
                step="any"
                value={item.winner_unit_price || 0}
                onChange={e => {
                  const it = [...items];
                  const targetItem = it[idx];
                  if (targetItem) {
                    targetItem.winner_unit_price = Number(e.target.value);
                    setItems(it);
                  }
                }}
                className="w-full bg-primary/10 border border-primary/25 rounded-xl h-10 sm:h-11 px-2.5 text-center text-[11px] text-primary font-black tabular-nums focus:border-primary outline-none"
              />
            </div>

            <div className="col-span-12 sm:col-span-1 flex justify-end">
              <button
                type="button"
                onClick={() => handleRemoveItem(idx)}
                title="Remover Item"
                aria-label="Remover Item"
                className="h-10 sm:h-11 w-full sm:w-[42px] flex items-center justify-center rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all"
              >
                <span className="material-symbols-outlined text-[18px] sm:text-[20px]">delete</span>
                <span className="sm:hidden text-[10px] font-bold ml-2">Remover Item</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1.5 border-t border-white/[0.04] text-[10px]">
            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500/80">
              Item {String(idx + 1).padStart(2, '0')}
            </span>
            <div className="flex items-center gap-1.5 tabular-nums">
              <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500/80">Subtotal</span>
              <span className="text-[11px] font-bold text-slate-300">
                {formatCurrency(calcItemTotal(item.quantity, item.winner_unit_price))}
              </span>
            </div>
          </div>

          {!isContractBased && !isChamadaPublica && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 pt-4 border-t border-white/5">
              {competitorQuotes.map((q, qIdx) => (
                <div
                  key={qIdx}
                  className="bg-black/30 p-3.5 sm:p-4 rounded-xl sm:rounded-2xl border border-white/5 space-y-3 relative group/quote min-w-0"
                >
                  <div className="absolute -top-2.5 left-4 px-2 py-0.5 bg-amber-500 text-amber-950 rounded-full text-[7px] md:text-[8px] font-black uppercase">
                    Concorrente {qIdx + 1}
                  </div>
                  <button
                    onClick={() => setShowSupplierModal({ open: true, quoteIdx: qIdx })}
                    className="w-full bg-black/40 p-3 rounded-lg md:rounded-xl border border-white/5 flex justify-between items-center hover:border-amber-500/40 transition-all outline-none"
                  >
                    <span
                      className={`text-[10px] md:text-[11px] uppercase truncate font-bold text-left ${
                        q.supplier_name ? 'text-white' : 'text-slate-600 italic'
                      }`}
                    >
                      {q.supplier_name || 'Vincular...'}
                    </span>
                    <span className="material-symbols-outlined text-amber-500 text-xs md:text-sm shrink-0 ml-2">
                      search
                    </span>
                  </button>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-500/30 font-black text-[9px]">
                      R$
                    </span>
                    <input
                      aria-label={`Preço Unitário Concorrente ${qIdx + 1}`}
                      type="number"
                      step="any"
                      value={q.items[idx]?.unit_price || 0}
                      onChange={e => {
                        const cq = [...competitorQuotes];
                        const quoteItem = cq[qIdx]?.items[idx];
                        if (quoteItem) {
                          quoteItem.unit_price = Number(e.target.value);
                          setCompetitorQuotes(cq);
                        }
                      }}
                      className="w-full bg-black/40 border border-white/10 rounded-lg md:rounded-xl h-10 pl-8 pr-3 text-[12px] md:text-[13px] text-amber-500 font-black focus:border-amber-500/50 outline-none transition-all"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
