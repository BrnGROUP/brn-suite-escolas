import React from 'react';
import { SupplierPortalStats } from '../../lib/supplierPortalUtils';
import { formatCurrency } from '../../lib/printUtils';

interface SupplierSummaryCardsProps {
  stats: SupplierPortalStats;
  activePaymentFilter: string;
  onFilterPayment: (state: 'all' | 'a_receber' | 'pago') => void;
  onOpenContractsTab: () => void;
}

const SupplierSummaryCards: React.FC<SupplierSummaryCardsProps> = ({
  stats,
  activePaymentFilter,
  onFilterPayment,
  onOpenContractsTab,
}) => {
  const receivedBar = Math.min(100, Math.max(0, stats.receivedPct));

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {/* Card 1: Total Faturado */}
      <button
        type="button"
        onClick={() => onFilterPayment('all')}
        className={`text-left bg-[#0f172a] border rounded-2xl p-5 flex flex-col justify-between gap-3 shadow-lg transition-all hover:border-primary/40 ${
          activePaymentFilter === 'all' ? 'border-white/15' : 'border-white/10'
        }`}
      >
        <div className="flex items-start justify-between gap-2 w-full">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Total Faturado
            </p>
            <p className="text-2xl font-black text-white mt-1.5 font-mono">
              {formatCurrency(stats.totalFaturado)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center text-primary shrink-0">
            <span className="material-symbols-outlined text-xl">receipt_long</span>
          </div>
        </div>
        <div className="text-[11px] text-slate-400 flex items-center justify-between border-t border-white/5 pt-2.5 w-full">
          <span>
            <strong className="text-slate-200">{stats.invoicesCount}</strong> nota(s) válida(s)
          </span>
          <span>
            <strong className="text-cyan-300">{stats.schoolsCount}</strong> escola(s)
          </span>
        </div>
      </button>

      {/* Card 2: Já Recebido */}
      <button
        type="button"
        onClick={() => onFilterPayment(activePaymentFilter === 'pago' ? 'all' : 'pago')}
        className={`text-left bg-[#0f172a] border rounded-2xl p-5 flex flex-col justify-between gap-3 shadow-lg transition-all hover:border-emerald-500/40 ${
          activePaymentFilter === 'pago' ? 'border-emerald-500/50 ring-1 ring-emerald-500/20' : 'border-white/10'
        }`}
      >
        <div className="flex items-start justify-between gap-2 w-full">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-400/90">
              Já Recebido
            </p>
            <p className="text-2xl font-black text-emerald-400 mt-1.5 font-mono">
              {formatCurrency(stats.totalRecebido)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
            <span className="material-symbols-outlined text-xl">check_circle</span>
          </div>
        </div>
        <div className="space-y-1.5 border-t border-white/5 pt-2.5 w-full">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-400">{stats.paidCount} nota(s) paga(s)</span>
            <span className="font-black text-emerald-400 font-mono">{stats.receivedPct.toFixed(1)}%</span>
          </div>
          <div className="w-full h-1.5 bg-black/40 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-400 rounded-full transition-all" style={{ width: `${receivedBar}%` }} />
          </div>
        </div>
      </button>

      {/* Card 3: A Receber */}
      <button
        type="button"
        onClick={() => onFilterPayment(activePaymentFilter === 'a_receber' ? 'all' : 'a_receber')}
        className={`text-left bg-[#0f172a] border rounded-2xl p-5 flex flex-col justify-between gap-3 shadow-lg transition-all hover:border-amber-500/40 ${
          activePaymentFilter === 'a_receber'
            ? 'border-amber-500/60 ring-1 ring-amber-500/20 bg-amber-950/10'
            : stats.totalAReceber > 0
              ? 'border-amber-500/25'
              : 'border-white/10'
        }`}
      >
        <div className="flex items-start justify-between gap-2 w-full">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-amber-400">
              A Receber (Pendente)
            </p>
            <p className={`text-2xl font-black mt-1.5 font-mono ${stats.totalAReceber > 0 ? 'text-amber-300' : 'text-slate-400'}`}>
              {formatCurrency(stats.totalAReceber)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
            <span className="material-symbols-outlined text-xl">schedule</span>
          </div>
        </div>
        <div className="text-[11px] flex items-center justify-between border-t border-white/5 pt-2.5 w-full">
          <span className="text-slate-400">
            <strong className="text-amber-200">{stats.pendingCount}</strong> nota(s) aguardando
          </span>
          <span className="text-[10px] font-black uppercase text-amber-400">
            {activePaymentFilter === 'a_receber' ? 'Filtro ativo' : 'Filtrar →'}
          </span>
        </div>
      </button>

      {/* Card 4: Contratos Ativos */}
      <button
        type="button"
        onClick={onOpenContractsTab}
        className="text-left bg-[#0f172a] border border-white/10 hover:border-cyan-500/40 rounded-2xl p-5 flex flex-col justify-between gap-3 shadow-lg transition-all"
      >
        <div className="flex items-start justify-between gap-2 w-full">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-cyan-400">
              Contratos Ativos
            </p>
            <p className="text-2xl font-black text-white mt-1.5 font-mono">
              {stats.activeContractsCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/25 flex items-center justify-center text-cyan-400 shrink-0">
            <span className="material-symbols-outlined text-xl">history_edu</span>
          </div>
        </div>
        <div className="text-[11px] flex items-center justify-between border-t border-white/5 pt-2.5 w-full">
          <span className="text-slate-400">
            Saldo contratual: <strong className="text-cyan-300 font-mono">{formatCurrency(stats.contractsRemainingBalance)}</strong>
          </span>
          <span className="text-[10px] font-black uppercase text-cyan-400">Ver →</span>
        </div>
      </button>
    </div>
  );
};

export default SupplierSummaryCards;
