import { BankTransaction } from '../types';

export interface ParseResult {
  transactions: BankTransaction[];
  errors: string[];
}

/**
 * Decodes bank statement bytes (OFX/OFC/CSV) handling both UTF-8 and Windows-1252/ISO-8859-1
 * (common in Banco do Brasil OFX exports that otherwise produce replacement characters).
 */
export const decodeStatementText = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (!utf8.includes('\uFFFD')) {
      return utf8;
    }
  } catch {
    // Fallback to Windows-1252 below
  }
  try {
    return new TextDecoder('windows-1252').decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
};

/**
 * Generates a clean random ID.
 */
const generateId = (): string => Math.random().toString(36).substring(2, 11);

/**
 * Builds a collision-proof, date-scoped FITID so repeated bank FITIDs across months
 * (e.g. "000000" fees or "170326" transfers) never collide with previously reconciled entries.
 */
const buildScopedFitid = (
  prefix: string,
  date: string,
  type: 'C' | 'D',
  absValue: number,
  rawRef: string,
  occurrence: number,
  bankAccountId?: string
): string => {
  const accPart = bankAccountId ? `${bankAccountId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)}_` : '';
  const cleanRef = rawRef.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'noref';
  return `${prefix}${accPart}${date}_${type}_${absValue.toFixed(2)}_${cleanRef}_${occurrence}`;
};

const extractCheckNum = (block: string): string | undefined => {
  const tags = ['CHECKNUM', 'REFNUM'];
  for (const tag of tags) {
    const m = block.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i'));
    const raw = m?.[1]?.trim();
    if (raw) {
      const cleaned = raw.replace(/[^a-zA-Z0-9]/g, '').replace(/^0+/, '');
      if (cleaned.length >= 2) return raw;
    }
  }
  return undefined;
};

/**
 * Parses an OFX file content to a list of BankTransactions.
 * Tolerates malformed or incomplete blocks.
 */
export const parseOFX = (
  text: string,
  _fileName: string,
  uploadTypeShort: 'Conta Corrente' | 'Conta Investimento',
  bankAccountId?: string
): ParseResult => {
  const newTransactions: BankTransaction[] = [];
  const errors: string[] = [];
  const dayOccurrence = new Map<string, number>();

  // Use a robust regex to find all <STMTTRN> blocks
  const blockRegex = /<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|$)/gi;
  let match;
  let blockIndex = 0;

  while ((match = blockRegex.exec(text)) !== null) {
    const block = match[1];
    if (!block) continue;

    const getTagValue = (tag: string) => {
      const regex = new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i');
      const m = block.match(regex);
      return (m && m[1]) ? m[1].trim() : null;
    };

    const dtposted = getTagValue('DTPOSTED');
    const trnamt = getTagValue('TRNAMT');
    const rawFitid = getTagValue('FITID') || `fit-${blockIndex}`;
    const memoSymbol = getTagValue('MEMO') || getTagValue('NAME') || getTagValue('PAYEEID') || 'Sem descrição';
    const checkNum = extractCheckNum(block);

    if (dtposted && trnamt) {
      // Parse date (YYYYMMDD...)
      const year = dtposted.substring(0, 4);
      const month = dtposted.substring(4, 6);
      const day = dtposted.substring(6, 8);
      const date = `${year}-${month}-${day}`;

      // Parse amount (handle both . and ,)
      const amountValue = parseFloat(trnamt.replace(',', '.'));

      if (!isNaN(amountValue) && amountValue !== 0) {
        const absVal = Math.abs(amountValue);
        const type: 'C' | 'D' = amountValue > 0 ? 'C' : 'D';
        const occKey = `${date}|${type}|${absVal.toFixed(2)}|${rawFitid}`;
        const occ = (dayOccurrence.get(occKey) || 0) + 1;
        dayOccurrence.set(occKey, occ);

        const uniqueFitid = buildScopedFitid('ofx_', date, type, absVal, rawFitid, occ, bankAccountId);
        const legacyFitid = `${rawFitid}_${absVal}_${blockIndex}`;

        newTransactions.push({
          id: generateId(),
          date,
          description: memoSymbol.toUpperCase(),
          value: absVal,
          type,
          fitid: uniqueFitid,
          legacy_fitid: legacyFitid,
          check_num: checkNum,
          status: 'new',
          extract_type: uploadTypeShort
        });
      } else {
        errors.push(`Bloco OFX #${blockIndex + 1} ignorado: Valor de transação inválido (${trnamt}).`);
      }
    } else {
      errors.push(`Bloco OFX #${blockIndex + 1} ignorado: Ausência de Data ou Valor.`);
    }
    blockIndex++;
  }

  // If block parsing failed, try a very permissive line-based split as fallback
  if (newTransactions.length === 0) {
    const legacyBlocks = text.split(/<STMTTRN>/i);
    legacyBlocks.shift();
    legacyBlocks.forEach((block, idx) => {
      const getTagValue = (tag: string) => {
        const regex = new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i');
        const m = block.match(regex);
        return (m && m[1]) ? m[1].trim() : null;
      };
      const dt = getTagValue('DTPOSTED');
      const amt = getTagValue('TRNAMT');
      if (dt && amt) {
        const val = parseFloat(amt.replace(',', '.'));
        if (!isNaN(val)) {
          const absVal = Math.abs(val);
          const type: 'C' | 'D' = val > 0 ? 'C' : 'D';
          const date = `${dt.substring(0, 4)}-${dt.substring(4, 6)}-${dt.substring(6, 8)}`;
          const rawFitid = getTagValue('FITID') || `idx-${idx}`;
          const occKey = `${date}|${type}|${absVal.toFixed(2)}|${rawFitid}`;
          const occ = (dayOccurrence.get(occKey) || 0) + 1;
          dayOccurrence.set(occKey, occ);

          newTransactions.push({
            id: generateId(),
            date,
            description: (getTagValue('MEMO') || getTagValue('NAME') || 'Sem descrição').toUpperCase(),
            value: absVal,
            type,
            fitid: buildScopedFitid('ofx_', date, type, absVal, rawFitid, occ, bankAccountId),
            legacy_fitid: `${getTagValue('FITID') || 'idx'}_${idx}`,
            check_num: extractCheckNum(block),
            status: 'new',
            extract_type: uploadTypeShort
          });
        } else {
          errors.push(`Linha legada OFX #${idx + 1} ignorada: Valor inválido.`);
        }
      } else {
        errors.push(`Linha legada OFX #${idx + 1} ignorada: Campos incompletos.`);
      }
    });
  }

  // Filter out non-transaction balance summary lines; keep redemptions/applications
  // so reconciliationMatcher can tag them as internal movements (hidden by default, inspectable on demand)
  const filtered = newTransactions.filter(t => {
    const desc = t.description.toUpperCase();
    const isBalanceSummary = /SALDO DIA|SDO CTA\/APL/.test(desc);
    return !isBalanceSummary;
  });

  return { transactions: filtered, errors };
};

/**
 * Parses a CSV bank statement to a list of BankTransactions.
 * Tolerates malformed lines, empty rows, and auto-detects delimiter (, or ;).
 */
export const parseCSV = (
  text: string,
  fileName: string,
  uploadTypeShort: 'Conta Corrente' | 'Conta Investimento',
  bankAccountId?: string
): ParseResult => {
  const rows = text.split(/\r?\n/).filter(row => row.trim().length > 0);
  const newTransactions: BankTransaction[] = [];
  const errors: string[] = [];
  const dayOccurrence = new Map<string, number>();
  let startIdx = 0;

  // Try to find header or start from 0 if it looks like data
  if (rows[0] && (rows[0].toLowerCase().includes('data') || rows[0].toLowerCase().includes('date'))) {
    startIdx = 1;
  }

  rows.slice(startIdx).forEach((row, index) => {
    const cols = row.split(/[,;]/);
    const lineNum = index + 1 + startIdx;

    if (cols.length >= 3) {
      const dateRaw = cols[0]?.trim();
      const desc = cols[1]?.trim() || 'Sem descrição';
      const valueRaw = cols[2]?.trim();

      if (dateRaw && valueRaw) {
        let date = dateRaw;
        if (dateRaw.includes('/')) {
          const parts = dateRaw.split('/');
          if (parts[0] && parts[1] && parts[2] && parts[0].length === 2) {
            date = `${parts[2]}-${parts[1]}-${parts[0]}`;
          }
        }
        let cleanVal = valueRaw.replace(/[R$\s]/g, '');
        if (cleanVal.includes(',')) {
          // Brazilian format: remove dots and replace comma with dot
          cleanVal = cleanVal.replace(/\./g, '').replace(',', '.');
        }
        const value = parseFloat(cleanVal);
        if (!isNaN(value)) {
          const absVal = Math.abs(value);
          const type: 'C' | 'D' = value > 0 ? 'C' : 'D';
          const descKey = desc
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '')
            .slice(0, 18);
          const occKey = `${date}|${type}|${absVal.toFixed(2)}|${descKey}`;
          const occ = (dayOccurrence.get(occKey) || 0) + 1;
          dayOccurrence.set(occKey, occ);

          newTransactions.push({
            id: generateId(),
            date,
            description: desc.toUpperCase(),
            value: absVal,
            type,
            fitid: buildScopedFitid('csv_', date, type, absVal, descKey || `row${index}`, occ, bankAccountId),
            legacy_fitid: `csv-${fileName}-${index}`,
            status: 'pending',
            extract_type: uploadTypeShort
          });
        } else {
          errors.push(`Linha ${lineNum} ignorada: Valor numérico inválido (${valueRaw}).`);
        }
      } else {
        errors.push(`Linha ${lineNum} ignorada: Falta Data ou Valor.`);
      }
    } else {
      errors.push(`Linha ${lineNum} ignorada: Colunas insuficientes (esperado >= 3).`);
    }
  });

  const filtered = newTransactions.filter(t => {
    const desc = t.description.toUpperCase();
    const isBalanceSummary = /SALDO DIA|SDO CTA\/APL/.test(desc);
    return !isBalanceSummary;
  });

  return { transactions: filtered, errors };
};
