import { describe, it, expect, afterEach } from 'vitest';
import {
  calculateEasterDate,
  CalendarHolidayRecord,
  getBuiltInHolidaysForYear,
  isBlockedSchoolDay,
  setCalendarHolidaysCache,
  toIsoDateLocal,
} from './holidayCalendar';
import { getQuoteDate, getSchoolDayBefore } from './printUtils';

describe('holidayCalendar', () => {
  afterEach(() => {
    setCalendarHolidaysCache([]);
  });

  it('calcula Pascoa e feriados moveis corretamente para 2025, 2026 e 2027', () => {
    expect(toIsoDateLocal(calculateEasterDate(2025))).toBe('2025-04-20');
    expect(toIsoDateLocal(calculateEasterDate(2026))).toBe('2026-04-05');
    expect(toIsoDateLocal(calculateEasterDate(2027))).toBe('2027-03-28');

    const holidays2026 = getBuiltInHolidaysForYear(2026, 'AL');
    const byDate = new Map(holidays2026.map((h) => [h.date, h.name]));

    // Mobile holidays in 2026 (Easter = 2026-04-05)
    expect(byDate.get('2026-02-16')).toContain('Carnaval');
    expect(byDate.get('2026-02-17')).toContain('Carnaval');
    expect(byDate.get('2026-04-03')).toContain('Sexta-Feira Santa');
    expect(byDate.get('2026-06-04')).toContain('Corpus Christi');

    // Consciência Negra (20/11) + Alagoas state holidays
    expect(byDate.get('2026-11-20')).toContain('Consciência Negra');
    expect(byDate.get('2026-06-24')).toContain('São João');
    expect(byDate.get('2026-06-29')).toContain('São Pedro');
    expect(byDate.get('2026-09-16')).toContain('Alagoas');
    expect(byDate.get('2026-11-30')).toContain('Evangélico');
  });

  it('aplica feriado estadual de AL apenas para escolas de AL e respeita feriado municipal por cidade', () => {
    const custom: CalendarHolidayRecord[] = [
      {
        id: 'mun-up',
        name: 'Emancipação Política de União dos Palmares',
        date: '2026-10-13',
        is_recurring: true,
        category: 'municipal',
        scope: 'city',
        uf: 'AL',
        city: 'União dos Palmares',
        active: true,
      },
    ];

    // 16/09/2026 (Quarta-feira) — Emancipação de Alagoas
    const emancipacaoAL = new Date(2026, 8, 16, 12, 0, 0);
    expect(isBlockedSchoolDay(emancipacaoAL, { uf: 'AL', city: 'Murici' }, custom)).toBe(true);
    expect(isBlockedSchoolDay(emancipacaoAL, { uf: 'SP', city: 'São Paulo' }, custom)).toBe(false);

    // 13/10/2026 (Terça-feira) — Emancipação de União dos Palmares (accent-insensitive match!)
    const emancipacaoUP = new Date(2026, 9, 13, 12, 0, 0);
    expect(isBlockedSchoolDay(emancipacaoUP, { uf: 'AL', city: 'uniao dos palmares' }, custom)).toBe(true);
    expect(isBlockedSchoolDay(emancipacaoUP, { uf: 'AL', city: 'Murici' }, custom)).toBe(false);

    // Recurring municipal holiday also blocks 2027-10-13
    const emancipacaoUP2027 = new Date(2027, 9, 13, 12, 0, 0);
    expect(isBlockedSchoolDay(emancipacaoUP2027, { uf: 'AL', city: 'União dos Palmares' }, custom)).toBe(true);
  });

  it('suporta intervalo de datas (recesso), bloqueio por escola e desativacao de feriado automatico', () => {
    const custom: CalendarHolidayRecord[] = [
      {
        id: 'rec-1',
        name: 'Recesso Escolar Junino',
        date: '2026-06-22',
        end_date: '2026-06-26',
        is_recurring: false,
        category: 'recesso',
        scope: 'school',
        school_id: 'school-A',
        active: true,
      },
      {
        id: 'ovr-1',
        name: 'Desativado: Corpus Christi',
        date: '2026-06-04',
        is_recurring: false,
        category: 'nacional',
        scope: 'global',
        is_override_disable: true,
        override_key: 'auto:2026:nacional:corpus_christi',
        active: true,
      },
    ];

    // Inside recess range -> blocked only for school-A
    const wedRecess = new Date(2026, 5, 23, 12, 0, 0);
    expect(isBlockedSchoolDay(wedRecess, { uf: 'AL', schoolId: 'school-A' }, custom)).toBe(true);
    expect(isBlockedSchoolDay(wedRecess, { uf: 'AL', schoolId: 'school-B' }, custom)).toBe(false);

    // Corpus Christi 2026-06-04 disabled by override -> becomes a valid business day!
    const corpus2026 = new Date(2026, 5, 4, 12, 0, 0);
    expect(isBlockedSchoolDay(corpus2026, { uf: 'AL' }, custom)).toBe(false);
  });

  it('integra com getSchoolDayBefore e getQuoteDate pulando ponto facultativo estadual e feriado municipal', () => {
    setCalendarHolidaysCache([
      {
        id: 'pf-1',
        name: 'Ponto Facultativo Estadual',
        date: '2026-06-05', // Sexta pós Corpus Christi (04/06)
        is_recurring: false,
        category: 'ponto_facultativo',
        scope: 'uf',
        uf: 'AL',
        active: true,
      },
    ]);

    // Nota fiscal em Segunda 08/06/2026:
    // - 07/06 Dom (FDS)
    // - 06/06 Sab (FDS)
    // - 05/06 Sex (Ponto Facultativo Estadual AL)
    // - 04/06 Qui (Corpus Christi - feriado móvel automático!)
    // => 1 dia útil antes = 03/06 (Qua); 2 dias úteis antes = 02/06 (Ter)!
    const invoiceDate = new Date(2026, 5, 8, 12, 0, 0);
    const ataDate = getSchoolDayBefore(invoiceDate, 2, { uf: 'AL', city: 'Maceió' });
    expect(toIsoDateLocal(ataDate)).toBe('2026-06-02');

    // Quote date landing on 2026-06-05 (25/06 - 20 days = 05/06) must skip both 05/06 and 04/06 -> 03/06!
    const quoteTarget = getQuoteDate(new Date(2026, 5, 25, 12, 0, 0), { uf: 'AL', city: 'Maceió' });
    expect(toIsoDateLocal(quoteTarget)).toBe('2026-06-03');
  });
});
