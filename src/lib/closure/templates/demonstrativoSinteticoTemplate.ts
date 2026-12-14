import { ProgramClosureDocumentBundle } from '../closureDocTypes';
import {
    escapeHtml,
    fmtLongDateBR,
    fmtNum,
    formatCityUF,
    renderProgramInstitutionalHeader,
    wrapPrintHtml,
} from './sharedPrintStyles';

export const renderDemonstrativoSinteticoSheet = (bundle: ProgramClosureDocumentBundle): string => {
    const data = bundle.syntheticMeal;
    if (!data) return '';

    const { school, programName, isFederal, year, issueDate, globalConfig } = bundle;
    const councilName = escapeHtml((school.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school.name}`).toUpperCase());
    const cityUF = escapeHtml(formatCityUF(school.city, school.uf));
    const ufName = (school.uf || 'AL').toUpperCase() === 'AL' ? 'ALAGOAS' : escapeHtml((school.uf || '').toUpperCase());
    const geeLabel = school.gee ? escapeHtml(school.gee.split('-')[0]!.trim()) : 'GEE';

    const isPnae = data.programKind === 'PNAE';
    const transferLabel = isPnae ? '07 - RECURSOS FINANCEIROS DO FNDE' : '07 - RECURSOS FINANCEIROS DA SEDUC';
    const colHeader = isPnae ? 'SEDUC/PNAE' : 'SEDUC/PMM';

    const check = (cond: boolean) => (cond ? '( X )' : '( &nbsp; )');
    const rsCell = (val: number, shaded = false) => `
      <td style="border:1px solid #000;padding:2px 5px;${shaded ? 'background:#94a3b8;font-weight:700;' : ''}">
        <div style="display:flex;justify-content:space-between;">
          <span>R$</span>
          <span>${fmtNum(val, !shaded)}</span>
        </div>
      </td>`;

    return `
    <div class="doc-sheet landscape page-break">
      <div style="font-family:Arial,sans-serif;color:#000;font-size:8pt;">
        <!-- Official Header -->
        <div style="text-align:center;line-height:1.3;margin-bottom:6px;">
          <div style="margin-bottom:4px;display:flex;justify-content:center;">
            ${renderProgramInstitutionalHeader(programName, isFederal, { centered: true })}
          </div>
          <div style="font-weight:700;font-size:8.5pt;">ESTADO DE ALAGOAS</div>
          <div style="font-weight:700;font-size:8.5pt;">SECRETARIA DE ESTADO DA EDUCAÇÃO</div>
          <div style="font-weight:700;font-size:8pt;">Setor de Prestação de Contas da ${geeLabel}</div>
          <div style="font-size:7.5pt;">${escapeHtml(globalConfig.seduc_address)}</div>
          <div style="font-size:7.5pt;">Telefone: - ${escapeHtml(globalConfig.seduc_website)}</div>
          <div style="font-weight:700;font-size:9pt;margin-top:6px;">
            DEMONSTRATIVO SINTÉTICO SEMESTRAL / ANUAL DA EXECUÇÃO FINANCEIRA
          </div>
        </div>

        <!-- Program & Period Header Bar -->
        <table style="width:100%;border-collapse:collapse;border:1.2px solid #000;margin-bottom:6px;font-size:7.5pt;">
          <tr>
            <td style="background:#cbd5e1;border:1px solid #000;padding:6px;text-align:center;font-weight:700;width:44%;">
              1 – GOVERNO DO ESTADO
            </td>
            <td style="background:#cbd5e1;border:1px solid #000;padding:6px;text-align:center;font-weight:700;width:36%;">
              2 – GOVERNO FEDERAL
            </td>
            <td style="border:1px solid #000;padding:2px 6px;width:20%;vertical-align:top;">
              <div style="text-align:center;font-weight:700;font-size:7pt;">PERÍODO:</div>
              <div>${check(data.periodMode === '1º SEMESTRE')} 1º SEMESTRE</div>
              <div>${check(data.periodMode === '2º SEMESTRE')} 2º SEMESTRE</div>
              <div>${check(data.periodMode === 'ANUAL')} ANUAL</div>
            </td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:3px 6px;${!isPnae ? 'background:#e2e8f0;font-weight:700;' : ''}">
              ${check(!isPnae)} PROGRAMA MAIS MERENDA – PMM
            </td>
            <td style="border:1px solid #000;padding:3px 6px;text-align:center;${isPnae ? 'background:#e2e8f0;font-weight:700;' : ''}">
              ${check(isPnae)} PNAE
            </td>
            <td style="border:1px solid #000;padding:3px 6px;text-align:center;font-weight:700;">
              PRESTAÇÃO DE CONTAS
            </td>
          </tr>
        </table>

        <!-- Main Form Table -->
        <table style="width:100%;border-collapse:collapse;border:1.5px solid #000;font-size:7.5pt;">
          <!-- I - IDENTIFICAÇÃO -->
          <tr>
            <td colspan="5" style="background:#94a3b8;border:1px solid #000;padding:2px 6px;font-weight:700;">I - IDENTIFICAÇÃO</td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;width:44%;">01 - NOME DA UNIDADE EXECUTORA</td>
            <td colspan="4" style="border:1px solid #000;padding:2px 6px;text-align:center;font-weight:700;font-size:8.5pt;">${councilName}</td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">02 - UF</td>
            <td colspan="4" style="border:1px solid #000;padding:2px 6px;text-align:center;font-weight:700;">${ufName}</td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">03 - CNPJ</td>
            <td colspan="4" style="border:1px solid #000;padding:2px 6px;text-align:center;font-weight:700;">${escapeHtml(school.cnpj || '')}</td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">04 - EXERCÍCIO</td>
            <td colspan="4" style="border:1px solid #000;padding:2px 6px;text-align:center;font-weight:700;">${year}</td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">05 - FORMA DE GESTÃO</td>
            <td colspan="4" style="border:1px solid #000;padding:2px 6px;text-align:center;font-weight:700;">
              ${check(data.managementType === 'CENTRALIZADA')} CENTRALIZADA &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
              ${check(data.managementType === 'DESCENTRALIZADA')} DESCENTRALIZADA
            </td>
          </tr>

          <!-- II - EXECUÇÃO FINANCEIRA -->
          <tr style="background:#94a3b8;font-weight:700;">
            <td style="border:1px solid #000;padding:2px 6px;">II - EXECUÇÃO FINANCEIRA</td>
            <td colspan="2" style="border:1px solid #000;padding:2px 6px;text-align:center;width:36%;">CRECHE, PRÉ-ESCOLA, FUNDAMENTAL, EJA E ENSINO MÉDIO</td>
            <td style="border:1px solid #000;padding:2px 6px;text-align:center;width:10%;">INDÍGENA</td>
            <td style="border:1px solid #000;padding:2px 6px;text-align:center;width:10%;">QUILOMBOLAS</td>
          </tr>
          <tr style="background:#cbd5e1;font-weight:700;text-align:center;font-size:7pt;">
            <td style="border:1px solid #000;"></td>
            <td style="border:1px solid #000;width:16%;">${colHeader}</td>
            <td style="border:1px solid #000;width:20%;"></td>
            <td style="border:1px solid #000;"></td>
            <td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">06 - SALDO DO EXERCÍCIO ANTERIOR</td>
            ${rsCell(data.previousBalance)}
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">${transferLabel}</td>
            ${rsCell(data.programTransfers)}
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">08 - RECURSOS PRÓPRIOS</td>
            ${rsCell(data.ownResources)}
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">09 - RENDIMENTOS DE APLICAÇÕES FINANCEIRAS</td>
            ${rsCell(data.yields)}
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">10 - RECURSOS FINANCEIROS DEVOLVIDOS À SEDUC / FNDE</td>
            ${rsCell(data.returnedResources)}
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;font-weight:700;">11 - RECEITA TOTAL (06 + 07 + 08 + 09 - 10)</td>
            ${rsCell(data.totalRevenue, true)}
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">12 - RECURSOS FINANCEIROS GASTOS COM A AQUISIÇÃO DE GÊNEROS ALIMENTÍCIOS</td>
            ${rsCell(data.foodExpense)}
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;font-weight:700;">13 - SALDO FINANCEIRO APURADO NO EXERCÍCIO (11 - 12 - 19)</td>
            ${rsCell(data.finalBalance, true)}
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">14 - RECURSOS FINANCEIROS GASTOS COM A AQUISIÇÃO DE GÊNEROS ALIMENTÍCIOS DA AGRICULTURA FAMILIAR</td>
            ${rsCell(data.familyFarmingExpense)}
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>

          <!-- III - EXECUÇÃO FÍSICA -->
          <tr style="background:#94a3b8;font-weight:700;">
            <td style="border:1px solid #000;padding:2px 6px;">III - EXECUÇÃO FÍSICA</td>
            <td colspan="2" style="border:1px solid #000;padding:2px 6px;text-align:center;">CRECHE, PRÉ-ESCOLA, FUNDAMENTAL, EJA E ENSINO MÉDIO</td>
            <td style="border:1px solid #000;padding:2px 6px;text-align:center;">INDÍGENA</td>
            <td style="border:1px solid #000;padding:2px 6px;text-align:center;">QUILOMBOLAS</td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">15 - TOTAL DE ALUNOS ATENDIDOS</td>
            <td style="border:1px solid #000;padding:2px 6px;text-align:center;font-weight:700;">${data.studentsTotal || ''}</td>
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">15.1 - ALUNOS ATENDIDOS - REDE PÚBLICA</td>
            <td style="border:1px solid #000;padding:2px 6px;text-align:center;background:#cbd5e1;font-weight:700;">${data.studentsPublic || ''}</td>
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">15.2 - ALUNOS ATENDIDOS - ENTIDADES FILANTRÓPICAS</td>
            <td style="border:1px solid #000;padding:2px 6px;text-align:center;">${data.studentsPhilanthropic || ''}</td>
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">16 - Nº DE DIAS ATENDIDOS</td>
            <td style="border:1px solid #000;padding:2px 6px;text-align:center;font-weight:700;">${data.daysServed || ''}</td>
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">17 - Nº DE REFEIÇÕES SERVIDAS</td>
            <td style="border:1px solid #000;padding:2px 6px;text-align:center;background:#94a3b8;font-weight:700;">${data.mealsServed || ''}</td>
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">18 - CUSTO MÉDIO DA REFEIÇÃO</td>
            ${rsCell(data.avgMealCost, true)}
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>

          <!-- IV - PARTICIPAÇÃO DA ENTIDADE EXECUTORA -->
          <tr style="background:#94a3b8;font-weight:700;">
            <td style="border:1px solid #000;padding:2px 6px;">IV - PARTICIPAÇÃO DA ENTIDADE EXECUTORA</td>
            <td colspan="2" style="border:1px solid #000;padding:2px 6px;text-align:center;">CRECHE, PRÉ-ESCOLA, FUNDAMENTAL, EJA E ENSINO MÉDIO</td>
            <td style="border:1px solid #000;padding:2px 6px;text-align:center;">INDÍGENA</td>
            <td style="border:1px solid #000;padding:2px 6px;text-align:center;">QUILOMBOLAS</td>
          </tr>
          <tr>
            <td style="border:1px solid #000;padding:2px 6px;">19 - TARIFAS BANCÁRIAS</td>
            ${rsCell(data.bankTariffs)}
            <td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td>
          </tr>

          <!-- V - DECLARAÇÃO & VI - AUTENTICAÇÃO -->
          <tr style="background:#94a3b8;font-weight:700;">
            <td style="border:1px solid #000;padding:2px 6px;">V - DECLARAÇÃO</td>
            <td colspan="4" style="border:1px solid #000;padding:2px 6px;">VI - AUTENTICAÇÃO</td>
          </tr>
          <tr style="height:86px;vertical-align:middle;">
            <td style="border:1px solid #000;padding:10px 14px;text-align:center;font-size:8pt;line-height:1.4;">
              Declaro sob as penas da lei que as informações prestadas são a expressão da verdade e visam ao atendimento do disposto na Medida Provisória nº 2.178-36 de 24 de agosto de 2001 e que a documentação referente à execução encontra-se sob a guarda desta Entidade Executora.
            </td>
            <td colspan="4" style="border:1px solid #000;padding:6px 12px;vertical-align:top;">
              <div style="font-size:6.5pt;font-weight:700;margin-bottom:8px;">20 - LOCAL, DATA, NOME E ASSINATURA DO PRESIDENTE</div>
              <div style="text-align:center;">
                <div style="font-size:8.5pt;">${cityUF} &nbsp;&nbsp; ${escapeHtml(fmtLongDateBR(issueDate))}</div>
                <div style="font-size:6.5pt;color:#475569;margin-bottom:16px;">Local e Data</div>
                <div style="font-size:8.5pt;font-weight:600;">${escapeHtml(school.director || '')}</div>
                <div style="font-size:6.5pt;color:#475569;">Assinatura do Dirigente da Unidade Executora</div>
              </div>
            </td>
          </tr>
        </table>
      </div>
    </div>`;
};

export const generateDemonstrativoSinteticoHTML = (bundle: ProgramClosureDocumentBundle): string =>
    wrapPrintHtml({
        title: `Demonstrativo_Sintetico_${bundle.programName}_${bundle.semesterLabel}_${bundle.school.name}`,
        orientation: 'landscape',
        bodyHtml: renderDemonstrativoSinteticoSheet(bundle),
    });
