import { describe, it, expect } from 'vitest';
import {
    resolveOrdemAuthorizationText,
    getOrdemAuthorizationText,
    CustomOrderAuthorizationRule,
    ORDER_AUTHORIZATION_TEXTS,
    AUXILIARY_ORDER_TEXTS,
    CONTRACT_EXECUTION_TEXTS,
    LEGACY_ORDER_TEXTS,
    identifyOrderCategory,
    identifyOrderProgram,
} from './orderAuthorizationText';
import {
    generateOrdemHTML,
    generateAllDocumentsHTML,
    generateAllContractDocumentsHTML,
    generateAtaHTML,
    generateConsolidacaoHTML,
    generateReciboHTML,
    generateCotacaoHTML,
} from './documentTemplates';

interface FactoryOptions {
    programName?: string;
    programId?: string;
    rubricName?: string;
    rubricId?: string;
    category?: string;
    contractCategory?: string;
    date?: string;
    invoiceDate?: string;
    description?: string;
    processDescription?: string;
    status?: 'Em Andamento' | 'Concluído';
    createdAt?: string;
    isLocked?: boolean;
    lockedByClosureId?: string;
    includeQuotes?: boolean;
    includeContract?: boolean;
    isContractBased?: boolean;
    contractId?: string;
    nature?: 'Custeio' | 'Capital';
    termsJson?: Record<string, any>;
}

const createTestProcess = (opts: FactoryOptions = {}) => {
    const includeQuotes = opts.includeQuotes ?? true;
    const includeContract = opts.includeContract ?? Boolean(opts.contractCategory);

    return {
        id: 'proc-test-001',
        status: opts.status ?? 'Em Andamento',
        created_at: opts.createdAt ?? '2026-12-09T10:00:00Z',
        description: opts.processDescription,
        is_contract_based: opts.isContractBased ?? false,
        contract_id: opts.contractId,
        discount: 0,
        financial_entries: {
            date: opts.date ?? '2026-11-20',
            invoice_date: opts.invoiceDate ?? opts.date ?? '2026-11-20',
            payment_date: opts.date ?? '2026-11-20',
            value: -1500,
            category: opts.category ?? 'Compra de Produtos',
            nature: opts.nature ?? 'Custeio',
            description: opts.description ?? 'Aquisição escolar',
            document_number: 'NF-100',
            payment_method: 'Pix',
            auth_number: 'PIX-001',
            program_id: opts.programId,
            rubric_id: opts.rubricId,
            contract_id: opts.contractId,
            is_locked: opts.isLocked ?? false,
            locked_by_closure_id: opts.lockedByClosureId,
            programs: {
                id: opts.programId ?? 'prog-generic',
                name: opts.programName ?? 'PDDE Básico',
            },
            rubrics: opts.rubricName
                ? { id: opts.rubricId ?? 'rub-1', name: opts.rubricName }
                : undefined,
            schools: {
                name: 'Escola Estadual Modelo',
                conselho_escolar: 'Conselho Escolar da Escola Estadual Modelo',
                cnpj: '12345678000190',
                city: 'Maceió',
                seec: 'SEEC-001',
                director: 'Maria Diretora',
                director_cpf: '111.111.111-11',
                director_rg: '123456',
                director_address: 'Rua A, 10',
                secretary: 'João Secretário',
                address: 'Rua da Escola, 100',
                phone: '(82) 3333-0000',
            },
            suppliers: {
                id: 'sup-1',
                name: 'Fornecedor Vencedor Ltda',
                cnpj: '98765432000110',
                address: 'Av. Principal, 200',
                city: 'Maceió',
                uf: 'AL',
                rep_name: 'Carlos Rep',
                rep_cpf: '222.222.222-22',
                rep_rg: '654321',
            },
        },
        quotes: includeQuotes
            ? [
                  {
                      supplier_name: 'Fornecedor Vencedor Ltda',
                      supplier_cnpj: '98765432000110',
                      total_value: 1500,
                      is_winner: true,
                      accountability_quote_items: [{ description: 'Item 1', unit_price: 1500 }],
                  },
                  {
                      supplier_name: 'Concorrente B Ltda',
                      supplier_cnpj: '98765432000120',
                      total_value: 1650,
                      is_winner: false,
                      accountability_quote_items: [{ description: 'Item 1', unit_price: 1650 }],
                  },
              ]
            : [],
        items: [{ description: 'Item 1', unit: 'Unid', quantity: 1, winner_unit_price: 1500 }],
        contract: includeContract
            ? {
                  contract_number: '01/2026',
                  start_date: opts.date ?? '2026-11-20',
                  end_date: '2027-11-19',
                  monthly_value: 500,
                  total_value: 6000,
                  category: opts.contractCategory,
                  programs: {
                      id: opts.programId ?? 'prog-generic',
                      name: opts.programName ?? 'PDDE Básico',
                  },
                  terms_json: {
                      witness_1_name: 'Testemunha 1',
                      witness_1_cpf: '333.333.333-33',
                      witness_2_name: 'Testemunha 2',
                      witness_2_cpf: '444.444.444-44',
                      foro_city: 'Maceió',
                      ...(opts.termsJson || {}),
                  },
              }
            : undefined,
    };
};

describe('orderAuthorizationText — Matriz completa de 33 cenários obrigatórios', () => {
    // 1 & 2: PDDE Manutenção / Básico
    it('1. PDDE Manutenção — Compra de Produtos', () => {
        const proc = createTestProcess({
            programName: 'PDDE Manutenção',
            category: 'Compra de Produtos',
        });
        const res = resolveOrdemAuthorizationText(proc);
        expect(res.text).toBe(
            'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e suas alterações, que regulamenta a execução dos recursos do Programa Dinheiro Direto na Escola – PDDE.'
        );
        expect(res.text).not.toContain('09, DE 02 DE MARÇO DE 2011');
    });

    it('2. PDDE Manutenção (PDDE Básico via ID/nome) — Contratação de Serviços', () => {
        const proc = createTestProcess({
            programId: 'prog-pdde',
            programName: 'PDDE Básico',
            category: 'Contratação de Serviços',
        });
        const res = resolveOrdemAuthorizationText(proc);
        expect(res.text).toBe(
            'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e suas alterações, que regulamenta a execução dos recursos do Programa Dinheiro Direto na Escola – PDDE.'
        );
    });

    // 3 & 4: PDDE Qualidade
    it('3. PDDE Qualidade — Compra de Produtos', () => {
        const proc = createTestProcess({
            programName: 'PDDE Qualidade',
            category: 'Compra de Produtos',
        });
        expect(getOrdemAuthorizationText(proc)).toBe(
            'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Qualidade à qual os recursos estão vinculados.'
        );
    });

    it('4. PDDE Qualidade — Contratação de Serviços', () => {
        const proc = createTestProcess({
            programName: 'PDDE Qualidade',
            category: 'Contratação de Serviços',
        });
        expect(getOrdemAuthorizationText(proc)).toBe(
            'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Qualidade à qual os recursos estão vinculados.'
        );
    });

    // 5 & 6: PDDE Equidade
    it('5. PDDE Equidade — Compra de Produtos', () => {
        const proc = createTestProcess({
            programName: 'PDDE Equidade',
            category: 'Compra de Produtos',
        });
        expect(getOrdemAuthorizationText(proc)).toBe(
            'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Equidade à qual os recursos estão vinculados.'
        );
    });

    it('6. PDDE Equidade — Contratação de Serviços', () => {
        const proc = createTestProcess({
            programName: 'PDDE Equidade',
            category: 'Contratação de Serviços',
        });
        expect(getOrdemAuthorizationText(proc)).toBe(
            'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Equidade à qual os recursos estão vinculados.'
        );
    });

    // 7 & 8: PDDE Integral
    it('7. PDDE Integral — Compra de Produtos', () => {
        const proc = createTestProcess({
            programName: 'PDDE Integral',
            category: 'Compra de Produtos',
        });
        expect(getOrdemAuthorizationText(proc)).toBe(
            'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Integral à qual os recursos estão vinculados.'
        );
    });

    it('8. PDDE Integral — Contratação de Serviços', () => {
        const proc = createTestProcess({
            programName: 'PDDE Integral',
            category: 'Contratação de Serviços',
        });
        expect(getOrdemAuthorizationText(proc)).toBe(
            'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Integral à qual os recursos estão vinculados.'
        );
    });

    // 9 & 10: Escola da Hora (Portaria 7.258/2026 em 2026+, exceção Escola Tec Portaria 9.355/2026 e sem retroatividade pre-2026)
    it('9. Escola da Hora — Compra de Produtos (Portaria 7.258/2026, exceção Escola Tec 9.355/2026 e sem retroatividade)', () => {
        const standard2026 = createTestProcess({
            programName: 'Escola da Hora',
            category: 'Compra de Produtos',
            rubricName: 'Manutenção Predial',
            date: '2026-06-15',
        });
        const res2026 = resolveOrdemAuthorizationText(standard2026);
        expect(res2026.text).toBe(ORDER_AUTHORIZATION_TEXTS.ESCOLA_DA_HORA_PRODUTOS);
        expect(res2026.warnings.length).toBeGreaterThan(0);

        const explicit2026 = createTestProcess({
            programName: 'Escola da Hora',
            category: 'Compra de Produtos',
            rubricName: 'Manutenção - Portaria/SEDUC nº 7.258/2026',
            date: '2026-06-15',
        });
        expect(resolveOrdemAuthorizationText(explicit2026).warnings).toHaveLength(0);

        // Escola Tec possui regulamentação própria (Portaria/SEDUC nº 9.355/2026)
        const escolaTec = createTestProcess({
            programName: 'Escola da Hora',
            rubricName: 'Escola Tec',
            category: 'Compra de Produtos',
            date: '2026-06-15',
        });
        const resEscolaTec = resolveOrdemAuthorizationText(escolaTec);
        expect(resEscolaTec.text).toBe(AUXILIARY_ORDER_TEXTS.ESCOLA_TEC_PRODUTOS);
        expect(resEscolaTec.text).not.toContain('7.258/2026');
        expect(resEscolaTec.text).toContain('Portaria/SEDUC nº 9.355/2026');

        // Ato anterior a 2026 não aplica Portaria nº 7.258/2026 retroativamente
        const pre2026 = createTestProcess({
            programName: 'Escola da Hora',
            category: 'Compra de Produtos',
            date: '2025-06-15',
        });
        expect(getOrdemAuthorizationText(pre2026)).not.toContain('7.258/2026');
    });

    it('10. Escola da Hora — Contratação de Serviços (Portaria 7.258/2026)', () => {
        const confirmed = createTestProcess({
            programName: 'Escola da Hora',
            category: 'Contratação de Serviços',
            description: 'Pequenos reparos conforme Portaria 7258/2026',
            date: '2026-08-10',
        });
        expect(getOrdemAuthorizationText(confirmed)).toBe(ORDER_AUTHORIZATION_TEXTS.ESCOLA_DA_HORA_SERVICOS);
    });

    // 11 & 12: Ações Democráticas — Avança Grêmio (Portaria/SEDUC nº 10.157/2026 sem aplicação retroativa)
    it('11. Ações Democráticas — Compra de Produtos (Portaria 10.157/2026 vigente vs anterior sem retroatividade)', () => {
        const asProgram = createTestProcess({
            programName: 'Ações Democráticas - Avança Grêmio',
            category: 'Compra de Produtos',
            date: '2026-10-15',
        });
        const expected2026 =
            'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Portaria/SEDUC nº 10.157/2026, que estabelece as diretrizes para execução dos recursos das Ações Democráticas do Programa Avança Grêmio.';
        expect(getOrdemAuthorizationText(asProgram)).toBe(expected2026);

        const asRubric = createTestProcess({
            programName: 'Escola da Hora',
            rubricName: 'Avança Grêmio',
            category: 'Compra de Produtos',
            date: '2026-10-15',
        });
        expect(getOrdemAuthorizationText(asRubric)).toBe(expected2026);

        // Anterior a 31/08/2026 não pode aplicar retroativamente a Portaria nº 10.157/2026
        const prePortaria = createTestProcess({
            programName: 'Ações Democráticas - Avança Grêmio',
            category: 'Compra de Produtos',
            date: '2026-07-10',
        });
        expect(getOrdemAuthorizationText(prePortaria)).not.toContain('10.157/2026');
        expect(getOrdemAuthorizationText(prePortaria)).toContain('regulamentação específica da SEDUC/AL');
    });

    it('12. Ações Democráticas — Contratação de Serviços (Portaria 10.157/2026)', () => {
        const proc = createTestProcess({
            programName: 'Ações Democráticas',
            category: 'Contratação de Serviços',
            date: '2026-10-15',
        });
        expect(getOrdemAuthorizationText(proc)).toBe(
            'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Portaria/SEDUC nº 10.157/2026, que estabelece as diretrizes para execução dos recursos das Ações Democráticas do Programa Avança Grêmio.'
        );
    });

    // 13 & 14: Rumo às Aulas
    it('13. Rumo às Aulas — Compra de Produtos (Portaria 4.292/2022 com aviso de revalidação e sem retroatividade pre-2022)', () => {
        const rumo2023 = createTestProcess({
            programName: 'Programa Rumo às Aulas',
            category: 'Compra de Produtos',
            date: '2023-05-10',
        });
        const res = resolveOrdemAuthorizationText(rumo2023);
        expect(res.text).toBe(ORDER_AUTHORIZATION_TEXTS.RUMO_AS_AULAS_PRODUTOS);
        expect(res.pendingNormativeConfirmation).toBe(true);
        expect(res.warnings[0]).toContain('4.292/2022');

        const pre2022 = createTestProcess({
            programName: 'Programa Rumo às Aulas',
            category: 'Compra de Produtos',
            date: '2021-10-10',
        });
        expect(getOrdemAuthorizationText(pre2022)).not.toContain('4.292/2022');
    });

    it('14. Rumo às Aulas — Contratação de Serviços (Portaria 4.292/2022)', () => {
        const confirmed = createTestProcess({
            programName: 'Rumo às Aulas',
            description: 'Serviço educacional - 2ª edição',
            category: 'Contratação de Serviços',
            date: '2024-03-15',
        });
        expect(getOrdemAuthorizationText(confirmed)).toBe(ORDER_AUTHORIZATION_TEXTS.RUMO_AS_AULAS_SERVICOS);
    });

    // 15 & 16: PNAE Convencional & Agricultura Familiar / Chamada Pública
    it('15. PNAE — Compra convencional (Res. 4/2026 vigente vs Res. 6/2020 em atos anteriores)', () => {
        const proc2026 = createTestProcess({
            programName: 'PNAE - Alimentação Escolar',
            rubricName: 'Gêneros Alimentícios Convencionais',
            category: 'Compra de Produtos',
            date: '2026-05-15',
        });
        expect(getOrdemAuthorizationText(proc2026)).toBe(
            'Autorizo o fornecimento dos gêneros alimentícios discriminados na planilha abaixo, pelo proponente acima identificado, conforme seleção realizada no respectivo processo de aquisição, observadas as especificações, quantidades, valores, padrões de qualidade e condições de fornecimento, em conformidade com a Lei Federal nº 11.947, de 16 de junho de 2009, e a Resolução CD/FNDE nº 4, de 26 de fevereiro de 2026, que regulamenta o Programa Nacional de Alimentação Escolar – PNAE.'
        );

        const proc2025 = createTestProcess({
            programName: 'PNAE',
            category: 'Compra de Produtos',
            date: '2025-08-10',
        });
        expect(getOrdemAuthorizationText(proc2025)).toBe(
            'Autorizo o fornecimento dos gêneros alimentícios discriminados na planilha abaixo, pelo proponente acima identificado, conforme seleção realizada no respectivo processo de aquisição, observadas as especificações, quantidades, valores, padrões de qualidade e condições de fornecimento, em conformidade com a Lei Federal nº 11.947, de 16 de junho de 2009, e a Resolução CD/FNDE nº 6, de 8 de maio de 2020, que regulamentava o Programa Nacional de Alimentação Escolar – PNAE à época da aquisição.'
        );
    });

    it('16. PNAE — Agricultura Familiar / Chamada Pública (com vigência da Res. 17/2026, Res. 4/2026 e Res. 6/2020)', () => {
        const procNov2026 = createTestProcess({
            programName: 'PNAE - Alimentação Escolar',
            rubricName: 'Agricultura Familiar (Mín. 30%)',
            category: 'Compra de Produtos',
            date: '2026-11-10',
        });
        const resNov2026 = resolveOrdemAuthorizationText(procNov2026);
        expect(resNov2026.procedure).toBe('CHAMADA_PUBLICA');
        expect(resNov2026.text).toBe(
            'Autorizo o fornecimento dos gêneros alimentícios discriminados na planilha abaixo, pelo fornecedor acima identificado, selecionado mediante procedimento de Chamada Pública, observadas as especificações, quantidades, valores, padrões de qualidade e condições contratuais de fornecimento, em conformidade com o art. 14 da Lei Federal nº 11.947, de 16 de junho de 2009, e a Resolução CD/FNDE nº 4, de 26 de fevereiro de 2026, com as alterações promovidas pela Resolução CD/FNDE nº 17, de 22 de outubro de 2026, quando aplicáveis.'
        );
        expect(resNov2026.text).not.toContain('menor preço');

        // Prior to 22/10/2026 must NOT cite Res. 17/2026 retroactively
        const procMay2026 = createTestProcess({
            programName: 'PNAE',
            description: 'Aquisição por Chamada Pública de hortifruti',
            category: 'Compra de Produtos',
            date: '2026-05-10',
        });
        expect(getOrdemAuthorizationText(procMay2026)).toContain('Resolução CD/FNDE nº 4, de 26 de fevereiro de 2026.');
        expect(getOrdemAuthorizationText(procMay2026)).not.toContain('17, de 22 de outubro de 2026');

        // PNAE service incompatibility check
        const pnaeService = createTestProcess({
            programName: 'PNAE',
            category: 'Contratação de Serviços',
            date: '2026-05-10',
        });
        const serviceRes = resolveOrdemAuthorizationText(pnaeService);
        expect(serviceRes.requiresReview).toBe(true);
        expect(serviceRes.warnings[0]).toContain('PNAE');
        expect(serviceRes.text).not.toContain('11.947');
    });

    // 17: Mais Merenda — Compra de Produtos e Contratação de Serviços (Condicionado) com Portaria/SEDUC nº 4.976/2026
    it('17. Mais Merenda — Compra de Produtos e Serviços condicionado (Lei nº 9.128/2023 + Portaria/SEDUC nº 4.976/2026 sem retroatividade)', () => {
        const proc2026 = createTestProcess({
            programName: 'Mais Merenda',
            category: 'Compra de Produtos',
            date: '2026-05-10',
        });
        expect(getOrdemAuthorizationText(proc2026)).toBe(ORDER_AUTHORIZATION_TEXTS.MAIS_MERENDA_PRODUTOS);
        expect(getOrdemAuthorizationText(proc2026)).toContain('Portaria/SEDUC nº 4.976/2026, de 04 de fevereiro de 2026');

        // Anterior a 05/02/2026 não aplica retroativamente a Portaria nº 4.976/2026, mantendo Lei nº 9.128/2023
        const proc2025 = createTestProcess({
            programName: 'Mais Merenda',
            category: 'Compra de Produtos',
            date: '2025-05-10',
        });
        expect(getOrdemAuthorizationText(proc2025)).toBe(AUXILIARY_ORDER_TEXTS.MAIS_MERENDA_PRE_PORTARIA_2026_PRODUTOS);
        expect(getOrdemAuthorizationText(proc2025)).not.toContain('4.976/2026');
        expect(getOrdemAuthorizationText(proc2025)).toContain('art. 5º da Lei Estadual nº 9.128, de 26 de dezembro de 2023');

        const serviceProc = createTestProcess({
            programName: 'Programa Mais Merenda - PMM',
            category: 'Contratação de Serviços',
            date: '2026-05-10',
        });
        const serviceRes = resolveOrdemAuthorizationText(serviceProc);
        expect(serviceRes.requiresReview).toBe(true);
        expect(serviceRes.text).toBe(AUXILIARY_ORDER_TEXTS.MAIS_MERENDA_SERVICOS_CONDICIONADO);
        expect(serviceRes.text).toContain('art. 5º da Lei Estadual nº 9.128, de 26 de dezembro de 2023');
        expect(serviceRes.text).toContain('Portaria/SEDUC nº 4.976/2026, de 04 de fevereiro de 2026');
        expect(serviceRes.warnings[0]).toContain('condicionada');
    });

    // 18 & 19: Contratos de Internet e Gás de Cozinha (contratação inicial vs execução de contrato já celebrado)
    it('18. Contrato de Serviços de Internet (redação de serviços na contratação inicial vs execução sem nova seleção em contrato já celebrado)', () => {
        // Contratação inicial com seleção comprovada no processo -> redação de serviços do programa
        const awardProc = createTestProcess({
            programName: 'PDDE Manutenção',
            category: 'CONTRATO DE SERVIÇOS DE INTERNET',
            date: '2026-05-10',
        });
        expect(getOrdemAuthorizationText(awardProc)).toBe(ORDER_AUTHORIZATION_TEXTS.PDDE_MANUTENCAO_SERVICOS);

        // Execução de contrato já celebrado -> nunca afirmar nova seleção de propostas
        const executionProc = createTestProcess({
            programName: 'PDDE Manutenção',
            category: 'CONTRATO DE SERVIÇOS DE INTERNET',
            contractId: 'contract-01',
            isContractBased: true,
            date: '2026-05-10',
        });
        const executionText = getOrdemAuthorizationText(executionProc);
        expect(executionText).toBe(CONTRACT_EXECUTION_TEXTS.PDDE_MANUTENCAO_INTERNET);
        expect(executionText).not.toContain('proposta mais vantajosa');
        expect(executionText).not.toContain('[');
    });

    it('19. Contrato de Aquisição de Gás de Cozinha (AQUISIÇÃO/AQUICIÇÃO na contratação inicial vs execução de contrato celebrado)', () => {
        // Contratação inicial com seleção comprovada -> redação de produtos do programa
        const withTypoAward = createTestProcess({
            programName: 'PDDE Manutenção',
            category: 'CONTRATO DE AQUICIÇÃO DE GÁS DE COZINHA',
            date: '2026-05-10',
        });
        const standardAward = createTestProcess({
            programName: 'PDDE Básico',
            category: 'CONTRATO DE AQUISIÇÃO DE GÁS DE COZINHA',
            date: '2026-05-10',
        });
        expect(getOrdemAuthorizationText(withTypoAward)).toBe(ORDER_AUTHORIZATION_TEXTS.PDDE_MANUTENCAO_PRODUTOS);
        expect(getOrdemAuthorizationText(standardAward)).toBe(ORDER_AUTHORIZATION_TEXTS.PDDE_MANUTENCAO_PRODUTOS);

        // Execução de contrato já celebrado -> texto integral de execução GLP sem afirmar nova seleção
        const celebratedGas = createTestProcess({
            programName: 'PDDE Básico',
            category: 'Compra de Produtos',
            contractCategory: 'GÁS',
            date: '2026-05-10',
        });
        const celebratedText = getOrdemAuthorizationText(celebratedGas);
        expect(celebratedText).toBe(CONTRACT_EXECUTION_TEXTS.PDDE_MANUTENCAO_GAS);
        expect(celebratedText).not.toContain('proposta mais vantajosa');
    });

    // 20, 21, 22, 23: Categorias não aplicáveis
    it('20-23. Tarifa Bancária, Aplicação Financeira, Impostos / Tributos e Devolução de Recurso não aplicam textos de compra/serviço', () => {
        const categories = [
            'Tarifa Bancária',
            'Aplicação Financeira',
            'Impostos / Tributos',
            'Devolução de Recurso (FNDE/Estado)',
        ];
        for (const category of categories) {
            const proc = createTestProcess({ programName: 'PDDE Básico', category });
            const res = resolveOrdemAuthorizationText(proc);
            expect(res.categoryKind).toBe('NON_APPLICABLE');
            expect(res.isApplicable).toBe(false);
            expect(res.modelKey).toBe('NON_APPLICABLE');
            expect(res.text).not.toContain('Resolução CD/FNDE nº 15');
        }
    });

    // 24: Outros
    it('24. Categoria Outros preserva comportamento atual sem presumir produto ou serviço', () => {
        const proc = createTestProcess({ programName: 'PDDE Básico', category: 'Outros' });
        const res = resolveOrdemAuthorizationText(proc);
        expect(res.categoryKind).toBe('OTHER');
        expect(res.isApplicable).toBe(false);
        expect(res.modelKey).toBe('PRESERVE_CURRENT');
        expect(res.text).toBe(LEGACY_ORDER_TEXTS.SERVICE);
    });

    // 25: Programa sem texto específico
    it('25. Programa sem texto específico utiliza Modelo Geral', () => {
        const compra = createTestProcess({
            programName: 'PFA - Fortalecimento da Aprendizagem',
            category: 'Compra de Produtos',
        });
        const servico = createTestProcess({
            programName: 'PFA - Fortalecimento da Aprendizagem',
            category: 'Contratação de Serviços',
        });
        const internet = createTestProcess({
            programName: 'PFA - Fortalecimento da Aprendizagem',
            category: 'CONTRATO DE SERVIÇOS DE INTERNET',
            isContractBased: true,
        });
        const gas = createTestProcess({
            programName: 'PFA - Fortalecimento da Aprendizagem',
            category: 'CONTRATO DE AQUISIÇÃO DE GÁS DE COZINHA',
            isContractBased: true,
        });

        expect(getOrdemAuthorizationText(compra)).toBe(
            'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com as disposições legais e regulamentares aplicáveis ao programa e à fonte dos recursos utilizados.'
        );
        expect(getOrdemAuthorizationText(servico)).toBe(
            'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com as disposições legais e regulamentares aplicáveis ao programa e à fonte dos recursos utilizados.'
        );
        expect(getOrdemAuthorizationText(internet)).toBe(
            'Autorizo a prestação dos serviços de acesso à internet, pelo contratado acima identificado, observadas as especificações técnicas, valores, período de prestação e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com as disposições legais e regulamentares aplicáveis ao programa e à fonte dos recursos utilizados.'
        );
        expect(getOrdemAuthorizationText(gas)).toBe(
            'Autorizo o fornecimento de gás liquefeito de petróleo (GLP), pelo contratado acima identificado, observadas as especificações, quantidades, valores, prazos de entrega e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com as disposições legais e regulamentares aplicáveis ao programa e à fonte dos recursos utilizados.'
        );
    });

    // 26: Programa estadual anterior à vigência da portaria (sem portaria confirmada aplicável)
    it('26. Programa estadual sem portaria vigente confirmada usa texto geral e sinaliza pendência', () => {
        const proc = createTestProcess({
            programName: 'Escola da Hora',
            category: 'Contratação de Serviços',
            date: '2025-07-01',
        });
        const res = resolveOrdemAuthorizationText(proc);
        expect(res.pendingNormativeConfirmation).toBe(true);
        expect(res.requiresReview).toBe(true);
        expect(res.warnings.length).toBeGreaterThan(0);
        expect(res.text).not.toContain('7.258/2026');
        expect(res.text).not.toContain('15, de 16 de setembro de 2021');
    });

    // 27: Processo anterior à vigência de uma nova norma
    it('27. Processo anterior à vigência de norma não aplica legislação retroativamente', () => {
        const pddePre2021 = createTestProcess({
            programName: 'PDDE Básico',
            category: 'Compra de Produtos',
            date: '2021-05-10',
        });
        expect(getOrdemAuthorizationText(pddePre2021)).toContain('Resolução CD/FNDE nº 09, de 02 de março de 2011');
        expect(getOrdemAuthorizationText(pddePre2021)).not.toContain('15, de 16 de setembro de 2021');

        const pnaePre2026 = createTestProcess({
            programName: 'PNAE',
            category: 'Compra de Produtos',
            date: '2026-02-10',
        });
        expect(getOrdemAuthorizationText(pnaePre2026)).toContain('Resolução CD/FNDE nº 6, de 8 de maio de 2020');
        expect(getOrdemAuthorizationText(pnaePre2026)).not.toContain('nº 4, de 26 de fevereiro de 2026');

        const maisMerendaPre2023 = createTestProcess({
            programName: 'Mais Merenda',
            category: 'Compra de Produtos',
            date: '2023-10-10',
        });
        expect(getOrdemAuthorizationText(maisMerendaPre2023)).not.toContain('9.128');
    });

    // 28: Procedimento de seleção não identificado
    it('28. Procedimento de seleção não identificado utiliza redação administrativa neutra', () => {
        const prodNoQuotes = createTestProcess({
            programName: 'PDDE Básico',
            category: 'Compra de Produtos',
            includeQuotes: false,
        });
        const prodRes = resolveOrdemAuthorizationText(prodNoQuotes);
        expect(prodRes.procedure).toBe('UNIDENTIFIED');
        expect(prodRes.requiresReview).toBe(true);
        expect(prodRes.text).toBe(
            'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo fornecedor acima identificado, observadas as especificações, quantidades, valores, prazos e condições estabelecidas no respectivo processo de aquisição, em conformidade com as disposições legais e regulamentares aplicáveis ao programa.'
        );
        expect(prodRes.text).not.toContain('proposta mais vantajosa');

        const servNoQuotes = createTestProcess({
            programName: 'PDDE Básico',
            category: 'Contratação de Serviços',
            includeQuotes: false,
        });
        expect(getOrdemAuthorizationText(servNoQuotes)).toBe(
            'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo contratado acima identificado, observadas as especificações, valores, prazos e condições estabelecidas no respectivo processo de contratação, em conformidade com as disposições legais e regulamentares aplicáveis ao programa.'
        );
    });

    // 29, 30, 31: Geração individual, geração conjunta e estrutura HTML de impressão/PDF
    it('29-31. Geração individual e geração conjunta produzem o mesmo parágrafo e preservam o layout de impressão', () => {
        const proc = createTestProcess({
            programName: 'PDDE Qualidade',
            category: 'Compra de Produtos',
            date: '2026-09-10',
        });
        const expectedParagraph = getOrdemAuthorizationText(proc);

        const singleHtml = generateOrdemHTML(proc);
        const allDocsHtml = generateAllDocumentsHTML(proc);

        expect(singleHtml).toContain('ORDEM DE COMPRA');
        expect(singleHtml).toContain(expectedParagraph);
        expect(singleHtml).toContain('UEX CONTRATANTE:');
        expect(singleHtml).toContain('Proponente Vencedor:');
        expect(singleHtml).toContain('ASSINATURA DO(A) RESPONSÁVEL');
        expect(singleHtml).toContain('@media print');
        expect(allDocsHtml).toContain(expectedParagraph);

        const contractProc = createTestProcess({
            programName: 'PDDE Básico',
            rubricName: 'CUSTEIO',
            category: 'CONTRATO DE SERVIÇOS DE INTERNET',
            contractCategory: 'INTERNET',
            includeContract: true,
            date: '2026-09-10',
        });
        const expectedContractParagraph = getOrdemAuthorizationText(contractProc);
        const allContractHtml = generateAllContractDocumentsHTML(contractProc);
        expect(generateOrdemHTML(contractProc)).toContain(expectedContractParagraph);
        expect(allContractHtml).toContain(expectedContractParagraph);
    });

    // 32: Preservação dos documentos históricos
    it('32. Processos históricos Concluídos ou travados criados antes da atualização preservam a redação original', () => {
        const concludedOld = createTestProcess({
            programName: 'PDDE Básico',
            category: 'Compra de Produtos',
            status: 'Concluído',
            createdAt: '2025-11-15T10:00:00Z',
            date: '2025-11-10',
        });
        const resConcluded = resolveOrdemAuthorizationText(concludedOld);
        expect(resConcluded.isHistoricalPreserved).toBe(true);
        expect(resConcluded.text).toBe(LEGACY_ORDER_TEXTS.PRODUCT);

        const lockedOld = createTestProcess({
            programName: 'PDDE Qualidade',
            category: 'Contratação de Serviços',
            status: 'Em Andamento',
            isLocked: true,
            createdAt: '2026-06-01T10:00:00Z',
            date: '2026-05-20',
        });
        const resLocked = resolveOrdemAuthorizationText(lockedOld);
        expect(resLocked.isHistoricalPreserved).toBe(true);
        expect(resLocked.text).toBe(LEGACY_ORDER_TEXTS.SERVICE);
    });

    // 33: Funcionamento inalterado dos demais documentos + natureza Custeio/Capital não define produto vs serviço
    it('33. Demais documentos permanecem intactos e Custeio/Capital não substitui a Categoria', () => {
        const custeioService = createTestProcess({
            programName: 'PDDE Básico',
            category: 'Contratação de Serviços',
            nature: 'Custeio',
        });
        const custeioProduct = createTestProcess({
            programName: 'PDDE Básico',
            category: 'Compra de Produtos',
            nature: 'Custeio',
        });

        expect(getOrdemAuthorizationText(custeioService)).toContain('Autorizo a execução dos serviços');
        expect(getOrdemAuthorizationText(custeioProduct)).toContain('Autorizo o fornecimento dos bens e/ou materiais');

        expect(generateAtaHTML(custeioProduct)).toContain('ATA DA ASSEMBLEIA GERAL EXTRAORDINÁRIA');
        expect(generateConsolidacaoHTML(custeioProduct)).toContain('CONSOLIDAÇÃO DE PESQUISAS DE PREÇOS');
        expect(generateReciboHTML(custeioProduct)).toContain('RECIBO');
        expect(generateCotacaoHTML(custeioProduct, 0)).toContain('PLANILHA DE PESQUISA DE PREÇOS');
    });

    // Normalização extra de identificadores, variações de nomenclatura e integridade dos 17 textos literais
    it('Armazena integralmente os 17 textos oficiais sem marcadores e reconhece variações de programas e categorias', () => {
        const all17Texts = Object.values(ORDER_AUTHORIZATION_TEXTS);
        expect(all17Texts).toHaveLength(17);
        for (const text of all17Texts) {
            expect(text.length).toBeGreaterThan(100);
            expect(text).not.toContain('[');
            expect(text).not.toContain('${');
        }
        expect(identifyOrderProgram('pdde basico', null)).toBe('PDDE_MANUTENCAO');
        expect(identifyOrderProgram('PDDE - EQUIDADE', null)).toBe('PDDE_EQUIDADE');
        expect(identifyOrderProgram('Outro Nome', 'prog-qualidade')).toBe('PDDE_QUALIDADE');
        expect(identifyOrderProgram('SEDUC', null, 'Acoes Democraticas - Avanca Gremio')).toBe('ACOES_DEMOCRATICAS');
        expect(identifyOrderCategory('contrato de aquicicao de gas de cozinha')).toBe('CONTRACT_GAS');
        expect(identifyOrderCategory('contrato de servicos de internet')).toBe('CONTRACT_INTERNET');
    });

    it('Aplica textos personalizados cadastrados em Configurações com prioridade (Programa+Rubrica > Programa), vigência e segurança HTML', () => {
        const customRules: CustomOrderAuthorizationRule[] = [
            {
                id: 'rule-prog-2026',
                program_id: 'prog-escola-hora',
                program_name: 'Escola da Hora',
                rubric_id: null,
                rubric_name: null,
                category_kind: 'PRODUCT_PURCHASE',
                valid_from: '2026-01-01',
                text: 'Texto personalizado 2026 para Escola da Hora - Portaria/SEDUC nº 8.000/2026.',
                active: true,
            },
            {
                id: 'rule-prog-2027',
                program_id: 'prog-escola-hora',
                program_name: 'Escola da Hora',
                rubric_id: null,
                rubric_name: null,
                category_kind: 'PRODUCT_PURCHASE',
                valid_from: '2027-01-01',
                text: 'Texto personalizado 2027 para Escola da Hora - Portaria/SEDUC nº 9.999/2027.',
                active: true,
            },
            {
                id: 'rule-rubric-specific',
                program_id: 'prog-escola-hora',
                program_name: 'Escola da Hora',
                rubric_id: 'rub-manut',
                rubric_name: 'Manutenção Predial',
                category_kind: 'PRODUCT_PURCHASE',
                valid_from: '2026-03-01',
                text: 'Texto específico da rubrica Manutenção Predial - Portaria Especial nº 123/2026.',
                active: true,
            },
            {
                id: 'rule-inactive',
                program_id: 'prog-pdde',
                program_name: 'PDDE Básico',
                rubric_id: null,
                category_kind: 'PRODUCT_PURCHASE',
                text: 'Texto desativado que não deve ser usado.',
                active: false,
            },
        ];

        // 1. Regra de Programa + Rubrica tem prioridade sobre regra apenas de Programa
        const procWithRubric = createTestProcess({
            programId: 'prog-escola-hora',
            programName: 'Escola da Hora',
            rubricId: 'rub-manut',
            rubricName: 'Manutenção Predial',
            category: 'Compra de Produtos',
            date: '2026-06-15',
        });
        const resRubric = resolveOrdemAuthorizationText(procWithRubric, { customRules });
        expect(resRubric.text).toBe('Texto específico da rubrica Manutenção Predial - Portaria Especial nº 123/2026.');
        expect(resRubric.warnings).toHaveLength(0);

        // 2. Outra rubrica do mesmo programa usa a regra do Programa conforme vigência (2026 vs 2027)
        const procOtherRubric2026 = createTestProcess({
            programId: 'prog-escola-hora',
            programName: 'Escola da Hora',
            rubricId: 'rub-outra',
            rubricName: 'Material Pedagógico',
            category: 'Compra de Produtos',
            date: '2026-06-15',
        });
        expect(getOrdemAuthorizationText(procOtherRubric2026, { customRules })).toBe(
            'Texto personalizado 2026 para Escola da Hora - Portaria/SEDUC nº 8.000/2026.'
        );

        const procOtherRubric2027 = createTestProcess({
            programId: 'prog-escola-hora',
            programName: 'Escola da Hora',
            rubricId: 'rub-outra',
            rubricName: 'Material Pedagógico',
            category: 'Compra de Produtos',
            date: '2027-02-15',
        });
        expect(getOrdemAuthorizationText(procOtherRubric2027, { customRules })).toBe(
            'Texto personalizado 2027 para Escola da Hora - Portaria/SEDUC nº 9.999/2027.'
        );

        // 3. Regra inativa cai no texto padrão do sistema
        const pddeProc = createTestProcess({
            programId: 'prog-pdde',
            programName: 'PDDE Básico',
            category: 'Compra de Produtos',
            date: '2026-06-15',
        });
        expect(getOrdemAuthorizationText(pddeProc, { customRules })).toBe(
            ORDER_AUTHORIZATION_TEXTS.PDDE_MANUTENCAO_PRODUTOS
        );

        // 4. Processo histórico concluído antes da atualização NÃO é alterado por regra personalizada
        const concludedOld = createTestProcess({
            programId: 'prog-escola-hora',
            programName: 'Escola da Hora',
            category: 'Compra de Produtos',
            status: 'Concluído',
            createdAt: '2026-05-01T10:00:00Z',
            date: '2026-05-01',
        });
        expect(getOrdemAuthorizationText(concludedOld, { customRules })).toBe(LEGACY_ORDER_TEXTS.PRODUCT);

        // 5. generateOrdemHTML aplica a regra personalizada e escapa HTML com segurança
        const htmlWithCustom = generateOrdemHTML(procWithRubric, {
            customRules: [
                {
                    ...customRules[2]!,
                    text: 'Autorizo conforme Portaria <Teste> & normas.',
                },
            ],
        });
        expect(htmlWithCustom).toContain('Autorizo conforme Portaria &lt;Teste&gt; &amp; normas.');
        expect(htmlWithCustom).not.toContain('<Teste>');
    });
});
