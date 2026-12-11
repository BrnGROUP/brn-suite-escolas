import { TransactionStatus } from '../types';

export type DuplicateSeverity = 'none' | 'warn' | 'block';

export type DuplicateReasonCode =
  | 'EXACT_INVOICE_DUPLICATE'
  | 'EXACT_PAYMENT_DUPLICATE'
  | 'SAME_INVOICE_DIFFERENT_DETAILS'
  | 'SAME_PAYMENT_NUMBER_SAME_SCHOOL'
  | 'SIMILAR_ENTRY_WITHOUT_REFS';

export interface ExistingEntrySnapshot {
  id: string;
  school_id: string;
  school_name?: string;
  program_name?: string;
  supplier_id?: string | null;
  supplier_name?: string;
  batch_id?: string | null;
  type: string;
  date: string;
  invoice_date?: string | null;
  payment_date?: string | null;
  value: number;
  status: string;
  description: string;
  document_number?: string | null;
  auth_number?: string | null;
}

export interface DuplicateCandidate {
  schoolId: string;
  supplierId?: string | null;
  type: 'Entrada' | 'Saída';
  value: number;
  date: string;
  invoiceDate?: string | null;
  paymentDate?: string | null;
  documentNumber?: string | null;
  authNumber?: string | null;
  status?: string | null;
  editingId?: string | null;
  editingBatchId?: string | null;
}

export interface DuplicateMatch {
  severity: 'warn' | 'block';
  reasonCode: DuplicateReasonCode;
  reasonLabel: string;
  existing: ExistingEntrySnapshot;
}

export interface DuplicateCheckResult {
  severity: DuplicateSeverity;
  matches: DuplicateMatch[];
}

const IGNORED_REF_VALUES = new Set(['', 'SN', 'NA', 'SEMNUMERO', 'SEMDOCUMENTO', 'NENHUM', '0']);

/**
 * Extracts raw payment reference value when stored with custom label prefix ("LABEL|||VALUE").
 */
export const stripPaymentLabelPrefix = (raw?: string | null): string => {
  if (!raw) return '';
  if (raw.includes('|||')) {
    const parts = raw.split('|||');
    return parts.slice(1).join('|||');
  }
  return raw;
};

/**
 * Normalizes an invoice / document number so "000.000.546", "NF-e 546", and "546" match consistently.
 */
export const normalizeDocumentNumber = (raw?: string | null): string => {
  if (!raw) return '';
  let cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

  // Strip common NF / NFE prefix when followed by digits
  cleaned = cleaned.replace(/^NFE?(?=\d)/, '');
  cleaned = cleaned.replace(/^0+/, '');

  if (IGNORED_REF_VALUES.has(cleaned)) return '';
  return cleaned;
};

/**
 * Normalizes a payment / cheque / auth number, stripping optional "LABEL|||" prefix and leading zeros.
 */
export const normalizeAuthNumber = (raw?: string | null): string => {
  const withoutLabel = stripPaymentLabelPrefix(raw);
  if (!withoutLabel) return '';
  const cleaned = withoutLabel
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/^0+/, '');

  if (IGNORED_REF_VALUES.has(cleaned)) return '';
  return cleaned;
};

const isReversedStatus = (status?: string | null): boolean => {
  if (!status) return false;
  const norm = status.trim().toLowerCase();
  return norm === TransactionStatus.ESTORNADO.toLowerCase() || norm.includes('estornado');
};

const toDateOnly = (raw?: string | null): string => {
  if (!raw) return '';
  const match = String(raw).trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match?.[1] || '';
};

const dateDiffInDays = (dateA: string, dateB: string): number => {
  if (!dateA || !dateB) return Number.POSITIVE_INFINITY;
  const a = new Date(`${dateA}T12:00:00Z`).getTime();
  const b = new Date(`${dateB}T12:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return Number.POSITIVE_INFINITY;
  return Math.abs(Math.round((a - b) / (1000 * 60 * 60 * 24)));
};

/**
 * Groups split/batch rows (same batch_id) into a single logical entry with summed value,
 * while excluding the currently edited entry/batch and reversed ("Estornado") records.
 */
export const aggregateExistingEntries = (
  rows: ExistingEntrySnapshot[],
  editingId?: string | null,
  editingBatchId?: string | null
): ExistingEntrySnapshot[] => {
  const grouped = new Map<string, ExistingEntrySnapshot>();

  for (const row of rows) {
    if (!row) continue;
    if (editingId && row.id === editingId) continue;
    if (editingBatchId && row.batch_id && row.batch_id === editingBatchId) continue;
    if (isReversedStatus(row.status)) continue;

    const groupKey = row.batch_id ? `batch:${row.batch_id}` : `entry:${row.id}`;
    const existing = grouped.get(groupKey);
    if (!existing) {
      grouped.set(groupKey, { ...row, value: Math.abs(Number(row.value) || 0) });
    } else {
      existing.value = Number((existing.value + Math.abs(Number(row.value) || 0)).toFixed(2));
      if (!existing.document_number && row.document_number) {
        existing.document_number = row.document_number;
      }
      if (!existing.auth_number && row.auth_number) {
        existing.auth_number = row.auth_number;
      }
    }
  }

  return Array.from(grouped.values());
};

/**
 * Evaluates duplicate risk scoped to the same school, separating:
 * - Level 1 ('block'): unambiguous duplicate (same supplier + NF + invoice date + value without distinct payment,
 *   or same school + supplier + payment number + value with same payment date/NF).
 * - Level 2 ('warn'): potential duplicate that could be a legitimate installment, re-payment after reversal,
 *   consolidated payment covering 2 invoices, or renewed cheque book — opens confirmation popup.
 */
export const evaluateDuplicateRisk = (
  candidate: DuplicateCandidate,
  rawExistingRows: ExistingEntrySnapshot[]
): DuplicateCheckResult => {
  if (!candidate.schoolId || isReversedStatus(candidate.status)) {
    return { severity: 'none', matches: [] };
  }

  const sameSchoolRows = rawExistingRows.filter(
    (r) => r.school_id === candidate.schoolId
  );
  const ops = aggregateExistingEntries(
    sameSchoolRows,
    candidate.editingId,
    candidate.editingBatchId
  );

  const candDoc = normalizeDocumentNumber(candidate.documentNumber);
  const candAuth = normalizeAuthNumber(candidate.authNumber);
  const candVal = Math.abs(Number(candidate.value) || 0);
  const candSupplier = candidate.supplierId || '';
  const candInvDate = toDateOnly(candidate.invoiceDate);
  const candPayDate = toDateOnly(candidate.paymentDate);
  const candDate = toDateOnly(candidate.date) || candPayDate || candInvDate;

  const matches: DuplicateMatch[] = [];

  for (const op of ops) {
    const opDoc = normalizeDocumentNumber(op.document_number);
    const opAuth = normalizeAuthNumber(op.auth_number);
    const opVal = Math.abs(Number(op.value) || 0);
    const opSupplier = op.supplier_id || '';
    const opInvDate = toDateOnly(op.invoice_date);
    const opPayDate = toDateOnly(op.payment_date);
    const opDate = toDateOnly(op.date) || opPayDate || opInvDate;

    const sameSupplier = Boolean(candSupplier && opSupplier && candSupplier === opSupplier);
    const sameValue = candVal > 0 && Math.abs(candVal - opVal) <= 0.01;
    const sameDoc = Boolean(candDoc && opDoc && candDoc === opDoc);
    const sameAuth = Boolean(candAuth && opAuth && candAuth === opAuth);
    const bothAuthEmptyOrEqual = (!candAuth && !opAuth) || sameAuth;
    const sameInvDate =
      (Boolean(candInvDate && opInvDate) && candInvDate === opInvDate) ||
      (!candInvDate && !opInvDate && Boolean(candDate && opDate) && candDate === opDate);
    const samePayDate = Boolean(candPayDate && opPayDate && candPayDate === opPayDate);

    // 1. Same School + Same Supplier + Same Invoice Number
    if (sameSupplier && sameDoc) {
      if (sameValue && sameInvDate && bothAuthEmptyOrEqual) {
        matches.push({
          severity: 'block',
          reasonCode: 'EXACT_INVOICE_DUPLICATE',
          reasonLabel: 'Duplicidade exata de Nota Fiscal (mesma escola, fornecedor, NF, data da nota e valor)',
          existing: op,
        });
      } else {
        matches.push({
          severity: 'warn',
          reasonCode: 'SAME_INVOICE_DIFFERENT_DETAILS',
          reasonLabel: 'Já existe lançamento com esta Nota Fiscal para este fornecedor nesta escola (verifique se é parcela ou reemissão após estorno)',
          existing: op,
        });
      }
      continue;
    }

    // 2. Same School + Same Payment Number
    if (sameAuth) {
      if (sameSupplier && sameValue && (samePayDate || sameDoc)) {
        matches.push({
          severity: 'block',
          reasonCode: 'EXACT_PAYMENT_DUPLICATE',
          reasonLabel: 'Duplicidade exata de Nº de Pagamento (mesma escola, fornecedor, comprovante, data e valor)',
          existing: op,
        });
      } else {
        matches.push({
          severity: 'warn',
          reasonCode: 'SAME_PAYMENT_NUMBER_SAME_SCHOOL',
          reasonLabel: 'Este Nº de Pagamento já foi utilizado em outro lançamento desta escola (verifique se quitou mais de uma nota ou se houve erro de digitação)',
          existing: op,
        });
      }
      continue;
    }

    // 3. Fallback when NEITHER NF nor Payment Number is provided yet (same school + supplier + type + value + date within ±2 days)
    if (
      !candDoc &&
      !candAuth &&
      sameSupplier &&
      sameValue &&
      op.type === candidate.type &&
      dateDiffInDays(candDate, opDate) <= 2
    ) {
      matches.push({
        severity: 'warn',
        reasonCode: 'SIMILAR_ENTRY_WITHOUT_REFS',
        reasonLabel: 'Já existe lançamento com a mesma escola, fornecedor, valor e data próxima',
        existing: op,
      });
    }
  }

  // Sort blocks first, then warnings
  matches.sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'block' ? -1 : 1;
  });

  const severity: DuplicateSeverity = matches.some((m) => m.severity === 'block')
    ? 'block'
    : matches.length > 0
      ? 'warn'
      : 'none';

  return { severity, matches };
};

/**
 * Inline onBlur check for Nº Documento (NF) scoped strictly to same school + same supplier.
 */
export const findInlineInvoiceMatches = (
  schoolId: string,
  supplierId: string,
  rawDocumentNumber: string,
  rawExistingRows: ExistingEntrySnapshot[],
  editingId?: string | null,
  editingBatchId?: string | null
): ExistingEntrySnapshot[] => {
  const normDoc = normalizeDocumentNumber(rawDocumentNumber);
  if (!schoolId || !supplierId || !normDoc) return [];

  const ops = aggregateExistingEntries(
    rawExistingRows.filter((r) => r.school_id === schoolId && r.supplier_id === supplierId),
    editingId,
    editingBatchId
  );

  return ops.filter((op) => normalizeDocumentNumber(op.document_number) === normDoc);
};

/**
 * Inline onBlur check for Nº Pagamento scoped strictly to same school.
 */
export const findInlinePaymentMatches = (
  schoolId: string,
  rawAuthNumber: string,
  rawExistingRows: ExistingEntrySnapshot[],
  editingId?: string | null,
  editingBatchId?: string | null
): ExistingEntrySnapshot[] => {
  const normAuth = normalizeAuthNumber(rawAuthNumber);
  if (!schoolId || !normAuth) return [];

  const ops = aggregateExistingEntries(
    rawExistingRows.filter((r) => r.school_id === schoolId),
    editingId,
    editingBatchId
  );

  return ops.filter((op) => normalizeAuthNumber(op.auth_number) === normAuth);
};
