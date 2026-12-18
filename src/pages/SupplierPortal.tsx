import React, { useState } from 'react';
import { User, UserRole } from '../types';
import { useSupplierPortal } from '../hooks/useSupplierPortal';
import {
  buildSupplierStatementCSV,
  generateSupplierStatementHTML,
  SupplierInvoiceRecord,
  SupplierPortalFilters,
} from '../lib/supplierPortalUtils';
import {
  generateAditivoHTML,
  generateContratoGasHTML,
  generateContratoServicoHTML,
  generateCotacaoHTML,
  generateOrdemHTML,
  generateReciboHTML,
} from '../lib/documentTemplates';
import { formatCNPJ, getContractPrintTitle, getDocumentPrintTitle, printDocument } from '../lib/printUtils';
import { useOrderAuthorizationRules } from '../hooks/useOrderAuthorizationRules';
import { useToast } from '../context/ToastContext';
import SupplierSummaryCards from '../components/supplier/SupplierSummaryCards';
import SupplierInvoicesList from '../components/supplier/SupplierInvoicesList';
import SupplierSchoolsSummary from '../components/supplier/SupplierSchoolsSummary';
import ContractsTable from '../components/reports/ContractsTable';
import EntryDocsModal from '../components/financial/EntryDocsModal';

type SupplierTab = 'invoices' | 'contracts' | 'schools';

const INITIAL_FILTERS: SupplierPortalFilters = {
  schoolId: '',
  programId: '',
  paymentState: 'all',
  startDate: '',
  endDate: '',
  search: '',
};

const SupplierPortal: React.FC<{ user: User }> = ({ user }) => {
  const [activeTab, setActiveTab] = useState<SupplierTab>('invoices');
  const [filters, setFilters] = useState<SupplierPortalFilters>(INITIAL_FILTERS);
  const [docsModalEntry, setDocsModalEntry] = useState<any | null>(null);
  const { customRules: orderAuthRules } = useOrderAuthorizationRules();
  const { addToast } = useToast();

  const portal = useSupplierPortal(user, filters);

  const supplierDisplayName = portal.supplierProfile?.name || user.name;
  const supplierCnpj = portal.supplierProfile?.cnpj || null;

  const handlePrintOrder = (inv: SupplierInvoiceRecord) => {
    if (!inv.process) {
      addToast('A Ordem de Compra/Serviço fica disponível assim que a escola concluir a prestação.', 'info');
      return;
    }
    try {
      const html = generateOrdemHTML(inv.process, { customRules: orderAuthRules });
      printDocument(html, getDocumentPrintTitle('ordem', inv.process));
    } catch (err: any) {
      addToast('Erro ao gerar Ordem: ' + err.message, 'error');
    }
  };

  const handlePrintReceipt = (inv: SupplierInvoiceRecord) => {
    try {
      if (inv.process) {
        const html = generateReciboHTML(inv.process);
        printDocument(html, getDocumentPrintTitle('recibo', inv.process));
        return;
      }
      // Recibo Avulso directly from primaryEntry + supplierProfile
      const directProcess: any = {
        id: inv.id,
        financial_entries: [
          {
            ...inv.primaryEntry,
            value: -inv.value,
            suppliers: inv.primaryEntry?.suppliers || portal.supplierProfile,
          },
        ],
        quotes: [],
        items: [],
      };
      const html = generateReciboHTML(directProcess);
      printDocument(html, getDocumentPrintTitle('recibo', directProcess));
    } catch (err: any) {
      addToast('Erro ao gerar Recibo: ' + err.message, 'error');
    }
  };

  const handlePrintMyQuote = (inv: SupplierInvoiceRecord) => {
    if (!inv.process || inv.myQuoteIndex === null) {
      addToast('Cotação não disponível para este fornecimento.', 'info');
      return;
    }
    try {
      const html = generateCotacaoHTML(inv.process, inv.myQuoteIndex);
      printDocument(html, getDocumentPrintTitle('cotacao', inv.process));
    } catch (err: any) {
      addToast('Erro ao gerar Cotação: ' + err.message, 'error');
    }
  };

  const handlePrintContract = (contract: any) => {
    try {
      const proc: any = {
        id: contract.id,
        contract,
        supplier_contracts: contract,
        financial_entries: {
          schools: contract.schools,
          programs: contract.programs,
          rubrics: contract.rubrics,
          suppliers: contract.suppliers || portal.supplierProfile,
          date: contract.start_date,
          value: -(contract.total_value || 0),
        },
        category: contract.category,
        monthly_value: contract.monthly_value,
      };
      let html = '';
      if (contract.terms_json?.is_aditivo) {
        html = generateAditivoHTML(proc);
      } else if (contract.category === 'GÁS') {
        html = generateContratoGasHTML(proc);
      } else {
        html = generateContratoServicoHTML(proc);
      }
      printDocument(html, getContractPrintTitle(contract));
    } catch (err: any) {
      addToast('Erro ao gerar Contrato: ' + err.message, 'error');
    }
  };

  const handleExportExcel = () => {
    if (portal.invoices.length === 0) {
      addToast('Não há fornecimentos no filtro atual para exportar.', 'warning');
      return;
    }
    const csv = buildSupplierStatementCSV(portal.invoices);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Extrato_Fornecimentos_${supplierDisplayName.replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addToast('Extrato Excel (.csv) baixado com sucesso!', 'success');
  };

  const handleExportPDF = () => {
    if (portal.invoices.length === 0) {
      addToast('Não há fornecimentos no filtro atual para exportar.', 'warning');
      return;
    }
    const periodLabel =
      filters.startDate || filters.endDate
        ? `${filters.startDate ? filters.startDate.split('-').reverse().join('/') : 'Início'} até ${filters.endDate ? filters.endDate.split('-').reverse().join('/') : 'Hoje'}`
        : 'Todos os períodos';

    const html = generateSupplierStatementHTML({
      supplierName: supplierDisplayName,
      supplierCnpj,
      invoices: portal.invoices,
      stats: portal.stats,
      periodLabel,
    });
    printDocument(html, `Extrato_${supplierDisplayName}`);
  };

  const hasActiveFilters = Boolean(
    filters.schoolId ||
      filters.programId ||
      filters.paymentState !== 'all' ||
      filters.startDate ||
      filters.endDate ||
      filters.search.trim()
  );

  return (
    <div className="flex flex-col gap-6 pb-16 animate-in fade-in">
      {/* Header Banner */}
      <div className="bg-[#0f172a] border border-white/10 rounded-3xl p-5 md:p-6 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-500/25 flex items-center justify-center text-cyan-400 shrink-0">
            <span className="material-symbols-outlined text-2xl">storefront</span>
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-lg md:text-xl font-black text-white uppercase tracking-tight">
                {supplierDisplayName}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                Portal do Fornecedor
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {supplierCnpj ? `CNPJ/CPF: ${formatCNPJ(supplierCnpj)} • ` : ''}
              Acompanhe suas notas fiscais, pagamentos recebidos, valores a receber, contratos e documentos em um só lugar.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportPDF}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all"
          >
            <span className="material-symbols-outlined text-base text-rose-400">picture_as_pdf</span>
            Extrato PDF
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/30 text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all"
          >
            <span className="material-symbols-outlined text-base">table_view</span>
            Extrato Excel
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <SupplierSummaryCards
        stats={portal.stats}
        activePaymentFilter={filters.paymentState}
        onFilterPayment={(state) => {
          setFilters((prev) => ({ ...prev, paymentState: state }));
          setActiveTab('invoices');
        }}
        onOpenContractsTab={() => setActiveTab('contracts')}
      />

      {/* Filter Bar */}
      <div className="bg-[#0f172a] border border-white/10 rounded-2xl p-4 shadow-lg">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-3">
            <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 block mb-1">
              Pesquisar
            </label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-base">
                search
              </span>
              <input
                type="text"
                placeholder="Descrição, nº NF, valor ou escola..."
                value={filters.search}
                onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
                className="w-full h-10 bg-black/40 border border-white/10 rounded-xl pl-9 pr-3 text-xs text-white outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="lg:col-span-3">
            <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 block mb-1">
              Escola
            </label>
            <select
              value={filters.schoolId}
              onChange={(e) => setFilters((prev) => ({ ...prev, schoolId: e.target.value }))}
              className="w-full h-10 bg-black/40 border border-white/10 rounded-xl px-3 text-xs font-bold text-white outline-none focus:border-primary"
            >
              <option value="">Todas as Minhas Escolas ({portal.availableSchools.length})</option>
              {portal.availableSchools.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 block mb-1">
              Situação
            </label>
            <select
              value={filters.paymentState}
              onChange={(e) => setFilters((prev) => ({ ...prev, paymentState: e.target.value as any }))}
              className="w-full h-10 bg-black/40 border border-white/10 rounded-xl px-3 text-xs font-bold text-white outline-none focus:border-primary"
            >
              <option value="all">Todas as Situações</option>
              <option value="a_receber">A Receber (Pendente)</option>
              <option value="pago">Já Pago</option>
              <option value="com_comprovante">Com Comprovante</option>
              <option value="estornado">Estornado</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 block mb-1">
              De
            </label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters((prev) => ({ ...prev, startDate: e.target.value }))}
              className="w-full h-10 bg-black/40 border border-white/10 rounded-xl px-3 text-xs text-white outline-none focus:border-primary"
            />
          </div>

          <div className="lg:col-span-2 flex gap-2">
            <div className="flex-1">
              <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 block mb-1">
                Até
              </label>
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => setFilters((prev) => ({ ...prev, endDate: e.target.value }))}
                className="w-full h-10 bg-black/40 border border-white/10 rounded-xl px-3 text-xs text-white outline-none focus:border-primary"
              />
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => setFilters(INITIAL_FILTERS)}
                title="Limpar filtros"
                className="h-10 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 text-[10px] font-black uppercase shrink-0"
              >
                <span className="material-symbols-outlined text-base">filter_alt_off</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tabs Container */}
      <div className="bg-[#0f172a] border border-white/10 rounded-3xl shadow-xl overflow-hidden">
        <div className="px-4 md:px-6 pt-4 border-b border-white/10 bg-black/20">
          <div className="flex flex-wrap gap-1.5 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab('invoices')}
              className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-2 transition-all ${
                activeTab === 'invoices'
                  ? 'bg-primary text-white shadow-lg shadow-primary/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="material-symbols-outlined text-base">receipt_long</span>
              Notas & Prestações
              <span className="px-1.5 py-0.5 rounded-md bg-black/30 text-[10px] font-mono">
                {portal.invoices.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('contracts')}
              className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-2 transition-all ${
                activeTab === 'contracts'
                  ? 'bg-primary text-white shadow-lg shadow-primary/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="material-symbols-outlined text-base">history_edu</span>
              Meus Contratos
              <span className="px-1.5 py-0.5 rounded-md bg-black/30 text-[10px] font-mono">
                {portal.contracts.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('schools')}
              className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-2 transition-all ${
                activeTab === 'schools'
                  ? 'bg-primary text-white shadow-lg shadow-primary/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <span className="material-symbols-outlined text-base">school</span>
              Resumo por Escola
              <span className="px-1.5 py-0.5 rounded-md bg-black/30 text-[10px] font-mono">
                {portal.schoolSummary.length}
              </span>
            </button>
          </div>
        </div>

        <div className="p-4 md:p-6">
          {portal.isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
              <span className="material-symbols-outlined text-4xl animate-spin text-primary">sync</span>
              <span className="text-xs font-bold uppercase tracking-widest">Carregando seus fornecimentos...</span>
            </div>
          ) : activeTab === 'invoices' ? (
            <SupplierInvoicesList
              invoices={portal.invoices}
              onPrintOrder={handlePrintOrder}
              onPrintReceipt={handlePrintReceipt}
              onPrintMyQuote={handlePrintMyQuote}
              onOpenDocs={(inv) => setDocsModalEntry(inv.primaryEntry)}
            />
          ) : activeTab === 'contracts' ? (
            <ContractsTable
              contracts={portal.contracts}
              canEdit={false}
              canDelete={false}
              isSupplier={true}
              onPrint={handlePrintContract}
            />
          ) : (
            <SupplierSchoolsSummary
              rows={portal.schoolSummary}
              onSelectSchool={(schoolId) => {
                setFilters((prev) => ({ ...prev, schoolId }));
                setActiveTab('invoices');
              }}
            />
          )}
        </div>
      </div>

      {/* Document & Attachment Modal (strictly scoped to Fornecedor) */}
      <EntryDocsModal
        isOpen={Boolean(docsModalEntry)}
        onClose={() => setDocsModalEntry(null)}
        entry={docsModalEntry}
        userRole={UserRole.FORNECEDOR}
      />
    </div>
  );
};

export default SupplierPortal;
