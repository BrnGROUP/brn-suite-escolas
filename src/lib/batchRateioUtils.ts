import { FinancialEntry } from '../types';

export interface BatchEntrySummary {
  id: string;
  batch_id?: string | null;
  value: number;
  nature?: string | null;
  description?: string | null;
  rubric_id?: string | null;
  rubric?: string | null;
  rubrics?: { name?: string | null } | null;
  programs?: { name?: string | null } | null;
  status?: string | null;
  is_reconciled?: boolean | null;
}

export interface GroupedAvailableEntry extends FinancialEntry {
  batch_entries?: BatchEntrySummary[];
  batch_rubrics?: string[];
  batch_total_value?: number;
  batch_count?: number;
  batch_display_description?: string;
}

const collapseSpaces = (value?: string | null): string =>
  (value || '').replace(/\s+/g, ' ').trim();

/**
 * Returns true when an entry represents a partial-payment remaining balance
 * (created automatically with the "[SALDO]" prefix during split bank reconciliation).
 * The accountability process already belongs to the primary invoice entry.
 */
export const isRemainingBalanceEntry = (description?: string | null): boolean =>
  String(description || '').trim().toUpperCase().startsWith('[SALDO]');

/**
 * Returns true when an entry has status Estornado / Cancelado.
 * Reversed entries do not require Prestação de Contas (accountability is optional).
 */
export const isReversedEntryStatus = (status?: string | null): boolean =>
  String(status || '').trim().toLowerCase().includes('estornado');

/**
 * Returns only entries that strictly require Prestação de Contas
 * (excludes entries explicitly marked skip_accountability and optional Estornado entries).
 */
export const filterRequiredPendingEntries = <
  T extends { status?: string | null; skip_accountability?: boolean | null }
>(
  entries: T[]
): T[] =>
  entries.filter((e) => !e.skip_accountability && !isReversedEntryStatus(e.status));

/**
 * Returns a clean label for a single entry inside a batch rateio:
 * prefers rubric name, falling back to economic nature (Custeio / Capital).
 */
export const getBatchItemRubricLabel = (entry?: BatchEntrySummary | null): string => {
  const rubricName = collapseSpaces(entry?.rubrics?.name || entry?.rubric);
  if (rubricName) return rubricName;
  const nature = collapseSpaces(entry?.nature);
  return nature || 'Geral';
};

/**
 * Formats the combined rubric header label for documents (Option A).
 * - For single non-batch entries: preserves exact single-rubric behavior (returns '' when no rubric).
 * - For batch rateios (> 1 entry): joins unique rubric/nature labels with ' / '.
 */
export const formatBatchRubricLabel = (
  primaryEntry?: any,
  batchEntries?: BatchEntrySummary[] | null,
  contract?: any
): string => {
  if (Array.isArray(batchEntries) && batchEntries.length > 1) {
    const seen = new Set<string>();
    const labels: string[] = [];
    for (const item of batchEntries) {
      const label = getBatchItemRubricLabel(item);
      const norm = label.toUpperCase();
      if (label && !seen.has(norm)) {
        seen.add(norm);
        labels.push(label);
      }
    }
    return labels.join(' / ');
  }

  return collapseSpaces(
    primaryEntry?.rubrics?.name || contract?.rubrics?.name || primaryEntry?.rubric
  );
};

/**
 * Returns true when a batch rateio combines entries from distinct rubrics
 * (e.g. a specific rubric + general nature, or two different rubrics).
 * Used so Ordem de Compra normative text follows the main program instead of a single partial rubric.
 */
export const isMixedRubricBatch = (batchEntries?: BatchEntrySummary[] | null): boolean => {
  if (!Array.isArray(batchEntries) || batchEntries.length <= 1) return false;
  const distinctKeys = new Set(
    batchEntries.map((item) => {
      const idOrName = collapseSpaces(item.rubric_id || item.rubrics?.name || item.rubric);
      return idOrName ? `rubric:${idOrName.toUpperCase()}` : `nature:${collapseSpaces(item.nature).toUpperCase() || 'GERAL'}`;
    })
  );
  return distinctKeys.size > 1;
};

/**
 * Extracts the shared base description for a batch rateio (stripping split item suffixes).
 */
export const getBatchBaseDescription = (entries: BatchEntrySummary[]): string => {
  if (!entries.length) return '';
  const descriptions = entries.map((e) => collapseSpaces(e.description)).filter(Boolean);
  if (descriptions.length === 0) return '';
  if (descriptions.length === 1) return descriptions[0]!;

  const firstParts = descriptions[0]!.split(' - ').map((p) => p.trim()).filter(Boolean);
  if (firstParts.length > 1) {
    const candidatePrefix = firstParts[0]!;
    const allSharePrefix = descriptions.every((d) =>
      d.toUpperCase().startsWith(`${candidatePrefix.toUpperCase()} -`)
    );
    if (allSharePrefix) {
      return candidatePrefix;
    }
  }

  return descriptions[0]!;
};

/**
 * Sums the absolute total value across all entries in a batch (or single entry).
 */
export const getBatchTotalValue = (
  primaryEntry?: any,
  batchEntries?: BatchEntrySummary[] | null
): number => {
  if (Array.isArray(batchEntries) && batchEntries.length > 1) {
    return Number(
      batchEntries.reduce((acc, item) => acc + Math.abs(Number(item.value) || 0), 0).toFixed(2)
    );
  }
  return Math.abs(Number(primaryEntry?.value) || 0);
};

/**
 * Filters out entries already linked to an accountability process (blocking the ENTIRE batch_id
 * if any line of that batch already has a process), and collapses remaining batch_id lines into
 * a single consolidated selectable entry representing the entire invoice.
 */
export const groupAvailableEntriesByBatch = (
  allOutflowEntries: FinancialEntry[],
  usedEntryIds: Set<string>
): GroupedAvailableEntry[] => {
  // 1. Identify every batch_id that already has an accountability process or was explicitly skipped
  const usedBatchIds = new Set<string>();
  const skippedBatchIds = new Set<string>();
  for (const entry of allOutflowEntries) {
    if (entry.batch_id && usedEntryIds.has(entry.id)) {
      usedBatchIds.add(entry.batch_id);
    }
    if (entry.batch_id && entry.skip_accountability) {
      skippedBatchIds.add(entry.batch_id);
    }
  }

  // 1b. Index partial-payment ([SALDO]) children by parent_entry_id so the primary entry reflects full invoice value
  const partialSumByParent = new Map<string, number>();
  for (const entry of allOutflowEntries) {
    if (entry.parent_entry_id) {
      const prev = partialSumByParent.get(entry.parent_entry_id) || 0;
      partialSumByParent.set(entry.parent_entry_id, Number((prev + Math.abs(Number(entry.value) || 0)).toFixed(2)));
    }
  }

  // 2. Filter eligible entries (non-skipped Estornado entries remain available as optional)
  const eligible = allOutflowEntries.filter(
    (e) =>
      !e.skip_accountability &&
      !e.parent_entry_id &&
      !usedEntryIds.has(e.id) &&
      (!e.batch_id || (!usedBatchIds.has(e.batch_id) && !skippedBatchIds.has(e.batch_id))) &&
      e.category !== 'Tarifa Bancária' &&
      e.category !== 'Rendimento de Aplicação' &&
      e.category !== 'Impostos / Tributos' &&
      !isRemainingBalanceEntry(e.description)
  );

  // 3. Group eligible rows sharing a batch_id into one representative entry
  const result: GroupedAvailableEntry[] = [];
  const batchBuckets = new Map<string, FinancialEntry[]>();

  for (const entry of eligible) {
    if (!entry.batch_id) {
      const extraPartial = partialSumByParent.get(entry.id) || 0;
      if (extraPartial > 0) {
        result.push({
          ...entry,
          batch_total_value: Number((Math.abs(Number(entry.value) || 0) + extraPartial).toFixed(2)),
        });
      } else {
        result.push(entry);
      }
      continue;
    }
    const bucket = batchBuckets.get(entry.batch_id);
    if (bucket) {
      bucket.push(entry);
    } else {
      batchBuckets.set(entry.batch_id, [entry]);
    }
  }

  for (const bucket of batchBuckets.values()) {
    if (bucket.length === 1) {
      result.push(bucket[0]!);
      continue;
    }
    const primary = bucket[0]!;
    const totalAbs = getBatchTotalValue(primary, bucket);
    const seen = new Set<string>();
    const batchRubrics: string[] = [];
    for (const item of bucket) {
      const label = getBatchItemRubricLabel(item);
      const key = label.toUpperCase();
      if (label && !seen.has(key)) {
        seen.add(key);
        batchRubrics.push(label);
      }
    }

    result.push({
      ...primary,
      batch_entries: bucket,
      batch_rubrics: batchRubrics,
      batch_total_value: totalAbs,
      batch_count: bucket.length,
      batch_display_description: getBatchBaseDescription(bucket),
    });
  }

  // Preserve descending date order
  result.sort((a, b) => {
    const da = new Date(a.payment_date || a.date || 0).getTime();
    const db = new Date(b.payment_date || b.date || 0).getTime();
    return db - da;
  });

  return result;
};
