import { formatCurrency, printDocument } from './printUtils';
import { deriveLinePreviousBalance, deriveLineToReprogram } from './semesterClosureUtils';

const PRINT_STYLES = `
    body { font-family: 'Segoe UI', Tahoma, sans-serif; color: #1a1a2e; margin: 0; padding: 20px; }
    .header { text-align: center; margin-bottom: 24px; border-bottom: 3px solid #0f4c81; padding-bottom: 14px; }
    .header h1 { font-size: 16px; text-transform: uppercase; letter-spacing: 2px; margin: 0 0 6px; color: #0f4c81; }
    .header h2 { font-size: 13px; margin: 0 0 4px; font-weight: bold; }
    .header p { font-size: 11px; color: #475569; margin: 2px 0; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 10px; }
    th { background: #0f4c81; color: white; padding: 8px 10px; text-align: left; text-transform: uppercase; font-size: 9px; letter-spacing: 0.8px; }
    td { padding: 6px 10px; border-bottom: 1px solid #e2e8f0; }
    tr:nth-child(even) { background: #f8fafc; }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .bold { font-weight: bold; }
    .total-row { background: #e8f0fe !important; font-weight: bold; border-top: 2px solid #0f4c81; }
    .subtotal-row { background: #f1f5f9 !important; font-weight: bold; font-size: 10px; }
    .section { margin: 20px 0; }
    .section-title { font-size: 11px; font-weight: bold; color: #0f4c81; text-transform: uppercase; letter-spacing: 1.5px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-bottom: 10px; }
    .summary-cards { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin: 18px 0; }
    .summary-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; text-align: center; }
    .summary-card .value { font-size: 14px; font-weight: bold; color: #0f4c81; margin-top: 4px; }
    .summary-card .label { font-size: 8px; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; font-weight: bold; }
    .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 60px; }
    .signature-line { text-align: center; border-top: 1px solid #334155; padding-top: 6px; font-size: 10px; }
    .positive { color: #0a7c42; }
    .negative { color: #c0392b; }
    .reprog { color: #b45309; }
    @media print { body { padding: 10px; } }
`;

interface ClosureDocData {
    schoolName: string;
    schoolCouncil?: string;
    schoolCnpj?: string;
    schoolInep?: string;
    semester: string;
    year: number;
    semesterNumber: 1 | 2;
    dateStart: string;
    dateEnd: string;
    lines: any[];
    stats: any;
    programs: any[];
    rubrics: any[];
    bankAccounts: any[];
}

const formatDate = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('pt-BR');

const buildSchoolSubheader = (data: ClosureDocData): string => {
    const parts: string[] = [];
    if (data.schoolCouncil) parts.push(data.schoolCouncil);
    if (data.schoolCnpj) parts.push(`CNPJ: ${data.schoolCnpj}`);
    if (data.schoolInep) parts.push(`INEP: ${data.schoolInep}`);
    return parts.length > 0 ? `<p>${parts.join(' • ')}</p>` : '';
};

// ==================================
// DEMONSTRATIVO DE EXECUÇÃO
// ==================================
export const generateDemonstrativoHTML = (data: ClosureDocData): string => {
    const { schoolName, semester, lines, stats, programs, rubrics } = data;

    const byProgram = new Map<string, any[]>();
    lines.forEach((l) => {
        const key = l.program_id;
        if (!byProgram.has(key)) byProgram.set(key, []);
        byProgram.get(key)!.push(l);
    });

    let tableRows = '';
    byProgram.forEach((pLines, programId) => {
        const prog = programs.find((p: any) => p.id === programId);
        const programName = prog?.name || pLines[0]?.programs?.name || 'Programa não identificado';

        tableRows += `
            <tr class="subtotal-row">
                <td colspan="6" style="font-size:11px; color:#0f4c81;">${programName}</td>
            </tr>
        `;

        pLines.forEach((l: any) => {
            const rubricName = l.rubrics?.name || rubrics.find((r: any) => r.id === l.rubric_id)?.name;
            const rowLabel = rubricName ? `${rubricName} (${l.nature})` : `${l.nature} — Natureza Direta`;
            const prevBal = deriveLinePreviousBalance(l);
            const income = Number(l.total_income || 0);
            const expense = Number(l.total_expense || 0);
            const balance = Number(l.balance || 0);
            const toReprog = deriveLineToReprogram(l);

            tableRows += `
                <tr>
                    <td style="padding-left:20px;">${rowLabel}</td>
                    <td class="text-right">${formatCurrency(prevBal)}</td>
                    <td class="text-right">${formatCurrency(income)}</td>
                    <td class="text-right">${formatCurrency(expense)}</td>
                    <td class="text-right bold ${balance >= 0 ? 'positive' : 'negative'}">${formatCurrency(balance)}</td>
                    <td class="text-right reprog bold">${formatCurrency(toReprog)}</td>
                </tr>
            `;
        });
    });

    const totalPrev = stats.totalPreviousBalance ?? 0;
    const totalToReprog = stats.totalToReprogram ?? Math.max(0, stats.totalBalance || 0);

    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>
        <div class="header">
            <h1>Demonstrativo de Execução da Receita e Despesa</h1>
            <h2>${schoolName}</h2>
            ${buildSchoolSubheader(data)}
            <p>Período: ${semester} (${formatDate(data.dateStart)} a ${formatDate(data.dateEnd)})</p>
        </div>

        <div class="summary-cards">
            <div class="summary-card"><div class="label">Saldo Anterior</div><div class="value">${formatCurrency(totalPrev)}</div></div>
            <div class="summary-card"><div class="label">Total Receitas</div><div class="value positive">${formatCurrency(stats.totalIncome || 0)}</div></div>
            <div class="summary-card"><div class="label">Total Despesas</div><div class="value negative">${formatCurrency(stats.totalExpense || 0)}</div></div>
            <div class="summary-card"><div class="label">Saldo Final</div><div class="value ${(stats.totalBalance || 0) >= 0 ? 'positive' : 'negative'}">${formatCurrency(stats.totalBalance || 0)}</div></div>
            <div class="summary-card"><div class="label">A Reprogramar</div><div class="value reprog">${formatCurrency(totalToReprog)}</div></div>
        </div>

        <div class="section">
            <div class="section-title">Detalhamento por Programa, Rubrica e Natureza</div>
            <table>
                <thead>
                    <tr>
                        <th>Programa / Rubrica / Natureza</th>
                        <th class="text-right">Saldo Anterior</th>
                        <th class="text-right">Receitas</th>
                        <th class="text-right">Despesas</th>
                        <th class="text-right">Saldo Final</th>
                        <th class="text-right">A Reprogramar</th>
                    </tr>
                </thead>
                <tbody>
                    ${tableRows}
                    <tr class="total-row">
                        <td>TOTAL GERAL</td>
                        <td class="text-right">${formatCurrency(totalPrev)}</td>
                        <td class="text-right">${formatCurrency(stats.totalIncome || 0)}</td>
                        <td class="text-right">${formatCurrency(stats.totalExpense || 0)}</td>
                        <td class="text-right ${(stats.totalBalance || 0) >= 0 ? 'positive' : 'negative'}">${formatCurrency(stats.totalBalance || 0)}</td>
                        <td class="text-right reprog">${formatCurrency(totalToReprog)}</td>
                    </tr>
                </tbody>
            </table>
        </div>

        <div class="signatures">
            <div><div class="signature-line">Presidente do Conselho Escolar (Diretor)</div></div>
            <div><div class="signature-line">Tesoureiro do Conselho Escolar</div></div>
        </div>
    </body></html>`;
};

// ==================================
// CONCILIAÇÃO BANCÁRIA CONSOLIDADA
// ==================================
export const generateConciliacaoConsolidadaHTML = (data: ClosureDocData): string => {
    const { schoolName, semester, lines, bankAccounts } = data;

    const byAccount = new Map<string, any[]>();
    lines.forEach((l) => {
        const key = l.bank_account_id || 'sem_conta';
        if (!byAccount.has(key)) byAccount.set(key, []);
        byAccount.get(key)!.push(l);
    });

    let tableRows = '';
    let totalPrev = 0;
    let totalIncome = 0;
    let totalExpense = 0;
    let totalBalance = 0;

    byAccount.forEach((aLines, accountId) => {
        const account = bankAccounts.find((ba: any) => ba.id === accountId);
        const accountDetail = account
            ? `${account.bank_name || ''} — ${account.name}${account.account_number ? ` (Cc: ${account.account_number})` : ''}`.trim()
            : 'Conta não vinculada';

        const prevBal = aLines.reduce((a: number, l: any) => a + deriveLinePreviousBalance(l), 0);
        const income = aLines.reduce((a: number, l: any) => a + Number(l.total_income || 0), 0);
        const expense = aLines.reduce((a: number, l: any) => a + Number(l.total_expense || 0), 0);
        const balance = aLines.reduce((a: number, l: any) => a + Number(l.balance || 0), 0);

        totalPrev += prevBal;
        totalIncome += income;
        totalExpense += expense;
        totalBalance += balance;

        tableRows += `
            <tr>
                <td>${accountDetail}</td>
                <td class="text-right">${formatCurrency(prevBal)}</td>
                <td class="text-right positive">${formatCurrency(income)}</td>
                <td class="text-right negative">${formatCurrency(expense)}</td>
                <td class="text-right bold ${balance >= 0 ? 'positive' : 'negative'}">${formatCurrency(balance)}</td>
            </tr>
        `;
    });

    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><style>${PRINT_STYLES}</style></head><body>
        <div class="header">
            <h1>Conciliação Bancária Consolidada</h1>
            <h2>${schoolName}</h2>
            ${buildSchoolSubheader(data)}
            <p>Período: ${semester} (${formatDate(data.dateStart)} a ${formatDate(data.dateEnd)})</p>
        </div>

        <table>
            <thead>
                <tr>
                    <th>Conta Bancária</th>
                    <th class="text-right">Saldo Anterior</th>
                    <th class="text-right">Total Créditos</th>
                    <th class="text-right">Total Débitos</th>
                    <th class="text-right">Saldo Final</th>
                </tr>
            </thead>
            <tbody>
                ${tableRows}
                <tr class="total-row">
                    <td>TOTAL GERAL</td>
                    <td class="text-right">${formatCurrency(totalPrev)}</td>
                    <td class="text-right positive">${formatCurrency(totalIncome)}</td>
                    <td class="text-right negative">${formatCurrency(totalExpense)}</td>
                    <td class="text-right ${totalBalance >= 0 ? 'positive' : 'negative'}">${formatCurrency(totalBalance)}</td>
                </tr>
            </tbody>
        </table>

        <div class="signatures" style="margin-top:80px;">
            <div><div class="signature-line">Presidente do Conselho Escolar (Diretor)</div></div>
            <div><div class="signature-line">Tesoureiro do Conselho Escolar</div></div>
        </div>
    </body></html>`;
};

// ==================================
// PRINT HELPERS
// ==================================
export const printClosureDocument = (html: string, title: string) => {
    printDocument(html, title);
};
