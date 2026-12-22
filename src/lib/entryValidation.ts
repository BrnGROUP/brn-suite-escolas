import { TransactionNature, TransactionStatus } from '../types';

/**
 * UI sentinel representing an explicit user choice for "Geral (Somente Natureza — Custeio/Capital)"
 * on programs that also have specific rubrics. Always normalized back to `null` before saving to Postgres.
 */
export const GENERAL_RUBRIC_SENTINEL = '__GENERAL__';

export const normalizeRubricIdForDb = (val?: string | null): string | null => {
    if (!val || val === GENERAL_RUBRIC_SENTINEL) return null;
    return val;
};

export type EntryValidationField =
    | 'totalValue'
    | 'date'
    | 'selectedSchoolId'
    | 'selectedProgramId'
    | 'selectedSupplierId'
    | 'mainDescription'
    | 'selectedBankAccountId'
    | 'selectedPaymentMethodId'
    | 'documentNumber'
    | 'authNumber'
    | 'invoiceDate'
    | 'paymentDate'
    | 'paymentVoucher'
    | 'singleRubricId'
    | 'singleNature'
    | 'splitItems';

export type EntryFieldErrors = Partial<Record<EntryValidationField, string>>;

export interface EntryAttachmentLike {
    category?: string | null;
    name?: string | null;
}

export interface PaidRequirementsInput {
    type: 'Entrada' | 'Saída';
    isSimplified: boolean;
    isPnae: boolean;
    availableBankAccountsCount: number;
    selectedBankAccountId: string;
    selectedPaymentMethodId: string;
    authNumber: string;
    paymentDate: string;
    attachments: EntryAttachmentLike[];
}

export interface EntryValidationInput {
    type: 'Entrada' | 'Saída';
    category: string;
    isSimplified: boolean;
    isPnae: boolean;
    isClassificationHidden: boolean;
    availableBankAccountsCount: number;
    filteredRubricsCount: number;
    totalValue: string;
    date: string;
    selectedSchoolId: string;
    selectedProgramId: string;
    selectedSupplierId: string;
    mainDescription: string;
    selectedBankAccountId: string;
    selectedPaymentMethodId: string;
    status: TransactionStatus;
    documentNumber: string;
    authNumber: string;
    invoiceDate: string;
    paymentDate: string;
    attachments: EntryAttachmentLike[];
    isSplitMode: boolean;
    singleRubricId: string;
    singleNature: TransactionNature | string;
    splitItems: Array<{ rubricId: string; nature: TransactionNature | string; value: number }>;
}

export interface EntryValidationResult {
    isValid: boolean;
    errors: EntryFieldErrors;
    firstErrorField: EntryValidationField | null;
    summaryLabels: string[];
}

export const ENTRY_FIELD_LABELS: Record<EntryValidationField, string> = {
    totalValue: 'Valor',
    date: 'Data',
    selectedSchoolId: 'Escola',
    selectedProgramId: 'Programa',
    selectedSupplierId: 'Fornecedor',
    mainDescription: 'Descrição',
    selectedBankAccountId: 'Conta Bancária',
    selectedPaymentMethodId: 'Forma de Pagamento',
    documentNumber: 'Nº do Documento',
    authNumber: 'Nº Pagamento',
    invoiceDate: 'Data da Nota',
    paymentDate: 'Data do Pagamento',
    paymentVoucher: 'Comprovante de Pagamento',
    singleRubricId: 'Rubrica',
    singleNature: 'Natureza',
    splitItems: 'Rateio / Classificação',
};

export const ENTRY_FIELD_DOM_IDS: Record<EntryValidationField, string> = {
    totalValue: 'entry_total_value_wrapper',
    date: 'entry_date',
    selectedSchoolId: 'entry_school_id',
    selectedProgramId: 'entry_program_id',
    selectedSupplierId: 'entry_supplier_id',
    mainDescription: 'main_description',
    selectedBankAccountId: 'entry_bank_account_id',
    selectedPaymentMethodId: 'entry_payment_method_id',
    documentNumber: 'document_number',
    authNumber: 'auth_number',
    invoiceDate: 'invoice_date',
    paymentDate: 'payment_date',
    paymentVoucher: 'entry_payment_voucher_section',
    singleRubricId: 'entry_single_rubric',
    singleNature: 'entry_single_nature',
    splitItems: 'entry_split_section',
};

export const hasPaymentVoucherAttachment = (
    attachments?: EntryAttachmentLike[] | null
): boolean => {
    if (!Array.isArray(attachments) || attachments.length === 0) return false;
    return attachments.some((a) => {
        const cat = (a?.category || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim()
            .toLowerCase();
        const name = (a?.name || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim()
            .toLowerCase();
        return (
            cat === 'comprovante' ||
            cat === 'comprovante de pagamento' ||
            cat === 'prestacao completa' ||
            name.includes('comprovante')
        );
    });
};

export const hasFullAccountabilityPacketAttachment = (
    attachments?: EntryAttachmentLike[] | null
): boolean => {
    if (!Array.isArray(attachments) || attachments.length === 0) return false;
    return attachments.some((a) => {
        const cat = (a?.category || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim()
            .toLowerCase();
        return cat === 'prestacao completa';
    });
};

export const shouldAutoConcludeAccountability = (
    entryStatus?: TransactionStatus | string | null,
    attachments?: EntryAttachmentLike[] | null
): boolean => {
    if (!entryStatus || !isEntryStatusPaidLike(entryStatus)) return false;
    return hasFullAccountabilityPacketAttachment(attachments);
};

export const getMissingPaidRequirements = (input: PaidRequirementsInput): string[] => {
    if (input.isSimplified || input.type !== 'Saída') return [];
    const missing: string[] = [];
    if (!input.isPnae && input.availableBankAccountsCount > 0 && !input.selectedBankAccountId) {
        missing.push('Conta Bancária');
    }
    if (!input.selectedPaymentMethodId) {
        missing.push('Forma de Pagamento');
    }
    if (!input.authNumber || !input.authNumber.trim()) {
        missing.push('Nº Pagamento');
    }
    if (!input.paymentDate) {
        missing.push('Data do Pagamento');
    }
    if (!hasPaymentVoucherAttachment(input.attachments)) {
        missing.push('Comprovante');
    }
    return missing;
};

export const isEntryStatusPaidLike = (status: TransactionStatus | string): boolean => {
    return (
        status === TransactionStatus.PAGO ||
        status === TransactionStatus.RECEBIDO ||
        status === TransactionStatus.CONCILIADO ||
        status === TransactionStatus.CONSOLIDADO
    );
};

const SIMPLIFIED_ENTRY_CATEGORIES = [
    'TARIFA BANCÁRIA',
    'RENDIMENTO DE APLICAÇÃO',
    'APLICAÇÃO FINANCEIRA',
    'RESGATE DE APLICAÇÃO',
    'DEVOLUÇÃO DE RECURSO (FNDE/ESTADO)',
    'REPASSE / CRÉDITO',
    'DOAÇÃO/RECURSOS PRÓPRIOS',
    'IMPOSTOS / TRIBUTOS',
    'REEMBOLSO / ESTORNO',
];

export const isSimplifiedEntryCategory = (category?: string | null): boolean => {
    const norm = (category || '').trim().toUpperCase();
    return SIMPLIFIED_ENTRY_CATEGORIES.includes(norm);
};

export const validateEntryForm = (input: EntryValidationInput): EntryValidationResult => {
    const errors: EntryFieldErrors = {};
    const orderedKeys: EntryValidationField[] = [];

    const addError = (field: EntryValidationField, message: string) => {
        if (!errors[field]) {
            errors[field] = message;
            orderedKeys.push(field);
        }
    };

    // 1. Value validation (> 0, allowing negative only for Rendimento de Aplicação)
    const valNum = parseFloat(input.totalValue);
    const isYield = input.category?.trim().toUpperCase() === 'RENDIMENTO DE APLICAÇÃO';
    if (!input.totalValue || Number.isNaN(valNum) || valNum === 0) {
        addError('totalValue', 'Informe um valor maior que R$ 0,00.');
    } else if (!isYield && valNum < 0) {
        addError('totalValue', 'Informe um valor positivo maior que R$ 0,00.');
    }

    // 2. Date (for simplified entries)
    if (input.isSimplified && !input.date) {
        addError('date', 'Informe a data do lançamento.');
    }

    // 3. School & Program
    if (!input.selectedSchoolId) {
        addError('selectedSchoolId', 'Selecione a escola.');
    }
    if (!input.selectedProgramId) {
        addError('selectedProgramId', 'Selecione o programa.');
    }

    // 4. Supplier (required for non-simplified entries)
    if (!input.isSimplified && !input.selectedSupplierId) {
        addError('selectedSupplierId', 'Selecione o fornecedor.');
    }

    // 5. Description
    if (!input.mainDescription || !input.mainDescription.trim()) {
        addError('mainDescription', 'Informe a descrição do lançamento.');
    }

    // 6. Paid/Reconciled expense requirements (Bank Account, Payment Method, Auth Number, Payment Date, Voucher)
    const requirePaymentDetails =
        !input.isSimplified &&
        input.type === 'Saída' &&
        isEntryStatusPaidLike(input.status);

    if (requirePaymentDetails) {
        if (!input.isPnae && input.availableBankAccountsCount > 0 && !input.selectedBankAccountId) {
            addError('selectedBankAccountId', 'Selecione a conta bancária do pagamento.');
        }
        if (!input.selectedPaymentMethodId) {
            addError('selectedPaymentMethodId', 'Selecione a forma de pagamento.');
        }
    }

    // 7. Invoice Document Number, Auth Number & Invoice Date
    if (!input.isSimplified) {
        if (!input.documentNumber || !input.documentNumber.trim()) {
            addError('documentNumber', 'Informe o número da nota / documento.');
        }
        if (requirePaymentDetails && (!input.authNumber || !input.authNumber.trim())) {
            addError('authNumber', 'Informe o número do pagamento.');
        }
        if (!input.invoiceDate) {
            addError('invoiceDate', 'Informe a data da nota fiscal.');
        }
    }

    // 8. Payment Date required when Paid/Reconciled + chronological consistency check
    if (requirePaymentDetails && !input.paymentDate) {
        addError('paymentDate', 'Informe a data do pagamento.');
    } else if (
        !input.isSimplified &&
        input.invoiceDate &&
        input.paymentDate &&
        input.paymentDate < input.invoiceDate
    ) {
        addError('paymentDate', 'A Data do Pagamento não pode ser anterior à Data da Nota.');
    }

    // 8b. Payment Voucher attachment required when Paid/Reconciled
    if (requirePaymentDetails && !hasPaymentVoucherAttachment(input.attachments)) {
        addError(
            'paymentVoucher',
            'Anexe o Comprovante de Pagamento (ou a Prestação Completa) para marcar o lançamento como Pago/Conciliado.'
        );
    }

    // 9. Financial Classification (Rubric & Nature / Split)
    const requireRubric =
        !input.isSimplified &&
        !input.isClassificationHidden &&
        input.filteredRubricsCount > 0;

    if (input.isSplitMode) {
        if (input.splitItems.length === 0) {
            addError('splitItems', 'Adicione ao menos um item no rateio.');
        } else {
            const splitTotal = input.splitItems.reduce((acc, item) => acc + (Number(item.value) || 0), 0);
            if (!Number.isNaN(valNum) && Math.abs(splitTotal - Math.abs(valNum)) > 0.01) {
                addError(
                    'splitItems',
                    `A soma do rateio (R$ ${splitTotal.toFixed(2)}) deve ser igual ao valor total (R$ ${Math.abs(valNum).toFixed(2)}).`
                );
            } else if (input.splitItems.some((item) => !item.nature || (Number(item.value) || 0) <= 0)) {
                addError('splitItems', 'Todos os itens do rateio devem ter natureza e valor maior que zero.');
            } else if (requireRubric && input.splitItems.some((item) => !item.rubricId)) {
                addError('splitItems', 'Selecione a rubrica (ou "Geral") em todos os itens do rateio.');
            }
        }
    } else {
        if (requireRubric && !input.singleRubricId) {
            addError('singleRubricId', 'Selecione uma rubrica ou "Geral (Somente Natureza)".');
        }
        if (!input.singleNature) {
            addError('singleNature', 'Selecione a natureza (Custeio ou Capital).');
        }
    }

    return {
        isValid: orderedKeys.length === 0,
        errors,
        firstErrorField: orderedKeys[0] || null,
        summaryLabels: orderedKeys.map((k) => ENTRY_FIELD_LABELS[k]),
    };
};
