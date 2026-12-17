import { supabase } from './supabaseClient';
import { formatCurrency } from './printUtils';

export interface ContractEntryLike {
    id?: string;
    value?: number | string | null;
    status?: string | null;
    is_suspended?: boolean | null;
}

export interface ContractLike {
    id: string;
    school_id?: string | null;
    supplier_id?: string | null;
    contract_number?: string | null;
    description?: string | null;
    monthly_value?: number | null;
    total_value?: number | null;
    start_date?: string | null;
    end_date?: string | null;
    status?: string | null;
    terms_json?: {
        is_aditivo?: boolean;
        parent_contract_id?: string | null;
        [key: string]: any;
    } | null;
    executed_value?: number;
    financial_entries?: ContractEntryLike[];
}

export interface ContractLinkCheck {
    isOutsidePeriod: boolean;
    isOverBalance: boolean;
    remainingBalance: number;
    projectedRemaining: number;
    warnings: string[];
}

/**
 * Returns true if a financial entry should count toward a contract's executed total.
 * Suspended (is_suspended = true) and Reversed (Estornado) entries are excluded.
 */
export const isEntryCountedInContract = (entry: ContractEntryLike | null | undefined): boolean => {
    if (!entry) return false;
    if (entry.is_suspended) return false;
    const statusNorm = String(entry.status || '').trim().toLowerCase();
    if (statusNorm === 'estornado' || statusNorm === 'estornada' || statusNorm === 'cancelado' || statusNorm === 'cancelada') {
        return false;
    }
    return true;
};

/**
 * Sums absolute values of all active (non-suspended, non-reversed) entries linked to a contract.
 */
export const calculateContractExecutedValue = (entries: ContractEntryLike[] | null | undefined): number => {
    if (!Array.isArray(entries) || entries.length === 0) return 0;
    const total = entries.reduce((acc, entry) => {
        if (!isEntryCountedInContract(entry)) return acc;
        return acc + Math.abs(Number(entry.value) || 0);
    }, 0);
    return Number(total.toFixed(2));
};

const formatDateShortBR = (iso?: string | null): string => {
    if (!iso) return '---';
    const match = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[3]}/${match[2]}/${match[1]}`;
    return iso;
};

/**
 * Builds an informative dropdown label distinguishing Contract vs Aditivo, validity period, remaining balance, and status.
 */
export const formatContractOptionLabel = (contract: ContractLike, executedOverride?: number): string => {
    const isAditivo = Boolean(contract.terms_json?.is_aditivo);
    const numPrefix = contract.contract_number
        ? `${isAditivo ? 'ADITIVO Nº' : 'Nº'} ${contract.contract_number}`
        : (isAditivo ? 'ADITIVO' : 'CONTRATO');
    const desc = (contract.description || '').trim();
    const shortDesc = desc.length > 42 ? `${desc.substring(0, 42)}...` : desc;
    const period = contract.start_date || contract.end_date
        ? ` • ${formatDateShortBR(contract.start_date)} a ${formatDateShortBR(contract.end_date)}`
        : '';
    const total = Math.abs(Number(contract.total_value) || 0);
    const executed =
        typeof executedOverride === 'number'
            ? executedOverride
            : typeof contract.executed_value === 'number'
                ? contract.executed_value
                : calculateContractExecutedValue(contract.financial_entries);
    const remaining = Math.max(0, Number((total - executed).toFixed(2)));
    const statusTag = contract.status && contract.status !== 'Ativo' ? ` [${contract.status.toUpperCase()}]` : '';

    return `${numPrefix}${statusTag}${shortDesc ? ` - ${shortDesc}` : ''}${period} • Saldo: ${formatCurrency(remaining)}`;
};

/**
 * Checks non-blocking amber warnings when linking an entry to a contract:
 * 1. Entry date outside contract start_date..end_date
 * 2. Entry value exceeding remaining contract balance
 */
export const checkContractLinkWarnings = (
    contract: ContractLike | null | undefined,
    entryDateIso: string | null | undefined,
    entryValue: number,
    options?: { excludeEntryId?: string | null; executedExcludingSelf?: number }
): ContractLinkCheck => {
    if (!contract) {
        return { isOutsidePeriod: false, isOverBalance: false, remainingBalance: 0, projectedRemaining: 0, warnings: [] };
    }

    const warnings: string[] = [];
    const normalizedEntryDate = entryDateIso ? String(entryDateIso).slice(0, 10) : '';
    const startDate = contract.start_date ? String(contract.start_date).slice(0, 10) : '';
    const endDate = contract.end_date ? String(contract.end_date).slice(0, 10) : '';

    let isOutsidePeriod = false;
    if (normalizedEntryDate && ((startDate && normalizedEntryDate < startDate) || (endDate && normalizedEntryDate > endDate))) {
        isOutsidePeriod = true;
        warnings.push(
            `Data do lançamento (${formatDateShortBR(normalizedEntryDate)}) fora da vigência do contrato (${formatDateShortBR(startDate)} a ${formatDateShortBR(endDate)}). Confira se não pertence a um aditivo ou outro contrato.`
        );
    }

    const total = Math.abs(Number(contract.total_value) || 0);
    let executedBase = 0;
    if (typeof options?.executedExcludingSelf === 'number') {
        executedBase = options.executedExcludingSelf;
    } else if (Array.isArray(contract.financial_entries)) {
        const filtered = options?.excludeEntryId
            ? contract.financial_entries.filter((e) => e.id !== options.excludeEntryId)
            : contract.financial_entries;
        executedBase = calculateContractExecutedValue(filtered);
    } else {
        executedBase = Number(contract.executed_value || 0);
    }

    const absEntryVal = Math.abs(Number(entryValue) || 0);
    const remainingBalance = Number((total - executedBase).toFixed(2));
    const projectedRemaining = Number((remainingBalance - absEntryVal).toFixed(2));
    const isOverBalance = total > 0 && projectedRemaining < -0.05;

    if (isOverBalance) {
        warnings.push(
            `O valor deste lançamento (${formatCurrency(absEntryVal)}) ultrapassa o saldo restante do contrato (${formatCurrency(Math.max(0, remainingBalance))}) em ${formatCurrency(Math.abs(projectedRemaining))}.`
        );
    }

    return {
        isOutsidePeriod,
        isOverBalance,
        remainingBalance,
        projectedRemaining,
        warnings,
    };
};

/**
 * Recalculates the executed value of a contract (ignoring suspended and reversed entries)
 * and updates its status automatically:
 * - If executed value reaches or exceeds the total value (with 0.05 BRL tolerance):
 *   - Updates status from 'Ativo' to 'Encerrado'
 * - If executed value is below the total value:
 *   - Reverts status from 'Encerrado' to 'Ativo'
 */
export const updateContractStatusFromEntries = async (contractId: string | null | undefined): Promise<void> => {
    if (!contractId) return;

    try {
        const { data: contract, error: contractError } = await supabase
            .from('supplier_contracts')
            .select('total_value, status')
            .eq('id', contractId)
            .single();

        if (contractError || !contract) {
            console.error('Error fetching contract for status update:', contractError);
            return;
        }

        const { data: entries, error: entriesError } = await supabase
            .from('financial_entries')
            .select('id, value, status, is_suspended')
            .eq('contract_id', contractId);

        if (entriesError || !entries) {
            console.error('Error fetching financial entries for status update:', entriesError);
            return;
        }

        const executed = calculateContractExecutedValue(entries);
        const total = Math.abs(Number(contract.total_value) || 0);

        let newStatus = contract.status;
        if (total > 0 && executed >= total - 0.05) {
            if (contract.status === 'Ativo') {
                newStatus = 'Encerrado';
            }
        } else {
            if (contract.status === 'Encerrado') {
                newStatus = 'Ativo';
            }
        }

        if (newStatus !== contract.status) {
            const { error: updateError } = await supabase
                .from('supplier_contracts')
                .update({ status: newStatus })
                .eq('id', contractId);

            if (updateError) {
                console.error('Error updating contract status:', updateError);
            }
        }
    } catch (err) {
        console.error('Unexpected error in updateContractStatusFromEntries:', err);
    }
};

/**
 * Adds N days to an ISO date string (YYYY-MM-DD) safely in UTC without timezone shift.
 */
export const addDaysIso = (isoDate: string | null | undefined, days: number): string => {
    if (!isoDate) return '';
    const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return '';
    const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    d.setUTCDate(d.getUTCDate() + days);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

const normalizeContractNumber = (num: string | null | undefined): string =>
    String(num || '').trim().replace(/\s+/g, ' ').toUpperCase();

/**
 * Suggests the next sequential contract number for a school in a given start year:
 * - NEW contract: `01/[YEAR]`, `02/[YEAR]`, `03/[YEAR]`, ordered by contracts of that school in that year.
 * - ADITIVO: `[ROOT_NUMBER]/1º ADITIVO`, `[ROOT_NUMBER]/2º ADITIVO`, ...
 */
export const suggestNextContractNumber = (
    schoolContracts: ContractLike[],
    startDateIso: string | null | undefined,
    options?: {
        mode?: 'NEW' | 'ADITIVO';
        parentContract?: ContractLike | null;
        excludeContractId?: string | null;
    }
): string => {
    const mode = options?.mode || 'NEW';
    const yearMatch = String(startDateIso || '').match(/^(\d{4})/);
    const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
    const others = (schoolContracts || []).filter((c) => !options?.excludeContractId || c.id !== options.excludeContractId);

    if (mode === 'ADITIVO' && options?.parentContract) {
        const rawParentNum = normalizeContractNumber(options.parentContract.contract_number);
        const rootNum = rawParentNum
            ? rawParentNum.replace(/\/\s*(\d+º?\s*)?ADITIVO.*$/i, '').trim()
            : `01/${year}`;

        const existingAditivos = others.filter((c) => {
            const cNum = normalizeContractNumber(c.contract_number);
            const isLinkedToParent = c.terms_json?.parent_contract_id === options.parentContract?.id;
            const matchesRootPattern = cNum.startsWith(`${rootNum}/`) && cNum.includes('ADITIVO');
            return isLinkedToParent || matchesRootPattern;
        });

        let maxOrdinal = 0;
        existingAditivos.forEach((c) => {
            const cNum = normalizeContractNumber(c.contract_number);
            const ordMatch = cNum.match(/\/\s*(\d+)º?\s*ADITIVO/i);
            if (ordMatch?.[1]) {
                maxOrdinal = Math.max(maxOrdinal, parseInt(ordMatch[1], 10));
            } else {
                maxOrdinal = Math.max(maxOrdinal, 1);
            }
        });

        const nextOrd = Math.max(maxOrdinal, existingAditivos.length) + 1;
        return `${rootNum}/${nextOrd}º ADITIVO`;
    }

    const sameYearContracts = others.filter((c) => {
        const isAditivo = Boolean(c.terms_json?.is_aditivo) || normalizeContractNumber(c.contract_number).includes('ADITIVO');
        if (isAditivo) return false;
        const cNum = normalizeContractNumber(c.contract_number);
        const matchesYearInNumber = new RegExp(`/${year}$`).test(cNum);
        const matchesYearInStart = String(c.start_date || '').startsWith(`${year}-`);
        return matchesYearInNumber || matchesYearInStart;
    });

    let maxSeq = 0;
    sameYearContracts.forEach((c) => {
        const cNum = normalizeContractNumber(c.contract_number);
        const seqMatch = cNum.match(/^(\d+)\s*\/\s*(\d{4})$/);
        if (seqMatch?.[1] && seqMatch[2] === year) {
            maxSeq = Math.max(maxSeq, parseInt(seqMatch[1], 10));
        }
    });

    const nextSeq = Math.max(maxSeq, sameYearContracts.length) + 1;
    return `${String(nextSeq).padStart(2, '0')}/${year}`;
};

/**
 * Checks if another contract in the same school already uses the exact same contract number.
 */
export const findDuplicateContractNumber = <T extends ContractLike>(
    schoolContracts: T[],
    contractNumber: string,
    excludeContractId?: string | null
): T | null => {
    const target = normalizeContractNumber(contractNumber);
    if (!target) return null;
    return (
        (schoolContracts || []).find(
            (c) =>
                (!excludeContractId || c.id !== excludeContractId) &&
                normalizeContractNumber(c.contract_number) === target
        ) || null
    );
};

/**
 * Finds active contracts for the same school and supplier whose validity period overlaps [startDate, endDate].
 */
export const findOverlappingContracts = <T extends ContractLike>(
    schoolContracts: T[],
    supplierId: string | null | undefined,
    startDate: string | null | undefined,
    endDate: string | null | undefined,
    excludeContractId?: string | null
): T[] => {
    if (!supplierId || !startDate || !endDate) return [];
    const s = String(startDate).slice(0, 10);
    const e = String(endDate).slice(0, 10);
    if (!s || !e) return [];

    return (schoolContracts || []).filter((c) => {
        if (excludeContractId && c.id === excludeContractId) return false;
        if (c.supplier_id !== supplierId) return false;
        if (c.status && c.status !== 'Ativo') return false;
        const cs = String(c.start_date || '').slice(0, 10);
        const ce = String(c.end_date || '').slice(0, 10);
        if (!cs || !ce) return false;
        return cs <= e && ce >= s;
    });
};
