import React from 'react';
import { SupplierSchoolSummaryRow } from '../../lib/supplierPortalUtils';
import { formatCurrency } from '../../lib/printUtils';

interface SupplierSchoolsSummaryProps {
  rows: SupplierSchoolSummaryRow[];
  onSelectSchool: (schoolId: string) => void;
}

const SupplierSchoolsSummary: React.FC<SupplierSchoolsSummaryProps> = ({ rows, onSelectSchool }) => {
  if (rows.length === 0) {
    return (
      <div className="py-16 text-center space-y-2">
        <span className="material-symbols-outlined text-5xl text-slate-600">school</span>
        <p className="text-sm font-bold text-slate-300">
          Nenhuma escola encontrada no período selecionado.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-white/10 text-[10px] font-black uppercase tracking-widest text-slate-400 bg-black/20">
            <th className="py-3 px-4">Escola</th>
            <th className="py-3 px-3 text-center">Notas</th>
            <th className="py-3 px-3 text-right">Total Faturado</th>
            <th className="py-3 px-3 text-right">Já Recebido</th>
            <th className="py-3 px-3 text-right">A Receber</th>
            <th className="py-3 px-4 text-right">Ação</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5 text-xs">
          {rows.map((row) => {
            const pct = row.totalFaturado > 0 ? Math.min(100, (row.totalRecebido / row.totalFaturado) * 100) : 0;
            return (
              <tr key={row.schoolId} className="hover:bg-white/[0.02] transition-colors">
                <td className="py-3.5 px-4">
                  <div className="flex flex-col gap-1">
                    <span className="font-black text-white uppercase">{row.schoolName}</span>
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-1.5 bg-black/40 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono">{pct.toFixed(0)}% recebido</span>
                    </div>
                  </div>
                </td>
                <td className="py-3.5 px-3 text-center font-mono">
                  <span className="text-white font-bold">{row.invoicesCount}</span>
                  <div className="text-[10px] text-slate-500">
                    {row.paidCount} paga(s) • {row.pendingCount} pend.
                  </div>
                </td>
                <td className="py-3.5 px-3 text-right font-mono font-bold text-white">
                  {formatCurrency(row.totalFaturado)}
                </td>
                <td className="py-3.5 px-3 text-right font-mono font-bold text-emerald-400">
                  {formatCurrency(row.totalRecebido)}
                </td>
                <td className="py-3.5 px-3 text-right font-mono">
                  <span className={`font-black ${row.totalAReceber > 0 ? 'text-amber-300' : 'text-slate-500'}`}>
                    {formatCurrency(row.totalAReceber)}
                  </span>
                </td>
                <td className="py-3.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => onSelectSchool(row.schoolId)}
                    className="px-3 py-1.5 rounded-xl bg-primary/15 hover:bg-primary text-primary hover:text-white text-[10px] font-black uppercase tracking-wider transition-all"
                  >
                    Ver Notas
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default SupplierSchoolsSummary;
