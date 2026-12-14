import { describe, it, expect } from 'vitest';
import { buildProgramClosureBundle } from './closureDocAggregator';
import {
    renderProgramInstitutionalHeader,
    resolveProgramBrand,
} from './templates/sharedPrintStyles';

describe('closureDocAggregator — Agregação Oficial dos 6 Documentos do Fechamento', () => {
    const baseSchool = {
        id: 'sch-1',
        name: 'ROCHA CAVALCANTI',
        conselho_escolar: 'CONSELHO ESCOLAR DA ESCOLA ESTADUAL ROCHA CAVALCANTI',
        cnpj: '00.769.360/0001-52',
        address: 'RUA CORREIA OLIVEIRA, 200-CENTRO',
        city: 'UNIÃO DOS PALMARES',
        uf: 'AL',
        director: 'Maria Elisângela Almeida Nascimento',
        gee: '7ª GEE - GERÊNCIA REGIONAL DA EDUCAÇÃO',
        fiscal_council: [
            { order: 1, name: 'REGINALDO VILELA DE LIMA', address: 'RUA COSTA RÊGO', rg: '8712352 SDS/PE', cpf: '099.613.244-98' },
        ],
    };

    it('fecha contabilmente Memorando, Parecer, Conciliação FNDE, Pagamentos (com rateio unificado e tarifa separada) e Matriz Escola da Hora', () => {
        const rubrics = [
            { id: 'r-fard', name: 'Fardamento' },
            { id: 'r-gas', name: 'Gás de Cozinha' },
            { id: 'r-web', name: 'Escola Web - Internet' },
            { id: 'r-dem-k', name: 'Ações Democráticas - CAPITAL' },
        ];
        const suppliers = [
            { id: 'sup-1', name: 'L.A. PINHEIRO DA SILVA', cnpj: '43.636.692/0001-71' },
            { id: 'sup-2', name: 'JACKSON EDUARDO DA SILVA', cnpj: '12.345.678/0001-90' },
        ];

        const programLines = [
            { program_id: 'prog-eh', rubric_id: 'r-fard', nature: 'Custeio', previous_balance: 10000, total_income: 5000, total_expense: 12000, balance: 3000, reprogrammed_value: 3000 },
            { program_id: 'prog-eh', rubric_id: 'r-dem-k', nature: 'Capital', previous_balance: 5000, total_income: 0, total_expense: 3652, balance: 1348, reprogrammed_value: 1348 },
            { program_id: 'prog-eh', rubric_id: null, nature: 'Capital', previous_balance: 5000, total_income: 0, total_expense: 3652, balance: 1348, reprogrammed_value: 1348 },
            { program_id: 'prog-eh', rubric_id: null, nature: 'Custeio', previous_balance: 2000, total_income: 500, total_expense: 448, balance: 2052, reprogrammed_value: 2052 },
        ];

        const semesterEntries = [
            { id: 'e-in1', program_id: 'prog-eh', rubric_id: 'r-fard', nature: 'Custeio', type: 'Entrada', value: 5000, date: '2026-08-01', category: 'Repasse / Crédito' },
            { id: 'e-rend', program_id: 'prog-eh', rubric_id: null, nature: 'Custeio', type: 'Entrada', value: 500, date: '2026-08-31', category: 'Rendimento de Aplicação' },
            { id: 'e-out1', program_id: 'prog-eh', rubric_id: 'r-fard', supplier_id: 'sup-1', nature: 'Custeio', type: 'Saída', value: -12000, date: '2026-09-10', payment_date: '2026-09-12', document_number: '44', auth_number: '33692', category: 'Contratação de Serviços', description: 'CONFECÇÃO DE FARDAMENTO' },
            // Rateio de 2 parcelas Capital na mesma NF -> deve virar 1 linha no Bloco 3 de Pagamentos (R$ 7.304,00)
            { id: 'e-rat1', batch_id: 'b-imp', program_id: 'prog-eh', rubric_id: 'r-dem-k', supplier_id: 'sup-2', nature: 'Capital', type: 'Saída', value: -3652, date: '2026-10-05', payment_date: '2026-10-06', document_number: '99', auth_number: '88776', category: 'Compra de Produtos', description: 'IMPRESSORA BROTHER - AÇÕES DEMOCRÁTICAS' },
            { id: 'e-rat2', batch_id: 'b-imp', program_id: 'prog-eh', rubric_id: null, supplier_id: 'sup-2', nature: 'Capital', type: 'Saída', value: -3652, date: '2026-10-05', payment_date: '2026-10-06', document_number: '99', auth_number: '88776', category: 'Compra de Produtos', description: 'IMPRESSORA BROTHER - CAPITAL' },
            // Tarifa bancária -> separada da lista de fornecedores e consolidada em TARIFAS BANCÁRIAS
            { id: 'e-tar', program_id: 'prog-eh', rubric_id: null, nature: 'Custeio', type: 'Saída', value: -448, date: '2026-10-30', category: 'Tarifa Bancária', description: 'TAR PIX' },
        ];

        const bundle = buildProgramClosureBundle({
            school: baseSchool,
            programId: 'prog-eh',
            programName: 'Escola da Hora',
            year: 2026,
            semesterNumber: 2,
            dateStart: '2026-07-01',
            dateEnd: '2026-12-31',
            programLines,
            semesterProgramEntries: semesterEntries,
            suppliers,
            rubrics,
            bankAccounts: [{ id: 'ba-1', program_id: 'prog-eh', bank_name: 'BANCO DO BRASIL', agency: '0789-7', account_number: '12345-6' }],
            chamadaPublicaEntryIds: new Set(),
            chamadaPublicaBatchIds: new Set(),
            extras: {
                memoNumber: '05/2026',
                bankStatementBalance: 7327.2,
                unlistedCredits: [{ history: 'Recomposição de saldo', value: 420.8 }],
            },
        });

        expect(bundle.isEscolaDaHora).toBe(true);
        expect(bundle.isFederal).toBe(false);

        // Conferência contábil: Receita Total = Anterior (22.000) + Creditado (5.000) + Rendimento (500) = 27.500
        expect(bundle.summary.totalRevenueConsolidated).toBe(27500);
        // Despesa Total = 12.000 + 7.304 + 448 = 19.752 -> Saldo Final = 7.748
        expect(bundle.summary.expenseTotal).toBe(19752);
        expect(bundle.summary.finalBalanceTotal).toBe(7748);
        expect(bundle.summary.bankTariffsCusteio).toBe(448);

        // Pagamentos Efetuados: apenas 2 linhas (Fardamento + Rateio unificado da Impressora), sem Tarifa
        expect(bundle.payments).toHaveLength(2);
        expect(bundle.payments[0]!.docType).toBe('NFS-e');
        expect(bundle.payments[1]!.capitalValue).toBe(7304);
        expect(bundle.payments[1]!.docType).toBe('NFE');

        // Conciliação FNDE: 7327.20 + 420.80 = 7748.00
        expect(bundle.conciliacao.accountingBalance).toBe(7748);

        // Matriz Escola da Hora fecha 100% com o Saldo Consolidado!
        expect(bundle.escolaDaHora).not.toBeNull();
        expect(bundle.escolaDaHora!.regionLabel).toBe('7ª');
        expect(bundle.escolaDaHora!.totals.balanceTotal).toBe(7748);
    });

    it('calcula Demonstrativo Sintético do PNAE com Agricultura Familiar automática e Custo Médio da Refeição', () => {
        const bundle = buildProgramClosureBundle({
            school: baseSchool,
            programId: 'prog-pnae',
            programName: 'FNDE / PNAE',
            year: 2026,
            semesterNumber: 1,
            dateStart: '2026-01-01',
            dateEnd: '2026-06-30',
            programLines: [
                { program_id: 'prog-pnae', rubric_id: null, nature: 'Custeio', previous_balance: 13.45, total_income: 44705, total_expense: 17920.28, balance: 26798.17, reprogrammed_value: 26798.17 },
            ],
            semesterProgramEntries: [
                { id: 'p-in', program_id: 'prog-pnae', nature: 'Custeio', type: 'Entrada', value: 44705, date: '2026-02-10', category: 'Repasse / Crédito' },
                { id: 'p-af', program_id: 'prog-pnae', nature: 'Custeio', type: 'Saída', value: -15673.82, date: '2026-04-10', category: 'Compra de Produtos', description: 'MERENDA CHAMADA PÚBLICA' },
                { id: 'p-conv', program_id: 'prog-pnae', nature: 'Custeio', type: 'Saída', value: -2246.46, date: '2026-05-10', category: 'Compra de Produtos', description: 'MERENDA CONVENCIONAL' },
            ],
            suppliers: [],
            rubrics: [],
            bankAccounts: [],
            chamadaPublicaEntryIds: new Set(['p-af']),
            chamadaPublicaBatchIds: new Set(),
            extras: {
                studentsPublic: 764,
                daysServed: 101,
            },
        });

        expect(bundle.isPnae).toBe(true);
        expect(bundle.isFederal).toBe(true);
        expect(bundle.syntheticMeal).not.toBeNull();
        expect(bundle.syntheticMeal!.totalRevenue).toBe(44718.45);
        expect(bundle.syntheticMeal!.foodExpense).toBe(17920.28);
        expect(bundle.syntheticMeal!.familyFarmingExpense).toBe(15673.82);
        expect(bundle.syntheticMeal!.finalBalance).toBe(26798.17);
        expect(bundle.syntheticMeal!.mealsServed).toBe(77164);
        expect(bundle.syntheticMeal!.avgMealCost).toBe(0.23);
    });

    it('gera cabeçalhos por programa (PEH, PMM, PRA estaduais com Alagoas Governo; PNAE e PDDE federais com FNDE) sem brasão inventado', () => {
        expect(resolveProgramBrand('Escola da Hora', false)).toEqual({ acronym: 'PEH', sphere: 'ESTADUAL' });
        expect(resolveProgramBrand('Mais Merenda', false)).toEqual({ acronym: 'PMM', sphere: 'ESTADUAL' });
        expect(resolveProgramBrand('Rumo às Aulas', false)).toEqual({ acronym: 'PRA', sphere: 'ESTADUAL' });
        expect(resolveProgramBrand('PNAE', true)).toEqual({ acronym: 'PNAE', sphere: 'FEDERAL' });
        expect(resolveProgramBrand('PDDE Qualidade', true)).toEqual({ acronym: 'PDDE', sphere: 'FEDERAL' });

        const pehHeader = renderProgramInstitutionalHeader('Escola da Hora', false, { showEntitySubtitle: true });
        expect(pehHeader).toContain('Secretaria de Estado');
        expect(pehHeader).toContain('ALAGOAS');
        expect(pehHeader).toContain('GOVERNO');
        expect(pehHeader).toContain('PEH');
        expect(pehHeader).not.toContain('FNDE');
        expect(pehHeader).not.toContain('<svg');

        const pnaeHeader = renderProgramInstitutionalHeader('PNAE', true, { showEntitySubtitle: true });
        expect(pnaeHeader).toContain('FNDE');
        expect(pnaeHeader).toContain('PNAE');
        expect(pnaeHeader).toContain('FUNDO NACIONAL DE DESENVOLVIMENTO DA EDUCAÇÃO');
        expect(pnaeHeader).not.toContain('<svg');
    });
});
