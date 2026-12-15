import { describe, expect, it } from 'vitest';
import {
  filterRequiredPendingEntries,
  formatBatchRubricLabel,
  getBatchBaseDescription,
  getBatchTotalValue,
  groupAvailableEntriesByBatch,
  isMixedRubricBatch,
  isReversedEntryStatus,
} from './batchRateioUtils';
import { generateOrdemHTML, generateReciboHTML } from './documentTemplates';
import { ORDER_AUTHORIZATION_TEXTS, resolveOrdemAuthorizationText } from './orderAuthorizationText';
import { TransactionNature, TransactionStatus } from '../types';

describe('batchRateioUtils — rateio único na Prestação de Contas', () => {
  const rateioLines: any[] = [
    {
      id: 'entry-r1',
      school_id: 'school-1',
      program_id: 'prog-peh',
      rubric_id: 'rub-ad',
      batch_id: 'batch-impressora',
      date: '2026-06-20',
      invoice_date: '2026-06-20',
      payment_date: '2026-06-20',
      description: 'IMPRESSORA BROTHER L5512 - IMPRESSORA BROTHER L5512 - AÇÕES DEMOCRÁTICAS',
      value: -3652,
      type: 'Saída',
      status: TransactionStatus.CONSOLIDADO,
      category: 'Compra de Produtos',
      nature: TransactionNature.CAPITAL,
      document_number: '11801961',
      programs: { name: 'Escola da Hora' },
      rubrics: { name: 'Ações Democráticas  - CAPITAL' },
      schools: { name: 'MANOEL DE MATOS', cnpj: '00.000.000/0001-00', city: 'Maceió' },
      suppliers: { id: 'sup-1', name: 'JACKSON EDUARDO DA SILVA', cnpj: '11.111.111/0001-11' },
    },
    {
      id: 'entry-r2',
      school_id: 'school-1',
      program_id: 'prog-peh',
      rubric_id: null,
      batch_id: 'batch-impressora',
      date: '2026-06-20',
      invoice_date: '2026-06-20',
      payment_date: '2026-06-20',
      description: 'IMPRESSORA BROTHER L5512 - IMPRESSORA BROTHER L5512 - CAPITAL',
      value: -3652,
      type: 'Saída',
      status: TransactionStatus.CONSOLIDADO,
      category: 'Compra de Produtos',
      nature: TransactionNature.CAPITAL,
      document_number: '11801961',
      programs: { name: 'Escola da Hora' },
      rubrics: null,
      schools: { name: 'MANOEL DE MATOS', cnpj: '00.000.000/0001-00', city: 'Maceió' },
      suppliers: { id: 'sup-1', name: 'JACKSON EDUARDO DA SILVA', cnpj: '11.111.111/0001-11' },
    },
    {
      id: 'entry-single',
      school_id: 'school-1',
      program_id: 'prog-peh',
      rubric_id: null,
      batch_id: null,
      date: '2026-06-25',
      description: 'COMPRA AVULSA',
      value: -500,
      type: 'Saída',
      status: TransactionStatus.PAGO,
      category: 'Compra de Produtos',
      nature: TransactionNature.CUSTEIO,
      programs: { name: 'Escola da Hora' },
    },
  ];

  it('agrupa todas as linhas de um mesmo batch_id em 1 único lançamento selecionável com o valor total da nota', () => {
    const grouped = groupAvailableEntriesByBatch(rateioLines, new Set());
    expect(grouped).toHaveLength(2);

    const rateio = grouped.find((e) => e.batch_id === 'batch-impressora')!;
    expect(rateio).toBeTruthy();
    expect(rateio.batch_count).toBe(2);
    expect(rateio.batch_total_value).toBe(7304);
    expect(rateio.batch_display_description).toBe('IMPRESSORA BROTHER L5512');
    expect(rateio.batch_rubrics).toEqual(['Ações Democráticas - CAPITAL', 'Capital']);
    // Preserves primary row's individual value so ValueCounter (selected + siblings) never double-counts
    expect(Math.abs(rateio.value)).toBe(3652);
  });

  it('bloqueia TODO o batch_id da lista de disponíveis se qualquer uma das linhas já tiver prestação de contas', () => {
    const grouped = groupAvailableEntriesByBatch(rateioLines, new Set(['entry-r1']));
    expect(grouped).toHaveLength(1);
    expect(grouped[0]!.id).toBe('entry-single');
  });

  it('gera cabeçalho combinado (Opção A) e aplica a fundamentação do Programa principal na Ordem de Compra em rateio misto', () => {
    const batchEntries = rateioLines.slice(0, 2);
    expect(isMixedRubricBatch(batchEntries)).toBe(true);
    expect(formatBatchRubricLabel(batchEntries[0], batchEntries)).toBe(
      'Ações Democráticas - CAPITAL / Capital'
    );
    expect(getBatchBaseDescription(batchEntries)).toBe('IMPRESSORA BROTHER L5512');
    expect(getBatchTotalValue(batchEntries[0], batchEntries)).toBe(7304);

    const process = {
      id: 'proc-rateio-1',
      status: 'Em Andamento',
      financial_entries: batchEntries[0],
      batch_entries: batchEntries,
      accountability_items: [
        { description: 'IMPRESSORA BROTHER L5512', quantity: 2, unit: 'UNID', winner_unit_price: 3652 },
      ],
      accountability_quotes: [
        { supplier_name: 'JACKSON EDUARDO DA SILVA', supplier_cnpj: '11.111.111/0001-11', is_winner: true, total_value: 7304 },
      ],
    };

    const resolved = resolveOrdemAuthorizationText(process);
    expect(resolved.programKey).toBe('ESCOLA_DA_HORA');
    expect(resolved.text).toBe(ORDER_AUTHORIZATION_TEXTS.ESCOLA_DA_HORA_PRODUTOS);

    const ordemHtml = generateOrdemHTML(process);
    expect(ordemHtml).toContain('ESCOLA DA HORA - AÇÕES DEMOCRÁTICAS - CAPITAL / CAPITAL');
    expect(ordemHtml).toContain('Portaria/SEDUC nº 7.258/2026');
    expect(ordemHtml).toContain('7.304,00');

    const reciboHtml = generateReciboHTML(process);
    expect(reciboHtml).toContain('ESCOLA DA HORA - AÇÕES DEMOCRÁTICAS - CAPITAL / CAPITAL');
    expect(reciboHtml).toContain('7.304,00');
  });

  it('mantém lançamentos Estornados como opcionais (fora do alerta obrigatório) e oculta os marcados como skip_accountability', () => {
    const entries: any[] = [
      ...rateioLines,
      {
        id: 'entry-estornado-opcional',
        school_id: 'school-1',
        program_id: 'prog-peh',
        date: '2026-06-26',
        description: 'PAGAMENTO ESTORNADO OPCIONAL',
        value: -300,
        type: 'Saída',
        status: TransactionStatus.ESTORNADO,
        skip_accountability: false,
        category: 'Compra de Produtos',
        nature: TransactionNature.CUSTEIO,
      },
      {
        id: 'entry-estornado-dispensado',
        school_id: 'school-1',
        program_id: 'prog-peh',
        date: '2026-06-27',
        description: 'PAGAMENTO ESTORNADO DISPENSADO',
        value: -450,
        type: 'Saída',
        status: TransactionStatus.ESTORNADO,
        skip_accountability: true,
        category: 'Compra de Produtos',
        nature: TransactionNature.CUSTEIO,
      },
      {
        id: 'entry-batch-skip-1',
        school_id: 'school-1',
        program_id: 'prog-peh',
        batch_id: 'batch-skipped',
        date: '2026-06-28',
        description: 'RATEIO ESTORNADO - ITEM 1',
        value: -100,
        type: 'Saída',
        status: TransactionStatus.ESTORNADO,
        skip_accountability: true,
        category: 'Compra de Produtos',
        nature: TransactionNature.CUSTEIO,
      },
      {
        id: 'entry-batch-skip-2',
        school_id: 'school-1',
        program_id: 'prog-peh',
        batch_id: 'batch-skipped',
        date: '2026-06-28',
        description: 'RATEIO ESTORNADO - ITEM 2',
        value: -200,
        type: 'Saída',
        status: TransactionStatus.ESTORNADO,
        skip_accountability: false,
        category: 'Compra de Produtos',
        nature: TransactionNature.CAPITAL,
      },
    ];

    expect(isReversedEntryStatus(TransactionStatus.ESTORNADO)).toBe(true);
    expect(isReversedEntryStatus(TransactionStatus.PAGO)).toBe(false);

    const available = groupAvailableEntriesByBatch(entries, new Set());
    const availableIds = available.map((e) => e.id);

    // Optional Estornado stays selectable; skipped single & skipped batch are completely removed
    expect(availableIds).toContain('entry-estornado-opcional');
    expect(availableIds).not.toContain('entry-estornado-dispensado');
    expect(availableIds).not.toContain('entry-batch-skip-1');
    expect(availableIds).not.toContain('entry-batch-skip-2');

    // Mandatory pending count excludes optional Estornado entries
    const required = filterRequiredPendingEntries(available);
    const requiredIds = required.map((e) => e.id);
    expect(requiredIds).not.toContain('entry-estornado-opcional');
    expect(requiredIds).toContain('entry-single');
    expect(required).toHaveLength(2); // 1 batch + 1 single non-reversed
  });

  it('soma o valor de [SALDO] vinculado via parent_entry_id no lançamento principal e não lista o [SALDO] separadamente', () => {
    const partialEntries: any[] = [
      {
        id: 'entry-main-1454',
        school_id: 'school-1',
        program_id: 'prog-peh',
        date: '2026-05-21',
        description: 'MATERIAIS DE LIMPEZA',
        value: -1454.9,
        type: 'Saída',
        status: TransactionStatus.CONCILIADO,
        category: 'Compra de Produtos',
        nature: TransactionNature.CUSTEIO,
      },
      {
        id: 'entry-saldo-006',
        school_id: 'school-1',
        program_id: 'prog-peh',
        parent_entry_id: 'entry-main-1454',
        date: '2026-07-10',
        description: '[SALDO] MATERIAIS DE LIMPEZA',
        value: -0.06,
        type: 'Saída',
        status: TransactionStatus.PENDENTE,
        skip_accountability: true,
        category: 'Compra de Produtos',
        nature: TransactionNature.CUSTEIO,
      },
    ];

    const available = groupAvailableEntriesByBatch(partialEntries, new Set());
    expect(available).toHaveLength(1);
    expect(available[0]!.id).toBe('entry-main-1454');
    expect(available[0]!.batch_total_value).toBe(1454.96);
  });
});
