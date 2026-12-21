import { describe, it, expect } from 'vitest';
import { calculateFinancialStats, filterReprogrammedBalances, EntryLike, ReprogrammedBalanceLike } from './financialCalculations';
import { TransactionStatus } from '../types';

describe('calculateFinancialStats', () => {
  it('should return zeros for empty list', () => {
    const stats = calculateFinancialStats([]);
    expect(stats).toEqual({
      receita: 0,
      despesa: 0,
      pendencias: 0,
      repasses: 0,
      rendimentos: 0,
      tarifas: 0,
      impostosDevolucoes: 0,
      reprogramado: 0,
      saldo: 0,
      totalDisponivel: 0,
      reembolsos: 0,
    });
  });

  it('should calculate inputs and outputs correctly', () => {
    const entries: EntryLike[] = [
      { value: 1000, type: 'Entrada', status: TransactionStatus.RECEBIDO, category: 'Repasse / Crédito' },
      { value: 200, type: 'Saída', status: TransactionStatus.PAGO, category: 'Tarifa Bancária' },
      { value: 150, type: 'Saída', status: TransactionStatus.PENDENTE, category: 'Material de Consumo' },
      { value: 50.5, type: 'Entrada', status: TransactionStatus.RECEBIDO, category: 'Rendimento de Aplicação' },
    ];

    const stats = calculateFinancialStats(entries, 500);

    expect(stats.receita).toBe(1050.5);
    expect(stats.despesa).toBe(350);
    expect(stats.pendencias).toBe(1);
    expect(stats.repasses).toBe(1000);
    expect(stats.rendimentos).toBe(50.5);
    expect(stats.tarifas).toBe(200);
    expect(stats.reprogramado).toBe(500);
    expect(stats.saldo).toBe(700.5);
    expect(stats.totalDisponivel).toBe(1200.5);
  });

  it('should aggregate taxes and refunds under impostosDevolucoes', () => {
    const entries: EntryLike[] = [
      { value: 100, type: 'Saída', status: TransactionStatus.PAGO, category: 'Impostos / Tributos' },
      { value: 250, type: 'Saída', status: TransactionStatus.PAGO, category: 'Devolução de Recurso (FNDE/Estado)' },
    ];

    const stats = calculateFinancialStats(entries);
    expect(stats.impostosDevolucoes).toBe(350);
  });

  it('should aggregate supplier refunds under reembolsos', () => {
    const entries: EntryLike[] = [
      { value: 2000, type: 'Entrada', status: TransactionStatus.RECEBIDO, category: 'Reembolso / Estorno' },
      { value: 200, type: 'Entrada', status: TransactionStatus.RECEBIDO, category: 'Reembolso / Estorno' },
    ];

    const stats = calculateFinancialStats(entries);
    expect(stats.reembolsos).toBe(2200);
  });

  it('should subtract negative rendimento correctly', () => {
    const entries: EntryLike[] = [
      { value: 24.35, type: 'Entrada', status: TransactionStatus.RECEBIDO, category: 'Rendimento de Aplicação' },
      { value: -2.41, type: 'Entrada', status: TransactionStatus.RECEBIDO, category: 'Rendimento de Aplicação' },
      { value: 23.65, type: 'Entrada', status: TransactionStatus.RECEBIDO, category: 'Rendimento de Aplicação' },
      { value: 26.14, type: 'Entrada', status: TransactionStatus.RECEBIDO, category: 'Rendimento de Aplicação' },
      { value: 21.36, type: 'Entrada', status: TransactionStatus.RECEBIDO, category: 'Rendimento de Aplicação' },
      { value: 24.65, type: 'Entrada', status: TransactionStatus.RECEBIDO, category: 'Rendimento de Aplicação' },
    ];

    const stats = calculateFinancialStats(entries);
    expect(stats.rendimentos).toBe(117.74);
    expect(stats.receita).toBe(117.74);
  });

  it('should subtract rendimento when logged as Saída', () => {
    const entries: EntryLike[] = [
      { value: 100, type: 'Entrada', status: TransactionStatus.RECEBIDO, category: 'Rendimento de Aplicação' },
      { value: 20, type: 'Saída', status: TransactionStatus.PAGO, category: 'Rendimento de Aplicação' },
    ];

    const stats = calculateFinancialStats(entries);
    expect(stats.rendimentos).toBe(80);
  });

  it('should completely exclude suspended entries (is_suspended = true) from all calculations', () => {
    const entries: EntryLike[] = [
      { value: 1000, type: 'Entrada', status: TransactionStatus.RECEBIDO, category: 'Repasse', is_suspended: false },
      { value: 500, type: 'Entrada', status: TransactionStatus.RECEBIDO, category: 'Repasse', is_suspended: true },
      { value: -300, type: 'Saída', status: TransactionStatus.PAGO, category: 'Compra', is_suspended: false },
      { value: -200, type: 'Saída', status: TransactionStatus.PENDENTE, category: 'Compra', is_suspended: true },
    ];

    const stats = calculateFinancialStats(entries, 100);
    expect(stats.receita).toBe(1000);
    expect(stats.despesa).toBe(300);
    expect(stats.saldo).toBe(700);
    expect(stats.totalDisponivel).toBe(800);
    expect(stats.pendencias).toBe(0);
    expect(stats.repasses).toBe(1000);
  });
});

describe('filterReprogrammedBalances', () => {
  const balances: ReprogrammedBalanceLike[] = [
    { school_id: 's1', program_id: 'p1', rubric_id: 'r-fardamento', nature: 'Custeio', value: 692.0 },
    { school_id: 's1', program_id: 'p1', rubric_id: 'r-gas', nature: 'Custeio', value: 170.0 },
    { school_id: 's1', program_id: 'p1', rubric_id: 'r-internet', nature: 'Custeio', value: 1020.0 },
    { school_id: 's1', program_id: 'p1', rubric_id: 'r-manut', nature: 'Custeio', value: 10.62 },
    { school_id: 's1', program_id: 'p1', rubric_id: null, nature: 'Capital', value: 4089.5 },
    { school_id: 's1', program_id: 'p1', rubric_id: null, nature: 'Custeio', value: 107.83 },
    { school_id: 's2', program_id: 'p1', rubric_id: 'r-gas', nature: 'Custeio', value: 500.0 },
  ];

  const sumValues = (rows: ReprogrammedBalanceLike[]) =>
    Number(rows.reduce((acc, r) => acc + Number(r.value), 0).toFixed(2));

  it('should sum all balances of a school and program when rubric and nature are not filtered', () => {
    const res = filterReprogrammedBalances(balances, { school: 's1', program: 'p1' });
    expect(sumValues(res)).toBe(6089.95);
  });

  it('should filter by specific rubric', () => {
    const res = filterReprogrammedBalances(balances, { school: 's1', program: 'p1', rubric: 'r-gas' });
    expect(sumValues(res)).toBe(170);
  });

  it('should filter only balances without rubric when rubric is "none"', () => {
    const res = filterReprogrammedBalances(balances, { school: 's1', program: 'p1', rubric: 'none' });
    expect(sumValues(res)).toBe(4197.33);
  });

  it('should filter by nature (Custeio vs Capital)', () => {
    const capital = filterReprogrammedBalances(balances, { school: 's1', program: 'p1', nature: 'Capital' });
    const custeio = filterReprogrammedBalances(balances, { school: 's1', program: 'p1', nature: 'Custeio' });
    expect(sumValues(capital)).toBe(4089.5);
    expect(sumValues(custeio)).toBe(2000.45);
  });

  it('should combine rubric="none" and nature filters', () => {
    const res = filterReprogrammedBalances(balances, { school: 's1', program: 'p1', rubric: 'none', nature: 'Custeio' });
    expect(sumValues(res)).toBe(107.83);
  });

  it('should respect role-based allowedSchoolIds scope', () => {
    const res = filterReprogrammedBalances(balances, { program: 'p1', rubric: 'r-gas', allowedSchoolIds: ['s1'] });
    expect(sumValues(res)).toBe(170);
  });

  it('should support multi-select schools, programs and rubrics (including "none")', () => {
    const multiRubrics = filterReprogrammedBalances(balances, {
      schools: ['s1'],
      programs: ['p1'],
      rubrics: ['r-gas', 'r-internet'],
    });
    expect(sumValues(multiRubrics)).toBe(1190);

    const withNone = filterReprogrammedBalances(balances, {
      schools: ['s1'],
      programs: ['p1'],
      rubrics: ['r-gas', 'none'],
      nature: 'Custeio',
    });
    expect(sumValues(withNone)).toBe(277.83);

    const multiSchools = filterReprogrammedBalances(balances, {
      schools: ['s1', 's2'],
      programs: ['p1'],
      rubrics: ['r-gas'],
    });
    expect(sumValues(multiSchools)).toBe(670);
  });
});
