import { FiscalCouncilMember } from '../../types';
import { ClosureDocGlobalConfig } from '../../components/settings/ClosureDocConfigSection';

export interface ReconciliationAdjustmentItem {
    history: string;
    value: number;
}

export interface ProgramClosureDocExtras {
    memoNumber?: string;
    issueDate?: string; // YYYY-MM-DD
    ownResourcesCusteio?: number;
    ownResourcesCapital?: number;
    returnedBalanceCusteio?: number;
    returnedBalanceCapital?: number;
    // Conciliação Bancária FNDE (Bloco 2 & 3)
    bankStatementBalance?: number | null;
    unlistedCredits?: ReconciliationAdjustmentItem[];
    unlistedDebits?: ReconciliationAdjustmentItem[];
    restosAPagar?: ReconciliationAdjustmentItem[];
    // Demonstrativo Sintético PNAE / Mais Merenda (Bloco III)
    syntheticPeriodMode?: '1º SEMESTRE' | '2º SEMESTRE' | 'ANUAL';
    managementType?: 'DESCENTRALIZADA' | 'CENTRALIZADA';
    studentsPublic?: number;
    studentsPhilanthropic?: number;
    daysServed?: number;
    mealsServed?: number | null;
}

export interface ClosureSchoolInfo {
    id: string;
    name: string;
    conselho_escolar?: string | null;
    cnpj?: string | null;
    inep?: string | null;
    address?: string | null;
    city?: string | null;
    uf?: string | null;
    director?: string | null;
    gee?: string | null;
    fiscal_council?: FiscalCouncilMember[] | null;
}

export interface ClosureBankAccountInfo {
    id: string;
    name?: string | null;
    bank_name?: string | null;
    agency?: string | null;
    account_number?: string | null;
    program_id?: string | null;
}

export interface ClosurePaymentRow {
    item: number;
    supplierName: string;
    supplierCnpj: string;
    description: string;
    origin: 'SEDUC' | 'FNDE';
    natureCode: 'C' | 'K' | 'C/K';
    docType: 'NFE' | 'NFS-e' | 'REC' | 'DOC';
    docNumber: string;
    docDate: string;
    paymentAuth: string;
    paymentDate: string;
    custeioValue: number;
    capitalValue: number;
}

export interface ProgramFinancialSummary {
    previousCusteio: number;
    previousCapital: number;
    creditedCusteio: number;
    creditedCapital: number;
    ownResourcesCusteio: number;
    ownResourcesCapital: number;
    yieldsCusteio: number;
    yieldsCapital: number;
    returnedCusteio: number;
    returnedCapital: number;
    totalRevenueCusteio: number;
    totalRevenueCapital: number;
    totalRevenueConsolidated: number;
    bankTariffsCusteio: number;
    bankTariffsCapital: number;
    expenseCusteio: number;
    expenseCapital: number;
    expenseTotal: number;
    finalBalanceCusteio: number;
    finalBalanceCapital: number;
    finalBalanceTotal: number;
    toReprogramCusteio: number;
    toReprogramCapital: number;
    returnedBalanceCusteio: number;
    returnedBalanceCapital: number;
}

export interface ConciliacaoFndeData {
    bankName: string;
    agency: string;
    accountNumber: string;
    statementDate: string;
    statementBalance: number;
    unlistedCredits: ReconciliationAdjustmentItem[];
    unlistedDebits: ReconciliationAdjustmentItem[];
    restosAPagar: ReconciliationAdjustmentItem[];
    totalCredits: number;
    totalDebits: number;
    totalRestos: number;
    accountingBalance: number;
}

export interface SyntheticMealData {
    programKind: 'PNAE' | 'MAIS_MERENDA';
    periodMode: '1º SEMESTRE' | '2º SEMESTRE' | 'ANUAL';
    managementType: 'DESCENTRALIZADA' | 'CENTRALIZADA';
    previousBalance: number;
    programTransfers: number;
    ownResources: number;
    yields: number;
    returnedResources: number;
    totalRevenue: number;
    foodExpense: number;
    finalBalance: number;
    familyFarmingExpense: number;
    bankTariffs: number;
    studentsPublic: number;
    studentsPhilanthropic: number;
    studentsTotal: number;
    daysServed: number;
    mealsServed: number;
    avgMealCost: number;
}

export interface EscolaHoraResourceBlock {
    reprog: number;
    received: number;
    yields: number;
    own: number;
    total: number;
    expense: number;
    balance: number;
}

export interface EscolaHoraExpenseLine {
    label: string;
    custeio: number;
    capital: number;
}

export interface EscolaDaHoraMatrixData {
    regionLabel: string;
    fardamento: EscolaHoraResourceBlock & {
        items: { fundamental: number; medio: number; integral: number; eja: number };
    };
    bensCusteio: {
        custeio: EscolaHoraResourceBlock;
        capital: EscolaHoraResourceBlock;
        items: {
            expedientePedagogico: number;
            manutencao: number;
            servicoTerceiro: number;
            despesasBancarias: number;
            materialPermanente: number;
        };
    };
    gasUtensilios: EscolaHoraResourceBlock & {
        items: { utensilios: number; gas: number };
    };
    escolaWeb: {
        internet: EscolaHoraResourceBlock;
        manutencao: EscolaHoraResourceBlock;
        items: {
            internetBandaLarga: number;
            manutencaoServicos: number;
            equipInformatica: number;
            manutInformatica: number;
            outrasDespesas: number;
        };
    };
    merendaOficinas: EscolaHoraResourceBlock & {
        items: { gas: number; utensilios: number };
    };
    emergencial: EscolaHoraResourceBlock & {
        items: { label: string; value: number }[];
    };
    extraAction: {
        title: string;
        data: EscolaHoraResourceBlock;
    };
    encontroEstudantil: EscolaHoraResourceBlock & {
        items: { label: string; value: number }[];
    };
    acoesDemocraticas: {
        custeio: EscolaHoraResourceBlock;
        capital: EscolaHoraResourceBlock;
    };
    totals: {
        reprogCusteio: number;
        reprogCapital: number;
        receivedCusteio: number;
        receivedCapital: number;
        yieldsCusteio: number;
        yieldsCapital: number;
        ownCusteio: number;
        ownCapital: number;
        revenueCusteio: number;
        revenueCapital: number;
        expenseCusteio: number;
        expenseCapital: number;
        balanceCusteio: number;
        balanceCapital: number;
        balanceTotal: number;
    };
}

export interface ProgramClosureDocumentBundle {
    programId: string;
    programName: string;
    isFederal: boolean;
    isEscolaDaHora: boolean;
    isPnae: boolean;
    isMaisMerenda: boolean;
    year: number;
    semesterNumber: 1 | 2;
    semesterLabel: string;
    semesterText: string; // "1º SEMESTRE" | "2º SEMESTRE"
    dateStart: string;
    dateEnd: string;
    issueDate: string;
    memoNumber: string;
    school: ClosureSchoolInfo;
    globalConfig: ClosureDocGlobalConfig;
    summary: ProgramFinancialSummary;
    payments: ClosurePaymentRow[];
    conciliacao: ConciliacaoFndeData;
    syntheticMeal: SyntheticMealData | null;
    escolaDaHora: EscolaDaHoraMatrixData | null;
}
