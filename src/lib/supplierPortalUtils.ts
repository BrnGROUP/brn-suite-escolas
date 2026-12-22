import { calculateContractExecutedValue } from './contractStatusHelper';
import { escapeHtml, formatCNPJ, formatCurrency } from './printUtils';

export type SupplierPaymentState = 'pago' | 'a_receber' | 'estornado';

export interface SupplierInvoiceAttachment {
  id?: string;
  name: string;
  url: string;
  category?: string;
  source?: 'entry' | 'process';
}

export interface SupplierInvoiceRecord {
  id: string; // primary financial_entry id
  entryIds: string[];
  batchId: string | null;
  isRateio: boolean;
  supplierId: string;
  supplierName: string;
  supplierCnpj: string | null;
  schoolId: string;
  schoolName: string;
  programId: string;
  programName: string;
  rubricName: string;
  nature: string;
  description: string;
  documentNumber: string | null;
  invoiceDate: string | null;
  date: string;
  paymentDate: string | null;
  paymentMethod: string | null;
  value: number; // Always positive from supplier's perspective
  rawStatus: string;
  paymentState: SupplierPaymentState;
  attachments: SupplierInvoiceAttachment[];
  hasComprovante: boolean;
  hasNotaFiscal: boolean;
  hasPrestacaoCompleta: boolean;
  hasProcess: boolean;
  processId: string | null;
  processStatus: string | null;
  process: any | null;
  primaryEntry: any;
  myQuoteIndex: number | null;
}

export interface SupplierPortalFilters {
  supplierId?: string;
  schoolId: string;
  programId: string;
  paymentState: 'all' | 'a_receber' | 'pago' | 'com_comprovante' | 'estornado';
  startDate: string;
  endDate: string;
  search: string;
}

export interface SupplierPortalStats {
  totalFaturado: number;
  totalRecebido: number;
  totalAReceber: number;
  receivedPct: number;
  invoicesCount: number;
  paidCount: number;
  pendingCount: number;
  estornadoCount: number;
  schoolsCount: number;
  activeContractsCount: number;
  contractsTotalValue: number;
  contractsRemainingBalance: number;
}

export interface SupplierSchoolSummaryRow {
  schoolId: string;
  schoolName: string;
  invoicesCount: number;
  paidCount: number;
  pendingCount: number;
  totalFaturado: number;
  totalRecebido: number;
  totalAReceber: number;
}

const round2 = (v: number): number => Number((Number(v) || 0).toFixed(2));

export const classifySupplierPaymentState = (status?: string | null): SupplierPaymentState => {
  const norm = String(status || '').trim().toLowerCase();
  if (norm.includes('estornad') || norm.includes('cancelad')) return 'estornado';
  if (
    norm === 'pago' ||
    norm === 'conciliado' ||
    norm === 'consolidado' ||
    norm === 'recebido'
  ) {
    return 'pago';
  }
  return 'a_receber';
};

const mergeAttachments = (entryAtts: any[], procAtts: any[]): SupplierInvoiceAttachment[] => {
  const seen = new Set<string>();
  const out: SupplierInvoiceAttachment[] = [];

  const pushList = (list: any[], source: 'entry' | 'process') => {
    if (!Array.isArray(list)) return;
    list.forEach((a) => {
      if (!a?.url || seen.has(a.url)) return;
      seen.add(a.url);
      out.push({
        id: a.id,
        name: a.name || a.category || 'Documento',
        url: a.url,
        category: a.category,
        source,
      });
    });
  };

  pushList(entryAtts, 'entry');
  pushList(procAtts, 'process');
  return out;
};

const stripRateioRubricSuffix = (desc: string, rubricName?: string | null): string => {
  const clean = String(desc || '').trim();
  if (!rubricName) return clean;
  const suffix = ` - ${rubricName.trim()}`;
  if (clean.toUpperCase().endsWith(suffix.toUpperCase())) {
    return clean.slice(0, -suffix.length).trim();
  }
  return clean;
};

/**
 * Unifies supplier financial_entries (grouping split rateios by batch_id) with accountability_processes
 * into a single clean list of invoices/supplies from the supplier's perspective.
 */
export const buildSupplierInvoices = (params: {
  entries: any[];
  processes: any[];
  supplierId?: string | null;
  supplierIds?: string[];
}): SupplierInvoiceRecord[] => {
  const { entries = [], processes = [], supplierId, supplierIds } = params;
  const linkedSupplierSet = new Set<string>([
    ...(supplierId ? [supplierId] : []),
    ...(Array.isArray(supplierIds) ? supplierIds.filter(Boolean) : []),
  ]);

  const activeEntries = entries.filter(
    (e) => e && !e.is_suspended && e.type === 'Saída'
  );

  // Map active accountability processes by financial_entry_id
  const processByEntryId = new Map<string, any>();
  processes.forEach((p) => {
    if (!p || p.is_suspended) return;
    if (p.financial_entry_id) {
      processByEntryId.set(p.financial_entry_id, p);
    }
  });

  // Group entries by batch_id (or individual entry id)
  const grouped = new Map<string, any[]>();
  activeEntries.forEach((e) => {
    const key = e.batch_id ? `batch::${e.batch_id}` : `entry::${e.id}`;
    const list = grouped.get(key) || [];
    list.push(e);
    grouped.set(key, list);
  });

  const records: SupplierInvoiceRecord[] = [];

  grouped.forEach((group) => {
    const primary = group[0];
    const isRateio = Boolean(primary.batch_id && group.length > 1);
    const entryIds = group.map((e) => e.id);
    const totalValue = round2(group.reduce((acc, e) => acc + Math.abs(Number(e.value) || 0), 0));

    // Find linked accountability process across any sibling in the rateio
    let matchedProcess: any = null;
    for (const e of group) {
      const found = processByEntryId.get(e.id);
      if (found) {
        matchedProcess = found;
        break;
      }
    }

    // Attach batch_entries to process for unified PDF printing if rateio
    const hydratedProcess = matchedProcess
      ? {
          ...matchedProcess,
          ...(isRateio ? { batch_entries: group } : {}),
        }
      : null;

    // Collect attachments across all group entries and process
    const allEntryAtts = group.flatMap((e) => (Array.isArray(e.attachments) ? e.attachments : []));
    const procAtts = Array.isArray(hydratedProcess?.attachments) ? hydratedProcess.attachments : [];
    const mergedAttachments = mergeAttachments(allEntryAtts, procAtts);

    const hasComprovante = mergedAttachments.some((a) =>
      String(a.category || a.name || '').toLowerCase().includes('comprovante')
    );
    const hasNotaFiscal = mergedAttachments.some((a) => {
      const cat = String(a.category || a.name || '').toLowerCase();
      return cat.includes('nota') || cat.includes('nf') || cat.includes('danfe');
    });
    const hasPrestacaoCompleta = mergedAttachments.some((a) => {
      const cat = String(a.category || '').toLowerCase();
      return cat.includes('prestação completa') || cat.includes('prestacao completa');
    });

    // Resolve consolidated payment state (estornado if all estornado, pago if any paid/reconciled, else a_receber)
    const states = group.map((e) => classifySupplierPaymentState(e.status));
    let paymentState: SupplierPaymentState = 'a_receber';
    if (states.every((s) => s === 'estornado')) {
      paymentState = 'estornado';
    } else if (states.some((s) => s === 'pago')) {
      paymentState = 'pago';
    }

    // Find this supplier's own quote index in the process
    let myQuoteIndex: number | null = null;
    if (hydratedProcess?.accountability_quotes && Array.isArray(hydratedProcess.accountability_quotes)) {
      const idx = hydratedProcess.accountability_quotes.findIndex(
        (q: any) =>
          (q.supplier_id && linkedSupplierSet.has(q.supplier_id)) ||
          q.is_winner === true
      );
      if (idx >= 0) myQuoteIndex = idx;
    }

    const rubricNames = Array.from(
      new Set(group.map((e) => e.rubrics?.name).filter(Boolean))
    );
    const rubricName = rubricNames.length > 0 ? rubricNames.join(' + ') : 'Geral';

    const baseDescription = isRateio
      ? stripRateioRubricSuffix(primary.description || '', primary.rubrics?.name)
      : String(primary.description || 'Fornecimento');

    const resolvedSupplierId = primary.supplier_id || primary.suppliers?.id || '';
    const resolvedSupplierName = primary.suppliers?.name || 'Empresa';
    const resolvedSupplierCnpj = primary.suppliers?.cnpj || null;

    records.push({
      id: primary.id,
      entryIds,
      batchId: primary.batch_id || null,
      isRateio,
      supplierId: resolvedSupplierId,
      supplierName: resolvedSupplierName,
      supplierCnpj: resolvedSupplierCnpj,
      schoolId: primary.school_id,
      schoolName: primary.schools?.name || 'Escola',
      programId: primary.program_id || '',
      programName: primary.programs?.name || 'Programa',
      rubricName,
      nature: primary.nature || 'Custeio',
      description: baseDescription,
      documentNumber: primary.document_number || null,
      invoiceDate: primary.invoice_date || null,
      date: primary.date,
      paymentDate: primary.payment_date || null,
      paymentMethod: primary.payment_methods?.name || null,
      value: totalValue,
      rawStatus: primary.status || 'Pendente',
      paymentState,
      attachments: mergedAttachments,
      hasComprovante,
      hasNotaFiscal,
      hasPrestacaoCompleta,
      hasProcess: Boolean(hydratedProcess),
      processId: hydratedProcess?.id || null,
      processStatus: hydratedProcess?.status || null,
      process: hydratedProcess,
      primaryEntry: primary,
      myQuoteIndex,
    });
  });

  // Sort most recent first (by invoiceDate || date)
  return records.sort((a, b) => {
    const da = a.invoiceDate || a.date || '';
    const db = b.invoiceDate || b.date || '';
    return db.localeCompare(da);
  });
};

export const filterSupplierInvoices = (
  invoices: SupplierInvoiceRecord[],
  filters: SupplierPortalFilters
): SupplierInvoiceRecord[] => {
  const searchRaw = filters.search.trim().toLowerCase();
  const searchNumeric = searchRaw.replace(/[r$\s.]/g, '').replace(',', '.');

  return invoices.filter((inv) => {
    if (filters.supplierId && inv.supplierId !== filters.supplierId) return false;
    if (filters.schoolId && inv.schoolId !== filters.schoolId) return false;
    if (filters.programId && inv.programId !== filters.programId) return false;

    if (filters.paymentState === 'a_receber' && inv.paymentState !== 'a_receber') return false;
    if (filters.paymentState === 'pago' && inv.paymentState !== 'pago') return false;
    if (filters.paymentState === 'estornado' && inv.paymentState !== 'estornado') return false;
    if (filters.paymentState === 'com_comprovante' && !inv.hasComprovante) return false;

    const refDate = (inv.invoiceDate || inv.date || '').slice(0, 10);
    if (filters.startDate && refDate && refDate < filters.startDate) return false;
    if (filters.endDate && refDate && refDate > filters.endDate) return false;

    if (searchRaw) {
      const valueBr = inv.value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const valueFixed = inv.value.toFixed(2);
      const hay = `${inv.description} ${inv.schoolName} ${inv.programName} ${inv.rubricName} ${inv.supplierName} ${inv.documentNumber || ''} ${valueBr}`.toLowerCase();
      const matchesText = hay.includes(searchRaw);
      const matchesNum = Boolean(searchNumeric && !Number.isNaN(Number(searchNumeric)) && (valueFixed.includes(searchNumeric) || valueBr.includes(searchRaw)));
      if (!matchesText && !matchesNum) return false;
    }

    return true;
  });
};

export const calculateSupplierPortalStats = (
  invoices: SupplierInvoiceRecord[],
  contracts: any[] = []
): SupplierPortalStats => {
  let totalFaturado = 0;
  let totalRecebido = 0;
  let totalAReceber = 0;
  let paidCount = 0;
  let pendingCount = 0;
  let estornadoCount = 0;
  const schools = new Set<string>();

  invoices.forEach((inv) => {
    if (inv.schoolId) schools.add(inv.schoolId);
    if (inv.paymentState === 'estornado') {
      estornadoCount++;
      return;
    }
    totalFaturado += inv.value;
    if (inv.paymentState === 'pago') {
      totalRecebido += inv.value;
      paidCount++;
    } else {
      totalAReceber += inv.value;
      pendingCount++;
    }
  });

  const activeContracts = (contracts || []).filter((c) => c && c.status === 'Ativo');
  let contractsTotalValue = 0;
  let contractsRemainingBalance = 0;

  activeContracts.forEach((c) => {
    const total = Math.abs(Number(c.total_value) || 0);
    const executed =
      typeof c.executed_value === 'number'
        ? c.executed_value
        : calculateContractExecutedValue(c.financial_entries);
    contractsTotalValue += total;
    contractsRemainingBalance += Math.max(0, total - executed);
  });

  const roundedFaturado = round2(totalFaturado);
  const roundedRecebido = round2(totalRecebido);
  const roundedAReceber = round2(totalAReceber);
  const receivedPct = roundedFaturado > 0 ? round2((roundedRecebido / roundedFaturado) * 100) : 0;

  return {
    totalFaturado: roundedFaturado,
    totalRecebido: roundedRecebido,
    totalAReceber: roundedAReceber,
    receivedPct,
    invoicesCount: paidCount + pendingCount,
    paidCount,
    pendingCount,
    estornadoCount,
    schoolsCount: schools.size,
    activeContractsCount: activeContracts.length,
    contractsTotalValue: round2(contractsTotalValue),
    contractsRemainingBalance: round2(contractsRemainingBalance),
  };
};

export const groupSupplierSummaryBySchool = (
  invoices: SupplierInvoiceRecord[]
): SupplierSchoolSummaryRow[] => {
  const map = new Map<string, SupplierSchoolSummaryRow>();

  invoices.forEach((inv) => {
    if (inv.paymentState === 'estornado') return;
    const prev = map.get(inv.schoolId) || {
      schoolId: inv.schoolId,
      schoolName: inv.schoolName,
      invoicesCount: 0,
      paidCount: 0,
      pendingCount: 0,
      totalFaturado: 0,
      totalRecebido: 0,
      totalAReceber: 0,
    };
    prev.invoicesCount += 1;
    prev.totalFaturado = round2(prev.totalFaturado + inv.value);
    if (inv.paymentState === 'pago') {
      prev.paidCount += 1;
      prev.totalRecebido = round2(prev.totalRecebido + inv.value);
    } else {
      prev.pendingCount += 1;
      prev.totalAReceber = round2(prev.totalAReceber + inv.value);
    }
    map.set(inv.schoolId, prev);
  });

  return Array.from(map.values()).sort((a, b) => {
    if (Math.abs(b.totalAReceber - a.totalAReceber) > 0.01) {
      return b.totalAReceber - a.totalAReceber;
    }
    return b.totalFaturado - a.totalFaturado;
  });
};

const fmtDateBR = (iso?: string | null): string => {
  if (!iso) return '—';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

const stateLabel = (s: SupplierPaymentState): string => {
  if (s === 'pago') return 'Pago';
  if (s === 'estornado') return 'Estornado';
  return 'A Receber';
};

/**
 * Generates a UTF-8 semicolon CSV extract of the supplier's supplies/invoices.
 */
export const buildSupplierStatementCSV = (invoices: SupplierInvoiceRecord[]): string => {
  const headers = [
    'Data NF',
    'Nº NF',
    'Empresa',
    'Escola',
    'Descrição',
    'Programa',
    'Situação',
    'Data Pagamento',
    'Forma Pagamento',
    'Valor (R$)',
    'Prestação de Contas',
  ];

  const escapeCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const rows = invoices.map((inv) => [
    fmtDateBR(inv.invoiceDate || inv.date),
    inv.documentNumber || '',
    inv.supplierName || '',
    inv.schoolName,
    inv.description,
    inv.programName,
    stateLabel(inv.paymentState),
    fmtDateBR(inv.paymentDate),
    inv.paymentMethod || '',
    inv.value.toFixed(2).replace('.', ','),
    inv.hasProcess ? (inv.processStatus || 'Montada') : 'Em preparação',
  ]);

  return '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCell).join(';')).join('\r\n');
};

/**
 * Generates a clean print-ready HTML statement for the supplier (PDF export via print dialog).
 */
export const generateSupplierStatementHTML = (params: {
  supplierName: string;
  supplierCnpj?: string | null;
  invoices: SupplierInvoiceRecord[];
  stats: SupplierPortalStats;
  periodLabel?: string;
}): string => {
  const { supplierName, supplierCnpj, invoices, stats, periodLabel } = params;

  const rowsHtml = invoices
    .map(
      (inv) => `
      <tr>
        <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;white-space:nowrap;">${escapeHtml(fmtDateBR(inv.invoiceDate || inv.date))}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;white-space:nowrap;">${escapeHtml(inv.documentNumber || '—')}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(inv.schoolName)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(inv.description)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;white-space:nowrap;">${escapeHtml(fmtDateBR(inv.paymentDate))}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-weight:700;color:${
          inv.paymentState === 'pago' ? '#047857' : inv.paymentState === 'estornado' ? '#64748b' : '#b45309'
        };">${escapeHtml(stateLabel(inv.paymentState))}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;white-space:nowrap;${
          inv.paymentState === 'estornado' ? 'text-decoration:line-through;color:#94a3b8;' : ''
        }">${escapeHtml(formatCurrency(inv.value))}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Extrato de Fornecimentos - ${escapeHtml(supplierName)}</title>
  <style>
    @page { size: A4 landscape; margin: 0; }
    body { font-family: Arial, sans-serif; color: #0f172a; font-size: 11px; margin: 0; padding: 1.2cm; }
    @media print { body { padding: 1.2cm !important; } }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
    .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 16px; }
    .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
    .card-label { font-size: 9px; text-transform: uppercase; font-weight: 700; color: #64748b; }
    .card-val { font-size: 16px; font-weight: 800; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 10px; }
    thead th { background: #0f172a; color: #fff; text-align: left; padding: 7px 8px; font-size: 9px; text-transform: uppercase; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div style="font-size:16px;font-weight:800;text-transform:uppercase;">Extrato de Fornecimentos</div>
      <div style="font-size:12px;font-weight:700;margin-top:2px;">${escapeHtml(supplierName)}</div>
      ${supplierCnpj ? `<div style="font-size:10px;color:#475569;">CNPJ/CPF: ${escapeHtml(formatCNPJ(supplierCnpj))}</div>` : ''}
    </div>
    <div style="text-align:right;font-size:10px;color:#475569;">
      <div><strong>Período:</strong> ${escapeHtml(periodLabel || 'Todos os períodos')}</div>
    </div>
  </div>

  <div class="cards">
    <div class="card">
      <div class="card-label">Total Faturado (${stats.invoicesCount} nota(s))</div>
      <div class="card-val" style="color:#0f172a;">${escapeHtml(formatCurrency(stats.totalFaturado))}</div>
    </div>
    <div class="card">
      <div class="card-label">Já Recebido (${stats.paidCount} nota(s))</div>
      <div class="card-val" style="color:#047857;">${escapeHtml(formatCurrency(stats.totalRecebido))}</div>
    </div>
    <div class="card">
      <div class="card-label">A Receber (${stats.pendingCount} nota(s))</div>
      <div class="card-val" style="color:#b45309;">${escapeHtml(formatCurrency(stats.totalAReceber))}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Data NF</th>
        <th>Nº NF</th>
        <th>Escola</th>
        <th>Descrição</th>
        <th>Dt. Pgto</th>
        <th>Situação</th>
        <th style="text-align:right;">Valor</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="7" style="padding:16px;text-align:center;color:#64748b;">Nenhum fornecimento encontrado no filtro.</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;
};
