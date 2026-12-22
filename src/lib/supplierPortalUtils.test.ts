import { describe, it, expect } from 'vitest';
import {
  buildSupplierInvoices,
  buildSupplierStatementCSV,
  calculateSupplierPortalStats,
  filterSupplierInvoices,
  generateSupplierStatementHTML,
  groupSupplierSummaryBySchool,
} from './supplierPortalUtils';

describe('supplierPortalUtils', () => {
  const entries = [
    // Paid invoice with accountability process
    {
      id: 'e-1',
      supplier_id: 'sup-1',
      school_id: 'sch-1',
      program_id: 'prog-1',
      type: 'Saída',
      status: 'Pago',
      is_suspended: false,
      date: '2026-11-12',
      invoice_date: '2026-11-12',
      payment_date: '2026-11-15',
      document_number: '101',
      description: 'AQUISIÇÃO DE SERVIÇOS DE INFORMÁTICA',
      value: -2830,
      nature: 'Custeio',
      schools: { name: 'MANOEL DE MATOS' },
      programs: { name: 'PDDE MANUTENÇÃO' },
      rubrics: { name: 'Manutenção' },
      suppliers: { id: 'sup-1', name: 'EMPRESA ALPHA LTDA', cnpj: '11.111.111/0001-11' },
      payment_methods: { name: 'PIX' },
      attachments: [
        { name: 'Comprovante PIX', url: 'https://cdn/comp1.pdf', category: 'Comprovante' },
        { name: 'Dossiê Assinado.pdf', url: 'https://cdn/dossie1.pdf', category: 'Prestação Completa' },
      ],
    },
    // Pending rateio split into 2 entries -> MUST unify into 1 invoice of R$ 7.949,23 without accountability process yet
    {
      id: 'e-2a',
      supplier_id: 'sup-2',
      batch_id: 'batch-1',
      school_id: 'sch-2',
      program_id: 'prog-2',
      type: 'Saída',
      status: 'Pendente',
      is_suspended: false,
      date: '2026-12-11',
      invoice_date: '2026-12-11',
      document_number: '202',
      description: '3 BEBEDOUROS, 1 VENTILADOR E 2 IMPRESSORAS - CAPITAL',
      value: -4000,
      nature: 'Capital',
      schools: { name: 'JUVENAL LOPES' },
      programs: { name: 'ESCOLA DA HORA' },
      rubrics: { name: 'Capital' },
      suppliers: { id: 'sup-2', name: 'EMPRESA BETA LTDA', cnpj: '22.222.222/0001-22' },
      attachments: [{ name: 'NF 202', url: 'https://cdn/nf202.pdf', category: 'Nota Fiscal' }],
    },
    {
      id: 'e-2b',
      supplier_id: 'sup-2',
      batch_id: 'batch-1',
      school_id: 'sch-2',
      program_id: 'prog-2',
      type: 'Saída',
      status: 'Pendente',
      is_suspended: false,
      date: '2026-12-11',
      invoice_date: '2026-12-11',
      document_number: '202',
      description: '3 BEBEDOUROS, 1 VENTILADOR E 2 IMPRESSORAS - AÇÕES DEMOCRÁTICAS',
      value: -3949.23,
      nature: 'Capital',
      schools: { name: 'JUVENAL LOPES' },
      programs: { name: 'ESCOLA DA HORA' },
      rubrics: { name: 'Ações Democráticas' },
      attachments: [],
    },
    // Suspended entry MUST be hidden from supplier
    {
      id: 'e-susp',
      school_id: 'sch-1',
      program_id: 'prog-1',
      type: 'Saída',
      status: 'Pendente',
      is_suspended: true,
      date: '2026-12-01',
      description: 'REGISTRO SUSPENSO',
      value: -5000,
      schools: { name: 'MANOEL DE MATOS' },
    },
    // Estornado entry MUST NOT count in Faturado/Recebido/A Receber
    {
      id: 'e-est',
      school_id: 'sch-1',
      program_id: 'prog-1',
      type: 'Saída',
      status: 'Estornado',
      is_suspended: false,
      date: '2026-10-01',
      description: 'NOTA ESTORNADA',
      value: -1000,
      schools: { name: 'MANOEL DE MATOS' },
    },
  ];

  const processes = [
    {
      id: 'proc-1',
      financial_entry_id: 'e-1',
      status: 'Concluído',
      is_suspended: false,
      attachments: [{ name: 'NF 101', url: 'https://cdn/nf101.pdf', category: 'Nota Fiscal' }],
      accountability_quotes: [{ supplier_id: 'sup-1', is_winner: true, total_value: 2830 }],
    },
  ];

  it('unifica rateios em nota unica com valores positivos, vincula prestacao, libera todos anexos e suporta multiplas empresas', () => {
    const invoices = buildSupplierInvoices({ entries, processes, supplierIds: ['sup-1', 'sup-2'] });
    // 3 records: e-1 (pago), batch-1 (a_receber, unified), e-est (estornado). e-susp excluded.
    expect(invoices).toHaveLength(3);

    const pendingRateio = invoices.find((i) => i.batchId === 'batch-1')!;
    expect(pendingRateio.isRateio).toBe(true);
    expect(pendingRateio.value).toBe(7949.23);
    expect(pendingRateio.paymentState).toBe('a_receber');
    expect(pendingRateio.hasProcess).toBe(false);
    expect(pendingRateio.hasNotaFiscal).toBe(true);
    expect(pendingRateio.supplierId).toBe('sup-2');
    expect(pendingRateio.supplierName).toBe('EMPRESA BETA LTDA');

    const paid = invoices.find((i) => i.id === 'e-1')!;
    expect(paid.value).toBe(2830);
    expect(paid.paymentState).toBe('pago');
    expect(paid.hasProcess).toBe(true);
    expect(paid.hasComprovante).toBe(true);
    expect(paid.hasNotaFiscal).toBe(true);
    expect(paid.hasPrestacaoCompleta).toBe(true);
    expect(paid.myQuoteIndex).toBe(0);
    expect(paid.supplierId).toBe('sup-1');
    expect(paid.supplierName).toBe('EMPRESA ALPHA LTDA');
    // Supplier now has full access to all accountability attachments of their own invoices
    expect(paid.attachments.some((a) => a.category === 'Prestação Completa')).toBe(true);

    // Filter by specific linked company vs consolidated
    const onlyBeta = filterSupplierInvoices(invoices, {
      supplierId: 'sup-2',
      schoolId: '',
      programId: '',
      paymentState: 'all',
      startDate: '',
      endDate: '',
      search: '',
    });
    expect(onlyBeta).toHaveLength(1);
    expect(onlyBeta[0]?.id).toBe('e-2a');
  });

  it('calcula KPIs positivos (Faturado, Recebido, A Receber e Contratos) e resumo por escola', () => {
    const invoices = buildSupplierInvoices({ entries, processes, supplierId: 'sup-1' });
    const contracts = [
      { id: 'c-1', status: 'Ativo', total_value: 1200, executed_value: 900 },
      { id: 'c-2', status: 'Encerrado', total_value: 1200, executed_value: 1200 },
    ];

    const stats = calculateSupplierPortalStats(invoices, contracts);
    expect(stats.totalFaturado).toBe(10779.23);
    expect(stats.totalRecebido).toBe(2830);
    expect(stats.totalAReceber).toBe(7949.23);
    expect(stats.paidCount).toBe(1);
    expect(stats.pendingCount).toBe(1);
    expect(stats.estornadoCount).toBe(1);
    expect(stats.activeContractsCount).toBe(1);
    expect(stats.contractsRemainingBalance).toBe(300);

    // School summary sorts schools with pending A Receber first
    const bySchool = groupSupplierSummaryBySchool(invoices);
    expect(bySchool).toHaveLength(2);
    expect(bySchool[0]!.schoolId).toBe('sch-2');
    expect(bySchool[0]!.totalAReceber).toBe(7949.23);
    expect(bySchool[1]!.schoolId).toBe('sch-1');
    expect(bySchool[1]!.totalRecebido).toBe(2830);
  });

  it('filtra por valor total da nota, situacao de pagamento e gera CSV e HTML de extrato', () => {
    const invoices = buildSupplierInvoices({ entries, processes, supplierId: 'sup-1' });
    const byValue = filterSupplierInvoices(invoices, {
      schoolId: '',
      programId: '',
      paymentState: 'all',
      startDate: '',
      endDate: '',
      search: '7.949,23',
    });
    expect(byValue).toHaveLength(1);
    expect(byValue[0]!.batchId).toBe('batch-1');

    const stats = calculateSupplierPortalStats(invoices, []);
    const csv = buildSupplierStatementCSV(invoices);
    expect(csv).toContain('Data NF');
    expect(csv).toContain('7949,23');
    expect(csv).toContain('A Receber');

    const html = generateSupplierStatementHTML({
      supplierName: 'JEFERSON RONAN DA SILVA',
      supplierCnpj: '12345678000190',
      invoices,
      stats,
    });
    expect(html).toContain('Extrato de Fornecimentos');
    expect(html).toContain('JEFERSON RONAN DA SILVA');
    expect(html).toContain('7.949,23');
  });
});
