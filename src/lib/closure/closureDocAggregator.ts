import { DEFAULT_CLOSURE_DOC_CONFIG, ClosureDocGlobalConfig } from '../../components/settings/ClosureDocConfigSection';
import { getBatchBaseDescription } from '../batchRateioUtils';
import { deriveLinePreviousBalance } from '../semesterClosureUtils';
import {
    ClosureBankAccountInfo,
    ClosurePaymentRow,
    ClosureSchoolInfo,
    ConciliacaoFndeData,
    EscolaDaHoraMatrixData,
    EscolaHoraResourceBlock,
    ProgramClosureDocExtras,
    ProgramClosureDocumentBundle,
    ProgramFinancialSummary,
    SyntheticMealData,
} from './closureDocTypes';

const round2 = (n: number) => Number((Number(n) || 0).toFixed(2));

const normalize = (raw?: string | null) =>
    String(raw || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .trim();

export const classifyProgramFlags = (programName: string) => {
    const norm = normalize(programName);
    const isPnae = norm.includes('PNAE');
    const isMaisMerenda = norm.includes('MAIS MERENDA') || norm.includes('PMM');
    const isEscolaDaHora = norm.includes('ESCOLA DA HORA');
    const isFederal = norm.includes('PDDE') || norm.includes('FNDE') || isPnae;
    return { isFederal, isEscolaDaHora, isPnae, isMaisMerenda };
};

const isYieldEntry = (e: any): boolean => {
    const cat = normalize(e.category);
    const desc = normalize(e.description);
    return cat.includes('RENDIMENTO') || desc.includes('RENDIMENTO');
};

const isReturnEntry = (e: any): boolean => {
    const cat = normalize(e.category);
    return cat.includes('DEVOLUCAO');
};

const isOwnResourceEntry = (e: any): boolean => {
    const cat = normalize(e.category);
    return cat.includes('RECURSO PROPRIO') || cat.includes('RECURSOS PROPRIOS');
};

const isBankTariffEntry = (e: any): boolean => {
    const cat = normalize(e.category);
    const desc = normalize(e.description);
    return cat.includes('TARIFA') || desc.startsWith('TAR ') || desc.includes('TARIFA BANC');
};

const inferDocType = (category?: string | null): 'NFE' | 'NFS-e' | 'REC' | 'DOC' => {
    const cat = normalize(category);
    if (cat.includes('SERVICO') || cat.includes('INTERNET')) return 'NFS-e';
    if (cat.includes('COMPRA') || cat.includes('GAS') || cat.includes('PRODUTO')) return 'NFE';
    return 'NFE';
};

const emptyBlock = (): EscolaHoraResourceBlock => ({
    reprog: 0,
    received: 0,
    yields: 0,
    own: 0,
    total: 0,
    expense: 0,
    balance: 0,
});

const finalizeBlock = (b: EscolaHoraResourceBlock): EscolaHoraResourceBlock => {
    const reprog = round2(b.reprog);
    const received = round2(b.received);
    const yields = round2(b.yields);
    const own = round2(b.own);
    const total = round2(reprog + received + yields + own);
    const expense = round2(b.expense);
    const balance = round2(total - expense);
    return { reprog, received, yields, own, total, expense, balance };
};

const extractRegionFromGee = (gee?: string | null): string => {
    const match = String(gee || '').match(/(\d+)[ªºa]?/i);
    return match ? `${match[1]}ª` : '';
};

type EscolaHoraBucketKey =
    | 'fardamento'
    | 'bens_custeio'
    | 'gas_utensilios'
    | 'escola_web_internet'
    | 'escola_web_manutencao'
    | 'merenda_oficinas'
    | 'emergencial'
    | 'extra'
    | 'encontro_estudantil'
    | 'acoes_democraticas';

const resolveEscolaDaHoraBucket = (rubricName?: string | null, category?: string | null, desc?: string | null): EscolaHoraBucketKey => {
    const r = normalize(rubricName);
    const c = normalize(category);
    const d = normalize(desc);

    if (r.includes('FARDAMENTO')) return 'fardamento';
    if (r.includes('ACOES DEMOCRATICAS') || r.includes('AVANCA GREMIO') || r.includes('GREMIO')) return 'acoes_democraticas';
    if (r.includes('ESCOLA WEB') || r.includes('ESCOLA CONECTADA')) {
        if (r.includes('MANUT')) return 'escola_web_manutencao';
        return 'escola_web_internet';
    }
    if (r.includes('MERENDA OFICINA')) return 'merenda_oficinas';
    if (r.includes('GAS') || r.includes('UTENSILIO')) return 'gas_utensilios';
    if (r.includes('ENCONTRO ESTUDANTIL')) return 'encontro_estudantil';
    if (r.includes('EMERGENCIAL')) return 'emergencial';
    if (
        r.includes('JEAL') ||
        r.includes('DESFILE') ||
        r.includes('GINASIO') ||
        r.includes('QUADRA') ||
        r.includes('PARQUE AQUATICO')
    ) {
        return 'extra';
    }
    // Fallback by category/description when rubric is generic/empty
    if (!r) {
        if (c.includes('INTERNET')) return 'escola_web_internet';
        if (c.includes('GAS') || d.includes('GAS DE COZINHA') || d.includes('GLP')) return 'gas_utensilios';
        if (d.includes('FARDAMENTO') || d.includes('CAMISA ALUNO')) return 'fardamento';
    }
    return 'bens_custeio';
};

export interface BuildProgramBundleParams {
    school: ClosureSchoolInfo;
    programId: string;
    programName: string;
    year: number;
    semesterNumber: 1 | 2;
    dateStart: string;
    dateEnd: string;
    programLines: any[];
    semesterProgramEntries: any[];
    suppliers: any[];
    rubrics: any[];
    bankAccounts: ClosureBankAccountInfo[];
    chamadaPublicaEntryIds: Set<string>;
    chamadaPublicaBatchIds: Set<string>;
    extras?: ProgramClosureDocExtras;
    globalConfig?: ClosureDocGlobalConfig;
}

export const buildProgramClosureBundle = (params: BuildProgramBundleParams): ProgramClosureDocumentBundle => {
    const {
        school,
        programId,
        programName,
        year,
        semesterNumber,
        dateStart,
        dateEnd,
        programLines,
        semesterProgramEntries,
        suppliers,
        rubrics,
        bankAccounts,
        chamadaPublicaEntryIds,
        chamadaPublicaBatchIds,
        extras = {},
        globalConfig = DEFAULT_CLOSURE_DOC_CONFIG,
    } = params;

    const flags = classifyProgramFlags(programName);
    const semesterLabel = `${year}.${semesterNumber}`;
    const semesterText = semesterNumber === 1 ? '1º SEMESTRE' : '2º SEMESTRE';
    const issueDate = extras.issueDate || new Date().toISOString().split('T')[0]!;
    const memoNumber = extras.memoNumber || '';

    const supplierMap = new Map<string, any>();
    suppliers.forEach((s) => supplierMap.set(s.id, s));

    const rubricMap = new Map<string, any>();
    rubrics.forEach((r) => rubricMap.set(r.id, r));

    // 1. Opening balances from programLines (Custeio vs Capital)
    let previousCusteio = 0;
    let previousCapital = 0;
    programLines.forEach((l) => {
        const prev = deriveLinePreviousBalance(l);
        if (String(l.nature || '').trim() === 'Capital') previousCapital += prev;
        else previousCusteio += prev;
    });

    // 2. Semester entries breakdown (Custeio vs Capital)
    let creditedCusteio = 0;
    let creditedCapital = 0;
    let ownResourcesCusteio = Number(extras.ownResourcesCusteio || 0);
    let ownResourcesCapital = Number(extras.ownResourcesCapital || 0);
    let yieldsCusteio = 0;
    let yieldsCapital = 0;
    let returnedCusteio = 0;
    let returnedCapital = 0;
    let bankTariffsCusteio = 0;
    let bankTariffsCapital = 0;
    let expenseCusteio = 0;
    let expenseCapital = 0;

    semesterProgramEntries.forEach((e) => {
        const isCap = String(e.nature || '').trim() === 'Capital';
        const val = Number(e.value) || 0;
        const absVal = Math.abs(val);

        if (e.type === 'Entrada') {
            if (isYieldEntry(e)) {
                if (isCap) yieldsCapital += absVal;
                else yieldsCusteio += absVal;
            } else if (isOwnResourceEntry(e)) {
                if (isCap) ownResourcesCapital += absVal;
                else ownResourcesCusteio += absVal;
            } else {
                if (isCap) creditedCapital += absVal;
                else creditedCusteio += absVal;
            }
        } else {
            if (isReturnEntry(e)) {
                if (isCap) returnedCapital += absVal;
                else returnedCusteio += absVal;
            } else {
                if (isBankTariffEntry(e)) {
                    if (isCap) bankTariffsCapital += absVal;
                    else bankTariffsCusteio += absVal;
                }
                if (isCap) expenseCapital += absVal;
                else expenseCusteio += absVal;
            }
        }
    });

    const totalRevenueCusteio = round2(previousCusteio + creditedCusteio + ownResourcesCusteio + yieldsCusteio - returnedCusteio);
    const totalRevenueCapital = round2(previousCapital + creditedCapital + ownResourcesCapital + yieldsCapital - returnedCapital);
    const totalRevenueConsolidated = round2(totalRevenueCusteio + totalRevenueCapital);

    const finalBalanceCusteio = round2(totalRevenueCusteio - expenseCusteio);
    const finalBalanceCapital = round2(totalRevenueCapital - expenseCapital);
    const finalBalanceTotal = round2(finalBalanceCusteio + finalBalanceCapital);

    const summary: ProgramFinancialSummary = {
        previousCusteio: round2(previousCusteio),
        previousCapital: round2(previousCapital),
        creditedCusteio: round2(creditedCusteio),
        creditedCapital: round2(creditedCapital),
        ownResourcesCusteio: round2(ownResourcesCusteio),
        ownResourcesCapital: round2(ownResourcesCapital),
        yieldsCusteio: round2(yieldsCusteio),
        yieldsCapital: round2(yieldsCapital),
        returnedCusteio: round2(returnedCusteio),
        returnedCapital: round2(returnedCapital),
        totalRevenueCusteio,
        totalRevenueCapital,
        totalRevenueConsolidated,
        bankTariffsCusteio: round2(bankTariffsCusteio),
        bankTariffsCapital: round2(bankTariffsCapital),
        expenseCusteio: round2(expenseCusteio),
        expenseCapital: round2(expenseCapital),
        expenseTotal: round2(expenseCusteio + expenseCapital),
        finalBalanceCusteio,
        finalBalanceCapital,
        finalBalanceTotal,
        toReprogramCusteio: Math.max(0, finalBalanceCusteio),
        toReprogramCapital: Math.max(0, finalBalanceCapital),
        returnedBalanceCusteio: round2(extras.returnedBalanceCusteio || 0),
        returnedBalanceCapital: round2(extras.returnedBalanceCapital || 0),
    };

    // 3. Payments Table (Bloco 3 of Demonstrativo — unifies batch_id rateios and separates tariffs)
    const paymentExits = semesterProgramEntries.filter(
        (e) => e.type === 'Saída' && !isReturnEntry(e) && !isBankTariffEntry(e)
    );

    const batchGroups = new Map<string, any[]>();
    const orderedUnits: { key: string; entries: any[]; sortDate: string }[] = [];

    paymentExits.forEach((e) => {
        if (e.batch_id) {
            if (!batchGroups.has(e.batch_id)) {
                const list: any[] = [];
                batchGroups.set(e.batch_id, list);
                orderedUnits.push({
                    key: `batch:${e.batch_id}`,
                    entries: list,
                    sortDate: String(e.payment_date || e.date || ''),
                });
            }
            batchGroups.get(e.batch_id)!.push(e);
        } else {
            orderedUnits.push({
                key: `single:${e.id}`,
                entries: [e],
                sortDate: String(e.payment_date || e.date || ''),
            });
        }
    });

    orderedUnits.sort((a, b) => a.sortDate.localeCompare(b.sortDate));

    const payments: ClosurePaymentRow[] = orderedUnits.map((unit, idx) => {
        const primary = unit.entries[0]!;
        const supplier = primary.supplier_id ? supplierMap.get(primary.supplier_id) : null;
        let custeioValue = 0;
        let capitalValue = 0;
        unit.entries.forEach((entry) => {
            const absVal = Math.abs(Number(entry.value) || 0);
            if (String(entry.nature || '').trim() === 'Capital') capitalValue += absVal;
            else custeioValue += absVal;
        });

        const natureCode: 'C' | 'K' | 'C/K' =
            custeioValue > 0 && capitalValue > 0 ? 'C/K' : capitalValue > 0 ? 'K' : 'C';

        const desc =
            unit.entries.length > 1
                ? getBatchBaseDescription(unit.entries) || primary.description || ''
                : String(primary.description || '');

        return {
            item: idx + 1,
            supplierName: supplier?.name || primary.supplier_name || '—',
            supplierCnpj: supplier?.cnpj || '',
            description: desc.toUpperCase(),
            origin: flags.isFederal ? 'FNDE' : 'SEDUC',
            natureCode,
            docType: inferDocType(primary.category),
            docNumber: String(primary.document_number || ''),
            docDate: String(primary.invoice_date || primary.date || ''),
            paymentAuth: String(primary.auth_number || ''),
            paymentDate: String(primary.payment_date || primary.date || ''),
            custeioValue: round2(custeioValue),
            capitalValue: round2(capitalValue),
        };
    });

    // 4. Conciliação Bancária FNDE
    const linkedAccount =
        bankAccounts.find((ba) => ba.program_id === programId) ||
        bankAccounts.find((ba) => programLines.some((l) => l.bank_account_id === ba.id));

    const unlistedCredits = (extras.unlistedCredits || []).filter((i) => i.history || Number(i.value) > 0);
    const unlistedDebits = (extras.unlistedDebits || []).filter((i) => i.history || Number(i.value) > 0);
    const restosAPagar = (extras.restosAPagar || []).filter((i) => i.history || Number(i.value) > 0);

    const totalCredits = round2(unlistedCredits.reduce((s, i) => s + (Number(i.value) || 0), 0));
    const totalDebits = round2(unlistedDebits.reduce((s, i) => s + (Number(i.value) || 0), 0));
    const totalRestos = round2(restosAPagar.reduce((s, i) => s + (Number(i.value) || 0), 0));

    const statementBalance =
        extras.bankStatementBalance !== undefined && extras.bankStatementBalance !== null
            ? round2(extras.bankStatementBalance)
            : round2(summary.finalBalanceTotal - totalCredits + totalDebits + totalRestos);

    const accountingBalance = round2(statementBalance + totalCredits - (totalDebits + totalRestos));

    const conciliacao: ConciliacaoFndeData = {
        bankName: linkedAccount?.bank_name || '',
        agency: linkedAccount?.agency || '',
        accountNumber: linkedAccount?.account_number || '',
        statementDate: dateEnd,
        statementBalance,
        unlistedCredits,
        unlistedDebits,
        restosAPagar,
        totalCredits,
        totalDebits,
        totalRestos,
        accountingBalance,
    };

    // 5. Demonstrativo Sintético Semestral (PNAE / Mais Merenda)
    let syntheticMeal: SyntheticMealData | null = null;
    if (flags.isPnae || flags.isMaisMerenda) {
        const totalTariffs = round2(summary.bankTariffsCusteio + summary.bankTariffsCapital);
        const foodExpense = round2(summary.expenseTotal - totalTariffs);

        let familyFarmingExpense = 0;
        semesterProgramEntries.forEach((e) => {
            if (e.type !== 'Saída' || isReturnEntry(e) || isBankTariffEntry(e)) return;
            const rubName = normalize(e.rubric_id ? rubricMap.get(e.rubric_id)?.name : e.rubric);
            const isFam =
                chamadaPublicaEntryIds.has(e.id) ||
                (e.batch_id && chamadaPublicaBatchIds.has(e.batch_id)) ||
                rubName.includes('CHAMADA PUBLICA') ||
                rubName.includes('AGRICULTURA FAMILIAR');
            if (isFam) {
                familyFarmingExpense += Math.abs(Number(e.value) || 0);
            }
        });

        const studentsPublic = Math.max(0, Number(extras.studentsPublic || 0));
        const studentsPhilanthropic = Math.max(0, Number(extras.studentsPhilanthropic || 0));
        const studentsTotal = studentsPublic + studentsPhilanthropic;
        const daysServed = Math.max(0, Number(extras.daysServed || 0));
        const mealsServed =
            extras.mealsServed !== undefined && extras.mealsServed !== null
                ? Math.max(0, Number(extras.mealsServed))
                : studentsTotal * daysServed;
        const avgMealCost = mealsServed > 0 ? round2(foodExpense / mealsServed) : 0;

        syntheticMeal = {
            programKind: flags.isPnae ? 'PNAE' : 'MAIS_MERENDA',
            periodMode: extras.syntheticPeriodMode || (semesterNumber === 1 ? '1º SEMESTRE' : '2º SEMESTRE'),
            managementType: extras.managementType || 'DESCENTRALIZADA',
            previousBalance: round2(summary.previousCusteio + summary.previousCapital),
            programTransfers: round2(summary.creditedCusteio + summary.creditedCapital),
            ownResources: round2(summary.ownResourcesCusteio + summary.ownResourcesCapital),
            yields: round2(summary.yieldsCusteio + summary.yieldsCapital),
            returnedResources: round2(summary.returnedCusteio + summary.returnedCapital),
            totalRevenue: summary.totalRevenueConsolidated,
            foodExpense,
            finalBalance: summary.finalBalanceTotal,
            familyFarmingExpense: round2(familyFarmingExpense),
            bankTariffs: totalTariffs,
            studentsPublic,
            studentsPhilanthropic,
            studentsTotal,
            daysServed,
            mealsServed,
            avgMealCost,
        };
    }

    // 6. Formulário de Acompanhamento — Escola da Hora (Folhas 1 e 2)
    let escolaDaHora: EscolaDaHoraMatrixData | null = null;
    if (flags.isEscolaDaHora) {
        const fardamento = emptyBlock();
        const bensCusteioC = emptyBlock();
        const bensCusteioK = emptyBlock();
        const gasUtensilios = emptyBlock();
        const webInternet = emptyBlock();
        const webManutencao = emptyBlock();
        const merendaOficinas = emptyBlock();
        const emergencial = emptyBlock();
        const extraBlock = emptyBlock();
        const encontroEstudantil = emptyBlock();
        const acoesDemC = emptyBlock();
        const acoesDemK = emptyBlock();

        let extraTitle = 'OUTRAS AÇÕES';
        const fardItems = { fundamental: 0, medio: 0, integral: 0, eja: 0 };
        const bensItems = {
            expedientePedagogico: 0,
            manutencao: 0,
            servicoTerceiro: 0,
            despesasBancarias: 0,
            materialPermanente: 0,
        };
        const gasItems = { utensilios: 0, gas: 0 };
        const webItems = {
            internetBandaLarga: 0,
            manutencaoServicos: 0,
            equipInformatica: 0,
            manutInformatica: 0,
            outrasDespesas: 0,
        };
        const merendaItems = { gas: 0, utensilios: 0 };
        const emergItems: { label: string; value: number }[] = [];
        const encontroItems: { label: string; value: number }[] = [];

        const getTargetBlock = (bucket: EscolaHoraBucketKey, isCap: boolean): EscolaHoraResourceBlock => {
            switch (bucket) {
                case 'fardamento': return fardamento;
                case 'gas_utensilios': return gasUtensilios;
                case 'escola_web_internet': return webInternet;
                case 'escola_web_manutencao': return webManutencao;
                case 'merenda_oficinas': return merendaOficinas;
                case 'emergencial': return emergencial;
                case 'extra': return extraBlock;
                case 'encontro_estudantil': return encontroEstudantil;
                case 'acoes_democraticas': return isCap ? acoesDemK : acoesDemC;
                case 'bens_custeio':
                default:
                    return isCap ? bensCusteioK : bensCusteioC;
            }
        };

        // Distribute opening balances by rubric/nature
        programLines.forEach((l) => {
            const rubName = l.rubrics?.name || (l.rubric_id ? rubricMap.get(l.rubric_id)?.name : '') || '';
            const bucket = resolveEscolaDaHoraBucket(rubName);
            if (bucket === 'extra' && rubName) extraTitle = rubName.toUpperCase();
            const isCap = String(l.nature || '').trim() === 'Capital';
            getTargetBlock(bucket, isCap).reprog += deriveLinePreviousBalance(l);
        });

        // Distribute semester entries by rubric/nature
        semesterProgramEntries.forEach((e) => {
            const rubName = (e.rubric_id ? rubricMap.get(e.rubric_id)?.name : e.rubric) || '';
            const bucket = resolveEscolaDaHoraBucket(rubName, e.category, e.description);
            if (bucket === 'extra' && rubName) extraTitle = rubName.toUpperCase();
            const isCap = String(e.nature || '').trim() === 'Capital';
            const absVal = Math.abs(Number(e.value) || 0);
            const target = getTargetBlock(bucket, isCap);

            if (e.type === 'Entrada') {
                if (isYieldEntry(e)) target.yields += absVal;
                else if (isOwnResourceEntry(e)) target.own += absVal;
                else target.received += absVal;
            } else if (isReturnEntry(e)) {
                target.received -= absVal;
            } else {
                target.expense += absVal;
                const dNorm = normalize(e.description);
                const cNorm = normalize(e.category);

                if (bucket === 'fardamento') {
                    if (dNorm.includes('FUNDAMENTAL')) fardItems.fundamental += absVal;
                    else if (dNorm.includes('INTEGRAL')) fardItems.integral += absVal;
                    else if (dNorm.includes('EJA')) fardItems.eja += absVal;
                    else fardItems.medio += absVal;
                } else if (bucket === 'bens_custeio') {
                    if (isCap) {
                        bensItems.materialPermanente += absVal;
                    } else if (isBankTariffEntry(e)) {
                        bensItems.despesasBancarias += absVal;
                    } else if (cNorm.includes('SERVICO')) {
                        bensItems.servicoTerceiro += absVal;
                    } else if (dNorm.includes('MANUT')) {
                        bensItems.manutencao += absVal;
                    } else {
                        bensItems.expedientePedagogico += absVal;
                    }
                } else if (bucket === 'gas_utensilios') {
                    if (dNorm.includes('UTENSILIO') || dNorm.includes('COZINHA')) gasItems.utensilios += absVal;
                    else gasItems.gas += absVal;
                } else if (bucket === 'escola_web_internet') {
                    webItems.internetBandaLarga += absVal;
                } else if (bucket === 'escola_web_manutencao') {
                    if (cNorm.includes('SERVICO')) webItems.manutInformatica += absVal;
                    else if (dNorm.includes('INFORMATICA') || dNorm.includes('EQUIP')) webItems.equipInformatica += absVal;
                    else webItems.manutencaoServicos += absVal;
                } else if (bucket === 'merenda_oficinas') {
                    if (dNorm.includes('UTENSILIO')) merendaItems.utensilios += absVal;
                    else merendaItems.gas += absVal;
                } else if (bucket === 'emergencial') {
                    emergItems.push({ label: String(e.description || 'DESPESA EMERGENCIAL').toUpperCase(), value: round2(absVal) });
                } else if (bucket === 'encontro_estudantil') {
                    encontroItems.push({ label: String(e.description || 'ENCONTRO ESTUDANTIL').toUpperCase(), value: round2(absVal) });
                }
            }
        });

        const fFard = finalizeBlock(fardamento);
        const fBensC = finalizeBlock(bensCusteioC);
        const fBensK = finalizeBlock(bensCusteioK);
        const fGas = finalizeBlock(gasUtensilios);
        const fWebInt = finalizeBlock(webInternet);
        const fWebMan = finalizeBlock(webManutencao);
        const fMerenda = finalizeBlock(merendaOficinas);
        const fEmerg = finalizeBlock(emergencial);
        const fExtra = finalizeBlock(extraBlock);
        const fEncontro = finalizeBlock(encontroEstudantil);
        const fAcoesC = finalizeBlock(acoesDemC);
        const fAcoesK = finalizeBlock(acoesDemK);

        const custeioBlocks = [fFard, fBensC, fGas, fWebInt, fWebMan, fMerenda, fEmerg, fExtra, fEncontro, fAcoesC];
        const capitalBlocks = [fBensK, fAcoesK];
        const sumB = (arr: EscolaHoraResourceBlock[], k: keyof EscolaHoraResourceBlock) =>
            round2(arr.reduce((acc, b) => acc + b[k], 0));

        escolaDaHora = {
            regionLabel: extractRegionFromGee(school.gee),
            fardamento: {
                ...fFard,
                items: {
                    fundamental: round2(fardItems.fundamental),
                    medio: round2(fardItems.medio),
                    integral: round2(fardItems.integral),
                    eja: round2(fardItems.eja),
                },
            },
            bensCusteio: {
                custeio: fBensC,
                capital: fBensK,
                items: {
                    expedientePedagogico: round2(bensItems.expedientePedagogico),
                    manutencao: round2(bensItems.manutencao),
                    servicoTerceiro: round2(bensItems.servicoTerceiro),
                    despesasBancarias: round2(bensItems.despesasBancarias),
                    materialPermanente: round2(bensItems.materialPermanente),
                },
            },
            gasUtensilios: {
                ...fGas,
                items: {
                    utensilios: round2(gasItems.utensilios),
                    gas: round2(gasItems.gas),
                },
            },
            escolaWeb: {
                internet: fWebInt,
                manutencao: fWebMan,
                items: {
                    internetBandaLarga: round2(webItems.internetBandaLarga),
                    manutencaoServicos: round2(webItems.manutencaoServicos),
                    equipInformatica: round2(webItems.equipInformatica),
                    manutInformatica: round2(webItems.manutInformatica),
                    outrasDespesas: round2(webItems.outrasDespesas),
                },
            },
            merendaOficinas: {
                ...fMerenda,
                items: {
                    gas: round2(merendaItems.gas),
                    utensilios: round2(merendaItems.utensilios),
                },
            },
            emergencial: { ...fEmerg, items: emergItems },
            extraAction: { title: extraTitle, data: fExtra },
            encontroEstudantil: { ...fEncontro, items: encontroItems },
            acoesDemocraticas: { custeio: fAcoesC, capital: fAcoesK },
            totals: {
                reprogCusteio: sumB(custeioBlocks, 'reprog'),
                reprogCapital: sumB(capitalBlocks, 'reprog'),
                receivedCusteio: sumB(custeioBlocks, 'received'),
                receivedCapital: sumB(capitalBlocks, 'received'),
                yieldsCusteio: sumB(custeioBlocks, 'yields'),
                yieldsCapital: sumB(capitalBlocks, 'yields'),
                ownCusteio: sumB(custeioBlocks, 'own'),
                ownCapital: sumB(capitalBlocks, 'own'),
                revenueCusteio: sumB(custeioBlocks, 'total'),
                revenueCapital: sumB(capitalBlocks, 'total'),
                expenseCusteio: sumB(custeioBlocks, 'expense'),
                expenseCapital: sumB(capitalBlocks, 'expense'),
                balanceCusteio: sumB(custeioBlocks, 'balance'),
                balanceCapital: sumB(capitalBlocks, 'balance'),
                balanceTotal: round2(sumB(custeioBlocks, 'balance') + sumB(capitalBlocks, 'balance')),
            },
        };
    }

    return {
        programId,
        programName,
        ...flags,
        year,
        semesterNumber,
        semesterLabel,
        semesterText,
        dateStart,
        dateEnd,
        issueDate,
        memoNumber,
        school,
        globalConfig,
        summary,
        payments,
        conciliacao,
        syntheticMeal,
        escolaDaHora,
    };
};
