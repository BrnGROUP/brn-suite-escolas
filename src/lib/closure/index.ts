import { ProgramClosureDocumentBundle } from './closureDocTypes';
import { BASE_PRINT_WRAPPER_CSS, escapeHtml } from './templates/sharedPrintStyles';
import { generateMemorandoHTML, renderMemorandoSheet } from './templates/memorandoTemplate';
import { generateParecerFiscalHTML, renderParecerFiscalSheet } from './templates/parecerFiscalTemplate';
import { generateConciliacaoFndeHTML, renderConciliacaoFndeSheet } from './templates/conciliacaoFndeTemplate';
import { generateDemonstrativoExecucaoHTML, renderDemonstrativoExecucaoSheets } from './templates/demonstrativoExecucaoTemplate';
import { generateDemonstrativoSinteticoHTML, renderDemonstrativoSinteticoSheet } from './templates/demonstrativoSinteticoTemplate';
import { generateEscolaDaHoraFormHTML, renderEscolaDaHoraSheets } from './templates/escolaDaHoraTemplate';

export * from './closureDocTypes';
export * from './closureDocAggregator';
export {
    generateMemorandoHTML,
    generateParecerFiscalHTML,
    generateConciliacaoFndeHTML,
    generateDemonstrativoExecucaoHTML,
    generateDemonstrativoSinteticoHTML,
    generateEscolaDaHoraFormHTML,
};

/**
 * Generates the complete printable dossier for a single program,
 * using CSS named @page rules so Portrait (Memorando, Parecer) and Landscape
 * (Conciliação, Demonstrativo, Sintético, Escola da Hora) pages print with correct orientation!
 */
export const generateFullProgramDossierHTML = (bundle: ProgramClosureDocumentBundle): string => {
    const sections: string[] = [
        renderMemorandoSheet(bundle),
        renderParecerFiscalSheet(bundle),
        renderConciliacaoFndeSheet(bundle),
        renderDemonstrativoExecucaoSheets(bundle),
    ];

    if (bundle.syntheticMeal) {
        sections.push(renderDemonstrativoSinteticoSheet(bundle));
    }
    if (bundle.escolaDaHora) {
        sections.push(renderEscolaDaHoraSheets(bundle));
    }

    const title = `Dossie_Fechamento_${bundle.programName}_${bundle.semesterLabel}_${bundle.school.name}`;

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page portrait_page { size: A4 portrait; margin: 6mm; }
    @page landscape_page { size: A4 landscape; margin: 6mm; }
    .doc-sheet.portrait { page: portrait_page; }
    .doc-sheet.landscape { page: landscape_page; }
    ${BASE_PRINT_WRAPPER_CSS}
  </style>
</head>
<body>
  <div class="print-toolbar">
    <div style="font-size:12px;font-weight:700;">${escapeHtml(title)}</div>
    <div style="display:flex;gap:8px;">
      <button class="btn-print-go" onclick="window.print()">Imprimir Dossiê Completo</button>
      <button class="btn-print-close" onclick="window.close()">Fechar</button>
    </div>
  </div>
  ${sections.join('\n')}
</body>
</html>`;
};
