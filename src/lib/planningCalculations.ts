import { AnnualPlanItem, AnnualPlanRevenue } from '../types';
import { parsePeriodSortKey } from './semesterClosureUtils';

export interface PlanningEntryInput {
  id: string;
  school_id?: string | null;
  program_id?: string | null;
  rubric_id?: string | null;
  nature?: string | null;
  type: 'Entrada' | 'Saída';
  category?: string | null;
  status?: string | null;
  is_suspended?: boolean | null;
  date?: string | null;
  value: number | string;
  plan_item_id?: string | null;
}

export interface PlanningReprogrammedInput {
  id?: string;
  school_id?: string | null;
  program_id?: string | null;
  rubric_id?: string | null;
  nature?: string | null;
  period?: string | null;
  value: number | string;
}

export interface ProgramBudgetRow {
  key: string;
  programId: string;
  programName: string;
  nature: 'Custeio' | 'Capital';
  revenueId?: string;
  reprogrammedOpening: number;
  estimatedRevenue: number;
  expectedInstallments: number;
  notes?: string | null;
  totalPredictedAvailable: number;
  actualCredited: number;
  actualYields: number;
  totalActualAvailable: number;
  plannedAllocated: number;
  freeToAllocate: number;
  allocationPct: number;
  actualSpent: number;
  executionPct: number;
  isOverAllocated: boolean;
  isOverSpent: boolean;
}

export interface EnrichedPlanItem extends AnnualPlanItem {
  programName: string;
  rubricName: string;
  linkedExecuted: number;
  linkedEntriesCount: number;
  itemBalance: number;
  itemExecutionPct: number;
  isOverPlanned: boolean;
}

export interface RubricComparisonRow {
  key: string;
  programId: string;
  programName: string;
  rubricId: string | null;
  rubricName: string;
  nature: 'Custeio' | 'Capital';
  plannedTotal: number;
  actualSpentTotal: number;
  linkedSpentTotal: number;
  unlinkedSpentTotal: number;
  variance: number; // plannedTotal - actualSpentTotal (negative = overspent)
  executionPct: number;
  itemsCount: number;
  isOverBudget: boolean;
}

export interface PlanningDashboardSummary {
  reprogrammedTotal: number;
  estimatedRevenueTotal: number;
  totalPredictedAvailable: number;
  actualCreditedTotal: number;
  actualYieldsTotal: number;
  totalAllocated: number;
  freeToAllocate: number;
  allocationPct: number;
  actualSpentTotal: number;
  linkedSpentTotal: number;
  executionPct: number;
  overAllocatedProgramsCount: number;
  overBudgetRubricsCount: number;
  activeItemsCount: number;
  completedItemsCount: number;
}

export interface AnnualPlanningMetrics {
  summary: PlanningDashboardSummary;
  programRows: ProgramBudgetRow[];
  items: EnrichedPlanItem[];
  rubricComparisons: RubricComparisonRow[];
}

const round2 = (n: number): number => Number((Number(n) || 0).toFixed(2));

const normalizeNature = (raw?: string | null): 'Custeio' | 'Capital' => {
  const n = String(raw || '').trim().toLowerCase();
  return n === 'capital' ? 'Capital' : 'Custeio';
};

const isExcludedEntry = (entry: PlanningEntryInput): boolean => {
  if (entry.is_suspended) return true;
  const st = String(entry.status || '').trim().toLowerCase();
  return st === 'estornado' || st === 'estornada' || st === 'cancelado' || st === 'cancelada';
};

/**
 * Pure calculation engine for the Annual Planning module.
 * Combines:
 * 1. Opening reprogrammed balances for `year` (without altering real balances)
 * 2. Estimated annual revenues (`annual_plan_revenues`) vs actual credits (`financial_entries` Entrada)
 * 3. Planned item allocations (`annual_plan_items`) with optional direct entry linking (`plan_item_id`)
 * 4. Automatic consolidated Planned vs Actual comparison grouped by (program_id, rubric_id, nature)
 */
export const calculateAnnualPlanningMetrics = (params: {
  year: number;
  revenues: AnnualPlanRevenue[];
  items: AnnualPlanItem[];
  entries: PlanningEntryInput[];
  reprogrammedBalances: PlanningReprogrammedInput[];
  programs: Array<{ id: string; name: string }>;
  rubrics: Array<{ id: string; name: string }>;
  programFilterId?: string;
}): AnnualPlanningMetrics => {
  const {
    year,
    revenues,
    items,
    entries,
    reprogrammedBalances,
    programs,
    rubrics,
    programFilterId,
  } = params;

  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const openingExactKey = year * 10 + 1; // e.g. 2026.1
  const prevEndKey = (year - 1) * 10 + 2; // e.g. 2025.2

  const programNameMap = new Map<string, string>();
  programs.forEach((p) => programNameMap.set(p.id, p.name));

  const rubricNameMap = new Map<string, string>();
  rubrics.forEach((r) => rubricNameMap.set(r.id, r.name));

  const matchesProgram = (programId?: string | null) =>
    !programFilterId || programId === programFilterId;

  const activeEntries = (entries || []).filter((e) => !isExcludedEntry(e) && matchesProgram(e.program_id));
  const yearEntries = activeEntries.filter((e) => {
    const d = String(e.date || '').slice(0, 10);
    return d >= yearStart && d <= yearEnd;
  });
  const priorEntries = activeEntries.filter((e) => {
    const d = String(e.date || '').slice(0, 10);
    return Boolean(d) && d < yearStart;
  });

  // 1. Opening reprogrammed balance per (program_id, nature)
  const filteredReprog = (reprogrammedBalances || []).filter((r) => matchesProgram(r.program_id));
  const hasExactOpening = filteredReprog.some((r) => parsePeriodSortKey(r.period) === openingExactKey);

  const openingByProgNature = new Map<string, number>();
  const addOpening = (programId: string, nature: 'Custeio' | 'Capital', delta: number) => {
    const key = `${programId}::${nature}`;
    openingByProgNature.set(key, round2((openingByProgNature.get(key) || 0) + delta));
  };

  filteredReprog.forEach((r) => {
    if (!r.program_id) return;
    const pKey = parsePeriodSortKey(r.period);
    const shouldInclude = hasExactOpening
      ? pKey === openingExactKey
      : pKey !== null && pKey <= prevEndKey;
    if (!shouldInclude) return;
    addOpening(r.program_id, normalizeNature(r.nature), Number(r.value) || 0);
  });

  if (!hasExactOpening) {
    priorEntries.forEach((e) => {
      if (!e.program_id) return;
      const val = Math.abs(Number(e.value) || 0);
      const delta = e.type === 'Entrada' ? val : -val;
      addOpening(e.program_id, normalizeNature(e.nature), delta);
    });
  }

  // Clamp negative prior carryover to 0 only when showing available opening? Keep real value so deficits stay visible.

  // 2. Actual credits, yields, and expenses in the target year per (program_id, nature)
  const actualCreditedByPN = new Map<string, number>();
  const actualYieldsByPN = new Map<string, number>();
  const actualSpentByPN = new Map<string, number>();

  // Direct linked execution per plan_item_id
  const linkedByItemId = new Map<string, { sum: number; count: number }>();

  // Consolidated expenses per (program_id, rubric_id, nature)
  const spentByPRN = new Map<string, { total: number; linked: number }>();

  yearEntries.forEach((e) => {
    if (!e.program_id) return;
    const nat = normalizeNature(e.nature);
    const pnKey = `${e.program_id}::${nat}`;
    const absVal = Math.abs(Number(e.value) || 0);
    const catUpper = String(e.category || '').trim().toUpperCase();

    if (e.type === 'Entrada') {
      if (catUpper.includes('RENDIMENTO')) {
        actualYieldsByPN.set(pnKey, round2((actualYieldsByPN.get(pnKey) || 0) + absVal));
      } else {
        actualCreditedByPN.set(pnKey, round2((actualCreditedByPN.get(pnKey) || 0) + absVal));
      }
    } else {
      actualSpentByPN.set(pnKey, round2((actualSpentByPN.get(pnKey) || 0) + absVal));

      if (e.plan_item_id) {
        const prev = linkedByItemId.get(e.plan_item_id) || { sum: 0, count: 0 };
        linkedByItemId.set(e.plan_item_id, {
          sum: round2(prev.sum + absVal),
          count: prev.count + 1,
        });
      }

      const prnKey = `${e.program_id}::${e.rubric_id || 'NONE'}::${nat}`;
      const prevPrn = spentByPRN.get(prnKey) || { total: 0, linked: 0 };
      spentByPRN.set(prnKey, {
        total: round2(prevPrn.total + absVal),
        linked: round2(prevPrn.linked + (e.plan_item_id ? absVal : 0)),
      });
    }
  });

  // 3. Enrich planned items & aggregate allocations
  const filteredItems = (items || []).filter((it) => matchesProgram(it.program_id));
  const allocatedByPN = new Map<string, number>();
  const plannedByPRN = new Map<string, { sum: number; count: number; programId: string; rubricId: string | null; nature: 'Custeio' | 'Capital' }>();

  const enrichedItems: EnrichedPlanItem[] = filteredItems.map((it) => {
    const nat = normalizeNature(it.nature);
    const plannedAmount = round2(Math.max(0, Number(it.planned_amount) || 0));
    const linked = linkedByItemId.get(it.id) || { sum: 0, count: 0 };
    const isCanceled = it.status === 'Cancelado';

    if (!isCanceled) {
      const pnKey = `${it.program_id}::${nat}`;
      allocatedByPN.set(pnKey, round2((allocatedByPN.get(pnKey) || 0) + plannedAmount));

      const prnKey = `${it.program_id}::${it.rubric_id || 'NONE'}::${nat}`;
      const prev = plannedByPRN.get(prnKey) || {
        sum: 0,
        count: 0,
        programId: it.program_id,
        rubricId: it.rubric_id || null,
        nature: nat,
      };
      plannedByPRN.set(prnKey, {
        ...prev,
        sum: round2(prev.sum + plannedAmount),
        count: prev.count + 1,
      });
    }

    const itemBalance = round2(plannedAmount - linked.sum);
    const itemExecutionPct = plannedAmount > 0 ? round2((linked.sum / plannedAmount) * 100) : 0;

    return {
      ...it,
      nature: nat,
      planned_amount: plannedAmount,
      programName: programNameMap.get(it.program_id) || 'Programa',
      rubricName: it.rubric_id ? (rubricNameMap.get(it.rubric_id) || 'Rubrica') : 'Geral',
      linkedExecuted: linked.sum,
      linkedEntriesCount: linked.count,
      itemBalance,
      itemExecutionPct,
      isOverPlanned: !isCanceled && plannedAmount > 0 && linked.sum > plannedAmount + 0.05,
    };
  });

  // 4. Build Program + Nature budget rows (union of revenues, opening balances, items, and year entries)
  const filteredRevenues = (revenues || []).filter((rev) => matchesProgram(rev.program_id));
  const revenueByPN = new Map<string, AnnualPlanRevenue>();
  filteredRevenues.forEach((rev) => {
    revenueByPN.set(`${rev.program_id}::${normalizeNature(rev.nature)}`, rev);
  });

  const allPNKeys = new Set<string>([
    ...revenueByPN.keys(),
    ...openingByProgNature.keys(),
    ...allocatedByPN.keys(),
    ...actualCreditedByPN.keys(),
    ...actualYieldsByPN.keys(),
    ...actualSpentByPN.keys(),
  ]);

  const programRows: ProgramBudgetRow[] = Array.from(allPNKeys)
    .map((key) => {
      const [programId, natStr] = key.split('::');
      const nature = normalizeNature(natStr);
      const rev = revenueByPN.get(key);
      const reprogrammedOpening = round2(openingByProgNature.get(key) || 0);
      const estimatedRevenue = round2(Number(rev?.estimated_amount) || 0);
      const totalPredictedAvailable = round2(reprogrammedOpening + estimatedRevenue);
      const actualCredited = round2(actualCreditedByPN.get(key) || 0);
      const actualYields = round2(actualYieldsByPN.get(key) || 0);
      const totalActualAvailable = round2(reprogrammedOpening + actualCredited + actualYields);
      const plannedAllocated = round2(allocatedByPN.get(key) || 0);
      const freeToAllocate = round2(totalPredictedAvailable - plannedAllocated);
      const allocationPct =
        totalPredictedAvailable > 0 ? round2((plannedAllocated / totalPredictedAvailable) * 100) : plannedAllocated > 0 ? 100 : 0;
      const actualSpent = round2(actualSpentByPN.get(key) || 0);
      const executionPct =
        plannedAllocated > 0 ? round2((actualSpent / plannedAllocated) * 100) : actualSpent > 0 ? 100 : 0;

      return {
        key,
        programId: programId!,
        programName: programNameMap.get(programId!) || 'Programa',
        nature,
        revenueId: rev?.id,
        reprogrammedOpening,
        estimatedRevenue,
        expectedInstallments: rev?.expected_installments || 1,
        notes: rev?.notes || null,
        totalPredictedAvailable,
        actualCredited,
        actualYields,
        totalActualAvailable,
        plannedAllocated,
        freeToAllocate,
        allocationPct,
        actualSpent,
        executionPct,
        isOverAllocated: freeToAllocate < -0.05,
        isOverSpent: plannedAllocated > 0 && actualSpent > plannedAllocated + 0.05,
      };
    })
    .filter((row) =>
      Math.abs(row.reprogrammedOpening) > 0.005 ||
      row.estimatedRevenue > 0 ||
      row.plannedAllocated > 0 ||
      row.actualCredited > 0 ||
      row.actualYields > 0 ||
      row.actualSpent > 0 ||
      Boolean(row.revenueId)
    )
    .sort((a, b) => {
      const nameCmp = a.programName.localeCompare(b.programName, 'pt-BR');
      if (nameCmp !== 0) return nameCmp;
      return a.nature.localeCompare(b.nature, 'pt-BR');
    });

  // 5. Consolidated Planned vs Actual by (program_id, rubric_id, nature)
  const allPRNKeys = new Set<string>([...plannedByPRN.keys(), ...spentByPRN.keys()]);
  const rubricComparisons: RubricComparisonRow[] = Array.from(allPRNKeys)
    .map((key) => {
      const [programId, rubricRaw, natStr] = key.split('::');
      const rubricId = rubricRaw === 'NONE' ? null : rubricRaw!;
      const nature = normalizeNature(natStr);
      const planned = plannedByPRN.get(key);
      const spent = spentByPRN.get(key) || { total: 0, linked: 0 };
      const plannedTotal = round2(planned?.sum || 0);
      const actualSpentTotal = round2(spent.total);
      const linkedSpentTotal = round2(spent.linked);
      const unlinkedSpentTotal = round2(Math.max(0, actualSpentTotal - linkedSpentTotal));
      const variance = round2(plannedTotal - actualSpentTotal);
      const executionPct =
        plannedTotal > 0 ? round2((actualSpentTotal / plannedTotal) * 100) : actualSpentTotal > 0 ? 100 : 0;

      return {
        key,
        programId: programId!,
        programName: programNameMap.get(programId!) || 'Programa',
        rubricId,
        rubricName: rubricId ? (rubricNameMap.get(rubricId) || 'Rubrica') : 'Sem Rubrica / Geral',
        nature,
        plannedTotal,
        actualSpentTotal,
        linkedSpentTotal,
        unlinkedSpentTotal,
        variance,
        executionPct,
        itemsCount: planned?.count || 0,
        isOverBudget: variance < -0.05,
      };
    })
    .filter((row) => row.plannedTotal > 0 || row.actualSpentTotal > 0)
    .sort((a, b) => {
      const pCmp = a.programName.localeCompare(b.programName, 'pt-BR');
      if (pCmp !== 0) return pCmp;
      const nCmp = a.nature.localeCompare(b.nature, 'pt-BR');
      if (nCmp !== 0) return nCmp;
      return a.rubricName.localeCompare(b.rubricName, 'pt-BR');
    });

  // 6. Executive summary
  const reprogrammedTotal = round2(programRows.reduce((acc, r) => acc + r.reprogrammedOpening, 0));
  const estimatedRevenueTotal = round2(programRows.reduce((acc, r) => acc + r.estimatedRevenue, 0));
  const totalPredictedAvailable = round2(reprogrammedTotal + estimatedRevenueTotal);
  const actualCreditedTotal = round2(programRows.reduce((acc, r) => acc + r.actualCredited, 0));
  const actualYieldsTotal = round2(programRows.reduce((acc, r) => acc + r.actualYields, 0));
  const totalAllocated = round2(programRows.reduce((acc, r) => acc + r.plannedAllocated, 0));
  const freeToAllocate = round2(totalPredictedAvailable - totalAllocated);
  const allocationPct =
    totalPredictedAvailable > 0 ? round2((totalAllocated / totalPredictedAvailable) * 100) : totalAllocated > 0 ? 100 : 0;
  const actualSpentTotal = round2(programRows.reduce((acc, r) => acc + r.actualSpent, 0));
  const linkedSpentTotal = round2(enrichedItems.reduce((acc, it) => acc + it.linkedExecuted, 0));
  const executionPct =
    totalAllocated > 0 ? round2((actualSpentTotal / totalAllocated) * 100) : actualSpentTotal > 0 ? 100 : 0;

  return {
    summary: {
      reprogrammedTotal,
      estimatedRevenueTotal,
      totalPredictedAvailable,
      actualCreditedTotal,
      actualYieldsTotal,
      totalAllocated,
      freeToAllocate,
      allocationPct,
      actualSpentTotal,
      linkedSpentTotal,
      executionPct,
      overAllocatedProgramsCount: programRows.filter((r) => r.isOverAllocated).length,
      overBudgetRubricsCount: rubricComparisons.filter((r) => r.isOverBudget).length,
      activeItemsCount: enrichedItems.filter((it) => it.status !== 'Cancelado').length,
      completedItemsCount: enrichedItems.filter((it) => it.status === 'Concluído').length,
    },
    programRows,
    items: enrichedItems,
    rubricComparisons,
  };
};
