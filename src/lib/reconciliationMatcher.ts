import { BankTransaction } from '../types';
import { normalizeAuthNumber } from './entryDuplicateCheck';

export interface SystemEntry {
  id: string;
  batch_id?: string | null;
  bank_transaction_ref?: string | null;
  bank_account_id?: string | null;
  is_reconciled: boolean;
  date: string;
  payment_date?: string | null;
  invoice_date?: string | null;
  value: number | string;
  type: 'Entrada' | 'Saída';
  status?: string | null;
  description?: string | null;
  category?: string | null;
  document_number?: string | null;
  auth_number?: string | null;
  supplier_name?: string | null;
  supplier_cnpj?: string | null;
}

export interface AutoMatchOptions {
  selectedBankAccountId?: string | null;
  maxDateDiffDays?: number;
}

/** Real financial movements that must NEVER be auto-ignored as internal investment transfers. */
const PROTECTED_MOVEMENT_PATTERN =
  /\b(RENDIMENTO|TARIFA|TAR|IOF|IRRF|IMPOSTO|CPMF|JUROS|COMISS\w*|MANUTEN\w*|PIX|TED|DOC|BOLETO|PAGTO|PAGAMENTO|REPASSE|FNDE|SEDUC)\b/;

/**
 * Transactions matching these patterns are internal investment movements (applications/redemptions
 * between checking account and automatic investment fund) and should be auto-ignored so they
 * remain inspectable without altering the consolidated school balance.
 */
const INVESTMENT_PATTERN =
  /\bRESG(?:ATE)?\b|APLIC(?:ACAO)?|\bBB\s+CP\s+AUTOMATICO|\bBB\s+RF\s+CP|\bBB\s+RENDA\s+FIXA|\bBB\s+REF\s+DI|\bBB\s+CURTO\s+PRAZO|POUPANCA\s+AUTOMATICA|FUNDO\s+(?:DE\s+)?CURTO\s+PRAZO|FUNDO\s+AUTOMATICO/;

export const isInvestmentMovement = (description: string): boolean => {
  const normalized = normalizeText(description);
  if (!normalized) return false;
  if (PROTECTED_MOVEMENT_PATTERN.test(normalized)) return false;
  return INVESTMENT_PATTERN.test(normalized);
};

const SUPPLIER_STOPWORDS = new Set([
  'LTDA', 'EIRELI', 'ME', 'EPP', 'SA', 'S/A', 'SS', 'CIA', 'COMERCIO', 'COMERCIAL',
  'SERVICOS', 'SERVICO', 'INDUSTRIA', 'DISTRIBUIDORA', 'PRODUTOS', 'ALIMENTOS',
  'MATERIAIS', 'MATERIAL', 'GERAL', 'COOPERATIVA', 'ASSOCIACAO', 'DE', 'DA', 'DO',
  'DAS', 'DOS', 'E', 'EM', 'PARA', 'COM', 'POR', 'NA', 'NO', 'A', 'O'
]);

const normalizeText = (raw?: string | null): string =>
  (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const toDateOnly = (raw?: string | null): string => {
  if (!raw) return '';
  const m = String(raw).trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m?.[1] || '';
};

const getDateDiffDays = (dateA?: string | null, dateB?: string | null): number => {
  const aStr = toDateOnly(dateA);
  const bStr = toDateOnly(dateB);
  if (!aStr || !bStr) return Number.POSITIVE_INFINITY;
  const a = new Date(`${aStr}T12:00:00Z`).getTime();
  const b = new Date(`${bStr}T12:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return Number.POSITIVE_INFINITY;
  return Math.abs(Math.round((a - b) / (1000 * 60 * 60 * 24)));
};

const isReversedStatus = (status?: string | null): boolean =>
  Boolean(status && status.trim().toLowerCase().includes('estornado'));

const typeMatches = (bt: BankTransaction, se: SystemEntry): boolean =>
  (bt.type === 'C' && se.type === 'Entrada') ||
  (bt.type === 'D' && se.type === 'Saída');

const valueMatches = (btValue: number, seValue: number | string): boolean =>
  Math.abs(Math.abs(Number(seValue) || 0) - Math.abs(btValue)) <= 0.01;

const matchesReferenceString = (bt: BankTransaction, seRef?: string | null): boolean => {
  if (!seRef) return false;
  if (seRef === bt.fitid) return true;
  if (bt.legacy_fitid && seRef === bt.legacy_fitid) return true;
  return false;
};

interface ScoredCandidate {
  entry: SystemEntry;
  score: number;
  dateDiff: number;
  reasons: string[];
}

const scoreCandidate = (
  bt: BankTransaction,
  se: SystemEntry,
  selectedBankAccountId?: string | null
): ScoredCandidate => {
  let score = 0;
  const reasons: string[] = [];

  const bankDescNorm = normalizeText(bt.description);
  const bankDescDigits = (bt.description || '').replace(/\D/g, '');
  const checkNumNorm = normalizeAuthNumber(bt.check_num);
  const entryAuthNorm = normalizeAuthNumber(se.auth_number);

  // 1. Payment / cheque / auth reference match (+100)
  if (entryAuthNorm.length >= 3) {
    const authInCheck = Boolean(checkNumNorm && (checkNumNorm === entryAuthNorm || checkNumNorm.endsWith(entryAuthNorm) || entryAuthNorm.endsWith(checkNumNorm)));
    const authInDesc = bankDescNorm.replace(/\s+/g, '').includes(entryAuthNorm);
    if (authInCheck || authInDesc) {
      score += 100;
      reasons.push('Nº Pagamento/Cheque');
    }
  }

  // 2. Supplier name or CNPJ match in bank memo (+60)
  const supplierDigits = (se.supplier_cnpj || '').replace(/\D/g, '');
  const cnpjMatched = supplierDigits.length >= 8 && bankDescDigits.includes(supplierDigits.slice(0, 8));
  let supplierNameMatched = false;
  if (!cnpjMatched && se.supplier_name) {
    const tokens = normalizeText(se.supplier_name)
      .split(' ')
      .filter((t) => t.length >= 4 && !SUPPLIER_STOPWORDS.has(t));
    if (tokens.length > 0) {
      const bankWords = new Set(bankDescNorm.split(' '));
      const matchedTokens = tokens.filter((t) => bankWords.has(t) || bankDescNorm.includes(t));
      if (matchedTokens.length >= 2 || (tokens.length === 1 && matchedTokens.length === 1)) {
        supplierNameMatched = true;
      } else if (matchedTokens.length === 1 && matchedTokens[0]!.length >= 6) {
        supplierNameMatched = true;
      }
    }
  }
  if (cnpjMatched || supplierNameMatched) {
    score += 60;
    reasons.push('Fornecedor');
  }

  // 3. Date proximity (+40 exact, +25 1d, +15 2d, +8 3d)
  const dateDiff = getDateDiffDays(se.payment_date || se.date, bt.date);
  if (dateDiff === 0) {
    score += 40;
    reasons.push('Data exata');
  } else if (dateDiff === 1) {
    score += 25;
    reasons.push('Data ±1d');
  } else if (dateDiff === 2) {
    score += 15;
    reasons.push('Data ±2d');
  } else {
    score += 8;
    reasons.push(`Data ±${dateDiff}d`);
  }

  // 4. Same bank account already linked (+20)
  if (selectedBankAccountId && se.bank_account_id === selectedBankAccountId) {
    score += 20;
  }

  // 5. Category / description keyword alignment (+15)
  const entryTextNorm = normalizeText(`${se.category || ''} ${se.description || ''}`);
  const isBankFee = /TAR|TARIFA|MANUTEN|IOF/.test(bankDescNorm);
  const isEntryFee = /TARIFA|MANUTEN|IOF|TAXA/.test(entryTextNorm);
  const isBankRepasse = /REPASSE|FNDE|CRED|TED|SEDUC|ORDEM BANC/.test(bankDescNorm);
  const isEntryRepasse = /REPASSE|CREDITO|PARCELA/.test(entryTextNorm);

  if ((isBankFee && isEntryFee) || (isBankRepasse && isEntryRepasse)) {
    score += 15;
    if (reasons.length === 1) {
      reasons.push(isBankFee ? 'Tarifa' : 'Repasse');
    }
  }

  return { entry: se, score, dateDiff, reasons };
};

const formatMatchReason = (reasons: string[]): string => {
  if (reasons.length === 0) return 'Valor e data compatíveis';
  return reasons.slice(0, 2).join(' + ');
};

/**
 * Automates matching between bank statement transactions and system financial entries.
 *
 * Guarantees:
 * - Priority 0: Investment movements (APLIC/RESGATE) → auto-ignored.
 * - Priority 1: Verified FITID match → requires matching reference AND same type, date, and value
 *   (or grouped sum on the same date), preventing cross-month collisions with already-reconciled entries.
 * - Priority 2: Strict 1-to-1 scored matching within ±3 days (default), prioritizing payment/cheque number,
 *   supplier name/CNPJ, exact date (0d), and bank account.
 * - Ambiguity protection (Option A): exact score ties are marked as status='review' (review_reason='ambiguous')
 *   and excluded from bulk reconciliation so the user selects the exact entry in 1 click.
 * - Reversed ("Estornado") protection: active entries always win; if only Estornado matches, marked as
 *   status='review' (review_reason='reversed_only') for conscious confirmation.
 */
export const autoMatch = (
  parsedDocs: BankTransaction[],
  currentSystemEntries: SystemEntry[],
  options: AutoMatchOptions = {}
): BankTransaction[] => {
  const maxDateDiffDays = options.maxDateDiffDays ?? 3;
  const selectedBankAccountId = options.selectedBankAccountId ?? null;

  const usedEntryIds = new Set<string>();
  const results: BankTransaction[] = parsedDocs.map((bt) => {
    const cleanBase: BankTransaction = {
      ...bt,
      matched_entry_id: undefined,
      match_reason: undefined,
      match_score: undefined,
      candidate_entry_ids: undefined,
      review_reason: undefined,
      status: bt.status === 'pending' ? 'pending' : 'new',
    };
    return cleanBase;
  });

  // Pass 0 & Pass 1: Ignore investments (respecting manual overrides) & lock verified FITID matches
  for (let i = 0; i < results.length; i++) {
    const bt = results[i]!;

    if (bt.ignore_override === 'ignore' || (bt.ignore_override !== 'include' && isInvestmentMovement(bt.description))) {
      results[i] = { ...bt, status: 'ignored' };
      continue;
    }

    const refMatches = currentSystemEntries.filter((se) => {
      if (usedEntryIds.has(se.id)) return false;
      if (!matchesReferenceString(bt, se.bank_transaction_ref)) return false;
      if (!typeMatches(bt, se)) return false;
      const diff = getDateDiffDays(se.payment_date || se.date, bt.date);
      // Reconciled entries already had their date synchronized with the bank date (diff <= 1 for TZ safety)
      return diff <= 1;
    });

    if (refMatches.length > 0) {
      const exactSingle = refMatches.find((se) => valueMatches(bt.value, se.value));
      if (exactSingle) {
        usedEntryIds.add(exactSingle.id);
        results[i] = {
          ...bt,
          matched_entry_id: exactSingle.id,
          match_reason: exactSingle.is_reconciled ? 'Já conciliado no extrato' : 'Referência bancária exata',
          match_score: 200,
          status: exactSingle.is_reconciled ? 'reconciled' : 'matched',
        };
        continue;
      }

      // Check split/grouped entries reconciled together under the same bank_transaction_ref on that exact date
      const groupedSum = refMatches.reduce((sum, se) => sum + Math.abs(Number(se.value) || 0), 0);
      if (Math.abs(groupedSum - bt.value) <= 0.01) {
        refMatches.forEach((se) => usedEntryIds.add(se.id));
        const primary = refMatches[0]!;
        results[i] = {
          ...bt,
          matched_entry_id: primary.id,
          match_reason: primary.is_reconciled ? 'Conciliado em lote' : 'Referência bancária em lote',
          match_score: 200,
          status: primary.is_reconciled ? 'reconciled' : 'matched',
        };
        continue;
      }
    }
  }

  // Pass 2: Iterative 1-to-1 scored matching for active (non-reconciled, non-Estornado) entries
  const unresolvedIndices = () =>
    results
      .map((bt, idx) => ({ bt, idx }))
      .filter(({ bt }) => bt.status !== 'ignored' && bt.status !== 'reconciled' && bt.status !== 'matched');

  const getActiveCandidatesFor = (bt: BankTransaction): ScoredCandidate[] => {
    return currentSystemEntries
      .filter((se) => {
        if (se.is_reconciled || usedEntryIds.has(se.id)) return false;
        if (isReversedStatus(se.status)) return false;
        if (!typeMatches(bt, se)) return false;
        if (!valueMatches(bt.value, se.value)) return false;
        const diff = getDateDiffDays(se.payment_date || se.date, bt.date);
        return diff <= maxDateDiffDays;
      })
      .map((se) => scoreCandidate(bt, se, selectedBankAccountId))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.dateDiff - b.dateDiff;
      });
  };

  let madeProgress = true;
  while (madeProgress) {
    madeProgress = false;
    const pending = unresolvedIndices();
    if (pending.length === 0) break;

    // For each unresolved transaction, check if it has a strict unique top candidate
    const proposals = new Map<number, ScoredCandidate>();
    const entryDemand = new Map<string, { idx: number; score: number }[]>();

    for (const { bt, idx } of pending) {
      const cands = getActiveCandidatesFor(bt);
      if (cands.length === 0) continue;

      const top = cands[0]!;
      const second = cands[1];
      const isUniqueWinner = !second || top.score > second.score;

      if (isUniqueWinner) {
        proposals.set(idx, top);
        const list = entryDemand.get(top.entry.id) || [];
        list.push({ idx, score: top.score });
        entryDemand.set(top.entry.id, list);
      }
    }

    // Lock proposals where the target entry is uniquely claimed (or strictly highest-scored claim)
    for (const [entryId, claimants] of entryDemand.entries()) {
      claimants.sort((a, b) => b.score - a.score);
      const bestClaimant = claimants[0]!;
      const secondClaimant = claimants[1];
      const hasStrictTopClaimant = !secondClaimant || bestClaimant.score > secondClaimant.score;

      if (hasStrictTopClaimant && !usedEntryIds.has(entryId)) {
        const chosen = proposals.get(bestClaimant.idx)!;
        usedEntryIds.add(entryId);
        results[bestClaimant.idx] = {
          ...results[bestClaimant.idx]!,
          matched_entry_id: entryId,
          match_reason: formatMatchReason(chosen.reasons),
          match_score: chosen.score,
          status: 'matched',
        };
        madeProgress = true;
      }
    }
  }

  // Pass 3: Mark remaining ambiguous ties & reversed-only ("Estornado") matches as status='review'
  for (const { bt, idx } of unresolvedIndices()) {
    const activeCands = getActiveCandidatesFor(bt);
    if (activeCands.length > 0) {
      // Ambiguity: either tied top candidates for this transaction, or competing transactions claiming the same entry
      const topScore = activeCands[0]!.score;
      const topTied = activeCands.filter((c) => c.score === topScore);
      const candidateList = topTied.length >= 2 ? topTied : activeCands;
      results[idx] = {
        ...bt,
        status: 'review',
        review_reason: 'ambiguous',
        candidate_entry_ids: candidateList.map((c) => c.entry.id),
        match_reason: `Empate (${candidateList.length} candidatos)`,
      };
      continue;
    }

    // Check if an unreconciled rateio batch (same batch_id) sums to bt.value within ±maxDateDiffDays
    const batchGroups = new Map<string, SystemEntry[]>();
    for (const se of currentSystemEntries) {
      if (!se.batch_id || se.is_reconciled || usedEntryIds.has(se.id) || isReversedStatus(se.status)) continue;
      if (!typeMatches(bt, se)) continue;
      if (getDateDiffDays(se.payment_date || se.date, bt.date) > maxDateDiffDays) continue;
      const list = batchGroups.get(se.batch_id) || [];
      list.push(se);
      batchGroups.set(se.batch_id, list);
    }

    const matchingBatchEntries: SystemEntry[] = [];
    for (const group of batchGroups.values()) {
      if (group.length < 2) continue;
      const groupSum = group.reduce((acc, se) => acc + Math.abs(Number(se.value) || 0), 0);
      if (Math.abs(groupSum - bt.value) <= 0.01) {
        matchingBatchEntries.push(...group);
      }
    }

    if (matchingBatchEntries.length > 0) {
      results[idx] = {
        ...bt,
        status: 'review',
        review_reason: 'rateio_batch',
        candidate_entry_ids: matchingBatchEntries.map((c) => c.id),
        match_reason: `Rateio (${matchingBatchEntries.length} partes)`,
      };
      continue;
    }

    // Check if ONLY reversed ("Estornado") entries match
    const reversedCands = currentSystemEntries
      .filter((se) => {
        if (se.is_reconciled || usedEntryIds.has(se.id)) return false;
        if (!isReversedStatus(se.status)) return false;
        if (!typeMatches(bt, se)) return false;
        if (!valueMatches(bt.value, se.value)) return false;
        return getDateDiffDays(se.payment_date || se.date, bt.date) <= maxDateDiffDays;
      })
      .map((se) => scoreCandidate(bt, se, selectedBankAccountId))
      .sort((a, b) => b.score - a.score || a.dateDiff - b.dateDiff);

    if (reversedCands.length > 0) {
      results[idx] = {
        ...bt,
        status: 'review',
        review_reason: 'reversed_only',
        candidate_entry_ids: reversedCands.map((c) => c.entry.id),
        match_reason: 'Lançamento Estornado compatível',
      };
    }
  }

  return results;
};
