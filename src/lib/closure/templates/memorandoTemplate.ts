import { numberToWords } from '../../printUtils';
import { ProgramClosureDocumentBundle } from '../closureDocTypes';
import { escapeHtml, fmtLongDateBR, fmtNum, formatCityUF, wrapPrintHtml } from './sharedPrintStyles';
import { resolveSecretaryVocative } from '../../../components/settings/ClosureDocConfigSection';

export const renderMemorandoSheet = (bundle: ProgramClosureDocumentBundle): string => {
    const { school, programName, year, semesterText, issueDate, memoNumber, summary, globalConfig, isFederal } = bundle;
    const councilName = escapeHtml((school.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school.name}`).toUpperCase());
    const cityUF = escapeHtml(formatCityUF(school.city, school.uf));
    const dateLong = escapeHtml(fmtLongDateBR(issueDate));
    const totalWords = escapeHtml(numberToWords(Math.max(0, summary.totalRevenueConsolidated)));
    const returnEntity = isFederal ? 'FNDE' : 'SEDUC';
    const programLabel = escapeHtml(programName.toUpperCase());
    const memoDisplay = memoNumber ? escapeHtml(memoNumber) : '________________';
    const vocative = escapeHtml(resolveSecretaryVocative(globalConfig));

    return `
    <div class="doc-sheet portrait page-break">
      <div style="font-family:'Calibri',Arial,sans-serif;font-size:12pt;line-height:1.45;color:#000;padding:8px 16px;">
        <div style="text-align:center;font-weight:700;font-size:12.5pt;letter-spacing:0.3px;margin-bottom:26px;">
          ${councilName}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:22px;">
          <div>Memorando. Nº ${memoDisplay}</div>
          <div>${cityUF}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${dateLong}</div>
        </div>

        <div style="margin-bottom:28px;">${vocative}</div>

        <div style="font-weight:700;margin-bottom:6px;">
          Encaminha-se a prestação de contas do ${programLabel} &nbsp;${year} &nbsp;${semesterText}
        </div>

        <div style="font-weight:700;margin-bottom:24px;">
          R$&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${fmtNum(summary.totalRevenueConsolidated)}&nbsp;&nbsp;&nbsp;${totalWords}
        </div>

        <div style="text-indent:48px;margin-bottom:8px;">
          Vale ressaltar que o montante supramencionado, ou seja, a receita total, corresponde à
        </div>

        <div style="font-weight:700;margin-bottom:4px;">
          R$&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${fmtNum(summary.totalRevenueConsolidated)}
        </div>
        <div style="font-weight:700;text-align:center;margin-bottom:24px;">
          ${totalWords}
        </div>

        <table style="width:100%;border-collapse:collapse;font-size:11pt;margin:16px 0 32px 0;">
          <thead>
            <tr>
              <th style="border:1px solid #000;padding:5px 8px;text-align:left;font-weight:600;width:62%;">DESCRIÇÃO DA EXECUÇÃO DO RECURSO</th>
              <th style="border:1px solid #000;padding:5px 8px;text-align:center;font-weight:600;width:19%;">Custeio</th>
              <th style="border:1px solid #000;padding:5px 8px;text-align:center;font-weight:600;width:19%;">Capital</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="border:1px solid #000;padding:4px 8px;">Saldo do Exercício Anterior</td>
              <td style="border:1px solid #000;padding:4px 8px;text-align:right;">${fmtNum(summary.previousCusteio)}</td>
              <td style="border:1px solid #000;padding:4px 8px;text-align:right;">${fmtNum(summary.previousCapital)}</td>
            </tr>
            <tr>
              <td style="border:1px solid #000;padding:4px 8px;">Valor Recebido no Exercício</td>
              <td style="border:1px solid #000;padding:4px 8px;text-align:right;">${fmtNum(summary.creditedCusteio)}</td>
              <td style="border:1px solid #000;padding:4px 8px;text-align:right;">${fmtNum(summary.creditedCapital)}</td>
            </tr>
            <tr>
              <td style="border:1px solid #000;padding:4px 8px;">Recursos Próprios</td>
              <td style="border:1px solid #000;padding:4px 8px;text-align:right;">${fmtNum(summary.ownResourcesCusteio)}</td>
              <td style="border:1px solid #000;padding:4px 8px;text-align:right;">${fmtNum(summary.ownResourcesCapital)}</td>
            </tr>
            <tr>
              <td style="border:1px solid #000;padding:4px 8px;">Rendimentos Provenientes de Aplicações Financeiras</td>
              <td style="border:1px solid #000;padding:4px 8px;text-align:right;">${fmtNum(summary.yieldsCusteio)}</td>
              <td style="border:1px solid #000;padding:4px 8px;text-align:right;">${fmtNum(summary.yieldsCapital)}</td>
            </tr>
            <tr>
              <td style="border:1px solid #000;padding:4px 8px;">( - ) Recursos Devolvidos à ${returnEntity}</td>
              <td style="border:1px solid #000;padding:4px 8px;text-align:right;">${fmtNum(summary.returnedCusteio)}</td>
              <td style="border:1px solid #000;padding:4px 8px;text-align:right;">${fmtNum(summary.returnedCapital)}</td>
            </tr>
            <tr>
              <td style="border:1px solid #000;padding:4px 8px;">Receita Total</td>
              <td style="border:1px solid #000;padding:4px 8px;text-align:right;">${fmtNum(summary.totalRevenueCusteio)}</td>
              <td style="border:1px solid #000;padding:4px 8px;text-align:right;">${fmtNum(summary.totalRevenueCapital)}</td>
            </tr>
            <tr>
              <td style="border:1px solid #000;padding:5px 8px;">Receita total consolidada</td>
              <td colspan="2" style="border:1px solid #000;padding:5px 8px;text-align:center;font-weight:700;">${fmtNum(summary.totalRevenueConsolidated)}</td>
            </tr>
          </tbody>
        </table>

        <div style="text-indent:48px;margin-bottom:28px;">
          Na oportunidade reiteramos os nossos protestos de elevada estima e consideração.
        </div>

        <div style="margin-bottom:54px;">Atenciosamente,</div>

        <div style="width:360px;margin:0 auto 56px auto;text-align:center;">
          <div style="border-top:1px solid #000;padding-top:6px;font-family:'Times New Roman',Georgia,serif;font-size:11.5pt;">
            PRESIDENTE DA UNIDADE EXECUTORA
          </div>
          ${school.director ? `<div style="font-size:10pt;color:#333;margin-top:2px;">${escapeHtml(school.director)}</div>` : ''}
        </div>

        <div style="font-size:11pt;line-height:1.45;">
          <div>${escapeHtml(globalConfig.secretary_salutation)}</div>
          <div style="font-weight:700;">${escapeHtml(globalConfig.secretary_name)}</div>
          <div>${escapeHtml(globalConfig.secretary_title)}</div>
          <div>${escapeHtml(globalConfig.secretary_city)}</div>
        </div>
      </div>
    </div>`;
};

export const generateMemorandoHTML = (bundle: ProgramClosureDocumentBundle): string =>
    wrapPrintHtml({
        title: `Memorando_${bundle.programName}_${bundle.semesterLabel}_${bundle.school.name}`,
        orientation: 'portrait',
        bodyHtml: renderMemorandoSheet(bundle),
    });
