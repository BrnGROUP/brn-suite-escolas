
import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { generateRelatorioGerencialHTML, generateLivroTomboHTML, generateLivroTomboCSV } from '../lib/reportUtils';
import { TransactionStatus, User, UserRole } from '../types';
import { usePermissions, useAccessibleSchools } from '../hooks/usePermissions';
import {
    filterSchoolsByStatus,
    getIncludedSchoolIds,
    isSchoolOperational,
    SchoolStatusFilter
} from '../lib/schoolStatus';
import StatsCards from '../components/financial/StatsCards';
import FilterBar from '../components/financial/FilterBar';
import FinancialTable from '../components/financial/FinancialTable';
import { useFinancialEntries, FinancialEntryExtended } from '../hooks/useFinancialEntries';
import ReprogrammedBalancesModal from '../components/financial/ReprogrammedBalancesModal';
import EntryFormModal from '../components/financial/EntryFormModal';
import { PlanItemPrefill } from '../hooks/useEntryForm';
import EntryDocsModal from '../components/financial/EntryDocsModal';
import ReportOptionsModal from '../components/reports/ReportOptionsModal';
import { generateCSV, ReportOptions } from '../lib/reportUtils';
import { filterReprogrammedBalances } from '../lib/financialCalculations';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { updateContractStatusFromEntries } from '../lib/contractStatusHelper';
import { calcItemTotal } from '../lib/printUtils';
import { logAuditEvent } from '../lib/auditLogger';
import {
    getMissingPaidRequirements,
    isSimplifiedEntryCategory,
    shouldAutoConcludeAccountability,
} from '../lib/entryValidation';
import { stripPaymentLabelPrefix } from '../lib/entryDuplicateCheck';
import SuspendRecordModal from '../components/common/SuspendRecordModal';

const FinancialEntries: React.FC<{ user: User }> = ({ user }) => {
    const { confirm } = useConfirm();
    const location = useLocation();
    const navigate = useNavigate();
    const [prefillFromPlanItem, setPrefillFromPlanItem] = useState<PlanItemPrefill | null>(null);
    // Search and Filter States
    const [filters, setFilters] = useState({
        schoolStatus: 'ativa' as SchoolStatusFilter,
        schools: [] as string[],
        programs: [] as string[],
        rubrics: [] as string[],
        suppliers: [] as string[],
        school: '',
        program: '',
        rubric: '',
        supplier: '',
        startDate: '',
        endDate: '',
        nature: '',
        search: ''
    });
    const [quickFilter, setQuickFilter] = useState('all');

    // Hook for data fetching and management
    const {
        entries,
        allEntries,
        stats,
        auxData,
        loading,
        reprogrammedBalances,
        fetchReprogrammedBalances,
        refresh
    } = useFinancialEntries(user, { ...filters, quick: quickFilter });

    // UI States
    const [showForm, setShowForm] = useState(false);
    const [showFilters, setShowFilters] = useState(false);
    const [showReprogrammedModal, setShowReprogrammedModal] = useState(false);
    const [showReportOptions, setShowReportOptions] = useState(false);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);

    // Editing state
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editingBatchId, setEditingBatchId] = useState<string | null>(null);

    // Docs state
    const [showDocsModal, setShowDocsModal] = useState(false);
    const [selectedEntryForDocs, setSelectedEntryForDocs] = useState<FinancialEntryExtended | null>(null);
    const [suspendingEntry, setSuspendingEntry] = useState<FinancialEntryExtended | null>(null);
    const [isSuspending, setIsSuspending] = useState(false);

    // Destructure auxData
    const { schools, programs, rubrics, periods } = auxData;

    // Permissions and accessibility
    const entryPerm = usePermissions(user, 'entries');
    const accessibleSchools = useAccessibleSchools(user, schools);
    const filterableSchools = useMemo(
        () => filterSchoolsByStatus(accessibleSchools, filters.schoolStatus),
        [accessibleSchools, filters.schoolStatus]
    );
    // Schools selectable in creation modals: obey current schoolStatus filter (default: Apenas Ativas) and never allow Inativas
    const modalSchools = useMemo(
        () => filterableSchools.filter((s) => isSchoolOperational(s)),
        [filterableSchools]
    );

    const { addToast } = useToast();

    useEffect(() => {
        const incoming = (location.state as any)?.prefillFromPlanItem as PlanItemPrefill | undefined;
        if (incoming) {
            setEditingId(null);
            setEditingBatchId(null);
            setPrefillFromPlanItem(incoming);
            setShowForm(true);
            navigate(location.pathname, { replace: true, state: null });
        }
    }, [location.state, location.pathname, navigate]);

    const handleEdit = (entry: FinancialEntryExtended) => {
        if (entry.is_locked && user.role !== UserRole.ADMIN) {
            addToast('Este lançamento está travado por um fechamento semestral e não pode ser editado.', 'warning');
            return;
        }
        setEditingId(entry.id);
        setEditingBatchId(entry.batch_id || null);
        setShowForm(true);
    };

    const handleManageDocs = (entry: FinancialEntryExtended) => {
        setSelectedEntryForDocs(entry);
        setShowDocsModal(true);
    };

    const handleDelete = async (entry: FinancialEntryExtended) => {
        if (!entryPerm.canDelete && user.role !== UserRole.ADMIN) {
            addToast('Apenas administradores (ou usuários autorizados) podem excluir lançamentos definitivamente. Utilize a opção Suspender.', 'warning');
            return;
        }
        if (entry.is_locked && user.role !== UserRole.ADMIN) {
            addToast('Este lançamento está travado por um fechamento semestral e não pode ser excluído.', 'warning');
            return;
        }
        if (!await confirm({
            title: entry.is_locked ? 'Excluir Lançamento Travado (Aviso de Admin)' : 'Excluir Lançamento',
            message: entry.is_locked 
                ? 'ATENÇÃO: Este lançamento está travado por um fechamento semestral. Deseja realmente excluí-lo? Esta ação será registrada no log de auditoria.'
                : 'Tem certeza de que deseja excluir este lançamento permanentemente? Esta ação não pode ser desfeita.',
            isDestructive: true
        })) return;
        const { error } = await supabase.from('financial_entries').delete().eq('id', entry.id);

        if (error) {
            addToast(`Erro: ${error.message}`, 'error');
        } else {
            await logAuditEvent({
                user,
                action: entry.is_locked ? 'DELETE_LOCKED' : 'DELETE',
                entityType: 'entry',
                entityId: entry.id,
                schoolId: entry.school_id,
                summary: `${entry.is_locked ? 'ADMIN BYPASS: ' : ''}Lançamento excluído: ${entry.description} (R$ ${Math.abs(entry.value).toFixed(2)})`,
                details: `Exclusão definitiva. Descrição: ${entry.description}, Valor: ${entry.value}, Data: ${entry.date}${entry.is_locked ? `, Fechamento ID: ${entry.locked_by_closure_id || 'N/A'}` : ''}`,
            });
            if (entry.contract_id) {
                await updateContractStatusFromEntries(entry.contract_id);
            }
            addToast('Lançamento excluído com sucesso', 'success');
            refresh();
        }
    };

    const handleConfirmSuspendEntry = async (reason: string) => {
        if (!suspendingEntry) return;
        if (!entryPerm.canSuspend) {
            addToast('Você não tem permissão para suspender lançamentos.', 'warning');
            return;
        }
        if (suspendingEntry.is_locked && user.role !== UserRole.ADMIN) {
            addToast('Este lançamento está travado por um fechamento semestral e não pode ser suspenso.', 'warning');
            return;
        }
        setIsSuspending(true);
        try {
            const payload = {
                is_suspended: true,
                suspended_at: new Date().toISOString(),
                suspended_by: user.id,
                suspended_by_name: user.name,
                suspension_reason: reason,
            };
            const { error } = await supabase.from('financial_entries').update(payload).eq('id', suspendingEntry.id);
            if (error) throw error;

            await logAuditEvent({
                user,
                action: 'SUSPEND',
                entityType: 'entry',
                entityId: suspendingEntry.id,
                entryId: suspendingEntry.id,
                schoolId: suspendingEntry.school_id,
                summary: `Lançamento suspenso: ${suspendingEntry.description} (Motivo: ${reason})`,
                details: `Suspenso por ${user.name}. Motivo: ${reason}`,
                changes: {
                    is_suspended: { old: false, new: true },
                    suspension_reason: { old: suspendingEntry.suspension_reason || null, new: reason },
                },
            });
            if (suspendingEntry.contract_id) {
                await updateContractStatusFromEntries(suspendingEntry.contract_id);
            }
            addToast('Lançamento suspenso. Ele foi removido dos cálculos e destacado nos alertas.', 'success');
            setSuspendingEntry(null);
            refresh();
        } catch (err: any) {
            addToast(`Erro ao suspender lançamento: ${err.message}`, 'error');
        } finally {
            setIsSuspending(false);
        }
    };

    const handleReactivateEntry = async (entry: FinancialEntryExtended) => {
        if (!entryPerm.canSuspend) {
            addToast('Você não tem permissão para reativar lançamentos.', 'warning');
            return;
        }
        if (!await confirm({
            title: 'Reativar Lançamento Suspenso',
            message: `Deseja reativar "${entry.description}"? O lançamento voltará a compor os cálculos financeiros normalmente.`,
        })) return;

        const { error } = await supabase
            .from('financial_entries')
            .update({
                is_suspended: false,
                suspended_at: null,
                suspended_by: null,
                suspended_by_name: null,
                suspension_reason: null,
            })
            .eq('id', entry.id);

        if (error) {
            addToast(`Erro ao reativar: ${error.message}`, 'error');
            return;
        }

        await logAuditEvent({
            user,
            action: 'REACTIVATE',
            entityType: 'entry',
            entityId: entry.id,
            entryId: entry.id,
            schoolId: entry.school_id,
            summary: `Lançamento reativado: ${entry.description}`,
            changes: { is_suspended: { old: true, new: false } },
        });
        if (entry.contract_id) {
            await updateContractStatusFromEntries(entry.contract_id);
        }
        addToast('Lançamento reativado com sucesso!', 'success');
        refresh();
    };

    const onToggleSelect = (id: string) => {
        setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
    };

    const onToggleSelectAll = () => {
        setSelectedIds(prev => prev.length === entries.length ? [] : entries.map(e => e.id));
    };

    const handleBulkDelete = async () => {
        if (!entryPerm.canDelete && user.role !== UserRole.ADMIN) {
            addToast('Você não tem permissão para excluir lançamentos em lote.', 'warning');
            return;
        }
        const selectedEntries = entries.filter(e => selectedIds.includes(e.id));
        const hasLocked = selectedEntries.some(e => e.is_locked);
        if (hasLocked && user.role !== UserRole.ADMIN) {
            addToast('Um ou mais lançamentos selecionados estão travados por um fechamento semestral e não podem ser excluídos.', 'warning');
            return;
        }
        if (!await confirm({
            title: hasLocked ? 'Excluir Lançamentos Travados (Aviso de Admin)' : 'Excluir Lançamentos Selecionados',
            message: hasLocked
                ? `ATENÇÃO: Dentre os selecionados, existem lançamentos travados por fechamento semestral. Deseja realmente excluir todos os ${selectedIds.length} lançamentos selecionados? Esta ação será registrada no log de auditoria.`
                : `Tem certeza de que deseja excluir os ${selectedIds.length} lançamentos selecionados? Esta ação não pode ser desfeita.`,
            isDestructive: true
        })) return;
        const contractIdsToUpdate = Array.from(
            new Set(selectedEntries.map(e => e.contract_id).filter(Boolean))
        );

        const { error } = await supabase.from('financial_entries').delete().in('id', selectedIds);
        if (error) {
            addToast(`Erro: ${error.message}`, 'error');
        } else {
            const details = selectedEntries.map(e => `[Desc: ${e.description}, Val: ${e.value}, Data: ${e.date}]`).join('; ');
            await logAuditEvent({
                user,
                action: hasLocked ? 'BULK_DELETE_LOCKED' : 'BULK_DELETE',
                entityType: 'entry',
                summary: `Exclusão em lote de ${selectedEntries.length} lançamento(s)`,
                details,
            });
            for (const cid of contractIdsToUpdate) {
                await updateContractStatusFromEntries(cid);
            }
            addToast(`${selectedIds.length} lançamentos excluídos!`, 'success');
            setSelectedIds([]);
            refresh();
        }
    };

    const handleExport = async (options: ReportOptions) => {
        setShowReportOptions(false);
        try {
            const reportSchools = options.filterSchools?.length
                ? options.filterSchools
                : options.filterSchool ? [options.filterSchool] : [];
            const reportPrograms = options.filterPrograms?.length
                ? options.filterPrograms
                : options.filterProgram ? [options.filterProgram] : [];
            const reportRubrics = options.filterRubrics || [];
            const reportSuppliers = options.filterSuppliers || [];

            const sameSet = (a: string[], b: string[]) =>
                a.length === b.length && a.every((v) => b.includes(v));

            const filtersChanged =
                !sameSet(reportSchools, filters.schools) ||
                !sameSet(reportPrograms, filters.programs) ||
                !sameSet(reportRubrics, filters.rubrics) ||
                !sameSet(reportSuppliers, filters.suppliers) ||
                (options.filterStartDate || '') !== (filters.startDate || '') ||
                (options.filterEndDate || '') !== (filters.endDate || '');

            const exportIncludedIds = getIncludedSchoolIds(
                accessibleSchools,
                filters.schoolStatus,
                reportSchools.length > 0 ? reportSchools : undefined
            );

            let exportEntries: any[];
            if (filtersChanged) {
                // Filter directly from allEntries (already role-scoped and paginated past 1000-row limit)
                const schoolSet = new Set(reportSchools);
                const programSet = new Set(reportPrograms);
                const includeNoneRubric = reportRubrics.includes('none');
                const rubricSet = new Set(reportRubrics.filter((id) => id !== 'none'));
                const supplierSet = new Set(reportSuppliers);

                exportEntries = allEntries
                    .filter((e: any) => !e.is_suspended)
                    .filter((e: any) => accessibleSchools.length === 0 || exportIncludedIds.has(e.school_id))
                    .filter((e: any) => reportSchools.length === 0 || schoolSet.has(e.school_id))
                    .filter((e: any) => reportPrograms.length === 0 || programSet.has(e.program_id))
                    .filter((e: any) => {
                        if (reportRubrics.length === 0) return true;
                        if (includeNoneRubric && !e.rubric_id) return true;
                        return Boolean(e.rubric_id && rubricSet.has(e.rubric_id));
                    })
                    .filter((e: any) => reportSuppliers.length === 0 || Boolean(e.supplier_id && supplierSet.has(e.supplier_id)))
                    .filter((e: any) => !options.filterStartDate || String(e.date || '').slice(0, 10) >= options.filterStartDate)
                    .filter((e: any) => !options.filterEndDate || String(e.date || '').slice(0, 10) <= options.filterEndDate)
                    .map((e: any) => ({
                        ...e,
                        inep: e.schools?.inep || '',
                    }));
            } else {
                exportEntries = entries
                    .filter((e: any) => !e.is_suspended)
                    .map((e: any) => ({
                        ...e,
                        inep: (e as any).schools?.inep || '',
                    }));
            }

            if (options.reportMode === 'livro_tombo') {
                const capitalEntries = exportEntries.filter(e => e.nature === 'Capital' && e.type === 'Saída');
                if (capitalEntries.length === 0) {
                    addToast('Não há lançamentos de Capital (Saídas) no período para gerar o Livro Tombo.', 'warning');
                    return;
                }

                const entryIds = capitalEntries.map(e => e.id);
                const { data: processes, error: pError } = await supabase
                    .from('accountability_processes')
                    .select('*, accountability_items(*)')
                    .in('financial_entry_id', entryIds);

                if (pError) throw pError;

                const rows: any[] = [];
                const omittedInvoices: string[] = [];

                capitalEntries.forEach(e => {
                    const process = processes?.find(p => p.financial_entry_id === e.id);
                    const items = process?.accountability_items || [];
                    if (items.length === 0) {
                        omittedInvoices.push(e.document_number || e.description || e.date);
                    } else {
                        items.forEach((item: any) => {
                            rows.push({
                                date: e.invoice_date || e.date,
                                docType: e.document_number ? 'NFE' : 'S/N',
                                docNumber: e.document_number || '-',
                                description: item.description,
                                quantity: Number(item.quantity || 1),
                                unitPrice: Number(item.winner_unit_price || 0),
                                totalPrice: calcItemTotal(item.quantity ?? 1, item.winner_unit_price),
                                paymentNumber: e.auth_number || '-',
                                paymentDate: e.payment_date || ''
                            });
                        });
                    }
                });

                if (omittedInvoices.length > 0) {
                    addToast(`Aviso: ${omittedInvoices.length} nota(s) omitida(s) por prestação de contas incompleta: ${omittedInvoices.join(', ')}`, 'warning');
                }

                if (rows.length === 0) {
                    addToast('Nenhum lançamento possui prestação de contas concluída para gerar o Livro Tombo.', 'error');
                    return;
                }

                if (options.format === 'csv') {
                    generateLivroTomboCSV(rows);
                    addToast('Livro Tombo Excel gerado com sucesso!', 'success');
                    return;
                }

                const schoolName = reportSchools.length === 1
                    ? (options.filterSchoolNames?.[0] || capitalEntries.find(e => e.school_id === reportSchools[0])?.school || 'Unidade Escolar')
                    : reportSchools.length > 1
                    ? (options.filterSchoolNames?.join(' / ') || `${reportSchools.length} Unidades Escolares`)
                    : 'Todas as Unidades';
                    
                const yearText = options.filterStartDate 
                    ? new Date(options.filterStartDate + 'T12:00:00').getFullYear().toString()
                    : new Date().getFullYear().toString();

                const html = await generateLivroTomboHTML(rows, schoolName, yearText);
                const win = window.open('', '_blank');
                if (win) {
                    win.document.write(html);
                    win.document.close();
                }
                return;
            }

            // Always filter reprogrammed balances to match report scope (including multiple schools, programs, rubrics & nature)
            let allowedSchoolIds: string[] | undefined;
            if (user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE) {
                allowedSchoolIds = user.schoolId ? [user.schoolId] : [];
            } else if (user.role === UserRole.TECNICO_GEE) {
                allowedSchoolIds = user.assignedSchools || [];
            }

            if (accessibleSchools.length > 0) {
                const statusAllowed = Array.from(exportIncludedIds);
                allowedSchoolIds = allowedSchoolIds
                    ? allowedSchoolIds.filter((id) => exportIncludedIds.has(id))
                    : statusAllowed;
            }

            const exportReprogrammed = filterReprogrammedBalances(reprogrammedBalances, {
                schools: reportSchools,
                programs: reportPrograms,
                rubrics: reportRubrics,
                nature: filtersChanged ? undefined : filters.nature,
                allowedSchoolIds
            });

            // Recalculate stats for the report specifically
            const exportStats = {
                income: 0,
                expense: 0,
                balance: 0,
                reprogrammed: exportReprogrammed.reduce((acc, r: any) => acc + Number(r.value || 0), 0)
            };

            exportEntries.forEach(e => {
                const val = Number(e.value) || 0;
                if (e.type === 'Entrada') exportStats.income += val;
                else exportStats.expense += Math.abs(val);
            });
            exportStats.balance = exportStats.income - exportStats.expense;

            if (options.format === 'csv') {
                generateCSV(exportEntries);
                addToast('Planilha Excel gerada com sucesso!', 'success');
                return;
            }

            const html = await generateRelatorioGerencialHTML(exportEntries, exportStats, filters, exportReprogrammed, options);
            const win = window.open('', '_blank');
            if (win) {
                win.document.write(html);
                win.document.close();
            }
        } catch (err) {
            console.error('Export Error:', err);
            addToast('Erro ao gerar relatório', 'error');
        }
    };

    const reconcileEntries = async (ids: string[]) => {
        if (!entryPerm.canEdit) {
            addToast('Você não tem permissão para conciliar lançamentos.', 'warning');
            return;
        }

        const targetEntries = allEntries.filter(e => ids.includes(e.id));
        const incompleteEntries: Array<{ description: string; missing: string[] }> = [];

        for (const entry of targetEntries) {
            const isSimplifiedCat = isSimplifiedEntryCategory(entry.category);
            const isPnae = (entry.program || '').toUpperCase().includes('PNAE');
            const availAccounts = (auxData.bankAccounts || []).filter(
                (b: any) => b.school_id === entry.school_id && b.program_id === entry.program_id
            ).length;

            const missing = getMissingPaidRequirements({
                type: entry.type === 'Entrada' ? 'Entrada' : 'Saída',
                isSimplified: isSimplifiedCat,
                isPnae,
                availableBankAccountsCount: availAccounts,
                selectedBankAccountId: entry.bank_account_id || '',
                selectedPaymentMethodId: entry.payment_method_id || '',
                authNumber: stripPaymentLabelPrefix(entry.auth_number) || '',
                paymentDate: entry.payment_date || '',
                attachments: entry.attachments || [],
            });

            if (missing.length > 0) {
                incompleteEntries.push({ description: entry.description, missing });
            }
        }

        if (incompleteEntries.length > 0) {
            const firstIncomplete = incompleteEntries[0];
            if (incompleteEntries.length === 1 && firstIncomplete) {
                addToast(
                    `Não é possível conciliar "${firstIncomplete.description}": faltam ${firstIncomplete.missing.join(', ')}. Edite o lançamento para completar.`,
                    'warning'
                );
            } else {
                addToast(
                    `${incompleteEntries.length} lançamento(s) não podem ser conciliados sem dados de pagamento completos e comprovante anexado.`,
                    'warning'
                );
            }
            return;
        }

        if (!await confirm({
            title: 'Conciliar Lançamentos',
            message: `Deseja realmente conciliar os ${ids.length} lançamentos selecionados? Isso consolidará os registros no sistema.`
        })) return;
        const { error } = await supabase.from('financial_entries').update({ status: TransactionStatus.CONCILIADO }).in('id', ids);
        if (error) {
            addToast(`Erro: ${error.message}`, 'error');
        } else {
            await logAuditEvent({
                user,
                action: 'CONCILIATE',
                entityType: 'entry',
                entryId: ids.length === 1 ? ids[0] : null,
                summary: `${ids.length} lançamento(s) marcado(s) como Conciliado`,
            });

            // Auto-conclude linked accountability processes that already have Prestação Completa attached
            const { data: linkedProcs } = await supabase
                .from('accountability_processes')
                .select('id, financial_entry_id, status, attachments')
                .in('financial_entry_id', ids)
                .neq('status', 'Concluído');

            if (Array.isArray(linkedProcs) && linkedProcs.length > 0) {
                const toConcludeIds = linkedProcs
                    .filter((proc: any) => {
                        const entry = targetEntries.find(e => e.id === proc.financial_entry_id);
                        return shouldAutoConcludeAccountability(TransactionStatus.CONCILIADO, [
                            ...(proc.attachments || []),
                            ...(entry?.attachments || []),
                        ]);
                    })
                    .map((proc: any) => proc.id);

                if (toConcludeIds.length > 0) {
                    await supabase
                        .from('accountability_processes')
                        .update({ status: 'Concluído', updated_at: new Date().toISOString() })
                        .in('id', toConcludeIds);
                }
            }

            addToast(`${ids.length} lançamentos conciliados`, 'success');
        }
        setSelectedIds([]);
        refresh();
    };

    return (
        <div className="p-4 md:p-8 space-y-8 animate-in fade-in duration-500 pb-32">
            {/* Header Area */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-inner">
                        <span className="material-symbols-outlined text-3xl">account_balance</span>
                    </div>
                    <div>
                        <h1 className="text-3xl font-black text-white tracking-tight">Movimentação Financeira</h1>
                        <p className="text-slate-500 font-medium">Gestão de entradas e saídas de recursos</p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                    {entryPerm.canCreate && (
                        <button
                            onClick={() => { setEditingId(null); setEditingBatchId(null); setShowForm(true); }}
                            className="bg-primary hover:bg-primary-hover text-white font-black px-6 py-3 rounded-2xl flex items-center gap-2 shadow-lg shadow-primary/20 transition-all active:scale-95 flex-1 md:flex-none justify-center"
                        >
                            <span className="material-symbols-outlined">add_circle</span>
                            Novo Lançamento
                        </button>
                    )}
                    {user.role !== UserRole.FORNECEDOR && (
                        <button
                            onClick={() => setShowReprogrammedModal(true)}
                            className="bg-surface-dark hover:bg-white/5 text-slate-400 hover:text-white font-black px-6 py-3 rounded-2xl flex items-center gap-2 border border-white/5 transition-all flex-1 md:flex-none justify-center"
                        >
                            <span className="material-symbols-outlined">restart_alt</span>
                            Saldos Reprogramados
                        </button>
                    )}
                </div>
            </div>

            {/* Stats Summary */}
            <StatsCards stats={stats} />

            {/* Main Action Bar */}
            <div className="bg-surface-dark border border-white/5 rounded-[2rem] shadow-2xl overflow-hidden">
                <div className="p-4 md:p-6 space-y-6">
                    <FilterBar
                        filters={filters}
                        setFilters={setFilters}
                        quickFilter={quickFilter}
                        setQuickFilter={setQuickFilter}
                        showFilters={showFilters}
                        setShowFilters={setShowFilters}
                        auxData={{ ...auxData, schools: filterableSchools }}
                        onPrintReport={() => setShowReportOptions(true)}
                    />

                    <FinancialTable
                        entries={entries}
                        totalCount={allEntries.length}
                        loading={loading}
                        selectedIds={selectedIds}
                        canEdit={entryPerm.canEdit}
                        canSuspend={entryPerm.canSuspend}
                        canDelete={entryPerm.canDelete}
                        isAdmin={user.role === UserRole.ADMIN}
                        onToggleSelect={onToggleSelect}
                        onToggleSelectAll={onToggleSelectAll}
                        onEdit={handleEdit}
                        onDelete={handleDelete}
                        onSuspend={(entry) => setSuspendingEntry(entry)}
                        onReactivate={handleReactivateEntry}
                        onManageDocs={handleManageDocs}
                        onConciliate={(id) => reconcileEntries([id])}
                    />
                </div>
            </div>

            {/* Selection Toolbar (Floating) */}
            {selectedIds.length > 0 && (entryPerm.canEdit || entryPerm.canDelete) && (
                <div className="fixed bottom-4 md:bottom-8 left-1/2 -translate-x-1/2 bg-[#0f172a] border border-primary/30 w-[95%] md:w-auto px-4 py-3 md:px-6 md:py-4 rounded-3xl shadow-2xl shadow-primary/20 flex flex-row items-center justify-between md:justify-center gap-3 md:gap-8 z-40 animate-in slide-in-from-bottom-8">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-white text-xs font-black shrink-0">
                            {selectedIds.length}
                        </div>
                        <span className="hidden md:inline text-white font-bold text-sm tracking-tight">Selecionados</span>
                    </div>
                    <div className="h-8 w-px bg-white/10" />
                    <div className="flex items-center gap-2">
                        {entryPerm.canEdit && (
                            <button onClick={() => reconcileEntries(selectedIds)} className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all">Conciliar</button>
                        )}
                        {entryPerm.canDelete && (
                            <button onClick={handleBulkDelete} className="bg-red-600/10 hover:bg-red-600 text-red-500 hover:text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all border border-red-600/20">Excluir</button>
                        )}
                        <button onClick={() => setSelectedIds([])} className="text-slate-400 hover:text-white text-xs font-bold px-2">Limpar</button>
                    </div>
                </div>
            )}

            {/* Modals */}
            <EntryFormModal
                isOpen={showForm}
                onClose={() => { setShowForm(false); setPrefillFromPlanItem(null); }}
                user={user}
                editingId={editingId}
                editingBatchId={editingBatchId}
                auxData={auxData}
                accessibleSchools={modalSchools}
                onSave={() => refresh()}
                prefillFromPlanItem={prefillFromPlanItem}
            />

            <ReprogrammedBalancesModal
                isOpen={showReprogrammedModal}
                onClose={() => setShowReprogrammedModal(false)}
                reprogrammedBalances={reprogrammedBalances}
                fetchReprogrammedBalances={fetchReprogrammedBalances}
                accessibleSchools={modalSchools}
                programs={programs}
                rubrics={rubrics}
                periods={periods}
                canEdit={entryPerm.canEdit}
                canDelete={entryPerm.canDelete}
                currentUser={user}
            />
            <SuspendRecordModal
                isOpen={Boolean(suspendingEntry)}
                onClose={() => setSuspendingEntry(null)}
                onConfirm={handleConfirmSuspendEntry}
                title="Suspender Lançamento"
                recordLabel={suspendingEntry?.description || ''}
                recordMeta={
                    suspendingEntry
                        ? `${suspendingEntry.school} • ${Math.abs(suspendingEntry.value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} • ${new Date(suspendingEntry.date + 'T12:00:00').toLocaleDateString('pt-BR')}`
                        : undefined
                }
                isSubmitting={isSuspending}
            />
            <ReportOptionsModal
                isOpen={showReportOptions}
                onClose={() => setShowReportOptions(false)}
                onGenerate={handleExport}
                auxData={{
                    schools: filterableSchools,
                    programs: auxData.programs,
                    rubrics: auxData.rubrics,
                    suppliers: auxData.suppliers,
                    periods: auxData.periods
                }}
                currentFilters={filters}
            />
            <EntryDocsModal
                isOpen={showDocsModal}
                onClose={() => setShowDocsModal(false)}
                entry={selectedEntryForDocs}
                userRole={user.role}
            />
        </div>
    );
};

export default FinancialEntries;
