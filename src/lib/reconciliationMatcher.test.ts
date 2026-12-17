import { describe, it, expect } from 'vitest';
import { autoMatch, isInvestmentMovement, SystemEntry } from './reconciliationMatcher';
import { BankTransaction } from '../types';

describe('reconciliationMatcher', () => {
  const mockTransactions: BankTransaction[] = [
    {
      id: 'bt-1',
      date: '2026-05-15',
      description: 'FORNECEDOR GAS',
      value: 120.00,
      type: 'D',
      fitid: 'fit-abc-123',
      status: 'new',
      extract_type: 'Conta Corrente'
    },
    {
      id: 'bt-2',
      date: '2026-05-18',
      description: 'REPASSE RECEBIDO',
      value: 5000.00,
      type: 'C',
      fitid: 'fit-xyz-789',
      status: 'new',
      extract_type: 'Conta Corrente'
    },
    {
      id: 'bt-3',
      date: '2026-05-20',
      description: 'COMPRA SEM FITID MATCH',
      value: 450.00,
      type: 'D',
      fitid: 'csv-test-3',
      status: 'pending',
      extract_type: 'Conta Corrente'
    }
  ];

  const mockSystemEntries: SystemEntry[] = [
    // Exact FITID match
    {
      id: 'se-1',
      bank_transaction_ref: 'fit-abc-123',
      is_reconciled: false,
      date: '2026-05-15',
      value: 120.00,
      type: 'Saída'
    },
    // Exact FITID match but already reconciled
    {
      id: 'se-2',
      bank_transaction_ref: 'fit-xyz-789',
      is_reconciled: true,
      date: '2026-05-18',
      value: 5000.00,
      type: 'Entrada'
    },
    // Heuristic match: value matches (450), type matches (Saída), date within 2 days (2026-05-22)
    {
      id: 'se-3',
      bank_transaction_ref: null,
      is_reconciled: false,
      date: '2026-05-22',
      value: 450.00,
      type: 'Saída'
    },
    // Matches value but date is 5 days off (should NOT match)
    {
      id: 'se-4',
      bank_transaction_ref: null,
      is_reconciled: false,
      date: '2026-05-25',
      value: 450.00,
      type: 'Saída'
    }
  ];

  it('should match exactly when fitid is present in both bank transaction and system entry', () => {
    const result = autoMatch([mockTransactions[0]!], mockSystemEntries);
    expect(result[0]!.matched_entry_id).toBe('se-1');
    expect(result[0]!.status).toBe('matched');
  });

  it('should mark as reconciled if the matching fitid entry is already reconciled', () => {
    const result = autoMatch([mockTransactions[1]!], mockSystemEntries);
    expect(result[0]!.matched_entry_id).toBe('se-2');
    expect(result[0]!.status).toBe('reconciled');
  });

  it('should fallback to heuristic match on date/value/type within 3 days window', () => {
    const result = autoMatch([mockTransactions[2]!], mockSystemEntries);
    expect(result[0]!.matched_entry_id).toBe('se-3');
    expect(result[0]!.status).toBe('matched');
  });

  it('should not match if date difference is greater than 3 days', () => {
    const noMatchTransaction: BankTransaction = {
      ...mockTransactions[2]!,
      date: '2026-05-10' // 12 days difference from se-3 (2026-05-22)
    };
    const result = autoMatch([noMatchTransaction], mockSystemEntries);
    expect(result[0]!.matched_entry_id).toBeUndefined();
    expect(result[0]!.status).toBe('pending');
  });

  it('should not match if transaction types do not match (Entrada vs Saída)', () => {
    const typeMismatchTransaction: BankTransaction = {
      ...mockTransactions[2]!,
      type: 'C' // Credit (Entrada) but se-3 is Debit (Saída)
    };
    const result = autoMatch([typeMismatchTransaction], mockSystemEntries);
    expect(result[0]!.matched_entry_id).toBeUndefined();
  });

  it('should NEVER link a new month transaction to an already-reconciled entry from a previous month even if legacy FITID collides', () => {
    const septemberFee: BankTransaction = {
      id: 'bt-sep',
      date: '2026-09-25',
      description: 'TARIFA MANUTENCAO CONTA A',
      value: 73.00,
      type: 'D',
      fitid: 'ofx_acc1_2026-09-25_D_73.00_000000_1',
      legacy_fitid: '000000_73_5',
      status: 'new',
      extract_type: 'Conta Corrente'
    };

    const augustReconciled: SystemEntry = {
      id: 'se-aug',
      bank_transaction_ref: '000000_73_5',
      is_reconciled: true,
      date: '2026-08-25',
      payment_date: '2026-08-25',
      value: -73.00,
      type: 'Saída',
      status: 'Conciliado',
      description: 'TARIFA MANUTENCAO CONTA A'
    };

    const result = autoMatch([septemberFee], [augustReconciled]);
    expect(result[0]!.status).toBe('new');
    expect(result[0]!.matched_entry_id).toBeUndefined();
  });

  it('should mark exact ties as status="review" (ambiguous) instead of linking both lines to the same entry', () => {
    const txs: BankTransaction[] = [
      {
        id: 'bt-a',
        date: '2026-09-25',
        description: 'PIX ENVIADO',
        value: 318.00,
        type: 'D',
        fitid: 'ofx_2026-09-25_D_318.00_1_1',
        status: 'new',
        extract_type: 'Conta Corrente'
      },
      {
        id: 'bt-b',
        date: '2026-09-25',
        description: 'PIX ENVIADO',
        value: 318.00,
        type: 'D',
        fitid: 'ofx_2026-09-25_D_318.00_2_1',
        status: 'new',
        extract_type: 'Conta Corrente'
      }
    ];

    const entries: SystemEntry[] = [
      { id: 'se-may', is_reconciled: false, date: '2026-09-25', value: -318.00, type: 'Saída', description: 'INTERNET MAIO' },
      { id: 'se-jun', is_reconciled: false, date: '2026-09-25', value: -318.00, type: 'Saída', description: 'INTERNET JUNHO' }
    ];

    const result = autoMatch(txs, entries);
    expect(result[0]!.status).toBe('review');
    expect(result[0]!.review_reason).toBe('ambiguous');
    expect(result[0]!.candidate_entry_ids).toEqual(['se-may', 'se-jun']);
    expect(result[1]!.status).toBe('review');
    expect(result[1]!.review_reason).toBe('ambiguous');
  });

  it('should disambiguate 1-to-1 using cheque/payment number or supplier name and eliminate for the remaining entry', () => {
    const txs: BankTransaction[] = [
      {
        id: 'bt-1',
        date: '2026-09-25',
        description: 'PIX ENVIADO COOPERVALE',
        value: 318.00,
        type: 'D',
        fitid: 'ofx_2026-09-25_D_318.00_1_1',
        status: 'new',
        extract_type: 'Conta Corrente'
      },
      {
        id: 'bt-2',
        date: '2026-09-25',
        description: 'PIX ENVIADO',
        value: 318.00,
        type: 'D',
        fitid: 'ofx_2026-09-25_D_318.00_2_1',
        status: 'new',
        extract_type: 'Conta Corrente'
      }
    ];

    const entries: SystemEntry[] = [
      { id: 'se-coop', is_reconciled: false, date: '2026-09-25', value: -318.00, type: 'Saída', supplier_name: 'COOPERVALE ALIMENTOS' },
      { id: 'se-other', is_reconciled: false, date: '2026-09-25', value: -318.00, type: 'Saída', supplier_name: 'MACEIO NET LTDA' }
    ];

    const result = autoMatch(txs, entries);
    expect(result[0]!.status).toBe('matched');
    expect(result[0]!.matched_entry_id).toBe('se-coop');
    expect(result[0]!.match_reason).toContain('Fornecedor');
    expect(result[1]!.status).toBe('matched');
    expect(result[1]!.matched_entry_id).toBe('se-other');
  });

  it('should prioritize active entries over Estornado and mark Estornado-only matches as review', () => {
    const tx: BankTransaction = {
      id: 'bt-est',
      date: '2026-07-02',
      description: 'PIX ENVIADO',
      value: 13406.92,
      type: 'D',
      fitid: 'ofx_2026-07-02_D_13406.92_1_1',
      status: 'new',
      extract_type: 'Conta Corrente'
    };

    const reversedOnly: SystemEntry[] = [
      { id: 'se-rev', is_reconciled: false, date: '2026-07-02', value: -13406.92, type: 'Saída', status: 'Estornado' }
    ];
    const resRevOnly = autoMatch([tx], reversedOnly);
    expect(resRevOnly[0]!.status).toBe('review');
    expect(resRevOnly[0]!.review_reason).toBe('reversed_only');
    expect(resRevOnly[0]!.candidate_entry_ids).toEqual(['se-rev']);

    const withActive: SystemEntry[] = [
      ...reversedOnly,
      { id: 'se-act', is_reconciled: false, date: '2026-07-02', value: -13406.92, type: 'Saída', status: 'Pendente' }
    ];
    const resWithActive = autoMatch([tx], withActive);
    expect(resWithActive[0]!.status).toBe('matched');
    expect(resWithActive[0]!.matched_entry_id).toBe('se-act');
  });

  it('should recognize split repasse entries reconciled together under the same bank_transaction_ref on the same date', () => {
    const tx: BankTransaction = {
      id: 'bt-rep',
      date: '2026-05-05',
      description: 'REPASSE MANUTENCAO',
      value: 4655.00,
      type: 'C',
      fitid: 'ofx_2026-05-05_C_4655.00_202605050465500_1',
      legacy_fitid: '202605050465500_4655_0',
      status: 'new',
      extract_type: 'Conta Corrente'
    };

    const splitEntries: SystemEntry[] = [
      { id: 'se-custeio', bank_transaction_ref: '202605050465500_4655_0', is_reconciled: true, date: '2026-05-05', value: 3724.00, type: 'Entrada' },
      { id: 'se-capital', bank_transaction_ref: '202605050465500_4655_0', is_reconciled: true, date: '2026-05-05', value: 931.00, type: 'Entrada' }
    ];

    const result = autoMatch([tx], splitEntries);
    expect(result[0]!.status).toBe('reconciled');
    expect(result[0]!.matched_entry_id).toBe('se-custeio');
  });

  it('should detect an unreconciled batch_id rateio whose summed total matches a single bank transaction', () => {
    const tx: BankTransaction = {
      id: 'bt-rateio',
      date: '2026-06-20',
      description: 'PIX ENVIADO JACKSON EDUARDO',
      value: 7304.00,
      type: 'D',
      fitid: 'ofx_2026-06-20_D_7304.00_1_1',
      status: 'new',
      extract_type: 'Conta Corrente'
    };

    const rateioEntries: SystemEntry[] = [
      { id: 'se-r1', batch_id: 'batch-imp-1', is_reconciled: false, date: '2026-06-20', value: -3652.00, type: 'Saída', status: 'Consolidado' },
      { id: 'se-r2', batch_id: 'batch-imp-1', is_reconciled: false, date: '2026-06-20', value: -3652.00, type: 'Saída', status: 'Consolidado' }
    ];

    const result = autoMatch([tx], rateioEntries);
    expect(result[0]!.status).toBe('review');
    expect(result[0]!.review_reason).toBe('rateio_batch');
    expect(result[0]!.candidate_entry_ids).toEqual(['se-r1', 'se-r2']);
  });

  it('should auto-ignore BB automatic redemptions/applications while protecting fees, yields, and real transfers', () => {
    expect(isInvestmentMovement('BB CP AUTOMATICO S P - BB RF CP AUTOMATICO S.PUBLICO')).toBe(true);
    expect(isInvestmentMovement('RESG AUTOMATICO BB')).toBe(true);
    expect(isInvestmentMovement('APLICAÇÃO FINANCEIRA BB RENDA FIXA')).toBe(true);

    // Must NEVER auto-ignore yields, fees, PIX, or repasses
    expect(isInvestmentMovement('RENDIMENTO DE APLICACAO BB RF CP')).toBe(false);
    expect(isInvestmentMovement('TAR EXTR ATÉ 6 MESES ANT - COBRANÇA REFERENTE 23/06/2026')).toBe(false);
    expect(isInvestmentMovement('PIX ENVIADO FORNECEDOR')).toBe(false);
    expect(isInvestmentMovement('REPASSE FNDE PNAE')).toBe(false);

    const bbRedemption: BankTransaction = {
      id: 'bt-bb-resg',
      date: '2026-06-23',
      description: 'BB CP AUTOMATICO S P - BB RF CP AUTOMATICO S.PUBLICO',
      value: 0.73,
      type: 'C',
      fitid: 'ofx_2026-06-23_C_0.73_1_1',
      status: 'new',
      extract_type: 'Conta Corrente',
    };

    const autoIgnored = autoMatch([bbRedemption], []);
    expect(autoIgnored[0]!.status).toBe('ignored');

    // Manual override 'include' re-enables matching
    const manuallyIncluded = autoMatch([{ ...bbRedemption, ignore_override: 'include' }], []);
    expect(manuallyIncluded[0]!.status).toBe('new');

    // Manual override 'ignore' hides even a non-investment transaction
    const manuallyIgnored = autoMatch([{ ...mockTransactions[0]!, ignore_override: 'ignore' }], mockSystemEntries);
    expect(manuallyIgnored[0]!.status).toBe('ignored');
  });
});
