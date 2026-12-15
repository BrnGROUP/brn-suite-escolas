export interface ClosureEntryInput {
    id: string;
    batch_id?: string | null;
    program_id: string | null;
    rubric_id?: string | null;
    bank_account_id?: string | null;
    nature: string;
    type: 'Entrada' | 'Saída';
    value: number | string;
    date: string;
    status?: string | null;
    category?: string | null;
    description?: string | null;
    is_reconciled?: boolean;
    skip_accountability?: boolean | null;
}

export interface ClosureReprogInput {
    program_id: string | null;
    rubric_id?: string | null;
    nature: string;
    period: string;
    value: number | string;
}

export interface ClosureBankAccountInput {
    id: string;
    name?: string;
    bank_name?: string;
    school_id?: string;
    program_id?: string | null;
}

export interface ClosureUploadInput {
    id?: string;
    bank_account_id?: string;
    month: number;
    year: number;
    account_type?: string;
    file_url?: string | null;
    pdf_url?: string | null;
    no_movement?: boolean | null;
}

export interface CalculatedClosureLine {
    program_id: string;
    rubric_id: string | null;
    bank_account_id: string | null;
    nature: string;
    previous_balance: number;
    total_income: number;
    total_expense: number;
    balance: number;
    reprogrammed_value: number;
}

export interface ClosureSummaryStats {
    totalPreviousBalance: number;
    totalIncome: number;
    totalExpense: number;
    totalBalance: number;
    totalToReprogram: number;
    negativeLinesCount: number;
    custeio: {
        previousBalance: number;
        income: number;
        expense: number;
        balance: number;
        toReprogram: number;
    };
    capital: {
        previousBalance: number;
        income: number;
        expense: number;
        balance: number;
        toReprogram: number;
    };
}

export interface ClosureValidationItem {
    id: string;
    date: string;
    description: string;
    value: number;
    status?: string | null;
    category?: string | null;
    program_id?: string | null;
    isRateio?: boolean;
}

export interface ClosureValidationResult {
    allReconciled: boolean;
    allAccountable: boolean;
    allStatements: boolean;
    pendingCount: number;
    totalEntries: number;
    reconciledCount: number;
    exitEntries: number;
    unaccountedCount: number;
    missingMonths: number[];
    unreconciledItems: ClosureValidationItem[];
    unaccountedItems: ClosureValidationItem[];
    pendingItems: ClosureValidationItem[];
    blockingReasons: string[];
    canExecuteClosure: boolean;
}

const NON_ACCOUNTABILITY_CATEGORIES = new Set([
    'tarifa bancária',
    'tarifa bancaria',
    'aplicação financeira',
    'aplicacao financeira',
    'impostos / tributos',
    'devolução de recurso (fnde/estado)',
    'devolucao de recurso (fnde/estado)',
    'devolução de recurso',
    'devolucao de recurso',
    'rendimento de aplicação',
    'rendimento de aplicacao',
]);

const isReversedStatus = (status?: string | null): boolean =>
    String(status || '').trim().toLowerCase().includes('estornado');

const isNonAccountabilityCategory = (category?: string | null): boolean =>
    NON_ACCOUNTABILITY_CATEGORIES.has(String(category || '').trim().toLowerCase());

const isRemainingBalanceDescription = (description?: string | null): boolean =>
    String(description || '').trim().toUpperCase().startsWith('[SALDO]');

export const getSemesterDates = (year: number, sem: 1 | 2) => ({
    start: sem === 1 ? `${year}-01-01` : `${year}-07-01`,
    end: sem === 1 ? `${year}-06-30` : `${year}-12-31`,
});

export const getSemesterLabel = (year: number, sem: 1 | 2) => `${year}.${sem}`;

export const getPrevSemesterLabel = (year: number, sem: 1 | 2) =>
    sem === 1 ? `${year - 1}.2` : `${year}.1`;

export const getNextSemesterLabel = (year: number, sem: 1 | 2) =>
    sem === 1 ? `${year}.2` : `${year + 1}.1`;

/**
 * Converts a period string (e.g. "2025.2", "2026.1", "2025", "1º Semestre 2026")
 * into a sortable integer (year * 10 + sem) for chronological comparison.
 */
export const parsePeriodSortKey = (period?: string | null): number | null => {
    if (!period) return null;
    const raw = String(period).trim();
    const yearMatch = raw.match(/\d{4}/);
    if (!yearMatch) return null;
    const year = Number(yearMatch[0]);
    if (raw.includes('.1') || raw.includes('1º')) return year * 10 + 1;
    if (raw.includes('.2') || raw.includes('2º')) return year * 10 + 2;
    // Plain year (e.g. "2025") acts as end-of-year (YYYY.2)
    return year * 10 + 2;
};

export const deriveLinePreviousBalance = (line: any): number => {
    if (typeof line?.previous_balance === 'number' && !Number.isNaN(line.previous_balance)) {
        return Number(line.previous_balance.toFixed(2));
    }
    if (typeof line?.reprogrammed_from_prev === 'number' && !Number.isNaN(line.reprogrammed_from_prev)) {
        return Number(line.reprogrammed_from_prev.toFixed(2));
    }
    const balance = Number(line?.balance || 0);
    const income = Number(line?.total_income || 0);
    const expense = Number(line?.total_expense || 0);
    return Number((balance - (income - expense)).toFixed(2));
};

export const deriveLineToReprogram = (line: any): number => {
    if (typeof line?.reprogrammed_value === 'number' && !Number.isNaN(line.reprogrammed_value)) {
        return Math.max(0, Number(line.reprogrammed_value.toFixed(2)));
    }
    const balance = Number(line?.balance || 0);
    return Math.max(0, Number(balance.toFixed(2)));
};

/**
 * Option A calculation:
 * - If the immediately preceding semester was officially closed (`prevClosureCompleted`) and has
 *   reprogrammed balances recorded for `semesterLabel` (e.g. "2026.2"), uses those exact opening balances.
 * - Otherwise, automatically carries forward prior reprogrammed balances (`period <= prevSemLabel`)
 *   PLUS all historical net movements (`date < dateStart`), ensuring balances match Visão Geral / Lançamentos.
 * - Groups strictly by (program_id, rubric_id, nature) so opening balances never split onto orphan rows.
 */
export const calculateClosureLines = (params: {
    allSchoolEntries: ClosureEntryInput[];
    allSchoolReprogs: ClosureReprogInput[];
    bankAccounts: ClosureBankAccountInput[];
    year: number;
    semesterNumber: 1 | 2;
    prevClosureCompleted: boolean;
}): {
    lines: CalculatedClosureLine[];
    openingBalanceSource: 'closure' | 'calculated';
} => {
    const { allSchoolEntries, allSchoolReprogs, bankAccounts, year, semesterNumber, prevClosureCompleted } = params;
    const { start: dateStart, end: dateEnd } = getSemesterDates(year, semesterNumber);
    const semesterLabel = getSemesterLabel(year, semesterNumber);
    const targetSortKey = year * 10 + semesterNumber;

    const map = new Map<string, {
        program_id: string;
        rubric_id: string | null;
        bank_account_id: string | null;
        nature: string;
        previous_balance: number;
        total_income: number;
        total_expense: number;
    }>();

    const makeKey = (programId: string, rubricId: string | null, nature: string) =>
        `${programId}|${rubricId || ''}|${(nature || 'Custeio').trim()}`;

    const findDefaultAccountForProgram = (programId: string): string | null =>
        bankAccounts.find((ba) => ba.program_id === programId)?.id || null;

    const getOrCreate = (
        programId: string | null,
        rubricId: string | null,
        nature: string,
        bankAccountId?: string | null
    ) => {
        const pid = programId || 'sem-programa';
        const normNature = (nature || 'Custeio').trim();
        const key = makeKey(pid, rubricId, normNature);
        if (!map.has(key)) {
            map.set(key, {
                program_id: pid,
                rubric_id: rubricId,
                bank_account_id: bankAccountId || findDefaultAccountForProgram(pid),
                nature: normNature,
                previous_balance: 0,
                total_income: 0,
                total_expense: 0,
            });
        } else if (bankAccountId && !map.get(key)!.bank_account_id) {
            map.get(key)!.bank_account_id = bankAccountId;
        }
        return map.get(key)!;
    };

    const currentSemesterReprogs = allSchoolReprogs.filter(
        (r) => String(r.period || '').trim() === semesterLabel
    );

    const useOfficialPrevClosure = prevClosureCompleted && currentSemesterReprogs.length > 0;

    if (useOfficialPrevClosure) {
        currentSemesterReprogs.forEach((r) => {
            if (!r.program_id) return;
            const line = getOrCreate(r.program_id, r.rubric_id || null, r.nature);
            line.previous_balance += Number(r.value || 0);
        });
    } else {
        // Option A: carry forward all reprogrammed balances from strictly earlier periods + prior entries
        allSchoolReprogs.forEach((r) => {
            if (!r.program_id) return;
            const pKey = parsePeriodSortKey(r.period);
            if (pKey === null || pKey >= targetSortKey) return;
            const line = getOrCreate(r.program_id, r.rubric_id || null, r.nature);
            line.previous_balance += Number(r.value || 0);
        });

        allSchoolEntries.forEach((e) => {
            if (!e.program_id) return;
            const entryDate = String(e.date || '').slice(0, 10);
            if (!entryDate || entryDate >= dateStart) return;
            const line = getOrCreate(e.program_id, e.rubric_id || null, e.nature, e.bank_account_id || null);
            const val = Number(e.value) || 0;
            if (e.type === 'Entrada') {
                line.previous_balance += val;
            } else {
                line.previous_balance -= Math.abs(val);
            }
        });
    }

    // Aggregate current semester entries
    allSchoolEntries.forEach((e) => {
        if (!e.program_id) return;
        const entryDate = String(e.date || '').slice(0, 10);
        if (!entryDate || entryDate < dateStart || entryDate > dateEnd) return;
        const line = getOrCreate(e.program_id, e.rubric_id || null, e.nature, e.bank_account_id || null);
        const val = Number(e.value) || 0;
        if (e.type === 'Entrada') {
            line.total_income += val;
        } else {
            line.total_expense += Math.abs(val);
        }
    });

    const lines: CalculatedClosureLine[] = Array.from(map.values())
        .map((line) => {
            const previous_balance = Number(line.previous_balance.toFixed(2));
            const total_income = Number(line.total_income.toFixed(2));
            const total_expense = Number(line.total_expense.toFixed(2));
            const balance = Number((previous_balance + total_income - total_expense).toFixed(2));
            const reprogrammed_value = Math.max(0, balance);
            return {
                program_id: line.program_id,
                rubric_id: line.rubric_id,
                bank_account_id: line.bank_account_id,
                nature: line.nature,
                previous_balance,
                total_income,
                total_expense,
                balance,
                reprogrammed_value,
            };
        })
        .filter(
            (l) =>
                Math.abs(l.previous_balance) > 0.004 ||
                Math.abs(l.total_income) > 0.004 ||
                Math.abs(l.total_expense) > 0.004
        );

    return {
        lines,
        openingBalanceSource: useOfficialPrevClosure ? 'closure' : 'calculated',
    };
};

export const summarizeClosureLines = (lines: any[]): ClosureSummaryStats => {
    const sumField = (arr: any[], fn: (l: any) => number) =>
        Number(arr.reduce((acc, item) => acc + fn(item), 0).toFixed(2));

    const custeioLines = lines.filter((l) => String(l.nature || '').trim() === 'Custeio');
    const capitalLines = lines.filter((l) => String(l.nature || '').trim() === 'Capital');

    return {
        totalPreviousBalance: sumField(lines, deriveLinePreviousBalance),
        totalIncome: sumField(lines, (l) => Number(l.total_income || 0)),
        totalExpense: sumField(lines, (l) => Number(l.total_expense || 0)),
        totalBalance: sumField(lines, (l) => Number(l.balance || 0)),
        totalToReprogram: sumField(lines, deriveLineToReprogram),
        negativeLinesCount: lines.filter((l) => Number(l.balance || 0) < -0.005).length,
        custeio: {
            previousBalance: sumField(custeioLines, deriveLinePreviousBalance),
            income: sumField(custeioLines, (l) => Number(l.total_income || 0)),
            expense: sumField(custeioLines, (l) => Number(l.total_expense || 0)),
            balance: sumField(custeioLines, (l) => Number(l.balance || 0)),
            toReprogram: sumField(custeioLines, deriveLineToReprogram),
        },
        capital: {
            previousBalance: sumField(capitalLines, deriveLinePreviousBalance),
            income: sumField(capitalLines, (l) => Number(l.total_income || 0)),
            expense: sumField(capitalLines, (l) => Number(l.total_expense || 0)),
            balance: sumField(capitalLines, (l) => Number(l.balance || 0)),
            toReprogram: sumField(capitalLines, deriveLineToReprogram),
        },
    };
};

export const computeClosureValidations = (params: {
    semesterEntries: ClosureEntryInput[];
    allSchoolEntriesForBatches: ClosureEntryInput[];
    processes: { financial_entry_id: string }[];
    uploads: ClosureUploadInput[];
    year: number;
    semesterNumber: 1 | 2;
    negativeLinesCount: number;
    hasLines: boolean;
    nonReconcilableProgramIds?: Set<string>;
}): ClosureValidationResult => {
    const {
        semesterEntries,
        allSchoolEntriesForBatches,
        processes,
        uploads,
        year,
        semesterNumber,
        negativeLinesCount,
        hasLines,
        nonReconcilableProgramIds,
    } = params;

    // Ignore reversed entries for operational checks
    const activeEntries = semesterEntries.filter((e) => !isReversedStatus(e.status));

    const pendingItems: ClosureValidationItem[] = activeEntries
        .filter((e) => e.status === 'Pendente')
        .map((e) => ({
            id: e.id,
            date: e.date,
            description: e.description || 'Sem descrição',
            value: Math.abs(Number(e.value || 0)),
            status: e.status,
            category: e.category,
            program_id: e.program_id,
        }));

    // Programs without bank statements (e.g. PNAE) are not reconciled against OFX statements,
    // though pending/unaccounted checks still apply normally to them.
    const reconcilableEntries = activeEntries.filter(
        (e) => !(e.program_id && nonReconcilableProgramIds?.has(e.program_id))
    );

    const unreconciledItems: ClosureValidationItem[] = reconcilableEntries
        .filter((e) => !e.is_reconciled)
        .map((e) => ({
            id: e.id,
            date: e.date,
            description: e.description || 'Sem descrição',
            value: Math.abs(Number(e.value || 0)),
            status: e.status,
            category: e.category,
            program_id: e.program_id,
        }));

    const reconciledCount = reconcilableEntries.length - unreconciledItems.length;
    const allReconciled = reconcilableEntries.length === 0 || unreconciledItems.length === 0;

    // Accountability check: exclude tariffs/taxes/returns/investments & unify rateios by batch_id
    const processedIds = new Set(processes.map((p) => p.financial_entry_id));
    const processedBatchIds = new Set<string>();
    const batchTotalMap = new Map<string, { total: number; count: number }>();

    allSchoolEntriesForBatches.forEach((e) => {
        if (!e.batch_id) return;
        if (processedIds.has(e.id)) {
            processedBatchIds.add(e.batch_id);
        }
        const curr = batchTotalMap.get(e.batch_id) || { total: 0, count: 0 };
        curr.total += Math.abs(Number(e.value || 0));
        curr.count += 1;
        batchTotalMap.set(e.batch_id, curr);
    });

    const eligibleExits = activeEntries.filter(
        (e) =>
            e.type === 'Saída' &&
            !e.skip_accountability &&
            !isNonAccountabilityCategory(e.category) &&
            !isRemainingBalanceDescription(e.description)
    );

    const seenUnaccountedBatches = new Set<string>();
    const unaccountedItems: ClosureValidationItem[] = [];

    eligibleExits.forEach((e) => {
        if (processedIds.has(e.id)) return;
        if (e.batch_id) {
            if (processedBatchIds.has(e.batch_id)) return;
            if (seenUnaccountedBatches.has(e.batch_id)) return;
            seenUnaccountedBatches.add(e.batch_id);
        }
        const batchInfo = e.batch_id ? batchTotalMap.get(e.batch_id) : undefined;
        const isRateio = Boolean(batchInfo && batchInfo.count > 1);
        unaccountedItems.push({
            id: e.id,
            date: e.date,
            description: e.description || 'Sem descrição',
            value: isRateio ? Number(batchInfo!.total.toFixed(2)) : Math.abs(Number(e.value || 0)),
            status: e.status,
            category: e.category,
            program_id: e.program_id,
            isRateio,
        });
    });

    const allAccountable = unaccountedItems.length === 0;

    // Statements check using real bank_statement_uploads (any valid PDF/OFX/no_movement/EXEMPT upload for the month)
    const semMonths = semesterNumber === 1 ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12];
    const uploadedMonths = new Set(
        uploads
            .filter(
                (u) =>
                    u.year === year &&
                    (Boolean(u.file_url) || Boolean(u.pdf_url) || Boolean(u.no_movement))
            )
            .map((u) => u.month)
    );
    const missingMonths = semMonths.filter((m) => !uploadedMonths.has(m));
    const allStatements = missingMonths.length === 0;

    const blockingReasons: string[] = [];
    if (!hasLines) {
        blockingReasons.push('Nenhum saldo ou movimentação encontrada para o período.');
    }
    if (!allReconciled) {
        blockingReasons.push(`${unreconciledItems.length} lançamento(s) ainda não conciliado(s).`);
    }
    if (!allAccountable) {
        blockingReasons.push(`${unaccountedItems.length} pagamento(s) elegível(is) sem prestação de contas.`);
    }
    if (!allStatements) {
        blockingReasons.push(`Faltam extratos bancários nos meses: ${missingMonths.join(', ')}.`);
    }
    if (pendingItems.length > 0) {
        blockingReasons.push(`${pendingItems.length} lançamento(s) com status Pendente.`);
    }
    if (negativeLinesCount > 0) {
        blockingReasons.push(`${negativeLinesCount} linha(s) com saldo negativo no fechamento.`);
    }

    return {
        allReconciled,
        allAccountable,
        allStatements,
        pendingCount: pendingItems.length,
        totalEntries: reconcilableEntries.length,
        reconciledCount,
        exitEntries: eligibleExits.length,
        unaccountedCount: unaccountedItems.length,
        missingMonths,
        unreconciledItems,
        unaccountedItems,
        pendingItems,
        blockingReasons,
        canExecuteClosure: blockingReasons.length === 0,
    };
};
