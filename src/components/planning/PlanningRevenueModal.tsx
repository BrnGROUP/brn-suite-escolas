import React, { useState, useEffect } from 'react';
import { SaveRevenueInput } from '../../hooks/useAnnualPlanning';
import { ProgramBudgetRow } from '../../lib/planningCalculations';

interface PlanningRevenueModalProps {
  isOpen: boolean;
  onClose: () => void;
  programs: Array<{ id: string; name: string }>;
  initialRow?: ProgramBudgetRow | null;
  year: number;
  isSaving: boolean;
  onSave: (input: SaveRevenueInput) => Promise<boolean>;
}

const PlanningRevenueModal: React.FC<PlanningRevenueModalProps> = ({
  isOpen,
  onClose,
  programs,
  initialRow,
  year,
  isSaving,
  onSave,
}) => {
  const [programId, setProgramId] = useState('');
  const [nature, setNature] = useState<'Custeio' | 'Capital'>('Custeio');
  const [estimatedAmount, setEstimatedAmount] = useState('');
  const [expectedInstallments, setExpectedInstallments] = useState('2');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialRow) {
      setProgramId(initialRow.programId);
      setNature(initialRow.nature);
      setEstimatedAmount(initialRow.estimatedRevenue ? String(initialRow.estimatedRevenue) : '');
      setExpectedInstallments(String(initialRow.expectedInstallments || 1));
      setNotes(initialRow.notes || '');
    } else {
      setProgramId(programs[0]?.id || '');
      setNature('Custeio');
      setEstimatedAmount('');
      setExpectedInstallments('2');
      setNotes('');
    }
  }, [isOpen, initialRow, programs]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!programId) return;
    const ok = await onSave({
      program_id: programId,
      nature,
      estimated_amount: parseFloat(estimatedAmount.replace(',', '.')) || 0,
      expected_installments: parseInt(expectedInstallments, 10) || 1,
      notes,
    });
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-[#0d1420] border border-white/10 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between bg-[#0f172a]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/25 flex items-center justify-center text-cyan-400">
              <span className="material-symbols-outlined">savings</span>
            </div>
            <div>
              <h3 className="text-base font-black text-white uppercase tracking-tight">
                {initialRow ? 'Editar Previsão de Crédito' : 'Nova Previsão de Crédito'}
              </h3>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                Exercício {year} • Estimativa de repasses (não altera saldo real)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:bg-white/5 hover:text-white transition-all"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
                Programa *
              </label>
              <select
                value={programId}
                onChange={(e) => setProgramId(e.target.value)}
                required
                disabled={Boolean(initialRow)}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white outline-none focus:border-primary disabled:opacity-60"
              >
                <option value="">Selecionar programa...</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
                Natureza *
              </label>
              <select
                value={nature}
                onChange={(e) => setNature(e.target.value as 'Custeio' | 'Capital')}
                disabled={Boolean(initialRow)}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm text-white outline-none focus:border-primary disabled:opacity-60"
              >
                <option value="Custeio">Custeio</option>
                <option value="Capital">Capital</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
                Valor Estimado no Ano (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                placeholder="0,00"
                value={estimatedAmount}
                onChange={(e) => setEstimatedAmount(e.target.value)}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm font-black text-white outline-none focus:border-cyan-400 font-mono"
              />
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
                Parcelas Previstas
              </label>
              <input
                type="number"
                min="1"
                max="24"
                value={expectedInstallments}
                onChange={(e) => setExpectedInstallments(e.target.value)}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm font-bold text-white outline-none focus:border-primary font-mono"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
              Observações (opcional)
            </label>
            <textarea
              rows={2}
              placeholder="Ex.: Baseado no censo escolar / previsão de 2 parcelas semestrais..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-xs text-white outline-none focus:border-primary resize-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-white/5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400 hover:bg-white/5 hover:text-white transition-all"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving || !programId}
              className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-black uppercase tracking-wider shadow-lg transition-all disabled:opacity-50"
            >
              {isSaving ? 'Salvando...' : 'Salvar Previsão'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PlanningRevenueModal;
