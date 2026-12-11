import { describe, expect, it } from 'vitest';
import {
  ExistingEntrySnapshot,
  evaluateDuplicateRisk,
  findInlineInvoiceMatches,
  findInlinePaymentMatches,
  normalizeAuthNumber,
  normalizeDocumentNumber,
} from './entryDuplicateCheck';

const makeEntry = (overrides: Partial<ExistingEntrySnapshot> = {}): ExistingEntrySnapshot => ({
  id: 'entry-1',
  school_id: 'school-a',
  school_name: 'ESCOLA A',
  program_name: 'Mais Merenda',
  supplier_id: 'sup-1',
  supplier_name: 'FORNECEDOR 1',
  batch_id: null,
  type: 'Saída',
  date: '2026-08-05',
  invoice_date: '2026-08-05',
  payment_date: null,
  value: -12185.58,
  status: 'Pendente',
  description: 'COMPRA DE ALIMENTOS',
  document_number: '271',
  auth_number: null,
  ...overrides,
});

describe('entryDuplicateCheck — normalização e prevenção de duplicidades', () => {
  it('normaliza números de NF e pagamento removendo pontuação, prefixos e zeros à esquerda', () => {
    expect(normalizeDocumentNumber('000.000.546')).toBe('546');
    expect(normalizeDocumentNumber('NF-e 000.458.912')).toBe('458912');
    expect(normalizeDocumentNumber('546')).toBe('546');
    expect(normalizeDocumentNumber('S/N')).toBe('');
    expect(normalizeDocumentNumber('   ')).toBe('');

    expect(normalizeAuthNumber('PIX|||000078')).toBe('78');
    expect(normalizeAuthNumber('000078')).toBe('78');
    expect(normalizeAuthNumber('70034152545')).toBe('70034152545');
    expect(normalizeAuthNumber('S/N')).toBe('');
  });

  it('Nível 1 (block): bloqueia duplicidade exata de NF na mesma escola e fornecedor (mesma data da nota, valor e sem pagamento distinto)', () => {
    const existing = [makeEntry({ document_number: '000.000.271' })];
    const res = evaluateDuplicateRisk(
      {
        schoolId: 'school-a',
        supplierId: 'sup-1',
        type: 'Saída',
        value: 12185.58,
        date: '2026-08-05',
        invoiceDate: '2026-08-05',
        paymentDate: null,
        documentNumber: '271',
        authNumber: null,
      },
      existing
    );

    expect(res.severity).toBe('block');
    expect(res.matches[0]?.reasonCode).toBe('EXACT_INVOICE_DUPLICATE');
  });

  it('Nível 1 (block): bloqueia duplicidade exata de Nº de Pagamento na mesma escola, fornecedor, data e valor', () => {
    const existing = [
      makeEntry({
        document_number: '27',
        auth_number: 'PIX|||69435506082',
        payment_date: '2026-08-04',
        value: -2700,
        status: 'Pago',
      }),
    ];
    const res = evaluateDuplicateRisk(
      {
        schoolId: 'school-a',
        supplierId: 'sup-1',
        type: 'Saída',
        value: 2700,
        date: '2026-08-04',
        invoiceDate: '2026-08-01',
        paymentDate: '2026-08-04',
        documentNumber: '99',
        authNumber: '69435506082',
      },
      existing
    );

    expect(res.severity).toBe('block');
    expect(res.matches[0]?.reasonCode).toBe('EXACT_PAYMENT_DUPLICATE');
  });

  it('Nível 2 (warn): permite com confirmação quando a mesma NF tem Nº de Pagamento diferente (reemissão após estorno)', () => {
    const existing = [
      makeEntry({
        document_number: '222',
        invoice_date: '2026-07-01',
        payment_date: '2026-07-02',
        value: -13406.92,
        auth_number: '67521501326',
        status: 'Conciliado',
      }),
    ];
    const res = evaluateDuplicateRisk(
      {
        schoolId: 'school-a',
        supplierId: 'sup-1',
        type: 'Saída',
        value: 13406.92,
        date: '2026-07-03',
        invoiceDate: '2026-07-01',
        paymentDate: '2026-07-03',
        documentNumber: '222',
        authNumber: '67583541056',
      },
      existing
    );

    expect(res.severity).toBe('warn');
    expect(res.matches[0]?.reasonCode).toBe('SAME_INVOICE_DIFFERENT_DETAILS');
  });

  it('Nível 2 (warn): permite com confirmação pagamento parcelado da mesma NF (valor diferente)', () => {
    const existing = [
      makeEntry({
        document_number: '000.000.234',
        invoice_date: '2026-05-18',
        value: -1000,
        auth_number: '65103086007',
      }),
    ];
    const res = evaluateDuplicateRisk(
      {
        schoolId: 'school-a',
        supplierId: 'sup-1',
        type: 'Saída',
        value: 454.96,
        date: '2026-06-18',
        invoiceDate: '2026-05-18',
        paymentDate: '2026-06-18',
        documentNumber: '234',
        authNumber: '68030936121',
      },
      existing
    );

    expect(res.severity).toBe('warn');
    expect(res.matches[0]?.reasonCode).toBe('SAME_INVOICE_DIFFERENT_DETAILS');
  });

  it('Nível 2 (warn): avisa com confirmação quando o mesmo Nº de Pagamento é usado para 2 NFs diferentes na mesma escola', () => {
    const existing = [
      makeEntry({
        document_number: '000.008.384',
        auth_number: '70034152545',
        payment_date: '2026-08-14',
        value: -6119.5,
      }),
    ];
    const res = evaluateDuplicateRisk(
      {
        schoolId: 'school-a',
        supplierId: 'sup-1',
        type: 'Saída',
        value: 5506.5,
        date: '2026-08-14',
        invoiceDate: '2026-09-02',
        paymentDate: '2026-08-14',
        documentNumber: '000.008.417',
        authNumber: '70034152545',
      },
      existing
    );

    expect(res.severity).toBe('warn');
    expect(res.matches[0]?.reasonCode).toBe('SAME_PAYMENT_NUMBER_SAME_SCHOOL');
  });

  it('Nível 2 (warn): avisa quando não há NF nem Nº de Pagamento mas escola, fornecedor, valor e data (±2 dias) coincidem', () => {
    const existing = [
      makeEntry({
        document_number: null,
        auth_number: null,
        date: '2026-08-05',
        value: -500,
      }),
    ];
    const res = evaluateDuplicateRisk(
      {
        schoolId: 'school-a',
        supplierId: 'sup-1',
        type: 'Saída',
        value: 500,
        date: '2026-08-06',
        documentNumber: '',
        authNumber: '',
      },
      existing
    );

    expect(res.severity).toBe('warn');
    expect(res.matches[0]?.reasonCode).toBe('SIMILAR_ENTRY_WITHOUT_REFS');
  });

  it('NÃO alerta nem bloqueia mesmo nº de cheque em escolas diferentes, fornecedores diferentes com mesma NF, ou múltiplas NFs distintas no mesmo dia/valor', () => {
    const existing = [
      makeEntry({ id: 'e-other-school', school_id: 'school-b', auth_number: '000078', document_number: '11763232' }),
      makeEntry({ id: 'e-other-supplier', school_id: 'school-a', supplier_id: 'sup-2', document_number: '271', invoice_date: '2026-08-05' }),
      makeEntry({ id: 'e-internet-1', school_id: 'school-a', supplier_id: 'sup-1', document_number: '1214', auth_number: '70469891466', date: '2026-08-21', value: -300 }),
    ];

    // Mesmo cheque em escola diferente
    expect(
      evaluateDuplicateRisk(
        {
          schoolId: 'school-a',
          supplierId: 'sup-3',
          type: 'Saída',
          value: 6307.5,
          date: '2026-07-08',
          invoiceDate: '2026-07-07',
          paymentDate: '2026-07-08',
          documentNumber: '11958962',
          authNumber: '000078',
        },
        existing
      ).severity
    ).toBe('none');

    // Mesma NF/data em fornecedor diferente
    expect(
      evaluateDuplicateRisk(
        {
          schoolId: 'school-a',
          supplierId: 'sup-1',
          type: 'Saída',
          value: 12185.58,
          date: '2026-08-05',
          invoiceDate: '2026-08-05',
          documentNumber: '271',
        },
        existing
      ).severity
    ).toBe('none');

    // Mensalidade de internet com mesmo valor e data, mas NF e pagamento diferentes
    expect(
      evaluateDuplicateRisk(
        {
          schoolId: 'school-a',
          supplierId: 'sup-1',
          type: 'Saída',
          value: 300,
          date: '2026-08-21',
          invoiceDate: '2026-04-01',
          paymentDate: '2026-08-21',
          documentNumber: '1304',
          authNumber: '70469949758',
        },
        existing
      ).severity
    ).toBe('none');
  });

  it('ignora registros Estornados, o próprio registro em edição e itens do mesmo rateio (batch_id)', () => {
    const existing = [
      makeEntry({ id: 'e-estornado', status: 'Estornado', document_number: '12591324', value: -10549.23 }),
      makeEntry({ id: 'e-batch-1', batch_id: 'batch-1', document_number: '500', value: -600 }),
      makeEntry({ id: 'e-batch-2', batch_id: 'batch-1', document_number: '500', value: -400 }),
    ];

    // Estornado não bloqueia
    expect(
      evaluateDuplicateRisk(
        {
          schoolId: 'school-a',
          supplierId: 'sup-1',
          type: 'Saída',
          value: 10549.23,
          date: '2026-10-23',
          invoiceDate: '2026-10-23',
          documentNumber: '12591324',
        },
        existing
      ).severity
    ).toBe('none');

    // Edição do próprio rateio não se autobloqueia
    expect(
      evaluateDuplicateRisk(
        {
          schoolId: 'school-a',
          supplierId: 'sup-1',
          type: 'Saída',
          value: 1000,
          date: '2026-08-05',
          invoiceDate: '2026-08-05',
          documentNumber: '500',
          editingBatchId: 'batch-1',
        },
        existing
      ).severity
    ).toBe('none');

    // Novo lançamento igual ao total agregado do rateio (600 + 400 = 1000) é bloqueado
    const batchDup = evaluateDuplicateRisk(
      {
        schoolId: 'school-a',
        supplierId: 'sup-1',
        type: 'Saída',
        value: 1000,
        date: '2026-08-05',
        invoiceDate: '2026-08-05',
        documentNumber: '500',
      },
      existing
    );
    expect(batchDup.severity).toBe('block');
    expect(batchDup.matches).toHaveLength(1);
    expect(batchDup.matches[0]?.existing.value).toBe(1000);
  });

  it('avisos inline onBlur de NF e Pagamento respeitam estritamente a mesma escola', () => {
    const existing = [
      makeEntry({ id: 'e1', school_id: 'school-a', supplier_id: 'sup-1', document_number: '000271', auth_number: '000078' }),
      makeEntry({ id: 'e2', school_id: 'school-b', supplier_id: 'sup-1', document_number: '999', auth_number: '55555' }),
    ];

    expect(findInlineInvoiceMatches('school-a', 'sup-1', '271', existing)).toHaveLength(1);
    expect(findInlineInvoiceMatches('school-a', 'sup-1', '999', existing)).toHaveLength(0);

    expect(findInlinePaymentMatches('school-a', '78', existing)).toHaveLength(1);
    expect(findInlinePaymentMatches('school-a', '55555', existing)).toHaveLength(0);
  });
});
