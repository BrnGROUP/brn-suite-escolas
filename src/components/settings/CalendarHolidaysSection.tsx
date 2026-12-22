import React, { useMemo, useState } from 'react';
import { School, User } from '../../types';
import {
  CalendarHolidayRecord,
  getBuiltInHolidaysForYear,
  getDayCalendarEvents,
  HOLIDAY_CATEGORY_META,
  HolidayCategory,
  HolidayScope,
  SchoolDateContext,
  SUGGESTED_MUNICIPAL_HOLIDAYS_AL,
  toIsoDateLocal,
} from '../../lib/holidayCalendar';
import {
  SaveCalendarHolidayInput,
  useCalendarHolidayMutations,
  useCalendarHolidays,
} from '../../hooks/useCalendarHolidays';
import { useConfirm } from '../../context/ConfirmContext';
import { isSchoolOperational } from '../../lib/schoolStatus';

interface CalendarHolidaysSectionProps {
  user: User;
  schools: School[];
}

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const formatDateBR = (iso?: string | null): string => {
  if (!iso) return '—';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

const SCOPE_LABELS: Record<HolidayScope, string> = {
  global: 'Todas as Escolas (Global)',
  uf: 'Estado (UF)',
  city: 'Município',
  school: 'Escola Específica',
};

const CalendarHolidaysSection: React.FC<CalendarHolidaysSectionProps> = ({ user, schools }) => {
  const { confirm } = useConfirm();
  const { data: holidays = [], isLoading } = useCalendarHolidays(true);
  const mutations = useCalendarHolidayMutations(user.id);

  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0-11
  const [selectedIso, setSelectedIso] = useState(toIsoDateLocal(today));
  const [previewScope, setPreviewScope] = useState<'all' | string>('all'); // 'all' | 'city:...' | 'school:...'
  const [listTab, setListTab] = useState<'custom' | 'automatic'>('custom');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [date, setDate] = useState(toIsoDateLocal(today));
  const [endDate, setEndDate] = useState('');
  const [isRange, setIsRange] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [category, setCategory] = useState<HolidayCategory>('ponto_facultativo');
  const [scope, setScope] = useState<HolidayScope>('uf');
  const [uf, setUf] = useState('AL');
  const [city, setCity] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [notes, setNotes] = useState('');

  const operationalSchools = useMemo(
    () => schools.filter((s) => isSchoolOperational(s)),
    [schools]
  );

  const availableCities = useMemo(() => {
    const set = new Set<string>();
    schools.forEach((s) => {
      if (s.city && s.city.trim()) set.add(s.city.trim());
    });
    SUGGESTED_MUNICIPAL_HOLIDAYS_AL.forEach((h) => set.add(h.city));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [schools]);

  const registeredSchoolCities = useMemo(() => {
    const set = new Set<string>();
    schools.forEach((s) => {
      if (s.city && s.city.trim()) set.add(s.city.trim());
    });
    return Array.from(set);
  }, [schools]);

  const previewContext: SchoolDateContext = useMemo(() => {
    if (previewScope.startsWith('city:')) {
      return { uf: 'AL', city: previewScope.slice(5), schoolId: null };
    }
    if (previewScope.startsWith('school:')) {
      const sch = schools.find((s) => s.id === previewScope.slice(7));
      return { uf: sch?.uf || 'AL', city: sch?.city || null, schoolId: sch?.id || null };
    }
    return { uf: 'AL', city: null, schoolId: null };
  }, [previewScope, schools]);

  const schoolNameMap = useMemo(() => {
    const map = new Map<string, string>();
    schools.forEach((s) => map.set(s.id, s.name));
    return map;
  }, [schools]);

  // Built-in holidays for current viewYear (National + Mobile + State AL)
  const builtInHolidays = useMemo(() => getBuiltInHolidaysForYear(viewYear, 'AL'), [viewYear]);

  const disabledOverrideKeys = useMemo(
    () =>
      new Set(
        holidays
          .filter((h) => h.is_override_disable && h.override_key && h.active !== false)
          .map((h) => h.override_key as string)
      ),
    [holidays]
  );

  const customHolidays = useMemo(
    () => holidays.filter((h) => !h.is_override_disable),
    [holidays]
  );

  // Calendar grid cells for (viewYear, viewMonth)
  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1, 12, 0, 0);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0, 12, 0, 0).getDate();
    const startWeekday = firstDay.getDay(); // 0=Sun

    const cells: ({ iso: string; day: number; date: Date; isWeekend: boolean; events: ReturnType<typeof getDayCalendarEvents> } | null)[] = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);

    for (let day = 1; day <= daysInMonth; day++) {
      const dt = new Date(viewYear, viewMonth, day, 12, 0, 0);
      const iso = toIsoDateLocal(dt);
      const dow = dt.getDay();
      const events = getDayCalendarEvents(
        dt,
        previewScope === 'all' ? { uf: 'AL', city: null, schoolId: null } : previewContext,
        holidays,
        { includeDisabled: true }
      );

      // When viewing "all", also surface city/school custom events on the calendar grid so admin sees everything
      if (previewScope === 'all') {
        const seenIds = new Set(events.map((e) => e.id));
        customHolidays.forEach((rec) => {
          if (seenIds.has(rec.id)) return;
          if (rec.scope === 'global' || rec.scope === 'uf') return;
          const start = String(rec.date || '').slice(0, 10);
          const end = String(rec.end_date || rec.date || '').slice(0, 10);
          let match = false;
          if (!rec.is_recurring) {
            match = iso >= start && iso <= end;
          } else {
            const md = iso.slice(5, 10);
            const sMd = start.slice(5, 10);
            const eMd = end.slice(5, 10);
            match = sMd <= eMd ? (md >= sMd && md <= eMd) : (md >= sMd || md <= eMd);
          }
          if (match) {
            events.push({
              id: rec.id,
              name: rec.name,
              category: rec.category,
              scope: rec.scope,
              uf: rec.uf,
              city: rec.city,
              schoolId: rec.school_id,
              isBuiltIn: false,
              isRecurring: rec.is_recurring,
              isDisabled: rec.active === false,
              record: rec,
            });
          }
        });
      }

      cells.push({
        iso,
        day,
        date: dt,
        isWeekend: dow === 0 || dow === 6,
        events,
      });
    }
    return cells;
  }, [viewYear, viewMonth, previewScope, previewContext, holidays, customHolidays]);

  const selectedDayEvents = useMemo(() => {
    const cell = calendarCells.find((c) => c?.iso === selectedIso);
    if (cell) return cell.events;
    const parts = selectedIso.split('-').map(Number);
    if (parts.length !== 3) return [];
    const dt = new Date(parts[0]!, parts[1]! - 1, parts[2]!, 12, 0, 0);
    return getDayCalendarEvents(dt, previewContext, holidays, { includeDisabled: true });
  }, [calendarCells, selectedIso, previewContext, holidays]);

  const resetForm = (targetDate?: string) => {
    setEditingId(null);
    setName('');
    setDate(targetDate || selectedIso);
    setEndDate('');
    setIsRange(false);
    setIsRecurring(false);
    setCategory('ponto_facultativo');
    setScope('uf');
    setUf('AL');
    setCity(availableCities[0] || '');
    setSchoolId(operationalSchools[0]?.id || '');
    setNotes('');
  };

  const handleSelectCalendarDay = (iso: string) => {
    setSelectedIso(iso);
    if (!editingId) {
      setDate(iso);
    }
  };

  const handleEditRecord = (rec: CalendarHolidayRecord) => {
    setEditingId(rec.id);
    setName(rec.name);
    setDate(String(rec.date).slice(0, 10));
    setEndDate(rec.end_date ? String(rec.end_date).slice(0, 10) : '');
    setIsRange(Boolean(rec.end_date && rec.end_date !== rec.date));
    setIsRecurring(Boolean(rec.is_recurring));
    setCategory(rec.category);
    setScope(rec.scope);
    setUf(rec.uf || 'AL');
    setCity(rec.city || '');
    setSchoolId(rec.school_id || '');
    setNotes(rec.notes || '');
    const parts = String(rec.date).slice(0, 10).split('-').map(Number);
    if (parts.length === 3) {
      setViewYear(parts[0]!);
      setViewMonth(parts[1]! - 1);
      setSelectedIso(String(rec.date).slice(0, 10));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !date) return;
    if (scope === 'city' && !city.trim()) return;
    if (scope === 'school' && !schoolId) return;

    const payload: SaveCalendarHolidayInput = {
      id: editingId || undefined,
      name: name.trim(),
      date,
      end_date: isRange && endDate && endDate >= date ? endDate : null,
      is_recurring: isRecurring,
      category,
      scope,
      uf: scope === 'uf' || scope === 'city' ? uf : null,
      city: scope === 'city' ? city.trim() : null,
      school_id: scope === 'school' ? schoolId : null,
      notes: notes.trim() || null,
      active: true,
    };

    mutations.saveHoliday.mutate(payload, {
      onSuccess: () => resetForm(date),
    });
  };

  const handleDeleteRecord = async (rec: CalendarHolidayRecord) => {
    const ok = await confirm({
      title: 'Remover Data do Calendário',
      message: `Deseja remover "${rec.name}" (${formatDateBR(rec.date)}) do calendário? Essa data voltará a ser considerada dia útil (salvo se for final de semana ou feriado automático).`,
      isDestructive: true,
    });
    if (!ok) return;
    mutations.deleteHoliday.mutate(rec.id, {
      onSuccess: () => {
        if (editingId === rec.id) resetForm();
      },
    });
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const formatScopeTag = (rec: { scope: HolidayScope; uf?: string | null; city?: string | null; school_id?: string | null; schoolId?: string | null }) => {
    if (rec.scope === 'global') return 'Todas as Escolas';
    if (rec.scope === 'uf') return `Estado ${rec.uf || 'AL'}`;
    if (rec.scope === 'city') return rec.city || 'Município';
    const sid = rec.school_id || rec.schoolId;
    return sid ? (schoolNameMap.get(sid) || 'Escola') : 'Escola';
  };

  const pendingMunicipalSuggestions = useMemo(() => {
    const existingFp = new Set(
      customHolidays
        .filter((r) => r.scope === 'city')
        .map((r) => `${(r.city || '').trim().toUpperCase()}::${String(r.date).slice(5, 10)}`)
    );
    const cityFilterSet = registeredSchoolCities.length > 0
      ? new Set(registeredSchoolCities.map((c) => c.trim().toUpperCase()))
      : null;

    return SUGGESTED_MUNICIPAL_HOLIDAYS_AL.filter((item) => {
      if (cityFilterSet && !cityFilterSet.has(item.city.trim().toUpperCase())) return false;
      return !existingFp.has(`${item.city.trim().toUpperCase()}::${item.mmdd}`);
    }).length;
  }, [customHolidays, registeredSchoolCities]);

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-white/10 pb-5">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/25 text-amber-400 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-2xl">event_busy</span>
          </div>
          <div>
            <h2 className="text-xl font-black text-white tracking-tight">Calendário Escolar & Feriados</h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Feriados <strong>Nacionais (fixos + móveis)</strong> e <strong>Estaduais de Alagoas</strong> já são bloqueados automaticamente.
              Adicione aqui feriados municipais, pontos facultativos do Estado ou recessos — o sistema pula essas datas ao gerar <strong>Ata, Consolidação, Ordem e Cotações</strong>.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            mutations.importSuggestedMunicipals.mutate({
              existingRecords: holidays,
              citiesFilter: registeredSchoolCities.length > 0 ? registeredSchoolCities : undefined,
            })
          }
          disabled={mutations.importSuggestedMunicipals.isPending}
          className="px-4 py-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-slate-950 border border-cyan-500/30 text-[11px] font-black uppercase tracking-wider flex items-center gap-2 transition-all shrink-0 self-start"
          title="Importa emancipações políticas e padroeiros sugeridos para os municípios das escolas cadastradas em Alagoas"
        >
          <span className="material-symbols-outlined text-base">auto_awesome</span>
          {mutations.importSuggestedMunicipals.isPending
            ? 'Importando...'
            : pendingMunicipalSuggestions > 0
              ? `Importar Municipais AL (${pendingMunicipalSuggestions})`
              : 'Municipais AL Importados'}
        </button>
      </div>

      {/* Preview Scope + Legend */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-2xl bg-[#0f172a] border border-white/10">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Simular visualização:</span>
          <select
            aria-label="Filtrar visualização do calendário"
            value={previewScope}
            onChange={(e) => setPreviewScope(e.target.value)}
            className="h-9 bg-[#1c2936] text-white text-xs font-bold px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
          >
            <option value="all">Visão Geral (Todos os Eventos)</option>
            <optgroup label="Por Município (AL)">
              {availableCities.map((c) => (
                <option key={c} value={`city:${c}`}>Município: {c}</option>
              ))}
            </optgroup>
            <optgroup label="Por Escola">
              {operationalSchools.map((s) => (
                <option key={s.id} value={`school:${s.id}`}>Escola: {s.name}</option>
              ))}
            </optgroup>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(Object.keys(HOLIDAY_CATEGORY_META) as HolidayCategory[]).map((cat) => (
            <span key={cat} className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-300">
              <span className={`w-2.5 h-2.5 rounded-full ${HOLIDAY_CATEGORY_META[cat].dotClass}`} />
              {HOLIDAY_CATEGORY_META[cat].shortLabel}
            </span>
          ))}
        </div>
      </div>

      {/* Interactive Calendar + Right Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Month Calendar */}
        <div className="xl:col-span-7 bg-[#0f172a] border border-white/10 rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
                aria-label="Mês anterior"
              >
                <span className="material-symbols-outlined text-lg">chevron_left</span>
              </button>
              <div className="min-w-[165px] text-center">
                <span className="text-base font-black text-white uppercase tracking-tight">
                  {MONTH_NAMES[viewMonth]} {viewYear}
                </span>
              </div>
              <button
                type="button"
                onClick={handleNextMonth}
                className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
                aria-label="Próximo mês"
              >
                <span className="material-symbols-outlined text-lg">chevron_right</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {[today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1].map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setViewYear(yr)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black transition-all ${
                    viewYear === yr
                      ? 'bg-primary text-white'
                      : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {yr}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setViewYear(now.getFullYear());
                  setViewMonth(now.getMonth());
                  handleSelectCalendarDay(toIsoDateLocal(now));
                }}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white/5 text-slate-300 hover:bg-white/10"
              >
                Hoje
              </button>
            </div>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAYS.map((wd, idx) => (
              <div
                key={wd}
                className={`text-[10px] font-black uppercase tracking-widest py-1 ${
                  idx === 0 || idx === 6 ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Days grid */}
          {isLoading ? (
            <div className="py-16 text-center text-slate-400 text-xs">Carregando calendário...</div>
          ) : (
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} className="h-16 rounded-xl" />;
                const activeEvents = cell.events.filter((e) => !e.isDisabled);
                const isSelected = cell.iso === selectedIso;
                const isToday = cell.iso === toIsoDateLocal(today);
                const hasBlocked = activeEvents.length > 0;
                const primaryCat = activeEvents[0]?.category;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleSelectCalendarDay(cell.iso)}
                    title={
                      activeEvents.length > 0
                        ? activeEvents.map((e) => e.name).join(' • ')
                        : cell.isWeekend
                          ? 'Final de semana (bloqueado automaticamente)'
                          : 'Dia útil (clique para adicionar feriado ou ponto facultativo)'
                    }
                    className={`h-16 p-1.5 rounded-xl border text-left flex flex-col justify-between transition-all relative ${
                      isSelected
                        ? 'border-primary ring-2 ring-primary/30 bg-primary/15'
                        : hasBlocked && primaryCat
                          ? `${HOLIDAY_CATEGORY_META[primaryCat].badgeClass} hover:brightness-110`
                          : cell.isWeekend
                            ? 'bg-black/30 border-white/5 text-slate-600 hover:border-white/15'
                            : 'bg-white/[0.02] border-white/5 text-slate-200 hover:bg-white/[0.06] hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-xs font-black ${
                          isToday
                            ? 'px-1.5 py-0.5 rounded-md bg-primary text-white'
                            : cell.isWeekend && !hasBlocked
                              ? 'text-slate-600'
                              : 'text-white'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {activeEvents.length > 0 && (
                        <div className="flex items-center gap-0.5">
                          {activeEvents.slice(0, 3).map((ev) => (
                            <span
                              key={ev.id}
                              className={`w-2 h-2 rounded-full ${HOLIDAY_CATEGORY_META[ev.category].dotClass}`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    {activeEvents.length > 0 ? (
                      <span className="text-[9px] font-bold leading-tight line-clamp-2 opacity-90">
                        {activeEvents[0]?.name}
                      </span>
                    ) : cell.isWeekend ? (
                      <span className="text-[8px] uppercase font-bold text-slate-600">FDS</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}

          {/* Selected Day Details */}
          <div className="pt-3 border-t border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Dia selecionado: <strong className="text-white">{formatDateBR(selectedIso)}</strong>
              </span>
              <span className="text-[10px] text-slate-500">
                Clique em qualquer dia acima para bloquear ou editar
              </span>
            </div>

            {selectedDayEvents.length === 0 ? (
              <p className="text-xs text-slate-500 italic">
                Nenhum feriado ou ponto facultativo cadastrado neste dia. Use o formulário ao lado para restringir esta data.
              </p>
            ) : (
              <div className="space-y-1.5">
                {selectedDayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${
                      ev.isDisabled
                        ? 'bg-white/[0.02] border-white/5 opacity-55'
                        : HOLIDAY_CATEGORY_META[ev.category].badgeClass
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className={`font-bold truncate ${ev.isDisabled ? 'line-through' : ''}`}>
                        {ev.name}
                      </div>
                      <div className="text-[10px] opacity-80 flex items-center gap-2 flex-wrap">
                        <span>{HOLIDAY_CATEGORY_META[ev.category].label}</span>
                        <span>•</span>
                        <span>{formatScopeTag(ev)}</span>
                        {ev.isBuiltIn && <span>• Automático</span>}
                        {ev.isRecurring && <span>• Repete todo ano</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {ev.isBuiltIn && ev.overrideKey ? (
                        <button
                          type="button"
                          onClick={() => {
                            const matched = builtInHolidays.find((b) => b.overrideKey === ev.overrideKey);
                            if (matched) {
                              mutations.toggleBuiltInHoliday.mutate({
                                holiday: matched,
                                currentlyDisabled: ev.isDisabled,
                              });
                            }
                          }}
                          className="px-2 py-1 rounded-lg bg-black/30 hover:bg-black/50 text-[10px] font-black uppercase"
                        >
                          {ev.isDisabled ? 'Reativar' : 'Desativar'}
                        </button>
                      ) : ev.record ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleEditRecord(ev.record!)}
                            className="p-1.5 rounded-lg bg-black/30 hover:bg-black/50"
                            title="Editar"
                          >
                            <span className="material-symbols-outlined text-sm">edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRecord(ev.record!)}
                            className="p-1.5 rounded-lg bg-black/30 hover:bg-rose-600/80 text-rose-200"
                            title="Excluir"
                          >
                            <span className="material-symbols-outlined text-sm">delete</span>
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Quick Add / Edit Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 bg-[#0f172a] border border-white/10 rounded-3xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h3 className="text-xs font-black uppercase tracking-widest text-white flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-lg">
                {editingId ? 'edit_calendar' : 'add_circle'}
              </span>
              {editingId ? 'Editar Data Bloqueada' : 'Adicionar Dia / Período'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={() => resetForm()}
                className="text-[10px] font-black uppercase text-slate-400 hover:text-white"
              >
                Cancelar Edição
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Nome / Motivo *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Ponto Facultativo - Decreto Estadual nº ..."
              className="w-full h-10 bg-[#1c2936] text-white text-xs px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Tipo de Bloqueio
              </label>
              <select
                value={category}
                onChange={(e) => {
                  const nextCat = e.target.value as HolidayCategory;
                  setCategory(nextCat);
                  if (nextCat === 'municipal') setScope('city');
                  else if (nextCat === 'estadual') { setScope('uf'); setUf('AL'); }
                  else if (nextCat === 'nacional') setScope('global');
                }}
                className="w-full h-10 bg-[#1c2936] text-white text-xs px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
              >
                <option value="ponto_facultativo">Ponto Facultativo</option>
                <option value="municipal">Feriado Municipal</option>
                <option value="estadual">Feriado Estadual</option>
                <option value="recesso">Recesso / Férias</option>
                <option value="nacional">Feriado Nacional</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Abrangência
              </label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as HolidayScope)}
                className="w-full h-10 bg-[#1c2936] text-white text-xs px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
              >
                <option value="global">{SCOPE_LABELS.global}</option>
                <option value="uf">{SCOPE_LABELS.uf}</option>
                <option value="city">{SCOPE_LABELS.city}</option>
                <option value="school">{SCOPE_LABELS.school}</option>
              </select>
            </div>
          </div>

          {scope === 'uf' && (
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Estado (UF)
              </label>
              <input
                type="text"
                maxLength={2}
                value={uf}
                onChange={(e) => setUf(e.target.value.toUpperCase())}
                className="w-24 h-10 bg-[#1c2936] text-white text-xs font-bold uppercase px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
              />
            </div>
          )}

          {scope === 'city' && (
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Município *
              </label>
              <input
                list="calendar_cities_list"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                placeholder="Selecione ou digite o município..."
                className="w-full h-10 bg-[#1c2936] text-white text-xs px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
              />
              <datalist id="calendar_cities_list">
                {availableCities.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          )}

          {scope === 'school' && (
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Escola *
              </label>
              <select
                required
                value={schoolId}
                onChange={(e) => setSchoolId(e.target.value)}
                className="w-full h-10 bg-[#1c2936] text-white text-xs px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
              >
                <option value="">Selecione a escola...</option>
                {operationalSchools.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                {isRange ? 'Data Início *' : 'Data *'}
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setSelectedIso(e.target.value);
                }}
                className="w-full h-10 bg-[#1c2936] text-white text-xs px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
              />
            </div>

            {isRange && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Data Fim (inclusa) *
                </label>
                <input
                  type="date"
                  required={isRange}
                  min={date}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full h-10 bg-[#1c2936] text-white text-xs px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
                />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isRange}
                onChange={(e) => {
                  setIsRange(e.target.checked);
                  if (!e.target.checked) setEndDate('');
                }}
                className="rounded border-slate-600 text-primary"
              />
              <span>Período de vários dias (ex.: recesso escolar ou férias)</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="rounded border-slate-600 text-primary"
              />
              <span>Repete todo ano na mesma data (ideal para feriados fixos municipais)</span>
            </label>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Observação / Decreto (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Decreto Estadual nº 101.234/2026"
              className="w-full h-10 bg-[#1c2936] text-white text-xs px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
            />
          </div>

          <button
            type="submit"
            disabled={mutations.saveHoliday.isPending}
            className="w-full h-11 rounded-2xl bg-primary hover:bg-primary-hover text-white text-xs font-black uppercase tracking-widest shadow-lg shadow-primary/20 transition-all flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-lg">
              {editingId ? 'save' : 'event_busy'}
            </span>
            {mutations.saveHoliday.isPending
              ? 'Salvando...'
              : editingId
                ? 'Salvar Alterações'
                : 'Bloquear Data no Calendário'}
          </button>
        </form>
      </div>

      {/* Bottom List: Custom vs Automatic Built-in Holidays */}
      <div className="bg-[#0f172a] border border-white/10 rounded-3xl overflow-hidden">
        <div className="px-5 pt-4 pb-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-black/20">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setListTab('custom')}
              className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${
                listTab === 'custom'
                  ? 'bg-primary text-white'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              Cadastrados / Municipais / Pontos Fac. ({customHolidays.length})
            </button>
            <button
              type="button"
              onClick={() => setListTab('automatic')}
              className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${
                listTab === 'automatic'
                  ? 'bg-primary text-white'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              Automáticos {viewYear} (Nacionais, Móveis & AL — {builtInHolidays.length})
            </button>
          </div>
        </div>

        <div className="p-5">
          {listTab === 'custom' ? (
            customHolidays.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <span className="material-symbols-outlined text-4xl text-slate-600">calendar_month</span>
                <p className="text-sm font-bold text-slate-300">
                  Nenhuma data personalizada cadastrada ainda.
                </p>
                <p className="text-xs text-slate-500">
                  Use o formulário acima para registrar pontos facultativos ou clique em <strong>Importar Municipais AL</strong>.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {customHolidays.map((rec) => {
                  const meta = HOLIDAY_CATEGORY_META[rec.category];
                  return (
                    <div
                      key={rec.id}
                      className={`p-3.5 rounded-2xl border flex items-start justify-between gap-3 transition-all ${
                        rec.active
                          ? 'bg-white/[0.02] border-white/10'
                          : 'bg-black/20 border-white/5 opacity-55'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-md border text-[9px] font-black uppercase ${meta.badgeClass}`}>
                            {meta.shortLabel}
                          </span>
                          <span className="text-xs font-mono font-bold text-white">
                            {formatDateBR(rec.date)}
                            {rec.end_date && rec.end_date !== rec.date ? ` até ${formatDateBR(rec.end_date)}` : ''}
                          </span>
                          {rec.is_recurring && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/5 text-slate-300 font-bold uppercase">
                              Anual
                            </span>
                          )}
                        </div>
                        <p className={`text-xs font-bold text-white truncate ${!rec.active ? 'line-through text-slate-400' : ''}`}>
                          {rec.name}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          Abrangência: <strong className="text-slate-300">{formatScopeTag(rec)}</strong>
                          {rec.notes ? ` • ${rec.notes}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => mutations.toggleHolidayActive.mutate({ id: rec.id, active: !rec.active })}
                          title={rec.active ? 'Desativar temporariamente' : 'Reativar'}
                          className={`p-1.5 rounded-lg border text-xs transition-colors ${
                            rec.active
                              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20'
                              : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          <span className="material-symbols-outlined text-base">
                            {rec.active ? 'toggle_on' : 'toggle_off'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditRecord(rec)}
                          title="Editar"
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white"
                        >
                          <span className="material-symbols-outlined text-base">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(rec)}
                          title="Excluir"
                          className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white"
                        >
                          <span className="material-symbols-outlined text-base">delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                Estes feriados são calculados automaticamente para <strong>{viewYear}</strong>. Se o Estado transferir um feriado para outra data, basta desativar o original aqui e cadastrar a nova data acima.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {builtInHolidays.map((h) => {
                  const isDisabled = disabledOverrideKeys.has(h.overrideKey);
                  const meta = HOLIDAY_CATEGORY_META[h.category];
                  return (
                    <div
                      key={h.overrideKey}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                        isDisabled
                          ? 'bg-black/25 border-white/5 opacity-55'
                          : 'bg-white/[0.02] border-white/10'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-md border text-[9px] font-black uppercase ${meta.badgeClass}`}>
                            {meta.shortLabel}
                          </span>
                          <span className="text-xs font-mono font-bold text-white">
                            {formatDateBR(h.date)}
                          </span>
                          {h.isMobile && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 font-bold uppercase">
                              Móvel
                            </span>
                          )}
                        </div>
                        <p className={`text-xs font-bold mt-1 truncate ${isDisabled ? 'line-through text-slate-400' : 'text-white'}`}>
                          {h.name}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          mutations.toggleBuiltInHoliday.mutate({
                            holiday: h,
                            currentlyDisabled: isDisabled,
                          })
                        }
                        className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase border transition-all shrink-0 ${
                          isDisabled
                            ? 'bg-white/5 border-white/10 text-slate-300 hover:bg-emerald-500/15 hover:text-emerald-300 hover:border-emerald-500/30'
                            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-rose-500/15 hover:text-rose-300 hover:border-rose-500/30'
                        }`}
                      >
                        {isDisabled ? 'Desativado' : 'Ativo'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CalendarHolidaysSection;
