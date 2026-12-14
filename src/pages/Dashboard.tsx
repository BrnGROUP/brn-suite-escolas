
import React, { useMemo, useState } from 'react';
import { User, UserRole } from '../types';
import { usePermissions, useAccessibleSchools } from '../hooks/usePermissions';
import { useDashboard } from '../hooks/useDashboard';
import Button from '../components/common/Button';
import DashboardStats from '../components/financial/DashboardStats';
import DashboardCharts from '../components/financial/DashboardCharts';
import DashboardAlerts from '../components/financial/DashboardAlerts';
import {
  filterSchoolsByStatus,
  getSchoolStatus,
  SCHOOL_STATUS_FILTER_OPTIONS,
  SchoolStatusFilter
} from '../lib/schoolStatus';

const Dashboard: React.FC<{ user: User }> = ({ user }) => {
  const {
    isLoading: loading,
    auxData: availableOptions,
    stats,
    flowData,
    pieData,
    pieByProgram,
    programSummary,
    availableYears,
    alerts,
    filters, setFilters,
    showBroadcast, setShowBroadcast,
    selectedAlert, setSelectedAlert,
    broadcastForm, setBroadcastForm,
    refresh,
    sendBroadcast,
    isSendingBroadcast
  } = useDashboard(user);

  const accessibleSchools = useAccessibleSchools(user, availableOptions.schools);
  const selectableSchools = useMemo(
    () => filterSchoolsByStatus(accessibleSchools, filters.schoolStatus),
    [accessibleSchools, filters.schoolStatus]
  );
  const [showFilters, setShowFilters] = useState(false);

  const extraAdvancedCount = useMemo(() => {
    let count = 0;
    if (filters.schoolStatus !== 'ativa') count += 1;
    if (filters.rubric) count += 1;
    if (filters.nature) count += 1;
    if (filters.supplier) count += 1;
    return count;
  }, [filters]);

  const scrollToAlerts = () => {
    const el = document.getElementById('dashboard-alerts');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Filters Summary & Actions */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#111a22] p-3 rounded-2xl border border-white/10">
          {/* Inline Quick Filters (School, Program, Period) */}
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            {!user.schoolId && (
              <select
                id="dash_quick_school"
                title="Filtrar por Escola"
                aria-label="Filtrar por Escola"
                value={filters.schoolId}
                onChange={(e) => setFilters(prev => ({ ...prev, schoolId: e.target.value }))}
                className="h-9 bg-[#1c2936] text-white text-xs px-3 rounded-xl border border-white/10 outline-none focus:border-primary max-w-[230px] min-w-[160px] flex-1 sm:flex-none"
              >
                <option value="">
                  Todas as Escolas ({SCHOOL_STATUS_FILTER_OPTIONS.find(o => o.value === filters.schoolStatus)?.label})
                </option>
                {selectableSchools.map(s => {
                  const st = getSchoolStatus(s);
                  const suffix = st === 'isolada' ? ' [Isolada]' : st === 'inativa' ? ' [Inativa]' : '';
                  return (
                    <option key={s.id} value={s.id}>{s.name}{suffix}</option>
                  );
                })}
              </select>
            )}

            <select
              id="dash_quick_program"
              title="Filtrar por Programa"
              aria-label="Filtrar por Programa"
              value={filters.program}
              onChange={(e) => setFilters(prev => ({ ...prev, program: e.target.value, rubric: '' }))}
              className="h-9 bg-[#1c2936] text-white text-xs px-3 rounded-xl border border-white/10 outline-none focus:border-primary max-w-[200px] min-w-[140px]"
            >
              <option value="">Todos os Programas</option>
              {availableOptions.programs.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>

            <select
              id="dash_quick_period"
              title="Filtrar por Período"
              aria-label="Filtrar por Período"
              value={filters.period}
              onChange={(e) => setFilters(prev => ({ ...prev, period: e.target.value }))}
              className="h-9 bg-[#1c2936] text-white text-xs px-3 rounded-xl border border-white/10 outline-none focus:border-primary min-w-[135px]"
            >
              <option value="">Todo o Período</option>
              <option value="last_12m">Últimos 12 meses</option>
              {availableYears.map(y => (
                <option key={y} value={`year:${y}`}>Ano {y}</option>
              ))}
              {(availableOptions.periods || []).map((p: any, i: number) => (
                <option key={p.id || `p-${i}`} value={p.name}>{p.name}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all border inline-flex items-center gap-1.5 ${
                showFilters
                  ? 'bg-primary text-white border-primary shadow-lg shadow-primary/20'
                  : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
              }`}
            >
              <span className="material-symbols-outlined text-[16px] leading-none">
                {showFilters ? 'close' : 'tune'}
              </span>
              <span>{showFilters ? 'Fechar' : 'Mais Filtros'}</span>
              {!showFilters && extraAdvancedCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-primary text-white text-[10px] font-black leading-none">
                  {extraAdvancedCount}
                </span>
              )}
            </button>
          </div>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {user.role === UserRole.ADMIN && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowBroadcast(true)}
                icon="campaign"
                className="h-9 text-[10px] font-black uppercase tracking-widest"
              >
                <span className="hidden md:inline">Comunicado</span>
              </Button>
            )}
            {stats.pendencias > 0 && (
              <button
                type="button"
                onClick={scrollToAlerts}
                title="Ir para os alertas e pendências"
                className="h-9 flex items-center gap-1.5 px-3 bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/25 rounded-xl transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-orange-400 text-sm">priority_high</span>
                <span className="text-[10px] font-black text-orange-400 uppercase whitespace-nowrap">
                  {stats.pendencias} <span className="hidden sm:inline">Pendentes</span>
                </span>
              </button>
            )}
            <Button
              variant="primary"
              size="sm"
              onClick={() => refresh()}
              isLoading={loading}
              icon="refresh"
              className="h-9 px-3.5"
            >
              <span className="hidden md:inline">Atualizar</span>
            </Button>
          </div>
        </div>

        {/* Collapsible Extra Filters Area */}
        {showFilters && (
          <div className="bg-[#111a22] border border-surface-border rounded-2xl p-4 md:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end animate-in fade-in slide-in-from-top-4">
            {!user.schoolId && (
              <div className="flex flex-col gap-2 w-full">
                <label htmlFor="dash_status_filter" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Status das Escolas</label>
                <select
                  id="dash_status_filter"
                  title="Filtrar por Status das Escolas"
                  aria-label="Filtrar por Status das Escolas"
                  value={filters.schoolStatus}
                  onChange={(e) => setFilters(prev => ({ ...prev, schoolStatus: e.target.value as SchoolStatusFilter, schoolId: '' }))}
                  className="w-full bg-[#1c2936] text-white text-xs h-10 px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
                >
                  {SCHOOL_STATUS_FILTER_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-col gap-2 w-full">
              <label htmlFor="dash_rubric_filter" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Rubrica</label>
              <select
                id="dash_rubric_filter"
                title="Filtrar por Rubrica"
                aria-label="Filtrar por Rubrica"
                value={filters.rubric}
                onChange={(e) => setFilters(prev => ({ ...prev, rubric: e.target.value }))}
                className="w-full bg-[#1c2936] text-white text-xs h-10 px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
              >
                <option value="">Todas</option>
                <option value="none">Nenhuma / Natureza Direta</option>
                {availableOptions.rubrics
                  .filter(r => !filters.program || r.program_id === filters.program)
                  .filter(r => {
                    const activeSchool = user.schoolId || filters.schoolId;
                    return !activeSchool || !r.school_id || r.school_id === activeSchool;
                  })
                  .map(r => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
              </select>
            </div>

            <div className="flex flex-col gap-2 w-full">
              <label htmlFor="dash_nature_filter" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Natureza</label>
              <select
                id="dash_nature_filter"
                title="Filtrar por Natureza"
                aria-label="Filtrar por Natureza"
                value={filters.nature}
                onChange={(e) => setFilters(prev => ({ ...prev, nature: e.target.value }))}
                className="w-full bg-[#1c2936] text-white text-xs h-10 px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
              >
                <option value="">Todas</option>
                <option value="Custeio">Custeio</option>
                <option value="Capital">Capital</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                className="w-full h-10 text-xs rounded-xl"
                onClick={() => setFilters({ schoolId: user.schoolId || '', schoolStatus: 'ativa', program: '', rubric: '', nature: '', supplier: '', period: '' })}
              >
                Limpar Filtros
              </Button>
            </div>
          </div>
        )}
      </div>

      <DashboardStats stats={stats} loading={loading} />

      <DashboardCharts
        flowData={flowData}
        pieData={pieData}
        pieByProgram={pieByProgram}
        programSummary={programSummary}
        activeProgramId={filters.program}
        onSelectProgram={(programId) => setFilters(prev => ({ ...prev, program: programId, rubric: '' }))}
      />

      <div id="dashboard-alerts">
        <DashboardAlerts
          alerts={alerts}
          selectedAlert={selectedAlert}
          setSelectedAlert={setSelectedAlert}
        />
      </div>

      {/* Broadcast Modal */}
      {showBroadcast && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="w-full max-w-lg bg-[#0f172a] border border-white/10 rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
            <div className="p-6 border-b border-white/5 bg-primary/5 flex justify-between items-center text-primary">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined font-black">campaign</span>
                <h3 className="font-bold">Comunicado aos Usuários</h3>
              </div>
              <button onClick={() => setShowBroadcast(false)} className="text-slate-500 hover:text-white"><span className="material-symbols-outlined">close</span></button>
            </div>

            <div className="p-8 flex flex-col gap-6">
              <div className="flex flex-col gap-2">
                <label htmlFor="broadcast_target" className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Público Alvo</label>
                <select
                  id="broadcast_target"
                  title="Selecionar público alvo do comunicado"
                  aria-label="Selecionar público alvo do comunicado"
                  value={broadcastForm.targetRole}
                  onChange={e => setBroadcastForm({ ...broadcastForm, targetRole: e.target.value })}
                  className="bg-background-dark text-white border border-border-dark rounded-xl px-4 py-3 text-sm focus:border-primary outline-none"
                >
                  <option value="Todos">Todos os Usuários</option>
                  {Object.values(UserRole).map(role => <option key={role} value={role}>{role}</option>)}
                </select>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Título do Comunicado</label>
                <input
                  type="text"
                  value={broadcastForm.title}
                  onChange={e => setBroadcastForm({ ...broadcastForm, title: e.target.value.toUpperCase() })}
                  className="bg-background-dark text-white border border-border-dark rounded-xl px-4 py-3 text-sm focus:border-primary outline-none"
                  placeholder="ASSUNTO DA MENSAGEM"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Conteúdo da Mensagem</label>
                <textarea
                  rows={4}
                  value={broadcastForm.message}
                  onChange={e => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
                  className="bg-background-dark text-white border border-border-dark rounded-xl px-4 py-3 text-sm focus:border-primary outline-none resize-none"
                  placeholder="Escreva aqui as orientações ou avisos importantes..."
                />
              </div>

              <Button
                variant="primary"
                size="lg"
                onClick={() => sendBroadcast()}
                isLoading={isSendingBroadcast}
                icon="send"
              >
                Disparar Mensagem Agora
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
