import React from 'react';
import { PlanningDashboardSummary } from '../../lib/planningCalculations';
import { formatCurrency } from '../../lib/printUtils';

interface PlanningSummaryCardsProps {
  summary: PlanningDashboardSummary;
  year: number;
}

const PlanningSummaryCards: React.FC<PlanningSummaryCardsProps> = ({ summary, year }) => {
  const isFreeNegative = summary.freeToAllocate < -0.05;
  const allocBarPct = Math.min(100, Math.max(0, summary.allocationPct));
  const execBarPct = Math.min(100, Math.max(0, summary.executionPct));

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {/* Card 1: Disponível Previsto */}
      <div className="bg-[#0f172a] border border-white/10 rounded-2xl p-5 flex flex-col justify-between gap-3 shadow-lg">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Disponível Previsto ({year})
            </p>
            <p className="text-2xl font-black text-white mt-1.5 font-mono">
              {formatCurrency(summary.totalPredictedAvailable)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 shrink-0">
            <span className="material-symbols-outlined text-xl">savings</span>
          </div>
        </div>
        <div className="text-[11px] text-slate-400 space-y-0.5 border-t border-white/5 pt-2.5">
          <div className="flex justify-between">
            <span>Reprogramado:</span>
            <span className="font-bold text-slate-200 font-mono">{formatCurrency(summary.reprogrammedTotal)}</span>
          </div>
          <div className="flex justify-between">
            <span>Créditos estimados:</span>
            <span className="font-bold text-cyan-300 font-mono">{formatCurrency(summary.estimatedRevenueTotal)}</span>
          </div>
          <div className="flex justify-between">
            <span>Já creditado real:</span>
            <span className="font-bold text-emerald-400 font-mono">
              {formatCurrency(summary.actualCreditedTotal + summary.actualYieldsTotal)}
            </span>
          </div>
        </div>
      </div>

      {/* Card 2: Total Destinado */}
      <div className="bg-[#0f172a] border border-white/10 rounded-2xl p-5 flex flex-col justify-between gap-3 shadow-lg">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Total Destinado (Planejado)
            </p>
            <p className="text-2xl font-black text-white mt-1.5 font-mono">
              {formatCurrency(summary.totalAllocated)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
            <span className="material-symbols-outlined text-xl">pie_chart</span>
          </div>
        </div>
        <div className="space-y-1.5 border-t border-white/5 pt-2.5">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-400">{summary.activeItemsCount} item(ns) ativo(s)</span>
            <span className={`font-black font-mono ${summary.allocationPct > 100 ? 'text-rose-400' : 'text-primary'}`}>
              {summary.allocationPct.toFixed(1)}% alocado
            </span>
          </div>
          <div className="w-full h-2 bg-black/40 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${summary.allocationPct > 100 ? 'bg-rose-500' : 'bg-primary'}`}
              style={{ width: `${allocBarPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Card 3: Saldo Livre p/ Destinar */}
      <div className={`bg-[#0f172a] border rounded-2xl p-5 flex flex-col justify-between gap-3 shadow-lg ${
        isFreeNegative ? 'border-rose-500/40 bg-rose-950/10' : 'border-white/10'
      }`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Saldo Livre p/ Destinar
            </p>
            <p className={`text-2xl font-black mt-1.5 font-mono ${isFreeNegative ? 'text-rose-400' : 'text-emerald-400'}`}>
              {formatCurrency(summary.freeToAllocate)}
            </p>
          </div>
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
            isFreeNegative
              ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
              : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
          }`}>
            <span className="material-symbols-outlined text-xl">
              {isFreeNegative ? 'warning' : 'account_balance_wallet'}
            </span>
          </div>
        </div>
        <div className="text-[11px] border-t border-white/5 pt-2.5">
          {isFreeNegative ? (
            <p className="text-rose-300 font-semibold">
              Destinação excede a previsão anual. Ajuste os itens ou revise as receitas estimadas.
            </p>
          ) : (
            <p className="text-slate-400">
              Valor ainda disponível para alocar em novos itens planejados em {year}.
            </p>
          )}
        </div>
      </div>

      {/* Card 4: Executado Real */}
      <div className="bg-[#0f172a] border border-white/10 rounded-2xl p-5 flex flex-col justify-between gap-3 shadow-lg">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Executado Real ({year})
            </p>
            <p className="text-2xl font-black text-amber-300 mt-1.5 font-mono">
              {formatCurrency(summary.actualSpentTotal)}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
            <span className="material-symbols-outlined text-xl">trending_up</span>
          </div>
        </div>
        <div className="space-y-1.5 border-t border-white/5 pt-2.5">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-400">Vinculado a itens: <strong className="text-slate-200 font-mono">{formatCurrency(summary.linkedSpentTotal)}</strong></span>
            <span className={`font-black font-mono ${summary.executionPct > 100 ? 'text-rose-400' : 'text-amber-300'}`}>
              {summary.executionPct.toFixed(1)}%
            </span>
          </div>
          <div className="w-full h-2 bg-black/40 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${summary.executionPct > 100 ? 'bg-rose-500' : 'bg-amber-400'}`}
              style={{ width: `${execBarPct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlanningSummaryCards;
