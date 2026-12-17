import { describe, it, expect } from 'vitest';
import { calculateAnnualPlanningMetrics } from './planningCalculations';
import { AnnualPlanItem, AnnualPlanRevenue } from '../types';

describe('planningCalculations', () => {
  const programs = [
    { id: 'prog-peh', name: 'Escola da Hora' },
    { id: 'prog-pnae', name: 'PNAE' },
  ];
  const rubrics = [
    { id: 'rub-manut', name: 'Manutenção' },
    { id: 'rub-net', name: 'Internet' },
    { id: 'rub-merenda', name: 'Merenda' },
  ];

  const revenues: AnnualPlanRevenue[] = [
    {
      id: 'rev-1',
      plan_id: 'plan-2026',
      program_id: 'prog-peh',
      nature: 'Custeio',
      estimated_amount: 10000,
      expected_installments: 2,
      created_at: '2026-01-01',
      updated_at: '2026-01-01',
    },
    {
      id: 'rev-2',
      plan_id: 'plan-2026',
      program_id: 'prog-pnae',
      nature: 'Custeio',
      estimated_amount: 8000,
      expected_installments: 10,
      created_at: '2026-01-01',
      updated_at: '2026-01-01',
    },
  ];

  const items: AnnualPlanItem[] = [
    {
      id: 'item-net',
      plan_id: 'plan-2026',
      program_id: 'prog-peh',
      rubric_id: 'rub-net',
      nature: 'Custeio',
      title: 'Internet Banda Larga (12 meses)',
      category: 'Serviços',
      planned_amount: 3600,
      priority: 'Alta',
      target_quarter: 'Anual',
      status: 'Em Execução',
      created_at: '2026-01-01',
      updated_at: '2026-01-01',
    },
    {
      id: 'item-manut',
      plan_id: 'plan-2026',
      program_id: 'prog-peh',
      rubric_id: 'rub-manut',
      nature: 'Custeio',
      title: 'Pintura e Reparos Elétricos',
      category: 'Manutenção',
      planned_amount: 6000,
      priority: 'Média',
      target_quarter: '2º Trim',
      status: 'Planejado',
      created_at: '2026-01-01',
      updated_at: '2026-01-01',
    },
    {
      id: 'item-cancel',
      plan_id: 'plan-2026',
      program_id: 'prog-peh',
      rubric_id: 'rub-manut',
      nature: 'Custeio',
      title: 'Item Cancelado (não conta na alocação)',
      category: 'Manutenção',
      planned_amount: 9999,
      priority: 'Baixa',
      target_quarter: '4º Trim',
      status: 'Cancelado',
      created_at: '2026-01-01',
      updated_at: '2026-01-01',
    },
  ];

  it('calcula saldo reprogramado + receita estimada, destinacao, saldo livre, vinculo por item e consolidado por rubrica', () => {
    const metrics = calculateAnnualPlanningMetrics({
      year: 2026,
      revenues,
      items,
      reprogrammedBalances: [
        { program_id: 'prog-peh', nature: 'Custeio', period: '2025.2', value: 2000 },
      ],
      entries: [
        // Real credits in 2026
        { id: 'e1', program_id: 'prog-peh', nature: 'Custeio', type: 'Entrada', category: 'Repasse / Crédito', status: 'Conciliado', date: '2026-03-10', value: 5000 },
        { id: 'e2', program_id: 'prog-peh', nature: 'Custeio', type: 'Entrada', category: 'Rendimento de Aplicação', status: 'Conciliado', date: '2026-03-31', value: 120.5 },
        // Expense directly linked to item-net
        { id: 'e3', program_id: 'prog-peh', rubric_id: 'rub-net', nature: 'Custeio', type: 'Saída', category: 'Serviços', status: 'Pago', date: '2026-04-05', value: -900, plan_item_id: 'item-net' },
        // Unlinked expense in rub-manut (counted in consolidated rubric comparison!)
        { id: 'e4', program_id: 'prog-peh', rubric_id: 'rub-manut', nature: 'Custeio', type: 'Saída', category: 'Manutenção', status: 'Pago', date: '2026-05-12', value: -6500 },
        // Suspended & Estornado entries MUST be ignored
        { id: 'e5', program_id: 'prog-peh', rubric_id: 'rub-net', nature: 'Custeio', type: 'Saída', status: 'Pago', is_suspended: true, date: '2026-05-15', value: -300, plan_item_id: 'item-net' },
        { id: 'e6', program_id: 'prog-peh', rubric_id: 'rub-net', nature: 'Custeio', type: 'Saída', status: 'Estornado', date: '2026-05-16', value: -300, plan_item_id: 'item-net' },
      ],
      programs,
      rubrics,
    });

    // Summary checks
    expect(metrics.summary.reprogrammedTotal).toBe(2000);
    expect(metrics.summary.estimatedRevenueTotal).toBe(18000);
    expect(metrics.summary.totalPredictedAvailable).toBe(20000);
    expect(metrics.summary.actualCreditedTotal).toBe(5000);
    expect(metrics.summary.actualYieldsTotal).toBe(120.5);
    // Canceled item (9999) is excluded from totalAllocated: 3600 + 6000 = 9600
    expect(metrics.summary.totalAllocated).toBe(9600);
    expect(metrics.summary.freeToAllocate).toBe(10400);
    expect(metrics.summary.actualSpentTotal).toBe(7400); // 900 + 6500
    expect(metrics.summary.linkedSpentTotal).toBe(900);

    // Program row for PEH Custeio
    const pehRow = metrics.programRows.find((r) => r.programId === 'prog-peh' && r.nature === 'Custeio')!;
    expect(pehRow.reprogrammedOpening).toBe(2000);
    expect(pehRow.totalPredictedAvailable).toBe(12000);
    expect(pehRow.plannedAllocated).toBe(9600);
    expect(pehRow.freeToAllocate).toBe(2400);
    expect(pehRow.isOverAllocated).toBe(false);

    // Linked item execution
    const netItem = metrics.items.find((i) => i.id === 'item-net')!;
    expect(netItem.linkedExecuted).toBe(900);
    expect(netItem.linkedEntriesCount).toBe(1);
    expect(netItem.itemBalance).toBe(2700);
    expect(netItem.itemExecutionPct).toBe(25);

    // Consolidated comparison by (Program + Rubric + Nature) detects overspending even on unlinked entries
    const manutComp = metrics.rubricComparisons.find((r) => r.rubricId === 'rub-manut')!;
    expect(manutComp.plannedTotal).toBe(6000);
    expect(manutComp.actualSpentTotal).toBe(6500);
    expect(manutComp.unlinkedSpentTotal).toBe(6500);
    expect(manutComp.variance).toBe(-500);
    expect(manutComp.isOverBudget).toBe(true);
    expect(metrics.summary.overBudgetRubricsCount).toBe(1);
  });

  it('sinaliza estouro de destinacao quando itens planejados ultrapassam o disponivel previsto', () => {
    const metrics = calculateAnnualPlanningMetrics({
      year: 2026,
      revenues: [revenues[1]!], // PNAE 8000
      items: [
        {
          ...items[0]!,
          id: 'item-over',
          program_id: 'prog-pnae',
          rubric_id: 'rub-merenda',
          planned_amount: 9500,
        },
      ],
      reprogrammedBalances: [],
      entries: [],
      programs,
      rubrics,
    });

    expect(metrics.summary.overAllocatedProgramsCount).toBe(1);
    expect(metrics.programRows[0]!.freeToAllocate).toBe(-1500);
    expect(metrics.programRows[0]!.isOverAllocated).toBe(true);
  });
});
