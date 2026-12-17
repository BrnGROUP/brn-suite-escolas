import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnnualPlanStatus, PlanItemQuarter, PlanItemStatus, User } from '../types';
import { useAnnualPlanning } from '../hooks/useAnnualPlanning';
import { EnrichedPlanItem, ProgramBudgetRow } from '../lib/planningCalculations';
import { formatCurrency } from '../lib/printUtils';
import PlanningSummaryCards from '../components/planning/PlanningSummaryCards';
import PlanningRevenueModal from '../components/planning/PlanningRevenueModal';
import PlanningItemModal from '../components/planning/PlanningItemModal';

type PlanningTab = 'revenues' | 'items' | 'comparison';

const AnnualPlanning: React.FC<{ user: User }> = ({ user }) => {
  const navigate = useNavigate();
  const planning = useAnnualPlanning(user);

  const [activeTab, setActiveTab] = useState<PlanningTab>('revenues');
  const [revenueModalOpen, setRevenueModalOpen] = useState(false);
  const [editingRevenueRow, setEditingRevenueRow] = useState<ProgramBudgetRow | null>(null);

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EnrichedPlanItem | null>(null);
  const [itemDefaultProgramId, setItemDefaultProgramId] = useState<string | undefined>(undefined);
  const [itemDefaultNature, setItemDefaultNature] = useState<'Custeio' | 'Capital' | undefined>(undefined);

  // Item filters
  const [itemSearch, setItemSearch] = useState('');
  const [quarterFilter, setQuarterFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('active');

  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(
    () => [currentYear - 1, currentYear, currentYear + 1, currentYear + 2],
    [currentYear]
  );

  const filteredItems = useMemo(() => {
    const term = itemSearch.trim().toLowerCase();
    return planning.metrics.items.filter((it) => {
      if (statusFilter === 'active' && it.status === 'Cancelado') return false;
      if (statusFilter !== 'active' && statusFilter !== 'all' && it.status !== statusFilter) return false;
      if (quarterFilter && it.target_quarter !== quarterFilter) return false;
      if (term) {
        const hay = `${it.title} ${it.programName} ${it.rubricName} ${it.category || ''} ${it.notes || ''}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [planning.metrics.items, itemSearch, quarterFilter, statusFilter]);

  const canWrite = planning.permission.canCreate || planning.permission.canEdit;
  const canSuspend = planning.permission.canSuspend || planning.permission.canEdit;
  const canDelete = planning.permission.canDelete;

  const openNewRevenue = (row?: ProgramBudgetRow | null) => {
    setEditingRevenueRow(row || null);
    setRevenueModalOpen(true);
  };

  const openNewItem = (opts?: { item?: EnrichedPlanItem; programId?: string; nature?: 'Custeio' | 'Capital' }) => {
    setEditingItem(opts?.item || null);
    setItemDefaultProgramId(opts?.programId || planning.selectedProgramId || undefined);
    setItemDefaultNature(opts?.nature);
    setItemModalOpen(true);
  };

  const handleGenerateEntryFromItem = (item: EnrichedPlanItem) => {
    const suggestedVal = item.itemBalance > 0 ? item.itemBalance : item.planned_amount;
    navigate('/entries', {
      state: {
        prefillFromPlanItem: {
          planItemId: item.id,
          schoolId: planning.selectedSchoolId,
          programId: item.program_id,
          rubricId: item.rubric_id || '',
          nature: item.nature,
          description: item.title,
          category: item.category || 'Compras e Serviços',
          value: suggestedVal,
          contractId: item.contract_id || '',
        },
      },
    });
  };

  const planStatusBadge = (status?: AnnualPlanStatus) => {
    if (status === 'Aprovado') return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    if (status === 'Encerrado') return 'bg-slate-500/20 text-slate-300 border-slate-500/30';
    return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  };

  const priorityBadge = (priority: string) => {
    if (priority === 'Alta') return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    if (priority === 'Baixa') return 'bg-slate-500/15 text-slate-400 border-slate-500/25';
    return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  };

  const itemStatusBadge = (status: PlanItemStatus) => {
    if (status === 'Concluído') return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    if (status === 'Em Execução') return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
    if (status === 'Cancelado') return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    return 'bg-slate-500/15 text-slate-300 border-slate-500/30';
  };

  return (
    <div className="flex flex-col gap-6 pb-16 animate-in fade-in">
      {/* Header & Controls */}
      <div className="bg-[#0f172a] border border-white/10 rounded-3xl p-5 md:p-6 shadow-xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-lg md:text-xl font-black text-white tracking-tight">
                Plano de Aplicação Anual — {planning.selectedYear}
              </h1>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest border ${planStatusBadge(planning.plan?.status)}`}>
                {planning.plan?.status || 'Sem registros ainda'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Estime os créditos anuais por programa, destine valores por item e acompanhe o previsto × realizado sem alterar o saldo real da escola.
            </p>
          </div>

          {canWrite && planning.selectedSchoolId && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openNewRevenue(null)}
                className="px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-slate-950 border border-cyan-500/30 text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all"
              >
                <span className="material-symbols-outlined text-base">add_card</span>
                Previsão de Crédito
              </button>
              <button
                type="button"
                onClick={() => openNewItem()}
                className="px-3.5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-lg shadow-primary/20 transition-all"
              >
                <span className="material-symbols-outlined text-base">add_task</span>
                Destinar Item
              </button>
              <button
                type="button"
                onClick={planning.importActiveContracts}
                disabled={planning.isSaving}
                title="Importar contratos ativos (ex.: internet, gás) como itens planejados"
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-base text-emerald-400">history_edu</span>
                Importar Contratos ({planning.activeContractsCount})
              </button>
              <button
                type="button"
                onClick={planning.copyFromPreviousYear}
                disabled={planning.isSaving}
                title={`Copiar receitas e itens de ${planning.selectedYear - 1} para ${planning.selectedYear}`}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-base text-amber-400">content_copy</span>
                Copiar {planning.selectedYear - 1}
              </button>
            </div>
          )}
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-4 border-t border-white/5">
          {!user.schoolId && (
            <div className="lg:col-span-2">
              <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 block mb-1">
                Status Escolas
              </label>
              <select
                value={planning.schoolStatusFilter}
                onChange={(e) => planning.setSchoolStatusFilter(e.target.value as any)}
                className="w-full h-10 bg-black/40 border border-white/10 rounded-xl px-3 text-xs font-bold text-white outline-none focus:border-primary"
              >
                <option value="ativa">Apenas Ativas</option>
                <option value="todas">Todas</option>
                <option value="isolada">Isoladas</option>
                <option value="inativa">Inativas</option>
              </select>
            </div>
          )}

          <div className={user.schoolId ? 'lg:col-span-5' : 'lg:col-span-4'}>
            <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 block mb-1">
              Escola
            </label>
            <select
              value={planning.selectedSchoolId}
              onChange={(e) => planning.setSelectedSchoolId(e.target.value)}
              disabled={Boolean(user.schoolId)}
              className="w-full h-10 bg-black/40 border border-white/10 rounded-xl px-3 text-xs font-bold text-white outline-none focus:border-primary disabled:opacity-70"
            >
              {planning.accessibleSchools.length === 0 && <option value="">Nenhuma escola disponível</option>}
              {planning.accessibleSchools.map((s: any) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 block mb-1">
              Exercício (Ano)
            </label>
            <select
              value={planning.selectedYear}
              onChange={(e) => planning.setSelectedYear(Number(e.target.value))}
              className="w-full h-10 bg-black/40 border border-white/10 rounded-xl px-3 text-xs font-black text-white outline-none focus:border-primary font-mono"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <div className={user.schoolId ? 'lg:col-span-3' : 'lg:col-span-2'}>
            <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 block mb-1">
              Programa
            </label>
            <select
              value={planning.selectedProgramId}
              onChange={(e) => planning.setSelectedProgramId(e.target.value)}
              className="w-full h-10 bg-black/40 border border-white/10 rounded-xl px-3 text-xs font-bold text-white outline-none focus:border-primary"
            >
              <option value="">Todos os Programas</option>
              {planning.auxData.programs.map((p: any) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 block mb-1">
              Situação do Plano
            </label>
            <select
              value={planning.plan?.status || 'Rascunho'}
              onChange={(e) => planning.updatePlanStatus(e.target.value as AnnualPlanStatus)}
              disabled={!canWrite || !planning.selectedSchoolId || planning.isSaving}
              className="w-full h-10 bg-black/40 border border-white/10 rounded-xl px-3 text-xs font-bold text-white outline-none focus:border-primary disabled:opacity-60"
            >
              <option value="Rascunho">Rascunho</option>
              <option value="Aprovado">Aprovado pelo Conselho</option>
              <option value="Encerrado">Encerrado</option>
            </select>
          </div>
        </div>
      </div>

      {/* Over-allocation / Over-budget Alert Banner */}
      {(planning.metrics.summary.overAllocatedProgramsCount > 0 || planning.metrics.summary.overBudgetRubricsCount > 0) && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-200">
          <span className="material-symbols-outlined text-amber-400 text-xl shrink-0 mt-0.5">warning</span>
          <div className="space-y-0.5">
            <p className="font-black uppercase tracking-wider text-amber-300">Alertas do Planejamento {planning.selectedYear}</p>
            <p className="text-amber-100/85">
              {planning.metrics.summary.overAllocatedProgramsCount > 0 && (
                <span>
                  <strong>{planning.metrics.summary.overAllocatedProgramsCount}</strong> programa(s)/natureza(s) possuem destinação acima do valor previsto.{' '}
                </span>
              )}
              {planning.metrics.summary.overBudgetRubricsCount > 0 && (
                <span>
                  <strong>{planning.metrics.summary.overBudgetRubricsCount}</strong> rubrica(s) já tiveram despesa real acima do valor planejado.
                </span>
              )}
            </p>
          </div>
        </div>
      )}

      {/* Summary KPI Cards */}
      <PlanningSummaryCards summary={planning.metrics.summary} year={planning.selectedYear} />

      {/* Main Content with 3 Tabs */}
      <div className="bg-[#0f172a] border border-white/10 rounded-3xl shadow-xl overflow-hidden">
        <div className="px-4 md:px-6 pt-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-black/20">
          <div className="flex flex-wrap gap-1.5 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab('revenues')}
              className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-2 transition-all ${
                activeTab === 'revenues'
                  ? 'bg-primary text-white shadow-lg shadow-primary/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="material-symbols-outlined text-base">savings</span>
              Previsão de Receitas
              <span className="px-1.5 py-0.5 rounded-md bg-black/30 text-[10px] font-mono">
                {planning.metrics.programRows.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('items')}
              className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-2 transition-all ${
                activeTab === 'items'
                  ? 'bg-primary text-white shadow-lg shadow-primary/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="material-symbols-outlined text-base">checklist</span>
              Destinação / Itens
              <span className="px-1.5 py-0.5 rounded-md bg-black/30 text-[10px] font-mono">
                {planning.metrics.summary.activeItemsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('comparison')}
              className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-2 transition-all ${
                activeTab === 'comparison'
                  ? 'bg-primary text-white shadow-lg shadow-primary/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="material-symbols-outlined text-base">analytics</span>
              Previsto × Realizado
              <span className="px-1.5 py-0.5 rounded-md bg-black/30 text-[10px] font-mono">
                {planning.metrics.rubricComparisons.length}
              </span>
            </button>
          </div>
        </div>

        {planning.isLoading ? (
          <div className="p-16 flex flex-col items-center justify-center gap-3 text-slate-400">
            <span className="material-symbols-outlined text-4xl animate-spin text-primary">sync</span>
            <span className="text-xs font-bold uppercase tracking-widest">Carregando planejamento...</span>
          </div>
        ) : activeTab === 'revenues' ? (
          /* TAB 1: Previsão de Receitas por Programa e Natureza */
          <div className="p-4 md:p-6">
            {planning.metrics.programRows.length === 0 ? (
              <div className="py-14 text-center space-y-3">
                <span className="material-symbols-outlined text-5xl text-slate-600">savings</span>
                <p className="text-sm font-bold text-slate-300">
                  Nenhuma previsão de receita ou saldo encontrado para {planning.selectedYear}.
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Cadastre quanto a escola estima receber em cada programa (Custeio/Capital) ou copie o planejamento do ano anterior.
                </p>
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => openNewRevenue(null)}
                    className="mt-2 px-4 py-2.5 rounded-xl bg-primary text-white text-xs font-black uppercase tracking-wider"
                  >
                    + Adicionar Previsão de Crédito
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] font-black uppercase tracking-widest text-slate-400 bg-black/20">
                      <th className="py-3 px-4">Programa / Natureza</th>
                      <th className="py-3 px-3 text-right">Reprogramado</th>
                      <th className="py-3 px-3 text-right">Crédito Estimado</th>
                      <th className="py-3 px-3 text-right">Disponível Previsto</th>
                      <th className="py-3 px-3 text-right">Creditado Real</th>
                      <th className="py-3 px-3 text-right">Destinado</th>
                      <th className="py-3 px-3 text-right">Saldo Livre</th>
                      {canWrite && <th className="py-3 px-4 text-right">Ações</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs">
                    {planning.metrics.programRows.map((row) => (
                      <tr key={row.key} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-1">
                            <span className="font-black text-white uppercase">{row.programName}</span>
                            <div className="flex items-center gap-2">
                              <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md border ${
                                row.nature === 'Capital'
                                  ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/25'
                                  : 'bg-slate-500/15 text-slate-300 border-slate-500/25'
                              }`}>
                                {row.nature}
                              </span>
                              {row.revenueId && (
                                <span className="text-[10px] text-slate-500">
                                  {row.expectedInstallments} parcela(s)
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-slate-300">
                          {formatCurrency(row.reprogrammedOpening)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-bold text-cyan-300">
                          {formatCurrency(row.estimatedRevenue)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-black text-white">
                          {formatCurrency(row.totalPredictedAvailable)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono">
                          <div className="flex flex-col items-end">
                            <span className="font-bold text-emerald-400">
                              {formatCurrency(row.actualCredited)}
                            </span>
                            {row.actualYields > 0 && (
                              <span className="text-[10px] text-slate-500">
                                +{formatCurrency(row.actualYields)} rend.
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono">
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-bold text-slate-200">{formatCurrency(row.plannedAllocated)}</span>
                            <div className="w-20 h-1.5 bg-black/40 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${row.isOverAllocated ? 'bg-rose-500' : 'bg-primary'}`}
                                style={{ width: `${Math.min(100, row.allocationPct)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono">
                          <span className={`font-black ${row.isOverAllocated ? 'text-rose-400' : 'text-emerald-400'}`}>
                            {formatCurrency(row.freeToAllocate)}
                          </span>
                        </td>
                        {canWrite && (
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openNewItem({ programId: row.programId, nature: row.nature })}
                                title="Destinar novo item neste programa e natureza"
                                className="px-2.5 py-1.5 rounded-lg bg-primary/15 hover:bg-primary text-primary hover:text-white text-[10px] font-black uppercase tracking-wider transition-all"
                              >
                                + Destinar
                              </button>
                              <button
                                type="button"
                                onClick={() => openNewRevenue(row)}
                                title="Editar valor estimado de crédito"
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-all"
                              >
                                <span className="material-symbols-outlined text-base">edit</span>
                              </button>
                              {canDelete && row.revenueId && (
                                <button
                                  type="button"
                                  onClick={() => planning.deleteRevenue(row.revenueId!, `${row.programName} (${row.nature})`)}
                                  title="Remover previsão"
                                  className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white transition-all"
                                >
                                  <span className="material-symbols-outlined text-base">delete</span>
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : activeTab === 'items' ? (
          /* TAB 2: Destinação / Itens Planejados */
          <div className="p-4 md:p-6 space-y-4">
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-lg">search</span>
                <input
                  type="text"
                  placeholder="Buscar item planejado, rubrica ou programa..."
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  className="w-full h-10 bg-black/40 border border-white/10 rounded-xl pl-10 pr-4 text-xs text-white outline-none focus:border-primary"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <select
                  value={quarterFilter}
                  onChange={(e) => setQuarterFilter(e.target.value)}
                  className="h-10 bg-black/40 border border-white/10 rounded-xl px-3 text-xs font-bold text-white outline-none focus:border-primary"
                >
                  <option value="">Todos os Trimestres</option>
                  {(['Anual', '1º Trim', '2º Trim', '3º Trim', '4º Trim'] as PlanItemQuarter[]).map((q) => (
                    <option key={q} value={q}>{q}</option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-10 bg-black/40 border border-white/10 rounded-xl px-3 text-xs font-bold text-white outline-none focus:border-primary"
                >
                  <option value="active">Ativos (sem cancelados)</option>
                  <option value="all">Todos os Status</option>
                  <option value="Planejado">Planejado</option>
                  <option value="Em Execução">Em Execução</option>
                  <option value="Concluído">Concluído</option>
                  <option value="Cancelado">Cancelado</option>
                </select>
              </div>
            </div>

            {filteredItems.length === 0 ? (
              <div className="py-14 text-center space-y-3">
                <span className="material-symbols-outlined text-5xl text-slate-600">assignment_add</span>
                <p className="text-sm font-bold text-slate-300">
                  Nenhum item planejado encontrado com os filtros atuais.
                </p>
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => openNewItem()}
                    className="mt-2 px-4 py-2.5 rounded-xl bg-primary text-white text-xs font-black uppercase tracking-wider"
                  >
                    + Destinar Primeiro Item
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredItems.map((item) => (
                  <div
                    key={item.id}
                    className={`p-4 rounded-2xl border transition-all ${
                      item.status === 'Cancelado'
                        ? 'bg-black/20 border-white/5 opacity-60'
                        : item.isOverPlanned
                          ? 'bg-rose-950/15 border-rose-500/35'
                          : 'bg-white/[0.02] border-white/10 hover:border-white/20'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase border ${itemStatusBadge(item.status)}`}>
                            {item.status}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase border ${priorityBadge(item.priority)}`}>
                            {item.priority}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-white/5 text-slate-300 border border-white/10">
                            {item.target_quarter}
                          </span>
                          {item.contract_id && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                              <span className="material-symbols-outlined text-[11px]">history_edu</span>
                              Contrato
                            </span>
                          )}
                        </div>

                        <h3 className={`text-sm font-black uppercase tracking-tight ${item.status === 'Cancelado' ? 'line-through text-slate-500' : 'text-white'}`}>
                          {item.title}
                        </h3>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <span className="font-bold text-cyan-300">{item.programName}</span>
                          <span>•</span>
                          <span>{item.rubricName}</span>
                          <span>•</span>
                          <span className="uppercase font-bold text-slate-300">{item.nature}</span>
                          {item.category && (
                            <>
                              <span>•</span>
                              <span>{item.category}</span>
                            </>
                          )}
                        </div>

                        {item.notes && (
                          <p className="text-[11px] text-slate-500 italic">{item.notes}</p>
                        )}
                      </div>

                      {/* Financial Progress & Actions */}
                      <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-4 shrink-0">
                        <div className="min-w-[230px] bg-black/30 border border-white/5 rounded-xl p-3 space-y-1.5">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-slate-400">Destinado:</span>
                            <span className="font-black text-white font-mono">{formatCurrency(item.planned_amount)}</span>
                          </div>
                          <div className="flex justify-between text-[11px]">
                            <span className="text-slate-400">
                              Executado ({item.linkedEntriesCount} lanç.):
                            </span>
                            <span className={`font-bold font-mono ${item.isOverPlanned ? 'text-rose-400' : 'text-amber-300'}`}>
                              {formatCurrency(item.linkedExecuted)}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${item.isOverPlanned ? 'bg-rose-500' : 'bg-emerald-400'}`}
                              style={{ width: `${Math.min(100, item.itemExecutionPct)}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[10px]">
                            <span className="text-slate-500">Saldo do item:</span>
                            <span className={`font-black font-mono ${item.itemBalance < -0.05 ? 'text-rose-400' : 'text-emerald-400'}`}>
                              {formatCurrency(item.itemBalance)}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 justify-end">
                          {planning.entriesPermission.canCreate && item.status !== 'Cancelado' && (
                            <button
                              type="button"
                              onClick={() => handleGenerateEntryFromItem(item)}
                              title="Criar lançamento financeiro real já pré-preenchido e vinculado a este item"
                              className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/30 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all"
                            >
                              <span className="material-symbols-outlined text-sm">receipt_long</span>
                              Gerar Lançamento
                            </button>
                          )}

                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => openNewItem({ item })}
                              title="Editar item"
                              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-all"
                            >
                              <span className="material-symbols-outlined text-base">edit</span>
                            </button>
                          )}

                          {canSuspend && item.status !== 'Concluído' && item.status !== 'Cancelado' && (
                            <button
                              type="button"
                              onClick={() => planning.updateItemStatus(item, 'Concluído')}
                              title="Marcar item como Concluído"
                              className="p-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white transition-all"
                            >
                              <span className="material-symbols-outlined text-base">check_circle</span>
                            </button>
                          )}

                          {canSuspend && (
                            <button
                              type="button"
                              onClick={() => planning.updateItemStatus(item, item.status === 'Cancelado' ? 'Planejado' : 'Cancelado')}
                              title={item.status === 'Cancelado' ? 'Reativar item' : 'Cancelar item'}
                              className="p-2 rounded-xl bg-amber-500/10 hover:bg-amber-500 text-amber-400 hover:text-slate-950 transition-all"
                            >
                              <span className="material-symbols-outlined text-base">
                                {item.status === 'Cancelado' ? 'restore' : 'block'}
                              </span>
                            </button>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => planning.deleteItem(item)}
                              title="Excluir definitivamente (somente ADM)"
                              className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white transition-all"
                            >
                              <span className="material-symbols-outlined text-base">delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* TAB 3: Previsto × Realizado (Consolidado Automático por Programa + Rubrica + Natureza) */
          <div className="p-4 md:p-6 space-y-4">
            <div className="p-3.5 rounded-xl bg-cyan-500/5 border border-cyan-500/20 text-xs text-slate-300 flex items-center gap-2.5">
              <span className="material-symbols-outlined text-cyan-400 text-lg shrink-0">info</span>
              <span>
                Este comparativo consolida automaticamente <strong>todas as despesas reais do ano</strong> por <strong>Programa + Rubrica + Natureza</strong>, mesmo quando o lançamento não foi vinculado manualmente a um item específico.
              </span>
            </div>

            {planning.metrics.rubricComparisons.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <span className="material-symbols-outlined text-5xl text-slate-600">analytics</span>
                <p className="text-sm font-bold text-slate-300">
                  Sem dados planejados ou despesas realizadas em {planning.selectedYear}.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] font-black uppercase tracking-widest text-slate-400 bg-black/20">
                      <th className="py-3 px-4">Programa / Rubrica</th>
                      <th className="py-3 px-3 text-right">Planejado</th>
                      <th className="py-3 px-3 text-right">Executado Total</th>
                      <th className="py-3 px-3 text-right">Vinculado / Avulso</th>
                      <th className="py-3 px-3 text-right">Saldo (Prev − Real)</th>
                      <th className="py-3 px-4 text-right">% Execução</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs">
                    {planning.metrics.rubricComparisons.map((row) => (
                      <tr key={row.key} className={`hover:bg-white/[0.02] transition-colors ${row.isOverBudget ? 'bg-rose-950/15' : ''}`}>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-0.5">
                            <span className="font-black text-white uppercase">{row.rubricName}</span>
                            <div className="flex items-center gap-2 text-[10px] text-slate-400">
                              <span className="text-cyan-300 font-bold">{row.programName}</span>
                              <span>•</span>
                              <span className="uppercase">{row.nature}</span>
                              {row.itemsCount > 0 && (
                                <>
                                  <span>•</span>
                                  <span>{row.itemsCount} item(ns)</span>
                                </>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-bold text-white">
                          {formatCurrency(row.plannedTotal)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-black text-amber-300">
                          {formatCurrency(row.actualSpentTotal)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-[11px] text-slate-400">
                          <div>Vinc.: <span className="text-slate-200">{formatCurrency(row.linkedSpentTotal)}</span></div>
                          <div>Avulso: <span className="text-slate-400">{formatCurrency(row.unlinkedSpentTotal)}</span></div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono">
                          <span className={`font-black ${row.isOverBudget ? 'text-rose-400' : 'text-emerald-400'}`}>
                            {formatCurrency(row.variance)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex flex-col items-end gap-1">
                            <span className={`font-black font-mono ${row.isOverBudget ? 'text-rose-400' : 'text-slate-200'}`}>
                              {row.plannedTotal > 0 ? `${row.executionPct.toFixed(1)}%` : 'Sem previsão'}
                            </span>
                            <div className="w-20 h-1.5 bg-black/40 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${row.isOverBudget ? 'bg-rose-500' : 'bg-emerald-400'}`}
                                style={{ width: `${Math.min(100, row.executionPct)}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      <PlanningRevenueModal
        isOpen={revenueModalOpen}
        onClose={() => setRevenueModalOpen(false)}
        programs={planning.auxData.programs}
        initialRow={editingRevenueRow}
        year={planning.selectedYear}
        isSaving={planning.isSaving}
        onSave={planning.saveRevenue}
      />

      <PlanningItemModal
        isOpen={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        schoolId={planning.selectedSchoolId}
        year={planning.selectedYear}
        programs={planning.auxData.programs}
        rubrics={planning.auxData.rubrics}
        programRows={planning.metrics.programRows}
        initialItem={editingItem}
        defaultProgramId={itemDefaultProgramId}
        defaultNature={itemDefaultNature}
        isSaving={planning.isSaving}
        onSave={planning.saveItem}
      />
    </div>
  );
};

export default AnnualPlanning;
