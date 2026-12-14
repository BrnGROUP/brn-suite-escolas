export const escapeHtml = (raw?: string | null): string =>
    String(raw || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

export const fmtNum = (val: number, dashIfZero = false): string => {
    const n = Number(val) || 0;
    if (dashIfZero && Math.abs(n) < 0.005) return '-';
    return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const fmtBRL = (val: number, dashIfZero = false): string => {
    const n = Number(val) || 0;
    if (dashIfZero && Math.abs(n) < 0.005) return 'R$ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;-';
    return `R$ ${fmtNum(n)}`;
};

export const fmtDateBR = (raw?: string | null): string => {
    if (!raw) return '';
    const clean = String(raw).trim().slice(0, 10);
    const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw);
    return d.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
};

export const fmtLongDateBR = (raw?: string | null): string => {
    const clean = String(raw || new Date().toISOString().slice(0, 10)).trim().slice(0, 10);
    const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return clean;
    const months = [
        'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
        'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
    ];
    const day = parseInt(m[3]!, 10);
    const month = months[parseInt(m[2]!, 10) - 1] || '';
    return `${day} de ${month} de ${m[1]}`;
};

export const formatCityUF = (city?: string | null, uf?: string | null): string => {
    const c = (city || '').trim().toUpperCase();
    const u = (uf || 'AL').trim().toUpperCase();
    if (!c) return u;
    if (c.endsWith(`/${u}`)) return c;
    return `${c}/${u}`;
};

export const FNDE_LOGO_SVG = `
<div style="display:inline-flex;flex-direction:column;align-items:flex-start;font-family:Arial,Helvetica,sans-serif;">
  <span style="font-family:'Arial Black',Arial,sans-serif;font-weight:900;font-size:26px;font-style:italic;color:#003399;letter-spacing:-1.2px;line-height:1;">FNDE</span>
  <span style="display:block;width:100%;height:3px;background:#003399;border-radius:2px;margin-top:2px;"></span>
</div>
`;

export const ALAGOAS_SEDUC_HEADER_SVG = `
<div style="display:inline-flex;align-items:center;gap:12px;font-family:Arial,Helvetica,sans-serif;">
  <div style="text-align:right;line-height:1.2;color:#111;font-size:10.5px;font-weight:700;">
    Secretaria de Estado<br/>da Educação
  </div>
  <div style="background:#0068b4;color:#fff;border-radius:8px;padding:7px 18px;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.05;">
    <div style="font-weight:900;font-size:13.5px;letter-spacing:1.4px;">ALAGOAS</div>
    <div style="font-size:7.5px;letter-spacing:3.4px;opacity:0.95;margin-top:2px;">GOVERNO</div>
  </div>
</div>
`;

export interface ProgramBrandInfo {
    acronym: string;
    sphere: 'FEDERAL' | 'ESTADUAL';
}

const normalizeBrandText = (raw?: string | null): string =>
    String(raw || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .trim();

export const resolveProgramBrand = (programName: string, isFederal: boolean): ProgramBrandInfo => {
    const norm = normalizeBrandText(programName);
    if (norm.includes('PNAE')) return { acronym: 'PNAE', sphere: 'FEDERAL' };
    if (norm.includes('PDDE')) return { acronym: 'PDDE', sphere: 'FEDERAL' };
    if (norm.includes('ESCOLA DA HORA') || norm === 'PEH') return { acronym: 'PEH', sphere: 'ESTADUAL' };
    if (norm.includes('MAIS MERENDA') || norm === 'PMM') return { acronym: 'PMM', sphere: 'ESTADUAL' };
    if ((norm.includes('RUMO') && norm.includes('AULA')) || norm === 'PRA') return { acronym: 'PRA', sphere: 'ESTADUAL' };
    if (norm.includes('ACOES DEMOCRATICAS') || norm.includes('AVANCA GREMIO')) {
        return { acronym: 'PEH', sphere: 'ESTADUAL' };
    }

    if (isFederal || norm.includes('FNDE')) {
        return { acronym: 'FNDE', sphere: 'FEDERAL' };
    }

    const stopWords = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'A', 'O', 'AS', 'OS', 'EM', 'PROGRAMA']);
    const initials = norm
        .split(/\s+/)
        .filter((w) => w && !stopWords.has(w))
        .map((w) => w[0])
        .join('')
        .slice(0, 4);

    return { acronym: initials || 'SEDUC', sphere: 'ESTADUAL' };
};

export const renderProgramInstitutionalHeader = (
    programName: string,
    isFederal: boolean,
    options?: { showEntitySubtitle?: boolean; centered?: boolean }
): string => {
    const brand = resolveProgramBrand(programName, isFederal);
    const showSubtitle = Boolean(options?.showEntitySubtitle);
    const alignStyle = options?.centered ? 'justify-content:center;' : 'justify-content:flex-start;';

    if (brand.sphere === 'FEDERAL') {
        const acronymBadge =
            brand.acronym !== 'FNDE'
                ? `<div style="border:2px solid #003399;color:#003399;border-radius:6px;padding:3px 10px;font-family:Arial,Helvetica,sans-serif;font-weight:900;font-size:13px;letter-spacing:0.8px;line-height:1.1;">${escapeHtml(brand.acronym)}</div>`
                : '';

        return `
        <div style="display:flex;flex-direction:column;${options?.centered ? 'align-items:center;' : 'align-items:flex-start;'}">
          <div style="display:inline-flex;align-items:center;gap:10px;${alignStyle}">
            ${FNDE_LOGO_SVG}
            ${acronymBadge}
          </div>
          ${
              showSubtitle
                  ? `<div style="font-size:8pt;line-height:1.35;margin-top:3px;color:#000;">
                       <div>FUNDO NACIONAL DE DESENVOLVIMENTO DA EDUCAÇÃO</div>
                       <div>DIRETORIA FINANCEIRA</div>
                       <div>COORDENAÇÃO-GERAL DE CONTABILIDADE E ACOMPANHAMENTO DE PRESTAÇÃO DE CONTAS</div>
                     </div>`
                  : ''
          }
        </div>`;
    }

    const acronymBadge = `<div style="border:2px solid #0068b4;color:#0068b4;border-radius:8px;padding:6px 12px;font-family:Arial,Helvetica,sans-serif;font-weight:900;font-size:13.5px;letter-spacing:1px;line-height:1;">${escapeHtml(brand.acronym)}</div>`;

    return `
    <div style="display:flex;flex-direction:column;${options?.centered ? 'align-items:center;' : 'align-items:flex-start;'}">
      <div style="display:inline-flex;align-items:center;gap:10px;${alignStyle}">
        ${ALAGOAS_SEDUC_HEADER_SVG}
        ${acronymBadge}
      </div>
      ${
          showSubtitle
              ? `<div style="font-size:8pt;line-height:1.35;margin-top:4px;color:#000;">
                   <div>SECRETARIA DE ESTADO DA EDUCAÇÃO DE ALAGOAS</div>
                   <div>GERÊNCIA DE PRESTAÇÃO DE CONTAS — ${escapeHtml(programName.toUpperCase())} (${escapeHtml(brand.acronym)})</div>
                 </div>`
              : ''
      }
    </div>`;
};

export const BASE_PRINT_WRAPPER_CSS = `
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #fff;
    color: #000;
    font-family: Arial, 'Segoe UI', Helvetica, sans-serif;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .print-toolbar {
    position: sticky;
    top: 0;
    z-index: 999;
    background: #0f172a;
    color: #fff;
    padding: 10px 18px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border-bottom: 1px solid #334155;
    font-family: 'Segoe UI', Arial, sans-serif;
  }
  .print-toolbar button {
    border: none;
    border-radius: 8px;
    padding: 8px 16px;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .btn-print-go { background: #10b981; color: #fff; }
  .btn-print-close { background: #334155; color: #e2e8f0; }
  .doc-sheet {
    background: #fff;
    margin: 14px auto;
    padding: 12mm 14mm;
    box-shadow: 0 2px 14px rgba(0,0,0,0.14);
  }
  .doc-sheet.portrait { width: 210mm; min-height: 297mm; }
  .doc-sheet.landscape { width: 297mm; min-height: 210mm; padding: 8mm 10mm; }
  .page-break { page-break-after: always; break-after: page; }
  .page-break:last-child { page-break-after: auto; break-after: auto; }
  @media print {
    .print-toolbar { display: none !important; }
    .doc-sheet {
      margin: 0 !important;
      box-shadow: none !important;
      width: 100% !important;
      min-height: auto !important;
    }
    .doc-sheet.portrait { padding: 8mm 10mm !important; }
    .doc-sheet.landscape { padding: 4mm 6mm !important; }
  }
`;

export const wrapPrintHtml = (params: {
    title: string;
    orientation: 'portrait' | 'landscape';
    bodyHtml: string;
    extraCss?: string;
}): string => {
    const { title, orientation, bodyHtml, extraCss = '' } = params;
    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4 ${orientation}; margin: 6mm; }
    ${BASE_PRINT_WRAPPER_CSS}
    ${extraCss}
  </style>
</head>
<body>
  <div class="print-toolbar">
    <div style="font-size:12px;font-weight:700;">${escapeHtml(title)}</div>
    <div style="display:flex;gap:8px;">
      <button class="btn-print-go" onclick="window.print()">Imprimir / Salvar PDF</button>
      <button class="btn-print-close" onclick="window.close()">Fechar</button>
    </div>
  </div>
  ${bodyHtml}
</body>
</html>`;
};
