import { formatCNPJ } from '../../printUtils';
import { ClosurePaymentRow, ProgramClosureDocumentBundle } from '../closureDocTypes';
import {
    escapeHtml,
    fmtDateBR,
    fmtLongDateBR,
    fmtNum,
    formatCityUF,
    renderProgramInstitutionalHeader,
    wrapPrintHtml,
} from './sharedPrintStyles';

const ROWS_PER_PAGE = 20;

export const renderDemonstrativoExecucaoSheets = (bundle: ProgramClosureDocumentBundle): string => {
    const { school, programName, year, semesterText, dateStart, dateEnd, issueDate, summary, payments, isFederal } = bundle;
    const councilName = escapeHtml((school.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school.name}`).toUpperCase());
    const cityUF = escapeHtml(formatCityUF(school.city, school.uf));
    const ufName = (school.uf || 'AL').toUpperCase() === 'AL' ? 'ALAGOAS' : escapeHtml((school.uf || '').toUpperCase());
    const entityLabel = isFederal ? 'FNDE' : 'SEDUC';
    const headerBrand = renderProgramInstitutionalHeader(programName, isFederal);

    const chunks: ClosurePaymentRow[][] = [];
    if (payments.length === 0) {
        chunks.push([]);
    } else {
        for (let i = 0; i < payments.length; i += ROWS_PER_PAGE) {
            chunks.push(payments.slice(i, i + ROWS_PER_PAGE));
        }
    }

    const totalTariffs = summary.bankTariffsCusteio + summary.bankTariffsCapital;

    return chunks
        .map((chunk, pageIdx) => {
            const isLastPage = pageIdx === chunks.length - 1;
            const paddedRows: (ClosurePaymentRow | null)[] = [...chunk];
            const targetRowCount = isLastPage ? Math.max(12, Math.min(ROWS_PER_PAGE, chunk.length + 2)) : ROWS_PER_PAGE;
            while (paddedRows.length < targetRowCount) {
                paddedRows.push(null);
            }

            const paymentRowsHtml = paddedRows
                .map((row, idx) => {
                    const itemNum = pageIdx * ROWS_PER_PAGE + idx + 1;
                    if (!row) {
                        return `
                        <tr style="height:17px;">
                          <td style="border:1px solid #000;text-align:center;color:#555;">.${itemNum}</td>
                          <td style="border:1px solid #000;"></td>
                          <td style="border:1px solid #000;"></td>
                          <td style="border:1px solid #000;"></td>
                          <td style="border:1px solid #000;"></td>
                          <td style="border:1px solid #000;"></td>
                          <td style="border:1px solid #000;"></td>
                          <td style="border:1px solid #000;"></td>
                          <td style="border:1px solid #000;"></td>
                          <td style="border:1px solid #000;"></td>
                          <td style="border:1px solid #000;"></td>
                          <td style="border:1px solid #000;"></td>
                          <td style="border:1px solid #000;"></td>
                        </tr>`;
                    }
                    const isCapRow = row.capitalValue > 0 && row.custeioValue === 0;
                    const rowBg = isCapRow ? 'background:#d9d9d9;' : '';
                    return `
                    <tr style="height:17px;${rowBg}">
                      <td style="border:1px solid #000;text-align:center;">.${row.item}</td>
                      <td style="border:1px solid #000;padding:1px 3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:165px;">${escapeHtml(row.supplierName)}</td>
                      <td style="border:1px solid #000;text-align:center;white-space:nowrap;padding:1px 2px;">${escapeHtml(row.supplierCnpj ? formatCNPJ(row.supplierCnpj) : '')}</td>
                      <td style="border:1px solid #000;padding:1px 3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px;">${escapeHtml(row.description)}</td>
                      <td style="border:1px solid #000;text-align:center;">${row.origin}</td>
                      <td style="border:1px solid #000;text-align:center;">${row.natureCode}</td>
                      <td style="border:1px solid #000;text-align:center;${row.docType === 'NFS-e' ? 'background:#94a3b8;font-weight:700;' : ''}">${row.docType}</td>
                      <td style="border:1px solid #000;text-align:center;">${escapeHtml(row.docNumber)}</td>
                      <td style="border:1px solid #000;text-align:center;white-space:nowrap;">${fmtDateBR(row.docDate)}</td>
                      <td style="border:1px solid #000;text-align:center;white-space:nowrap;">${escapeHtml(row.paymentAuth)}</td>
                      <td style="border:1px solid #000;text-align:center;white-space:nowrap;">${fmtDateBR(row.paymentDate)}</td>
                      <td style="border:1px solid #000;text-align:right;padding:1px 3px;white-space:nowrap;">${row.custeioValue > 0 ? fmtNum(row.custeioValue) : ''}</td>
                      <td style="border:1px solid #000;text-align:right;padding:1px 3px;white-space:nowrap;">${row.capitalValue > 0 ? fmtNum(row.capitalValue) : ''}</td>
                    </tr>`;
                })
                .join('');

            const moneyCell = (val: number) =>
                `<div style="display:flex;justify-content:space-between;padding:0 3px;"><span>R$</span><span>${fmtNum(val, true)}</span></div>`;

            return `
            <div class="doc-sheet landscape page-break">
              <div style="font-family:Arial,sans-serif;color:#000;font-size:7.5pt;">
                <!-- Header -->
                <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:4px;">
                  <div>${headerBrand}</div>
                  <div style="font-size:8.5pt;font-weight:600;">
                    PRESTAÇÃO DE CONTAS ${chunks.length > 1 ? `(Folha ${pageIdx + 1}/${chunks.length})` : ''}
                  </div>
                </div>

                <div style="text-align:center;font-weight:700;font-size:9pt;margin-bottom:4px;">
                  DEMONSTRATIVO DA EXECUÇÃO DA RECEITA E DA DESPESA E DE PAGAMENTOS EFETUADOS
                </div>

                <!-- BLOCO 1 -->
                <table style="width:100%;border-collapse:collapse;border:1.2px solid #000;margin-bottom:3px;font-size:7.5pt;">
                  <tr>
                    <td colspan="3" style="background:#cbd5e1;border:1px solid #000;padding:1.5px 5px;font-weight:700;">BLOCO 1 - IDENTIFICAÇÃO</td>
                  </tr>
                  <tr>
                    <td colspan="2" style="border:1px solid #000;padding:1.5px 5px;width:82%;">
                      <div style="font-size:6.5pt;font-weight:700;">01 - Programa/Ação</div>
                      <div style="text-align:center;font-size:8pt;">${escapeHtml(programName.toUpperCase())}</div>
                    </td>
                    <td style="border:1px solid #000;padding:1.5px 5px;width:18%;">
                      <div style="font-size:6.5pt;font-weight:700;">02 - Exercício</div>
                      <div style="display:flex;justify-content:space-around;font-size:8pt;font-weight:700;">
                        <span>${year}</span><span>${semesterText}</span>
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td style="border:1px solid #000;padding:1.5px 5px;width:60%;">
                      <div style="font-size:6.5pt;font-weight:700;">03 - Nome</div>
                      <div style="text-align:center;font-size:8pt;">${councilName}</div>
                    </td>
                    <td style="border:1px solid #000;padding:1.5px 5px;width:22%;">
                      <div style="font-size:6.5pt;font-weight:700;">04 - Número do CNPJ</div>
                      <div style="text-align:center;font-size:8pt;">${escapeHtml(school.cnpj || '')}</div>
                    </td>
                    <td style="border:1px solid #000;padding:1.5px 5px;"></td>
                  </tr>
                  <tr>
                    <td style="border:1px solid #000;padding:1.5px 5px;">
                      <div style="font-size:6.5pt;font-weight:700;">05 - Endereço</div>
                      <div style="text-align:center;font-size:7.5pt;">${escapeHtml((school.address || '').toUpperCase())}</div>
                    </td>
                    <td style="border:1px solid #000;padding:1.5px 5px;">
                      <div style="font-size:6.5pt;font-weight:700;">06 - Município</div>
                      <div style="text-align:center;font-size:7.5pt;">${cityUF}</div>
                    </td>
                    <td style="border:1px solid #000;padding:1.5px 5px;">
                      <div style="font-size:6.5pt;font-weight:700;">07 - UF</div>
                      <div style="text-align:center;font-size:7.5pt;">${ufName}</div>
                    </td>
                  </tr>
                </table>

                <!-- BLOCO 2 -->
                <table style="width:100%;border-collapse:collapse;border:1.2px solid #000;margin-bottom:3px;font-size:7pt;">
                  <tr>
                    <td colspan="10" style="background:#cbd5e1;border:1px solid #000;padding:1.5px 5px;font-weight:700;font-size:7.5pt;">
                      BLOCO 2 - SÍNTESE DA EXECUÇÃO DA RECEITA E DA DESPESA (R$)
                    </td>
                  </tr>
                  <tr style="font-weight:700;font-size:6.5pt;">
                    <td colspan="2" style="border:1px solid #000;padding:1px 3px;">08 - Saldo Reprogramado do Exercício Anterior</td>
                    <td colspan="2" style="border:1px solid #000;padding:1px 3px;">09 - Valor Creditado pela ${entityLabel}</td>
                    <td colspan="2" style="border:1px solid #000;padding:1px 3px;">10 - Recursos Próprios</td>
                    <td colspan="2" style="border:1px solid #000;padding:1px 3px;">11 - Rendimentos de Aplicação Financeira</td>
                    <td colspan="2" style="border:1px solid #000;padding:1px 3px;">12 - Devolução de Recursos à ${entityLabel} (-)</td>
                  </tr>
                  <tr style="text-align:center;font-size:6.5pt;">
                    <td style="border:1px solid #000;width:10%;">Custeio</td><td style="border:1px solid #000;width:10%;">Capital</td>
                    <td style="border:1px solid #000;width:10%;">Custeio</td><td style="border:1px solid #000;width:10%;">Capital</td>
                    <td style="border:1px solid #000;width:10%;">Custeio</td><td style="border:1px solid #000;width:10%;">Capital</td>
                    <td style="border:1px solid #000;width:10%;">Custeio</td><td style="border:1px solid #000;width:10%;">Capital</td>
                    <td style="border:1px solid #000;width:10%;">Custeio</td><td style="border:1px solid #000;width:10%;">Capital</td>
                  </tr>
                  <tr style="height:20px;">
                    <td style="border:1px solid #000;">${moneyCell(summary.previousCusteio)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.previousCapital)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.creditedCusteio)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.creditedCapital)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.ownResourcesCusteio)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.ownResourcesCapital)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.yieldsCusteio)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.yieldsCapital)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.returnedCusteio)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.returnedCapital)}</td>
                  </tr>
                  <tr style="font-weight:700;font-size:6.5pt;">
                    <td colspan="2" style="border:1px solid #000;padding:1px 3px;">13 - Valor Total da Receita</td>
                    <td colspan="2" style="border:1px solid #000;padding:1px 3px;">14 - Valor da Despesa Realizada (-)</td>
                    <td colspan="2" style="border:1px solid #000;padding:1px 3px;">15 - Saldo a Reprogramar para o Exercício Seguinte</td>
                    <td colspan="2" style="border:1px solid #000;padding:1px 3px;">16 - Saldo Devolvido</td>
                    <td style="border:1px solid #000;padding:1px 3px;">17 - Período de Execução</td>
                    <td style="border:1px solid #000;padding:1px 3px;">18 - Nº de Escolas Atendidas</td>
                  </tr>
                  <tr style="text-align:center;font-size:6.5pt;">
                    <td style="border:1px solid #000;">Custeio</td><td style="border:1px solid #000;">Capital</td>
                    <td style="border:1px solid #000;">Custeio</td><td style="border:1px solid #000;">Capital</td>
                    <td style="border:1px solid #000;">Custeio</td><td style="border:1px solid #000;">Capital</td>
                    <td style="border:1px solid #000;">Custeio</td><td style="border:1px solid #000;">Capital</td>
                    <td rowspan="2" style="border:1px solid #000;vertical-align:middle;font-size:7pt;">
                      ${fmtDateBR(dateStart)}<br/>a<br/>${fmtDateBR(dateEnd)}
                    </td>
                    <td rowspan="2" style="border:1px solid #000;vertical-align:middle;font-size:8pt;font-weight:700;">01</td>
                  </tr>
                  <tr style="height:20px;">
                    <td style="border:1px solid #000;">${moneyCell(summary.totalRevenueCusteio)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.totalRevenueCapital)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.expenseCusteio)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.expenseCapital)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.toReprogramCusteio)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.toReprogramCapital)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.returnedBalanceCusteio)}</td>
                    <td style="border:1px solid #000;">${moneyCell(summary.returnedBalanceCapital)}</td>
                  </tr>
                </table>

                <!-- BLOCO 3 -->
                <table style="width:100%;border-collapse:collapse;border:1.2px solid #000;margin-bottom:3px;font-size:7pt;">
                  <tr>
                    <td colspan="13" style="background:#cbd5e1;border:1px solid #000;padding:1.5px 5px;font-weight:700;font-size:7.5pt;">
                      BLOCO 3 - PAGAMENTOS EFETUADOS
                    </td>
                  </tr>
                  <tr style="font-weight:700;text-align:center;font-size:6.5pt;">
                    <td rowspan="2" style="border:1px solid #000;width:3.5%;">19 - Item</td>
                    <td rowspan="2" style="border:1px solid #000;width:16%;">20 - Nome do Favorecido</td>
                    <td rowspan="2" style="border:1px solid #000;width:10%;">21 - CNPJ ou CPF</td>
                    <td rowspan="2" style="border:1px solid #000;width:18%;">22 - Tipo de bens e materiais adquiridos ou serviços contratados</td>
                    <td rowspan="2" style="border:1px solid #000;width:5%;">23 - Origem R$ (*)</td>
                    <td rowspan="2" style="border:1px solid #000;width:4%;">24 - Nat. Despesa</td>
                    <td colspan="3" style="border:1px solid #000;width:14%;">25 - Documento</td>
                    <td colspan="2" style="border:1px solid #000;width:15.5%;">26 - Pagamento</td>
                    <td colspan="2" style="border:1px solid #000;width:14%;">27 - Valor (R$)</td>
                  </tr>
                  <tr style="font-weight:700;text-align:center;font-size:6.5pt;">
                    <td style="border:1px solid #000;">Tipo</td>
                    <td style="border:1px solid #000;">Número</td>
                    <td style="border:1px solid #000;">Data</td>
                    <td style="border:1px solid #000;">CH/EQ/AUTOR</td>
                    <td style="border:1px solid #000;">Data</td>
                    <td style="border:1px solid #000;">Custeio</td>
                    <td style="border:1px solid #000;">Capital</td>
                  </tr>
                  ${paymentRowsHtml}
                  ${
                      isLastPage
                          ? `
                  <tr style="height:18px;font-weight:700;">
                    <td style="border:1px solid #000;"></td>
                    <td style="border:1px solid #000;text-align:center;">TARIFAS BANCÁRIAS</td>
                    <td colspan="9" style="border:1px solid #000;"></td>
                    <td style="border:1px solid #000;text-align:right;padding:1px 3px;">${summary.bankTariffsCusteio > 0 || totalTariffs === 0 ? fmtNum(summary.bankTariffsCusteio) : ''}</td>
                    <td style="border:1px solid #000;text-align:right;padding:1px 3px;">${summary.bankTariffsCapital > 0 ? fmtNum(summary.bankTariffsCapital) : ''}</td>
                  </tr>
                  <tr style="height:18px;font-weight:700;">
                    <td colspan="11" style="border:1px solid #000;padding:1px 5px;">28 - TOTAL</td>
                    <td style="border:1px solid #000;text-align:right;padding:1px 3px;">${fmtNum(summary.expenseCusteio)}</td>
                    <td style="border:1px solid #000;text-align:right;padding:1px 3px;">${fmtNum(summary.expenseCapital)}</td>
                  </tr>
                  <tr style="height:18px;font-weight:700;">
                    <td colspan="11" style="border:1px solid #000;padding:1px 5px;">29 - ACUMULADO</td>
                    <td colspan="2" style="border:1px solid #000;text-align:right;padding:1px 3px;">${fmtNum(summary.expenseTotal)}</td>
                  </tr>`
                          : ''
                  }
                </table>

                <!-- BLOCO 4 -->
                <table style="width:100%;border-collapse:collapse;border:1.2px solid #000;font-size:7.5pt;">
                  <tr>
                    <td colspan="3" style="background:#cbd5e1;border:1px solid #000;padding:1.5px 5px;font-weight:700;">BLOCO 4 - AUTENTICAÇÃO</td>
                  </tr>
                  <tr style="height:44px;vertical-align:bottom;text-align:center;">
                    <td style="border:1px solid #000;padding:4px 8px;width:24%;background:#e2e8f0;">
                      <div>${cityUF}</div>
                      <div>${escapeHtml(fmtLongDateBR(issueDate))}</div>
                      <div style="font-size:6.5pt;margin-top:2px;">Local e Data</div>
                    </td>
                    <td style="border:1px solid #000;padding:4px 16px;width:43%;">
                      <div style="font-weight:700;margin-bottom:4px;">${escapeHtml(school.director || '')}</div>
                      <div style="font-size:6.5pt;border-top:1px solid #000;padding-top:2px;">Nome do(a) Dirigente ou do Representante Legal</div>
                    </td>
                    <td style="border:1px solid #000;padding:4px 16px;width:33%;">
                      <div style="height:16px;"></div>
                      <div style="font-size:6.5pt;border-top:1px solid #000;padding-top:2px;">Assinatura do(a) Dirigente ou do Representante Legal</div>
                    </td>
                  </tr>
                </table>
              </div>
            </div>`;
        })
        .join('');
};

export const generateDemonstrativoExecucaoHTML = (bundle: ProgramClosureDocumentBundle): string =>
    wrapPrintHtml({
        title: `Demonstrativo_Execucao_${bundle.programName}_${bundle.semesterLabel}_${bundle.school.name}`,
        orientation: 'landscape',
        bodyHtml: renderDemonstrativoExecucaoSheets(bundle),
    });
