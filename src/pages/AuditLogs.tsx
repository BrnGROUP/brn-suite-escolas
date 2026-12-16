import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabaseClient';
import { AuditLog, User, UserRole } from '../types';

const PAGE_SIZE = 50;

const ENTITY_LABELS: Record<string, string> = {
  entry: 'Lançamentos',
  accountability: 'Prestação de Contas',
  contract: 'Contratos',
  reprogrammed_balance: 'Saldos Reprogramados',
  reconciliation: 'Conciliação Bancária',
  closure: 'Fechamento Semestral',
  school: 'Escolas',
  supplier: 'Fornecedores',
  user: 'Usuários',
  permission: 'Permissões',
  settings: 'Configurações',
};

const ACTION_META: Record<string, { label: string; color: string; icon: string }> = {
  CREATE: { label: 'Criação', color: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', icon: 'add_circle' },
  UPDATE: { label: 'Edição', color: 'bg-sky-500/15 text-sky-300 border-sky-500/30', icon: 'edit' },
  SUSPEND: { label: 'Suspensão', color: 'bg-amber-500/15 text-amber-300 border-amber-500/30', icon: 'pause_circle' },
  REACTIVATE: { label: 'Reativação', color: 'bg-teal-500/15 text-teal-300 border-teal-500/30', icon: 'play_circle' },
  DELETE: { label: 'Exclusão', color: 'bg-rose-500/15 text-rose-300 border-rose-500/30', icon: 'delete_forever' },
  DELETE_LOCKED: { label: 'Exclusão (Travado)', color: 'bg-rose-500/20 text-rose-200 border-rose-500/40', icon: 'warning' },
  BULK_DELETE: { label: 'Exclusão em Lote', color: 'bg-rose-500/15 text-rose-300 border-rose-500/30', icon: 'delete_sweep' },
  BULK_DELETE_LOCKED: { label: 'Excl. Lote (Travado)', color: 'bg-rose-500/20 text-rose-200 border-rose-500/40', icon: 'warning' },
  CONCILIATE: { label: 'Conciliação', color: 'bg-blue-500/15 text-blue-300 border-blue-500/30', icon: 'verified' },
  RECONCILE: { label: 'Conciliação', color: 'bg-blue-500/15 text-blue-300 border-blue-500/30', icon: 'verified' },
  UNRECONCILE: { label: 'Desconciliação', color: 'bg-orange-500/15 text-orange-300 border-orange-500/30', icon: 'link_off' },
  CLOSE_SEMESTER: { label: 'Fechamento', color: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30', icon: 'event_repeat' },
  REOPEN_SEMESTER: { label: 'Reabertura', color: 'bg-amber-500/15 text-amber-300 border-amber-500/30', icon: 'lock_open' },
  ADMIN_OVERRIDE_CLOSURE: { label: 'Fechamento Forçado', color: 'bg-rose-500/20 text-rose-200 border-rose-500/40', icon: 'gpp_maybe' },
  APPROVE_USER: { label: 'Aprovação Usuário', color: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', icon: 'how_to_reg' },
  UPDATE_ROLE_PERMISSION: { label: 'Permissão (Cargo)', color: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30', icon: 'admin_panel_settings' },
  UPDATE_USER_PERMISSION: { label: 'Permissão (Usuário)', color: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30', icon: 'person_check' },
  RESET_PERMISSIONS: { label: 'Reset Permissões', color: 'bg-amber-500/15 text-amber-300 border-amber-500/30', icon: 'restart_alt' },
};

const formatDiffValue = (val: any): string => {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Sim' : 'Não';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
};

const AuditLogs: React.FC<{ user: User }> = ({ user }) => {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const isAdmin = user.role === UserRole.ADMIN;

  const { data: schools = [] } = useQuery({
    queryKey: ['audit_schools'],
    queryFn: async () => {
      const { data } = await supabase.from('schools').select('id, name').order('name');
      return data || [];
    },
    enabled: isAdmin,
    staleTime: 1000 * 60 * 15,
  });

  const { data: logsResult, isLoading, refetch } = useQuery({
    queryKey: ['audit_logs_page', page, entityFilter, actionFilter, schoolFilter, startDate, endDate, search.trim()],
    queryFn: async () => {
      let query = supabase
        .from('audit_logs')
        .select('*', { count: 'exact' })
        .order('timestamp', { ascending: false });

      if (entityFilter) query = query.eq('entity_type', entityFilter);
      if (actionFilter) query = query.eq('action', actionFilter);
      if (schoolFilter) query = query.eq('school_id', schoolFilter);
      if (startDate) query = query.gte('timestamp', `${startDate}T00:00:00.000Z`);
      if (endDate) query = query.lte('timestamp', `${endDate}T23:59:59.999Z`);
      if (search.trim()) {
        const safe = search.trim().replace(/[%_]/g, '');
        query = query.or(`user_name.ilike.%${safe}%,summary.ilike.%${safe}%,details.ilike.%${safe}%,action.ilike.%${safe}%`);
      }

      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, error, count } = await query.range(from, to);
      if (error) throw error;
      return { rows: (data || []) as AuditLog[], total: count || 0 };
    },
    enabled: isAdmin,
  });

  const rows = logsResult?.rows || [];
  const totalCount = logsResult?.total || 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const schoolMap = useMemo(() => {
    const map = new Map<string, string>();
    schools.forEach((s: any) => map.set(s.id, s.name));
    return map;
  }, [schools]);

  const pageStats = useMemo(() => {
    let suspensions = 0;
    let deletions = 0;
    let permissionChanges = 0;
    rows.forEach((r) => {
      if (r.action === 'SUSPEND' || r.action === 'REACTIVATE') suspensions += 1;
      if (r.action?.includes('DELETE')) deletions += 1;
      if (r.entity_type === 'permission' || r.entity_type === 'user') permissionChanges += 1;
    });
    return { suspensions, deletions, permissionChanges };
  }, [rows]);

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-slate-500 gap-3">
        <span className="material-symbols-outlined text-6xl opacity-20">shield_lock</span>
        <p className="text-xl font-black text-white">Acesso Exclusivo do Administrador</p>
        <p className="text-sm text-slate-400">Somente administradores podem visualizar o Histórico Geral de Auditoria.</p>
      </div>
    );
  }

  const handleExportCSV = () => {
    const header = ['Data/Hora', 'Usuario', 'Cargo', 'Acao', 'Modulo', 'Escola', 'Resumo', 'Detalhes'];
    const lines = rows.map((r) => {
      const dt = r.timestamp ? new Date(r.timestamp).toLocaleString('pt-BR') : '';
      const sch = r.school_id ? (schoolMap.get(r.school_id) || '') : '';
      const cols = [
        dt,
        r.user_name || '',
        r.user_role || '',
        ACTION_META[r.action]?.label || r.action,
        ENTITY_LABELS[r.entity_type || ''] || (r.entry_id ? 'Lançamentos' : 'Geral'),
        sch,
        r.summary || '',
        r.details || '',
      ];
      return cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';');
    });
    const csv = '\uFEFF' + [header.join(';'), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auditoria_geral_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setSearch('');
    setEntityFilter('');
    setActionFilter('');
    setSchoolFilter('');
    setStartDate('');
    setEndDate('');
    setPage(0);
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6 pb-24 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-primary/15 border border-primary/25 text-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-2xl">manage_search</span>
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">Auditoria Geral</h1>
            <p className="text-xs md:text-sm text-slate-400">
              Registro imutável de todas as alterações, suspensões, exclusões e mudanças de permissões no sistema.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            className="h-11 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all"
          >
            <span className="material-symbols-outlined text-[18px]">refresh</span>
            Atualizar
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={rows.length === 0}
            className="h-11 px-4 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-40 text-white text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-primary/20 transition-all"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            Exportar CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-surface-dark border border-white/5">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Registros Encontrados</span>
          <p className="text-2xl font-black text-white mt-1 tabular-nums">{totalCount}</p>
        </div>
        <div className="p-4 rounded-2xl bg-surface-dark border border-amber-500/20">
          <span className="text-[10px] font-black uppercase tracking-widest text-amber-400/80">Suspensões (Página)</span>
          <p className="text-2xl font-black text-amber-400 mt-1 tabular-nums">{pageStats.suspensions}</p>
        </div>
        <div className="p-4 rounded-2xl bg-surface-dark border border-rose-500/20">
          <span className="text-[10px] font-black uppercase tracking-widest text-rose-400/80">Exclusões (Página)</span>
          <p className="text-2xl font-black text-rose-400 mt-1 tabular-nums">{pageStats.deletions}</p>
        </div>
        <div className="p-4 rounded-2xl bg-surface-dark border border-cyan-500/20">
          <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400/80">Usuários & Permissões</span>
          <p className="text-2xl font-black text-cyan-400 mt-1 tabular-nums">{pageStats.permissionChanges}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="p-4 md:p-5 rounded-2xl bg-surface-dark border border-white/5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            placeholder="Buscar usuário, resumo, detalhe..."
            aria-label="Buscar nos logs de auditoria"
            className="lg:col-span-2 h-11 bg-black/40 border border-white/10 rounded-xl px-4 text-xs text-white placeholder:text-slate-500 focus:border-primary outline-none"
          />
          <select
            aria-label="Filtrar por módulo"
            value={entityFilter}
            onChange={(e) => { setEntityFilter(e.target.value); setPage(0); }}
            className="h-11 bg-black/40 border border-white/10 rounded-xl px-3 text-xs text-white focus:border-primary outline-none"
          >
            <option value="">Todos os Módulos</option>
            {Object.entries(ENTITY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <select
            aria-label="Filtrar por ação"
            value={actionFilter}
            onChange={(e) => { setActionFilter(e.target.value); setPage(0); }}
            className="h-11 bg-black/40 border border-white/10 rounded-xl px-3 text-xs text-white focus:border-primary outline-none"
          >
            <option value="">Todas as Ações</option>
            {Object.entries(ACTION_META).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <select
            aria-label="Filtrar por escola"
            value={schoolFilter}
            onChange={(e) => { setSchoolFilter(e.target.value); setPage(0); }}
            className="h-11 bg-black/40 border border-white/10 rounded-xl px-3 text-xs text-white focus:border-primary outline-none"
          >
            <option value="">Todas as Escolas</option>
            {schools.map((s: any) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={resetFilters}
            className="h-11 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-[10px] font-black uppercase tracking-widest transition-all"
          >
            Limpar Filtros
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <div className="flex items-center gap-2">
            <label htmlFor="audit-start" className="text-[10px] font-black uppercase tracking-wider text-slate-500">De</label>
            <input
              id="audit-start"
              type="date"
              value={startDate}
              onChange={(e) => { setStartDate(e.target.value); setPage(0); }}
              className="h-9 bg-black/40 border border-white/10 rounded-lg px-3 text-xs text-white focus:border-primary outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="audit-end" className="text-[10px] font-black uppercase tracking-wider text-slate-500">Até</label>
            <input
              id="audit-end"
              type="date"
              value={endDate}
              onChange={(e) => { setEndDate(e.target.value); setPage(0); }}
              className="h-9 bg-black/40 border border-white/10 rounded-lg px-3 text-xs text-white focus:border-primary outline-none"
            />
          </div>
        </div>
      </div>

      {/* Logs Table */}
      <div className="rounded-2xl bg-surface-dark border border-white/5 overflow-hidden shadow-2xl">
        {isLoading ? (
          <div className="p-16 text-center text-slate-400 flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <span className="text-xs">Carregando histórico de auditoria...</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="p-16 text-center text-slate-500 space-y-2">
            <span className="material-symbols-outlined text-4xl opacity-30">history_toggle_off</span>
            <p className="text-sm font-bold">Nenhum registro de auditoria encontrado com os filtros aplicados.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[900px]">
              <thead className="bg-black/30 text-[10px] uppercase font-black tracking-widest text-slate-500 border-b border-white/5">
                <tr>
                  <th className="p-4">Data / Hora</th>
                  <th className="p-4">Usuário</th>
                  <th className="p-4">Ação</th>
                  <th className="p-4">Módulo</th>
                  <th className="p-4">Descrição / Detalhes</th>
                  <th className="p-4 text-center">Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs">
                {rows.map((log) => {
                  const meta = ACTION_META[log.action] || {
                    label: log.action,
                    color: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
                    icon: 'info',
                  };
                  const entityLabel = ENTITY_LABELS[log.entity_type || ''] || (log.entry_id ? 'Lançamentos' : 'Sistema');
                  const schoolName = log.school_id ? schoolMap.get(log.school_id) : null;
                  const hasChanges = log.changes && typeof log.changes === 'object' && Object.keys(log.changes).length > 0;
                  const isExpanded = expandedId === log.id;

                  return (
                    <React.Fragment key={log.id}>
                      <tr className="hover:bg-white/[0.02] transition-colors">
                        <td className="p-4 whitespace-nowrap font-mono text-[11px] text-slate-300">
                          {log.timestamp ? new Date(log.timestamp).toLocaleString('pt-BR') : '—'}
                        </td>
                        <td className="p-4">
                          <div className="font-bold text-white">{log.user_name || 'Sistema'}</div>
                          {log.user_role && (
                            <span className="text-[10px] font-bold text-slate-500 uppercase">{log.user_role}</span>
                          )}
                        </td>
                        <td className="p-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border ${meta.color}`}>
                            <span className="material-symbols-outlined text-[13px]">{meta.icon}</span>
                            {meta.label}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="font-bold text-slate-300">{entityLabel}</div>
                          {schoolName && (
                            <div className="text-[10px] text-slate-500 truncate max-w-[180px]" title={schoolName}>
                              {schoolName}
                            </div>
                          )}
                        </td>
                        <td className="p-4 max-w-md">
                          <div className="text-slate-200 font-medium leading-relaxed">
                            {log.summary || log.details || '—'}
                          </div>
                          {log.summary && log.details && log.details !== log.summary && (
                            <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2" title={log.details}>
                              {log.details}
                            </div>
                          )}
                        </td>
                        <td className="p-4 text-center">
                          {hasChanges ? (
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : log.id)}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border transition-all ${
                                isExpanded
                                  ? 'bg-primary text-white border-primary'
                                  : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                              }`}
                            >
                              {isExpanded ? 'Ocultar' : `${Object.keys(log.changes).length} campo(s)`}
                            </button>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                      </tr>
                      {isExpanded && hasChanges && (
                        <tr className="bg-black/30">
                          <td colSpan={6} className="p-4">
                            <div className="rounded-xl border border-white/10 bg-[#0b1220] p-4 space-y-2">
                              <p className="text-[10px] font-black uppercase tracking-widest text-primary">
                                Campos Alterados (Antes → Depois)
                              </p>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {Object.entries(log.changes).map(([field, delta]: [string, any]) => (
                                  <div key={field} className="p-2.5 rounded-lg bg-white/[0.03] border border-white/5 text-[11px]">
                                    <span className="font-black uppercase text-slate-400 text-[10px] block mb-1">{field}</span>
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-300 line-through">
                                        {formatDiffValue(delta?.old)}
                                      </span>
                                      <span className="text-slate-500">→</span>
                                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 font-bold">
                                        {formatDiffValue(delta?.new)}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-white/5 flex items-center justify-between text-xs text-slate-400">
            <span>
              Página <strong className="text-white">{page + 1}</strong> de <strong className="text-white">{totalPages}</strong> ({totalCount} registros)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage(p => Math.max(0, p - 1))}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-40 text-white font-bold"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage(p => p + 1)}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-40 text-white font-bold"
              >
                Próxima
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AuditLogs;
