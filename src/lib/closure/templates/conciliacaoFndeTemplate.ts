import { ProgramClosureDocumentBundle } from '../closureDocTypes';
import {
    escapeHtml,
    fmtDateBR,
    fmtLongDateBR,
    fmtNum,
    formatCityUF,
    renderProgramInstitutionalHeader,
    wrapPrintHtml,
} from './sharedPrintStyles';

export const renderConciliacaoFndeSheet = (bundle: ProgramClosureDocumentBundle): string => {
    const { school, programName, year, issueDate, conciliacao, isFederal } = bundle;
    const councilName = escapeHtml((school.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school.name}`).toUpperCase());
    const cityUF = escapeHtml(formatCityUF(school.city, school.uf));
    const uf = escapeHtml((school.uf || 'AL').toUpperCase());

    const maxRows = Math.max(
        1,
        conciliacao.unlistedCredits.length,
        conciliacao.unlistedDebits.length,
        conciliacao.restosAPagar.length
    );

    const creditLinesHtml =
        conciliacao.unlistedCredits.length > 0
            ? conciliacao.unlistedCredits.map((c) => `<div style="margin-bottom:6px;">${escapeHtml(c.history)}</div>`).join('')
            : '';
    const creditValsHtml =
        conciliacao.unlistedCredits.length > 0
            ? conciliacao.unlistedCredits.map((c) => `<div style="margin-bottom:6px;">${fmtNum(c.value)}</div>`).join('')
            : '-';

    const debitLinesHtml =
        conciliacao.unlistedDebits.length > 0
            ? conciliacao.unlistedDebits.map((d) => `<div style="margin-bottom:6px;">${escapeHtml(d.history)}</div>`).join('')
            : '';
    const debitValsHtml =
        conciliacao.unlistedDebits.length > 0
            ? conciliacao.unlistedDebits.map((d) => `<div style="margin-bottom:6px;">${fmtNum(d.value)}</div>`).join('')
            : '-';

    const restosLinesHtml =
        conciliacao.restosAPagar.length > 0
            ? conciliacao.restosAPagar.map((r) => `<div style="margin-bottom:6px;">${escapeHtml(r.history)}</div>`).join('')
            : '<div style="text-align:center;">-</div>';
    const restosValsHtml =
        conciliacao.restosAPagar.length > 0
            ? conciliacao.restosAPagar.map((r) => `<div style="margin-bottom:6px;">${fmtNum(r.value)}</div>`).join('')
            : '-';

    void maxRows;

    return `
    <div class="doc-sheet landscape page-break">
      <div style="font-family:Arial,sans-serif;color:#000;font-size:9pt;">
        <!-- Program-aware Header (Federal FNDE vs Estadual Alagoas/SEDUC + Sigla) -->
        <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:6px;">
          <div>
            ${renderProgramInstitutionalHeader(programName, isFederal, { showEntitySubtitle: true })}
          </div>
          <div style="font-size:9pt;font-weight:600;">PRESTAÇÃO DE CONTAS</div>
        </div>

        <div style="text-align:center;font-weight:700;font-size:10.5pt;margin:4px 0 6px 0;">
          CONCILIAÇÃO BANCÁRIA
        </div>

        <!-- BLOCO 1 -->
        <table style="width:100%;border-collapse:collapse;border:1.5px solid #000;margin-bottom:4px;">
          <tr>
            <td colspan="3" style="background:#cbd5e1;border:1px solid #000;padding:2px 6px;font-weight:700;font-size:8.5pt;">
              BLOCO 1 - IDENTIFICAÇÃO
            </td>
          </tr>
          <tr>
            <td colspan="2" style="border:1px solid #000;padding:2px 6px;width:85%;">
              <div style="font-size:7pt;font-weight:700;">01 - Programa/Ação</div>
              <div style="font-size:9pt;padding:2px 0;">${escapeHtml(programName.toUpperCase())}</div>
            </td>
            <td style="border:1px solid #000;padding:2px 6px;width:15%;text-align:center;">
              <div style="font-size:7pt;font-weight:700;text-align:left;">02 - Exercício</div>
              <div style="font-size:9.5pt;font-weight:600;padding:2px 0;">${year}</div>
            </td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;width:62%;">
              <div style="font-size:7pt;font-weight:700;">03 - Nome da Razão Social</div>
              <div style="font-size:9pt;padding:2px 0;">${councilName}</div>
            </td>
            <td colspan="2" style="border:1px solid #000;padding:2px 6px;width:38%;text-align:center;">
              <div style="font-size:7pt;font-weight:700;text-align:left;">04 - Número do CNPJ</div>
              <div style="font-size:9.5pt;padding:2px 0;">${escapeHtml(school.cnpj || '')}</div>
            </td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">
              <div style="font-size:7pt;font-weight:700;">05 - Endereço</div>
              <div style="font-size:8.5pt;padding:2px 0;">${escapeHtml((school.address || '').toUpperCase())}</div>
            </td>
            <td style="border:1px solid #000;padding:2px 6px;width:23%;">
              <div style="font-size:7pt;font-weight:700;">06 - Município</div>
              <div style="font-size:8.5pt;padding:2px 0;">${cityUF}</div>
            </td>
            <td style="border:1px solid #000;padding:2px 6px;width:15%;text-align:center;">
              <div style="font-size:7pt;font-weight:700;text-align:left;">07 - UF</div>
              <div style="font-size:8.5pt;padding:2px 0;">${uf}</div>
            </td>
          </tr>
        </table>

        <!-- BLOCO 2 -->
        <table style="width:100%;border-collapse:collapse;border:1.5px solid #000;margin-bottom:4px;">
          <tr>
            <td colspan="5" style="background:#cbd5e1;border:1px solid #000;padding:2px 6px;font-weight:700;font-size:8.5pt;">
              BLOCO 2 - IDENTIFICAÇÃO BANCÁRIA E SALDO
            </td>
          </tr>
          <tr>
            <td rowspan="2" style="border:1px solid #000;padding:2px 6px;width:20%;vertical-align:top;">
              <div style="font-size:7pt;font-weight:700;">08 - Banco</div>
              <div style="font-size:9pt;padding:8px 0 2px 0;">${escapeHtml(conciliacao.bankName)}</div>
            </td>
            <td rowspan="2" style="border:1px solid #000;padding:2px 6px;width:20%;vertical-align:top;">
              <div style="font-size:7pt;font-weight:700;">09 - Cód. Da Agência</div>
              <div style="font-size:9pt;padding:8px 0 2px 0;">${escapeHtml(conciliacao.agency)}</div>
            </td>
            <td rowspan="2" style="border:1px solid #000;padding:2px 6px;width:22%;vertical-align:top;">
              <div style="font-size:7pt;font-weight:700;">10 - Nº da Conta Corrente</div>
              <div style="font-size:9pt;padding:8px 0 2px 0;">${escapeHtml(conciliacao.accountNumber)}</div>
            </td>
            <td colspan="2" style="border:1px solid #000;padding:2px 6px;text-align:center;font-size:7pt;font-weight:700;">
              11 - Saldo do Extrato Bancário
            </td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;width:19%;text-align:center;">
              <div style="font-size:7pt;">Data</div>
              <div style="font-size:10pt;padding:4px 0;">${fmtDateBR(conciliacao.statementDate)}</div>
            </td>
            <td style="border:1px solid #000;padding:2px 6px;width:19%;text-align:right;">
              <div style="font-size:7pt;text-align:center;">Valor (R$)</div>
              <div style="font-size:10pt;padding:4px 0;font-weight:600;">${fmtNum(conciliacao.statementBalance)}</div>
            </td>
          </tr>
        </table>

        <!-- BLOCO 3 -->
        <table style="width:100%;border-collapse:collapse;border:1.5px solid #000;margin-bottom:4px;">
          <tr>
            <td colspan="7" style="background:#cbd5e1;border:1px solid #000;padding:2px 6px;font-weight:700;font-size:8.5pt;">
              BLOCO 3 - DEMONSTRAÇÃO CONTÁBIL / FINANCEIRA
            </td>
          </tr>
          <tr style="font-size:7.5pt;font-weight:700;text-align:center;">
            <td colspan="2" style="border:1px solid #000;padding:2px 4px;width:28%;text-align:left;">12 - Créditos não Demonstrados no Extrato</td>
            <td colspan="2" style="border:1px solid #000;padding:2px 4px;width:28%;text-align:left;">13 - Débitos não Demonstrados no Extrato</td>
            <td colspan="2" style="border:1px solid #000;padding:2px 4px;width:30%;text-align:left;">14 - Restos a Pagar Processados</td>
            <td rowspan="2" style="border:1px solid #000;padding:2px 4px;width:14%;vertical-align:middle;">
              15 - Saldo Contábil<br/>(11 + 12) - (13 + 14)
            </td>
          </tr>
          <tr style="font-size:7.5pt;font-weight:700;text-align:center;">
            <td style="border:1px solid #000;padding:2px 4px;width:19%;">Histórico</td>
            <td style="border:1px solid #000;padding:2px 4px;width:9%;">Valor (R$)</td>
            <td style="border:1px solid #000;padding:2px 4px;width:19%;">Histórico</td>
            <td style="border:1px solid #000;padding:2px 4px;width:9%;">Valor (R$)</td>
            <td style="border:1px solid #000;padding:2px 4px;width:21%;">Histórico</td>
            <td style="border:1px solid #000;padding:2px 4px;width:9%;">Valor (R$)</td>
          </tr>
          <tr style="height:210px;vertical-align:top;">
            <td style="border:1px solid #000;padding:12px 6px;font-size:9.5pt;">${creditLinesHtml}</td>
            <td style="border:1px solid #000;padding:12px 6px;text-align:right;font-size:9.5pt;">${creditValsHtml}</td>
            <td style="border:1px solid #000;padding:12px 6px;font-size:9.5pt;">${debitLinesHtml}</td>
            <td style="border:1px solid #000;padding:12px 6px;text-align:right;font-size:9.5pt;">${debitValsHtml}</td>
            <td style="border:1px solid #000;padding:12px 6px;font-size:9.5pt;">${restosLinesHtml}</td>
            <td style="border:1px solid #000;padding:12px 6px;text-align:right;font-size:9.5pt;">${restosValsHtml}</td>
            <td style="border:1px solid #000;padding:12px 6px;text-align:right;font-size:10pt;font-weight:600;">${fmtNum(conciliacao.accountingBalance)}</td>
          </tr>
          <tr style="font-weight:700;font-size:9.5pt;">
            <td style="border:1px solid #000;padding:3px 6px;background:#cbd5e1;">16 - TOTAL</td>
            <td style="border:1px solid #000;padding:3px 6px;text-align:right;">${fmtNum(conciliacao.totalCredits, true)}</td>
            <td style="border:1px solid #000;padding:3px 6px;background:#cbd5e1;"></td>
            <td style="border:1px solid #000;padding:3px 6px;text-align:right;">${fmtNum(conciliacao.totalDebits, true)}</td>
            <td style="border:1px solid #000;padding:3px 6px;background:#cbd5e1;"></td>
            <td style="border:1px solid #000;padding:3px 6px;text-align:right;">${fmtNum(conciliacao.totalRestos, true)}</td>
            <td style="border:1px solid #000;padding:3px 6px;text-align:right;">${fmtNum(conciliacao.accountingBalance)}</td>
          </tr>
        </table>

        <!-- BLOCO 4 -->
        <table style="width:100%;border-collapse:collapse;border:1.5px solid #000;">
          <tr>
            <td colspan="3" style="background:#cbd5e1;border:1px solid #000;padding:2px 6px;font-weight:700;font-size:8.5pt;">
              BLOCO 4 - AUTENTICAÇÃO
            </td>
          </tr>
          <tr style="height:52px;vertical-align:bottom;text-align:center;">
            <td style="border:1px solid #000;padding:6px 8px;width:33%;">
              <div style="font-size:9pt;margin-bottom:8px;">${cityUF} &nbsp;&nbsp;&nbsp;&nbsp; ${escapeHtml(fmtLongDateBR(issueDate))}</div>
              <div style="font-size:7.5pt;border-top:1px solid #94a3b8;padding-top:2px;">Local e Data</div>
            </td>
            <td style="border:1px solid #000;padding:6px 8px;width:34%;">
              <div style="font-size:9pt;margin-bottom:8px;">${escapeHtml(school.director || '')}</div>
              <div style="font-size:7.5pt;border-top:1px solid #94a3b8;padding-top:2px;">Nome do Dirigente ou do Representante Legal da UEX</div>
            </td>
            <td style="border:1px solid #000;padding:6px 8px;width:33%;">
              <div style="height:20px;"></div>
              <div style="font-size:7.5pt;border-top:1px solid #94a3b8;padding-top:2px;">Assinatura do Dirigente ou do Representante Legal da UEX</div>
            </td>
          </tr>
        </table>
      </div>
    </div>`;
};

export const generateConciliacaoFndeHTML = (bundle: ProgramClosureDocumentBundle): string =>
    wrapPrintHtml({
        title: `Conciliacao_Bancaria_${bundle.programName}_${bundle.semesterLabel}_${bundle.school.name}`,
        orientation: 'landscape',
        bodyHtml: renderConciliacaoFndeSheet(bundle),
    });
