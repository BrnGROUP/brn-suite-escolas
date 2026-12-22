import { formatCurrency, formatUnitPrice, calcItemTotal, numberToWords, numberToWordsPure, getSchoolDayBefore, getQuoteDate, formatCNPJ, escapeHtml, escapeHtmlDeep } from './printUtils';
import { formatCPF, formatRG } from './formatUtils';
import { getOrdemAuthorizationText, isChamadaPublicaEntry, CustomOrderAuthorizationRule } from './orderAuthorizationText';
import { formatBatchRubricLabel, getBatchBaseDescription, getBatchTotalValue } from './batchRateioUtils';

const formatCpfDisplay = (value: unknown, fallback = ''): string => {
    const raw = typeof value === 'string' ? value.trim() : '';
    if (!raw) return fallback;
    return formatCPF(raw) || raw;
};

const formatRgDisplay = (value: unknown, fallback = ''): string => {
    const raw = typeof value === 'string' ? value.trim() : '';
    if (!raw) return fallback;
    return formatRG(raw) || raw;
};

export interface OrderTemplateOptions {
    customRules?: CustomOrderAuthorizationRule[];
}

export interface DocumentProcess {
    id: string;
    financial_entries?: any;
    financial_entry?: any;
    quotes?: any[];
    accountability_quotes?: any[];
    accountability_quote?: any[];
    items?: any[];
    accountability_items?: any[];
    contract?: any;
    supplier_contracts?: any;
    discount?: number;
    show_discount_in_docs?: boolean;
    category?: string;
    monthly_value?: number;
    is_chamada_publica?: boolean;
    batch_entries?: any[];
}

const getForoByCity = (city: string = '') => {
    const cityUpper = city.toUpperCase().trim();
    const mapping: { [key: string]: string } = {
        'SANTANA DO MUNDAÚ': 'UNIÃO DOS PALMARES',
        'BRANQUINHA': 'MURICI',
        'CHÃ PRETA': 'VIÇOSA',
        'IBATEGUARA': 'UNIÃO DOS PALMARES',
        'JAPARATINGA': 'MARAGOGI',
        'PINDORAMA': 'PENEDO',
    };
    return mapping[cityUpper] || cityUpper;
};

export const extractDocumentData = (rawProcess: DocumentProcess) => {
    const process = escapeHtmlDeep(rawProcess);
    let entry = process.financial_entries || process.financial_entry;
    if (Array.isArray(entry)) entry = entry[0];

    let contract = process.contract || process.supplier_contracts || entry?.supplier_contracts || null;
    if (Array.isArray(contract)) contract = contract[0] || null;
    const terms = contract?.terms_json || {};

    const school = entry?.schools || entry?.school || process.schools || contract?.schools;
    const program = entry?.programs || entry?.program || process.programs || contract?.programs;

    const customDirectorName = typeof terms.custom_director_name === 'string' ? terms.custom_director_name.trim() : '';
    const customDirectorCpf = typeof terms.custom_director_cpf === 'string' ? terms.custom_director_cpf.trim() : '';
    const customDirectorRg = typeof terms.custom_director_rg === 'string' ? terms.custom_director_rg.trim() : '';
    const customDirectorAddress = typeof terms.custom_director_address === 'string' ? terms.custom_director_address.trim() : '';
    const customSecretaryName = typeof terms.custom_secretary_name === 'string' ? terms.custom_secretary_name.trim() : '';

    const isDifferentDirector = Boolean(
        customDirectorName &&
        customDirectorName.toUpperCase() !== (school?.director || '').trim().toUpperCase()
    );

    const directorName = customDirectorName || school?.director || '';
    const directorCpf = formatCpfDisplay(customDirectorCpf || (isDifferentDirector ? '' : (school?.director_cpf || '')));
    const directorRg = formatRgDisplay(customDirectorRg || (isDifferentDirector ? '' : (school?.director_rg || '')));
    const directorAddress = customDirectorAddress || (isDifferentDirector ? '' : (school?.director_address || ''));
    const secretaryName = customSecretaryName || school?.secretary || '';

    // Block official document generation if the program resources are not registered
    const programName = program?.name || (entry as any)?.program || contract?.programs?.name || (typeof program === 'string' ? program : '');
    if (!programName || !programName.trim()) {
        throw new Error('O programa de recursos financeiros (ex: PDDE Básico, PDDE Qualidade) não está cadastrado ou vinculado a este processo. A geração do documento oficial foi bloqueada para evitar informações incorretas. Por favor, vincule um programa válido.');
    }

    let quotes = process.quotes || process.accountability_quotes || process.accountability_quote || [];

    // Fallback: If no quotes found, try to use supplier from financial entry
    if (quotes.length === 0 && entry?.suppliers) {
        const sup = entry.suppliers;
        quotes = [{
            supplier_name: sup.name,
            supplier_cnpj: sup.cnpj,
            total_value: getBatchTotalValue(entry, process.batch_entries),
            is_winner: true,
            supplier_id: sup.id,
            suppliers: sup
        }];
    }

    const winnerQuote = quotes.find((q: any) => q.is_winner);
    const competitorQuotes = quotes.filter((q: any) => !q.is_winner) || [];
    const allQuotes = [winnerQuote, ...competitorQuotes].filter(Boolean).slice(0, 3);
    const winner = winnerQuote;
    const supplier = winnerQuote?.suppliers || winnerQuote?.supplier || entry?.suppliers || entry?.supplier;

    const invoiceDate = entry?.invoice_date
        ? new Date(entry.invoice_date + 'T12:00:00')
        : (entry?.date 
            ? new Date(entry.date + 'T12:00:00') 
            : (contract?.start_date 
                ? new Date(contract.start_date + 'T12:00:00') 
                : new Date()));
    const paymentDate = entry?.payment_date ? new Date(entry.payment_date + 'T12:00:00') : null;

    const rubricDisplay = formatBatchRubricLabel(entry, process.batch_entries, contract);
    const descriptionDisplay =
        (Array.isArray(process.batch_entries) && process.batch_entries.length > 1
            ? getBatchBaseDescription(process.batch_entries)
            : entry?.description) || '';

    const schoolDateContext = {
        uf: school?.uf || 'AL',
        city: school?.city || null,
        schoolId: school?.id || entry?.school_id || (process as any).school_id || null,
    };

    return {
        entry,
        contract,
        school,
        schoolDateContext,
        program,
        rubricDisplay,
        descriptionDisplay,
        quotes,
        winnerQuote,
        competitorQuotes,
        allQuotes,
        winner,
        supplier,
        invoiceDate,
        paymentDate,
        directorName,
        directorCpf,
        directorRg,
        directorAddress,
        secretaryName
    };
};

export const validateContractData = (process: DocumentProcess) => {
    const { entry, contract, school, program, supplier, directorName, directorCpf, directorRg } = extractDocumentData(process);

    const legalRepresentativeName = directorName;
    const legalRepresentativeCpf = directorCpf;
    const legalRepresentativeRg = directorRg;

    const supplierRepName = contract?.representative_name || supplier?.rep_name;
    const supplierRepCpf = contract?.representative_cpf || supplier?.rep_cpf;

    const rubricName = (entry as any)?.rubrics?.name || (process as any).contract?.rubrics?.name || (entry as any)?.rubric;
    const rubricObj = (entry as any)?.rubrics || (process as any).contract?.rubrics;
    const natureDisplay = entry?.nature || (contract as any)?.nature || rubricObj?.default_nature || 'Custeio';

    const monthlyValue = contract?.monthly_value || (Math.abs(entry?.value || 0));
    const startDate = contract?.start_date;
    const endDate = contract?.end_date;

    const checks = [
        { value: school?.conselho_escolar, label: 'Conselho Escolar da Escola (UEx)' },
        { value: school?.cnpj, label: 'CNPJ do Conselho Escolar' },
        { value: school?.address, label: 'Endereço da Escola' },
        { value: legalRepresentativeName, label: 'Nome do Presidente/Diretor do Conselho' },
        { value: legalRepresentativeCpf, label: 'CPF do Presidente/Diretor do Conselho' },
        { value: legalRepresentativeRg, label: 'RG do Presidente/Diretor do Conselho' },
        { value: supplier?.name, label: 'Nome/Razão Social do Fornecedor' },
        { value: supplier?.cnpj, label: 'CNPJ do Fornecedor' },
        { value: supplier?.address, label: 'Endereço do Fornecedor' },
        { value: supplierRepName, label: 'Nome do Representante Legal do Fornecedor' },
        { value: supplierRepCpf, label: 'CPF do Representante Legal do Fornecedor' },
        { value: startDate, label: 'Data de Início da Vigência' },
        { value: endDate, label: 'Data de Fim da Vigência' },
        { value: monthlyValue, label: 'Valor Mensal do Contrato' },
        { value: program?.name, label: 'Programa de Recursos (FNDE/SEDUC)' },
        { value: rubricName, label: 'Rubrica Financeira (Custeio/Capital)' },
        { value: natureDisplay, label: 'Natureza da Despesa' }
    ];

    const missing: string[] = [];
    const isPlaceholder = (val: any) => {
        if (val === null || val === undefined) return true;
        const s = String(val).trim();
        return (
            s === '' ||
            s.startsWith('___') ||
            s.includes('_____') ||
            s.toLowerCase().includes('preencher')
        );
    };

    checks.forEach(item => {
        if (isPlaceholder(item.value)) {
            missing.push(item.label);
        }
    });

    if (missing.length > 0) {
        throw new Error(`Não foi possível gerar o contrato. Corrija os seguintes dados no cadastro do processo ou contrato:\n\n• ${missing.join('\n• ')}`);
    }
};

export const getDocumentBaseCSS = (
    customStyles: string = '',
    isLandscape: boolean = false,
    pageMargin: string = '',
    skipDefaultPageRule: boolean = false
) => {
    const marginValue = pageMargin ? pageMargin : '0';
    return `<head>
    <meta charset="utf-8"/>
    <style>
        /* Modern System Sans-Serif Stack (Offline & High-Quality) */
        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            background-color: #ffffff;
            color: black;
            margin: 0;
            padding: 0;
        }
        ${skipDefaultPageRule ? '' : `@page { size: ${isLandscape ? 'A4 landscape' : 'A4 portrait'}; margin: ${marginValue}; }`}

        @media print {
            body { background: white !important; padding: 0; margin: 0 !important; }
            .no-print { display: none !important; }
        }

        /* Native CSS Utilities replacing Tailwind CSS for absolute offline reliability */
        .w-full { width: 100%; }
        .w-1\\/2 { width: 50%; }
        .w-1\\/3 { width: 33.333333%; }
        .w-2\\/3 { width: 66.666667%; }
        .w-1\\/4 { width: 25%; }
        .w-3\\/4 { width: 75%; }
        .w-24 { width: 6rem; }
        .w-28 { width: 7rem; }
        .w-32 { width: 8rem; }
        .w-36 { width: 9rem; }
        .w-40 { width: 10rem; }
        .w-48 { width: 12rem; }
        
        .flex { display: flex; }
        .flex-col { flex-direction: column; }
        .flex-row { flex-direction: row; }
        .justify-between { justify-content: space-between; }
        .justify-center { justify-content: center; }
        .justify-end { justify-content: flex-end; }
        .items-center { align-items: center; }
        .items-end { align-items: flex-end; }
        .items-start { align-items: flex-start; }
        
        .gap-1 { gap: 0.25rem; }
        .gap-2 { gap: 0.5rem; }
        .gap-3 { gap: 0.75rem; }
        .gap-4 { gap: 1rem; }
        .gap-6 { gap: 1.5rem; }
        
        .grid { display: grid; }
        .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
        .gap-x-20 { column-gap: 5rem; }
        .gap-y-4 { row-gap: 1rem; }
        
        .text-left { text-align: left; }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        .text-justify { text-align: justify; }
        .text-justified { text-align: justify; text-justify: inter-word; }
        
        .font-bold { font-weight: bold; }
        .font-semibold { font-weight: 600; }
        .font-medium { font-weight: 500; }
        .font-light { font-weight: 300; }
        
        .uppercase { text-transform: uppercase; }
        .underline { text-decoration: underline; }
        .underline-offset-8 { text-underline-offset: 8px; }
        .decoration-transparent { text-decoration-color: transparent; }
        
        .text-xs { font-size: 0.75rem; }
        .text-sm { font-size: 0.875rem; }
        .text-base { font-size: 1rem; }
        .text-lg { font-size: 1.125rem; }
        .text-xl { font-size: 1.25rem; }
        .text-2xl { font-size: 1.5rem; }
        .text-3xl { font-size: 1.875rem; }
        .text-4xl { font-size: 2.25rem; }
        
        .text-\\[8px\\] { font-size: 8px; }
        .text-\\[9px\\] { font-size: 9px; }
        .text-\\[10px\\] { font-size: 10px; }
        .text-\\[12px\\] { font-size: 12px; }
        .text-\\[13px\\] { font-size: 13px; }
        .text-\\[14px\\] { font-size: 14px; }
        
        .mt-auto { margin-top: auto; }
        .mb-1 { margin-bottom: 0.25rem; }
        .mb-2 { margin-bottom: 0.5rem; }
        .mb-3 { margin-bottom: 0.75rem; }
        .mb-4 { margin-bottom: 1rem; }
        .mb-6 { margin-bottom: 1.5rem; }
        .mb-8 { margin-bottom: 2rem; }
        .mb-10 { margin-bottom: 2.5rem; }
        .mb-12 { margin-bottom: 3rem; }
        .mb-16 { margin-bottom: 4rem; }
        
        .mt-1 { margin-top: 0.25rem; }
        .mt-2 { margin-top: 0.5rem; }
        .mt-3 { margin-top: 0.75rem; }
        .mt-4 { margin-top: 1rem; }
        .mt-6 { margin-top: 1.5rem; }
        .mt-8 { margin-top: 2rem; }
        .mt-10 { margin-top: 2.5rem; }
        .mt-12 { margin-top: 3rem; }
        .mt-16 { margin-top: 4rem; }
        
        .p-4 { padding: 1rem; }
        .p-6 { padding: 1.5rem; }
        .p-12 { padding: 3rem; }
        .py-2 { padding-top: 0.5rem; padding-bottom: 0.5rem; }
        .pb-1 { padding-bottom: 0.25rem; }
        .pb-2 { padding-bottom: 0.5rem; }
        .pb-4 { padding-bottom: 1rem; }
        .pb-6 { padding-bottom: 1.5rem; }
        .pt-1 { padding-top: 0.25rem; }
        .pt-2 { padding-top: 0.5rem; }
        .pt-4 { padding-top: 1rem; }
        .pt-6 { padding-top: 1.5rem; }
        .pt-10 { padding-top: 2.5rem; }
        
        .border-t { border-top: 1px solid #e2e8f0; }
        .border-b { border-bottom: 1px solid #e2e8f0; }
        .border { border: 1px solid #e2e8f0; }
        .border-slate-100 { border-color: #f1f5f9; }
        .border-gray-100 { border-color: #f3f4f6; }
        .text-gray-300 { color: #d1d5db; }
        .text-slate-400 { color: #94a3b8; }
        .bg-gray-100 { background-color: #f3f4f6; }
        
        ${customStyles}
    </style>
</head>`;
};

export const generateAtaHTML = (process: DocumentProcess) => {
    const { entry, school, schoolDateContext, program, rubricDisplay, descriptionDisplay, winnerQuote, allQuotes, invoiceDate, secretaryName } = extractDocumentData(process);
    const rubricName = rubricDisplay;

    const docDate = getSchoolDayBefore(invoiceDate, 2, schoolDateContext);
    const meetingTime = docDate.getDate() % 2 === 0 ? '15:30' : '09:00';

    const rawObject = (descriptionDisplay || entry?.description || '').trim();
    const upperObject = rawObject.toUpperCase();
    let objectClause = `para aquisição de <strong>${upperObject}</strong>`;
    if (/^AQUISI[ÇC][ÃA]O\s+DE\s+/i.test(rawObject)) {
        const cleaned = rawObject.replace(/^AQUISI[ÇC][ÃA]O\s+DE\s+/i, '').trim().toUpperCase();
        objectClause = `para aquisição de <strong>${cleaned}</strong>`;
    } else if (/^(CONTRATA[ÇC][ÃA]O|PRESTA[ÇC][ÃA]O|COMPRA)\s+DE\s+/i.test(rawObject)) {
        objectClause = `para <strong>${upperObject}</strong>`;
    }

    const rawProgramName = (program?.name || 'PNAE/FNDE').trim().toUpperCase();
    const programWithPrefix = rawProgramName.startsWith('PROGRAMA ')
        ? rawProgramName
        : `PROGRAMA ${rawProgramName}`;
    const fullProgramDisplay = rubricName
        ? `${programWithPrefix} - ${rubricName.trim().toUpperCase()}`
        : programWithPrefix;

    const customStyles = `
        * { box-sizing: border-box; }
        body { padding: 20px; }
        @media print {
            body { background: white !important; padding: 0 !important; margin: 0 !important; display: block !important; }
            .print-container { box-shadow: none !important; border: none !important; width: 100% !important; padding: 2cm 2.2cm !important; margin: 0 !important; min-height: 0 !important; box-sizing: border-box !important; }
        }
        .print-container { background: white; width: 210mm; margin: 0 auto; padding: 2cm 2.2cm; }
        .text-justified { text-align: justify; text-justify: inter-word; line-height: 1.65; }
    `;

    return `<!DOCTYPE html>
<html lang="pt-BR">
${getDocumentBaseCSS(customStyles, false, '0')}
<body class="flex flex-col items-center">
    <div class="print-container">
        <!-- Header -->
        <div style="text-align: center; margin-bottom: 26px;">
            <h2 style="font-size: 13px; font-weight: 700; text-transform: uppercase; margin: 0 0 14px 0; line-height: 1.4;">${(school?.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school?.name || 'UNIDADE EXECUTORA'}`).toUpperCase()}</h2>
            <h1 style="font-size: 13px; font-weight: 700; text-transform: uppercase; margin: 0; line-height: 1.45;">
                ATA DA ASSEMBLEIA GERAL EXTRAORDINÁRIA DA UNIDADE EXECUTORA CONSELHO ESCOLAR<br/>
                DA ESCOLA ESTADUAL ${school?.name?.toUpperCase() || 'UNIDADE EXECUTORA'}
            </h1>
        </div>

        <!-- Paragraph 1 -->
        <div class="text-justified" style="font-size: 13px; line-height: 1.65; margin-bottom: 30px;">
            Às ${meetingTime} horas do dia <strong>${docDate.getDate()} DE ${docDate.toLocaleString('pt-BR', { month: 'long' }).toUpperCase()} DE ${docDate.getFullYear()}</strong>, foi realizada uma reunião para analisar as pesquisas de preços ${objectClause}, com recursos oriundos do <strong>${fullProgramDisplay}</strong>, entre as empresas:
        </div>

        <!-- Proponents Section -->
        <div style="display: flex; flex-direction: column; gap: 22px; margin-bottom: 32px; font-size: 13px; line-height: 1.55;">
            ${allQuotes.map((q: any, i: number) => {
                const discount = q.is_winner ? Math.max(0, Number(process.discount || 0)) : 0;
                const finalValue = Math.max(0, Number(q.total_value || 0) - discount);
                return `
            <div>
                <div style="margin: 0 0 2px 0;"><strong>${i + 1} -</strong> ${q.supplier_name?.toUpperCase()}</div>
                <div style="padding-left: 6px; margin: 0 0 2px 0;"><strong>CNPJ:</strong> &nbsp;${formatCNPJ(q.supplier_cnpj)}</div>
                <div style="margin: 0;"><strong>VALOR:</strong> &nbsp;<strong>${formatCurrency(finalValue)}</strong> &nbsp;(${numberToWords(finalValue)})</div>
            </div>`;
            }).join('')}
        </div>

        <!-- Paragraph 2 -->
        <div class="text-justified" style="font-size: 13px; line-height: 1.65; margin-bottom: 24px;">
            Portanto, verificamos que o fornecedor <strong>${winnerQuote?.supplier_name?.toUpperCase()}</strong>, apresentou a melhor proposta, sendo assim autorizamos a aquisição dos itens ofertados, atendendo as normas do FNDE. Nada mais havendo a tratar, o Presidente, deu por encerrada a reunião. Eu, <strong>${(secretaryName || '____________________').toUpperCase()}</strong>, lavrei a presente ata que depois de lida e aprovada, será assinada por mim e pelos demais presentes.
        </div>

        <!-- Location and Date -->
        <div style="text-align: center; font-size: 13px; margin-bottom: 24px; text-transform: uppercase;">
            ${school?.city?.toUpperCase() || 'ALAGOAS'}/AL, ${docDate.getDate()} DE ${docDate.toLocaleString('pt-BR', { month: 'long' }).toUpperCase()} DE ${docDate.getFullYear()}
        </div>

        <!-- Signatures Section -->
        <div style="break-inside: avoid; page-break-inside: avoid; font-size: 13px;">
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 40px; text-align: center; margin-bottom: 24px;">
                <div><strong>Primeiro Secretário:</strong></div>
                <div><strong>Presidente:</strong></div>
            </div>

            <!-- Conselheiros Section -->
            <div style="padding-left: 10px;">
                <strong>Conselheiros:</strong>
            </div>
        </div>

        <!-- Subtle Footer Info -->
        <div class="mt-auto pt-10 flex justify-between items-center text-[8px] text-gray-300 border-t border-gray-100 no-print">
            <div>Hash ID: ${process.id.substring(0, 8).toUpperCase()}</div>
        </div>
    </div>
</body>
</html>`;
};



export const generateConsolidacaoHTML = (process: DocumentProcess) => {
    const { school, schoolDateContext, program, rubricDisplay, allQuotes, invoiceDate, entry, paymentDate, contract, directorName } = extractDocumentData(process);
    const rubricName = rubricDisplay;
    const items = (process.items || process.accountability_items || []);

    const getExercicioDate = () => {
        if (paymentDate) return paymentDate;
        if (entry?.date) return new Date(entry.date + 'T12:00:00');
        if (contract?.start_date) return new Date(contract.start_date + 'T12:00:00');
        return invoiceDate;
    };

    const targetDate = getExercicioDate();
    const docDate = getSchoolDayBefore(invoiceDate, 2, schoolDateContext);
    const semester = targetDate.getMonth() <= 5 ? 1 : 2;
    const exercicio = `${targetDate.getFullYear()}.${semester}`;

    const getUnitPrice = (item: any, quote: any) => {
        const qItem = quote.accountability_quote_items?.find((qi: any) => qi.description === item.description);
        return quote.is_winner ? item.winner_unit_price : (qItem?.unit_price || 0);
    };

    const customStyles = `
        * { box-sizing: border-box; }
        body { padding: 1.2cm 1.5cm; font-size: 7.5px; }
        @media print { body { padding: 1.2cm 1.5cm !important; } }
        table { width: 100%; border-collapse: collapse; margin-bottom: 3px; }
        thead { display: table-header-group; }
        tr { break-inside: avoid; page-break-inside: avoid; }
        th, td { border: 1.5px solid black; padding: 1.5px 3px; }
        .bg-gray { background-color: #f3f3f3; }
        .font-bold { font-weight: bold; }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        .uppercase { text-transform: uppercase; }
        .bloco-title { background: #eee; font-weight: bold; padding: 3px; border: 1.5px solid black; border-bottom: none; }
    `;

    return `<!DOCTYPE html>
<html lang="pt-BR">
${getDocumentBaseCSS(customStyles, true, '0')}
<body>
    <div class="w-full">
        <div class="flex justify-between items-end mb-2">
            <div class="font-bold text-lg">${(program?.name || 'PNAE/FNDE').toUpperCase()}${rubricName ? ` - ${rubricName.toUpperCase()}` : ''}</div>
            <div class="font-bold text-lg">CONSOLIDAÇÃO DE PESQUISAS DE PREÇOS</div>
        </div>

        <div class="bloco-title uppercase">BLOCO I - IDENTIFICAÇÃO DA UNIDADE EXECUTORA PRÓPRIA (UEx) / ENTIDADE MANTENEDORA (EM)</div>
        <table>
            <tr>
                <td width="55%"><span class="font-bold">Uex:</span> ${(school?.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school?.name || ''}`).toUpperCase()}</td>
                <td width="15%">${formatCNPJ(school?.cnpj)}</td>
                <td width="10%" class="bg-gray font-bold">RECURSO:</td>
                <td width="10%">${program?.name || '---'}${rubricName ? ` / ${rubricName}` : ''}</td>
                <td width="5%" class="bg-gray font-bold">EXERCÍCIO:</td>
                <td width="5%">${exercicio}</td>
            </tr>
        </table>

        <div class="bloco-title uppercase">BLOCO II - IDENTIFICAÇÃO DOS PROPONENTES</div>
        <table>
            <tr class="bg-gray font-bold text-center">
                <td>PROPONENTE (A)</td>
                <td>PROPONENTE (B)</td>
                <td>PROPONENTE (C)</td>
            </tr>
            <tr class="uppercase">
                <td>${allQuotes[0]?.supplier_name || '---'}<br/>${formatCNPJ(allQuotes[0]?.supplier_cnpj)}</td>
                <td>${allQuotes[1]?.supplier_name || '---'}<br/>${formatCNPJ(allQuotes[1]?.supplier_cnpj)}</td>
                <td>${allQuotes[2]?.supplier_name || '---'}<br/>${formatCNPJ(allQuotes[2]?.supplier_cnpj)}</td>
            </tr>
        </table>

        <div class="bloco-title uppercase">BLOCO III - PROPOSTAS</div>
        <table>
            <thead class="bg-gray font-bold text-center">
                <tr>
                    <td rowspan="2">Item</td>
                    <td rowspan="2">Descrição</td>
                    <td rowspan="2">Unid</td>
                    <td rowspan="2">Qtde</td>
                    <td colspan="4">PREÇOS UNITÁRIOS</td>
                    <td>Vencedor</td>
                    <td colspan="3">MENOR PREÇO POR ITEM</td>
                    <td colspan="3">MENOR PREÇO GLOBAL</td>
                </tr>
                <tr>
                    <td>Prop (A)</td>
                    <td>Prop (B)</td>
                    <td>Prop (C)</td>
                    <td>M. Preço</td>
                    <td></td>
                    <td>Prop (A)</td>
                    <td>Prop (B)</td>
                    <td>Prop (C)</td>
                    <td>Prop (A)</td>
                    <td>Prop (B)</td>
                    <td>Prop (C)</td>
                </tr>
            </thead>
            <tbody>
                ${items.map((it, idx) => {
        const pA = allQuotes[0] ? getUnitPrice(it, allQuotes[0]) : 0;
        const pB = allQuotes[1] ? getUnitPrice(it, allQuotes[1]) : 0;
        const pC = allQuotes[2] ? getUnitPrice(it, allQuotes[2]) : 0;
        const prices = [pA, pB, pC].filter(p => p > 0);
        const minP = prices.length > 0 ? Math.min(...prices) : 0;
        return `
                <tr class="uppercase text-center">
                    <td>${String(idx + 1).padStart(2, '0')}</td>
                    <td class="text-left">${it.description}</td>
                    <td>${it.unit}</td>
                    <td>${it.quantity}</td>
                    <td class="${pA === minP && pA > 0 ? 'bg-yellow-100' : ''}">${pA ? formatUnitPrice(pA) : ''}</td>
                    <td class="${pB === minP && pB > 0 ? 'bg-yellow-100' : ''}">${pB ? formatUnitPrice(pB) : ''}</td>
                    <td class="${pC === minP && pC > 0 ? 'bg-yellow-100' : ''}">${pC ? formatUnitPrice(pC) : ''}</td>
                    <td>${formatUnitPrice(minP)}</td>
                    <td>Prop (${pA === minP ? 'A' : pB === minP ? 'B' : 'C'})</td>
                    <td>${pA === minP ? formatCurrency(calcItemTotal(it.quantity, pA)) : ''}</td>
                    <td>${pB === minP ? formatCurrency(calcItemTotal(it.quantity, pB)) : ''}</td>
                    <td>${pC === minP ? formatCurrency(calcItemTotal(it.quantity, pC)) : ''}</td>
                    <td>${pA ? formatCurrency(calcItemTotal(it.quantity, pA)) : ''}</td>
                    <td>${pB ? formatCurrency(calcItemTotal(it.quantity, pB)) : ''}</td>
                    <td>${pC ? formatCurrency(calcItemTotal(it.quantity, pC)) : ''}</td>
                </tr>`;
    }).join('')}
            </tbody>
        </table>

        <div style="break-inside: avoid; page-break-inside: avoid;">
            <div class="bloco-title uppercase">BLOCO IV - APURAÇÃO DAS PROPOSTAS</div>
            ${(() => {
                const discount = Math.max(0, Number(process.discount || 0));
                const showDiscount = process.show_discount_in_docs !== false && discount > 0.0001;
                const grossWinner = Number(allQuotes[0]?.total_value || 0);
                const netWinner = Math.max(0, grossWinner - discount);
                const displayedProposalTotal = showDiscount ? grossWinner : netWinner;
                const discountPct = grossWinner > 0 ? (discount / grossWinner) * 100 : 0;
                const discountPctStr = `${discountPct.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
                const discountRowHtml = showDiscount
                    ? `<tr class="font-bold" style="color: #dc2626;">
                    <td style="color: #dc2626;">DESCONTO</td>
                    <td class="text-right" style="color: #dc2626;">- ${formatCurrency(discount)} (${discountPctStr})</td>
                    <td class="text-right">${allQuotes[1] ? '—' : ''}</td>
                    <td class="text-right">${allQuotes[2] ? '—' : ''}</td>
                </tr>`
                    : '';
                return `<table>
                <tr class="font-bold bg-gray">
                    <td>VALOR TOTAL DAS PROPOSTAS</td>
                    <td class="text-right">${formatCurrency(displayedProposalTotal)}</td>
                    <td class="text-right">${formatCurrency(allQuotes[1]?.total_value || 0)}</td>
                    <td class="text-right">${formatCurrency(allQuotes[2]?.total_value || 0)}</td>
                </tr>
                ${discountRowHtml}
                <tr class="font-bold">
                    <td>VALOR TOTAL COM DESCONTO</td>
                    <td class="text-right text-blue-700">${formatCurrency(netWinner)}</td>
                    <td class="text-right">${allQuotes[1] ? formatCurrency(allQuotes[1]?.total_value) : ''}</td>
                    <td class="text-right">${allQuotes[2] ? formatCurrency(allQuotes[2]?.total_value) : ''}</td>
                </tr>
            </table>`;
            })()}

            <div class="grid grid-cols-2 gap-8 mt-8">
                <div class="text-center font-bold">
                    <p>LOCAL E DATA: ${school?.city?.toUpperCase() || 'ALAGOAS'}, ${docDate.toLocaleDateString('pt-BR')}</p>
                </div>
                <div class="text-center font-bold">
                    <div class="border-t border-black mb-1 mx-8 pt-1">${(directorName || 'PRESIDENTE').toUpperCase()}</div>
                    <p>NOME DO PRESIDENTE DA Uex</p>
                </div>
            </div>
        </div>
    </div>
</body>
</html>`;
};

export const generateOrdemHTML = (process: DocumentProcess, options?: OrderTemplateOptions) => {
    const { school, schoolDateContext, winner, invoiceDate, program, rubricDisplay, entry, contract, directorName } = extractDocumentData(process);
    const rubricName = rubricDisplay;
    
    const category = (process.category || contract?.category || entry?.category || '').toUpperCase().trim();
    const isService = !(
        category.includes('COMPRA') ||
        category.includes('PRODUTO') ||
        category.includes('GÁS') ||
        category.includes('GAS')
    );
    const orderTitle = isService ? 'ORDEM DE SERVIÇO' : 'ORDEM DE COMPRA';
    const items = process.items || process.accountability_items || [];
    const docDate = getSchoolDayBefore(invoiceDate, 2, schoolDateContext);
    const dateText = docDate.toLocaleDateString('pt-BR');
    const authorizationText = escapeHtml(
        getOrdemAuthorizationText(process, { docDate, customRules: options?.customRules })
    );

    const rows = [...items];
    while (rows.length < 22) rows.push({});

    const customStyles = `
        * { box-sizing: border-box; }
        body { padding: 1.4cm 1cm; font-size: 10px; }
        @media print { body { padding: 1.4cm 1cm !important; } }
        table { width: 100%; border-collapse: collapse; margin-bottom: -1px; table-layout: fixed; }
        thead { display: table-header-group; }
        tr { break-inside: avoid; page-break-inside: avoid; }
        th, td { border: 1.5px solid black; padding: 3px 6px; height: 18px; word-wrap: break-word; overflow: hidden; }
        .bg-gray { background-color: #f3f3f3; }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        .uppercase { text-transform: uppercase; }
    `;

    return `<!DOCTYPE html>
<html lang="pt-BR">
${getDocumentBaseCSS(customStyles, false, '0')}
<body>
    <div style="width: 100%; max-width: 190mm; margin: 0 auto;">
        <table>
            <tr>
                <td class="font-bold text-sm">${(program?.name || 'PNAE/FNDE').toUpperCase()}${rubricName ? ` - ${rubricName.toUpperCase()}` : ''}</td>
                <td class="text-right font-bold text-sm">${orderTitle}</td>
            </tr>
        </table>
        <table>
            <tr>
                <td width="15%" class="font-bold text-center bg-gray">UEX CONTRATANTE:</td>
                <td>${(school?.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school?.name || '---'}`).toUpperCase()}</td>
                <td width="10%" class="font-bold text-center bg-gray">CNPJ:</td>
                <td width="20%">${formatCNPJ(school?.cnpj)}</td>
            </tr>
            <tr>
                <td class="font-bold text-center bg-gray">NOME DA ESCOLA:</td>
                <td>${school?.name?.toUpperCase() || '---'}</td>
                <td class="font-bold text-center bg-gray">SEEC:</td>
                <td>${school?.seec || '---'}</td>
            </tr>
        </table>
        <table>
            <tr>
                <td width="15%" class="font-bold text-center bg-gray uppercase">Proponente Vencedor:</td>
                <td>${winner?.supplier_name?.toUpperCase() || '---'}</td>
                <td width="10%" class="font-bold text-center bg-gray">CNPJ:</td>
                <td width="20%">${formatCNPJ(winner?.supplier_cnpj)}</td>
            </tr>
        </table>
        <div class="text-[9px] p-2 leading-tight border-x border-black">
            ${authorizationText}
        </div>
        <table>
            <thead class="bg-gray font-bold text-center uppercase">
                <tr>
                    <td width="6%">ITEM</td>
                    <td width="49%">DESCRIÇÃO</td>
                    <td width="8%">UND.</td>
                    <td width="8%">QTD.</td>
                    <td width="14%">VALOR UNITÁRIO</td>
                    <td width="15%">VALOR TOTAL</td>
                </tr>
            </thead>
            <tbody>
                ${rows.map((it: any, idx) => `
                <tr class="uppercase">
                    <td class="text-center">${it.description ? String(idx + 1).padStart(2, '0') : ''}</td>
                    <td>${it.description || ''}</td>
                    <td class="text-center">${it.unit || ''}</td>
                    <td class="text-center">${it.quantity || ''}</td>
                    <td class="text-right">${it.winner_unit_price ? formatUnitPrice(it.winner_unit_price) : ''}</td>
                    <td class="text-right font-bold">${it.description ? formatCurrency(calcItemTotal(it.quantity, it.winner_unit_price)) : ''}</td>
                </tr>
                `).join('')}
            </tbody>
            <tfoot>
                ${(() => {
                    const discount = Math.max(0, Number(process.discount || 0));
                    const showDiscount = process.show_discount_in_docs !== false && discount > 0.0001;
                    const grossTotal = Number(winner?.total_value || 0);
                    const netTotal = Math.max(0, grossTotal - discount);
                    const discountRow = showDiscount
                        ? `<tr class="font-bold" style="color: #dc2626;">
                    <td colspan="5" class="text-right uppercase" style="color: #dc2626;">DESCONTO</td>
                    <td class="text-right" style="color: #dc2626;">- ${formatCurrency(discount)}</td>
                </tr>`
                        : '';
                    return `${discountRow}
                <tr>
                    <td colspan="5" class="text-right font-bold bg-gray uppercase">TOTAL</td>
                    <td class="text-right font-bold">${formatCurrency(netTotal)}</td>
                </tr>`;
                })()}
            </tfoot>
        </table>
        <div style="break-inside: avoid; page-break-inside: avoid;">
            <table>
                <tr>
                    <td class="font-bold text-center bg-gray" width="20%">NOME DO(A) RESPONSÁVEL</td>
                    <td>${(directorName || '---').toUpperCase()}</td>
                    <td class="font-bold text-center bg-gray" width="15%">FUNÇÃO</td>
                    <td class="text-center uppercase" width="25%">PRESIDENTE</td>
                </tr>
            </table>
            <table>
                <tr>
                    <td class="font-bold text-center bg-gray" width="20%">LOCAL E DATA</td>
                    <td>${school?.city?.toUpperCase() || 'ALAGOAS'}, ${dateText}</td>
                    <td class="font-bold text-center bg-gray" width="20%">ASSINATURA DO(A) RESPONSÁVEL</td>
                    <td class="h-10"></td>
                </tr>
            </table>
        </div>
    </div>
</body>
</html>`;
};

export const generateReciboHTML = (process: DocumentProcess) => {
    const { entry, contract, school, program, rubricDisplay, winner, supplier, invoiceDate, paymentDate } = extractDocumentData(process);

    const entryCategoryRaw = String(entry?.category || '').trim();
    const effectiveCategory =
        entryCategoryRaw && entryCategoryRaw.toUpperCase() !== 'OUTROS'
            ? entryCategoryRaw
            : (process.category || contract?.category || entryCategoryRaw);
    const rawCategory = effectiveCategory
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .trim();
    const isProductExplicit =
        rawCategory.includes('COMPRA') ||
        rawCategory.includes('PRODUTO') ||
        rawCategory.includes('AQUISICAO') ||
        rawCategory.includes('AQUICICAO') ||
        rawCategory.includes('GAS');
    const isServiceReceipt =
        !isProductExplicit && (
            rawCategory.includes('SERVICO') ||
            rawCategory.includes('INTERNET') ||
            rawCategory.includes('MANUTENCAO') ||
            rawCategory.includes('LOCACAO') ||
            rawCategory.includes('DEDETIZ') ||
            rawCategory.includes('CONECTIVIDADE') ||
            rawCategory.includes('PRESTACAO')
        );
    const receiptReferenceText = isServiceReceipt
        ? 'REFERENTE A PRESTAÇÃO DE SERVIÇOS'
        : 'REFERENTE A COMPRA DE PRODUTOS';

    const dispInvoiceDate = invoiceDate ? invoiceDate.toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '___/___/_____';
    const dispPaymentDate = paymentDate ? paymentDate.toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '___/___/_____';

    // Bottom date uses payment date, or empty lines for manual pen filling if not paid yet
    const dateLong = paymentDate 
        ? paymentDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) 
        : '_____ de _______________________ de 20___';

    const totalValue = Math.max(
        0,
        (winner?.total_value ?? Math.abs(Number(entry?.value || 0))) - (process.discount || 0)
    );

    const rubricName = rubricDisplay;
    const programName = program?.name?.toUpperCase() || 'PNAE/FNDE';
    const programDisplay = rubricName ? `${programName} - ${rubricName.toUpperCase()}` : programName;

    // Payment method label
    const paymentMethod = (entry?.payment_methods?.name || entry?.payment_method || '').toLowerCase();
    
    let rawAuthNum = entry?.auth_number || '________________________';
    let customLabel = '';
    
    if (rawAuthNum.includes('|||')) {
        const parts = rawAuthNum.split('|||');
        customLabel = parts[0];
        rawAuthNum = parts[1] || '________________________';
    }

    let paymentLabel = customLabel || 'AUTORIZAÇÃO';
    
    if (!customLabel) {
        if (paymentMethod.includes('pix')) {
            paymentLabel = 'OPERAÇÃO';
        } else if (
            paymentMethod.includes('cartão') || 
            paymentMethod.includes('cartao') || 
            paymentMethod.includes('débito') || 
            paymentMethod.includes('debito') || 
            paymentMethod.includes('crédito') || 
            paymentMethod.includes('credito')
        ) {
            paymentLabel = 'AUTORIZAÇÃO';
        } else if (paymentMethod.includes('cheque')) {
            paymentLabel = 'CHEQUE';
        } else if (paymentMethod.includes('transferência') || paymentMethod.includes('transferencia')) {
            paymentLabel = 'TRANSFERÊNCIA';
        }
    }

    const authNumber = rawAuthNum;

    const customStyles = `
        * { box-sizing: border-box; }
        body { background: #f8fafc; padding: 20px; }
        @media print { 
            body { background: white !important; padding: 0 !important; margin: 0 !important; display: block !important; }
            .print-container { padding: 1.5cm 2cm !important; width: 100% !important; border: none !important; box-shadow: none !important; margin: 0 !important; min-height: 0 !important; box-sizing: border-box !important; } 
        }
        .print-container { background: white; width: 190mm; margin: 0 auto; padding: 2cm; min-height: 297mm; border: 1px solid #e2e8f0; position: relative; }
        .text-justified { text-align: justify; text-justify: inter-word; line-height: 1.8; }
    `;

    return `<!DOCTYPE html>
<html lang="pt-BR">
${getDocumentBaseCSS(customStyles, false, '0')}
<body class="flex flex-col items-center">
    <div class="print-container">
        <div class="text-center border-b pb-4 mb-8">
            <h1 class="text-xl font-bold uppercase" style="margin: 0 0 4px 0;">${supplier?.name || winner?.supplier_name || 'FORNECEDOR'}</h1>
            <div class="text-[12px] text-gray-600 font-medium" style="line-height: 1.3;">
                <p style="margin: 0 0 2px 0;">CNPJ: ${formatCNPJ(supplier?.cnpj || winner?.supplier_cnpj)}</p>
                <p style="margin: 0 0 2px 0;">${supplier?.address || 'ENDEREÇO'}</p>
                <p style="margin: 0;">CEP: ${supplier?.cep || '00.000-000'} - ${supplier?.city || 'LOCAL'}/${supplier?.uf || 'AL'}</p>
            </div>
        </div>

        <div class="flex justify-between items-center mb-16">
            <h2 class="text-4xl font-black uppercase tracking-tighter">RECIBO</h2>
            <div class="border-2 border-gray-100 bg-gray-50 p-4 rounded-xl text-right min-w-[200px]">
                <span class="block text-[10px] uppercase font-bold text-gray-400 mb-1">VALOR TOTAL</span>
                <span class="text-2xl font-black">${formatCurrency(totalValue)}</span>
            </div>
        </div>

        <div class="p-8 text-justified text-[14px] bg-gray-50/30 rounded-2xl border border-gray-100">
            RECEBEMOS DO <strong>${(school?.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school?.name || 'UNIDADE EXECUTORA'}`).toUpperCase()}</strong>, 
            CNPJ <strong>${formatCNPJ(school?.cnpj)}</strong>, SITUADO NA <strong>${(school?.address || 'ENDEREÇO NÃO INFORMADO').toUpperCase()}${school?.city ? `, NO MUNICÍPIO DE ${school.city.toUpperCase()}` : ''}${school?.uf ? ` - ${school.uf.toUpperCase()}` : ''}${school?.cep ? `, CEP: ${school.cep}` : ''}</strong>, 
            A IMPORTÂNCIA DE <strong>${formatCurrency(totalValue)} (${numberToWords(totalValue).toUpperCase()})</strong>, 
            ${receiptReferenceText} CONFORME NOTA FISCAL DE Nº <strong>${entry?.document_number || entry?.invoice_number || '_______'}</strong>, 
            DATADA DE <strong>${dispInvoiceDate}</strong>.
            <br/><br/>
            PAGO COM RECURSO <strong>${programDisplay}</strong>, 
            ${paymentLabel} Nº <strong>${authNumber}</strong>, 
            DATADA DE <strong>${dispPaymentDate}</strong>.
        </div>

        <div class="text-right italic text-[13px] mt-20" style="margin-bottom: 70px;">
            ${school?.city || 'ALAGOAS'}, ${dateLong}
        </div>

        <div class="flex flex-col items-center relative">
            <div class="w-2/3 border-t border-black" style="margin-bottom: 4px;"></div>
            <p class="text-[11px] font-black uppercase text-gray-900" style="margin: 0 0 2px 0;">ASSINATURA DO FORNECEDOR</p>
            <p class="text-[10px] text-gray-500 font-medium uppercase" style="margin: 0 0 10px 0;">${supplier?.name || winner?.supplier_name}</p>
            ${supplier?.stamp_url ? `
                <div class="opacity-80 mix-blend-multiply pointer-events-none" style="z-index: 10;">
                    <img src="${supplier.stamp_url}" class="rotate-[-3deg]" style="width: 220px; height: auto; display: block;" />
                </div>
            ` : ''}
        </div>
    </div>
</body>
</html>`;
};

export const generateCotacaoHTML = (process: DocumentProcess, supplierIdx: number = 0) => {
    const { school, schoolDateContext, allQuotes, invoiceDate, program, rubricDisplay } = extractDocumentData(process);
    const rubricName = rubricDisplay;
    const quote = allQuotes[supplierIdx];

    if (!quote) return '<h1>Erro: Cotação não encontrada</h1>';

    const supplier = (quote as any).suppliers || (quote as any).supplier;
    const items = process.items || process.accountability_items || [];
    const quoteDate = getQuoteDate(invoiceDate, schoolDateContext);
    const dateText = quoteDate.toLocaleDateString('pt-BR');

    const rows = [...items];
    while (rows.length < 20) rows.push({});

    const customStyles = `
        * { box-sizing: border-box; }
        body { padding: 1.4cm 1cm; font-size: 9px; }
        @media print { body { padding: 1.4cm 1cm !important; } }
        table { width: 100%; border-collapse: collapse; margin-bottom: -1px; table-layout: fixed; }
        thead { display: table-header-group; }
        tr { break-inside: avoid; page-break-inside: avoid; }
        th, td { border: 1px solid black; padding: 3px 6px; height: 18px; word-wrap: break-word; }
        .bg-gray { background-color: #f3f3f3; }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        .font-bold { font-weight: bold; }
    `;

    return `<!DOCTYPE html>
<html lang="pt-BR">
${getDocumentBaseCSS(customStyles, false, '0')}
<body>
    <div style="width: 100%; max-width: 190mm; margin: 0 auto;">
        <table>
            <tr class="bg-gray font-bold text-center text-[10px]">
                <td>${(program?.name || 'PNAE/FNDE').toUpperCase()}${rubricName ? ` - ${rubricName.toUpperCase()}` : ''} - PLANILHA DE PESQUISA DE PREÇOS - ORÇAMENTO</td>
            </tr>
        </table>
        <table>
            <tr>
                <td width="65%" class="font-bold bg-gray"></td>
                <td width="10%" class="font-bold bg-gray">CNPJ:</td>
                <td>${formatCNPJ(quote.supplier_cnpj)}</td>
            </tr>
            <tr>
                <td class="font-bold uppercase">NOME DO FORNECEDOR: ${quote.supplier_name}</td>
                <td colspan="2"></td>
            </tr>
            <tr>
                <td colspan="3"><span class="font-bold uppercase">ENDEREÇO:</span> ${supplier?.address || '---'}</td>
            </tr>
            <tr>
                <td class="uppercase"><span class="font-bold">UF:</span> ${supplier?.uf || 'AL'} <span class="font-bold ml-4">MUNICÍPIO:</span> ${supplier?.city || '---'} <span class="font-bold ml-4">CEP:</span> ${supplier?.cep || '---'} <span class="font-bold ml-4">TELEFONE:</span> ${supplier?.phone || '---'}</td>
                <td colspan="2"></td>
            </tr>
        </table>
        <table class="border-t-2">
            <tr>
                <td width="65%" class="font-bold bg-gray"></td>
                <td width="10%" class="font-bold bg-gray">CNPJ:</td>
                <td>${formatCNPJ(school?.cnpj)}</td>
            </tr>
            <tr>
                <td class="font-bold uppercase">NOME DO CLIENTE: ${(school?.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school?.name || '---'}`).toUpperCase()}</td>
                <td colspan="2"></td>
            </tr>
            <tr>
                <td colspan="3"><span class="font-bold uppercase">ENDEREÇO:</span> ${school?.address || '---'}</td>
            </tr>
            <tr>
                <td class="uppercase"><span class="font-bold">UF:</span> ${school?.uf || 'AL'} <span class="font-bold ml-4">MUNICÍPIO:</span> ${school?.city || '---'} <span class="font-bold ml-4">CEP:</span> ${school?.cep || '---'} <span class="font-bold ml-4">TELEFONE:</span> ${school?.phone || '---'}</td>
                <td colspan="2"></td>
            </tr>
        </table>
        <table class="mt-4">
            <thead class="bg-gray font-bold text-center">
                <tr>
                    <td width="6%">ITEM</td>
                    <td width="49%">DESCRIÇÃO</td>
                    <td width="8%">UND.</td>
                    <td width="8%">QTD.</td>
                    <td width="15%">VALOR UNITÁRIO</td>
                    <td width="15%">VALOR TOTAL</td>
                </tr>
            </thead>
            <tbody>
                ${rows.map((it: any, idx) => {
        const qItem = quote.accountability_quote_items?.find((qi: any) => qi.description === it.description);
        const price = quote.is_winner ? it.winner_unit_price : (qItem?.unit_price || 0);
        return `
                <tr class="uppercase text-[9px]">
                    <td class="text-center">${it.description ? String(idx + 1).padStart(2, '0') : ''}</td>
                    <td>${it.description || ''}</td>
                    <td class="text-center">${it.unit || ''}</td>
                    <td class="text-center">${it.quantity || ''}</td>
                    <td class="text-right">${price ? formatUnitPrice(price) : ''}</td>
                    <td class="text-right font-bold">${price ? formatCurrency(calcItemTotal(it.quantity, price)) : ''}</td>
                </tr>`;
    }).join('')}
            </tbody>
            <tfoot>
                ${(() => {
                    const isWinnerQuote = Boolean(quote.is_winner);
                    const discount = isWinnerQuote ? Math.max(0, Number(process.discount || 0)) : 0;
                    const showDiscount = process.show_discount_in_docs !== false && discount > 0.0001;
                    const grossQuoteTotal = Number(quote.total_value || 0);
                    const finalQuoteTotal = Math.max(0, grossQuoteTotal - discount);
                    const discountRow = showDiscount
                        ? `<tr class="font-bold" style="color: #dc2626;">
                    <td colspan="5" class="text-center uppercase" style="color: #dc2626;">DESCONTO</td>
                    <td class="text-right" style="color: #dc2626;">- ${formatCurrency(discount)}</td>
                </tr>`
                        : '';
                    return `${discountRow}
                <tr class="bg-gray font-bold">
                    <td colspan="5" class="text-center uppercase">VALOR TOTAL</td>
                    <td class="text-right">${formatCurrency(finalQuoteTotal)}</td>
                </tr>`;
                })()}
            </tfoot>
        </table>
        <div style="break-inside: avoid; page-break-inside: avoid;">
            <div class="mt-4 text-center font-bold uppercase">
                <span>DATA:</span> <span>${dateText}</span>
            </div>

            <div class="mt-2 flex justify-between items-end gap-4 relative min-h-[90px]">
                <div class="space-y-1 font-bold text-[8px] leading-tight flex-1">
                    <p>Serão atendidas as seguintes condições:</p>
                    <p>Todos os itens da planilha deverão ser cotados;</p>
                    <p>Período de validade da proposta: 30 dias da catação;</p>
                    <p>Prazo máximo de entrega/execução: 02 dias a partir da ordem de compra/serviço pela Unidade Executora;</p>
                    <p>Recebimento mediante apresentação de nota fiscal e certidões;</p>
                    <p>Pagamento após conferência atesto da nota fiscal, mediante apresentação de recibo.</p>
                </div>
                ${supplier?.stamp_url ? `
                <div class="flex items-center justify-center min-w-[140px] h-[80px] mr-4 relative" style="z-index: 10;">
                    <img src="${supplier.stamp_url}" class="rotate-[-3deg]" style="width: 170px; height: auto; display: block; pointer-events: none;" />
                </div>
                ` : ''}
            </div>
        </div>
    </div>
</body>
</html>`;
};

export const generateContratoServicoHTML = (process: DocumentProcess) => {
    // Perform thorough contract validation first
    validateContractData(process);

    const { entry, contract, school, program, supplier, directorName: resolvedDirectorName, directorCpf: resolvedDirectorCpf, directorRg: resolvedDirectorRg, directorAddress: resolvedDirectorAddress } = extractDocumentData(process);
    const terms = contract?.terms_json || {};
    const category = process.category || contract?.category || entry?.category;

    if (category === 'GÁS') {
        return generateContratoGasHTML(process);
    }

    const monthlyValue = contract?.monthly_value || (Math.abs(entry?.value || 0));
    const startDateStr = contract?.start_date || (entry?.date ? entry.date : new Date().toISOString().split('T')[0]);
    const endDateStr = contract?.end_date || new Date(new Date(startDateStr).setMonth(new Date(startDateStr).getMonth() + 12)).toISOString().split('T')[0];

    const s = new Date(startDateStr + 'T12:00:00');
    const e = new Date(endDateStr + 'T12:00:00');
    let diffMonths = (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth());
    if (diffMonths <= 0) diffMonths = 12;

    const contractTotalValue = contract?.total_value || (monthlyValue * diffMonths);
    const formattedMonthlyValue = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(monthlyValue);
    const formattedTotalValue = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(contractTotalValue);

    const docDate = new Date(startDateStr + 'T12:00:00');
    const dateLong = docDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
    const startDate = new Date(startDateStr + 'T12:00:00').toLocaleDateString('pt-BR');
    const endDate = new Date(endDateStr + 'T12:00:00').toLocaleDateString('pt-BR');

    const durationDisplay = `${diffMonths} (${numberToWordsPure(diffMonths)})`;
    const natureDisplay = entry?.nature || (contract as any)?.nature || 'Custeio';

    const internetSpeed = terms.internet_speed || '200 Mbps';
    const getSpeedText = (speed: string = '') => {
        const clean = speed.toUpperCase().replace(/\s+/g, '');
        if (clean.includes('100MB')) return 'cem megabits por segundo';
        if (clean.includes('200MB')) return 'duzentos megabits por segundo';
        if (clean.includes('300MB')) return 'trezentos megabits por segundo';
        if (clean.includes('400MB')) return 'quatrocentos megabits por segundo';
        if (clean.includes('500MB')) return 'quinhentos megabits por segundo';
        if (clean.includes('600MB')) return 'seiscentos megabits por segundo';
        if (clean.includes('1GB') || clean.includes('1000MB')) return 'um gigabit por segundo';
        return '';
    };
    const speedText = getSpeedText(internetSpeed);
    const speedDisplay = speedText ? `${internetSpeed} (${speedText})` : internetSpeed;

    const directorName = (resolvedDirectorName || '____________________').toUpperCase();
    const directorCpf = resolvedDirectorCpf || '___.___.___-__';
    const directorRg = resolvedDirectorRg || '___________';
    const directorAddressClause = resolvedDirectorAddress ? `, residente e domiciliado(a) na ${resolvedDirectorAddress.toUpperCase()}` : '';

    const customStyles = `
        body { 
            line-height: 1.5; 
            font-size: 11px;
            -webkit-print-color-adjust: exact;
        }
        .print-container { width: 210mm; margin: 0 auto; padding: 1.5cm 2.5cm; min-height: 297mm; }
        .text-justified p { margin-bottom: 8px; text-align: justify; text-justify: inter-word; }
        h1 { font-size: 14px; font-weight: 700; text-align: center; text-transform: uppercase; margin-bottom: 20px; }
        .clause { margin-top: 18px; font-weight: 700; text-transform: uppercase; border-bottom: 1px solid black; display: block; margin-bottom: 10px; font-size: 11px; break-after: avoid; page-break-after: avoid; }
        .clause-block { break-inside: avoid; page-break-inside: avoid; margin-bottom: 14px; }
        @media print {
            @page {
                size: A4 portrait;
                margin: 0 !important;
            }
            .print-container { 
                padding: 2.0cm 2.0cm 2.0cm 2.5cm !important; 
                width: 100% !important; 
                margin: 0 !important; 
                box-shadow: none !important;
                border: none !important;
                box-sizing: border-box !important;
            }
        }
        .header-box { border-bottom: 1.5px solid black; padding-bottom: 10px; margin-bottom: 20px; text-align: center; }
    `;

    return `<!DOCTYPE html>
<html lang="pt-BR">
${getDocumentBaseCSS(customStyles)}
<body>
    <div class="print-container">
        <div class="header-box">
            <p class="font-bold text-[10px] m-0">ESTADO DE ALAGOAS</p>
            <p class="font-bold text-[10px] m-0">SECRETARIA DE ESTADO DA EDUCAÇÃO</p>
            <p class="font-bold text-[10px] m-0">7ª GERÊNCIA ESPECIAL DE EDUCAÇÃO - GEE</p>
            <p class="font-bold text-[11px] mt-1">${(school?.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school?.name || 'UNIDADE EXECUTORA'}`).toUpperCase()}</p>
        </div>

        <h1>CONTRATO DE PRESTAÇÃO DE SERVIÇOS CONTÍNUOS Nº ${contract?.contract_number || '___/2025'}</h1>

        <div class="text-justified">
            <p>Pelo presente instrumento particular jurídico, de um lado, o <strong>${(school?.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school?.name || ''}`).toUpperCase()}</strong>, Unidade Executora (UEx) devidamente constituída, com sede na ${school?.address || '____________________'}${school?.city ? `, no município de ${school.city}` : ''}${school?.uf ? ` - ${school.uf}` : ''}${school?.cep ? `, CEP: ${school.cep}` : ''}, inscrito no CNPJ sob o nº <strong>${formatCNPJ(school?.cnpj)}</strong>, neste ato representado por seu Presidente, o(a) Sr(a). <strong>${directorName}</strong>, portador(a) do RG nº <strong>${directorRg}</strong> e CPF nº <strong>${directorCpf}</strong>${directorAddressClause}, doravante denominado simplesmente <strong>CONTRATANTE</strong>.</p>
            
            <p>E, de outro lado, a empresa <strong>${supplier?.name?.toUpperCase() || '____________________'}</strong>, inscrita no CNPJ sob o nº <strong>${formatCNPJ(supplier?.cnpj)}</strong>, com sede estabelecida na ${supplier?.address?.toUpperCase() || '____________________'}${supplier?.city ? `, no município de ${supplier.city.toUpperCase()}` : ''}${supplier?.uf ? ` - ${supplier.uf.toUpperCase()}` : ''}${supplier?.cep ? `, CEP: ${supplier.cep}` : ''}, neste ato representada por <strong>${contract?.representative_name || supplier?.rep_name || '____________________'}</strong>, portador(a) do RG nº <strong>${formatRgDisplay(contract?.representative_rg || supplier?.rep_rg, '___________')}</strong> e CPF nº <strong>${formatCpfDisplay(contract?.representative_cpf || supplier?.rep_cpf, '___________')}</strong>, doravante denominada simplesmente <strong>CONTRATADA</strong>.</p>

            <p>As partes acima identificadas, de comum acordo, celebram o presente contrato administrativo, regendo-se pelas normas da <strong>Lei Federal nº 14.133/2021</strong>, mediante as seguintes cláusulas:</p>

            <div class="clause-block">
                <div class="clause">CLÁUSULA PRIMEIRA – DO OBJETO E ESPECIFICAÇÕES</div>
                <p>1.1. O objeto do presente contrato consiste na prestação de serviço contínuo de <strong>CONEXÃO À INTERNET BANDA LARGA</strong>, via tecnologia de fibra óptica, com velocidade nominal de <strong>${speedDisplay}</strong>, sem limite de franquia de dados (ilimitado).</p>
                <p>1.2. O serviço compreende o fornecimento de link compartilhado com garantia mínima de estabilidade, suporte técnico preventivo e corretivo, manutenção de infraestrutura e garantia de disponibilidade.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA SEGUNDA – DO REGIME DE EXECUÇÃO E QUALIDADE (SLA)</div>
                <p>2.1. Os serviços deverão ser prestados com observância aos seguintes padrões mínimos de qualidade (Service Level Agreement – SLA):</p>
                <ul class="list-contract" style="margin-left: 20px; list-style-type: none;">
                    <li>I – Disponibilidade (Uptime): mínima de 99% (noventa e nove por cento) ao mês, garantindo a continuidade das atividades administrativas e pedagógicas da Unidade Escolar;</li>
                    <li>II – Atendimento Técnico: atendimento remoto imediato, sempre que tecnicamente possível, após a abertura do chamado;</li>
                    <li>III – Prazo para Solução de Incidentes: máximo de 24 (vinte e quatro) horas, contadas da abertura do chamado técnico ou da comunicação formal da CONTRATANTE;</li>
                    <li>IV – Instalação ou Remanejamento: em caso de nova instalação, mudança de endereço ou remanejamento do ponto de acesso, a CONTRATADA deverá concluir os serviços em até 15 (quinze) dias úteis, salvo motivo devidamente justificado.</li>
                </ul>
                <p>2.2. Não serão computadas para fins de cálculo da disponibilidade mensal as interrupções decorrentes de manutenção preventiva previamente comunicada à CONTRATANTE, bem como aquelas ocasionadas por caso fortuito, força maior ou fatores externos que não sejam de responsabilidade da CONTRATADA.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA TERCEIRA – DAS OBRIGAÇÕES DA CONTRATADA</div>
                <p>3.1. Prestar os serviços com o emprego de mão de obra qualificada e equipamentos adequados, mantendo todos os requisitos de regularidade fiscal e trabalhista durante a vigência contratual.</p>
                <p>3.2. Responder por quaisquer danos causados à CONTRATANTE ou a terceiros, decorrentes de erro, negligência ou imperícia na execução do objeto.</p>
                <p>3.3. Manter sigilo sobre quaisquer dados ou informações da Unidade Escolar que venha a ter acesso em virtude da manutenção dos serviços.</p>
                <p>3.4. Manter, durante toda a vigência deste Contrato, autorização, licença ou habilitação necessária para a prestação dos serviços contratados, inclusive autorização da Agência Nacional de Telecomunicações – ANATEL, quando exigível para a atividade desenvolvida, bem como todas as condições de habilitação e regularidade fiscal, trabalhista e cadastral.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA QUARTA – DAS OBRIGAÇÕES DA CONTRATANTE</div>
                <p>4.1. Proporcionar as condições necessárias para que a CONTRATADA possa cumprir o objeto contratado, garantindo acesso às dependências da escola quando necessário.</p>
                <p>4.2. Efetuar o pagamento nos prazos e condições pactuados, após o atesto da efetiva prestação dos serviços.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA QUINTA – DA FISCALIZAÇÃO E GESTÃO</div>
                <p>5.1. A gestão e fiscalização da execução deste Contrato ficarão sob a responsabilidade do Presidente do Conselho Escolar, na qualidade de Gestor do Contrato, podendo ser auxiliado por outro membro formalmente designado pelo Conselho Escolar.</p>
                <p>5.2. Compete ao fiscal do contrato acompanhar a execução dos serviços, verificando especialmente:</p>
                <ul class="list-contract" style="margin-left: 20px; list-style-type: none;">
                    <li>I – a continuidade da prestação do serviço;</li>
                    <li>II – a qualidade da conexão disponibilizada;</li>
                    <li>III – a estabilidade e disponibilidade do link de internet;</li>
                    <li>IV – o atendimento aos prazos de suporte técnico previstos neste contrato;</li>
                    <li>V – o cumprimento das obrigações assumidas pela CONTRATADA;</li>
                    <li>VI – a conformidade entre os serviços prestados, as Notas Fiscais emitidas e as condições contratuais.</li>
                </ul>
                <p>5.3. O recebimento dos serviços será formalizado mediante atesto na Nota Fiscal, após verificação da regular execução contratual.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA SEXTA – DO VALOR E DOTAÇÃO ORÇAMENTÁRIA</div>
                <p>6.1. O valor mensal do presente ajuste é de <strong>${formattedMonthlyValue}</strong>, perfazendo o montante total para <strong>${durationDisplay}</strong> meses de <strong>${formattedTotalValue}</strong> (${numberToWords(contractTotalValue).toUpperCase()}).</p>
                <p>6.2. As despesas decorrentes deste contrato correrão à conta de recursos repassados pelo programa <strong>${(program?.name || (entry as any)?.program || (process as any).contract?.programs?.name || 'PDDE QUALIDADE').toUpperCase()} - ${((entry as any)?.rubrics?.name || (process as any).contract?.rubrics?.name || (entry as any)?.rubric || 'CUSTEIO').toUpperCase()}</strong>, especificamente na categoria de ${natureDisplay}.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA SÉTIMA – DA VIGÊNCIA</div>
                <p>7.1. O presente contrato terá vigência de <strong>${durationDisplay}</strong> meses, iniciando-se em <strong>${startDate}</strong> e finalizando em <strong>${endDate}</strong>, podendo ser prorrogado mediante termo aditivo, desde que observada a vantajosidade e os limites da legislação vigente.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA OITAVA – DA FORMA DE PAGAMENTO</div>
                <p>8.1. O pagamento será processado mensalmente, no prazo de até 05 (cinco) dias úteis após o atesto da efetiva prestação dos serviços (liquidação da despesa), condicionado à apresentação da Nota Fiscal/Fatura acompanhada obrigatoriamente das seguintes Certidões de Regularidade Fiscal e Trabalhista, em plena validade:</p>
                <ul class="list-contract" style="margin-left: 20px; list-style-type: decimal;">
                    <li>Certidão de Regularidade perante a Fazenda Pública Federal;</li>
                    <li>Certidão de Regularidade perante a Fazenda Pública Estadual;</li>
                    <li>Certidão de Regularidade perante a Fazenda Pública Municipal;</li>
                    <li>Certificado de Regularidade do FGTS (CRF);</li>
                    <li>Certidão Negativa de Débitos Trabalhistas (CNDT);</li>
                    <li>Comprovante de Inscrição e de Situação Cadastral (CNPJ) atualizado, comprovando a manutenção das condições de habilitação.</li>
                </ul>
                <p>8.2. O pagamento será devido exclusivamente em relação aos períodos em que houver efetiva prestação dos serviços contratados, devidamente atestada pelo fiscal do contrato.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA NONA – DO REAJUSTE</div>
                <p>9.1. Na hipótese de prorrogação da vigência contratual por período superior a 12 (doze) meses, os valores poderão ser reajustados anualmente pela variação acumulada do Índice Nacional de Preços ao Consumidor Amplo – IPCA, divulgado pelo Instituto Brasileiro de Geografia e Estatística – IBGE, ou outro índice oficial que venha a substituí-lo, observada a periodicidade mínima prevista na legislação vigente.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA DÉCIMA – DAS PENALIDADES E SANÇÕES</div>
                <p>10.1. O descumprimento total ou parcial das obrigações assumidas neste Contrato poderá sujeitar a CONTRATADA, garantidos o contraditório e a ampla defesa, às seguintes penalidades:</p>
                <ul class="list-contract" style="margin-left: 20px; list-style-type: none;">
                    <li>I – advertência por escrito;</li>
                    <li>II – multa moratória de 0,5% (meio por cento) por dia de atraso, incidente sobre o valor mensal contratado, limitada a 10% (dez por cento) do valor global do contrato;</li>
                    <li>III – rescisão contratual, nos casos previstos neste instrumento;</li>
                    <li>IV – demais sanções previstas na legislação aplicável.</li>
                </ul>
                <p>10.2. A aplicação das penalidades não afasta a obrigação da CONTRATADA de reparar integralmente os prejuízos eventualmente causados à CONTRATANTE.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA DÉCIMA PRIMEIRA – DA RESCISÃO</div>
                <p>11.1. O contrato poderá ser rescindido unilateralmente pela CONTRATANTE por razões de interesse público ou descumprimento injustificado de SLA, conforme artigos 137 a 139 da Lei 14.133/2021.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA DÉCIMA SEGUNDA – DA LEI GERAL DE PROTEÇÃO DE DADOS (LGPD)</div>
                <p>12.1. As partes comprometem-se a cumprir integralmente a <strong>Lei nº 13.709/2018 (LGPD)</strong>, tratando dados pessoais apenas para as finalidades vinculadas ao objeto deste contrato.</p>
            </div>

            <div class="clause-block" style="break-inside: avoid;">
                <div class="clause">CLÁUSULA DÉCIMA TERCEIRA – DO FORO</div>
                <p>13.1. As partes elegem o <strong>Foro da Comarca de ${(contract?.terms_json?.foro_city || getForoByCity(school?.city)).toUpperCase()}, Estado de Alagoas</strong>, para dirimir quaisquer dúvidas, controvérsias ou litígios oriundos da interpretação, execução, cumprimento ou rescisão deste Contrato, com renúncia expressa a qualquer outro foro, por mais privilegiado que seja ou venha a ser.</p>
                <p>13.2. Antes do ajuizamento de qualquer medida judicial, as partes comprometem-se a envidar esforços para solucionar administrativamente eventuais divergências decorrentes da execução deste Contrato, mediante diálogo e formalização das tratativas, sempre que possível.</p>

                <div class="mt-6 text-center font-bold">
                    ${school?.city?.toUpperCase() || 'ALAGOAS'}/AL, ${dateLong.toUpperCase()}
                </div>

                <div class="mt-14 grid grid-cols-2 gap-12 text-center">
                    <div class="border-t border-black pt-2">
                        <p class="font-bold text-[11px]">${directorName}</p>
                        <p class="text-[9px]">CONTRATANTE</p>
                        <p class="text-[8px]">CPF: <strong>${directorCpf}</strong></p>
                    </div>
                    <div class="border-t border-black pt-2">
                        <p class="font-bold text-[11px]">${(contract?.representative_name || supplier?.rep_name || 'REPRESENTANTE LEGAL').toUpperCase()}</p>
                        <p class="text-[9px]">CONTRATADA</p>
                        <p class="text-[8px]">CPF: <strong>${formatCpfDisplay(contract?.representative_cpf || supplier?.rep_cpf, '___.___.___-__')}</strong></p>
                    </div>
                </div>

                <div class="mt-12 grid grid-cols-2 gap-12 text-center mb-6">
                    <div class="border-t border-black pt-2 px-4">
                        <p class="font-bold text-[9px]">${(terms.witness_1_name || 'TESTEMUNHA 01').toUpperCase()}</p>
                        ${terms.witness_1_name ? `<p class="text-[8px] uppercase">TESTEMUNHA 01</p>` : ''}
                        <p class="text-[7px]">CPF: <strong>${formatCpfDisplay(terms.witness_1_cpf, '___.___.___-__')}</strong></p>
                    </div>
                    <div class="border-t border-black pt-2 px-4">
                        <p class="font-bold text-[9px]">${(terms.witness_2_name || 'TESTEMUNHA 02').toUpperCase()}</p>
                        ${terms.witness_2_name ? `<p class="text-[8px] uppercase">TESTEMUNHA 02</p>` : ''}
                        <p class="text-[7px]">CPF: <strong>${formatCpfDisplay(terms.witness_2_cpf, '___.___.___-__')}</strong></p>
                    </div>
                </div>
            </div>

            <div class="mt-8 text-[8px] text-gray-400 text-center border-t pt-1 no-print italic">
                Documento gerado eletronicamente em conformidade com a Lei 14.133/21 pelo sistema BRN Suite Escolas. Hash: ${process.id?.substring(0, 8).toUpperCase() || 'N/A'}
            </div>
        </div>
    </div>
</body>
</html>`;
};

export const generateContratoGasHTML = (process: DocumentProcess) => {
    // Perform thorough contract validation first
    validateContractData(process);

    const { entry, contract, school, program, supplier, directorName: resolvedDirectorName, directorCpf: resolvedDirectorCpf, directorRg: resolvedDirectorRg, directorAddress: resolvedDirectorAddress } = extractDocumentData(process);
    const terms = contract?.terms_json || {};

    const directorName = (resolvedDirectorName || '____________________').toUpperCase();
    const directorCpf = resolvedDirectorCpf || '___.___.___-__';
    const directorRg = resolvedDirectorRg || '___________';
    const directorAddressClause = resolvedDirectorAddress ? `, residente e domiciliado(a) na ${resolvedDirectorAddress.toUpperCase()}` : '';

    const totalValue = contract?.total_value || (Math.abs(entry?.value || 0));
    const formattedTotalValue = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalValue);

    const gasUnitPrice = terms.gas_unit_price;
    const gasQuantity = terms.gas_quantity;

    let objectText = '1.1. Constitui objeto do presente Contrato o fornecimento de GÁS LIQUEFEITO DE PETRÓLEO (GÁS DE COZINHA - P13), para preparação da alimentação escolar da Unidade, conforme proposta da contratada.';
    if (gasUnitPrice && gasQuantity) {
        const formattedUnitPrice = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(gasUnitPrice);
        const qtyInt = Math.floor(gasQuantity);
        const qtyText = `${qtyInt} (${numberToWordsPure(qtyInt)})`;
        const unitPriceText = `${formattedUnitPrice} (${numberToWords(gasUnitPrice)})`;
        objectText = `1.1. Constitui objeto do presente Contrato o fornecimento de GÁS LIQUEFEITO DE PETRÓLEO (GÁS DE COZINHA - P13), sendo a quantidade estimada de <strong>${qtyText} botijões</strong> ao preço unitário de <strong>${unitPriceText}</strong>, totalizando o valor global deste contrato de <strong>${formattedTotalValue} (${numberToWords(totalValue).toUpperCase()})</strong>, para preparação da alimentação escolar da Unidade, conforme proposta da contratada.`;
    }

    const startDateStr = contract?.start_date || (entry?.date ? entry.date : new Date().toISOString().split('T')[0]);
    const endDateStr = contract?.end_date || new Date(new Date(startDateStr).setMonth(new Date(startDateStr).getMonth() + 12)).toISOString().split('T')[0];

    const docDate = new Date(startDateStr + 'T12:00:00');
    const dateLong = docDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
    const startDate = new Date(startDateStr + 'T12:00:00').toLocaleDateString('pt-BR');
    const endDate = new Date(endDateStr + 'T12:00:00').toLocaleDateString('pt-BR');

    const customStyles = `
        body { font-family: 'Inter', sans-serif; background: white; color: black; line-height: 1.5; font-size: 11px; -webkit-print-color-adjust: exact; }
        .print-container { width: 210mm; margin: 0 auto; padding: 1.5cm 2.5cm; min-height: 297mm; }
        .text-justified { text-align: justify; text-justify: inter-word; }
        .text-justified p { margin-bottom: 8px; text-align: justify; text-justify: inter-word; }
        h1 { font-size: 14px; font-weight: 700; text-align: center; text-transform: uppercase; margin-bottom: 20px; }
        .clause { margin-top: 18px; font-weight: 700; text-transform: uppercase; border-bottom: 1px solid black; display: block; margin-bottom: 10px; font-size: 11px; break-after: avoid; page-break-after: avoid; }
        .clause-block { break-inside: avoid; page-break-inside: avoid; margin-bottom: 14px; }
        @media print {
            @page {
                size: A4 portrait;
                margin: 0 !important;
            }
            .print-container { 
                padding: 2.0cm 2.0cm 2.0cm 2.5cm !important; 
                width: 100% !important; 
                margin: 0 !important; 
                box-shadow: none !important;
                border: none !important;
                box-sizing: border-box !important;
            }
        }
        .header-box { border-bottom: 1.5px solid black; padding-bottom: 10px; margin-bottom: 20px; text-align: center; }
    `;

    return `<!DOCTYPE html>
<html lang="pt-BR">
${getDocumentBaseCSS(customStyles)}
<body>
    <div class="print-container">
        <div class="header-box">
            <p class="font-bold text-[10px] m-0">ESTADO DE ALAGOAS</p>
            <p class="font-bold text-[10px] m-0">SECRETARIA DE ESTADO DA EDUCAÇÃO</p>
            <p class="font-bold text-[10px] m-0">7ª GERÊNCIA ESPECIAL DE EDUCAÇÃO - GEE</p>
            <p class="font-black text-[12px] mt-1">${(school?.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school?.name || 'UNIDADE EXECUTORA'}`).toUpperCase()}</p>
        </div>

        <h1>CONTRATO DE FORNECIMENTO CONTÍNUO DE PRODUTOS Nº ${contract?.contract_number || '___/2025'}</h1>

        <div class="text-justified">
            <p>Pelo presente instrumento o <strong>${(school?.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school?.name || ''}`).toUpperCase()}</strong>, estabelecido na ${school?.address || '____________________'}${school?.city ? `, no município de ${school.city}` : ''}${school?.uf ? ` - ${school.uf}` : ''}${school?.cep ? `, CEP: ${school.cep}` : ''}, inscrito no CNPJ sob o nº <strong>${formatCNPJ(school?.cnpj)}</strong>, neste ato representado por seu Presidente, o(a) Sr(a). <strong>${directorName}</strong>, portador(a) do RG nº <strong>${directorRg}</strong> e CPF nº <strong>${directorCpf}</strong>${directorAddressClause}, doravante denominado simplesmente <strong>CONTRATANTE</strong>.</p>
            
            <p>E, de outro lado, a empresa <strong>${supplier?.name?.toUpperCase() || '____________________'}</strong>, inscrita no CNPJ sob o nº <strong>${formatCNPJ(supplier?.cnpj)}</strong>, com sede estabelecida na ${supplier?.address?.toUpperCase() || '____________________'}${supplier?.city ? `, no município de ${supplier.city.toUpperCase()}` : ''}${supplier?.uf ? ` - ${supplier.uf.toUpperCase()}` : ''}${supplier?.cep ? `, CEP: ${supplier.cep}` : ''}, neste ato representada por <strong>${contract?.representative_name || supplier?.rep_name || '____________________'}</strong>, portador(a) do RG nº <strong>${formatRgDisplay(contract?.representative_rg || supplier?.rep_rg, '___________')}</strong> e CPF nº <strong>${formatCpfDisplay(contract?.representative_cpf || supplier?.rep_cpf, '___________')}</strong>, doravante denominada simplesmente <strong>CONTRATADA</strong>.</p>

            <p>Celebram o presente Contrato sob a égide da <strong>Lei Federal nº 14.133/2021</strong>, mediante as cláusulas seguintes:</p>

            <div class="clause-block">
                <div class="clause">CLÁUSULA PRIMEIRA – DO OBJETO</div>
                <p>${objectText}</p>
                <p>1.2. A entrega deverá ocorrer no prazo máximo de 24 horas contadas da solicitação da CONTRATANTE.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA SEGUNDA – DO VALOR</div>
                <p>2.1. O valor global estimado do presente Contrato é de <strong>${formattedTotalValue}</strong> (${numberToWords(totalValue).toUpperCase()}).</p>
                <p>2.2. O valor global previsto neste contrato possui caráter estimativo, não obrigando o CONTRATANTE à aquisição da totalidade dos quantitativos previstos, sendo o pagamento limitado aos produtos efetivamente solicitados, entregues, atestados e recebidos.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA TERCEIRA – DA VIGÊNCIA</div>
                <p>3.1. O presente Contrato terá vigência de <strong>12 (doze) meses</strong>, iniciando-se em <strong>${startDate}</strong> e encerrando-se em <strong>${endDate}</strong>, produzindo seus efeitos a partir da data de sua assinatura.</p>
                <p>3.2. Durante o período de vigência, a CONTRATADA compromete-se a fornecer os produtos objeto deste contrato sempre que solicitados pelo CONTRATANTE, observadas as condições, quantidades estimadas e demais disposições contratuais.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA QUARTA – DA PRORROGAÇÃO DA VIGÊNCIA</div>
                <p>4.1. A vigência deste contrato poderá ser prorrogada, mediante interesse das partes, desde que haja justificativa formal do Conselho Escolar, disponibilidade orçamentária, manutenção da vantajosidade da contratação e celebração de Termo Aditivo antes do término de sua vigência.</p>
                <p>4.2. A prorrogação dependerá da comprovação de que a CONTRATADA permanece atendendo às condições de regularidade fiscal, trabalhista, cadastral e demais condições de habilitação exigidas na contratação.</p>
                <p>4.3. A prorrogação não implicará alteração automática dos valores contratados, ficando eventual reajuste condicionado ao disposto na cláusula específica de reajuste de preços.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA QUINTA – DAS ORDENS DE FORNECIMENTO</div>
                <p>5.1. O fornecimento dos produtos objeto deste contrato ocorrerá de forma parcelada, conforme a necessidade do CONTRATANTE, mediante solicitação formal emitida pelo Conselho Escolar durante a vigência contratual.</p>
                <p>5.2. Cada entrega deverá ser acompanhada da respectiva Nota Fiscal e será objeto de conferência quanto às quantidades, especificações e condições dos produtos, sendo o recebimento atestado pelo fiscal do contrato.</p>
                <p>5.3. A emissão da Nota Fiscal deverá corresponder exclusivamente aos produtos efetivamente fornecidos e recebidos pelo CONTRATANTE.</p>
                <p>5.4. A ausência de solicitação formal pelo CONTRATANTE não gera obrigação de fornecimento nem direito à cobrança de quantidades estimadas e não demandadas durante a vigência do contrato.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA SEXTA – DA FORMA DE PAGAMENTO</div>
                <p>6.1. O pagamento será processado mensalmente, no prazo de até 05 (cinco) dias úteis após o recebimento definitivo do objeto, devidamente atestado pelo fiscal do contrato, caracterizando a liquidação da despesa, condicionado à apresentação da Nota Fiscal acompanhada obrigatoriamente das seguintes Certidões de Regularidade Fiscal e Trabalhista, em plena validade:</p>
                <ul class="list-contract" style="margin-left: 20px; list-style-type: decimal;">
                    <li>Certidão de Regularidade perante a Fazenda Pública Federal;</li>
                    <li>Certidão de Regularidade perante a Fazenda Pública Estadual;</li>
                    <li>Certidão de Regularidade perante a Fazenda Pública Municipal;</li>
                    <li>Certificado de Regularidade do FGTS (CRF);</li>
                    <li>Certidão Negativa de Débitos Trabalhistas (CNDT);</li>
                    <li>Comprovante de Inscrição e de Situação Cadastral (CNPJ) atualizado, comprovando a manutenção das condições de habilitação.</li>
                </ul>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA SÉTIMA – DA FONTE DE RECURSOS</div>
                <p>7.1. As despesas decorrentes deste Contrato correrão à conta de recurso repassado pelo programa <strong>${(program?.name || (entry as any)?.program || (process as any).contract?.programs?.name || 'PDDE').toUpperCase()} - ${((entry as any)?.rubrics?.name || (process as any).contract?.rubrics?.name || (entry as any)?.rubric || 'QUALIDADE').toUpperCase()}</strong>.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA OITAVA – DO REAJUSTE DOS PREÇOS</div>
                <p>8.1. Os preços contratados permanecerão fixos e irreajustáveis durante os primeiros <strong>12 (doze) meses</strong> de vigência deste contrato, contados da data de sua assinatura.</p>
                <p>8.2. Após o período de 12 (doze) meses, caso haja interesse das partes na continuidade da contratação, os valores poderão ser reajustados mediante termo aditivo, utilizando-se como índice oficial o <strong>Índice Nacional de Preços ao Consumidor Amplo – IPCA</strong>, divulgado pelo Instituto Brasileiro de Geografia e Estatística – IBGE, ou outro índice oficial que venha a substituí-lo.</p>
                <p>8.3. O reajuste somente poderá ocorrer mediante solicitação formal da CONTRATADA, acompanhada da memória de cálculo correspondente, e dependerá de análise e aprovação do CONTRATANTE, observada a disponibilidade orçamentária e a legislação vigente.</p>
                <p>8.4. A ausência de solicitação de reajuste não implicará direito à retroatividade, passando o novo valor a produzir efeitos somente após a formalização do respectivo termo aditivo.</p>
                <p>8.5. Na hipótese de extinção do índice adotado, será utilizado outro índice oficial que melhor reflita a variação dos custos do objeto contratado, mediante acordo entre as partes e observância da legislação aplicável.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA NONA – DA FISCALIZAÇÃO DO CONTRATO</div>
                <p>9.1. A execução do presente contrato será acompanhada e fiscalizada pelo <strong>Conselho Escolar</strong>, por intermédio do Presidente do Conselho Escolar ou outro membro formalmente designado por deliberação do Conselho Escolar, competindo-lhe verificar o fiel cumprimento das obrigações assumidas pela CONTRATADA.</p>
                <p>9.2. Compete ao fiscal do contrato:</p>
                <ul class="list-contract" style="margin-left: 20px; list-style-type: none;">
                    <li>I – acompanhar a execução do fornecimento;</li>
                    <li>II – verificar se os produtos entregues estão em conformidade com as especificações contratadas;</li>
                    <li>III – conferir as quantidades fornecidas e os respectivos documentos fiscais;</li>
                    <li>IV – atestar o recebimento dos produtos após a verificação de sua conformidade;</li>
                    <li>V – comunicar imediatamente à CONTRATADA qualquer irregularidade constatada, fixando prazo para sua regularização, quando cabível;</li>
                    <li>VI – solicitar esclarecimentos e documentos complementares sempre que necessários à correta execução do contrato;</li>
                    <li>VII – encaminhar a documentação necessária para liquidação e pagamento somente após o regular recebimento do objeto contratado.</li>
                </ul>
                <p>9.3. A fiscalização exercida pelo CONTRATANTE não exclui nem reduz a responsabilidade da CONTRATADA pela perfeita execução do contrato, permanecendo esta integralmente responsável pelos produtos fornecidos, inclusive por vícios, defeitos, falhas de qualidade ou quaisquer prejuízos decorrentes de sua atuação.</p>
                <p>9.4. A constatação de irregularidades durante a execução contratual poderá ensejar a aplicação das penalidades previstas neste contrato e na legislação vigente, assegurados o contraditório e a ampla defesa.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA DÉCIMA – DAS ALTERAÇÕES CONTRATUAIS</div>
                <p>10.1. O presente contrato poderá ser alterado, mediante acordo entre as partes e formalização por meio de Termo Aditivo, sempre que houver necessidade devidamente justificada e desde que observadas as disposições da Lei Federal nº 14.133, de 1º de abril de 2021, bem como a disponibilidade dos recursos financeiros do programa que custeia a despesa.</p>
                <p>10.2. As alterações poderão ocorrer para adequação das condições de execução, quantitativos, especificações técnicas ou demais aspectos necessários ao fiel cumprimento do objeto contratado, desde que não descaracterizem sua finalidade nem impliquem desvio do objeto originalmente contratado.</p>
                <p>10.3. Toda alteração deverá ser previamente autorizada pelo Conselho Escolar, devidamente registrada em ata, quando exigida pelas normas do Conselho Escolar, e formalizada mediante Termo Aditivo assinado pelas partes antes de sua execução.</p>
                <p>10.4. Nenhuma alteração contratual produzirá efeitos sem a formalização do respectivo Termo Aditivo, ressalvadas as hipóteses expressamente admitidas pela legislação vigente.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA DÉCIMA PRIMEIRA – DAS PENALIDADES</div>
                <p>11.1. Pelo atraso injustificado na entrega, a CONTRATANTE poderá aplicar multa de 0,5% ao dia sobre o valor da parcela, limitada a 10%, sem prejuízo de outras sanções da <strong>Lei 14.133/2021</strong>.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA DÉCIMA SEGUNDA – DA RESCISÃO CONTRATUAL</div>
                <p>12.1. O presente contrato poderá ser rescindido por qualquer das partes, mediante comunicação formal e escrita, observadas as disposições da Lei Federal nº 14.133, de 1º de abril de 2021, sem prejuízo das obrigações já assumidas até a data da rescisão.</p>
                <p>12.2. Constituem motivos para rescisão contratual, dentre outros previstos na legislação vigente:</p>
                <ul class="list-contract" style="margin-left: 20px; list-style-type: none;">
                    <li>I – o descumprimento total ou parcial das cláusulas contratuais;</li>
                    <li>II – o atraso injustificado e reiterado na entrega dos produtos contratados;</li>
                    <li>III – a perda das condições de habilitação, regularidade fiscal, trabalhista ou cadastral da CONTRATADA;</li>
                    <li>IV – a prática de atos que comprometam a execução regular do contrato;</li>
                    <li>V – razões de interesse público devidamente justificadas pelo CONTRATANTE;</li>
                    <li>VI – ocorrência de caso fortuito ou força maior que impossibilite a continuidade da execução contratual.</li>
                </ul>
                <p>12.3. A rescisão será formalizada por Termo de Rescisão, assegurados à CONTRATADA o contraditório e a ampla defesa, quando aplicáveis.</p>
                <p>12.4. A rescisão não eximirá a CONTRATADA da responsabilidade pelas obrigações assumidas até a data de sua efetivação, nem prejudicará a aplicação das penalidades cabíveis.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA DÉCIMA TERCEIRA – DAS COMUNICAÇÕES ENTRE AS PARTES</div>
                <p>13.1. Todas as comunicações relacionadas à execução deste contrato deverão ser realizadas por escrito, mediante protocolo, correspondência eletrônica (e-mail), aplicativo oficial de mensagens previamente aceito pelas partes ou outro meio que permita comprovar seu recebimento.</p>
                <p>13.2. Consideram-se válidas as comunicações encaminhadas aos endereços físicos ou eletrônicos informados pelas partes neste contrato, cabendo a cada uma delas comunicar imediatamente eventual alteração de seus dados de contato.</p>
                <p>13.3. As solicitações de fornecimento, notificações, advertências, pedidos de esclarecimento e demais atos relacionados à execução contratual poderão ser realizados pelos meios previstos nesta cláusula, preservando-se os respectivos registros.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA DÉCIMA QUARTA – DOS CASOS FORTUITOS E DE FORÇA MAIOR</div>
                <p>14.1. Nenhuma das partes será responsabilizada pelo descumprimento de obrigações decorrentes de caso fortuito ou força maior, assim considerados os eventos imprevisíveis ou inevitáveis que impeçam, total ou parcialmente, a execução deste contrato, nos termos da legislação civil vigente.</p>
                <p>14.2. A parte que for afetada por caso fortuito ou força maior deverá comunicar imediatamente a outra parte, apresentando justificativa e documentação comprobatória, sempre que possível.</p>
                <p>14.3. Persistindo o impedimento por período que inviabilize a continuidade da execução contratual, as partes poderão, de comum acordo, promover a suspensão temporária da execução ou a rescisão do contrato, mediante formalização por escrito.</p>
            </div>

            <div class="clause-block" style="break-inside: avoid;">
                <div class="clause">CLÁUSULA DÉCIMA QUINTA – DO FORO</div>
                <p>15.1. As partes elegem o <strong>Foro da Comarca de ${(contract?.terms_json?.foro_city || getForoByCity(school?.city)).toUpperCase()}, Estado de Alagoas</strong>, para dirimir quaisquer dúvidas, controvérsias ou litígios oriundos da interpretação, execução, cumprimento ou rescisão deste Contrato, com renúncia expressa a qualquer outro foro, por mais privilegiado que seja ou venha a ser.</p>
                <p>15.2. Antes do ajuizamento de qualquer medida judicial, as partes comprometem-se a envidar esforços para solucionar administrativamente eventuais divergências decorrentes da execução deste Contrato, mediante diálogo e formalização das tratativas, sempre que possível.</p>

                <div class="mt-6 text-center font-bold">
                    ${school?.city?.toUpperCase() || 'ALAGOAS'}/AL, ${dateLong.toUpperCase()}
                </div>

                <div class="mt-14 grid grid-cols-2 gap-12 text-center">
                    <div class="border-t border-black pt-2">
                        <p class="font-bold text-[11px]">${directorName}</p>
                        <p class="text-[9px]">CONTRATANTE</p>
                        <p class="text-[8px]">CPF: ${directorCpf}</p>
                    </div>
                    <div class="border-t border-black pt-2">
                        <p class="font-bold text-[11px]">${(contract?.representative_name || supplier?.rep_name || 'REPRESENTANTE LEGAL').toUpperCase()}</p>
                        <p class="text-[9px]">CONTRATADA</p>
                        <p class="text-[8px]">CPF: ${formatCpfDisplay(contract?.representative_cpf || supplier?.rep_cpf, '___.___.___-__')}</p>
                    </div>
                </div>

                <div class="mt-12 grid grid-cols-2 gap-12 text-center mb-6">
                    <div class="border-t border-black pt-2 px-4">
                        <p class="font-bold text-[9px]">${(terms.witness_1_name || 'TESTEMUNHA 01').toUpperCase()}</p>
                        ${terms.witness_1_name ? `<p class="text-[8px] uppercase">TESTEMUNHA 01</p>` : ''}
                        <p class="text-[7px]">CPF: <strong>${formatCpfDisplay(terms.witness_1_cpf, '___.___.___-__')}</strong></p>
                    </div>
                    <div class="border-t border-black pt-2 px-4">
                        <p class="font-bold text-[9px]">${(terms.witness_2_name || 'TESTEMUNHA 02').toUpperCase()}</p>
                        ${terms.witness_2_name ? `<p class="text-[8px] uppercase">TESTEMUNHA 02</p>` : ''}
                        <p class="text-[7px]">CPF: <strong>${formatCpfDisplay(terms.witness_2_cpf, '___.___.___-__')}</strong></p>
                    </div>
                </div>
            </div>

            <div class="mt-8 text-[8px] text-gray-400 text-center border-t pt-1 no-print italic">
                Documento gerado eletronicamente em conformidade com a Lei 14.133/21 pelo sistema BRN Suite Escolas. Hash: ${process.id?.substring(0, 8).toUpperCase() || 'N/A'}
            </div>
        </div>
    </div>
</body>
</html>`;
};

export const generateAditivoHTML = (process: DocumentProcess) => {
    const { contract, school, supplier, directorName: resolvedDirectorName, directorCpf: resolvedDirectorCpf, directorRg: resolvedDirectorRg, directorAddress: resolvedDirectorAddress } = extractDocumentData(process);
    const terms = contract?.terms_json || {};

    const directorName = (resolvedDirectorName || '____________________').toUpperCase();
    const directorCpf = resolvedDirectorCpf || '___.___.___-__';
    const directorRg = resolvedDirectorRg || '___________';
    const directorAddress = (resolvedDirectorAddress || 'ENDEREÇO NÃO INFORMADO').toUpperCase();

    const docDate = contract?.start_date ? new Date(contract.start_date + 'T12:00:00') : new Date();
    const dateLong = docDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

    const contractNumber = (process as any).contract?.contract_number || '___/2025';
    const startDate = (process as any).contract?.start_date ? new Date((process as any).contract.start_date + 'T12:00:00').toLocaleDateString('pt-BR') : '___/___/_____';
    const endDate = (process as any).contract?.end_date ? new Date((process as any).contract.end_date + 'T12:00:00').toLocaleDateString('pt-BR') : '___/___/_____';
    const monthlyValue = (process as any).monthly_value || (process as any).contract?.monthly_value || 0;

    const parentContract = (process as any).parent_contract || (process as any).contract?.parent_contract;
    const originalContractNumber = terms.parent_contract_number 
        || parentContract?.contract_number 
        || contractNumber.replace(/\/ADITIVO.*$/i, '');
    const originalStartDate = terms.parent_start_date 
        ? new Date(terms.parent_start_date + 'T12:00:00').toLocaleDateString('pt-BR')
        : parentContract?.start_date
            ? new Date(parentContract.start_date + 'T12:00:00').toLocaleDateString('pt-BR')
            : startDate;

    let durationMonths = terms.duration_months;
    if (!durationMonths && contract?.start_date && contract?.end_date) {
        const s = new Date(contract.start_date + 'T12:00:00');
        const e = new Date(contract.end_date + 'T12:00:00');
        const yearsDiff = e.getFullYear() - s.getFullYear();
        const monthsDiff = e.getMonth() - s.getMonth();
        const daysDiff = (e.getDate() - s.getDate()) / 30;
        durationMonths = Math.max(1, Math.round(yearsDiff * 12 + monthsDiff + daysDiff));
    }
    durationMonths = durationMonths || 12;
    const durationDisplay = `${durationMonths} (${numberToWordsPure(durationMonths)}) ${durationMonths === 1 ? 'mês' : 'meses'}`;

    const formattedTotalValue = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format((process as any).contract?.total_value || 0);
    const customStyles = `
        body { 
            line-height: 1.5; 
            font-size: 11px; 
            -webkit-print-color-adjust: exact;
        }
        .print-container { width: 210mm; margin: 0 auto; padding: 1.5cm 2.5cm; min-height: 297mm; }
        .text-justified p { margin-bottom: 8px; text-align: justify; text-justify: inter-word; }
        h1 { text-transform: uppercase; font-weight: 700; text-align: center; font-size: 16px; margin-bottom: 30px; }
        .clause { font-weight: 700; text-transform: uppercase; margin-top: 18px; margin-bottom: 10px; text-decoration: underline; break-after: avoid; page-break-after: avoid; }
        .clause-block { break-inside: avoid; page-break-inside: avoid; margin-bottom: 14px; }
        @media print {
            @page {
                size: A4 portrait;
                margin: 0 !important;
            }
            .print-container { 
                padding: 2.0cm 2.0cm 2.0cm 2.5cm !important; 
                width: 100% !important; 
                margin: 0 !important; 
                box-shadow: none !important;
                border: none !important;
                box-sizing: border-box !important;
            }
        }
    `;

    return `<!DOCTYPE html>
<html lang="pt-BR">
${getDocumentBaseCSS(customStyles)}
<body>
    <div class="print-container">
        <h1>TERMO ADITIVO DE PRORROGAÇÃO E REAJUSTE DE CONTRATO</h1>

        <div class="text-justified">
            <p>Pelo presente instrumento particular, de um lado a <strong>${(school?.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school?.name || 'UNIDADE EXECUTORA'}`).toUpperCase()}</strong>, inscrita no CNPJ sob o nº <strong>${school?.cnpj || '___.___.___/____-__'}</strong>, com sede na ${school?.address || 'ENDEREÇO NÃO CADASTRADO'}${school?.city ? `, no município de ${school.city}` : ''}${school?.uf ? ` - ${school.uf}` : ''}${school?.cep ? `, CEP: ${school.cep}` : ''}, doravante denominada <strong>CONTRATANTE</strong>, representada neste ato por seu Presidente, o(a) Sr(a). <strong>${directorName}</strong>, portador(a) do RG nº <strong>${directorRg}</strong> e CPF nº <strong>${directorCpf}</strong>, residente e domiciliado(a) na ${directorAddress}.</p>

            <p class="mt-4">E de outro lado, a empresa <strong>${supplier?.name?.toUpperCase() || 'RAZÃO SOCIAL DO FORNECEDOR'}</strong>, inscrita no CNPJ sob o nº <strong>${supplier?.cnpj || '___.___.___/____-__'}</strong>, com sede na ${supplier?.address || 'ENDEREÇO DO FORNECEDOR'}${supplier?.city ? `, no município de ${supplier.city}` : ''}${supplier?.uf ? ` - ${supplier.uf}` : ''}${supplier?.cep ? `, CEP: ${supplier.cep}` : ''}, doravante denominada <strong>CONTRATADA</strong>, neste ato representada por <strong>${(process as any).contract?.representative_name || supplier?.rep_name || '____________________'}</strong>, portador(a) do RG nº <strong>${formatRgDisplay((process as any).contract?.representative_rg || supplier?.rep_rg, '___________')}</strong> e CPF nº <strong>${formatCpfDisplay((process as any).contract?.representative_cpf || supplier?.rep_cpf, '___________')}</strong>, residente e domiciliado(a) na ${(process as any).contract?.representative_address || supplier?.rep_address?.toUpperCase() || '____________________'}.</p>

            <p class="mt-6">As partes acima qualificadas resolvem, de mútuo acordo, aditar o <strong>Contrato nº ${originalContractNumber}</strong>, originalmente firmado em <strong>${originalStartDate}</strong>, mediante as seguintes cláusulas e condições:</p>

            <div class="clause-block">
                <div class="clause">CLÁUSULA PRIMEIRA – DO OBJETO</div>
                <p>O presente Termo Aditivo tem por objeto a prorrogação do prazo de vigência e o reajuste do valor mensal para a continuidade da prestação de serviços de <strong>${(process as any).contract?.category || 'SERVIÇOS RECORRENTES'}</strong>, conforme necessidade da Unidade Escolar.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA SEGUNDA – DA PRORROGAÇÃO</div>
                <p>Fica prorrogado o prazo de vigência do contrato original por mais <strong>${durationDisplay}</strong>, iniciando-se em <strong>${startDate}</strong> e finalizando em <strong>${endDate}</strong>, ou até que ocorra nova pactuação ou rescisão.</p>
            </div>

            <div class="clause-block">
                <div class="clause">CLÁUSULA TERCEIRA – DO VALOR E REAJUSTE</div>
                <p>Em virtude da prorrogação e aplicação de reajuste anual pactuado nas cláusulas do contrato original, o valor mensal passa a ser de <strong>${formatCurrency(monthlyValue)}</strong> (${numberToWords(monthlyValue)}), mantendo-se as dotações orçamentárias provenientes do programa <strong>${((process as any).contract?.programs?.name || 'PDDE QUALIDADE').toUpperCase()} - ${(((process as any).contract?.rubrics?.name || (process as any).contract?.rubric) || 'CUSTEIO').toUpperCase()}</strong>.</p>
            </div>

            <div class="clause-block" style="break-inside: avoid;">
                <div class="clause">CLÁUSULA QUARTA – DA RATIFICAÇÃO</div>
                <p>Ficam ratificadas todas as demais cláusulas e condições do contrato original que não foram alteradas pelo presente termo aditivo, elegendo-se o Foro da Comarca de <strong>${((process as any).contract?.terms_json?.foro_city || getForoByCity(school?.city)).toUpperCase()}/AL</strong> para dirimir quaisquer dúvidas.</p>

                <div class="mt-8 text-center font-bold">
                    ${school?.city?.toUpperCase() || 'ALAGOAS'}/AL, ${dateLong.toUpperCase()}
                </div>

                <div class="mt-14 grid grid-cols-2 gap-12 text-center">
                    <div class="border-t border-black pt-2">
                        <p class="font-bold text-[11px]">${directorName}</p>
                        <p class="text-[9px]">CONTRATANTE</p>
                        <p class="text-[8px]">CPF: ${directorCpf}</p>
                        <p class="text-[8px]">RG: ${directorRg}</p>
                    </div>
                    <div class="border-t border-black pt-2">
                        <p class="font-bold text-[11px]">${(contract?.representative_name || supplier?.rep_name || 'REPRESENTANTE LEGAL').toUpperCase()}</p>
                        <p class="text-[9px]">CONTRATADA</p>
                        <p class="text-[8px]">CPF: ${formatCpfDisplay(contract?.representative_cpf || supplier?.rep_cpf, '___.___.___-__')}</p>
                        <p class="text-[8px]">RG: ${formatRgDisplay(contract?.representative_rg || supplier?.rep_rg, '___________')}</p>
                    </div>
                </div>

                <div class="mt-12 grid grid-cols-2 gap-12 text-center mb-10">
                    <div>
                        <div class="border-t border-black pt-2">
                            <p class="font-bold text-[9px]">${(process as any).contract?.terms_json?.witness_1_name ? (process as any).contract.terms_json.witness_1_name.toUpperCase() : 'TESTEMUNHA 01'}</p>
                            ${(process as any).contract?.terms_json?.witness_1_name ? `<p class="text-[8px] uppercase">TESTEMUNHA 01</p>` : ''}
                            <p class="text-[7px]">CPF: ${formatCpfDisplay((process as any).contract?.terms_json?.witness_1_cpf, '___.___.___-__')}</p>
                            <p class="text-[7px]">RG: ${formatRgDisplay((process as any).contract?.terms_json?.witness_1_rg, '___________')}</p>
                        </div>
                    </div>
                    <div>
                        <div class="border-t border-black pt-2">
                            <p class="font-bold text-[9px]">${(process as any).contract?.terms_json?.witness_2_name ? (process as any).contract.terms_json.witness_2_name.toUpperCase() : 'TESTEMUNHA 02'}</p>
                            ${(process as any).contract?.terms_json?.witness_2_name ? `<p class="text-[8px] uppercase">TESTEMUNHA 02</p>` : ''}
                            <p class="text-[7px]">CPF: ${formatCpfDisplay((process as any).contract?.terms_json?.witness_2_cpf, '___.___.___-__')}</p>
                            <p class="text-[7px]">RG: ${formatRgDisplay((process as any).contract?.terms_json?.witness_2_rg, '___________')}</p>
                        </div>
                    </div>
                </div>
            </div>
    </div>
</body>
</html>`;
};

export const generateAllDocumentsHTML = (process: DocumentProcess, options?: OrderTemplateOptions) => {
    const { allQuotes, entry } = extractDocumentData(process);
    const isChamadaPublica = isChamadaPublicaEntry(entry, process);

    const extractBody = (html: string) => {
        const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
        return bodyMatch ? bodyMatch[1] : html;
    };

    const ordem = extractBody(generateOrdemHTML(process, options));
    const recibo = extractBody(generateReciboHTML(process));

    const bodySections: string[] = [];
    if (isChamadaPublica) {
        bodySections.push(`<div class="doc-ordem">${ordem}</div>`);
        bodySections.push(`<div class="doc-recibo">${recibo}</div>`);
    } else {
        const ata = extractBody(generateAtaHTML(process));
        const consolidacao = extractBody(generateConsolidacaoHTML(process));
        bodySections.push(`<div class="doc-ata">${ata}</div>`);
        bodySections.push(`<div class="doc-ordem">${ordem}</div>`);
        bodySections.push(`<div class="doc-consolidacao">${consolidacao}</div>`);
        bodySections.push(`<div class="doc-recibo">${recibo}</div>`);

        const quoteCount = Math.min(allQuotes.length, 3);
        for (let i = 0; i < quoteCount; i++) {
            const breakClass = i > 0 ? ' break-before-page' : '';
            bodySections.push(`<div class="doc-cotacao${breakClass}">${extractBody(generateCotacaoHTML(process, i))}</div>`);
        }
    }

    const globalCSS = `
    @page { size: A4 portrait; margin: 0; }
    @page ata_page { size: A4 portrait; margin: 0; }
    @page landscape_page { size: 297mm 210mm; margin: 0; }

    @media print {
        body { padding: 0 !important; margin: 0 !important; }
        .break-before-page { break-before: page; page-break-before: always; }
        .doc-ata, .doc-recibo {
            padding: 2cm 2.2cm !important;
            margin: 0 !important;
            max-width: none !important;
            width: 100% !important;
            border: none !important;
        }
        .doc-ordem, .doc-cotacao {
            padding: 1.4cm 1cm !important;
            margin: 0 !important;
            max-width: none !important;
            width: 100% !important;
            border: none !important;
        }
        .doc-consolidacao {
            page: landscape_page;
            width: 297mm !important;
            max-width: none !important;
            padding: 1.2cm 1.5cm !important;
            margin: 0 !important;
            border: none !important;
        }
        .doc-ata .print-container,
        .doc-recibo .print-container {
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
            max-width: none !important;
            min-height: 0 !important;
            border: none !important;
            box-shadow: none !important;
        }
    }

    * { box-sizing: border-box; }
    table { width: 100%; border-collapse: collapse; margin-bottom: -1px; table-layout: fixed; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th, td { border: 1.5px solid black; padding: 3px 6px; word-wrap: break-word; overflow: hidden; }
    .bg-gray { background-color: #f3f3f3; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .uppercase { text-transform: uppercase; }
    .font-bold { font-weight: bold; }

    /* Ata */
    .doc-ata { page: ata_page; padding: 2cm 2.2cm; font-size: 13px; width: 100%; max-width: 210mm; margin: 0 auto; box-sizing: border-box; }
    .doc-ata .print-container { padding: 0; margin: 0; width: 100%; min-height: 0; }
    .doc-ata .text-justified { text-align: justify; text-justify: inter-word; line-height: 1.65; }

    /* Ordem */
    .doc-ordem { padding: 1.4cm 1cm; font-size: 10px; width: 100%; max-width: 210mm; margin: 0 auto; box-sizing: border-box; }
    .doc-ordem th, .doc-ordem td { height: 18px; }

    /* Consolidacao - native A4 landscape with 267mm printable width (297mm - 30mm margins) and auto table layout */
    .doc-consolidacao { page: landscape_page; width: 100%; max-width: 297mm; margin: 0 auto; padding: 1.5cm; font-size: 7.5px; box-sizing: border-box; }
    .doc-consolidacao table { margin-bottom: 3px; table-layout: auto !important; width: 100%; }
    .doc-consolidacao th, .doc-consolidacao td { padding: 2px 4px; overflow: visible; }
    .doc-consolidacao .bloco-title { background: #eee; font-weight: bold; padding: 3px 5px; border: 1.5px solid black; border-bottom: none; }

    /* Recibo */
    .doc-recibo { page: ata_page; padding: 2cm 2.2cm; width: 100%; max-width: 210mm; margin: 0 auto; box-sizing: border-box; }
    .doc-recibo .print-container { padding: 0; width: 100%; margin: 0 auto; box-sizing: border-box; border: none; min-height: 0; }
    .doc-recibo .text-justified { text-align: justify; text-justify: inter-word; line-height: 1.8; }

    /* Cotacao */
    .doc-cotacao { padding: 1.4cm 1cm; font-size: 9px; width: 100%; max-width: 210mm; margin: 0 auto; box-sizing: border-box; }
    .doc-cotacao th, .doc-cotacao td { border-width: 1px; padding: 3px 6px; height: 18px; }
    `;

    return `<!DOCTYPE html>
<html lang="pt-BR">
${getDocumentBaseCSS(globalCSS, false, '1.4cm 1cm', true)}
<body class="bg-white text-black">
    ${bodySections.join('\n    ')}
</body>
</html>`;
};

export const generateAllContractDocumentsHTML = (process: DocumentProcess, options?: OrderTemplateOptions) => {
    const { allQuotes, contract } = extractDocumentData(process);

    const extractBody = (html: string) => {
        const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
        return bodyMatch ? bodyMatch[1] : html;
    };

    const sections: string[] = [];

    // 1. Cotações (1, 2 e 3) - default portrait @page; only break between consecutive quotes
    const quoteCount = Math.min(allQuotes.length, 3);
    for (let i = 0; i < quoteCount; i++) {
        const breakClass = i > 0 ? ' break-before-page' : '';
        sections.push(`<div class="doc-cotacao${breakClass}">${extractBody(generateCotacaoHTML(process, i))}</div>`);
    }

    // 2. Ata da Assembleia - named ata_page automatically starts a fresh page (single A4 page)
    sections.push(`<div class="doc-ata">${extractBody(generateAtaHTML(process))}</div>`);

    // 3. Consolidação - named landscape_page automatically starts a fresh landscape page with 1.5cm margins
    sections.push(`<div class="doc-consolidacao">${extractBody(generateConsolidacaoHTML(process))}</div>`);

    // 4. Ordem de Compra - returns to default portrait @page (automatically starts a fresh page)
    sections.push(`<div class="doc-ordem">${extractBody(generateOrdemHTML(process, options))}</div>`);

    // 5. Contrato (Aditivo / Gás / Serviço) - named contract_page automatically starts a fresh page (no blank page!)
    let contractHtml = '';
    if (contract?.terms_json?.is_aditivo) {
        contractHtml = generateAditivoHTML(process);
    } else if (contract?.category === 'GÁS') {
        contractHtml = generateContratoGasHTML(process);
    } else {
        contractHtml = generateContratoServicoHTML(process);
    }
    sections.push(`<div class="doc-contrato">${extractBody(contractHtml)}</div>`);

    const isAditivo = Boolean(contract?.terms_json?.is_aditivo);

    const globalCSS = `
    @page { size: A4 portrait; margin: 0; }
    @page ata_page { size: A4 portrait; margin: 0; }
    @page landscape_page { size: 297mm 210mm; margin: 0; }
    @page contract_page { size: A4 portrait; margin: 0; }

    @media print {
        body { padding: 0 !important; margin: 0 !important; }
        .break-before-page { break-before: page; page-break-before: always; }
        .doc-cotacao, .doc-ordem {
            padding: 1.4cm 1cm !important;
            margin: 0 !important;
            max-width: none !important;
            width: 100% !important;
            border: none !important;
        }
        .doc-ata {
            padding: 2cm 2.2cm !important;
            margin: 0 !important;
            max-width: none !important;
            width: 100% !important;
            border: none !important;
        }
        .doc-contrato {
            padding: 2.0cm 2.0cm 2.0cm 2.5cm !important;
            margin: 0 !important;
            max-width: none !important;
            width: 100% !important;
            border: none !important;
        }
        .doc-consolidacao {
            page: landscape_page;
            width: 297mm !important;
            max-width: none !important;
            padding: 1.2cm 1.5cm !important;
            margin: 0 !important;
            border: none !important;
        }
        .doc-ata .print-container,
        .doc-contrato .print-container {
            padding: 0 !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            min-height: 0 !important;
            box-shadow: none !important;
            border: none !important;
        }
    }

    * { box-sizing: border-box; }
    .doc-ata table, .doc-ordem table, .doc-consolidacao table, .doc-cotacao table {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: -1px;
        table-layout: fixed;
    }
    .doc-ata thead, .doc-ordem thead, .doc-consolidacao thead, .doc-cotacao thead {
        display: table-header-group;
    }
    .doc-ata tr, .doc-ordem tr, .doc-consolidacao tr, .doc-cotacao tr {
        break-inside: avoid;
        page-break-inside: avoid;
    }
    .doc-ata th, .doc-ata td,
    .doc-ordem th, .doc-ordem td,
    .doc-consolidacao th, .doc-consolidacao td,
    .doc-cotacao th, .doc-cotacao td {
        border: 1.5px solid black;
        padding: 3px 6px;
        word-wrap: break-word;
        overflow: hidden;
    }
    .bg-gray { background-color: #f3f3f3; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .uppercase { text-transform: uppercase; }
    .font-bold { font-weight: bold; }

    /* Cotacao */
    .doc-cotacao { padding: 1.4cm 1cm; font-size: 9px; width: 100%; max-width: 210mm; margin: 0 auto; box-sizing: border-box; }
    .doc-cotacao th, .doc-cotacao td { border-width: 1px; padding: 3px 6px; height: 18px; }

    /* Ata */
    .doc-ata { page: ata_page; padding: 2cm 2.2cm; font-size: 13px; width: 100%; max-width: 210mm; margin: 0 auto; box-sizing: border-box; }
    .doc-ata .print-container { padding: 0; margin: 0; width: 100%; min-height: 0; }
    .doc-ata .text-justified { text-align: justify; text-justify: inter-word; line-height: 1.65; }

    /* Consolidacao - native A4 landscape with 267mm printable width (297mm - 30mm margins) and auto table layout */
    .doc-consolidacao { page: landscape_page; width: 100%; max-width: 297mm; margin: 0 auto; padding: 1.5cm; font-size: 7.5px; box-sizing: border-box; }
    .doc-consolidacao table { margin-bottom: 3px; table-layout: auto !important; width: 100%; }
    .doc-consolidacao th, .doc-consolidacao td { padding: 2px 4px; overflow: visible; }
    .doc-consolidacao .bloco-title { background: #eee; font-weight: bold; padding: 3px 5px; border: 1.5px solid black; border-bottom: none; }

    /* Ordem */
    .doc-ordem { padding: 1.4cm 1cm; font-size: 10px; width: 100%; max-width: 210mm; margin: 0 auto; box-sizing: border-box; }
    .doc-ordem th, .doc-ordem td { height: 18px; }

    /* Contrato */
    .doc-contrato { page: contract_page; font-size: 11px; line-height: 1.5; -webkit-print-color-adjust: exact; }
    .doc-contrato .print-container { width: 210mm; margin: 0 auto; padding: 1.5cm 2.5cm; }
    .doc-contrato .text-justified { text-align: justify; text-justify: inter-word; }
    .doc-contrato .text-justified p { margin-bottom: 8px; text-align: justify; text-justify: inter-word; }
    .doc-contrato h1 { font-size: ${isAditivo ? '16px' : '14px'}; font-weight: 700; text-align: center; text-transform: uppercase; margin-bottom: ${isAditivo ? '30px' : '20px'}; }
    .doc-contrato .clause { margin-top: 18px; font-weight: 700; text-transform: uppercase; ${isAditivo ? 'text-decoration: underline;' : 'border-bottom: 1px solid black;'} display: block; margin-bottom: 10px; font-size: 11px; break-after: avoid; page-break-after: avoid; }
    .doc-contrato .clause-block { break-inside: avoid; page-break-inside: avoid; margin-bottom: 14px; }
    .doc-contrato .header-box { border-bottom: 1.5px solid black; padding-bottom: 10px; margin-bottom: 20px; text-align: center; }
    `;

    return `<!DOCTYPE html>
<html lang="pt-BR">
${getDocumentBaseCSS(globalCSS, false, '1.4cm 1cm', true)}
<body class="bg-white text-black">
${sections.join('\n')}
</body>
</html>`;
};
