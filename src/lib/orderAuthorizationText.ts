import { getSchoolDayBefore } from './printUtils';
import { isMixedRubricBatch } from './batchRateioUtils';

export type OrderCategoryKind =
    | 'CONTRACT_INTERNET'
    | 'CONTRACT_GAS'
    | 'PRODUCT_PURCHASE'
    | 'SERVICE_HIRING'
    | 'NON_APPLICABLE'
    | 'OTHER';

export type CustomOrderCategoryKind =
    | 'PRODUCT_PURCHASE'
    | 'SERVICE_HIRING'
    | 'CONTRACT_INTERNET'
    | 'CONTRACT_GAS';

export interface CustomOrderAuthorizationRule {
    id: string;
    program_id: string;
    program_name?: string;
    rubric_id?: string | null;
    rubric_name?: string | null;
    category_kind: CustomOrderCategoryKind;
    valid_from?: string | null;
    text: string;
    active: boolean;
    notes?: string;
    updated_at?: string;
}

export const ORDER_TEXT_SETTINGS_KEY = 'ordem_authorization_templates';

export const CUSTOM_ORDER_CATEGORY_OPTIONS: { value: CustomOrderCategoryKind; label: string }[] = [
    { value: 'PRODUCT_PURCHASE', label: 'Compra de Produtos' },
    { value: 'SERVICE_HIRING', label: 'Contratação de Serviços' },
    { value: 'CONTRACT_INTERNET', label: 'Contrato de Serviços de Internet' },
    { value: 'CONTRACT_GAS', label: 'Contrato de Aquisição de Gás (GLP)' },
];

export type OrderProgramKey =
    | 'PDDE_MANUTENCAO'
    | 'PDDE_QUALIDADE'
    | 'PDDE_EQUIDADE'
    | 'PDDE_INTEGRAL'
    | 'ESCOLA_DA_HORA'
    | 'ACOES_DEMOCRATICAS'
    | 'RUMO_AS_AULAS'
    | 'PNAE'
    | 'MAIS_MERENDA'
    | 'OTHER_PROGRAM';

export type AcquisitionProcedure =
    | 'CONTRACT_EXECUTION'
    | 'CONTRACT_AWARD'
    | 'CHAMADA_PUBLICA'
    | 'COMPETITIVE_SELECTION'
    | 'UNIDENTIFIED';

export interface OrdemAuthorizationResolution {
    text: string;
    categoryKind: OrderCategoryKind;
    programKey: OrderProgramKey;
    procedure: AcquisitionProcedure;
    modelKey: string;
    actDate: string;
    isApplicable: boolean;
    isHistoricalPreserved: boolean;
    pendingNormativeConfirmation: boolean;
    requiresReview: boolean;
    warnings: string[];
}

export interface ResolveOrdemAuthorizationOptions {
    docDate?: Date;
    customRules?: CustomOrderAuthorizationRule[];
}

export const HISTORICAL_POLICY_CUTOVER_DATE = '2026-12-08';

const EFFECTIVE_DATES = {
    RES_15_2021: '2021-09-16',
    RES_6_2020: '2020-05-08',
    RES_4_2026: '2026-02-26',
    RES_17_2026: '2026-10-22',
    LEI_9128_2023: '2023-12-26',
    PORTARIA_4292_2022: '2022-02-01',
    PORTARIA_4976_2026: '2026-02-05',
    PORTARIA_7258_2026: '2026-01-01',
    PORTARIA_10157_2026: '2026-08-31',
} as const;

/**
 * Biblioteca integral dos 17 textos oficiais de autorização, armazenados de forma
 * individualizada por programa e categoria, sem composição dinâmica por variáveis.
 */
export const ORDER_AUTHORIZATION_TEXTS = {
    // 1. PDDE Manutenção — PDDE Básico
    PDDE_MANUTENCAO_PRODUTOS:
        'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e suas alterações, que regulamenta a execução dos recursos do Programa Dinheiro Direto na Escola – PDDE.',
    PDDE_MANUTENCAO_SERVICOS:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e suas alterações, que regulamenta a execução dos recursos do Programa Dinheiro Direto na Escola – PDDE.',

    // 2. PDDE Qualidade
    PDDE_QUALIDADE_PRODUTOS:
        'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Qualidade à qual os recursos estão vinculados.',
    PDDE_QUALIDADE_SERVICOS:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Qualidade à qual os recursos estão vinculados.',

    // 3. PDDE Equidade
    PDDE_EQUIDADE_PRODUTOS:
        'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Equidade à qual os recursos estão vinculados.',
    PDDE_EQUIDADE_SERVICOS:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Equidade à qual os recursos estão vinculados.',

    // 4. PDDE Integral
    PDDE_INTEGRAL_PRODUTOS:
        'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Integral à qual os recursos estão vinculados.',
    PDDE_INTEGRAL_SERVICOS:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Integral à qual os recursos estão vinculados.',

    // 5. Programa Escola da Hora (pendente de confirmação por rubrica/repasse; não aplicar a Escola Tec)
    ESCOLA_DA_HORA_PRODUTOS:
        'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Portaria/SEDUC nº 7.258/2026 e, no que couber, com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, observadas as finalidades do Programa Escola da Hora.',
    ESCOLA_DA_HORA_SERVICOS:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Portaria/SEDUC nº 7.258/2026 e, no que couber, com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, observadas as finalidades do Programa Escola da Hora.',

    // 6. Ações Democráticas — Avança Grêmio (Portaria/SEDUC nº 10.157/2026, vigência >= 31/08/2026)
    ACOES_DEMOCRATICAS_PRODUTOS:
        'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Portaria/SEDUC nº 10.157/2026, que estabelece as diretrizes para execução dos recursos das Ações Democráticas do Programa Avança Grêmio.',
    ACOES_DEMOCRATICAS_SERVICOS:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Portaria/SEDUC nº 10.157/2026, que estabelece as diretrizes para execução dos recursos das Ações Democráticas do Programa Avança Grêmio.',

    // 7. Programa Rumo às Aulas (Portaria/SEDUC nº 4.292/2022, pendente de confirmação)
    RUMO_AS_AULAS_PRODUTOS:
        'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Portaria/SEDUC nº 4.292/2022 e as demais disposições legais e regulamentares aplicáveis à execução dos recursos do Programa Rumo às Aulas.',
    RUMO_AS_AULAS_SERVICOS:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Portaria/SEDUC nº 4.292/2022 e as demais disposições legais e regulamentares aplicáveis à execução dos recursos do Programa Rumo às Aulas.',

    // 8. PNAE — Aquisição convencional (Res. CD/FNDE nº 4/2026)
    PNAE_CONVENCIONAL_PRODUTOS:
        'Autorizo o fornecimento dos gêneros alimentícios discriminados na planilha abaixo, pelo proponente acima identificado, conforme seleção realizada no respectivo processo de aquisição, observadas as especificações, quantidades, valores, padrões de qualidade e condições de fornecimento, em conformidade com a Lei Federal nº 11.947, de 16 de junho de 2009, e a Resolução CD/FNDE nº 4, de 26 de fevereiro de 2026, que regulamenta o Programa Nacional de Alimentação Escolar – PNAE.',

    // 9. PNAE — Agricultura Familiar / Chamada Pública (Res. CD/FNDE nº 4/2026 + nº 17/2026)
    PNAE_AGRICULTURA_FAMILIAR_PRODUTOS:
        'Autorizo o fornecimento dos gêneros alimentícios discriminados na planilha abaixo, pelo fornecedor acima identificado, selecionado mediante procedimento de Chamada Pública, observadas as especificações, quantidades, valores, padrões de qualidade e condições contratuais de fornecimento, em conformidade com o art. 14 da Lei Federal nº 11.947, de 16 de junho de 2009, e a Resolução CD/FNDE nº 4, de 26 de fevereiro de 2026, com as alterações promovidas pela Resolução CD/FNDE nº 17, de 22 de outubro de 2026, quando aplicáveis.',

    // 10. Programa Mais Merenda — PMM (art. 5º da Lei Estadual nº 9.128/2023 + Portaria/SEDUC nº 4.976/2026, DOE/AL 05/02/2026)
    MAIS_MERENDA_PRODUTOS:
        'Autorizo o fornecimento dos gêneros alimentícios discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores, padrões de qualidade e condições de fornecimento, em conformidade com o art. 5º da Lei Estadual nº 9.128, de 26 de dezembro de 2023, a Portaria/SEDUC nº 4.976/2026, de 04 de fevereiro de 2026, e as demais disposições regulamentares da SEDUC/AL aplicáveis à execução dos recursos do Programa Mais Merenda – PMM.',
} as const;

/**
 * Textos integrais de vigência histórica, modelos gerais (sem portaria confirmada)
 * e modelos neutros (sem comprovação de seleção), todos literais sem interpolação.
 */
export const AUXILIARY_ORDER_TEXTS = {
    LEGACY_PRODUCT:
        'Autorizo o fornecimento do produto/material, conforme descrição na planilha abaixo, em razão do proponente acima identificado ter apresentado uma proposta adequada e de menor preço, conforme previsto na RESOLUÇÃO CD/FNDE Nº 09, DE 02 DE MARÇO DE 2011.',
    LEGACY_SERVICE:
        'Autorizo a prestação dos serviços, conforme descrição na planilha abaixo, em razão do proponente acima identificado ter apresentado uma proposta adequada e de menor preço, conforme previsto na RESOLUÇÃO CD/FNDE Nº 09, DE 02 DE MARÇO DE 2011.',

    PDDE_HISTORICO_RES_09_2011_PRODUTOS:
        'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Resolução CD/FNDE nº 09, de 02 de março de 2011.',
    PDDE_HISTORICO_RES_09_2011_SERVICOS:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Resolução CD/FNDE nº 09, de 02 de março de 2011.',

    ACOES_DEMOCRATICAS_PRE_10157_PRODUTOS:
        'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a regulamentação específica da SEDUC/AL para o Programa Ações Democráticas – Avança Grêmio, o Plano de Ação aprovado pelo Conselho Escolar e as orientações aplicáveis à execução dos recursos financeiros descentralizados.',
    ACOES_DEMOCRATICAS_PRE_10157_SERVICOS:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a regulamentação específica da SEDUC/AL para o Programa Ações Democráticas – Avança Grêmio, o Plano de Ação aprovado pelo Conselho Escolar e as orientações aplicáveis à execução dos recursos financeiros descentralizados.',

    PNAE_CONVENCIONAL_RES_6_2020_PRODUTOS:
        'Autorizo o fornecimento dos gêneros alimentícios discriminados na planilha abaixo, pelo proponente acima identificado, conforme seleção realizada no respectivo processo de aquisição, observadas as especificações, quantidades, valores, padrões de qualidade e condições de fornecimento, em conformidade com a Lei Federal nº 11.947, de 16 de junho de 2009, e a Resolução CD/FNDE nº 6, de 8 de maio de 2020, que regulamentava o Programa Nacional de Alimentação Escolar – PNAE à época da aquisição.',
    PNAE_CONVENCIONAL_PRE_2020_PRODUTOS:
        'Autorizo o fornecimento dos gêneros alimentícios discriminados na planilha abaixo, pelo proponente acima identificado, conforme seleção realizada no respectivo processo de aquisição, observadas as especificações, quantidades, valores, padrões de qualidade e condições de fornecimento, em conformidade com a Lei Federal nº 11.947, de 16 de junho de 2009, e as demais disposições regulamentares vigentes à época da aquisição.',

    PNAE_AF_RES_4_2026_PRODUTOS:
        'Autorizo o fornecimento dos gêneros alimentícios discriminados na planilha abaixo, pelo fornecedor acima identificado, selecionado mediante procedimento de Chamada Pública, observadas as especificações, quantidades, valores, padrões de qualidade e condições contratuais de fornecimento, em conformidade com o art. 14 da Lei Federal nº 11.947, de 16 de junho de 2009, e a Resolução CD/FNDE nº 4, de 26 de fevereiro de 2026.',
    PNAE_AF_RES_6_2020_PRODUTOS:
        'Autorizo o fornecimento dos gêneros alimentícios discriminados na planilha abaixo, pelo fornecedor acima identificado, selecionado mediante procedimento de Chamada Pública, observadas as especificações, quantidades, valores, padrões de qualidade e condições contratuais de fornecimento, em conformidade com o art. 14 da Lei Federal nº 11.947, de 16 de junho de 2009, e a Resolução CD/FNDE nº 6, de 8 de maio de 2020, e suas alterações.',
    PNAE_AF_PRE_2020_PRODUTOS:
        'Autorizo o fornecimento dos gêneros alimentícios discriminados na planilha abaixo, pelo fornecedor acima identificado, selecionado mediante procedimento de Chamada Pública, observadas as especificações, quantidades, valores, padrões de qualidade e condições contratuais de fornecimento, em conformidade com o art. 14 da Lei Federal nº 11.947, de 16 de junho de 2009, e as demais disposições regulamentares vigentes à época da aquisição.',

    GERAL_PRODUTOS:
        'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com as disposições legais e regulamentares aplicáveis ao programa e à fonte dos recursos utilizados.',
    GERAL_SERVICOS:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com as disposições legais e regulamentares aplicáveis ao programa e à fonte dos recursos utilizados.',

    NEUTRO_PRODUTOS:
        'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo fornecedor acima identificado, observadas as especificações, quantidades, valores, prazos e condições estabelecidas no respectivo processo de aquisição, em conformidade com as disposições legais e regulamentares aplicáveis ao programa.',
    NEUTRO_SERVICOS:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo contratado acima identificado, observadas as especificações, valores, prazos e condições estabelecidas no respectivo processo de contratação, em conformidade com as disposições legais e regulamentares aplicáveis ao programa.',

    ESCOLA_TEC_PRODUTOS:
        'Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores e condições de fornecimento, em conformidade com a Portaria/SEDUC nº 9.355/2026 e as demais disposições regulamentares aplicáveis à execução dos recursos do Programa Escola Tec.',
    ESCOLA_TEC_SERVICOS:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com a Portaria/SEDUC nº 9.355/2026 e as demais disposições regulamentares aplicáveis à execução dos recursos do Programa Escola Tec.',

    MAIS_MERENDA_PRE_PORTARIA_2026_PRODUTOS:
        'Autorizo o fornecimento dos gêneros alimentícios discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observadas as especificações, quantidades, valores, padrões de qualidade e condições de fornecimento, em conformidade com o art. 5º da Lei Estadual nº 9.128, de 26 de dezembro de 2023, e as disposições regulamentares da SEDUC/AL aplicáveis à execução dos recursos do Programa Mais Merenda – PMM.',
    MAIS_MERENDA_SERVICOS_CONDICIONADO:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com o art. 5º da Lei Estadual nº 9.128, de 26 de dezembro de 2023, a Portaria/SEDUC nº 4.976/2026, de 04 de fevereiro de 2026, e as demais disposições regulamentares específicas da SEDUC/AL aplicáveis à execução dos recursos do Programa Mais Merenda – PMM, condicionada à elegibilidade da despesa.',
    MAIS_MERENDA_PRE_PORTARIA_2026_SERVICOS_CONDICIONADO:
        'Autorizo a execução dos serviços discriminados na planilha abaixo, pelo proponente acima identificado, em razão da seleção da proposta mais vantajosa, observados os requisitos técnicos, valores, prazos e condições de execução, em conformidade com o art. 5º da Lei Estadual nº 9.128, de 26 de dezembro de 2023, e as disposições regulamentares específicas da SEDUC/AL aplicáveis à execução dos recursos do Programa Mais Merenda – PMM, condicionada à elegibilidade da despesa.',
} as const;

/**
 * Textos integrais para execução de contratos já celebrados (Internet e Gás GLP),
 * sem afirmar nova seleção de propostas e sem composição por variáveis.
 */
export const CONTRACT_EXECUTION_TEXTS = {
    PDDE_MANUTENCAO_INTERNET:
        'Autorizo a prestação dos serviços de acesso à internet, pelo contratado acima identificado, observadas as especificações técnicas, valores, período de prestação e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e suas alterações, que regulamenta a execução dos recursos do Programa Dinheiro Direto na Escola – PDDE.',
    PDDE_MANUTENCAO_GAS:
        'Autorizo o fornecimento de gás liquefeito de petróleo (GLP), pelo contratado acima identificado, observadas as especificações, quantidades, valores, prazos de entrega e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e suas alterações, que regulamenta a execução dos recursos do Programa Dinheiro Direto na Escola – PDDE.',

    PDDE_QUALIDADE_INTERNET:
        'Autorizo a prestação dos serviços de acesso à internet, pelo contratado acima identificado, observadas as especificações técnicas, valores, período de prestação e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Qualidade à qual os recursos estão vinculados.',
    PDDE_QUALIDADE_GAS:
        'Autorizo o fornecimento de gás liquefeito de petróleo (GLP), pelo contratado acima identificado, observadas as especificações, quantidades, valores, prazos de entrega e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Qualidade à qual os recursos estão vinculados.',

    PDDE_EQUIDADE_INTERNET:
        'Autorizo a prestação dos serviços de acesso à internet, pelo contratado acima identificado, observadas as especificações técnicas, valores, período de prestação e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Equidade à qual os recursos estão vinculados.',
    PDDE_EQUIDADE_GAS:
        'Autorizo o fornecimento de gás liquefeito de petróleo (GLP), pelo contratado acima identificado, observadas as especificações, quantidades, valores, prazos de entrega e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Equidade à qual os recursos estão vinculados.',

    PDDE_INTEGRAL_INTERNET:
        'Autorizo a prestação dos serviços de acesso à internet, pelo contratado acima identificado, observadas as especificações técnicas, valores, período de prestação e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Integral à qual os recursos estão vinculados.',
    PDDE_INTEGRAL_GAS:
        'Autorizo o fornecimento de gás liquefeito de petróleo (GLP), pelo contratado acima identificado, observadas as especificações, quantidades, valores, prazos de entrega e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, e as disposições normativas específicas da ação integrada do PDDE Integral à qual os recursos estão vinculados.',

    PDDE_HISTORICO_RES_09_2011_INTERNET:
        'Autorizo a prestação dos serviços de acesso à internet, pelo contratado acima identificado, observadas as especificações técnicas, valores, período de prestação e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Resolução CD/FNDE nº 09, de 02 de março de 2011.',
    PDDE_HISTORICO_RES_09_2011_GAS:
        'Autorizo o fornecimento de gás liquefeito de petróleo (GLP), pelo contratado acima identificado, observadas as especificações, quantidades, valores, prazos de entrega e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Resolução CD/FNDE nº 09, de 02 de março de 2011.',

    ESCOLA_DA_HORA_INTERNET:
        'Autorizo a prestação dos serviços de acesso à internet, pelo contratado acima identificado, observadas as especificações técnicas, valores, período de prestação e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Portaria/SEDUC nº 7.258/2026 e, no que couber, com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, observadas as finalidades do Programa Escola da Hora.',
    ESCOLA_DA_HORA_GAS:
        'Autorizo o fornecimento de gás liquefeito de petróleo (GLP), pelo contratado acima identificado, observadas as especificações, quantidades, valores, prazos de entrega e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Portaria/SEDUC nº 7.258/2026 e, no que couber, com a Resolução CD/FNDE nº 15, de 16 de setembro de 2021, observadas as finalidades do Programa Escola da Hora.',

    ESCOLA_TEC_INTERNET:
        'Autorizo a prestação dos serviços de acesso à internet, pelo contratado acima identificado, observadas as especificações técnicas, valores, período de prestação e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Portaria/SEDUC nº 9.355/2026 e as demais disposições regulamentares aplicáveis à execução dos recursos do Programa Escola Tec.',
    ESCOLA_TEC_GAS:
        'Autorizo o fornecimento de gás liquefeito de petróleo (GLP), pelo contratado acima identificado, observadas as especificações, quantidades, valores, prazos de entrega e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Portaria/SEDUC nº 9.355/2026 e as demais disposições regulamentares aplicáveis à execução dos recursos do Programa Escola Tec.',

    ACOES_DEMOCRATICAS_INTERNET:
        'Autorizo a prestação dos serviços de acesso à internet, pelo contratado acima identificado, observadas as especificações técnicas, valores, período de prestação e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Portaria/SEDUC nº 10.157/2026, que estabelece as diretrizes para execução dos recursos das Ações Democráticas do Programa Avança Grêmio.',
    ACOES_DEMOCRATICAS_GAS:
        'Autorizo o fornecimento de gás liquefeito de petróleo (GLP), pelo contratado acima identificado, observadas as especificações, quantidades, valores, prazos de entrega e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Portaria/SEDUC nº 10.157/2026, que estabelece as diretrizes para execução dos recursos das Ações Democráticas do Programa Avança Grêmio.',

    ACOES_DEMOCRATICAS_PRE_10157_INTERNET:
        'Autorizo a prestação dos serviços de acesso à internet, pelo contratado acima identificado, observadas as especificações técnicas, valores, período de prestação e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a regulamentação específica da SEDUC/AL para o Programa Ações Democráticas – Avança Grêmio, o Plano de Ação aprovado pelo Conselho Escolar e as orientações aplicáveis à execução dos recursos financeiros descentralizados.',
    ACOES_DEMOCRATICAS_PRE_10157_GAS:
        'Autorizo o fornecimento de gás liquefeito de petróleo (GLP), pelo contratado acima identificado, observadas as especificações, quantidades, valores, prazos de entrega e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a regulamentação específica da SEDUC/AL para o Programa Ações Democráticas – Avança Grêmio, o Plano de Ação aprovado pelo Conselho Escolar e as orientações aplicáveis à execução dos recursos financeiros descentralizados.',

    RUMO_AS_AULAS_INTERNET:
        'Autorizo a prestação dos serviços de acesso à internet, pelo contratado acima identificado, observadas as especificações técnicas, valores, período de prestação e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Portaria/SEDUC nº 4.292/2022 e as demais disposições legais e regulamentares aplicáveis à execução dos recursos do Programa Rumo às Aulas.',
    RUMO_AS_AULAS_GAS:
        'Autorizo o fornecimento de gás liquefeito de petróleo (GLP), pelo contratado acima identificado, observadas as especificações, quantidades, valores, prazos de entrega e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com a Portaria/SEDUC nº 4.292/2022 e as demais disposições legais e regulamentares aplicáveis à execução dos recursos do Programa Rumo às Aulas.',

    GERAL_INTERNET:
        'Autorizo a prestação dos serviços de acesso à internet, pelo contratado acima identificado, observadas as especificações técnicas, valores, período de prestação e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com as disposições legais e regulamentares aplicáveis ao programa e à fonte dos recursos utilizados.',
    GERAL_GAS:
        'Autorizo o fornecimento de gás liquefeito de petróleo (GLP), pelo contratado acima identificado, observadas as especificações, quantidades, valores, prazos de entrega e demais condições estabelecidas no respectivo instrumento contratual, em conformidade com as disposições legais e regulamentares aplicáveis ao programa e à fonte dos recursos utilizados.',
} as const;

export const LEGACY_ORDER_TEXTS = {
    PRODUCT: AUXILIARY_ORDER_TEXTS.LEGACY_PRODUCT,
    SERVICE: AUXILIARY_ORDER_TEXTS.LEGACY_SERVICE,
} as const;

const decodeHtmlEntities = (value: string): string =>
    value
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'");

export const normalizeIdentifierText = (value?: unknown): string => {
    if (typeof value !== 'string') return '';
    return decodeHtmlEntities(value)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ª/g, 'A')
        .replace(/º/g, 'O')
        .toUpperCase()
        .replace(/\s+/g, ' ')
        .trim();
};

const toIsoDateOnly = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const parseIsoDateString = (raw?: unknown): string | null => {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const isoPrefix = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoPrefix?.[1]) return isoPrefix[1];
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return toIsoDateOnly(parsed);
};

const unwrapFirst = <T>(value: T | T[] | null | undefined): T | null => {
    if (Array.isArray(value)) return value[0] ?? null;
    return value ?? null;
};

interface ExtractedOrderContext {
    entry: any;
    contract: any;
    rawQuotes: any[];
    rawCategory: string;
    programId: string;
    programName: string;
    rubricId: string;
    rubricName: string;
    contextText: string;
    actDate: string;
    createdDate: string | null;
    isConcludedOrLocked: boolean;
    isAlreadyCelebratedContract: boolean;
    isChamadaPublicaFlag: boolean;
    isServiceLegacyFlag: boolean;
    hasChecklistSelection: boolean;
    persistedText: string | null;
}

const extractOrderContext = (
    rawProcess: any,
    options?: ResolveOrdemAuthorizationOptions
): ExtractedOrderContext => {
    const entry = unwrapFirst(rawProcess?.financial_entries || rawProcess?.financial_entry);
    const contract = unwrapFirst(
        rawProcess?.contract || rawProcess?.supplier_contracts || entry?.supplier_contracts
    );
    const program = entry?.programs || entry?.program || rawProcess?.programs || contract?.programs;
    const rubric = entry?.rubrics || entry?.rubric || contract?.rubrics;

    const programId = String(
        entry?.program_id ||
            (typeof program === 'object' ? program?.id : '') ||
            rawProcess?.program_id ||
            contract?.program_id ||
            ''
    );
    const programName = String(
        (typeof program === 'object' ? program?.name : program) ||
            (typeof entry?.program === 'string' ? entry.program : '') ||
            contract?.programs?.name ||
            ''
    );
    const mixedRubricBatch = isMixedRubricBatch(rawProcess?.batch_entries);
    const rubricId = mixedRubricBatch
        ? ''
        : String(
              entry?.rubric_id ||
                  (typeof rubric === 'object' ? rubric?.id : '') ||
                  contract?.rubric_id ||
                  ''
          );
    const rubricName = mixedRubricBatch
        ? ''
        : String(
              (typeof rubric === 'object' ? rubric?.name : rubric) ||
                  (typeof entry?.rubric === 'string' ? entry.rubric : '') ||
                  contract?.rubrics?.name ||
                  ''
          );

    const rawCategory = String(
        rawProcess?.category || entry?.category || contract?.category || ''
    );
    const legacyCategoryUpper = normalizeIdentifierText(
        rawProcess?.category || contract?.category || entry?.category || ''
    );
    const isServiceLegacyFlag = !(
        legacyCategoryUpper.includes('COMPRA') ||
        legacyCategoryUpper.includes('PRODUTO') ||
        legacyCategoryUpper.includes('GAS')
    );

    const rawQuotes =
        rawProcess?.quotes ||
        rawProcess?.accountability_quotes ||
        rawProcess?.accountability_quote ||
        [];

    const checklist = Array.isArray(rawProcess?.checklist) ? rawProcess.checklist : [];
    const hasChecklistSelection = checklist.some(
        (item: any) =>
            Boolean(item?.checked) &&
            (item?.id === 'quotations' || item?.id === 'winner_price')
    );

    let actDate: string;
    if (options?.docDate && !Number.isNaN(options.docDate.getTime())) {
        actDate = toIsoDateOnly(options.docDate);
    } else {
        const baseDateStr =
            parseIsoDateString(entry?.invoice_date) ||
            parseIsoDateString(entry?.date) ||
            parseIsoDateString(contract?.signing_date) ||
            parseIsoDateString(contract?.start_date);
        if (baseDateStr) {
            const baseDate = new Date(`${baseDateStr}T12:00:00`);
            const schoolObj = entry?.schools || entry?.school || rawProcess?.schools || contract?.schools;
            actDate = toIsoDateOnly(
                getSchoolDayBefore(baseDate, 2, {
                    uf: schoolObj?.uf || 'AL',
                    city: schoolObj?.city || null,
                    schoolId: schoolObj?.id || entry?.school_id || rawProcess?.school_id || null,
                })
            );
        } else {
            actDate = toIsoDateOnly(new Date());
        }
    }

    const createdDate =
        parseIsoDateString(rawProcess?.created_at) ||
        parseIsoDateString(entry?.created_at) ||
        parseIsoDateString(contract?.created_at);

    const processStatus = normalizeIdentifierText(rawProcess?.status);
    const isConcludedOrLocked =
        processStatus === 'CONCLUIDO' ||
        Boolean(entry?.is_locked) ||
        Boolean(entry?.locked_by_closure_id);

    const isAlreadyCelebratedContract = Boolean(
        entry?.contract_id ||
            rawProcess?.contract_id ||
            rawProcess?.is_contract_based ||
            contract?.id ||
            contract?.contract_number
    );

    const isChamadaPublicaFlag = Boolean(rawProcess?.is_chamada_publica);

    const terms = contract?.terms_json || {};
    const contextText = normalizeIdentifierText(
        [
            rubricName,
            entry?.description,
            rawProcess?.description,
            contract?.description,
            terms?.normative_reference,
            terms?.ordinance_number,
            terms?.program_edition,
            terms?.acquisition_procedure,
            rawProcess?.acquisition_procedure,
        ]
            .filter(Boolean)
            .join(' ')
    );

    const persistedTextRaw =
        rawProcess?.ordem_authorization_text || terms?.ordem_authorization_text || null;
    const persistedText =
        typeof persistedTextRaw === 'string' && persistedTextRaw.trim()
            ? decodeHtmlEntities(persistedTextRaw.trim())
            : null;

    return {
        entry,
        contract,
        rawQuotes: Array.isArray(rawQuotes) ? rawQuotes : [],
        rawCategory,
        programId,
        programName,
        rubricId,
        rubricName,
        contextText,
        actDate,
        createdDate,
        isConcludedOrLocked,
        isAlreadyCelebratedContract,
        isChamadaPublicaFlag,
        isServiceLegacyFlag,
        hasChecklistSelection,
        persistedText,
    };
};

export const identifyOrderCategory = (
    rawCategory?: string | null,
    contractCategory?: string | null
): OrderCategoryKind => {
    const candidates = [rawCategory, contractCategory]
        .map(v => normalizeIdentifierText(v))
        .filter(Boolean);

    for (const cat of candidates) {
        if (
            cat === 'INTERNET' ||
            cat.includes('SERVICOS DE INTERNET') ||
            cat.includes('SERVICO DE INTERNET') ||
            (cat.includes('CONTRATO') && cat.includes('INTERNET'))
        ) {
            return 'CONTRACT_INTERNET';
        }
        if (
            cat === 'GAS' ||
            cat.includes('GAS DE COZINHA') ||
            cat.includes('GLP') ||
            (cat.includes('CONTRATO') && cat.includes('GAS'))
        ) {
            return 'CONTRACT_GAS';
        }
    }

    const primary = candidates[0] || '';
    if (!primary || primary === 'OUTROS') {
        return 'OTHER';
    }

    if (
        primary.includes('TARIFA BANCARIA') ||
        primary.includes('APLICACAO FINANCEIRA') ||
        primary.includes('RENDIMENTO DE APLICACAO') ||
        primary.includes('RESGATE DE APLICACAO') ||
        primary.includes('IMPOSTOS') ||
        primary.includes('TRIBUTOS') ||
        primary.includes('DEVOLUCAO DE RECURSO') ||
        primary.includes('DEVOLUCAO')
    ) {
        return 'NON_APPLICABLE';
    }

    if (primary.includes('COMPRA') || primary.includes('PRODUTO')) {
        return 'PRODUCT_PURCHASE';
    }

    if (primary.includes('SERVICO')) {
        return 'SERVICE_HIRING';
    }

    return 'OTHER';
};

export const identifyOrderProgram = (
    programName?: string | null,
    programId?: string | null,
    rubricName?: string | null,
    rubricId?: string | null
): OrderProgramKey => {
    const idNorm = normalizeIdentifierText(programId);
    const nameNorm = normalizeIdentifierText(programName);
    const rubricNorm = normalizeIdentifierText(rubricName);
    const rubricIdNorm = normalizeIdentifierText(rubricId);
    const combinedWithRubric = `${idNorm} ${nameNorm} ${rubricIdNorm} ${rubricNorm}`.trim();
    const programOnly = `${idNorm} ${nameNorm}`.trim();

    if (
        combinedWithRubric.includes('ACOES DEMOCRATICAS') ||
        combinedWithRubric.includes('AVANCA GREMIO') ||
        combinedWithRubric.includes('GREMIO ESTUDANTIL')
    ) {
        return 'ACOES_DEMOCRATICAS';
    }

    if (
        idNorm === 'PROG-QUALIDADE' ||
        programOnly.includes('PDDE QUALIDADE') ||
        (programOnly.includes('PDDE') && programOnly.includes('QUALIDADE'))
    ) {
        return 'PDDE_QUALIDADE';
    }

    if (
        idNorm === 'PROG-EQUIDADE' ||
        programOnly.includes('PDDE EQUIDADE') ||
        (programOnly.includes('PDDE') && programOnly.includes('EQUIDADE'))
    ) {
        return 'PDDE_EQUIDADE';
    }

    if (
        idNorm === 'PROG-INTEGRAL' ||
        programOnly.includes('PDDE INTEGRAL') ||
        (programOnly.includes('PDDE') && programOnly.includes('INTEGRAL'))
    ) {
        return 'PDDE_INTEGRAL';
    }

    if (
        idNorm === 'PROG-PDDE' ||
        programOnly.includes('PDDE MANUTENCAO') ||
        programOnly.includes('PDDE BASICO') ||
        /\bPDDE\b/.test(programOnly)
    ) {
        return 'PDDE_MANUTENCAO';
    }

    if (
        idNorm === 'PROG-MAIS-MERENDA' ||
        programOnly.includes('MAIS MERENDA') ||
        /\bPMM\b/.test(programOnly)
    ) {
        return 'MAIS_MERENDA';
    }

    if (
        idNorm === 'PROG-PNAE' ||
        /\bPNAE\b/.test(programOnly) ||
        programOnly.includes('ALIMENTACAO ESCOLAR')
    ) {
        return 'PNAE';
    }

    if (
        idNorm === 'PROG-ESCOLA-HORA' ||
        programOnly.includes('ESCOLA DA HORA') ||
        programOnly.includes('ESCOLA HORA')
    ) {
        return 'ESCOLA_DA_HORA';
    }

    if (
        idNorm === 'PROG-RUMO-AULAS' ||
        programOnly.includes('RUMO AS AULAS') ||
        programOnly.includes('RUMO AULAS')
    ) {
        return 'RUMO_AS_AULAS';
    }

    return 'OTHER_PROGRAM';
};

const isChamadaPublica = (contextText: string): boolean =>
    contextText.includes('CHAMADA PUBLICA') || contextText.includes('AGRICULTURA FAMILIAR');

export const isChamadaPublicaEntry = (entry?: any, process?: any): boolean => {
    if (process?.is_chamada_publica) return true;
    const rawEntry = entry || process?.financial_entry || (Array.isArray(process?.financial_entries) ? process.financial_entries[0] : process?.financial_entries);
    const contextText = normalizeIdentifierText(
        [
            rawEntry?.rubrics?.name,
            rawEntry?.rubric,
            rawEntry?.description,
            rawEntry?.category,
            process?.description,
            process?.acquisition_procedure,
        ]
            .filter(Boolean)
            .join(' ')
    );
    return isChamadaPublica(contextText);
};

const isEscolaTecRubric = (contextText: string): boolean =>
    contextText.includes('ESCOLA TEC') ||
    contextText.includes('ESCOLATEC') ||
    contextText.includes('9.355/2026') ||
    contextText.includes('9355/2026');

const hasExplicitEscolaDaHoraPortaria = (contextText: string): boolean =>
    contextText.includes('7.258/2026') || contextText.includes('7258/2026');

const hasExplicitRumoAsAulasPortaria = (contextText: string): boolean =>
    contextText.includes('4.292/2022') ||
    contextText.includes('4292/2022') ||
    contextText.includes('2A EDICAO') ||
    contextText.includes('2 EDICAO') ||
    contextText.includes('SEGUNDA EDICAO');

interface SelectedTextResult {
    text: string;
    modelKey: string;
    pendingNormativeConfirmation: boolean;
    requiresReview: boolean;
    warnings: string[];
}

const selectStandardProgramText = (
    programKey: OrderProgramKey,
    targetKind: 'PRODUCT' | 'SERVICE',
    actDate: string,
    contextText: string
): SelectedTextResult => {
    const isProduct = targetKind === 'PRODUCT';

    switch (programKey) {
        case 'PDDE_MANUTENCAO':
            if (actDate < EFFECTIVE_DATES.RES_15_2021) {
                return {
                    text: isProduct
                        ? AUXILIARY_ORDER_TEXTS.PDDE_HISTORICO_RES_09_2011_PRODUTOS
                        : AUXILIARY_ORDER_TEXTS.PDDE_HISTORICO_RES_09_2011_SERVICOS,
                    modelKey: isProduct
                        ? 'PDDE_MANUTENCAO_HISTORICO_RES_09_2011_PRODUTOS'
                        : 'PDDE_MANUTENCAO_HISTORICO_RES_09_2011_SERVICOS',
                    pendingNormativeConfirmation: false,
                    requiresReview: false,
                    warnings: [],
                };
            }
            return {
                text: isProduct
                    ? ORDER_AUTHORIZATION_TEXTS.PDDE_MANUTENCAO_PRODUTOS
                    : ORDER_AUTHORIZATION_TEXTS.PDDE_MANUTENCAO_SERVICOS,
                modelKey: isProduct ? 'PDDE_MANUTENCAO_PRODUTOS' : 'PDDE_MANUTENCAO_SERVICOS',
                pendingNormativeConfirmation: false,
                requiresReview: false,
                warnings: [],
            };

        case 'PDDE_QUALIDADE':
            if (actDate < EFFECTIVE_DATES.RES_15_2021) {
                return {
                    text: isProduct
                        ? AUXILIARY_ORDER_TEXTS.PDDE_HISTORICO_RES_09_2011_PRODUTOS
                        : AUXILIARY_ORDER_TEXTS.PDDE_HISTORICO_RES_09_2011_SERVICOS,
                    modelKey: isProduct
                        ? 'PDDE_QUALIDADE_HISTORICO_RES_09_2011_PRODUTOS'
                        : 'PDDE_QUALIDADE_HISTORICO_RES_09_2011_SERVICOS',
                    pendingNormativeConfirmation: false,
                    requiresReview: false,
                    warnings: [],
                };
            }
            return {
                text: isProduct
                    ? ORDER_AUTHORIZATION_TEXTS.PDDE_QUALIDADE_PRODUTOS
                    : ORDER_AUTHORIZATION_TEXTS.PDDE_QUALIDADE_SERVICOS,
                modelKey: isProduct ? 'PDDE_QUALIDADE_PRODUTOS' : 'PDDE_QUALIDADE_SERVICOS',
                pendingNormativeConfirmation: false,
                requiresReview: false,
                warnings: [],
            };

        case 'PDDE_EQUIDADE':
            if (actDate < EFFECTIVE_DATES.RES_15_2021) {
                return {
                    text: isProduct
                        ? AUXILIARY_ORDER_TEXTS.PDDE_HISTORICO_RES_09_2011_PRODUTOS
                        : AUXILIARY_ORDER_TEXTS.PDDE_HISTORICO_RES_09_2011_SERVICOS,
                    modelKey: isProduct
                        ? 'PDDE_EQUIDADE_HISTORICO_RES_09_2011_PRODUTOS'
                        : 'PDDE_EQUIDADE_HISTORICO_RES_09_2011_SERVICOS',
                    pendingNormativeConfirmation: false,
                    requiresReview: false,
                    warnings: [],
                };
            }
            return {
                text: isProduct
                    ? ORDER_AUTHORIZATION_TEXTS.PDDE_EQUIDADE_PRODUTOS
                    : ORDER_AUTHORIZATION_TEXTS.PDDE_EQUIDADE_SERVICOS,
                modelKey: isProduct ? 'PDDE_EQUIDADE_PRODUTOS' : 'PDDE_EQUIDADE_SERVICOS',
                pendingNormativeConfirmation: false,
                requiresReview: false,
                warnings: [],
            };

        case 'PDDE_INTEGRAL':
            if (actDate < EFFECTIVE_DATES.RES_15_2021) {
                return {
                    text: isProduct
                        ? AUXILIARY_ORDER_TEXTS.PDDE_HISTORICO_RES_09_2011_PRODUTOS
                        : AUXILIARY_ORDER_TEXTS.PDDE_HISTORICO_RES_09_2011_SERVICOS,
                    modelKey: isProduct
                        ? 'PDDE_INTEGRAL_HISTORICO_RES_09_2011_PRODUTOS'
                        : 'PDDE_INTEGRAL_HISTORICO_RES_09_2011_SERVICOS',
                    pendingNormativeConfirmation: false,
                    requiresReview: false,
                    warnings: [],
                };
            }
            return {
                text: isProduct
                    ? ORDER_AUTHORIZATION_TEXTS.PDDE_INTEGRAL_PRODUTOS
                    : ORDER_AUTHORIZATION_TEXTS.PDDE_INTEGRAL_SERVICOS,
                modelKey: isProduct ? 'PDDE_INTEGRAL_PRODUTOS' : 'PDDE_INTEGRAL_SERVICOS',
                pendingNormativeConfirmation: false,
                requiresReview: false,
                warnings: [],
            };

        case 'ESCOLA_DA_HORA':
            if (isEscolaTecRubric(contextText)) {
                if (actDate >= EFFECTIVE_DATES.PORTARIA_7258_2026) {
                    return {
                        text: isProduct
                            ? AUXILIARY_ORDER_TEXTS.ESCOLA_TEC_PRODUTOS
                            : AUXILIARY_ORDER_TEXTS.ESCOLA_TEC_SERVICOS,
                        modelKey: isProduct ? 'ESCOLA_TEC_PRODUTOS' : 'ESCOLA_TEC_SERVICOS',
                        pendingNormativeConfirmation: false,
                        requiresReview: false,
                        warnings: [],
                    };
                }
                return {
                    text: isProduct
                        ? AUXILIARY_ORDER_TEXTS.GERAL_PRODUTOS
                        : AUXILIARY_ORDER_TEXTS.GERAL_SERVICOS,
                    modelKey: isProduct
                        ? 'ESCOLA_TEC_PRE_2026_GERAL_PRODUTOS'
                        : 'ESCOLA_TEC_PRE_2026_GERAL_SERVICOS',
                    pendingNormativeConfirmation: true,
                    requiresReview: true,
                    warnings: [
                        'Ato anterior à vigência da Portaria/SEDUC nº 9.355/2026 (Escola Tec); aplicado texto geral sem aplicação retroativa.',
                    ],
                };
            }
            if (actDate >= EFFECTIVE_DATES.PORTARIA_7258_2026) {
                const isExplicit = hasExplicitEscolaDaHoraPortaria(contextText);
                return {
                    text: isProduct
                        ? ORDER_AUTHORIZATION_TEXTS.ESCOLA_DA_HORA_PRODUTOS
                        : ORDER_AUTHORIZATION_TEXTS.ESCOLA_DA_HORA_SERVICOS,
                    modelKey: isProduct ? 'ESCOLA_DA_HORA_PRODUTOS' : 'ESCOLA_DA_HORA_SERVICOS',
                    pendingNormativeConfirmation: !isExplicit,
                    requiresReview: false,
                    warnings: isExplicit
                        ? []
                        : [
                              'Aplicada Portaria/SEDUC nº 7.258/2026 para o Programa Escola da Hora; confirme se a rubrica do repasse não possui portaria específica própria.',
                          ],
                };
            }
            return {
                text: isProduct
                    ? AUXILIARY_ORDER_TEXTS.GERAL_PRODUTOS
                    : AUXILIARY_ORDER_TEXTS.GERAL_SERVICOS,
                modelKey: isProduct
                    ? 'ESCOLA_DA_HORA_PRE_2026_GERAL_PRODUTOS'
                    : 'ESCOLA_DA_HORA_PRE_2026_GERAL_SERVICOS',
                pendingNormativeConfirmation: true,
                requiresReview: true,
                warnings: [
                    'Ato anterior à vigência da Portaria/SEDUC nº 7.258/2026 (Programa Escola da Hora); aplicado texto geral sem aplicação retroativa.',
                ],
            };

        case 'ACOES_DEMOCRATICAS':
            if (actDate >= EFFECTIVE_DATES.PORTARIA_10157_2026) {
                return {
                    text: isProduct
                        ? ORDER_AUTHORIZATION_TEXTS.ACOES_DEMOCRATICAS_PRODUTOS
                        : ORDER_AUTHORIZATION_TEXTS.ACOES_DEMOCRATICAS_SERVICOS,
                    modelKey: isProduct
                        ? 'ACOES_DEMOCRATICAS_PRODUTOS'
                        : 'ACOES_DEMOCRATICAS_SERVICOS',
                    pendingNormativeConfirmation: false,
                    requiresReview: false,
                    warnings: [],
                };
            }
            return {
                text: isProduct
                    ? AUXILIARY_ORDER_TEXTS.ACOES_DEMOCRATICAS_PRE_10157_PRODUTOS
                    : AUXILIARY_ORDER_TEXTS.ACOES_DEMOCRATICAS_PRE_10157_SERVICOS,
                modelKey: isProduct
                    ? 'ACOES_DEMOCRATICAS_PRE_10157_PRODUTOS'
                    : 'ACOES_DEMOCRATICAS_PRE_10157_SERVICOS',
                pendingNormativeConfirmation: false,
                requiresReview: false,
                warnings: [],
            };

        case 'RUMO_AS_AULAS':
            if (actDate >= EFFECTIVE_DATES.PORTARIA_4292_2022) {
                const isExplicit = hasExplicitRumoAsAulasPortaria(contextText);
                return {
                    text: isProduct
                        ? ORDER_AUTHORIZATION_TEXTS.RUMO_AS_AULAS_PRODUTOS
                        : ORDER_AUTHORIZATION_TEXTS.RUMO_AS_AULAS_SERVICOS,
                    modelKey: isProduct ? 'RUMO_AS_AULAS_PRODUTOS' : 'RUMO_AS_AULAS_SERVICOS',
                    pendingNormativeConfirmation: !isExplicit,
                    requiresReview: !isExplicit,
                    warnings: isExplicit
                        ? []
                        : [
                              'Portaria/SEDUC nº 4.292/2022 (Programa Rumo às Aulas) aplicada com pendência de revalidação do inteiro teor e confirmação da edição do repasse.',
                          ],
                };
            }
            return {
                text: isProduct
                    ? AUXILIARY_ORDER_TEXTS.GERAL_PRODUTOS
                    : AUXILIARY_ORDER_TEXTS.GERAL_SERVICOS,
                modelKey: isProduct
                    ? 'RUMO_AS_AULAS_PRE_2022_GERAL_PRODUTOS'
                    : 'RUMO_AS_AULAS_PRE_2022_GERAL_SERVICOS',
                pendingNormativeConfirmation: true,
                requiresReview: true,
                warnings: [
                    'Ato anterior à vigência da Portaria/SEDUC nº 4.292/2022 (Programa Rumo às Aulas); aplicado texto geral sem aplicação retroativa.',
                ],
            };

        default:
            return {
                text: isProduct
                    ? AUXILIARY_ORDER_TEXTS.GERAL_PRODUTOS
                    : AUXILIARY_ORDER_TEXTS.GERAL_SERVICOS,
                modelKey: isProduct ? 'MODELO_GERAL_PRODUTOS' : 'MODELO_GERAL_SERVICOS',
                pendingNormativeConfirmation: true,
                requiresReview: false,
                warnings: [],
            };
    }
};

const selectContractExecutionText = (
    programKey: OrderProgramKey,
    contractType: 'INTERNET' | 'GAS',
    actDate: string,
    contextText: string
): SelectedTextResult => {
    const isInternet = contractType === 'INTERNET';

    switch (programKey) {
        case 'PDDE_MANUTENCAO':
            if (actDate < EFFECTIVE_DATES.RES_15_2021) {
                return {
                    text: isInternet
                        ? CONTRACT_EXECUTION_TEXTS.PDDE_HISTORICO_RES_09_2011_INTERNET
                        : CONTRACT_EXECUTION_TEXTS.PDDE_HISTORICO_RES_09_2011_GAS,
                    modelKey: isInternet
                        ? 'CONTRATO_INTERNET_PDDE_HISTORICO_RES_09_2011'
                        : 'CONTRATO_GAS_PDDE_HISTORICO_RES_09_2011',
                    pendingNormativeConfirmation: false,
                    requiresReview: false,
                    warnings: [],
                };
            }
            return {
                text: isInternet
                    ? CONTRACT_EXECUTION_TEXTS.PDDE_MANUTENCAO_INTERNET
                    : CONTRACT_EXECUTION_TEXTS.PDDE_MANUTENCAO_GAS,
                modelKey: isInternet
                    ? 'CONTRATO_INTERNET_PDDE_MANUTENCAO'
                    : 'CONTRATO_GAS_PDDE_MANUTENCAO',
                pendingNormativeConfirmation: false,
                requiresReview: false,
                warnings: [],
            };

        case 'PDDE_QUALIDADE':
            if (actDate < EFFECTIVE_DATES.RES_15_2021) {
                return {
                    text: isInternet
                        ? CONTRACT_EXECUTION_TEXTS.PDDE_HISTORICO_RES_09_2011_INTERNET
                        : CONTRACT_EXECUTION_TEXTS.PDDE_HISTORICO_RES_09_2011_GAS,
                    modelKey: isInternet
                        ? 'CONTRATO_INTERNET_PDDE_HISTORICO_RES_09_2011'
                        : 'CONTRATO_GAS_PDDE_HISTORICO_RES_09_2011',
                    pendingNormativeConfirmation: false,
                    requiresReview: false,
                    warnings: [],
                };
            }
            return {
                text: isInternet
                    ? CONTRACT_EXECUTION_TEXTS.PDDE_QUALIDADE_INTERNET
                    : CONTRACT_EXECUTION_TEXTS.PDDE_QUALIDADE_GAS,
                modelKey: isInternet
                    ? 'CONTRATO_INTERNET_PDDE_QUALIDADE'
                    : 'CONTRATO_GAS_PDDE_QUALIDADE',
                pendingNormativeConfirmation: false,
                requiresReview: false,
                warnings: [],
            };

        case 'PDDE_EQUIDADE':
            if (actDate < EFFECTIVE_DATES.RES_15_2021) {
                return {
                    text: isInternet
                        ? CONTRACT_EXECUTION_TEXTS.PDDE_HISTORICO_RES_09_2011_INTERNET
                        : CONTRACT_EXECUTION_TEXTS.PDDE_HISTORICO_RES_09_2011_GAS,
                    modelKey: isInternet
                        ? 'CONTRATO_INTERNET_PDDE_HISTORICO_RES_09_2011'
                        : 'CONTRATO_GAS_PDDE_HISTORICO_RES_09_2011',
                    pendingNormativeConfirmation: false,
                    requiresReview: false,
                    warnings: [],
                };
            }
            return {
                text: isInternet
                    ? CONTRACT_EXECUTION_TEXTS.PDDE_EQUIDADE_INTERNET
                    : CONTRACT_EXECUTION_TEXTS.PDDE_EQUIDADE_GAS,
                modelKey: isInternet
                    ? 'CONTRATO_INTERNET_PDDE_EQUIDADE'
                    : 'CONTRATO_GAS_PDDE_EQUIDADE',
                pendingNormativeConfirmation: false,
                requiresReview: false,
                warnings: [],
            };

        case 'PDDE_INTEGRAL':
            if (actDate < EFFECTIVE_DATES.RES_15_2021) {
                return {
                    text: isInternet
                        ? CONTRACT_EXECUTION_TEXTS.PDDE_HISTORICO_RES_09_2011_INTERNET
                        : CONTRACT_EXECUTION_TEXTS.PDDE_HISTORICO_RES_09_2011_GAS,
                    modelKey: isInternet
                        ? 'CONTRATO_INTERNET_PDDE_HISTORICO_RES_09_2011'
                        : 'CONTRATO_GAS_PDDE_HISTORICO_RES_09_2011',
                    pendingNormativeConfirmation: false,
                    requiresReview: false,
                    warnings: [],
                };
            }
            return {
                text: isInternet
                    ? CONTRACT_EXECUTION_TEXTS.PDDE_INTEGRAL_INTERNET
                    : CONTRACT_EXECUTION_TEXTS.PDDE_INTEGRAL_GAS,
                modelKey: isInternet
                    ? 'CONTRATO_INTERNET_PDDE_INTEGRAL'
                    : 'CONTRATO_GAS_PDDE_INTEGRAL',
                pendingNormativeConfirmation: false,
                requiresReview: false,
                warnings: [],
            };

        case 'ESCOLA_DA_HORA':
            if (isEscolaTecRubric(contextText)) {
                if (actDate >= EFFECTIVE_DATES.PORTARIA_7258_2026) {
                    return {
                        text: isInternet
                            ? CONTRACT_EXECUTION_TEXTS.ESCOLA_TEC_INTERNET
                            : CONTRACT_EXECUTION_TEXTS.ESCOLA_TEC_GAS,
                        modelKey: isInternet
                            ? 'CONTRATO_INTERNET_ESCOLA_TEC'
                            : 'CONTRATO_GAS_ESCOLA_TEC',
                        pendingNormativeConfirmation: false,
                        requiresReview: false,
                        warnings: [],
                    };
                }
                return {
                    text: isInternet
                        ? CONTRACT_EXECUTION_TEXTS.GERAL_INTERNET
                        : CONTRACT_EXECUTION_TEXTS.GERAL_GAS,
                    modelKey: isInternet
                        ? 'CONTRATO_INTERNET_ESCOLA_TEC_PRE_2026_GERAL'
                        : 'CONTRATO_GAS_ESCOLA_TEC_PRE_2026_GERAL',
                    pendingNormativeConfirmation: true,
                    requiresReview: true,
                    warnings: [
                        'Ato anterior à vigência da Portaria/SEDUC nº 9.355/2026 (Escola Tec); aplicado texto geral sem aplicação retroativa.',
                    ],
                };
            }
            if (actDate >= EFFECTIVE_DATES.PORTARIA_7258_2026) {
                const isExplicit = hasExplicitEscolaDaHoraPortaria(contextText);
                return {
                    text: isInternet
                        ? CONTRACT_EXECUTION_TEXTS.ESCOLA_DA_HORA_INTERNET
                        : CONTRACT_EXECUTION_TEXTS.ESCOLA_DA_HORA_GAS,
                    modelKey: isInternet
                        ? 'CONTRATO_INTERNET_ESCOLA_DA_HORA'
                        : 'CONTRATO_GAS_ESCOLA_DA_HORA',
                    pendingNormativeConfirmation: !isExplicit,
                    requiresReview: false,
                    warnings: isExplicit
                        ? []
                        : [
                              'Aplicada Portaria/SEDUC nº 7.258/2026 para o Programa Escola da Hora; confirme se a rubrica do repasse não possui portaria específica própria.',
                          ],
                };
            }
            return {
                text: isInternet
                    ? CONTRACT_EXECUTION_TEXTS.GERAL_INTERNET
                    : CONTRACT_EXECUTION_TEXTS.GERAL_GAS,
                modelKey: isInternet
                    ? 'CONTRATO_INTERNET_ESCOLA_DA_HORA_PRE_2026_GERAL'
                    : 'CONTRATO_GAS_ESCOLA_DA_HORA_PRE_2026_GERAL',
                pendingNormativeConfirmation: true,
                requiresReview: true,
                warnings: [
                    'Ato anterior à vigência da Portaria/SEDUC nº 7.258/2026 (Programa Escola da Hora); aplicado texto geral sem aplicação retroativa.',
                ],
            };

        case 'ACOES_DEMOCRATICAS':
            if (actDate >= EFFECTIVE_DATES.PORTARIA_10157_2026) {
                return {
                    text: isInternet
                        ? CONTRACT_EXECUTION_TEXTS.ACOES_DEMOCRATICAS_INTERNET
                        : CONTRACT_EXECUTION_TEXTS.ACOES_DEMOCRATICAS_GAS,
                    modelKey: isInternet
                        ? 'CONTRATO_INTERNET_ACOES_DEMOCRATICAS'
                        : 'CONTRATO_GAS_ACOES_DEMOCRATICAS',
                    pendingNormativeConfirmation: false,
                    requiresReview: false,
                    warnings: [],
                };
            }
            return {
                text: isInternet
                    ? CONTRACT_EXECUTION_TEXTS.ACOES_DEMOCRATICAS_PRE_10157_INTERNET
                    : CONTRACT_EXECUTION_TEXTS.ACOES_DEMOCRATICAS_PRE_10157_GAS,
                modelKey: isInternet
                    ? 'CONTRATO_INTERNET_ACOES_DEMOCRATICAS_PRE_10157'
                    : 'CONTRATO_GAS_ACOES_DEMOCRATICAS_PRE_10157',
                pendingNormativeConfirmation: false,
                requiresReview: false,
                warnings: [],
            };

        case 'RUMO_AS_AULAS':
            if (actDate >= EFFECTIVE_DATES.PORTARIA_4292_2022) {
                const isExplicit = hasExplicitRumoAsAulasPortaria(contextText);
                return {
                    text: isInternet
                        ? CONTRACT_EXECUTION_TEXTS.RUMO_AS_AULAS_INTERNET
                        : CONTRACT_EXECUTION_TEXTS.RUMO_AS_AULAS_GAS,
                    modelKey: isInternet
                        ? 'CONTRATO_INTERNET_RUMO_AS_AULAS'
                        : 'CONTRATO_GAS_RUMO_AS_AULAS',
                    pendingNormativeConfirmation: !isExplicit,
                    requiresReview: !isExplicit,
                    warnings: isExplicit
                        ? []
                        : [
                              'Portaria/SEDUC nº 4.292/2022 (Programa Rumo às Aulas) aplicada com pendência de revalidação do inteiro teor e confirmação da edição do repasse.',
                          ],
                };
            }
            return {
                text: isInternet
                    ? CONTRACT_EXECUTION_TEXTS.GERAL_INTERNET
                    : CONTRACT_EXECUTION_TEXTS.GERAL_GAS,
                modelKey: isInternet
                    ? 'CONTRATO_INTERNET_RUMO_AS_AULAS_PRE_2022_GERAL'
                    : 'CONTRATO_GAS_RUMO_AS_AULAS_PRE_2022_GERAL',
                pendingNormativeConfirmation: true,
                requiresReview: true,
                warnings: [
                    'Ato anterior à vigência da Portaria/SEDUC nº 4.292/2022 (Programa Rumo às Aulas); aplicado texto geral sem aplicação retroativa.',
                ],
            };

        case 'PNAE':
            return {
                text: isInternet
                    ? CONTRACT_EXECUTION_TEXTS.GERAL_INTERNET
                    : CONTRACT_EXECUTION_TEXTS.GERAL_GAS,
                modelKey: isInternet
                    ? 'CONTRATO_INTERNET_PNAE_REVISAO'
                    : 'CONTRATO_GAS_PNAE_REVISAO',
                pendingNormativeConfirmation: false,
                requiresReview: true,
                warnings: [
                    'Contrato de internet ou gás vinculado ao PNAE exige conferência de elegibilidade da despesa: recursos federais do PNAE destinam-se exclusivamente à aquisição de alimentos.',
                ],
            };

        case 'MAIS_MERENDA':
            return {
                text: isInternet
                    ? CONTRACT_EXECUTION_TEXTS.GERAL_INTERNET
                    : CONTRACT_EXECUTION_TEXTS.GERAL_GAS,
                modelKey: isInternet
                    ? 'CONTRATO_INTERNET_MAIS_MERENDA_REVISAO'
                    : 'CONTRATO_GAS_MAIS_MERENDA_REVISAO',
                pendingNormativeConfirmation: true,
                requiresReview: true,
                warnings: [
                    'Contrato de internet ou gás vinculado ao Programa Mais Merenda exige confirmação prévia da elegibilidade da despesa e regulamentação aplicável.',
                ],
            };

        default:
            return {
                text: isInternet
                    ? CONTRACT_EXECUTION_TEXTS.GERAL_INTERNET
                    : CONTRACT_EXECUTION_TEXTS.GERAL_GAS,
                modelKey: isInternet
                    ? 'CONTRATO_INTERNET_GERAL'
                    : 'CONTRATO_GAS_GERAL',
                pendingNormativeConfirmation: true,
                requiresReview: false,
                warnings: [],
            };
    }
};

const selectPnaeProductText = (
    actDate: string,
    chamadaPublica: boolean
): { text: string; modelKey: string } => {
    if (chamadaPublica) {
        if (actDate >= EFFECTIVE_DATES.RES_17_2026) {
            return {
                text: ORDER_AUTHORIZATION_TEXTS.PNAE_AGRICULTURA_FAMILIAR_PRODUTOS,
                modelKey: 'PNAE_AGRICULTURA_FAMILIAR_PRODUTOS',
            };
        }
        if (actDate >= EFFECTIVE_DATES.RES_4_2026) {
            return {
                text: AUXILIARY_ORDER_TEXTS.PNAE_AF_RES_4_2026_PRODUTOS,
                modelKey: 'PNAE_AF_RES_4_2026_PRODUTOS',
            };
        }
        if (actDate >= EFFECTIVE_DATES.RES_6_2020) {
            return {
                text: AUXILIARY_ORDER_TEXTS.PNAE_AF_RES_6_2020_PRODUTOS,
                modelKey: 'PNAE_AF_RES_6_2020_PRODUTOS',
            };
        }
        return {
            text: AUXILIARY_ORDER_TEXTS.PNAE_AF_PRE_2020_PRODUTOS,
            modelKey: 'PNAE_AF_PRE_2020_PRODUTOS',
        };
    }

    if (actDate >= EFFECTIVE_DATES.RES_4_2026) {
        return {
            text: ORDER_AUTHORIZATION_TEXTS.PNAE_CONVENCIONAL_PRODUTOS,
            modelKey: 'PNAE_CONVENCIONAL_PRODUTOS',
        };
    }

    if (actDate >= EFFECTIVE_DATES.RES_6_2020) {
        return {
            text: AUXILIARY_ORDER_TEXTS.PNAE_CONVENCIONAL_RES_6_2020_PRODUTOS,
            modelKey: 'PNAE_CONVENCIONAL_RES_6_2020_PRODUTOS',
        };
    }

    return {
        text: AUXILIARY_ORDER_TEXTS.PNAE_CONVENCIONAL_PRE_2020_PRODUTOS,
        modelKey: 'PNAE_CONVENCIONAL_PRE_2020_PRODUTOS',
    };
};

const matchCustomAuthorizationRule = (
    customRules: CustomOrderAuthorizationRule[] | undefined,
    ctx: ExtractedOrderContext,
    categoryKind: OrderCategoryKind
): CustomOrderAuthorizationRule | null => {
    if (!Array.isArray(customRules) || customRules.length === 0) return null;
    if (
        categoryKind !== 'PRODUCT_PURCHASE' &&
        categoryKind !== 'SERVICE_HIRING' &&
        categoryKind !== 'CONTRACT_INTERNET' &&
        categoryKind !== 'CONTRACT_GAS'
    ) {
        return null;
    }

    const ctxProgramId = ctx.programId.trim();
    const ctxProgramName = normalizeIdentifierText(ctx.programName);
    const ctxRubricId = ctx.rubricId.trim();
    const ctxRubricName = normalizeIdentifierText(ctx.rubricName);

    const candidates: { rule: CustomOrderAuthorizationRule; specificity: number }[] = [];

    for (const rule of customRules) {
        if (!rule || rule.active === false) continue;
        if (typeof rule.text !== 'string' || !rule.text.trim()) continue;
        if (rule.category_kind !== categoryKind) continue;

        const validFrom = parseIsoDateString(rule.valid_from);
        if (validFrom && ctx.actDate < validFrom) continue;

        const ruleProgramId = (rule.program_id || '').trim();
        const ruleProgramName = normalizeIdentifierText(rule.program_name);
        const programMatches =
            (Boolean(ruleProgramId) && Boolean(ctxProgramId) && ruleProgramId === ctxProgramId) ||
            (Boolean(ruleProgramName) && Boolean(ctxProgramName) && ruleProgramName === ctxProgramName);

        if (!programMatches) continue;

        const ruleRubricId = (rule.rubric_id || '').trim();
        const ruleRubricName = normalizeIdentifierText(rule.rubric_name);
        const hasRubricConstraint = Boolean(ruleRubricId || ruleRubricName);

        if (hasRubricConstraint) {
            const rubricMatches =
                (Boolean(ruleRubricId) && Boolean(ctxRubricId) && ruleRubricId === ctxRubricId) ||
                (Boolean(ruleRubricName) && Boolean(ctxRubricName) && ruleRubricName === ctxRubricName);
            if (!rubricMatches) continue;
            candidates.push({ rule, specificity: 2 });
        } else {
            candidates.push({ rule, specificity: 1 });
        }
    }

    if (candidates.length === 0) return null;

    candidates.sort((a, b) => {
        if (b.specificity !== a.specificity) return b.specificity - a.specificity;
        const aFrom = parseIsoDateString(a.rule.valid_from) || '';
        const bFrom = parseIsoDateString(b.rule.valid_from) || '';
        if (bFrom !== aFrom) return bFrom.localeCompare(aFrom);
        return (b.rule.updated_at || '').localeCompare(a.rule.updated_at || '');
    });

    return candidates[0]?.rule ?? null;
};

export const resolveOrdemAuthorizationText = (
    rawProcess: any,
    options?: ResolveOrdemAuthorizationOptions
): OrdemAuthorizationResolution => {
    const ctx = extractOrderContext(rawProcess, options);
    const categoryKind = identifyOrderCategory(ctx.rawCategory, ctx.contract?.category);
    const programKey = identifyOrderProgram(
        ctx.programName,
        ctx.programId,
        ctx.rubricName,
        ctx.rubricId
    );
    const legacyText = ctx.isServiceLegacyFlag
        ? AUXILIARY_ORDER_TEXTS.LEGACY_SERVICE
        : AUXILIARY_ORDER_TEXTS.LEGACY_PRODUCT;

    if (ctx.persistedText) {
        return {
            text: ctx.persistedText,
            categoryKind,
            programKey,
            procedure: 'COMPETITIVE_SELECTION',
            modelKey: 'PERSISTED_SNAPSHOT',
            actDate: ctx.actDate,
            isApplicable: true,
            isHistoricalPreserved: true,
            pendingNormativeConfirmation: false,
            requiresReview: false,
            warnings: [],
        };
    }

    const referenceEmissionDate = ctx.createdDate || ctx.actDate;
    if (ctx.isConcludedOrLocked && referenceEmissionDate < HISTORICAL_POLICY_CUTOVER_DATE) {
        return {
            text: legacyText,
            categoryKind,
            programKey,
            procedure: 'COMPETITIVE_SELECTION',
            modelKey: 'HISTORICAL_PRESERVED',
            actDate: ctx.actDate,
            isApplicable: true,
            isHistoricalPreserved: true,
            pendingNormativeConfirmation: false,
            requiresReview: false,
            warnings: [],
        };
    }

    if (categoryKind === 'NON_APPLICABLE') {
        return {
            text: legacyText,
            categoryKind,
            programKey,
            procedure: 'UNIDENTIFIED',
            modelKey: 'NON_APPLICABLE',
            actDate: ctx.actDate,
            isApplicable: false,
            isHistoricalPreserved: false,
            pendingNormativeConfirmation: false,
            requiresReview: false,
            warnings: [],
        };
    }

    if (categoryKind === 'OTHER') {
        return {
            text: legacyText,
            categoryKind,
            programKey,
            procedure: 'UNIDENTIFIED',
            modelKey: 'PRESERVE_CURRENT',
            actDate: ctx.actDate,
            isApplicable: false,
            isHistoricalPreserved: false,
            pendingNormativeConfirmation: false,
            requiresReview: false,
            warnings: [],
        };
    }

    const matchedCustomRule = matchCustomAuthorizationRule(
        options?.customRules,
        ctx,
        categoryKind
    );
    if (matchedCustomRule) {
        return {
            text: matchedCustomRule.text.trim(),
            categoryKind,
            programKey,
            procedure:
                categoryKind === 'CONTRACT_INTERNET' || categoryKind === 'CONTRACT_GAS'
                    ? ctx.isAlreadyCelebratedContract
                        ? 'CONTRACT_EXECUTION'
                        : 'CONTRACT_AWARD'
                    : 'COMPETITIVE_SELECTION',
            modelKey: `CUSTOM_RULE_${matchedCustomRule.id}`,
            actDate: ctx.actDate,
            isApplicable: true,
            isHistoricalPreserved: false,
            pendingNormativeConfirmation: false,
            requiresReview: false,
            warnings: [],
        };
    }

    const hasConfirmedSelection =
        ctx.rawQuotes.some((q: any) => Boolean(q?.is_winner)) || ctx.hasChecklistSelection;

    // Priority 1: Contratos de Internet e Gás de Cozinha
    if (categoryKind === 'CONTRACT_INTERNET' || categoryKind === 'CONTRACT_GAS') {
        const contractType = categoryKind === 'CONTRACT_INTERNET' ? 'INTERNET' : 'GAS';
        const isFoodOnlyProgram = programKey === 'PNAE' || programKey === 'MAIS_MERENDA';

        // Contratos já celebrados (execução contratual): nunca afirmar nova seleção de propostas
        if (ctx.isAlreadyCelebratedContract || !hasConfirmedSelection || isFoodOnlyProgram) {
            const selected = selectContractExecutionText(
                programKey,
                contractType,
                ctx.actDate,
                ctx.contextText
            );
            return {
                text: selected.text,
                categoryKind,
                programKey,
                procedure: 'CONTRACT_EXECUTION',
                modelKey: selected.modelKey,
                actDate: ctx.actDate,
                isApplicable: true,
                isHistoricalPreserved: false,
                pendingNormativeConfirmation: selected.pendingNormativeConfirmation,
                requiresReview: selected.requiresReview,
                warnings: selected.warnings,
            };
        }

        // Contratação inicial com seleção comprovada no processo: usa redação de Serviços (Internet) ou Produtos (Gás) do programa
        const selected = selectStandardProgramText(
            programKey,
            contractType === 'INTERNET' ? 'SERVICE' : 'PRODUCT',
            ctx.actDate,
            ctx.contextText
        );
        return {
            text: selected.text,
            categoryKind,
            programKey,
            procedure: 'CONTRACT_AWARD',
            modelKey: selected.modelKey,
            actDate: ctx.actDate,
            isApplicable: true,
            isHistoricalPreserved: false,
            pendingNormativeConfirmation: selected.pendingNormativeConfirmation,
            requiresReview: selected.requiresReview,
            warnings: selected.warnings,
        };
    }

    // Priority 2: PNAE (Convencional vs Agricultura Familiar / Chamada Pública; serviços incompatíveis)
    if (programKey === 'PNAE') {
        if (categoryKind === 'SERVICE_HIRING') {
            return {
                text: AUXILIARY_ORDER_TEXTS.NEUTRO_SERVICOS,
                categoryKind,
                programKey,
                procedure: 'UNIDENTIFIED',
                modelKey: 'PNAE_SERVICO_INCOMPATIVEL_REVISAO',
                actDate: ctx.actDate,
                isApplicable: true,
                isHistoricalPreserved: false,
                pendingNormativeConfirmation: false,
                requiresReview: true,
                warnings: [
                    'Contratação de serviços vinculada ao PNAE exige conferência de elegibilidade: recursos federais do PNAE destinam-se exclusivamente à aquisição de alimentos.',
                ],
            };
        }

        if (ctx.isChamadaPublicaFlag || isChamadaPublica(ctx.contextText)) {
            const pnae = selectPnaeProductText(ctx.actDate, true);
            return {
                text: pnae.text,
                categoryKind,
                programKey,
                procedure: 'CHAMADA_PUBLICA',
                modelKey: pnae.modelKey,
                actDate: ctx.actDate,
                isApplicable: true,
                isHistoricalPreserved: false,
                pendingNormativeConfirmation: false,
                requiresReview: false,
                warnings: [],
            };
        }

        if (!hasConfirmedSelection) {
            return {
                text: AUXILIARY_ORDER_TEXTS.NEUTRO_PRODUTOS,
                categoryKind,
                programKey,
                procedure: 'UNIDENTIFIED',
                modelKey: 'PNAE_COMPRA_NEUTRO',
                actDate: ctx.actDate,
                isApplicable: true,
                isHistoricalPreserved: false,
                pendingNormativeConfirmation: false,
                requiresReview: true,
                warnings: [
                    'Procedimento de seleção não identificado nos registros; aplicada redação administrativa neutra sujeita à conferência do responsável.',
                ],
            };
        }

        const pnae = selectPnaeProductText(ctx.actDate, false);
        return {
            text: pnae.text,
            categoryKind,
            programKey,
            procedure: 'COMPETITIVE_SELECTION',
            modelKey: pnae.modelKey,
            actDate: ctx.actDate,
            isApplicable: true,
            isHistoricalPreserved: false,
            pendingNormativeConfirmation: false,
            requiresReview: false,
            warnings: [],
        };
    }

    // Priority 3: Programa Mais Merenda — PMM
    if (programKey === 'MAIS_MERENDA') {
        if (categoryKind === 'SERVICE_HIRING') {
            if (hasConfirmedSelection && ctx.actDate >= EFFECTIVE_DATES.PORTARIA_4976_2026) {
                return {
                    text: AUXILIARY_ORDER_TEXTS.MAIS_MERENDA_SERVICOS_CONDICIONADO,
                    categoryKind,
                    programKey,
                    procedure: 'COMPETITIVE_SELECTION',
                    modelKey: 'MAIS_MERENDA_SERVICO_CONDICIONADO_PORTARIA_4976_2026',
                    actDate: ctx.actDate,
                    isApplicable: true,
                    isHistoricalPreserved: false,
                    pendingNormativeConfirmation: false,
                    requiresReview: true,
                    warnings: [
                        'Contratação de serviços no Programa Mais Merenda é condicionada à Portaria/SEDUC nº 4.976/2026 e à regulamentação da SEDUC/AL; confirme a elegibilidade da despesa.',
                    ],
                };
            }
            if (hasConfirmedSelection && ctx.actDate >= EFFECTIVE_DATES.LEI_9128_2023) {
                return {
                    text: AUXILIARY_ORDER_TEXTS.MAIS_MERENDA_PRE_PORTARIA_2026_SERVICOS_CONDICIONADO,
                    categoryKind,
                    programKey,
                    procedure: 'COMPETITIVE_SELECTION',
                    modelKey: 'MAIS_MERENDA_SERVICO_CONDICIONADO_PRE_PORTARIA_2026',
                    actDate: ctx.actDate,
                    isApplicable: true,
                    isHistoricalPreserved: false,
                    pendingNormativeConfirmation: true,
                    requiresReview: true,
                    warnings: [
                        'Contratação de serviços no Programa Mais Merenda é condicionada à regulamentação específica da SEDUC/AL; confirme a elegibilidade da despesa.',
                    ],
                };
            }
            return {
                text: AUXILIARY_ORDER_TEXTS.NEUTRO_SERVICOS,
                categoryKind,
                programKey,
                procedure: 'UNIDENTIFIED',
                modelKey: 'MAIS_MERENDA_SERVICO_REVISAO',
                actDate: ctx.actDate,
                isApplicable: true,
                isHistoricalPreserved: false,
                pendingNormativeConfirmation: true,
                requiresReview: true,
                warnings: [
                    'Contratação de serviços vinculada ao Programa Mais Merenda exige confirmação prévia da elegibilidade da despesa.',
                ],
            };
        }

        if (!hasConfirmedSelection) {
            return {
                text: AUXILIARY_ORDER_TEXTS.NEUTRO_PRODUTOS,
                categoryKind,
                programKey,
                procedure: 'UNIDENTIFIED',
                modelKey: 'MAIS_MERENDA_COMPRA_NEUTRO',
                actDate: ctx.actDate,
                isApplicable: true,
                isHistoricalPreserved: false,
                pendingNormativeConfirmation: false,
                requiresReview: true,
                warnings: [
                    'Procedimento de seleção não identificado nos registros; aplicada redação administrativa neutra sujeita à conferência do responsável.',
                ],
            };
        }

        if (ctx.actDate >= EFFECTIVE_DATES.PORTARIA_4976_2026) {
            return {
                text: ORDER_AUTHORIZATION_TEXTS.MAIS_MERENDA_PRODUTOS,
                categoryKind,
                programKey,
                procedure: 'COMPETITIVE_SELECTION',
                modelKey: 'MAIS_MERENDA_PRODUTOS',
                actDate: ctx.actDate,
                isApplicable: true,
                isHistoricalPreserved: false,
                pendingNormativeConfirmation: false,
                requiresReview: false,
                warnings: [],
            };
        }

        if (ctx.actDate >= EFFECTIVE_DATES.LEI_9128_2023) {
            return {
                text: AUXILIARY_ORDER_TEXTS.MAIS_MERENDA_PRE_PORTARIA_2026_PRODUTOS,
                categoryKind,
                programKey,
                procedure: 'COMPETITIVE_SELECTION',
                modelKey: 'MAIS_MERENDA_PRE_PORTARIA_2026_PRODUTOS',
                actDate: ctx.actDate,
                isApplicable: true,
                isHistoricalPreserved: false,
                pendingNormativeConfirmation: false,
                requiresReview: false,
                warnings: [],
            };
        }

        return {
            text: AUXILIARY_ORDER_TEXTS.GERAL_PRODUTOS,
            categoryKind,
            programKey,
            procedure: 'COMPETITIVE_SELECTION',
            modelKey: 'MAIS_MERENDA_PRE_LEI_2023_PRODUTOS',
            actDate: ctx.actDate,
            isApplicable: true,
            isHistoricalPreserved: false,
            pendingNormativeConfirmation: true,
            requiresReview: true,
            warnings: [
                'Ato anterior à vigência da Lei Estadual nº 9.128/2023 (26/12/2023); aplicado texto geral sem aplicação retroativa.',
            ],
        };
    }

    // Priority 4: Veracidade da seleção para Compra de Produtos / Contratação de Serviços
    if (!hasConfirmedSelection) {
        return {
            text:
                categoryKind === 'PRODUCT_PURCHASE'
                    ? AUXILIARY_ORDER_TEXTS.NEUTRO_PRODUTOS
                    : AUXILIARY_ORDER_TEXTS.NEUTRO_SERVICOS,
            categoryKind,
            programKey,
            procedure: 'UNIDENTIFIED',
            modelKey:
                categoryKind === 'PRODUCT_PURCHASE'
                    ? 'NEUTRO_PRODUTOS'
                    : 'NEUTRO_SERVICOS',
            actDate: ctx.actDate,
            isApplicable: true,
            isHistoricalPreserved: false,
            pendingNormativeConfirmation: false,
            requiresReview: true,
            warnings: [
                'Procedimento de seleção não identificado nos registros; aplicada redação administrativa neutra sujeita à conferência do responsável.',
            ],
        };
    }

    // Priority 5: Seleção integral por programa e categoria
    const selected = selectStandardProgramText(
        programKey,
        categoryKind === 'PRODUCT_PURCHASE' ? 'PRODUCT' : 'SERVICE',
        ctx.actDate,
        ctx.contextText
    );

    return {
        text: selected.text,
        categoryKind,
        programKey,
        procedure: 'COMPETITIVE_SELECTION',
        modelKey: selected.modelKey,
        actDate: ctx.actDate,
        isApplicable: true,
        isHistoricalPreserved: false,
        pendingNormativeConfirmation: selected.pendingNormativeConfirmation,
        requiresReview: selected.requiresReview,
        warnings: selected.warnings,
    };
};

export const getOrdemAuthorizationText = (
    rawProcess: any,
    options?: ResolveOrdemAuthorizationOptions
): string => resolveOrdemAuthorizationText(rawProcess, options).text;
