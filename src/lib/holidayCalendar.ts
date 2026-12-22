export type HolidayCategory =
  | 'nacional'
  | 'estadual'
  | 'municipal'
  | 'ponto_facultativo'
  | 'recesso';

export type HolidayScope = 'global' | 'uf' | 'city' | 'school';

export interface CalendarHolidayRecord {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  end_date?: string | null; // YYYY-MM-DD (inclusive range)
  is_recurring: boolean;
  category: HolidayCategory;
  scope: HolidayScope;
  uf?: string | null;
  city?: string | null;
  school_id?: string | null;
  is_override_disable?: boolean;
  override_key?: string | null;
  active: boolean;
  notes?: string | null;
  created_by?: string | null;
  created_at?: string;
}

export interface BuiltInHoliday {
  overrideKey: string;
  name: string;
  date: string; // YYYY-MM-DD
  category: 'nacional' | 'estadual';
  scope: 'global' | 'uf';
  uf?: string;
  isMobile?: boolean;
}

export interface SchoolDateContext {
  uf?: string | null;
  city?: string | null;
  schoolId?: string | null;
}

export interface DayCalendarEvent {
  id: string;
  name: string;
  category: HolidayCategory;
  scope: HolidayScope;
  uf?: string | null;
  city?: string | null;
  schoolId?: string | null;
  isBuiltIn: boolean;
  isMobile?: boolean;
  isRecurring?: boolean;
  isDisabled: boolean;
  overrideKey?: string;
  record?: CalendarHolidayRecord;
}

export const HOLIDAY_CATEGORY_META: Record<
  HolidayCategory,
  { label: string; shortLabel: string; badgeClass: string; dotClass: string; icon: string }
> = {
  nacional: {
    label: 'Feriado Nacional',
    shortLabel: 'Nacional',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    dotClass: 'bg-sky-400',
    icon: 'flag',
  },
  estadual: {
    label: 'Feriado Estadual',
    shortLabel: 'Estadual',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    dotClass: 'bg-emerald-400',
    icon: 'location_city',
  },
  municipal: {
    label: 'Feriado Municipal',
    shortLabel: 'Municipal',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
    dotClass: 'bg-cyan-400',
    icon: 'holiday_village',
  },
  ponto_facultativo: {
    label: 'Ponto Facultativo',
    shortLabel: 'Ponto Fac.',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    dotClass: 'bg-amber-400',
    icon: 'event_busy',
  },
  recesso: {
    label: 'Recesso / Férias',
    shortLabel: 'Recesso',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    dotClass: 'bg-rose-400',
    icon: 'beach_access',
  },
};

export const normalizeGeoText = (raw?: string | null): string =>
  String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

export const toIsoDateLocal = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const addDays = (base: Date, delta: number): Date => {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 12, 0, 0);
  next.setDate(next.getDate() + delta);
  return next;
};

/**
 * Anonymous Gregorian algorithm (Meeus/Jones/Butcher) for Easter Sunday.
 */
export const calculateEasterDate = (year: number): Date => {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = March, 4 = April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day, 12, 0, 0);
};

const NATIONAL_FIXED_HOLIDAYS: { mmdd: string; slug: string; name: string }[] = [
  { mmdd: '01-01', slug: 'confraternizacao', name: 'Confraternização Universal' },
  { mmdd: '04-21', slug: 'tiradentes', name: 'Tiradentes' },
  { mmdd: '05-01', slug: 'trabalho', name: 'Dia Mundial do Trabalho' },
  { mmdd: '09-07', slug: 'independencia', name: 'Independência do Brasil' },
  { mmdd: '10-12', slug: 'aparecida', name: 'Nossa Senhora Aparecida' },
  { mmdd: '11-02', slug: 'finados', name: 'Finados' },
  { mmdd: '11-15', slug: 'republica', name: 'Proclamação da República' },
  { mmdd: '11-20', slug: 'consciencia_negra', name: 'Dia Nacional da Consciência Negra' },
  { mmdd: '12-25', slug: 'natal', name: 'Natal' },
];

const STATE_FIXED_HOLIDAYS: Record<string, { mmdd: string; slug: string; name: string }[]> = {
  AL: [
    { mmdd: '06-24', slug: 'sao_joao_al', name: 'São João (Feriado Estadual AL)' },
    { mmdd: '06-29', slug: 'sao_pedro_al', name: 'São Pedro (Feriado Estadual AL)' },
    { mmdd: '09-16', slug: 'emancipacao_al', name: 'Emancipação Política de Alagoas' },
    { mmdd: '11-30', slug: 'evangelico_al', name: 'Dia do Evangélico (Feriado Estadual AL)' },
  ],
  BA: [{ mmdd: '07-02', slug: 'independencia_ba', name: 'Independência da Bahia' }],
  CE: [
    { mmdd: '03-19', slug: 'sao_jose_ce', name: 'Dia de São José (CE)' },
    { mmdd: '03-25', slug: 'abolicao_ce', name: 'Data Magna do Ceará' },
  ],
  PB: [{ mmdd: '08-05', slug: 'fundacao_pb', name: 'Fundação da Paraíba' }],
  PE: [{ mmdd: '03-06', slug: 'data_magna_pe', name: 'Data Magna de Pernambuco' }],
  RN: [{ mmdd: '10-03', slug: 'martires_rn', name: 'Mártires de Cunhaú e Uruaçu (RN)' }],
  SE: [{ mmdd: '07-08', slug: 'emancipacao_se', name: 'Emancipação Política de Sergipe' }],
  SP: [{ mmdd: '07-09', slug: 'revolucao_sp', name: 'Revolução Constitucionalista (SP)' }],
  RJ: [{ mmdd: '04-23', slug: 'sao_jorge_rj', name: 'Dia de São Jorge (RJ)' }],
  MG: [{ mmdd: '04-21', slug: 'data_magna_mg', name: 'Data Magna de Minas Gerais' }],
};

export interface SuggestedMunicipalHoliday {
  uf: string;
  city: string;
  mmdd: string;
  name: string;
}

/**
 * Curated municipal holidays for Alagoas municipalities (importable on demand in Settings).
 */
export const SUGGESTED_MUNICIPAL_HOLIDAYS_AL: SuggestedMunicipalHoliday[] = [
  { uf: 'AL', city: 'União dos Palmares', mmdd: '07-22', name: 'Santa Maria Madalena (Padroeira)' },
  { uf: 'AL', city: 'União dos Palmares', mmdd: '10-13', name: 'Emancipação Política de União dos Palmares' },
  { uf: 'AL', city: 'Murici', mmdd: '05-16', name: 'Emancipação Política de Murici' },
  { uf: 'AL', city: 'Branquinha', mmdd: '05-18', name: 'Emancipação Política de Branquinha' },
  { uf: 'AL', city: 'Ibateguara', mmdd: '11-19', name: 'Emancipação Política de Ibateguara' },
  { uf: 'AL', city: 'Santana do Mundaú', mmdd: '06-14', name: 'Emancipação Política de Santana do Mundaú' },
  { uf: 'AL', city: 'Santana do Mundaú', mmdd: '07-26', name: "Sant'Ana (Padroeira)" },
  { uf: 'AL', city: 'São José da Laje', mmdd: '03-19', name: 'São José (Padroeiro)' },
  { uf: 'AL', city: 'São José da Laje', mmdd: '07-28', name: 'Emancipação Política de São José da Laje' },
  { uf: 'AL', city: 'Colônia Leopoldina', mmdd: '07-16', name: 'Emancipação Política de Colônia Leopoldina' },
  { uf: 'AL', city: 'Maceió', mmdd: '08-27', name: 'Nossa Senhora dos Prazeres (Padroeira)' },
  { uf: 'AL', city: 'Maceió', mmdd: '12-05', name: 'Aniversário de Maceió' },
  { uf: 'AL', city: 'Maceió', mmdd: '12-08', name: 'Nossa Senhora da Conceição' },
];

/**
 * Returns all built-in automatic holidays (national fixed + mobile + state for UF) for a given year.
 */
export const getBuiltInHolidaysForYear = (year: number, uf?: string | null): BuiltInHoliday[] => {
  const list: BuiltInHoliday[] = [];

  // 1. Fixed National
  NATIONAL_FIXED_HOLIDAYS.forEach((h) => {
    list.push({
      overrideKey: `auto:${year}:nacional:${h.slug}`,
      name: h.name,
      date: `${year}-${h.mmdd}`,
      category: 'nacional',
      scope: 'global',
      isMobile: false,
    });
  });

  // 2. Mobile National (Easter-based)
  const easter = calculateEasterDate(year);
  const mobileDefs: { delta: number; slug: string; name: string }[] = [
    { delta: -48, slug: 'carnaval_seg', name: 'Carnaval (Segunda-feira)' },
    { delta: -47, slug: 'carnaval_ter', name: 'Carnaval (Terça-feira)' },
    { delta: -2, slug: 'sexta_santa', name: 'Sexta-Feira Santa (Paixão de Cristo)' },
    { delta: 60, slug: 'corpus_christi', name: 'Corpus Christi' },
  ];

  mobileDefs.forEach((m) => {
    const dt = addDays(easter, m.delta);
    list.push({
      overrideKey: `auto:${year}:nacional:${m.slug}`,
      name: m.name,
      date: toIsoDateLocal(dt),
      category: 'nacional',
      scope: 'global',
      isMobile: true,
    });
  });

  // 3. State Fixed Holidays (when UF is known)
  const ufNorm = normalizeGeoText(uf);
  if (ufNorm && STATE_FIXED_HOLIDAYS[ufNorm]) {
    STATE_FIXED_HOLIDAYS[ufNorm].forEach((s) => {
      list.push({
        overrideKey: `auto:${year}:estadual:${ufNorm}:${s.slug}`,
        name: s.name,
        date: `${year}-${s.mmdd}`,
        category: 'estadual',
        scope: 'uf',
        uf: ufNorm,
        isMobile: false,
      });
    });
  }

  return list.sort((a, b) => a.date.localeCompare(b.date));
};

// Runtime in-memory cache synced by useCalendarHolidays() so printUtils remains 100% synchronous
let cachedCalendarHolidays: CalendarHolidayRecord[] = [];

export const setCalendarHolidaysCache = (records: CalendarHolidayRecord[]): void => {
  cachedCalendarHolidays = Array.isArray(records) ? records : [];
};

export const getCalendarHolidaysCache = (): CalendarHolidayRecord[] => cachedCalendarHolidays;

const matchesDateRecord = (isoDate: string, record: CalendarHolidayRecord): boolean => {
  const start = String(record.date || '').slice(0, 10);
  const end = String(record.end_date || record.date || '').slice(0, 10);
  if (!start) return false;

  if (!record.is_recurring) {
    return isoDate >= start && isoDate <= end;
  }

  // Recurring: compare MM-DD
  const targetMD = isoDate.slice(5, 10);
  const startMD = start.slice(5, 10);
  const endMD = end.slice(5, 10);

  if (startMD <= endMD) {
    return targetMD >= startMD && targetMD <= endMD;
  }
  // Wrap-around year-end recess (e.g., 12-20 to 01-05)
  return targetMD >= startMD || targetMD <= endMD;
};

const matchesScopeContext = (
  record: Pick<CalendarHolidayRecord, 'scope' | 'uf' | 'city' | 'school_id'>,
  context?: SchoolDateContext
): boolean => {
  if (record.scope === 'global') return true;
  if (!context) return false;

  if (record.scope === 'uf') {
    const recUf = normalizeGeoText(record.uf);
    const ctxUf = normalizeGeoText(context.uf || 'AL');
    return Boolean(recUf && ctxUf && recUf === ctxUf);
  }

  if (record.scope === 'city') {
    const recCity = normalizeGeoText(record.city);
    const ctxCity = normalizeGeoText(context.city);
    if (!recCity || !ctxCity) return false;
    if (record.uf && context.uf && normalizeGeoText(record.uf) !== normalizeGeoText(context.uf)) {
      return false;
    }
    return recCity === ctxCity;
  }

  if (record.scope === 'school') {
    return Boolean(record.school_id && context.schoolId && record.school_id === context.schoolId);
  }

  return false;
};

/**
 * Returns all built-in + custom calendar events for a specific date and school context.
 */
export const getDayCalendarEvents = (
  date: Date,
  context?: SchoolDateContext,
  customHolidays: CalendarHolidayRecord[] = cachedCalendarHolidays,
  options?: { includeDisabled?: boolean }
): DayCalendarEvent[] => {
  const year = date.getFullYear();
  const isoDate = toIsoDateLocal(date);
  const includeDisabled = Boolean(options?.includeDisabled);

  const disabledKeys = new Set<string>(
    customHolidays
      .filter((r) => r.is_override_disable && r.override_key && r.active !== false)
      .map((r) => r.override_key as string)
  );

  const events: DayCalendarEvent[] = [];

  // Built-in national + mobile + state holidays (apply state holidays when context specifies UF)
  const effectiveUf = context ? (context.uf || 'AL') : undefined;
  const builtIns = getBuiltInHolidaysForYear(year, effectiveUf);
  builtIns.forEach((b) => {
    if (b.date !== isoDate) return;
    const isDisabled = disabledKeys.has(b.overrideKey);
    if (isDisabled && !includeDisabled) return;
    events.push({
      id: b.overrideKey,
      name: b.name,
      category: b.category,
      scope: b.scope,
      uf: b.uf || null,
      isBuiltIn: true,
      isMobile: b.isMobile,
      isDisabled,
      overrideKey: b.overrideKey,
    });
  });

  // Custom DB records (excluding pure disable-override rows)
  customHolidays.forEach((rec) => {
    if (rec.is_override_disable) return;
    if (!matchesDateRecord(isoDate, rec)) return;
    if (!matchesScopeContext(rec, context)) return;
    const isDisabled = rec.active === false;
    if (isDisabled && !includeDisabled) return;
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
      isDisabled,
      record: rec,
    });
  });

  return events;
};

/**
 * Returns true if the given date is a weekend OR an active blocked holiday/facultative/recess day
 * for the provided school context.
 */
export const isBlockedSchoolDay = (
  date: Date,
  context?: SchoolDateContext,
  customHolidays: CalendarHolidayRecord[] = cachedCalendarHolidays
): boolean => {
  const dow = date.getDay();
  if (dow === 0 || dow === 6) return true;
  const activeEvents = getDayCalendarEvents(date, context, customHolidays, { includeDisabled: false });
  return activeEvents.length > 0;
};
