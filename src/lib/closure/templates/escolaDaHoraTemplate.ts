import { ProgramClosureDocumentBundle } from '../closureDocTypes';
import { escapeHtml, fmtDateBR, fmtNum, formatCityUF, wrapPrintHtml } from './sharedPrintStyles';

const tdCell = (content: string, extraStyle = '') =>
    `<td style="border:1px solid #000;padding:2px 4px;${extraStyle}">${content}</td>`;

const numCell = (val: number, extraStyle = '') =>
    tdCell(fmtNum(val), `text-align:right;font-variant-numeric:tabular-nums;${extraStyle}`);

const optNumCell = (val: number, extraStyle = '') =>
    tdCell(Math.abs(val) > 0.004 ? fmtNum(val) : '', `text-align:right;font-variant-numeric:tabular-nums;${extraStyle}`);

export const renderEscolaDaHoraSheets = (bundle: ProgramClosureDocumentBundle): string => {
    const m = bundle.escolaDaHora;
    if (!m) return '';

    const { school, year, dateStart, dateEnd } = bundle;
    const councilName = escapeHtml((school.conselho_escolar || `CONSELHO ESCOLAR DA ESCOLA ESTADUAL ${school.name}`).toUpperCase());
    const cityUF = escapeHtml(formatCityUF(school.city, school.uf));
    const uf = escapeHtml((school.uf || 'AL').toUpperCase());

    const subHeader = (label: string, bg: string, colspan: number) =>
        `<td colspan="${colspan}" style="border:1px solid #000;background:${bg};text-align:center;font-weight:700;padding:2px 4px;font-size:7pt;">${label}</td>`;

    const sheet1 = `
    <div class="doc-sheet landscape page-break">
      <div style="font-family:'Times New Roman',Georgia,serif;color:#000;font-size:7pt;">
        <!-- Title + Identification -->
        <table style="width:100%;border-collapse:collapse;border:1.5px solid #000;margin-bottom:4px;">
          <tr>
            <td colspan="6" style="border:1px solid #000;text-align:center;font-weight:700;font-size:9pt;padding:3px;">
              FORMULÁRIO DE ACOMPANHAMENTO DA EXECUÇÃO DO PROGRAMA ESCOLA DA HORA / AL
            </td>
          </tr>
          <tr>
            <td colspan="6" style="border:1px solid #000;text-align:center;font-weight:700;font-size:7.5pt;padding:2px;background:#f1f5f9;">
              IDENTIFICAÇÃO
            </td>
          </tr>
          <tr style="text-align:center;font-weight:700;font-size:7pt;">
            <td colspan="2" style="border:1px solid #000;padding:2px;width:48%;">NOME DA UNIDADE EXECUTORA</td>
            <td style="border:1px solid #000;padding:2px;width:16%;">CNPJ</td>
            <td style="border:1px solid #000;padding:2px;width:8%;">REGIÃO</td>
            <td style="border:1px solid #000;padding:2px;width:18%;">PERÍODO DE EXECUÇÃO</td>
            <td style="border:1px solid #000;padding:2px;width:10%;">EXERCÍCIO</td>
          </tr>
          <tr style="text-align:center;font-size:7.5pt;">
            <td colspan="2" style="border:1px solid #000;padding:3px;text-align:left;font-weight:600;">${councilName}</td>
            <td style="border:1px solid #000;padding:3px;">${escapeHtml(school.cnpj || '')}</td>
            <td style="border:1px solid #000;padding:3px;">${escapeHtml(m.regionLabel)}</td>
            <td style="border:1px solid #000;padding:3px;">${fmtDateBR(dateStart)} &nbsp; a &nbsp; ${fmtDateBR(dateEnd)}</td>
            <td style="border:1px solid #000;padding:3px;font-weight:700;">${year}</td>
          </tr>
          <tr style="text-align:center;font-weight:700;font-size:7pt;">
            <td colspan="4" style="border:1px solid #000;padding:2px;">ENDEREÇO</td>
            <td style="border:1px solid #000;padding:2px;">MUNICÍPIO</td>
            <td style="border:1px solid #000;padding:2px;">UF</td>
          </tr>
          <tr style="text-align:center;font-size:7.5pt;">
            <td colspan="4" style="border:1px solid #000;padding:3px;text-align:left;">${escapeHtml((school.address || '').toUpperCase())}</td>
            <td style="border:1px solid #000;padding:3px;">${cityUF}</td>
            <td style="border:1px solid #000;padding:3px;">${uf}</td>
          </tr>
        </table>

        <!-- RECURSOS DISPONÍVEIS -->
        <table style="width:100%;border-collapse:collapse;border:1.5px solid #000;margin-bottom:4px;font-size:6.5pt;">
          <tr>
            <td colspan="15" style="border:1px solid #000;background:#94a3b8;text-align:center;font-weight:700;font-size:7.5pt;padding:2px;">
              RECURSOS DISPONÍVEIS CREDITADOS PELA SEDUC E POR OUTRAS FONTES
            </td>
          </tr>

          <!-- Row Group 1: FARDAMENTO ESCOLAR | BENS PERMANENTES / DESPESAS DE CUSTEIO -->
          <tr>
            ${subHeader('FARDAMENTO ESCOLAR', '#c6e0b4', 5)}
            ${subHeader('BENS PERMANENTES / DESPESAS DE CUSTEIO', '#b4c6e7', 10)}
          </tr>
          <tr style="text-align:center;font-weight:700;background:#e2efda;">
            <td rowspan="2" style="border:1px solid #000;padding:2px;">SALDO REPROG.</td>
            <td rowspan="2" style="border:1px solid #000;padding:2px;">VALOR RECEBIDO CUSTEIO</td>
            <td rowspan="2" style="border:1px solid #000;padding:2px;">RENDIMENTO APLICAÇÃO</td>
            <td rowspan="2" style="border:1px solid #000;padding:2px;">RECURSOS PRÓPRIOS</td>
            <td rowspan="2" style="border:1px solid #000;padding:2px;">RECEITA TOTAL</td>
            <td colspan="2" style="border:1px solid #000;padding:2px;background:#d9e1f2;">SALDO REPROGRAMADO</td>
            <td colspan="2" style="border:1px solid #000;padding:2px;background:#d9e1f2;">VALOR RECEBIDO</td>
            <td colspan="2" style="border:1px solid #000;padding:2px;background:#d9e1f2;">RENDIMENTO APLICAÇÃO</td>
            <td colspan="2" style="border:1px solid #000;padding:2px;background:#d9e1f2;">RECURSOS PRÓPRIOS</td>
            <td colspan="2" style="border:1px solid #000;padding:2px;background:#d9e1f2;">RECEITA TOTAL</td>
          </tr>
          <tr style="text-align:center;font-weight:700;background:#d9e1f2;">
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
          </tr>
          <tr>
            ${numCell(m.fardamento.reprog)}
            ${numCell(m.fardamento.received)}
            ${numCell(m.fardamento.yields)}
            ${numCell(m.fardamento.own)}
            ${numCell(m.fardamento.total, 'background:#ffff00;font-weight:700;')}
            ${numCell(m.bensCusteio.custeio.reprog)}
            ${numCell(m.bensCusteio.capital.reprog)}
            ${numCell(m.bensCusteio.custeio.received)}
            ${numCell(m.bensCusteio.capital.received)}
            ${numCell(m.bensCusteio.custeio.yields)}
            ${numCell(m.bensCusteio.capital.yields)}
            ${numCell(m.bensCusteio.custeio.own)}
            ${numCell(m.bensCusteio.capital.own)}
            ${numCell(m.bensCusteio.custeio.total, 'font-weight:700;')}
            ${numCell(m.bensCusteio.capital.total, 'background:#ffff00;font-weight:700;')}
          </tr>

          <!-- Row Group 2: GÁS E UTENSÍLIOS | ESCOLA WEB -->
          <tr>
            ${subHeader('GÁS E UTENSÍLIOS DE COZINHA', '#d0cece', 5)}
            ${subHeader('ESCOLA WEB', '#d0cece', 10)}
          </tr>
          <tr style="text-align:center;font-weight:700;background:#ededed;">
            <td rowspan="2" style="border:1px solid #000;">SALDO REPROG.</td>
            <td rowspan="2" style="border:1px solid #000;">VALOR RECEBIDO CUSTEIO</td>
            <td rowspan="2" style="border:1px solid #000;">RENDIMENTO APLICAÇÃO</td>
            <td rowspan="2" style="border:1px solid #000;">RECURSOS PRÓPRIOS</td>
            <td rowspan="2" style="border:1px solid #000;">RECEITA TOTAL</td>
            <td colspan="2" style="border:1px solid #000;">SALDO REPROGRAMADO</td>
            <td colspan="2" style="border:1px solid #000;">VALOR RECEBIDO</td>
            <td colspan="2" style="border:1px solid #000;">RENDIMENTO APLICAÇÃO</td>
            <td colspan="2" style="border:1px solid #000;">RECURSOS PRÓPRIOS</td>
            <td colspan="2" style="border:1px solid #000;">RECEITA TOTAL</td>
          </tr>
          <tr style="text-align:center;font-weight:700;background:#ededed;">
            <td style="border:1px solid #000;">INTERNET</td><td style="border:1px solid #000;">MANUTENÇÃO</td>
            <td style="border:1px solid #000;">INTERNET</td><td style="border:1px solid #000;">MANUTENÇÃO</td>
            <td style="border:1px solid #000;">INTERNET</td><td style="border:1px solid #000;">MANUTENÇÃO</td>
            <td style="border:1px solid #000;">INTERNET</td><td style="border:1px solid #000;">MANUTENÇÃO</td>
            <td style="border:1px solid #000;">INTERNET</td><td style="border:1px solid #000;">MANUTENÇÃO</td>
          </tr>
          <tr>
            ${numCell(m.gasUtensilios.reprog)}
            ${numCell(m.gasUtensilios.received)}
            ${numCell(m.gasUtensilios.yields)}
            ${numCell(m.gasUtensilios.own)}
            ${numCell(m.gasUtensilios.total, 'background:#ffff00;font-weight:700;')}
            ${numCell(m.escolaWeb.internet.reprog)}
            ${numCell(m.escolaWeb.manutencao.reprog)}
            ${numCell(m.escolaWeb.internet.received)}
            ${numCell(m.escolaWeb.manutencao.received)}
            ${numCell(m.escolaWeb.internet.yields)}
            ${numCell(m.escolaWeb.manutencao.yields)}
            ${numCell(m.escolaWeb.internet.own)}
            ${numCell(m.escolaWeb.manutencao.own)}
            ${numCell(m.escolaWeb.internet.total, 'background:#ffff00;font-weight:700;')}
            ${numCell(m.escolaWeb.manutencao.total, 'font-weight:700;')}
          </tr>

          <!-- Row Group 3: MERENDA OFICINAS | EMERGENCIAL | EXTRA ACTION -->
          <tr>
            ${subHeader('MERENDA OFICINAS', '#f8cbad', 5)}
            ${subHeader('EMERGENCIAL', '#ffe699', 5)}
            ${subHeader(escapeHtml(m.extraAction.title), '#a9d08e', 5)}
          </tr>
          <tr style="text-align:center;font-weight:700;">
            <td style="border:1px solid #000;background:#fce4d6;">SALDO REPROG.</td>
            <td style="border:1px solid #000;background:#fce4d6;">VALOR RECEBIDO</td>
            <td style="border:1px solid #000;background:#fce4d6;">RENDIMENTO</td>
            <td style="border:1px solid #000;background:#fce4d6;">REC. PRÓPRIOS</td>
            <td style="border:1px solid #000;background:#fce4d6;">RECEITA TOTAL</td>
            <td style="border:1px solid #000;background:#fff2cc;">SALDO REPROG.</td>
            <td style="border:1px solid #000;background:#fff2cc;">VALOR RECEBIDO</td>
            <td style="border:1px solid #000;background:#fff2cc;">RENDIMENTO</td>
            <td style="border:1px solid #000;background:#fff2cc;">REC. PRÓPRIOS</td>
            <td style="border:1px solid #000;background:#fff2cc;">RECEITA TOTAL</td>
            <td style="border:1px solid #000;background:#e2efda;">SALDO REPROG.</td>
            <td style="border:1px solid #000;background:#e2efda;">VALOR RECEBIDO</td>
            <td style="border:1px solid #000;background:#e2efda;">RENDIMENTO</td>
            <td style="border:1px solid #000;background:#e2efda;">REC. PRÓPRIOS</td>
            <td style="border:1px solid #000;background:#e2efda;">RECEITA TOTAL</td>
          </tr>
          <tr>
            ${numCell(m.merendaOficinas.reprog)}
            ${numCell(m.merendaOficinas.received)}
            ${numCell(m.merendaOficinas.yields)}
            ${numCell(m.merendaOficinas.own)}
            ${numCell(m.merendaOficinas.total, 'background:#ffff00;font-weight:700;')}
            ${numCell(m.emergencial.reprog)}
            ${numCell(m.emergencial.received)}
            ${numCell(m.emergencial.yields)}
            ${numCell(m.emergencial.own)}
            ${numCell(m.emergencial.total, 'background:#ffff00;font-weight:700;')}
            ${numCell(m.extraAction.data.reprog)}
            ${numCell(m.extraAction.data.received)}
            ${numCell(m.extraAction.data.yields)}
            ${numCell(m.extraAction.data.own)}
            ${numCell(m.extraAction.data.total, 'background:#ffff00;font-weight:700;')}
          </tr>

          <!-- Row Group 4: ENCONTRO ESTUDANTIL | AÇÕES DEMOCRÁTICAS -->
          <tr>
            ${subHeader('ENCONTRO ESTUDANTIL', '#92d050', 5)}
            ${subHeader('AÇÕES DEMOCRÁTICAS', '#f4b183', 10)}
          </tr>
          <tr style="text-align:center;font-weight:700;">
            <td rowspan="2" style="border:1px solid #000;background:#e2efda;">SALDO REPROG.</td>
            <td rowspan="2" style="border:1px solid #000;background:#e2efda;">VALOR RECEBIDO</td>
            <td rowspan="2" style="border:1px solid #000;background:#e2efda;">RENDIMENTO</td>
            <td rowspan="2" style="border:1px solid #000;background:#e2efda;">REC. PRÓPRIOS</td>
            <td rowspan="2" style="border:1px solid #000;background:#e2efda;">RECEITA TOTAL</td>
            <td colspan="2" style="border:1px solid #000;background:#d9e1f2;">SALDO REPROGRAMADO</td>
            <td colspan="2" style="border:1px solid #000;background:#d9e1f2;">VALOR RECEBIDO</td>
            <td colspan="2" style="border:1px solid #000;background:#d9e1f2;">RENDIMENTO APLICAÇÃO</td>
            <td colspan="2" style="border:1px solid #000;background:#d9e1f2;">RECURSOS PRÓPRIOS</td>
            <td colspan="2" style="border:1px solid #000;background:#d9e1f2;">RECEITA TOTAL</td>
          </tr>
          <tr style="text-align:center;font-weight:700;background:#d9e1f2;">
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
          </tr>
          <tr>
            ${numCell(m.encontroEstudantil.reprog)}
            ${numCell(m.encontroEstudantil.received)}
            ${numCell(m.encontroEstudantil.yields)}
            ${numCell(m.encontroEstudantil.own)}
            ${numCell(m.encontroEstudantil.total, 'background:#ffff00;font-weight:700;')}
            ${numCell(m.acoesDemocraticas.custeio.reprog)}
            ${numCell(m.acoesDemocraticas.capital.reprog)}
            ${numCell(m.acoesDemocraticas.custeio.received)}
            ${numCell(m.acoesDemocraticas.capital.received)}
            ${numCell(m.acoesDemocraticas.custeio.yields)}
            ${numCell(m.acoesDemocraticas.capital.yields)}
            ${numCell(m.acoesDemocraticas.custeio.own)}
            ${numCell(m.acoesDemocraticas.capital.own)}
            ${numCell(m.acoesDemocraticas.custeio.total, 'background:#ffff00;font-weight:700;')}
            ${numCell(m.acoesDemocraticas.capital.total, 'font-weight:700;')}
          </tr>
        </table>

        <!-- RECEITA TOTAL CONSOLIDADA -->
        <table style="width:72%;border-collapse:collapse;border:1.5px solid #000;margin-bottom:4px;font-size:7pt;">
          <tr>
            <td colspan="10" style="border:1px solid #000;background:#94a3b8;text-align:center;font-weight:700;padding:2px;">RECEITA TOTAL</td>
          </tr>
          <tr style="text-align:center;font-weight:700;background:#cbd5e1;">
            <td colspan="2" style="border:1px solid #000;">SALDO REPROGRAMADO</td>
            <td colspan="2" style="border:1px solid #000;">VALOR RECEBIDO</td>
            <td colspan="2" style="border:1px solid #000;">RENDIMENTO APLICAÇÃO</td>
            <td colspan="2" style="border:1px solid #000;">RECURSOS PRÓPRIOS</td>
            <td colspan="2" style="border:1px solid #000;">GERAL</td>
          </tr>
          <tr style="text-align:center;font-weight:700;background:#e2e8f0;">
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td><td style="border:1px solid #000;">CAPITAL</td>
          </tr>
          <tr style="font-weight:700;">
            ${numCell(m.totals.reprogCusteio)}
            ${numCell(m.totals.reprogCapital)}
            ${numCell(m.totals.receivedCusteio)}
            ${numCell(m.totals.receivedCapital)}
            ${numCell(m.totals.yieldsCusteio)}
            ${numCell(m.totals.yieldsCapital)}
            ${numCell(m.totals.ownCusteio)}
            ${numCell(m.totals.ownCapital)}
            ${numCell(m.totals.revenueCusteio)}
            ${numCell(m.totals.revenueCapital)}
          </tr>
        </table>

        <!-- DESPESAS (Parte 1: Fardamento + Bens Permanentes / Custeio) -->
        <table style="width:100%;border-collapse:collapse;border:1.5px solid #000;font-size:7pt;">
          <tr>
            <td colspan="5" style="border:1px solid #000;background:#94a3b8;text-align:center;font-weight:700;padding:2px;">DESPESAS</td>
          </tr>
          <tr style="background:#cbd5e1;font-weight:700;text-align:center;">
            <td colspan="2" style="border:1px solid #000;width:45%;padding:2px;">FARDAMENTO ESCOLAR</td>
            <td colspan="3" style="border:1px solid #000;width:55%;padding:2px;">BENS PERMANENTES / DESPESAS DE CUSTEIO</td>
          </tr>
          <tr style="background:#e2e8f0;font-weight:700;text-align:center;">
            <td rowspan="2" style="border:1px solid #000;width:32%;">DESCRIÇÃO DA DESPESA</td>
            <td rowspan="2" style="border:1px solid #000;width:13%;">VALOR UTILIZADO (CUSTEIO)</td>
            <td rowspan="2" style="border:1px solid #000;width:31%;">DESCRIÇÃO DA DESPESA</td>
            <td colspan="2" style="border:1px solid #000;width:24%;">VALOR UTILIZADO</td>
          </tr>
          <tr style="background:#e2e8f0;font-weight:700;text-align:center;">
            <td style="border:1px solid #000;">CUSTEIO</td>
            <td style="border:1px solid #000;">CAPITAL</td>
          </tr>
          <tr>
            ${tdCell('CAMISA ALUNO FUNDAMENTAL', 'font-weight:700;')}
            ${numCell(m.fardamento.items.fundamental, 'font-weight:700;')}
            ${tdCell('AQUISIÇÃO DE MATERIAL DE EXPEDIENTE/PEDAGÓGICO', 'font-weight:700;')}
            ${optNumCell(m.bensCusteio.items.expedientePedagogico, 'font-weight:700;')}
            ${tdCell('')}
          </tr>
          <tr>
            ${tdCell('CAMISA ALUNO ENSINO MÉDIO', 'font-weight:700;')}
            ${numCell(m.fardamento.items.medio, 'font-weight:700;')}
            ${tdCell('AQUISIÇÃO DE OUTROS MATERIAIS DE MANUTENÇÃO', 'font-weight:700;')}
            ${optNumCell(m.bensCusteio.items.manutencao, 'font-weight:700;')}
            ${tdCell('')}
          </tr>
          <tr>
            ${tdCell('CAMISA ALUNO INTEGRAL', 'font-weight:700;')}
            ${numCell(m.fardamento.items.integral, 'font-weight:700;')}
            ${tdCell('CONTRATAÇÃO SERVIÇO DE TERCEIRO PESSOA FÍSICA / JURÍDICA', 'font-weight:700;')}
            ${optNumCell(m.bensCusteio.items.servicoTerceiro, 'font-weight:700;')}
            ${tdCell('')}
          </tr>
          <tr>
            ${tdCell('CAMISA ALUNO EJA', 'font-weight:700;')}
            ${numCell(m.fardamento.items.eja, 'font-weight:700;')}
            ${tdCell('DESPESAS BANCÁRIAS', 'font-weight:700;')}
            ${optNumCell(m.bensCusteio.items.despesasBancarias, 'font-weight:700;')}
            ${tdCell('')}
          </tr>
          <tr>
            ${tdCell('')}
            ${tdCell('')}
            ${tdCell('AQUISIÇÃO DE MATERIAL PERMANENTE', 'font-weight:700;')}
            ${tdCell('')}
            ${optNumCell(m.bensCusteio.items.materialPermanente, 'font-weight:700;')}
          </tr>
          <tr style="background:#cbd5e1;font-weight:700;">
            ${tdCell('TOTAL', 'text-align:center;')}
            ${numCell(m.fardamento.expense)}
            ${tdCell('TOTAL', 'text-align:center;')}
            ${numCell(m.bensCusteio.custeio.expense)}
            ${numCell(m.bensCusteio.capital.expense)}
          </tr>
        </table>
      </div>
    </div>`;

    const sheet2 = `
    <div class="doc-sheet landscape page-break">
      <div style="font-family:'Times New Roman',Georgia,serif;color:#000;font-size:7pt;">
        <!-- DESPESAS (Parte 2) -->
        <table style="width:100%;border-collapse:collapse;border:1.5px solid #000;margin-bottom:8px;">
          <!-- GÁS E UTENSÍLIOS | ESCOLA WEB -->
          <tr style="background:#94a3b8;font-weight:700;text-align:center;">
            <td colspan="2" style="border:1px solid #000;width:45%;padding:2px;">GÁS E UTENSÍLIOS DE COZINHA</td>
            <td colspan="3" style="border:1px solid #000;width:55%;padding:2px;">ESCOLA WEB</td>
          </tr>
          <tr style="background:#cbd5e1;font-weight:700;text-align:center;">
            <td rowspan="2" style="border:1px solid #000;width:32%;">DESCRIÇÃO DA DESPESA</td>
            <td rowspan="2" style="border:1px solid #000;width:13%;">VALOR UTILIZADO</td>
            <td rowspan="2" style="border:1px solid #000;width:29%;">DESCRIÇÃO DA DESPESA</td>
            <td colspan="2" style="border:1px solid #000;width:26%;">VALOR UTILIZADO</td>
          </tr>
          <tr style="background:#cbd5e1;font-weight:700;text-align:center;">
            <td style="border:1px solid #000;">INTERNET BANDA LARGA</td>
            <td style="border:1px solid #000;">MANUTENÇÃO</td>
          </tr>
          <tr>
            ${tdCell('UTENSÍLIOS DE COZINHA', 'font-weight:700;')}
            ${optNumCell(m.gasUtensilios.items.utensilios, 'font-weight:700;')}
            ${tdCell('CONTRATAÇÃO DE SERVIÇOS DE INTERNET', 'font-weight:700;')}
            ${optNumCell(m.escolaWeb.items.internetBandaLarga, 'font-weight:700;')}
            ${optNumCell(m.escolaWeb.items.manutencaoServicos, 'font-weight:700;')}
          </tr>
          <tr>
            ${tdCell('GÁS GP-13', 'font-weight:700;')}
            ${optNumCell(m.gasUtensilios.items.gas, 'font-weight:700;')}
            ${tdCell('AQUISIÇÃO DE EQUIPAMENTOS / MATERIAIS DE INFORMÁTICA (CUSTEIO)', 'font-weight:700;')}
            ${tdCell('')}
            ${optNumCell(m.escolaWeb.items.equipInformatica, 'font-weight:700;')}
          </tr>
          <tr>
            ${tdCell('')}
            ${tdCell('')}
            ${tdCell('CONTRATAÇÃO DE SERVIÇOS DE MANUTENÇÃO DE EQUIPAMENTOS DE INFORMÁTICA', 'font-weight:700;')}
            ${tdCell('')}
            ${optNumCell(m.escolaWeb.items.manutInformatica, 'font-weight:700;')}
          </tr>
          <tr>
            ${tdCell('')}
            ${tdCell('')}
            ${tdCell('OUTRAS DESPESAS', 'font-weight:700;')}
            ${tdCell('')}
            ${optNumCell(m.escolaWeb.items.outrasDespesas, 'font-weight:700;')}
          </tr>
          <tr style="background:#cbd5e1;font-weight:700;">
            ${tdCell('TOTAL', 'text-align:center;')}
            ${numCell(m.gasUtensilios.expense)}
            ${tdCell('TOTAL', 'text-align:center;')}
            ${numCell(m.escolaWeb.internet.expense)}
            ${numCell(m.escolaWeb.manutencao.expense)}
          </tr>

          <!-- MERENDA OFICINAS | EMERGENCIAL | AÇÕES DEMOCRÁTICAS -->
          <tr style="background:#94a3b8;font-weight:700;text-align:center;">
            <td colspan="2" style="border:1px solid #000;padding:2px;">MERENDA OFICINAS</td>
            <td style="border:1px solid #000;padding:2px;">EMERGENCIAL</td>
            <td colspan="2" style="border:1px solid #000;padding:2px;">AÇÕES DEMOCRÁTICAS</td>
          </tr>
          <tr style="background:#cbd5e1;font-weight:700;text-align:center;">
            <td style="border:1px solid #000;">DESCRIÇÃO DA DESPESA</td>
            <td style="border:1px solid #000;">VALOR UTILIZADO</td>
            <td style="border:1px solid #000;">DESCRIÇÃO / VALOR UTILIZADO</td>
            <td style="border:1px solid #000;">CUSTEIO</td>
            <td style="border:1px solid #000;">CAPITAL</td>
          </tr>
          <tr>
            ${tdCell('AQUISIÇÃO DE GÁS DE COZINHA', 'font-weight:700;')}
            ${numCell(m.merendaOficinas.items.gas, 'font-weight:700;')}
            ${tdCell(m.emergencial.items[0] ? `${escapeHtml(m.emergencial.items[0].label)} — ${fmtNum(m.emergencial.items[0].value)}` : 'AQUIS. DE MAT. DE EXPED. — 0,00', 'font-weight:700;')}
            ${numCell(m.acoesDemocraticas.custeio.expense, 'font-weight:700;')}
            ${numCell(m.acoesDemocraticas.capital.expense, 'font-weight:700;')}
          </tr>
          <tr>
            ${tdCell('AQUISIÇÃO DE UTENSÍLIOS DE COZINHA', 'font-weight:700;')}
            ${optNumCell(m.merendaOficinas.items.utensilios, 'font-weight:700;')}
            ${tdCell(m.emergencial.items[1] ? `${escapeHtml(m.emergencial.items[1].label)} — ${fmtNum(m.emergencial.items[1].value)}` : '')}
            ${tdCell('')}
            ${tdCell('')}
          </tr>
          <tr style="height:22px;"><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td><td style="border:1px solid #000;"></td></tr>
          <tr style="background:#cbd5e1;font-weight:700;">
            ${tdCell('TOTAL', 'text-align:center;')}
            ${numCell(m.merendaOficinas.expense)}
            ${tdCell(`TOTAL: ${fmtNum(m.emergencial.expense)}`, 'text-align:right;')}
            ${numCell(m.acoesDemocraticas.custeio.expense)}
            ${numCell(m.acoesDemocraticas.capital.expense)}
          </tr>

          <!-- ENCONTRO ESTUDANTIL | DESPESA TOTAL -->
          <tr style="background:#94a3b8;font-weight:700;text-align:center;">
            <td colspan="2" style="border:1px solid #000;padding:2px;">ENCONTRO ESTUDANTIL</td>
            <td colspan="3" style="border:1px solid #000;padding:2px;">DESPESA TOTAL</td>
          </tr>
          <tr style="background:#cbd5e1;font-weight:700;text-align:center;">
            <td style="border:1px solid #000;">DESCRIÇÃO DA DESPESA</td>
            <td style="border:1px solid #000;">VALOR UTILIZADO</td>
            <td colspan="2" style="border:1px solid #000;">CUSTEIO</td>
            <td style="border:1px solid #000;">CAPITAL</td>
          </tr>
          <tr>
            ${tdCell(m.encontroEstudantil.items[0]?.label ? escapeHtml(m.encontroEstudantil.items[0].label) : '&nbsp;')}
            ${optNumCell(m.encontroEstudantil.items[0]?.value || 0)}
            <td colspan="2" rowspan="2" style="border:1px solid #000;text-align:right;padding:4px 8px;font-weight:700;font-size:8.5pt;background:#cbd5e1;">
              ${fmtNum(m.totals.expenseCusteio)}
            </td>
            <td rowspan="2" style="border:1px solid #000;text-align:right;padding:4px 8px;font-weight:700;font-size:8.5pt;background:#cbd5e1;">
              ${fmtNum(m.totals.expenseCapital)}
            </td>
          </tr>
          <tr style="background:#cbd5e1;font-weight:700;">
            ${tdCell('TOTAL', 'text-align:center;')}
            ${numCell(m.encontroEstudantil.expense)}
          </tr>
        </table>

        <!-- SALDO CONSOLIDADO POR AÇÃO -->
        <table style="width:100%;border-collapse:collapse;border:1.5px solid #000;font-size:6.5pt;text-align:center;">
          <tr>
            <td colspan="15" style="border:1px solid #000;background:#94a3b8;font-weight:700;font-size:7.5pt;padding:2px;">SALDO</td>
          </tr>
          <tr style="background:#cbd5e1;font-weight:700;">
            <td style="border:1px solid #000;padding:2px;">FARDAMENTO ESCOLAR</td>
            <td colspan="2" style="border:1px solid #000;padding:2px;">BENS PERMANENTES / DESPESAS DE CUSTEIO</td>
            <td style="border:1px solid #000;padding:2px;">GÁS E UTENSÍLIOS DE COZINHA</td>
            <td colspan="2" style="border:1px solid #000;padding:2px;">ESCOLA WEB</td>
            <td style="border:1px solid #000;padding:2px;">MERENDA OFICINAS</td>
            <td style="border:1px solid #000;padding:2px;">EMERGENCIAL</td>
            <td style="border:1px solid #000;padding:2px;">${escapeHtml(m.extraAction.title)}</td>
            <td style="border:1px solid #000;padding:2px;">ENCONTRO ESTUDANTIL</td>
            <td colspan="2" style="border:1px solid #000;padding:2px;">AÇÕES DEMOCRÁTICAS</td>
            <td colspan="3" style="border:1px solid #000;padding:2px;">SALDO CONSOLIDADO</td>
          </tr>
          <tr style="background:#e2e8f0;font-weight:700;">
            <td style="border:1px solid #000;">CUSTEIO</td>
            <td style="border:1px solid #000;">CUSTEIO</td>
            <td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td>
            <td style="border:1px solid #000;">INTERNET CUSTEIO</td>
            <td style="border:1px solid #000;">MANUTENÇÃO CUSTEIO</td>
            <td style="border:1px solid #000;">CUSTEIO</td>
            <td style="border:1px solid #000;">CUSTEIO</td>
            <td style="border:1px solid #000;">CUSTEIO</td>
            <td style="border:1px solid #000;">CUSTEIO</td>
            <td style="border:1px solid #000;">CUSTEIO</td>
            <td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">CUSTEIO</td>
            <td style="border:1px solid #000;">CAPITAL</td>
            <td style="border:1px solid #000;">TOTAL</td>
          </tr>
          <tr style="font-weight:700;font-size:7pt;">
            ${numCell(m.fardamento.balance)}
            ${numCell(m.bensCusteio.custeio.balance)}
            ${numCell(m.bensCusteio.capital.balance)}
            ${numCell(m.gasUtensilios.balance)}
            ${numCell(m.escolaWeb.internet.balance)}
            ${numCell(m.escolaWeb.manutencao.balance)}
            ${numCell(m.merendaOficinas.balance)}
            ${numCell(m.emergencial.balance)}
            ${numCell(m.extraAction.data.balance)}
            ${numCell(m.encontroEstudantil.balance)}
            ${numCell(m.acoesDemocraticas.custeio.balance)}
            ${numCell(m.acoesDemocraticas.capital.balance)}
            ${numCell(m.totals.balanceCusteio)}
            ${numCell(m.totals.balanceCapital)}
            ${numCell(m.totals.balanceTotal, 'background:#cbd5e1;')}
          </tr>
        </table>

        <!-- Assinatura -->
        <div style="margin-top:34px;display:flex;justify-content:flex-end;padding-right:40px;">
          <div style="width:280px;text-align:center;">
            <div style="border-top:1px solid #000;padding-top:4px;font-weight:700;font-size:8pt;">
              ${escapeHtml(school.director || 'Dirigente da Unidade Executora')}
            </div>
            <div style="font-size:7pt;color:#475569;">Presidente do Conselho Escolar</div>
          </div>
        </div>
      </div>
    </div>`;

    return sheet1 + sheet2;
};

export const generateEscolaDaHoraFormHTML = (bundle: ProgramClosureDocumentBundle): string =>
    wrapPrintHtml({
        title: `Formulario_Acompanhamento_Escola_da_Hora_${bundle.semesterLabel}_${bundle.school.name}`,
        orientation: 'landscape',
        bodyHtml: renderEscolaDaHoraSheets(bundle),
    });
