import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, UserRole } from '../types';
import { useAccessibleSchools } from '../hooks/usePermissions';
import { useConfirm } from '../context/ConfirmContext';
import { filterSchoolsByStatus, getIncludedSchoolIds } from '../lib/schoolStatus';
import { MultiSelectOption } from '../components/common/MultiSelectFilter';
import { useDocumentSafe } from '../hooks/useDocumentSafe';
import {
    INITIAL_VAULT_FILTERS,
    VaultDocument,
    VaultDossier,
    VaultFilters,
    computeDocumentationGaps,
    computeVaultStats,
    extractYearMonthKey,
    filterVaultDocuments,
    groupDocumentsIntoDossiers,
    normalizeCategoryGroup,
} from '../lib/documentSafeUtils';
import { VaultStatsCards } from '../components/vault/VaultStatsCards';
import { VaultFilterBar } from '../components/vault/VaultFilterBar';
import { VaultDossierList } from '../components/vault/VaultDossierList';
import { VaultFilesTable } from '../components/vault/VaultFilesTable';
import { VaultAuditModal } from '../components/vault/VaultAuditModal';
import { VaultPagination } from '../components/vault/VaultPagination';
import { VaultGapsTab } from '../components/vault/VaultGapsTab';
import { VaultStatementsTab } from '../components/vault/VaultStatementsTab';
import { VaultContractsTab } from '../components/vault/VaultContractsTab';

type VaultTab = 'dossiers' | 'gaps' | 'statements' | 'contracts';

const MONTH_LABEL_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
});

const DocumentSafe: React.FC<{ user: User }> = ({ user }) => {
    const navigate = useNavigate();
    const { confirm } = useConfirm();

    const {
        loading,
        loadingExtra,
        rawEntries,
        rawProcesses,
        documents,
        statements,
        contracts,
        schools,
        programs,
        suppliers,
        isSavingChecklist,
        zipProgress,
        refresh,
        saveChecklist,
        batchValidateDocs,
        batchResetDocs,
        exportDocsAsZip,
        exportStatementsAsZip,
    } = useDocumentSafe(user);

    const [activeTab, setActiveTab] = useState<VaultTab>('dossiers');
    const [viewMode, setViewMode] = useState<'dossier' | 'list'>('dossier');
    const [filters, setFilters] = useState<VaultFilters>(INITIAL_VAULT_FILTERS);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [selectedDocIds, setSelectedDocIds] = useState<Set<string>>(new Set());

    // Split-Screen Audit Modal state
    const [auditQueueIds, setAuditQueueIds] = useState<string[]>([]);
    const [auditIndex, setAuditIndex] = useState<number>(0);
    const [isAuditOpen, setIsAuditOpen] = useState(false);

    const isSupplier = user.role === UserRole.FORNECEDOR;

    // Reset pagination when filters/tab/view change
    useEffect(() => {
        setPage(1);
    }, [filters, activeTab, viewMode]);

    // Accessible schools respecting schoolStatus filter
    const accessibleSchools = useAccessibleSchools(user, schools);
    const filterableSchools = useMemo(
        () => filterSchoolsByStatus(accessibleSchools, filters.schoolStatus),
        [accessibleSchools, filters.schoolStatus]
    );
    const includedSchoolIds = useMemo(() => {
        if (schools.length === 0) return null;
        return getIncludedSchoolIds(accessibleSchools, filters.schoolStatus);
    }, [schools.length, accessibleSchools, filters.schoolStatus]);

    // Filter Options
    const schoolOptions: MultiSelectOption[] = useMemo(
        () => filterableSchools.map((s: any) => ({ value: s.id, label: s.name })),
        [filterableSchools]
    );

    const programOptions: MultiSelectOption[] = useMemo(
        () => programs.map((p: any) => ({ value: p.id, label: p.name })),
        [programs]
    );

    const supplierOptions: MultiSelectOption[] = useMemo(
        () =>
            suppliers.map((s: any) => ({
                value: s.id,
                label: s.name,
                sublabel: s.cnpj || undefined,
            })),
        [suppliers]
    );

    const categoryOptions: MultiSelectOption[] = useMemo(() => {
        const defaults = [
            'Prestação Completa',
            'Nota Fiscal',
            'Espelho da Nota',
            'Comprovante',
            'Certidões',
            'CNPJ',
            'Ata de Assembleia',
            'Consolidação',
            'Ordem de Compra / Serviço',
            'Pesquisa de Preços (Cotações)',
            'Recibo / Quitação',
            'Extrato Bancário',
            'Guia (DARF/GPS)',
            'Justificativa / Outros',
            'Outros',
        ];
        const set = new Set<string>(defaults);
        for (const doc of documents) {
            set.add(normalizeCategoryGroup(doc.category));
        }
        return Array.from(set).map((cat) => ({ value: cat, label: cat }));
    }, [documents]);

    const availablePeriods = useMemo(() => {
        const map = new Map<string, string>();
        for (const doc of documents) {
            const key = extractYearMonthKey(doc.entry_date);
            if (!key || map.has(key)) continue;
            const [m, y] = key.split('-').map(Number);
            if (!m || !y) continue;
            const label = MONTH_LABEL_FORMATTER.format(new Date(Date.UTC(y, m - 1, 15)));
            map.set(key, label.charAt(0).toUpperCase() + label.slice(1));
        }
        for (const st of statements) {
            const key = `${String(st.month).padStart(2, '0')}-${st.year}`;
            if (!map.has(key)) {
                const label = MONTH_LABEL_FORMATTER.format(new Date(Date.UTC(st.year, st.month - 1, 15)));
                map.set(key, label.charAt(0).toUpperCase() + label.slice(1));
            }
        }
        return Array.from(map.entries())
            .map(([value, label]) => ({ value, label }))
            .sort((a, b) => {
                const [am, ay] = a.value.split('-').map(Number);
                const [bm, by] = b.value.split('-').map(Number);
                return (by || 0) - (ay || 0) || (bm || 0) - (am || 0);
            });
    }, [documents, statements]);

    // Core Filtered Documents (without quick filter for accurate KPI bar counts, then with quick filter)
    const baseFilteredDocs = useMemo(
        () => filterVaultDocuments(documents, { ...filters, quick: 'all' }, includedSchoolIds),
        [documents, filters, includedSchoolIds]
    );

    const filteredDocs = useMemo(
        () =>
            filters.quick === 'all'
                ? baseFilteredDocs
                : filterVaultDocuments(documents, filters, includedSchoolIds),
        [baseFilteredDocs, documents, filters, includedSchoolIds]
    );

    const stats = useMemo(() => computeVaultStats(baseFilteredDocs), [baseFilteredDocs]);
    const dossiers = useMemo(() => groupDocumentsIntoDossiers(filteredDocs), [filteredDocs]);

    // Documentation Gaps
    const documentationGaps = useMemo(
        () => computeDocumentationGaps(rawEntries, rawProcesses, filters, includedSchoolIds),
        [rawEntries, rawProcesses, filters, includedSchoolIds]
    );

    // Filtered Bank Statements
    const filteredStatements = useMemo(() => {
        const searchNorm = filters.search.trim().toLowerCase();
        const schoolSet = filters.schools.length > 0 ? new Set(filters.schools) : null;
        const programSet = filters.programs.length > 0 ? new Set(filters.programs) : null;

        return statements.filter((st) => {
            if (schoolSet) {
                if (!schoolSet.has(st.school_id)) return false;
            } else if (includedSchoolIds && includedSchoolIds.size > 0 && st.school_id) {
                if (!includedSchoolIds.has(st.school_id)) return false;
            }
            if (programSet && !programSet.has(st.program_id)) return false;
            if (filters.period) {
                const key = `${String(st.month).padStart(2, '0')}-${st.year}`;
                if (key !== filters.period) return false;
            }
            if (searchNorm) {
                const text = `${st.school_name} ${st.program_name} ${st.bank_account_label} ${st.account_type} ${st.pdf_name || ''} ${st.file_name || ''}`.toLowerCase();
                if (!text.includes(searchNorm)) return false;
            }
            return true;
        });
    }, [statements, filters, includedSchoolIds]);

    // Filtered Contracts
    const filteredContracts = useMemo(() => {
        const searchNorm = filters.search.trim().toLowerCase();
        const schoolSet = filters.schools.length > 0 ? new Set(filters.schools) : null;
        const programSet = filters.programs.length > 0 ? new Set(filters.programs) : null;
        const supplierSet = filters.suppliers.length > 0 ? new Set(filters.suppliers) : null;

        return contracts.filter((c) => {
            if (schoolSet) {
                if (!schoolSet.has(c.school_id)) return false;
            } else if (includedSchoolIds && includedSchoolIds.size > 0 && c.school_id) {
                if (!includedSchoolIds.has(c.school_id)) return false;
            }
            if (programSet && !programSet.has(c.program_id)) return false;
            if (supplierSet && !supplierSet.has(c.supplier_id)) return false;
            if (searchNorm) {
                const text = `${c.contract_number || ''} ${c.description} ${c.school_name} ${c.program_name} ${c.supplier_name}`.toLowerCase();
                if (!text.includes(searchNorm)) return false;
            }
            return true;
        });
    }, [contracts, filters, includedSchoolIds]);

    // Live doc lookup map for Split-Screen modal (always reflects optimistic checklist saves)
    const docById = useMemo(() => {
        const map = new Map<string, VaultDocument>();
        for (const d of documents) map.set(d.id, d);
        return map;
    }, [documents]);

    const auditQueueDocs = useMemo(
        () => auditQueueIds.map((id) => docById.get(id)).filter((d): d is VaultDocument => Boolean(d)),
        [auditQueueIds, docById]
    );

    const selectedDocsList = useMemo(
        () => filteredDocs.filter((d) => selectedDocIds.has(d.id)),
        [filteredDocs, selectedDocIds]
    );

    // Handlers
    const handleOpenAudit = (doc: VaultDocument, queue: VaultDocument[]) => {
        const ids = queue.map((q) => q.id);
        const idx = Math.max(0, ids.indexOf(doc.id));
        setAuditQueueIds(ids);
        setAuditIndex(idx);
        setIsAuditOpen(true);
    };

    const handleToggleSelectDoc = (id: string) => {
        setSelectedDocIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleToggleSelectPage = (pageDocs: VaultDocument[]) => {
        setSelectedDocIds((prev) => {
            const next = new Set(prev);
            const allSelected = pageDocs.every((d) => next.has(d.id));
            for (const d of pageDocs) {
                if (allSelected) next.delete(d.id);
                else next.add(d.id);
            }
            return next;
        });
    };

    const handleValidateDossier = async (dossier: VaultDossier) => {
        const ok = await confirm({
            title: 'Validar Dossiê Completo',
            message: `Confirmar aprovação (5/5 critérios) de todos os ${dossier.documents.length} arquivo(s) de "${dossier.description}"?`,
        });
        if (!ok) return;
        await batchValidateDocs(dossier.documents);
    };

    const handleBatchValidateSelected = async () => {
        if (selectedDocsList.length === 0) return;
        const ok = await confirm({
            title: 'Validar Documentos Selecionados',
            message: `Marcar ${selectedDocsList.length} documento(s) como Validados (5/5 critérios)?`,
        });
        if (!ok) return;
        const done = await batchValidateDocs(selectedDocsList);
        if (done) setSelectedDocIds(new Set());
    };

    const handleBatchResetSelected = async () => {
        if (selectedDocsList.length === 0) return;
        const ok = await confirm({
            title: 'Reabrir Conferência',
            message: `Retornar ${selectedDocsList.length} documento(s) para o status Pendente?`,
        });
        if (!ok) return;
        const done = await batchResetDocs(selectedDocsList);
        if (done) setSelectedDocIds(new Set());
    };

    const tabs: Array<{ id: VaultTab; label: string; icon: string; count: number; hidden?: boolean }> = [
        { id: 'dossiers', label: 'Despesas & Prestações', icon: 'folder_managed', count: dossiers.length },
        { id: 'gaps', label: 'Auditoria de Lacunas', icon: 'rule_folder', count: documentationGaps.length },
        { id: 'statements', label: 'Extratos Bancários', icon: 'account_balance', count: filteredStatements.length, hidden: isSupplier },
        { id: 'contracts', label: 'Contratos', icon: 'history_edu', count: filteredContracts.length, hidden: isSupplier },
    ];

    return (
        <div className="flex flex-col gap-5 pb-28 animate-in fade-in">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-500/25 flex items-center justify-center text-cyan-400 shrink-0">
                        <span className="material-symbols-outlined text-3xl">folder_managed</span>
                    </div>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                            Cofre Digital de Documentos
                        </h1>
                        <p className="text-slate-400 text-xs sm:text-sm">
                            Central unificada de conferência, auditoria de lacunas e exportação de dossiês.
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={refresh}
                    disabled={loading}
                    className="self-start md:self-auto h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 text-xs font-bold flex items-center gap-2 transition-all disabled:opacity-50"
                >
                    <span className={`material-symbols-outlined text-base ${loading ? 'animate-spin' : ''}`}>refresh</span>
                    Atualizar Acervo
                </button>
            </div>

            {/* Unified Archive Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-white/5 pb-3">
                {tabs
                    .filter((t) => !t.hidden)
                    .map((tab) => {
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 border transition-all ${
                                    active
                                        ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-lg shadow-cyan-500/20'
                                        : 'bg-card-dark/60 text-slate-400 border-white/5 hover:text-white hover:border-white/15'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[17px]">{tab.icon}</span>
                                <span>{tab.label}</span>
                                <span
                                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-black leading-none ${
                                        active
                                            ? 'bg-black/20 text-slate-950'
                                            : tab.id === 'gaps' && tab.count > 0
                                                ? 'bg-amber-500/20 text-amber-300'
                                                : 'bg-white/10 text-slate-300'
                                    }`}
                                >
                                    {tab.count}
                                </span>
                            </button>
                        );
                    })}
            </div>

            {/* Live ZIP Export Progress Banner */}
            {zipProgress && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
                    <div className="flex items-center gap-3 min-w-0">
                        <span className="material-symbols-outlined text-emerald-400 animate-spin">sync</span>
                        <div className="min-w-0">
                            <p className="text-xs font-black text-emerald-200 uppercase tracking-wider">
                                Empacotando ZIP ({zipProgress.completed} / {zipProgress.total})
                            </p>
                            {zipProgress.currentFile && (
                                <p className="text-[11px] text-emerald-300/70 truncate">{zipProgress.currentFile}</p>
                            )}
                        </div>
                    </div>
                    <div className="w-full sm:w-56 h-2 bg-black/40 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-emerald-400 transition-all duration-150"
                            style={{
                                width: `${Math.round((zipProgress.completed / (zipProgress.total || 1)) * 100)}%`,
                            }}
                        />
                    </div>
                </div>
            )}

            {/* KPIs (shown on main Despesas & Prestações tab) */}
            {activeTab === 'dossiers' && (
                <VaultStatsCards
                    totalFiltered={stats.total}
                    totalOverall={documents.length}
                    validated={stats.validated}
                    issues={stats.issues}
                    pending={stats.pending}
                    fullPackets={stats.fullPackets}
                    activeQuick={filters.quick}
                    onSelectQuick={(q) => setFilters((f) => ({ ...f, quick: q }))}
                />
            )}

            {/* Shared Smart Filter Bar */}
            <VaultFilterBar
                filters={filters}
                setFilters={setFilters}
                viewMode={viewMode}
                setViewMode={setViewMode}
                showViewToggle={activeTab === 'dossiers'}
                showCategoryFilter={activeTab === 'dossiers'}
                showQuickPills={activeTab === 'dossiers'}
                schoolOptions={schoolOptions}
                programOptions={programOptions}
                categoryOptions={categoryOptions}
                supplierOptions={supplierOptions}
                availablePeriods={availablePeriods}
                onExportZip={
                    activeTab === 'dossiers'
                        ? () =>
                              exportDocsAsZip(
                                  filteredDocs,
                                  `Cofre_Documentos_${new Date().toISOString().slice(0, 10)}`
                              )
                        : undefined
                }
                exportZipLabel={`Baixar Recorte (${filteredDocs.length})`}
                exportDisabled={filteredDocs.length === 0}
                isExportingZip={Boolean(zipProgress)}
            />

            {/* Tab Content */}
            {activeTab === 'dossiers' && (
                <>
                    {viewMode === 'dossier' ? (
                        <>
                            <VaultDossierList
                                dossiers={dossiers}
                                loading={loading}
                                page={page}
                                pageSize={pageSize}
                                selectedDocIds={selectedDocIds}
                                onToggleSelectDoc={handleToggleSelectDoc}
                                onOpenAudit={handleOpenAudit}
                                onValidateDossier={handleValidateDossier}
                                onExportDossierZip={(dossier) =>
                                    exportDocsAsZip(
                                        dossier.documents,
                                        `Dossie_${dossier.school_name}_${dossier.description}`
                                    )
                                }
                                isSaving={isSavingChecklist}
                                isExportingZip={Boolean(zipProgress)}
                            />
                            <VaultPagination
                                page={page}
                                pageSize={pageSize}
                                totalItems={dossiers.length}
                                itemLabel="dossiês"
                                onPageChange={setPage}
                                onPageSizeChange={setPageSize}
                            />
                        </>
                    ) : (
                        <>
                            <VaultFilesTable
                                documents={filteredDocs}
                                loading={loading}
                                page={page}
                                pageSize={pageSize}
                                selectedDocIds={selectedDocIds}
                                onToggleSelectDoc={handleToggleSelectDoc}
                                onToggleSelectPage={handleToggleSelectPage}
                                onOpenAudit={handleOpenAudit}
                            />
                            <VaultPagination
                                page={page}
                                pageSize={pageSize}
                                totalItems={filteredDocs.length}
                                itemLabel="arquivos"
                                onPageChange={setPage}
                                onPageSizeChange={setPageSize}
                                pageSizeOptions={[25, 50, 100]}
                            />
                        </>
                    )}
                </>
            )}

            {activeTab === 'gaps' && (
                <VaultGapsTab
                    gaps={documentationGaps}
                    loading={loading}
                    onGoToEntries={() => navigate('/entries')}
                    onGoToReports={() => navigate('/reports')}
                />
            )}

            {activeTab === 'statements' && !isSupplier && (
                <VaultStatementsTab
                    statements={filteredStatements}
                    loading={loading || loadingExtra}
                    onExportStatementsZip={(items) =>
                        exportStatementsAsZip(
                            items,
                            `Extratos_Bancarios_${new Date().toISOString().slice(0, 10)}`
                        )
                    }
                    isExportingZip={Boolean(zipProgress)}
                />
            )}

            {activeTab === 'contracts' && !isSupplier && (
                <VaultContractsTab
                    contracts={filteredContracts}
                    loading={loading || loadingExtra}
                />
            )}

            {/* Floating Batch Actions Toolbar */}
            {activeTab === 'dossiers' && selectedDocsList.length > 0 && (
                <div className="fixed bottom-4 md:bottom-7 left-1/2 -translate-x-1/2 bg-[#0f172a] border border-cyan-500/40 w-[95%] md:w-auto px-4 py-3 md:px-6 rounded-2xl shadow-2xl shadow-cyan-500/15 flex flex-wrap items-center justify-between md:justify-center gap-3 z-40 animate-in slide-in-from-bottom-6">
                    <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-full bg-cyan-500 text-slate-950 font-black text-xs flex items-center justify-center">
                            {selectedDocsList.length}
                        </span>
                        <span className="text-xs font-bold text-white hidden sm:inline">
                            {selectedDocsList.length === 1 ? 'arquivo selecionado' : 'arquivos selecionados'}
                        </span>
                    </div>
                    <div className="hidden md:block h-6 w-px bg-white/10" />
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            disabled={isSavingChecklist}
                            onClick={handleBatchValidateSelected}
                            className="h-9 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all disabled:opacity-50"
                        >
                            <span className="material-symbols-outlined text-base">done_all</span>
                            Validar (5/5)
                        </button>
                        <button
                            type="button"
                            disabled={isSavingChecklist}
                            onClick={handleBatchResetSelected}
                            className="h-9 px-3 rounded-xl bg-white/5 hover:bg-amber-500/20 text-slate-300 hover:text-amber-300 border border-white/10 text-[11px] font-bold uppercase tracking-wider transition-all disabled:opacity-50"
                        >
                            Reabrir
                        </button>
                        <button
                            type="button"
                            disabled={Boolean(zipProgress)}
                            onClick={() =>
                                exportDocsAsZip(
                                    selectedDocsList,
                                    `Selecao_Cofre_${new Date().toISOString().slice(0, 10)}`
                                )
                            }
                            className="h-9 px-3.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500 text-cyan-200 hover:text-slate-950 border border-cyan-500/35 text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all disabled:opacity-50"
                        >
                            <span className="material-symbols-outlined text-base">folder_zip</span>
                            Baixar ZIP
                        </button>
                        <button
                            type="button"
                            onClick={() => setSelectedDocIds(new Set())}
                            className="h-9 px-2.5 text-xs font-bold text-slate-400 hover:text-white"
                        >
                            Limpar
                        </button>
                    </div>
                </div>
            )}

            {/* Split-Screen Conference Modal */}
            <VaultAuditModal
                isOpen={isAuditOpen}
                docsQueue={auditQueueDocs}
                currentIndex={auditIndex}
                onSelectIndex={setAuditIndex}
                onClose={() => setIsAuditOpen(false)}
                onSaveChecklist={saveChecklist}
                isSaving={isSavingChecklist}
            />
        </div>
    );
};

export default DocumentSafe;
