import React, { useState, useEffect, useMemo } from 'react';
import { PlanItemPriority, PlanItemQuarter, PlanItemStatus } from '../../types';
import { EnrichedPlanItem, ProgramBudgetRow } from '../../lib/planningCalculations';
import { SavePlanItemInput } from '../../hooks/useAnnualPlanning';
import { formatCurrency } from '../../lib/printUtils';

interface PlanningItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  schoolId: string;
  year: number;
  programs: Array<{ id: string; name: string }>;
  rubrics: Array<{ id: string; name: string; program_id?: string; school_id?: string | null; default_nature?: string | null }>;
  programRows: ProgramBudgetRow[];
  initialItem?: EnrichedPlanItem | null;
  defaultProgramId?: string;
  defaultNature?: 'Custeio' | 'Capital';
  isSaving: boolean;
  onSave: (input: SavePlanItemInput) => Promise<boolean>;
}

const CATEGORIES = [
  'Compras e Serviços',
  'Manutenção e Reparos',
  'Alimentação Escolar',
  'Material Didático / Pedagógico',
  'Equipamentos / Mobiliário',
  'Internet / Conectividade',
  'Gás de Cozinha',
  'Material de Limpeza / Expediente',
  'Outros',
];

const PlanningItemModal: React.FC<PlanningItemModalProps> = ({
  isOpen,
  onClose,
  schoolId,
  year,
  programs,
  rubrics,
  programRows,
  initialItem,
  defaultProgramId,
  defaultNature,
  isSaving,
  onSave,
}) => {
  const [programId, setProgramId] = useState('');
  const [rubricId, setRubricId] = useState('');
  const [nature, setNature] = useState<'Custeio' | 'Capital'>('Custeio');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Compras e Serviços');
  const [plannedAmount, setPlannedAmount] = useState('');
  const [priority, setPriority] = useState<PlanItemPriority>('Média');
  const [targetQuarter, setTargetQuarter] = useState<PlanItemQuarter>('Anual');
  const [status, setStatus] = useState<PlanItemStatus>('Planejado');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialItem) {
      setProgramId(initialItem.program_id);
      setRubricId(initialItem.rubric_id || '');
      setNature(initialItem.nature);
      setTitle(initialItem.title);
      setCategory(initialItem.category || 'Compras e Serviços');
      setPlannedAmount(String(initialItem.planned_amount || ''));
      setPriority(initialItem.priority);
      setTargetQuarter(initialItem.target_quarter);
      setStatus(initialItem.status);
      setNotes(initialItem.notes || '');
    } else {
      setProgramId(defaultProgramId || programs[0]?.id || '');
      setRubricId('');
      setNature(defaultNature || 'Custeio');
      setTitle('');
      setCategory('Compras e Serviços');
      setPlannedAmount('');
      setPriority('Média');
      setTargetQuarter('Anual');
      setStatus('Planejado');
      setNotes('');
    }
  }, [isOpen, initialItem, defaultProgramId, defaultNature, programs]);

  const filteredRubrics = useMemo(() => {
    return rubrics.filter(
      (r) => r.program_id === programId && (!r.school_id || r.school_id === schoolId)
    );
  }, [rubrics, programId, schoolId]);

  const budgetContext = useMemo(() => {
    const row = programRows.find((r) => r.programId === programId && r.nature === nature);
    if (!row) return null;
    const prevSelf = initialItem && initialItem.status !== 'Cancelado' && initialItem.program_id === programId && initialItem.nature === nature
      ? initialItem.planned_amount
      : 0;
    const enteringVal = status === 'Cancelado' ? 0 : Math.max(0, parseFloat(plannedAmount.replace(',', '.')) || 0);
    const availableBefore = Number((row.freeToAllocate + prevSelf).toFixed(2));
    const projectedFree = Number((availableBefore - enteringVal).toFixed(2));
    return {
      totalPredicted: row.totalPredictedAvailable,
      availableBefore,
      projectedFree,
      willExceed: projectedFree < -0.05,
    };
  }, [programRows, programId, nature, initialItem, plannedAmount, status]);

  if (!isOpen) return null;

  const handleRubricChange = (nextRubricId: string) => {
    setRubricId(nextRubricId);
    const r = filteredRubrics.find((item) => item.id === nextRubricId);
    if (r?.default_nature === 'Capital' || r?.default_nature === 'Custeio') {
      setNature(r.default_nature);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!programId || !title.trim()) return;
    const ok = await onSave({
      id: initialItem?.id,
      program_id: programId,
      rubric_id: rubricId || null,
      nature,
      title: title.trim(),
      category,
      planned_amount: parseFloat(plannedAmount.replace(',', '.')) || 0,
      priority,
      target_quarter: targetQuarter,
      status,
      contract_id: initialItem?.contract_id || null,
      notes,
    });
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-2xl bg-[#0d1420] border border-white/10 rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-150">
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between bg-[#0f172a] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center text-primary">
              <span className="material-symbols-outlined">assignment_add</span>
            </div>
            <div>
              <h3 className="text-base font-black text-white uppercase tracking-tight">
                {initialItem ? 'Editar Item Planejado' : 'Destinar Recurso — Novo Item'}
              </h3>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                Planejamento Anual {year}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto custom-scrollbar">
          <div>
            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
              O que a escola pretende adquirir / contratar? *
            </label>
            <input
              type="text"
              required
              placeholder="Ex.: MANUTENÇÃO ELÉTRICA DAS SALAS DE AULA, INTERNET 12 MESES..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-sm font-bold text-white outline-none focus:border-primary uppercase"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
                Programa *
              </label>
              <select
                value={programId}
                onChange={(e) => { setProgramId(e.target.value); setRubricId(''); }}
                required
                className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3 text-xs font-bold text-white outline-none focus:border-primary"
              >
                <option value="">Selecionar...</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
                Rubrica
              </label>
              <select
                value={rubricId}
                onChange={(e) => handleRubricChange(e.target.value)}
                disabled={!programId}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3 text-xs font-bold text-white outline-none focus:border-primary disabled:opacity-40"
              >
                <option value="">Geral / Sem rubrica específica</option>
                {filteredRubrics.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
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
                className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3 text-xs font-bold text-white outline-none focus:border-primary"
              >
                <option value="Custeio">Custeio</option>
                <option value="Capital">Capital</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
                Valor Destinado (R$) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                placeholder="0,00"
                value={plannedAmount}
                onChange={(e) => setPlannedAmount(e.target.value)}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3.5 text-base font-black text-primary outline-none focus:border-primary font-mono"
              />
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
                Categoria
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3 text-xs font-bold text-white outline-none focus:border-primary"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Real-time free budget preview for the selected Program + Nature */}
          {budgetContext && (
            <div className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              budgetContext.willExceed
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                : 'bg-cyan-500/5 border-cyan-500/20 text-slate-300'
            }`}>
              <div className="flex items-center gap-2">
                <span className={`material-symbols-outlined text-lg ${budgetContext.willExceed ? 'text-rose-400' : 'text-cyan-400'}`}>
                  {budgetContext.willExceed ? 'warning' : 'account_balance_wallet'}
                </span>
                <div>
                  <p className="font-bold">
                    {budgetContext.willExceed
                      ? 'Atenção: este valor ultrapassa o saldo livre previsto neste programa/natureza.'
                      : 'Saldo livre previsto neste programa/natureza:'}
                  </p>
                  <p className="text-[11px] opacity-80">
                    Disponível antes: <strong className="font-mono">{formatCurrency(budgetContext.availableBefore)}</strong> • Após este item: <strong className="font-mono">{formatCurrency(budgetContext.projectedFree)}</strong>
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
                Previsão de Execução
              </label>
              <select
                value={targetQuarter}
                onChange={(e) => setTargetQuarter(e.target.value as PlanItemQuarter)}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3 text-xs font-bold text-white outline-none focus:border-primary"
              >
                <option value="Anual">Anual / Contínuo</option>
                <option value="1º Trim">1º Trimestre (Jan–Mar)</option>
                <option value="2º Trim">2º Trimestre (Abr–Jun)</option>
                <option value="3º Trim">3º Trimestre (Jul–Set)</option>
                <option value="4º Trim">4º Trimestre (Out–Dez)</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
                Prioridade
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PlanItemPriority)}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3 text-xs font-bold text-white outline-none focus:border-primary"
              >
                <option value="Alta">Alta</option>
                <option value="Média">Média</option>
                <option value="Baixa">Baixa</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PlanItemStatus)}
                className="w-full bg-black/40 border border-white/10 rounded-xl h-11 px-3 text-xs font-bold text-white outline-none focus:border-primary"
              >
                <option value="Planejado">Planejado</option>
                <option value="Em Execução">Em Execução</option>
                <option value="Concluído">Concluído</option>
                <option value="Cancelado">Cancelado</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1.5 block">
              Justificativa / Detalhes (opcional)
            </label>
            <textarea
              rows={2}
              placeholder="Detalhes do item, quantidade estimada, observações do Conselho Escolar..."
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
              disabled={isSaving || !programId || !title.trim()}
              className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-black uppercase tracking-wider shadow-lg transition-all disabled:opacity-50"
            >
              {isSaving ? 'Salvando...' : initialItem ? 'Salvar Alterações' : 'Adicionar ao Planejamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PlanningItemModal;
