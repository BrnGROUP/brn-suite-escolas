import { ProgramClosureDocumentBundle } from '../closureDocTypes';
import { escapeHtml, fmtDateBR, fmtNum, wrapPrintHtml } from './sharedPrintStyles';
import { formatCPF, formatRG } from '../../formatUtils';

export const renderParecerFiscalSheet = (bundle: ProgramClosureDocumentBundle): string => {
    const { school, programName, year, semesterText, dateStart, dateEnd, summary, isFederal } = bundle;
    const councilName = escapeHtml((school.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school.name}`).toUpperCase());
    const cnpj = escapeHtml(school.cnpj || '—');
    const programLabel = escapeHtml(programName.toUpperCase());
    const returnEntity = isFederal ? 'FNDE' : 'SEDUC';

    const members = [0, 1, 2, 3].map((idx) => {
        const found = Array.isArray(school.fiscal_council)
            ? school.fiscal_council.find((m) => Number(m?.order) === idx + 1) || school.fiscal_council[idx]
            : null;
        return {
            order: idx + 1,
            name: found?.name || '',
            address: found?.address || '',
            rg: formatRG(found?.rg || ''),
            cpf: formatCPF(found?.cpf || ''),
        };
    });

    const cellMoney = (v: number, showZero = false) => {
        if (!showZero && Math.abs(v) < 0.005) return '';
        return `<div style="display:flex;justify-content:space-between;"><span>R$</span><span>${fmtNum(v)}</span></div>`;
    };

    return `
    <div class="doc-sheet portrait page-break" style="padding:7mm 11mm;page-break-inside:avoid;break-inside:avoid;">
      <div style="font-family:'Calibri',Arial,sans-serif;color:#000;font-size:9.5pt;line-height:1.25;">
        <!-- Top Identification Box -->
        <table style="width:100%;border-collapse:collapse;margin-bottom:10px;font-size:9.5pt;">
          <tr>
            <td style="border:1px solid #000;padding:4px 7px;width:68%;vertical-align:top;">
              <div style="font-weight:700;font-size:9pt;">UNIDADE EXECUTORA:</div>
              <div style="text-align:center;margin-top:3px;font-weight:600;">${councilName}</div>
            </td>
            <td style="border:1px solid #000;padding:4px 7px;width:32%;vertical-align:top;">
              <div style="font-weight:700;font-size:9pt;">CNPJ:</div>
              <div style="text-align:center;margin-top:3px;">${cnpj}</div>
            </td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:4px 7px;vertical-align:top;">
              <div style="font-weight:700;font-size:9pt;">RECURSO</div>
              <div style="text-align:center;margin-top:3px;font-weight:600;">${programLabel}</div>
            </td>
            <td style="border:1px solid #000;padding:4px 7px;vertical-align:top;">
              <div style="font-weight:700;font-size:9pt;">EXERCÍCIO</div>
              <div style="display:flex;justify-content:space-around;margin-top:3px;font-weight:700;">
                <span>${year}</span>
                <span style="font-weight:400;">${semesterText}</span>
              </div>
            </td>
          </tr>
        </table>

        <h1 style="text-align:center;font-family:'Times New Roman',Georgia,serif;font-size:15.5pt;font-weight:700;letter-spacing:0.5px;margin:4px 0 8px 0;">
          PARECER DO CONSELHO FISCAL
        </h1>

        <p style="margin:0 0 10px 0;font-size:9.5pt;line-height:1.35;">
          O Conselho Fiscal desta Unidade Executora recomenda a aprovação da prestação de contas dos recursos do
          <strong>${programLabel}</strong> referente ao período compreendido entre
          <strong>${fmtDateBR(dateStart)}</strong> a <strong>${fmtDateBR(dateEnd)}</strong>, conforme demonstração abaixo:
        </p>

        <!-- Financial Execution Summary Table -->
        <table style="width:100%;border-collapse:collapse;font-size:9.2pt;margin-bottom:14px;">
          <thead>
            <tr>
              <th style="border:1px solid #000;padding:3px 7px;text-align:left;font-weight:600;width:58%;">DESCRIÇÃO DA EXECUÇÃO DO RECURSO</th>
              <th style="border:1px solid #000;padding:3px 7px;text-align:center;font-weight:600;width:21%;">Custeio</th>
              <th style="border:1px solid #000;padding:3px 7px;text-align:center;font-weight:600;width:21%;">Capital</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="border:1px solid #000;padding:2.5px 7px;">Saldo do Exercício Anterior</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.previousCusteio)}</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.previousCapital)}</td>
            </tr>
            <tr>
              <td style="border:1px solid #000;padding:2.5px 7px;">Valor Recebido no Exercício</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.creditedCusteio)}</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.creditedCapital)}</td>
            </tr>
            <tr>
              <td style="border:1px solid #000;padding:2.5px 7px;">Recursos Próprios</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.ownResourcesCusteio)}</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.ownResourcesCapital)}</td>
            </tr>
            <tr>
              <td style="border:1px solid #000;padding:2.5px 7px;">Rendimentos Provenientes de Aplicações Financeiras</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.yieldsCusteio)}</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.yieldsCapital)}</td>
            </tr>
            <tr>
              <td style="border:1px solid #000;padding:2.5px 7px;">( - ) Recursos Devolvidos à ${returnEntity}</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.returnedCusteio)}</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.returnedCapital)}</td>
            </tr>
            <tr>
              <td style="border:1px solid #000;padding:2.5px 7px;">Receita Total</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.totalRevenueCusteio, true)}</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.totalRevenueCapital, true)}</td>
            </tr>
            <tr>
              <td style="border:1px solid #000;padding:2.5px 7px;">Despesa Realizada</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.expenseCusteio, true)}</td>
              <td style="border:1px solid #000;padding:2.5px 7px;">${cellMoney(summary.expenseCapital, true)}</td>
            </tr>
            <tr style="font-weight:700;">
              <td style="border:1px solid #000;padding:3px 7px;">Saldo Final</td>
              <td style="border:1px solid #000;padding:3px 7px;">${cellMoney(summary.finalBalanceCusteio, true)}</td>
              <td style="border:1px solid #000;padding:3px 7px;">${cellMoney(summary.finalBalanceCapital, true)}</td>
            </tr>
            <tr>
              <td style="border:none;"></td>
              <td colspan="2" style="border:1px solid #000;padding:3px 7px;font-weight:700;background:#f1f5f9;">
                <div style="display:flex;justify-content:space-between;"><span>R$</span><span>${fmtNum(summary.finalBalanceTotal)}</span></div>
              </td>
            </tr>
          </tbody>
        </table>

        <!-- 4 Fiscal Council Members Signatures (generous signature spacing while staying strictly on 1 A4 page) -->
        <div style="display:flex;flex-direction:column;gap:28px;margin-top:22px;">
          ${members
            .map(
                (m) => `
            <div style="font-size:9.2pt;line-height:1.28;page-break-inside:avoid;break-inside:avoid;">
              <div style="display:flex;align-items:flex-end;gap:10px;margin-bottom:4px;">
                <span style="width:132px;font-weight:600;flex-shrink:0;">${m.order}º Conselheiro Fiscal</span>
                <div style="flex:1;border-bottom:1px solid #000;height:24px;"></div>
              </div>
              <div style="padding-left:78px;display:grid;grid-template-columns:58px 1fr;row-gap:1.5px;">
                <strong>Nome:</strong><span>${escapeHtml(m.name || '')}</span>
                <strong>End.:</strong><span>${escapeHtml(m.address || '')}</span>
                <strong>RG. nº.</strong><span>${escapeHtml(m.rg || '')}</span>
                <strong>CPF nº</strong><span>${escapeHtml(m.cpf || '')}</span>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </div>
    </div>`;
};

export const generateParecerFiscalHTML = (bundle: ProgramClosureDocumentBundle): string =>
    wrapPrintHtml({
        title: `Parecer_Conselho_Fiscal_${bundle.programName}_${bundle.semesterLabel}_${bundle.school.name}`,
        orientation: 'portrait',
        bodyHtml: renderParecerFiscalSheet(bundle),
    });
