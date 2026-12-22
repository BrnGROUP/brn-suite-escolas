import { describe, it, expect } from 'vitest';
import {
    generateAtaHTML,
    generateConsolidacaoHTML,
    generateOrdemHTML,
    generateReciboHTML,
    generateCotacaoHTML,
    generateContratoServicoHTML,
    generateContratoGasHTML,
    generateAditivoHTML,
    generateAllDocumentsHTML,
    generateAllContractDocumentsHTML
} from './documentTemplates';

const mockProcess = {
    id: 'test-process-id-12345678',
    discount: 10,
    financial_entries: {
        value: -100,
        date: '2025-01-15',
        payment_date: '2025-01-16',
        description: 'Aquisição de Gás P13',
        document_number: '12345',
        payment_method: 'Pix',
        auth_number: '98765',
        schools: {
            name: 'Escola Estadual Teste',
            conselho_escolar: 'Conselho Escolar da Escola Estadual Teste',
            cnpj: '12345678000190',
            city: 'Santana do Mundaú',
            seec: 'SEEC-123',
            secretary: 'João Secretário',
            director: 'Maria Diretora',
            director_rg: '123456',
            director_cpf: '111.111.111-11',
            address: 'Rua da Escola, 123',
            phone: '(82) 99999-9999'
        },
        programs: {
            name: 'PNAE'
        },
        rubrics: {
            name: 'CUSTEIO'
        },
        nature: 'Custeio',
        suppliers: {
            name: 'Fornecedor A Ltda',
            cnpj: '98765432000110',
            address: 'Rua do Fornecedor, 456',
            phone: '(82) 88888-8888',
            city: 'Maceió',
            uf: 'AL',
            rep_name: 'Representante Fornecedor',
            rep_cpf: '222.222.222-22',
            rep_rg: '78910'
        }
    },
    quotes: [
        {
            supplier_name: 'Fornecedor A Ltda',
            supplier_cnpj: '98765432000110',
            total_value: 90,
            is_winner: true,
            accountability_quote_items: [
                { description: 'Gás P13', unit_price: 90 }
            ]
        },
        {
            supplier_name: 'Fornecedor B Ltda',
            supplier_cnpj: '98765432000120',
            total_value: 95,
            is_winner: false,
            accountability_quote_items: [
                { description: 'Gás P13', unit_price: 95 }
            ]
        }
    ],
    items: [
        {
            description: 'Gás P13',
            unit: 'Unid',
            quantity: 1,
            winner_unit_price: 90
        }
    ],
    contract: {
        contract_number: '001/2025',
        start_date: '2025-01-15',
        end_date: '2026-01-14',
        monthly_value: 90,
        total_value: 1080,
        category: 'GÁS',
        terms_json: {
            witness_1_name: 'Testemunha 1',
            witness_1_cpf: '333.333.333-33',
            witness_2_name: 'Testemunha 2',
            witness_2_cpf: '444.444.444-44',
            foro_city: 'Santana do Mundaú'
        }
    }
};

describe('documentTemplates', () => {
    it('deve gerar Ata HTML corretamente', () => {
        const html = generateAtaHTML(mockProcess);
        expect(html).toContain('ATA DA ASSEMBLEIA GERAL EXTRAORDINÁRIA');
        expect(html).toContain('ESCOLA ESTADUAL TESTE');
        expect(html).toContain('FORNECEDOR A LTDA');
        expect(html).toContain('98.765.432/0001-10');
    });

    it('deve gerar Consolidação HTML corretamente', () => {
        const html = generateConsolidacaoHTML(mockProcess);
        expect(html).toContain('CONSOLIDAÇÃO DE PESQUISAS DE PREÇOS');
        expect(html).toContain('Fornecedor A Ltda');
        expect(html).toContain('Fornecedor B Ltda');
        expect(html).toContain('2025.1'); // mockProcess: payment_date is '2025-01-16' (Jan -> Semester 1)
    });

    it('deve gerar Consolidação HTML com exercício baseado na data da nota se não houver data de pagamento', () => {
        const processWithoutPayment = {
            ...mockProcess,
            financial_entries: {
                ...mockProcess.financial_entries,
                payment_date: undefined,
                date: '2025-07-20' // Jul -> Semester 2
            }
        };
        const html = generateConsolidacaoHTML(processWithoutPayment);
        expect(html).toContain('2025.2');
    });

    it('deve gerar Consolidação HTML com exercício baseado na data de início do contrato se não houver pagamento nem data da nota', () => {
        const contractProcess = {
            ...mockProcess,
            financial_entries: {
                ...mockProcess.financial_entries,
                payment_date: undefined,
                date: undefined
            },
            contract: {
                ...mockProcess.contract,
                start_date: '2026-08-15' // Aug -> Semester 2
            }
        };
        const html = generateConsolidacaoHTML(contractProcess);
        expect(html).toContain('2026.2');
    });

    it('deve gerar Ordem de Compra HTML corretamente para contrato de gás', () => {
        const html = generateOrdemHTML(mockProcess);
        expect(html).toContain('ORDEM DE COMPRA');
        expect(html).toContain('FORNECEDOR A LTDA');
        expect(html).toContain('Autorizo o fornecimento de gás liquefeito de petróleo (GLP)');
    });

    it('deve gerar Ordem de Serviço HTML com texto específico de internet quando for categoria INTERNET', () => {
        const serviceProcess = {
            ...mockProcess,
            contract: { ...mockProcess.contract, category: 'INTERNET' }
        };
        const html = generateOrdemHTML(serviceProcess);
        expect(html).toContain('ORDEM DE SERVIÇO');
        expect(html).toContain('Autorizo a prestação dos serviços de acesso à internet');
    });

    it('deve gerar Recibo HTML corretamente', () => {
        const html = generateReciboHTML(mockProcess);
        expect(html).toContain('RECIBO');
        expect(html.toUpperCase()).toContain('FORNECEDOR A LTDA');
    });

    it('deve gerar Recibo Avulso sem imprimir undefined quando endereco da escola estiver ausente', () => {
        const directReceiptProcess = {
            id: 'mock',
            financial_entries: [
                {
                    id: 'entry-direct-1',
                    value: -898.03,
                    date: '2026-11-17',
                    invoice_date: '2026-10-20',
                    payment_date: '2026-11-17',
                    document_number: '3411',
                    auth_number: '238842',
                    programs: { name: 'FNDE / PNAE' },
                    rubrics: { name: 'Chamada Pública' },
                    schools: {
                        name: 'MONSENHOR LUIS CARLOS DE OLIVEIRA BARBOSA',
                        cnpj: '00.769.209/0001-14',
                        address: null,
                        city: 'Ibateguara',
                        uf: 'AL'
                    },
                    suppliers: {
                        id: 'sup-1',
                        name: 'COOPERATIVA VALE DO PARAIBA',
                        cnpj: '31.239.326/0001-08',
                        address: 'AV INDUSTRIAL, 1500A',
                        cep: '57780-000',
                        city: 'Capela',
                        uf: 'AL',
                        stamp_url: 'https://example.com/stamp.png'
                    }
                }
            ],
            quotes: [],
            discount: 0
        };

        const html = generateReciboHTML(directReceiptProcess as any);
        expect(html).not.toContain('undefined');
        expect(html).toContain('31.239.326/0001-08');
        expect(html).toContain('AV INDUSTRIAL, 1500A');
        expect(html).toContain('57780-000');
        expect(html).toContain('Capela/AL');
        expect(html).toContain('https://example.com/stamp.png');
        expect(html).toContain('ENDEREÇO NÃO INFORMADO');
        expect(html).toContain('898,03');
    });

    it('deve gerar Cotacao HTML corretamente', () => {
        const html = generateCotacaoHTML(mockProcess, 0);
        expect(html).toContain('PLANILHA DE PESQUISA DE PREÇOS');
        expect(html).toContain('Fornecedor A Ltda');
    });

    it('deve gerar Contrato de Servico HTML corretamente', () => {
        // Altera categoria para testar contrato de serviço comum
        const serviceProcess = {
            ...mockProcess,
            contract: { ...mockProcess.contract, category: 'INTERNET' }
        };
        const html = generateContratoServicoHTML(serviceProcess);
        expect(html).toContain('CONTRATO DE PRESTAÇÃO DE SERVIÇOS');
        expect(html).toContain('INTERNET');
    });

    it('deve gerar Contrato de Gas HTML corretamente', () => {
        const html = generateContratoGasHTML(mockProcess);
        expect(html).toContain('CONTRATO DE FORNECIMENTO CONTÍNUO DE PRODUTOS');
        expect(html).toContain('GÁS LIQUEFEITO DE PETRÓLEO');
    });

    it('deve gerar Termo Aditivo HTML corretamente com datas e vigência do formulário', () => {
        const aditivoProcess = {
            ...mockProcess,
            contract: {
                contract_number: '01/2025/ADITIVO',
                start_date: '2026-07-13',
                end_date: '2026-10-13',
                monthly_value: 200,
                total_value: 600,
                category: 'INTERNET',
                terms_json: {
                    is_aditivo: true,
                    duration_months: 3,
                    parent_contract_number: '01/2025',
                    parent_start_date: '2025-07-13'
                }
            }
        };

        const html = generateAditivoHTML(aditivoProcess);
        expect(html).toContain('TERMO ADITIVO DE PRORROGAÇÃO E REAJUSTE');
        expect(html).toContain('Contrato nº 01/2025');
        expect(html).toContain('originalmente firmado em <strong>13/07/2025</strong>');
        expect(html).toContain('CLÁUSULA SEGUNDA – DA PRORROGAÇÃO');
        expect(html).toContain('por mais <strong>3 (três) meses</strong>');
        expect(html).toContain('iniciando-se em <strong>13/07/2026</strong>');
        expect(html).toContain('finalizando em <strong>13/10/2026</strong>');
    });

    it('deve lançar erro se o programa de recursos financeiros não estiver cadastrado', () => {
        const invalidProcess = {
            ...mockProcess,
            financial_entries: {
                ...mockProcess.financial_entries,
                programs: null
            }
        };
        expect(() => generateAtaHTML(invalidProcess)).toThrow('O programa de recursos financeiros');
    });

    it('deve lançar erro se faltar qualquer campo obrigatorio na validação de contrato', () => {
        const invalidContractProcess = {
            ...mockProcess,
            financial_entries: {
                ...mockProcess.financial_entries,
                schools: {
                    ...mockProcess.financial_entries.schools,
                    address: undefined
                }
            }
        };
        expect(() => generateContratoServicoHTML(invalidContractProcess)).toThrow('Não foi possível gerar o contrato. Corrija os seguintes dados');
    });

    it('deve usar o representante/diretor retroativo do contrato na Consolidação, Ordem e Contrato (inclusive via supplier_contracts)', () => {
        const retroactiveContract = {
            ...mockProcess.contract,
            category: 'INTERNET',
            terms_json: {
                ...mockProcess.contract.terms_json,
                custom_director_name: 'Maria Luciene Santos Peixoto',
                custom_director_cpf: '580.166.864-00',
                custom_director_rg: '785.703 - SSP/AL',
                custom_director_address: 'Rua Antônio Alves Cardoso, nº 18',
                custom_secretary_name: 'Ana Cláudia Oliveira'
            }
        };

        const processWithRetroactiveDirector = {
            ...mockProcess,
            contract: retroactiveContract
        };

        const ataHtml = generateAtaHTML(processWithRetroactiveDirector);
        expect(ataHtml).toContain('ANA CLÁUDIA OLIVEIRA');
        expect(ataHtml).not.toContain('JOÃO SECRETÁRIO');

        const consolidacaoHtml = generateConsolidacaoHTML(processWithRetroactiveDirector);
        expect(consolidacaoHtml).toContain('MARIA LUCIENE SANTOS PEIXOTO');
        expect(consolidacaoHtml).not.toContain('MARIA DIRETORA');

        const ordemHtml = generateOrdemHTML(processWithRetroactiveDirector);
        expect(ordemHtml).toContain('MARIA LUCIENE SANTOS PEIXOTO');
        expect(ordemHtml).not.toContain('MARIA DIRETORA');

        const contratoHtml = generateContratoServicoHTML(processWithRetroactiveDirector);
        expect(contratoHtml).toContain('MARIA LUCIENE SANTOS PEIXOTO');
        expect(contratoHtml).toContain('580.166.864-00');
        expect(contratoHtml).toContain('785.703 - SSP/AL');
        expect(contratoHtml).toContain('RUA ANTÔNIO ALVES CARDOSO, Nº 18');
        expect(contratoHtml).not.toContain('MARIA DIRETORA');

        const allDocsHtml = generateAllDocumentsHTML(processWithRetroactiveDirector);
        expect(allDocsHtml).toContain('MARIA LUCIENE SANTOS PEIXOTO');
        expect(allDocsHtml).not.toContain('MARIA DIRETORA');

        // Must NOT leak current school director's residential address when retroactive director has blank address
        const retroWithoutAddress = {
            ...mockProcess,
            financial_entries: {
                ...mockProcess.financial_entries,
                schools: {
                    ...mockProcess.financial_entries.schools,
                    director_address: 'RUA DO DIRETOR ATUAL, 999'
                }
            },
            contract: {
                ...retroactiveContract,
                terms_json: {
                    ...retroactiveContract.terms_json,
                    custom_director_address: ''
                }
            }
        };
        const contratoNoAddrHtml = generateContratoServicoHTML(retroWithoutAddress);
        expect(contratoNoAddrHtml).toContain('MARIA LUCIENE SANTOS PEIXOTO');
        expect(contratoNoAddrHtml).not.toContain('RUA DO DIRETOR ATUAL, 999');

        // Also test when contract comes nested on financial_entries.supplier_contracts (monthly entry linked to contract)
        const monthlyEntryProcess = {
            ...mockProcess,
            contract: undefined,
            financial_entries: {
                ...mockProcess.financial_entries,
                supplier_contracts: retroactiveContract
            }
        };

        expect(generateAtaHTML(monthlyEntryProcess)).toContain('ANA CLÁUDIA OLIVEIRA');
        expect(generateConsolidacaoHTML(monthlyEntryProcess)).toContain('MARIA LUCIENE SANTOS PEIXOTO');
        expect(generateOrdemHTML(monthlyEntryProcess)).toContain('MARIA LUCIENE SANTOS PEIXOTO');
    });

    it('deve usar o diretor e o secretário atuais da escola quando os campos retroativos estiverem vazios ou só com espaços', () => {
        const blankRetroactiveProcess = {
            ...mockProcess,
            contract: {
                ...mockProcess.contract,
                terms_json: {
                    ...mockProcess.contract.terms_json,
                    custom_director_name: '   ',
                    custom_secretary_name: '   '
                }
            }
        };

        expect(generateAtaHTML(blankRetroactiveProcess)).toContain('JOÃO SECRETÁRIO');
        expect(generateConsolidacaoHTML(blankRetroactiveProcess)).toContain('MARIA DIRETORA');
        expect(generateOrdemHTML(blankRetroactiveProcess)).toContain('MARIA DIRETORA');
    });

    it('deve gerar pacote completo de documentos do contrato na ordem: cotações (1, 2 e 3), ata, consolidação, ordem e contrato', () => {
        const threeQuoteProcess = {
            ...mockProcess,
            quotes: [
                ...mockProcess.quotes,
                {
                    supplier_name: 'Fornecedor C Ltda',
                    supplier_cnpj: '98765432000130',
                    total_value: 99,
                    is_winner: false,
                    accountability_quote_items: [
                        { description: 'Gás P13', unit_price: 99 }
                    ]
                }
            ]
        };

        const html = generateAllContractDocumentsHTML(threeQuoteProcess);

        const cotacaoIndices = Array.from(html.matchAll(/class="doc-cotacao/g)).map(m => m.index ?? -1);
        expect(cotacaoIndices).toHaveLength(3);

        const [c0 = -1, c1 = -1, c2 = -1] = cotacaoIndices;
        const idxCotacao1 = html.indexOf('Fornecedor A Ltda', c0);
        const idxCotacao2 = html.indexOf('Fornecedor B Ltda', c1);
        const idxCotacao3 = html.indexOf('Fornecedor C Ltda', c2);
        const idxAta = html.indexOf('class="doc-ata"');
        const idxConsolidacao = html.indexOf('class="doc-consolidacao"');
        const idxOrdem = html.indexOf('class="doc-ordem"');
        const idxContrato = html.indexOf('class="doc-contrato"');

        expect(idxCotacao1).toBeGreaterThan(c0);
        expect(idxCotacao2).toBeGreaterThan(idxCotacao1);
        expect(idxCotacao3).toBeGreaterThan(idxCotacao2);
        expect(idxAta).toBeGreaterThan(idxCotacao3);
        expect(idxConsolidacao).toBeGreaterThan(idxAta);
        expect(idxOrdem).toBeGreaterThan(idxConsolidacao);
        expect(idxContrato).toBeGreaterThan(idxOrdem);
        expect(html).not.toContain('class="page-break"');
        expect(html).not.toContain('Erro: Cotação não encontrada');
    });

    it('deve incluir todos os itens na Ordem e na Cotação quando houver mais de 27 itens sem cortar a lista', () => {
        const manyItems = Array.from({ length: 30 }, (_, i) => ({
            description: `Item Extra ${i + 1}`,
            unit: 'Unid',
            quantity: 1,
            winner_unit_price: 10
        }));
        const bigProcess = { ...mockProcess, items: manyItems };

        const ordemHtml = generateOrdemHTML(bigProcess);
        const cotacaoHtml = generateCotacaoHTML(bigProcess, 0);

        expect(ordemHtml).toContain('Item Extra 30');
        expect(cotacaoHtml).toContain('Item Extra 30');
    });

    it('exibe desconto em vermelho na Ordem de Compra, Consolidação (valor e %) e Cotação do vencedor quando houver desconto', () => {
        const discountedProcess = {
            ...mockProcess,
            discount: 0.39,
            quotes: [
                {
                    supplier_name: 'COOPMATA',
                    supplier_cnpj: '11.111.111/0001-11',
                    total_value: 1611.5,
                    is_winner: true,
                    accountability_quote_items: [],
                },
                {
                    supplier_name: 'COOPSABORES',
                    supplier_cnpj: '22.222.222/0001-22',
                    total_value: 1654.97,
                    is_winner: false,
                    accountability_quote_items: [],
                },
            ],
        };

        // 1. Ordem de Compra: linha DESCONTO em vermelho acima do TOTAL
        const ordemHtml = generateOrdemHTML(discountedProcess);
        expect(ordemHtml).toContain('color: #dc2626;');
        expect(ordemHtml).toContain('DESCONTO');
        expect(ordemHtml).toContain('0,39');
        expect(ordemHtml).toContain('1.611,11');
        expect(ordemHtml.indexOf('>DESCONTO<')).toBeLessThan(ordemHtml.lastIndexOf('>TOTAL<'));

        // 2. Consolidação (Bloco IV): valor normal e em porcentagem na cor vermelha
        const consolidacaoHtml = generateConsolidacaoHTML(discountedProcess);
        expect(consolidacaoHtml).toContain('color: #dc2626;');
        expect(consolidacaoHtml).toContain('0,39');
        expect(consolidacaoHtml).toContain('(0,02%)');
        expect(consolidacaoHtml).toContain('1.611,11');

        // 3. Cotação do vencedor: linha DESCONTO em vermelho acima de VALOR TOTAL (com valor líquido)
        const winnerCotacaoHtml = generateCotacaoHTML(discountedProcess, 0);
        expect(winnerCotacaoHtml).toContain('color: #dc2626;');
        expect(winnerCotacaoHtml).toContain('DESCONTO');
        expect(winnerCotacaoHtml).toContain('0,39');
        expect(winnerCotacaoHtml).toContain('1.611,11');
        expect(winnerCotacaoHtml.indexOf('DESCONTO')).toBeLessThan(winnerCotacaoHtml.lastIndexOf('VALOR TOTAL'));

        // 4. Cotação de concorrente não recebe desconto do vencedor
        const competitorCotacaoHtml = generateCotacaoHTML(discountedProcess, 1);
        expect(competitorCotacaoHtml).not.toContain('color: #dc2626;');
        expect(competitorCotacaoHtml).toContain('1.654,97');

        // 5. Ata: valor final do vencedor já considera o desconto (numérico e por extenso), concorrente mantém valor integral
        const ataHtml = generateAtaHTML(discountedProcess);
        expect(ataHtml).toContain('1.611,11');
        expect(ataHtml).toContain('mil seiscentos e onze reais e onze centavos');
        expect(ataHtml).not.toContain('1.611,50');
        expect(ataHtml).toContain('1.654,97');

        // 6. Quando show_discount_in_docs = false, oculta linha de desconto e mostra apenas o valor total já com desconto
        const hiddenDiscountProcess = { ...discountedProcess, show_discount_in_docs: false };
        const hiddenOrdem = generateOrdemHTML(hiddenDiscountProcess);
        expect(hiddenOrdem).not.toContain('color: #dc2626;');
        expect(hiddenOrdem).not.toContain('>DESCONTO<');
        expect(hiddenOrdem).toContain('1.611,11');

        const hiddenConsolidacao = generateConsolidacaoHTML(hiddenDiscountProcess);
        expect(hiddenConsolidacao).not.toContain('color: #dc2626;');
        expect(hiddenConsolidacao).not.toContain('(0,02%)');
        expect(hiddenConsolidacao).toContain('1.611,11');

        const hiddenCotacao = generateCotacaoHTML(hiddenDiscountProcess, 0);
        expect(hiddenCotacao).not.toContain('color: #dc2626;');
        expect(hiddenCotacao).not.toContain('>DESCONTO<');
        expect(hiddenCotacao).toContain('1.611,11');

        // 7. Processo sem desconto não exibe linha vermelha
        const noDiscountOrdem = generateOrdemHTML({ ...discountedProcess, discount: 0 });
        expect(noDiscountOrdem).not.toContain('color: #dc2626;');
    });

    it('deve formatar CPF e RG antigos sem mascara no Contrato e no Termo Aditivo', () => {
        const legacyProcess = {
            ...mockProcess,
            contract: {
                ...mockProcess.contract,
                category: 'INTERNET',
                terms_json: {
                    ...mockProcess.contract.terms_json,
                    custom_director_name: 'Maria Diretora',
                    custom_director_cpf: '50119176491',
                    custom_director_rg: '73667 SSP/AL',
                    witness_1_name: 'Maria Direide dos Santos',
                    witness_1_cpf: '50119176491',
                    witness_1_rg: '73667 SSP/AL',
                    witness_2_name: 'Josefa França Rodrigues de Oliveira',
                    witness_2_cpf: '36016874884',
                    witness_2_rg: '3023905-2',
                },
            },
        };

        const contratoHtml = generateContratoServicoHTML(legacyProcess);
        expect(contratoHtml).toContain('501.191.764-91');
        expect(contratoHtml).toContain('73.667 - SSP/AL');
        expect(contratoHtml).toContain('360.168.748-84');

        const aditivoHtml = generateAditivoHTML(legacyProcess);
        expect(aditivoHtml).toContain('501.191.764-91');
        expect(aditivoHtml).toContain('73.667 - SSP/AL');
        expect(aditivoHtml).toContain('360.168.748-84');
        expect(aditivoHtml).toContain('3.023.905-2');
    });

    it('deve exibir PRESTAÇÃO DE SERVIÇOS no Recibo quando a categoria for serviço/internet e COMPRA DE PRODUTOS quando for produto/gás', () => {
        const internetServiceReceipt = generateReciboHTML({
            ...mockProcess,
            financial_entries: {
                ...mockProcess.financial_entries,
                category: 'CONTRATO DE SERVIÇOS DE INTERNET',
            },
        });
        expect(internetServiceReceipt).toContain('REFERENTE A PRESTAÇÃO DE SERVIÇOS');
        expect(internetServiceReceipt).not.toContain('REFERENTE A COMPRA DE PRODUTOS');

        const generalServiceReceipt = generateReciboHTML({
            ...mockProcess,
            financial_entries: {
                ...mockProcess.financial_entries,
                category: 'Contratação de Serviços',
            },
        });
        expect(generalServiceReceipt).toContain('REFERENTE A PRESTAÇÃO DE SERVIÇOS');

        const productReceipt = generateReciboHTML({
            ...mockProcess,
            financial_entries: {
                ...mockProcess.financial_entries,
                category: 'Compra de Produtos',
            },
        });
        expect(productReceipt).toContain('REFERENTE A COMPRA DE PRODUTOS');

        const gasContractReceipt = generateReciboHTML({
            ...mockProcess,
            financial_entries: {
                ...mockProcess.financial_entries,
                category: 'CONTRATO DE AQUICIÇÃO DE GÁS DE COZINHA',
            },
        });
        expect(gasContractReceipt).toContain('REFERENTE A COMPRA DE PRODUTOS');
    });

    it('deve usar margin: 0 no @page em todos os documentos para evitar cabecalho de data/hora do navegador ao imprimir', () => {
        const docs = [
            generateAtaHTML(mockProcess),
            generateConsolidacaoHTML(mockProcess),
            generateOrdemHTML(mockProcess),
            generateReciboHTML(mockProcess),
            generateCotacaoHTML(mockProcess, 0),
            generateContratoGasHTML(mockProcess),
            generateAllDocumentsHTML(mockProcess),
            generateAllContractDocumentsHTML(mockProcess),
        ];

        docs.forEach((html) => {
            expect(html).toMatch(/@page[^{]*\{[^}]*margin:\s*0(?:\s*!important)?;/);
            expect(html).not.toContain('Emitido via BRN Suite Escolas em');
        });
    });

    it('deve formatar o primeiro paragrafo da Ata conforme modelo oficial sem duplicar aquisicao de ou PROGRAMA', () => {
        // Caso 1: descrição já começa com "Aquisição de" -> não duplica
        const ataFromAquisicao = generateAtaHTML(mockProcess);
        expect(ataFromAquisicao).toContain('foi realizada uma reunião para analisar as pesquisas de preços para aquisição de <strong>GÁS P13</strong>');
        expect(ataFromAquisicao).not.toContain('aquisição de <strong>AQUISIÇÃO DE');
        expect(ataFromAquisicao).toContain('com recursos oriundos do <strong>PROGRAMA PNAE - CUSTEIO</strong>, entre as empresas:');

        // Caso 2: descrição direta sem "Aquisição de" + programa Escola da Hora
        const fardamentoProcess = {
            ...mockProcess,
            financial_entries: {
                ...mockProcess.financial_entries,
                description: 'FARDAMENTO PARA OS SERVIDORES',
                programs: { name: 'Escola da Hora' },
                rubrics: { name: 'Fardamento' },
            },
        };
        const ataFardamento = generateAtaHTML(fardamentoProcess);
        expect(ataFardamento).toContain('foi realizada uma reunião para analisar as pesquisas de preços para aquisição de <strong>FARDAMENTO PARA OS SERVIDORES</strong>, com recursos oriundos do <strong>PROGRAMA ESCOLA DA HORA - FARDAMENTO</strong>, entre as empresas:');

        // Caso 3: programa que já começa com "Programa" -> não duplica "PROGRAMA PROGRAMA"
        const prefixedProgProcess = {
            ...mockProcess,
            financial_entries: {
                ...mockProcess.financial_entries,
                programs: { name: 'Programa Mais Merenda' },
                rubrics: { name: 'Custeio' },
            },
        };
        const ataPrefixed = generateAtaHTML(prefixedProgProcess);
        expect(ataPrefixed).toContain('<strong>PROGRAMA MAIS MERENDA - CUSTEIO</strong>');
        expect(ataPrefixed).not.toContain('PROGRAMA PROGRAMA');
    });
});
