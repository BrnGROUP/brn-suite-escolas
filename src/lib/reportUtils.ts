
import { formatCurrency } from './printUtils';

export interface ReportOptions {
    showSummary: boolean;
    showCharts: boolean;
    showStatusBadges: boolean;
    showNatureSummary: boolean;
    groupReport: 'school' | 'program' | 'none';
    format: 'pdf' | 'csv';
    filterSchool?: string;
    filterProgram?: string;
    filterSchools?: string[];
    filterPrograms?: string[];
    filterRubrics?: string[];
    filterSuppliers?: string[];
    filterSchoolNames?: string[];
    filterProgramNames?: string[];
    filterRubricNames?: string[];
    filterSupplierNames?: string[];
    filterStartDate?: string;
    filterEndDate?: string;
    reportMode?: 'gerencial' | 'livro_caixa' | 'livro_tombo';
}

/**
 * Simple SHA-256 Hash implementation for doc authenticity
 */
async function generateDocHash(data: string) {
    const msgBuffer = new TextEncoder().encode(data);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 40);
}

export const generateRelatorioGerencialHTML = async (entries: any[], stats: any, filters: any, reprogrammed: any[] = [], options: ReportOptions) => {
    const now = new Date();
    const reportDate = now.toLocaleDateString('pt-BR');
    const isLivroCaixa = options.reportMode === 'livro_caixa';
    let reportTitle = isLivroCaixa ? 'Livro Caixa - Prestação de Contas' : 'Relatório de Movimentação';

    const selectedSchoolIds = options.filterSchools?.length
        ? options.filterSchools
        : options.filterSchool ? [options.filterSchool] : [];
    const selectedProgramIds = options.filterPrograms?.length
        ? options.filterPrograms
        : options.filterProgram ? [options.filterProgram] : [];

    let inepCode = '';
    if (selectedSchoolIds.length <= 1) {
        const entryWithInep = entries.find(e => e.inep || e.schools?.inep);
        if (entryWithInep) {
            inepCode = entryWithInep.inep || entryWithInep.schools?.inep || '';
        }
    }

    if (selectedSchoolIds.length === 1) {
        const schoolName =
            options.filterSchoolNames?.[0] ||
            entries.find(e => e.school_id === selectedSchoolIds[0])?.school ||
            'Unidade Específica';
        reportTitle = isLivroCaixa ? `Livro Caixa: ${schoolName}` : `Relatório: ${schoolName}`;
    } else if (selectedSchoolIds.length > 1) {
        reportTitle = isLivroCaixa
            ? `Livro Caixa Consolidado (${selectedSchoolIds.length} Escolas)`
            : `Relatório Consolidado (${selectedSchoolIds.length} Escolas)`;
    } else if (selectedProgramIds.length === 1) {
        const programName =
            options.filterProgramNames?.[0] ||
            entries.find(e => e.program_id === selectedProgramIds[0])?.program ||
            'Programa Específico';
        reportTitle = isLivroCaixa ? `Livro Caixa: ${programName}` : `Relatório Conexo: ${programName}`;
    } else if (selectedProgramIds.length > 1) {
        reportTitle = isLivroCaixa
            ? `Livro Caixa (${selectedProgramIds.length} Programas)`
            : `Relatório Conexo (${selectedProgramIds.length} Programas)`;
    }

    const filterBadges: { label: string; value: string }[] = [];
    if (options.filterSchoolNames && options.filterSchoolNames.length > 1) {
        filterBadges.push({ label: 'Escolas', value: options.filterSchoolNames.join(', ') });
    }
    if (options.filterProgramNames && options.filterProgramNames.length > 0) {
        filterBadges.push({ label: 'Programas', value: options.filterProgramNames.join(', ') });
    }
    if (options.filterRubricNames && options.filterRubricNames.length > 0) {
        filterBadges.push({ label: 'Rubricas', value: options.filterRubricNames.join(', ') });
    }
    if (options.filterSupplierNames && options.filterSupplierNames.length > 0) {
        filterBadges.push({ label: 'Fornecedores', value: options.filterSupplierNames.join(', ') });
    }

    const periodText = (options.filterStartDate && options.filterEndDate)
        ? `Período: ${new Date(options.filterStartDate + 'T00:00:00').toLocaleDateString('pt-BR')} a ${new Date(options.filterEndDate + 'T00:00:00').toLocaleDateString('pt-BR')}`
        : 'Período: Completo / Todos os Lançamentos';

    interface ProgramData {
        previousBalance: number;
        reprogrammedItems: Array<{ period?: string; nature?: string; rubric?: string; value: number }>;
        credits: number;
        debits: number;
        entries: any[];
    }
    interface SchoolData {
        name: string;
        previousBalance: number;
        credits: number;
        debits: number;
        custeio: number;
        capital: number;
        programs: Record<string, ProgramData>;
        conselho_escolar?: string;
    }

    const dataBySchool: Record<string, SchoolData> = {};

    const ensurePath = (rawSchoolName: string, rawProgramName: string, conselhoEscolar?: string) => {
        const schoolName = (rawSchoolName || 'Escola não Identificada').trim();
        const programName = (rawProgramName || 'Sem Programa').trim();
        if (!dataBySchool[schoolName]) {
            dataBySchool[schoolName] = { name: schoolName, conselho_escolar: conselhoEscolar, previousBalance: 0, credits: 0, debits: 0, custeio: 0, capital: 0, programs: {} };
        } else if (conselhoEscolar && !dataBySchool[schoolName].conselho_escolar) {
            dataBySchool[schoolName].conselho_escolar = conselhoEscolar;
        }
        if (!dataBySchool[schoolName].programs[programName]) {
            dataBySchool[schoolName].programs[programName] = { previousBalance: 0, reprogrammedItems: [], credits: 0, debits: 0, entries: [] };
        }
        return dataBySchool[schoolName].programs[programName];
    };

    reprogrammed.forEach(r => {
        const schoolName = (r.schools?.name || r.school_name || 'Escola Desconhecida').trim();
        const progName = (r.programs?.name || r.program_name || 'Sem Programa').trim();
        const val = Number(r.value || 0);
        const progNode = ensurePath(schoolName, progName, r.schools?.conselho_escolar);
        progNode.previousBalance = Number((progNode.previousBalance + val).toFixed(2));
        progNode.reprogrammedItems.push({
            period: r.period || undefined,
            nature: r.nature || undefined,
            rubric: r.rubrics?.name || undefined,
            value: val,
        });
        dataBySchool[schoolName]!.previousBalance = Number((dataBySchool[schoolName]!.previousBalance + val).toFixed(2));
    });

    entries.forEach(e => {
        const schoolName = (e.school || e.schools?.name || 'Escola não Identificada').trim();
        const progName = (e.program || e.programs?.name || 'Sem Programa').trim();
        const val = Number(e.value);
        const type = e.type;

        const progNode = ensurePath(schoolName, progName, e.schools?.conselho_escolar);

        if (type === 'Entrada') {
            progNode.credits += val;
            dataBySchool[schoolName]!.credits += val;
        } else {
            progNode.debits += Math.abs(val);
            dataBySchool[schoolName]!.debits += Math.abs(val);
        }

        // Calcular natureza para todas as entradas exibidas (conforme filtro ativo)
        const natureDelta = type === 'Entrada' ? val : Math.abs(val);
        if (e.nature === 'Custeio') {
            dataBySchool[schoolName]!.custeio = Number((dataBySchool[schoolName]!.custeio + natureDelta).toFixed(2));
        } else if (e.nature === 'Capital') {
            dataBySchool[schoolName]!.capital = Number((dataBySchool[schoolName]!.capital + natureDelta).toFixed(2));
        }

        progNode.entries.push(e);
    });

    const totalPrev = Number(Object.values(dataBySchool).reduce((acc, s) => acc + s.previousBalance, 0).toFixed(2));
    const totalCred = Number(Object.values(dataBySchool).reduce((acc, s) => acc + s.credits, 0).toFixed(2));
    const totalDeb = Number(Object.values(dataBySchool).reduce((acc, s) => acc + s.debits, 0).toFixed(2));
    const totalCusteio = Number(Object.values(dataBySchool).reduce((acc, s) => acc + s.custeio, 0).toFixed(2));
    const totalCapital = Number(Object.values(dataBySchool).reduce((acc, s) => acc + s.capital, 0).toFixed(2));

    let totalRepasses = 0;
    let totalTarifas = 0;
    let totalRendimentos = 0;

    entries.forEach(e => {
        const catUpper = (e.category || '').toUpperCase().trim();
        const rawVal = Number(e.value) || 0;
        const absVal = Math.abs(rawVal);
        
        if (catUpper.includes('REPASSE')) {
            totalRepasses += absVal;
        } else if (catUpper.includes('TARIFA')) {
            totalTarifas += absVal;
        } else if (catUpper.includes('RENDIMENTO')) {
            // Se o rendimento for negativo (valor negativo ou tipo Saída), deduz do total
            if (e.type === 'Saída') {
                totalRendimentos -= absVal;
            } else {
                totalRendimentos += rawVal;
            }
        }
    });

    totalRepasses = Number(totalRepasses.toFixed(2));
    totalTarifas = Number(totalTarifas.toFixed(2));
    totalRendimentos = Number(totalRendimentos.toFixed(2));

    const totalNat = (totalCusteio + totalCapital) > 0 ? (totalCusteio + totalCapital) : 1;
    const custeioPerc = Math.max(0, Math.min(100, (totalCusteio / totalNat) * 100));
    const capitalPerc = Math.max(0, Math.min(100, (totalCapital / totalNat) * 100));

    const docHash = await generateDocHash(reportDate + totalCred + totalDeb + entries.length + 'brn-suite-v5');

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <title>${reportTitle} - BRN Suite</title>
    
    <!-- Google Fonts & Icons -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=Outfit:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
    
    <style>
        * {
            box-sizing: border-box;
        }

        body { 
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; 
            background-color: #f8fafc;
            color: #0f172a;
            margin: 0;
            padding: 0;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
        }
        
        h1, h2, h3, h4, .font-outfit {
            font-family: 'Outfit', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }

        .print-container {
            background-color: #ffffff;
            width: 100%;
            max-width: 210mm;
            margin: 2rem auto;
            padding: 2.5rem;
            box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.05), 0 2px 30px -4px rgba(0, 0, 0, 0.05);
            border: 1px solid #e2e8f0;
            border-radius: 24px;
            min-height: 297mm;
            position: relative;
            box-sizing: border-box;
        }

        .report-table {
            width: 100%;
            table-layout: fixed;
            border-collapse: collapse;
        }

        .report-table th,
        .report-table td {
            overflow-wrap: break-word;
            word-break: break-word;
        }
        
        @media print {
            body { background-color: white !important; margin: 0; padding: 0; }
            .print-container { 
                box-shadow: none !important; 
                border: none !important; 
                max-width: 100% !important;
                padding: 1.2cm !important;
                margin: 0 !important;
                border-radius: 0 !important;
            }
            .page-break { page-break-before: always; }
            .no-break { break-inside: avoid; }
            @page { size: A4; margin: 0; }
            .no-print { display: none !important; }
            
            /* High contrast adjustments for print */
            .summary-nature-card {
                background: #ffffff !important;
                color: #0f172a !important;
                border: 2px solid #0f172a !important;
                box-shadow: none !important;
            }
            .summary-nature-card h3,
            .summary-nature-card span,
            .summary-nature-card p,
            .summary-nature-card div {
                color: #0f172a !important;
            }
            .summary-nature-card .text-emerald-400 {
                color: #059669 !important;
            }
            .summary-nature-card .chart-bar-bg {
                background: #f1f5f9 !important;
                border: 1px solid #cbd5e1 !important;
            }
        }

        /* Essential Utility Classes */
        .w-full { width: 100%; }
        .w-1\\/2 { width: 50%; }
        .w-1\\/3 { width: 33.333333%; }
        .w-2\\/3 { width: 66.666667%; }
        .w-1\\/4 { width: 25%; }
        .w-3\\/4 { width: 75%; }
        .mx-auto { margin-left: auto; margin-right: auto; }
        
        .flex { display: flex; }
        .flex-col { flex-direction: column; }
        .flex-row { flex-direction: row; }
        .flex-wrap { flex-wrap: wrap; }
        .justify-between { justify-content: space-between; }
        .justify-center { justify-content: center; }
        .justify-end { justify-content: flex-end; }
        .items-center { align-items: center; }
        .items-end { align-items: flex-end; }
        .items-start { align-items: flex-start; }
        .inline-flex { display: inline-flex; }
        .block { display: block; }
        .flex-shrink-0 { flex-shrink: 0; }
        .flex-1 { flex: 1 1 0%; }
        .min-w-0 { min-width: 0; }
        .overflow-hidden { overflow: hidden; }
        .break-words { overflow-wrap: break-word; word-break: break-word; }
        
        .gap-1 { gap: 0.25rem; }
        .gap-1\\.5 { gap: 0.375rem; }
        .gap-2 { gap: 0.5rem; }
        .gap-3 { gap: 0.75rem; }
        .gap-4 { gap: 1rem; }
        .gap-6 { gap: 1.5rem; }
        .gap-10 { gap: 2.5rem; }
        
        .grid { display: grid; }
        .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
        
        .col-span-1 { grid-column: span 1 / span 1; }
        .col-span-2 { grid-column: span 2 / span 2; }
        .col-span-3 { grid-column: span 3 / span 3; }
        
        .text-left { text-align: left; }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        
        .font-bold { font-weight: bold; }
        .font-semibold { font-weight: 600; }
        .font-medium { font-weight: 500; }
        .font-black { font-weight: 900; }
        
        .uppercase { text-transform: uppercase; }
        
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
        .text-\\[11px\\] { font-size: 11px; }
        .text-\\[12px\\] { font-size: 12px; }
        .text-\\[14px\\] { font-size: 14px; }
        .text-\\[18px\\] { font-size: 18px; }
        
        .mb-1 { margin-bottom: 0.25rem; }
        .mb-2 { margin-bottom: 0.5rem; }
        .mb-3 { margin-bottom: 0.75rem; }
        .mb-4 { margin-bottom: 1rem; }
        .mb-6 { margin-bottom: 1.5rem; }
        .mb-8 { margin-bottom: 2rem; }
        .mb-10 { margin-bottom: 2.5rem; }
        .mb-12 { margin-bottom: 3rem; }
        .mt-1 { margin-top: 0.25rem; }
        .mt-1\\.5 { margin-top: 0.375rem; }
        .mt-2 { margin-top: 0.5rem; }
        .mt-4 { margin-top: 1rem; }
        .mt-6 { margin-top: 1.5rem; }
        .mt-10 { margin-top: 2.5rem; }
        .mt-12 { margin-top: 3rem; }
        .mt-20 { margin-top: 5rem; }
        .ml-4 { margin-left: 1rem; }
        .pl-4 { padding-left: 1rem; }
        .pr-4 { padding-right: 1rem; }
        
        .p-3 { padding: 0.75rem; }
        .p-4 { padding: 1rem; }
        .p-6 { padding: 1.5rem; }
        .p-12 { padding: 3rem; }
        .py-1 { padding-top: 0.25rem; padding-bottom: 0.25rem; }
        .py-2 { padding-top: 0.5rem; padding-bottom: 0.5rem; }
        .py-3 { padding-top: 0.75rem; padding-bottom: 0.75rem; }
        .py-4 { padding-top: 1rem; padding-bottom: 1rem; }
        .py-5 { padding-top: 1.25rem; padding-bottom: 1.25rem; }
        .px-2\\.5 { padding-left: 0.625rem; padding-right: 0.625rem; }
        .px-3 { padding-left: 0.75rem; padding-right: 0.75rem; }
        .px-4 { padding-left: 1rem; padding-right: 1rem; }
        .px-6 { padding-left: 1.5rem; padding-right: 1.5rem; }
        .px-8 { padding-left: 2rem; padding-right: 2rem; }
        .pb-2 { padding-bottom: 0.5rem; }
        .pb-6 { padding-bottom: 1.5rem; }
        .pb-20 { padding-bottom: 5rem; }
        .pt-4 { padding-top: 1rem; }
        .pt-10 { padding-top: 2.5rem; }
        
        .border-b { border-bottom: 1px solid #e2e8f0; }
        .border-t { border-top: 1px solid #e2e8f0; }
        .border { border: 1px solid #e2e8f0; }
        .border-dashed { border-style: dashed; }
        .border-slate-100 { border-color: #f1f5f9; }
        .border-slate-200 { border-color: #cbd5e1; }
        
        .bg-white { background-color: #ffffff; }
        .bg-slate-50 { background-color: #f8fafc; }
        .bg-slate-100 { background-color: #f1f5f9; }
        .bg-slate-50\\/50 { background-color: rgba(248, 250, 252, 0.5); }
        .bg-slate-50\\/20 { background-color: rgba(248, 250, 252, 0.2); }
        .bg-slate-900 { background-color: #0f172a; }
        .text-white { color: #ffffff; }
        
        .bg-blue-500 { background-color: #3b82f6; }
        .bg-orange-500 { background-color: #f97316; }
        .bg-emerald-50 { background-color: #ecfdf5; }
        .bg-emerald-500 { background-color: #10b981; }
        .bg-sky-50 { background-color: #f0f9ff; }
        .bg-yellow-50 { background-color: #fefce8; }
        .bg-red-50\\/20 { background-color: rgba(254, 242, 242, 0.1); }
        .bg-white\\/10 { background-color: rgba(255, 255, 255, 0.1); }
        
        .text-emerald-600 { color: #059669; }
        .text-emerald-400 { color: #34d399; }
        .text-sky-700 { color: #0369a1; }
        .text-yellow-600 { color: #d97706; }
        .text-slate-300 { color: #cbd5e1; }
        .text-slate-400 { color: #94a3b8; }
        .text-slate-500 { color: #64748b; }
        .text-slate-600 { color: #475569; }
        .text-slate-800 { color: #1e293b; }
        .text-orange-600 { color: #ea580c; }
        .text-blue-600 { color: #2563eb; }
        .text-primary { color: #137fec; }
        .text-red-600 { color: #dc2626; }
        .text-slate-700 { color: #334155; }
        .text-slate-900 { color: #0f172a; }
        
        .rounded-lg { border-radius: 0.5rem; }
        .rounded-xl { border-radius: 0.75rem; }
        .rounded-2xl { border-radius: 1rem; }
        .rounded-3xl { border-radius: 1.5rem; }
        .rounded-full { border-radius: 9999px; }
        .rounded-\\[1\\.5rem\\] { border-radius: 1.5rem; }
        .rounded-\\[2rem\\] { border-radius: 2rem; }
        
        .tracking-tight { letter-spacing: -0.025em; }
        .tracking-widest { letter-spacing: 0.1em; }
        
        .relative { position: relative; }
        .absolute { position: absolute; }
        .top-0 { top: 0; }
        .right-0 { right: 0; }
        .z-0 { z-index: 0; }
        .z-10 { z-index: 10; }
        .opacity-50 { opacity: 0.5; }
        .opacity-10 { opacity: 0.1; }
        
        .h-64 { height: 16rem; }
        .w-64 { width: 16rem; }
        .w-14 { width: 56px; }
        .h-14 { height: 56px; }
        .h-6 { height: 24px; }
        .w-1 { width: 4px; }
        .h-1 { height: 4px; }
        .w-1\\.5 { width: 6px; }
        .h-1\\.5 { height: 6px; }
        .w-2 { width: 8px; }
        .h-2 { height: 8px; }
        .w-3 { width: 12px; }
        .h-3 { height: 12px; }
        .h-full { height: 100%; }
        .w-full { width: 100%; }

        .summary-grid {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 1.25rem;
        }
        @media screen and (max-width: 780px) {
            .summary-grid {
                grid-template-columns: 1fr;
            }
        }
        .metric-row {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 0.5rem;
            font-size: 11px;
        }
        .metric-label {
            color: #64748b;
            font-weight: 500;
            min-width: 0;
        }
        .metric-value {
            font-weight: 700;
            white-space: nowrap;
            flex-shrink: 0;
            font-variant-numeric: tabular-nums;
        }
        .nature-row {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 0.75rem;
            font-size: 10.5px;
            line-height: 1.3;
        }
        .nature-label {
            display: flex;
            align-items: center;
            gap: 0.375rem;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.02em;
            white-space: nowrap;
            flex-shrink: 0;
            padding-top: 1px;
        }
        .nature-value-col {
            display: flex;
            flex-direction: column;
            align-items: flex-end;
            text-align: right;
            min-width: 0;
        }
        .nature-amount {
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-weight: 800;
            color: #ffffff;
            white-space: nowrap;
            font-variant-numeric: tabular-nums;
        }
        .nature-pct {
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-size: 9px;
            font-weight: 700;
            color: #94a3b8;
            white-space: nowrap;
        }
        .-mr-32 { margin-right: -8rem; }
        .-mt-32 { margin-top: -8rem; }
        
        .min-h-\\[297mm\\] { min-height: 297mm; }
        .border-collapse { border-collapse: collapse; }
        .underline { text-decoration: underline; }
        .decoration-slate-200 { text-decoration-color: #cbd5e1; }
        .decoration-2 { text-decoration-thickness: 2px; }
        .underline-offset-4 { text-underline-offset: 4px; }
        .italic { font-style: italic; }
        .whitespace-nowrap { white-space: nowrap; }
        .break-all { word-break: break-all; }
        .font-mono { font-family: monospace; }
        
        .space-y-1 > * + * { margin-top: 0.25rem; }
        .space-y-2 > * + * { margin-top: 0.5rem; }
        .space-y-3 > * + * { margin-top: 0.75rem; }
        .space-y-4 > * + * { margin-top: 1rem; }
        .space-y-12 > * + * { margin-top: 3rem; }
        .divide-y > * + * { border-top: 1px solid #f1f5f9; }
        
        .summary-card {
            background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%);
        }
        .badge {
            padding: 2px 8px;
            border-radius: 6px;
            font-size: 9px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }
        
        .ring-4 { box-shadow: 0 0 0 4px #f1f5f9; }
        .transition-colors { transition: background-color 0.15s ease; }
        .transition-all { transition: all 0.15s ease; }
        .cursor-pointer { cursor: pointer; }
    </style>
</head>
<body class="p-4 md:p-12">
    <div class="print-container bg-white max-w-[210mm] mx-auto shadow-[0_0_50px_rgba(0,0,0,0.05)] border border-slate-100 min-h-[297mm] relative overflow-hidden">
        
        <div class="absolute top-0 right-0 w-64 h-64 bg-slate-50 rounded-full -mr-32 -mt-32 z-0 opacity-50"></div>

        <header class="relative z-10 flex justify-between items-start mb-10 pb-6 border-b border-slate-100">
            <div>
                <div class="inline-flex items-center gap-2 px-3 py-1 bg-slate-900 text-white rounded-lg mb-4">
                    <span class="text-[9px] font-black uppercase tracking-widest">${inepCode ? `CÓDIGO INEP: ${inepCode}` : 'SISTEMA OFICIAL DE PRESTAÇÃO DE CONTAS'}</span>
                </div>
                <h1 class="text-3xl font-black text-slate-900 tracking-tight mb-2">${reportTitle}</h1>
                <p class="text-slate-400 font-bold uppercase text-[9px] tracking-[0.25em] mt-1">${isLivroCaixa ? 'Registro Formal de Movimentação Financeira' : 'Dashboard Executivo de Prestação de Contas'}</p>
                ${filterBadges.length > 0 ? `
                <div class="mt-3 flex flex-wrap gap-2">
                    ${filterBadges.map(b => `
                        <div class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-[9px]">
                            <span class="font-black uppercase text-slate-500">${b.label}:</span>
                            <span class="font-bold text-slate-800">${b.value}</span>
                        </div>
                    `).join('')}
                </div>
                ` : ''}
            </div>
            <div class="text-right">
                <p class="text-[10px] text-slate-500 font-bold mt-2">Ref: ${periodText.replace('Período: ', '')}</p>
            </div>
        </header>

        ${options.showSummary ? `
        <section class="mb-10 no-break relative z-10">
            <div class="summary-grid">
                <!-- Card 1: Fluxo de Caixa -->
                <div class="p-6 bg-slate-50 border border-slate-100 rounded-3xl overflow-hidden shadow-sm flex flex-col justify-between min-w-0">
                    <div>
                        <span class="block text-[10px] font-black uppercase text-slate-400 mb-4 tracking-tighter">Fluxo de Caixa</span>
                        <div class="space-y-2">
                            <div class="metric-row">
                                <span class="metric-label">Saldo Anterior:</span>
                                <span class="metric-value ${totalPrev > 0 ? 'text-sky-700' : 'text-slate-700'}">${formatCurrency(totalPrev)}</span>
                            </div>
                            <div class="metric-row">
                                <span class="metric-label">Entradas:</span>
                                <span class="metric-value text-emerald-600">+ ${formatCurrency(totalCred)}</span>
                            </div>
                            <div class="metric-row">
                                <span class="metric-label">Saídas (Execução):</span>
                                <span class="metric-value text-red-600">- ${formatCurrency(totalDeb)}</span>
                            </div>
                        </div>
                    </div>
                    <div class="mt-4 pt-4 border-t border-slate-100">
                        <span class="block text-[9px] font-black uppercase text-slate-400 mb-1">Saldo Geral Consolidado</span>
                        <span class="text-xl font-black whitespace-nowrap ${(totalPrev + totalCred - totalDeb) < 0 ? 'text-red-600' : 'text-slate-900'}">${formatCurrency(totalPrev + totalCred - totalDeb)}</span>
                    </div>
                </div>

                <!-- Card 2: Detalhamento por Categoria -->
                <div class="p-6 bg-slate-50 border border-slate-100 rounded-3xl overflow-hidden shadow-sm flex flex-col justify-between min-w-0">
                    <div>
                        <span class="block text-[10px] font-black uppercase text-slate-400 mb-4 tracking-tighter">Detalhamento de Fluxos</span>
                        <div class="space-y-2">
                            <div class="metric-row">
                                <span class="metric-label">Repasses / Créditos:</span>
                                <span class="metric-value text-slate-700">${formatCurrency(totalRepasses)}</span>
                            </div>
                            <div class="metric-row">
                                <span class="metric-label">Rendimentos:</span>
                                <span class="metric-value ${totalRendimentos < 0 ? 'text-red-600' : 'text-slate-700'}">${formatCurrency(totalRendimentos)}</span>
                            </div>
                            <div class="metric-row">
                                <span class="metric-label">Tarifas Bancárias:</span>
                                <span class="metric-value text-slate-700">${formatCurrency(totalTarifas)}</span>
                            </div>
                            <div class="metric-row">
                                <span class="metric-label">Reprogramados:</span>
                                <span class="metric-value ${totalPrev > 0 ? 'text-sky-700' : 'text-slate-700'}">${formatCurrency(totalPrev)}</span>
                            </div>
                        </div>
                    </div>
                    <div class="mt-4 flex items-center gap-2">
                        <div class="w-1.5 h-1.5 rounded-full bg-emerald-500 flex-shrink-0"></div>
                        <span class="text-[9px] font-bold text-slate-500 uppercase leading-tight">Valores do período</span>
                    </div>
                </div>

                <!-- Card 3: Análise de Natureza -->
                <div class="summary-nature-card p-6 bg-slate-900 rounded-3xl text-white shadow-xl shadow-slate-900/20 flex flex-col justify-between min-w-0 overflow-hidden">
                    <div>
                        <div class="mb-4">
                            <span class="block text-[10px] font-bold text-slate-400 uppercase tracking-widest">Resumo Financeiro</span>
                            <h3 class="text-sm font-black mt-1">Análise de Natureza</h3>
                        </div>

                        ${options.showCharts ? `
                        <div class="space-y-3">
                            <div class="relative w-full h-2 bg-white/10 rounded-full overflow-hidden flex chart-bar-bg">
                                <div style="width: ${custeioPerc}%" class="h-full bg-blue-500 transition-all"></div>
                                <div style="width: ${capitalPerc}%" class="h-full bg-orange-500 transition-all"></div>
                            </div>
                            <div class="space-y-2 mt-2">
                                <div class="nature-row">
                                    <div class="nature-label">
                                        <span class="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0"></span>
                                        <span>Custeio:</span>
                                    </div>
                                    <div class="nature-value-col">
                                        <span class="nature-amount">${formatCurrency(totalCusteio)}</span>
                                        <span class="nature-pct">${custeioPerc.toFixed(1)}%</span>
                                    </div>
                                </div>
                                <div class="nature-row">
                                    <div class="nature-label">
                                        <span class="w-2 h-2 rounded-full bg-orange-500 flex-shrink-0"></span>
                                        <span>Capital:</span>
                                    </div>
                                    <div class="nature-value-col">
                                        <span class="nature-amount">${formatCurrency(totalCapital)}</span>
                                        <span class="nature-pct">${capitalPerc.toFixed(1)}%</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        ` : ''}
                    </div>
                    <div class="mt-4 pt-4 border-t border-white/10 flex justify-between items-center gap-2">
                        <span class="text-[9px] font-bold text-slate-400 uppercase leading-tight">Total Movimentado</span>
                        <span class="text-[11px] font-black text-emerald-400 whitespace-nowrap flex-shrink-0">${formatCurrency(totalCusteio + totalCapital)}</span>
                    </div>
                </div>
            </div>
        </section>
        ` : ''}

        ${Object.values(dataBySchool).map((school, schoolIdx) => {
        const schoolBalance = school.previousBalance + school.credits - school.debits;
        return `
            <div class="mb-12 ${schoolIdx > 0 ? 'page-break mt-12' : ''}">
                <div class="flex items-center justify-between gap-4 mb-8 no-break bg-slate-50/50 p-6 rounded-[2rem] border border-slate-100">
                    <div class="flex items-center gap-4 min-w-0">
                        <div class="w-14 h-14 bg-slate-900 rounded-2xl flex items-center justify-center text-white font-black text-2xl shadow-lg ring-4 ring-slate-100 uppercase flex-shrink-0">
                            ${school.name.charAt(0)}
                        </div>
                        <div class="min-w-0">
                            <h2 class="text-lg font-black text-slate-900 uppercase tracking-tighter break-words">${(school.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school.name}`).toUpperCase()}</h2>
                            <div class="flex gap-3 mt-1 flex-wrap">
                                <span class="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Unidade Executora</span>
                                <div class="w-1 h-1 rounded-full bg-slate-300 mt-1.5"></div>
                                <span class="text-[9px] font-bold text-slate-400 uppercase tracking-widest">${Object.keys(school.programs).length} Programas Ativos</span>
                            </div>
                        </div>
                    </div>
                    <div class="text-right flex-shrink-0">
                        <span class="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">Saldo da Unidade</span>
                        <p class="text-2xl font-black whitespace-nowrap ${schoolBalance < 0 ? 'text-red-600' : 'text-slate-900'}">${formatCurrency(schoolBalance)}</p>
                    </div>
                </div>

                <div class="space-y-12">
                    ${Object.entries(school.programs).map(([progName, progData]) => {
            const progBal = progData.previousBalance + progData.credits - progData.debits;
            let currentRollingBalance = progData.previousBalance;
            const sortedEntries = [...progData.entries].sort((a, b) => {
                const dateA = a.payment_date || a.date;
                const dateB = b.payment_date || b.date;
                return new Date(dateA).getTime() - new Date(dateB).getTime();
            });

            return `
                        <div class="no-break group">
                            <div class="flex items-center gap-3 mb-6">
                                <div class="h-6 w-1 bg-slate-900 rounded-full flex-shrink-0"></div>
                                <h4 class="text-xs font-black text-slate-900 uppercase tracking-widest">${progName}</h4>
                                <div class="flex-1 border-b border-dashed border-slate-200 ml-4"></div>
                                <div class="pl-4 whitespace-nowrap">
                                    <span class="text-[10px] font-black ${progBal < 0 ? 'text-red-600' : 'text-emerald-600'}">${formatCurrency(progBal)}</span>
                                </div>
                            </div>
                            
                            <div class="w-full bg-white border border-slate-100 rounded-[1.5rem] overflow-hidden shadow-sm">
                                <table class="report-table w-full text-left text-[11px] border-collapse">
                                    <colgroup>
                                        ${isLivroCaixa ? `
                                            <col style="width: 13%;" />
                                            <col style="width: 39%;" />
                                            <col style="width: 16%;" />
                                            <col style="width: 16%;" />
                                            <col style="width: 16%;" />
                                        ` : `
                                            <col style="width: 13%;" />
                                            <col style="width: 55%;" />
                                            <col style="width: 14%;" />
                                            <col style="width: 18%;" />
                                        `}
                                    </colgroup>
                                    <thead>
                                        <tr class="bg-slate-50/50 text-slate-400 uppercase font-black text-[9px] tracking-[0.15em] border-b border-slate-100">
                                            <th class="px-3 py-4">Data</th>
                                            <th class="px-3 py-4">${isLivroCaixa ? 'Histórico / Documento' : 'Ficha / Fornecedor / Rubrica'}</th>
                                            ${isLivroCaixa ? `
                                                <th class="px-3 py-4 text-right">Entradas</th>
                                                <th class="px-3 py-4 text-right">Saídas</th>
                                                <th class="px-3 py-4 text-right">Saldo</th>
                                            ` : `
                                                <th class="px-3 py-4">Natureza</th>
                                                <th class="px-3 py-4 text-right">Valor</th>
                                            `}
                                        </tr>
                                    </thead>
                                    <tbody class="divide-y divide-slate-50">
                                        ${isLivroCaixa ? `
                                            <tr class="bg-sky-50 italic">
                                                <td class="px-3 py-4 text-slate-400 font-bold">-</td>
                                                <td class="px-3 py-4 font-black text-sky-700">SALDO ANTERIOR / REPROGRAMADO</td>
                                                <td class="px-3 py-4 text-right">-</td>
                                                <td class="px-3 py-4 text-right">-</td>
                                                <td class="px-3 py-4 text-right font-black text-slate-900 whitespace-nowrap">${formatCurrency(progData.previousBalance)}</td>
                                            </tr>
                                        ` : progData.previousBalance !== 0 ? `
                                            <tr class="bg-sky-50">
                                                <td class="px-3 py-4 font-bold text-sky-700 whitespace-nowrap">Anterior</td>
                                                <td class="px-3 py-4 min-w-0">
                                                    <span class="font-black text-sky-700 uppercase text-[11px] tracking-tight block">SALDO ANTERIOR / REPROGRAMADO</span>
                                                    ${progData.reprogrammedItems.length > 0 ? `
                                                        <div class="mt-1 flex gap-2 flex-wrap items-center">
                                                            ${progData.reprogrammedItems.map(ri => `
                                                                <span class="text-[9px] text-slate-500 font-bold uppercase">
                                                                    ${[ri.period ? `Ref: ${ri.period}` : '', ri.rubric || 'Geral', ri.nature || ''].filter(Boolean).join(' • ')}${progData.reprogrammedItems.length > 1 ? `: ${formatCurrency(ri.value)}` : ''}
                                                                </span>
                                                            `).join('<span class="text-[10px] text-slate-300">|</span>')}
                                                        </div>
                                                    ` : ''}
                                                </td>
                                                <td class="px-3 py-4 font-bold uppercase text-[9px] tracking-widest text-sky-700">
                                                    ${progData.reprogrammedItems.length === 1 && progData.reprogrammedItems[0]?.nature ? progData.reprogrammedItems[0].nature : 'Reprog.'}
                                                </td>
                                                <td class="px-3 py-4 text-right font-black text-sky-700 whitespace-nowrap">
                                                    <div class="flex items-center justify-end gap-1">
                                                        <span class="text-[10px] opacity-70 mb-0.5">+</span>
                                                        <span>${formatCurrency(progData.previousBalance)}</span>
                                                    </div>
                                                </td>
                                            </tr>
                                        ` : ''}
                                        ${sortedEntries.map(e => {
                const rawVal = Number(e.value);
                const val = Math.abs(rawVal);
                const displayDate = e.payment_date || e.date;
                if (isLivroCaixa) {
                    if (e.type === 'Entrada') currentRollingBalance += rawVal;
                    else currentRollingBalance -= val;
                }

                return `
                                            <tr class="hover:bg-slate-50/30 transition-colors">
                                                <td class="px-3 py-4 font-bold text-slate-400 whitespace-nowrap">${new Date(displayDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</td>
                                                <td class="px-3 py-4 min-w-0">
                                                    <div class="flex items-center gap-2 flex-wrap">
                                                        ${options.showStatusBadges ? `
                                                            <span class="badge flex-shrink-0 ${(e.is_reconciled || e.status === 'Conciliado' || e.status === 'CONCILIADO') ? 'bg-emerald-50 text-emerald-600' : 'bg-yellow-50 text-yellow-600'}">
                                                                ${(e.is_reconciled || e.status === 'Conciliado' || e.status === 'CONCILIADO') ? 'CONCIL' : 'PEND'}
                                                            </span>
                                                        ` : ''}
                                                        <span class="font-black text-slate-900 uppercase text-[11px] tracking-tight break-words">${e.description}</span>
                                                    </div>
                                                    <div class="mt-1 flex gap-2 flex-wrap items-center">
                                                        <span class="text-[9px] text-slate-400 font-bold uppercase italic">${e.supplier || 'Geral'}</span>
                                                        ${e.document_number ? `
                                                            <span class="text-[10px] text-slate-300">|</span>
                                                            <span class="text-[9px] font-black text-primary uppercase">Doc: ${e.document_number}</span>
                                                        ` : ''}
                                                        ${e.invoice_date && displayDate && e.invoice_date.split('T')[0] !== displayDate.split('T')[0] ? `
                                                            <span class="text-[10px] text-slate-300">|</span>
                                                            <span class="text-[9px] text-slate-400 font-medium">NF: ${new Date(e.invoice_date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</span>
                                                        ` : ''}
                                                        <span class="text-[10px] text-slate-300">|</span>
                                                        <span class="text-[9px] text-slate-400 font-medium">${e.rubric || 'Recurso Direto'}</span>
                                                        ${e.nature ? `
                                                            <span class="text-[10px] text-slate-300">|</span>
                                                            <span class="text-[9px] font-black uppercase ${e.nature === 'Capital' ? 'text-orange-600' : 'text-blue-600'}">${e.nature}</span>
                                                        ` : ''}
                                                    </div>
                                                </td>
                                                ${isLivroCaixa ? `
                                                    <td class="px-3 py-4 text-right font-black ${e.type === 'Entrada' ? (rawVal < 0 ? 'text-red-600' : 'text-emerald-600') : 'text-slate-300'} whitespace-nowrap">
                                                        ${e.type === 'Entrada' ? formatCurrency(rawVal) : '<span class="opacity-20">-</span>'}
                                                    </td>
                                                    <td class="px-3 py-4 text-right font-black ${e.type === 'Saída' ? 'text-red-600' : 'text-slate-300'} whitespace-nowrap">
                                                        ${e.type === 'Saída' ? formatCurrency(val) : '<span class="opacity-20">-</span>'}
                                                    </td>
                                                    <td class="px-3 py-4 text-right font-black text-slate-900 underline decoration-slate-200 decoration-2 underline-offset-4 whitespace-nowrap">
                                                        ${formatCurrency(currentRollingBalance)}
                                                    </td>
                                                ` : `
                                                    <td class="px-3 py-4 font-bold uppercase text-[9px] tracking-widest">
                                                        <span class="${e.nature === 'Capital' ? 'text-orange-600' : 'text-blue-600'}">${e.nature}</span>
                                                    </td>
                                                    <td class="px-3 py-4 text-right font-black ${(rawVal < 0 || e.type === 'Saída') ? 'text-red-600 bg-red-50/20' : 'text-emerald-600'} whitespace-nowrap">
                                                        <div class="flex items-center justify-end gap-1">
                                                            <span class="text-[10px] opacity-70 mb-0.5">${(rawVal < 0 || e.type === 'Saída') ? '-' : '+'}</span>
                                                            <span>${formatCurrency(val)}</span>
                                                        </div>
                                                    </td>
                                                `}
                                            </tr>
                                            `;
            }).join('')}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                        `;
        }).join('')}
                </div>
            </div>
            `;
    }).join('')}

        <footer class="mt-20 pt-10 border-t-[3px] border-slate-900 no-break">
            <div class="flex justify-between items-start gap-10">
                <div class="flex flex-col gap-4 w-2/3">
                    <div>
                        <p class="text-[10px] font-black uppercase text-slate-900 tracking-tighter mb-2 flex items-center gap-2">
                            <span class="material-symbols-outlined text-[16px] text-emerald-600">verified_user</span>
                            Assinatura Digital - Chave de Autenticação (Hash SHA-256)
                        </p>
                        <p class="text-[9px] text-slate-500 font-mono break-all bg-slate-50 p-3 rounded-lg border border-slate-200 font-bold tracking-tight">
                            ${docHash.toUpperCase()}
                        </p>
                    </div>
                    <div class="flex gap-4">
                        <div class="px-3 py-1 bg-slate-900 text-white rounded text-[8px] font-bold uppercase tracking-widest">Documento Original</div>
                        <div class="px-3 py-1 border border-slate-200 text-slate-400 rounded text-[8px] font-bold uppercase tracking-widest">Prestação de Contas Verificada</div>
                    </div>
                </div>

                <div class="w-1/3 text-right">
                    <div class="mb-6 h-px bg-slate-200"></div>
                    <p class="text-[10px] font-black uppercase text-slate-900">Tesoureiro</p>
                    <p class="text-[8px] text-slate-400 uppercase tracking-widest mb-4">Assinatura / Carimbo</p>
                    <p class="text-[8px] text-slate-400 font-bold uppercase tracking-[0.4em]">BRN Suite • v5.0</p>
                </div>
            </div>
            
            <div class="mt-10 flex justify-center opacity-10">
                <p class="text-[10px] font-black uppercase text-slate-900 tracking-[1em]">Documento Processado Digitalmente</p>
            </div>
        </footer>
    </div>

    <div class="no-print mt-8 flex justify-center gap-4 pb-20">
        <button onclick="window.print()" class="bg-slate-900 text-white px-8 py-3 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl flex items-center gap-2 cursor-pointer transition-all hover:bg-slate-800">
            <span class="material-symbols-outlined">print</span>
            Imprimir Livro Caixa
        </button>
        <button onclick="window.close()" class="bg-red-600 text-white px-8 py-3 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-red-700 transition-all shadow-lg shadow-red-500/20 flex items-center gap-2 cursor-pointer">
            <span class="material-symbols-outlined">close</span>
            Fechar Visualização
        </button>
    </div>
</body>
</html>`;
};

export const generateCSV = (entries: any[]) => {
    const headers = ['Data', 'Descrição', 'Doc/NF', 'Escola', 'Programa', 'Rubrica', 'Fornecedor', 'Natureza', 'Tipo', 'Status', 'Valor (R$)'];
    const rows = entries.map(e => [
        new Date(e.payment_date || e.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' }),
        `"${e.description.replace(/"/g, '""')}"`,
        `"${e.document_number || ''}"`,
        `"${e.school}"`,
        `"${e.program}"`,
        `"${e.rubric}"`,
        `"${e.supplier}"`,
        e.nature,
        e.type,
        e.status,
        e.value.toString().replace('.', ',')
    ]);

    const csvContent = [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `relatorio_financeiro_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

export const generateLivroTomboCSV = (rows: any[]) => {
    const headers = [
        'Doc Tipo', 'Doc Número', 'Doc Data', 
        'Especificação dos Bens', 'Quantidade', 
        'Valor Unitário (R$)', 'Valor Total (R$)', 
        'Pagamento Número', 'Pagamento Data'
    ];
    const csvRows = rows.map(r => [
        `"${(r.docType || '').replace(/'/g, "''").replace(/"/g, '""')}"`,
        `"${(r.docNumber || '').replace(/'/g, "''").replace(/"/g, '""')}"`,
        r.date ? new Date(r.date + 'T12:00:00').toLocaleDateString('pt-BR') : '',
        `"${(r.description || '').replace(/'/g, "''").replace(/"/g, '""')}"`,
        r.quantity.toString(),
        r.unitPrice.toString().replace('.', ','),
        r.totalPrice.toString().replace('.', ','),
        `"${(r.paymentNumber || '').replace(/'/g, "''").replace(/"/g, '""')}"`,
        r.paymentDate ? new Date(r.paymentDate + 'T12:00:00').toLocaleDateString('pt-BR') : ''
    ]);

    const csvContent = [headers.join(';'), ...csvRows.map(r => r.join(';'))].join('\n');
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `livro_tombo_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

export const generateLivroTomboHTML = async (rows: any[], schoolName: string, yearText: string) => {
    // Calculate total value
    const grandTotal = rows.reduce((sum, r) => sum + r.totalPrice, 0);

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <title>Livro Tombo - BRN Suite</title>
    
    <!-- Google Fonts & Icons -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Outfit:wght@600;700;800;900&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
    
    <style>
        body { 
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; 
            background-color: #f8fafc;
            color: #0f172a;
            margin: 0;
            padding: 0;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
        }
        
        .print-container {
            background-color: #ffffff;
            max-width: 297mm;
            margin: 2rem auto;
            padding: 2.5rem;
            box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.05), 0 2px 30px -4px rgba(0, 0, 0, 0.05);
            border: 1px solid #e2e8f0;
            border-radius: 24px;
            min-height: 210mm;
            position: relative;
            box-sizing: border-box;
        }
        
        @media print {
            body { background-color: white !important; margin: 0; padding: 0; }
            .print-container { 
                box-shadow: none !important; 
                border: none !important; 
                max-width: 100% !important;
                padding: 1cm !important;
                margin: 0 !important;
                border-radius: 0 !important;
            }
            @page { size: A4 landscape; margin: 0; }
            .no-print { display: none !important; }
        }

        .livro-tombo-header {
            text-align: center;
            font-family: 'Outfit', sans-serif;
            font-size: 14px;
            font-weight: 900;
            border: 2px solid #000000;
            padding: 12px;
            margin-bottom: 1.5rem;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }

        .livro-tombo-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 10px;
            color: #0f172a;
        }

        .livro-tombo-table th, .livro-tombo-table td {
            border: 1px solid #000000;
            padding: 8px 10px;
            vertical-align: middle;
        }

        .livro-tombo-table th {
            font-family: 'Outfit', sans-serif;
            background-color: #f8fafc;
            font-weight: 800;
            text-align: center;
            text-transform: uppercase;
            font-size: 9px;
            letter-spacing: 0.02em;
        }

        .livro-tombo-table td {
            font-family: 'Inter', sans-serif;
        }

        .text-center { text-align: center !important; }
        .text-right { text-align: right !important; }
        .font-bold { font-weight: 700; }
        
        .no-print {
            margin-top: 2rem;
            display: flex;
            justify-content: center;
            gap: 1rem;
            padding-bottom: 3rem;
        }

        .btn {
            background-color: #0f172a;
            color: white;
            padding: 12px 24px;
            border-radius: 16px;
            font-weight: 800;
            font-size: 11px;
            text-transform: uppercase;
            letter-spacing: 0.1em;
            display: inline-flex;
            align-items: center;
            gap: 0.5rem;
            border: none;
            cursor: pointer;
            transition: all 0.2s;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
        }

        .btn-danger {
            background-color: #ef4444;
            box-shadow: 0 4px 6px -1px rgba(239, 68, 68, 0.2);
        }

        .btn:hover {
            opacity: 0.9;
            transform: translateY(-1px);
        }

        .metadata-bar {
            display: flex;
            justify-content: space-between;
            font-size: 8px;
            text-transform: uppercase;
            color: #64748b;
            margin-bottom: 2rem;
            font-weight: 700;
            letter-spacing: 0.05em;
        }
    </style>
</head>
<body>
    <div class="print-container">
        <div class="metadata-bar">
            <span>BRN Suite v5.0</span>
        </div>

        <div class="livro-tombo-header">
            LIVRO TOMBO ${yearText} - ${schoolName}
        </div>

        <table class="livro-tombo-table">
            <thead>
                <tr>
                    <th colspan="3">08 - Documento</th>
                    <th rowspan="2">09 - Especificação dos Bens</th>
                    <th rowspan="2" style="width: 50px;">10 - Qtd.</th>
                    <th colspan="2">11 - Valor (R$)</th>
                    <th colspan="2">12 - Pagamento</th>
                </tr>
                <tr>
                    <th style="width: 50px;">Tipo</th>
                    <th style="width: 80px;">Número</th>
                    <th style="width: 80px;">Data</th>
                    <th style="width: 90px;">Unitário</th>
                    <th style="width: 90px;">Total</th>
                    <th style="width: 90px;">Número</th>
                    <th style="width: 80px;">Data</th>
                </tr>
            </thead>
            <tbody>
                ${rows.map(r => `
                    <tr>
                        <td class="text-center">${r.docType}</td>
                        <td class="text-center font-bold">${r.docNumber}</td>
                        <td class="text-center">${r.date ? new Date(r.date + 'T12:00:00').toLocaleDateString('pt-BR') : '-'}</td>
                        <td>${r.description}</td>
                        <td class="text-center font-bold">${r.quantity.toString().padStart(2, '0')}</td>
                        <td class="text-right">${formatCurrency(r.unitPrice)}</td>
                        <td class="text-right font-bold">${formatCurrency(r.totalPrice)}</td>
                        <td class="text-center font-bold">${r.paymentNumber}</td>
                        <td class="text-center">${r.paymentDate ? new Date(r.paymentDate + 'T12:00:00').toLocaleDateString('pt-BR') : '-'}</td>
                    </tr>
                `).join('')}
                <tr class="font-bold" style="background-color: #f8fafc;">
                    <td colspan="5" class="text-right uppercase" style="font-size: 9px; padding: 10px;">Valor Total Geral:</td>
                    <td colspan="2" class="text-right" style="font-size: 11px; padding: 10px; border-double: 3px double #000;">
                        ${formatCurrency(grandTotal)}
                    </td>
                    <td colspan="2"></td>
                </tr>
            </tbody>
        </table>
    </div>

    <div class="no-print">
        <button onclick="window.print()" class="btn">
            <span class="material-symbols-outlined">print</span>
            Imprimir Livro Tombo
        </button>
        <button onclick="window.close()" class="btn btn-danger">
            <span class="material-symbols-outlined">close</span>
            Fechar Visualização
        </button>
    </div>
</body>
</html>`;
};
