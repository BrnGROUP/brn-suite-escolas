
import React, { useMemo, useRef, useState } from 'react';
import { User, AccountabilityProcess, UserRole } from '../types';
import {
  filterOperationalSchools,
  filterSchoolsByStatus,
  getSchoolStatus,
  isSchoolOperational,
  SCHOOL_STATUS_FILTER_OPTIONS,
  SchoolStatusFilter
} from '../lib/schoolStatus';
import { printDocument, getContractPrintTitle, getDocumentPrintTitle, sumItemTotals } from '../lib/printUtils';
import {
  generateAtaHTML, 
  generateConsolidacaoHTML, 
  generateOrdemHTML, 
  generateReciboHTML, 
  generateCotacaoHTML, 
  generateContratoServicoHTML,
  generateContratoGasHTML,
  generateAditivoHTML,
  generateAllDocumentsHTML,
  generateAllContractDocumentsHTML
} from '../lib/documentTemplates';
import { resolveOrdemAuthorizationText } from '../lib/orderAuthorizationText';
import { useOrderAuthorizationRules } from '../hooks/useOrderAuthorizationRules';
import { supabase } from '../lib/supabaseClient';
import { usePermissions, useAccessibleSchools } from '../hooks/usePermissions';
import { useReports } from '../hooks/useReports';
import { useToast } from '../context/ToastContext';
import { logAuditEvent } from '../lib/auditLogger';
import { updateContractStatusFromEntries } from '../lib/contractStatusHelper';
import SuspendRecordModal from '../components/common/SuspendRecordModal';
import LinkContractEntryModal from '../components/reports/LinkContractEntryModal';
import { useConfirm } from '../context/ConfirmContext';
import { formatCurrency } from '../lib/printUtils';

// Subcomponents
import ReportsTable from '../components/reports/ReportsTable';
import AccountabilityProcessModal from '../components/reports/AccountabilityProcessModal';
import SupplierContractModal from '../components/reports/SupplierContractModal';
import ContractsTable from '../components/reports/ContractsTable';
import { ContractDocsModal } from '../components/reports/ContractDocsModal';
import EntryFormModal from '../components/financial/EntryFormModal';
import { useAuxData } from '../hooks/useAuxData';

const Reports: React.FC<{ user: User }> = ({ user }) => {
  // UI State
  const [showNewProcessModal, setShowNewProcessModal] = useState(false);
  const [showNewContractModal, setShowNewContractModal] = useState(false);
  const [editingProcessId, setEditingProcessId] = useState<string | null>(null);
  const [editingContractId, setEditingContractId] = useState<string | null>(null);
  const [view, setView] = useState<'processes' | 'contracts'>('processes');
  const [showContractDocsModal, setShowContractDocsModal] = useState(false);
  const [selectedContractForDocs, setSelectedContractForDocs] = useState<any | null>(null);
  const [selectedProcessIdForDocs, setSelectedProcessIdForDocs] = useState<string | null>(null);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [showEntryForm, setShowEntryForm] = useState(false);
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const { customRules: orderAuthRules } = useOrderAuthorizationRules();

  // Filters
  const [filters, setFilters] = useState({
    schoolStatus: 'ativa' as SchoolStatusFilter,
    schoolId: '',
    programId: '',
    status: '',
    search: '',
    startDate: '',
    endDate: ''
  });

  // Data Hook
  const {
    loading,
    loadingContracts,
    processes,
    contracts,
    availableEntries,
    requiredPendingEntries,
    suppliers,
    schools,
    programs,
    templateUrl,
    stats,
    refresh,
    dismissEntryAccountability
  } = useReports(user, filters);

  const { data: auxData = { schools: [], programs: [], rubrics: [], suppliers: [], bankAccounts: [], paymentMethods: [], periods: [] } } = useAuxData();

  // Permissions
  const reportPerm = usePermissions(user, 'reports');
  const entryPerm = usePermissions(user, 'entries');
  const isSupplier = user.role === UserRole.FORNECEDOR;
  const [suspendingProcess, setSuspendingProcess] = useState<AccountabilityProcess | null>(null);
  const [isSuspendingProcess, setIsSuspendingProcess] = useState(false);
  const [linkingContract, setLinkingContract] = useState<any | null>(null);
  const [renewingContract, setRenewingContract] = useState<any | null>(null);
  const fullProcessCacheRef = useRef<Map<string, any>>(new Map());
  const accessibleSchools = useAccessibleSchools(user, schools);
  const operationalSchools = useMemo(
    () => filterOperationalSchools(accessibleSchools),
    [accessibleSchools]
  );
  const filterableSchools = useMemo(
    () => filterSchoolsByStatus(accessibleSchools, filters.schoolStatus),
    [accessibleSchools, filters.schoolStatus]
  );

  const refreshWithPrintCache = () => {
    fullProcessCacheRef.current.clear();
    refresh();
  };

  const hydrateProcessForPrint = async (process: AccountabilityProcess): Promise<AccountabilityProcess> => {
    const existing = process as any;
    if (Array.isArray(existing.accountability_items) && existing.financial_entries?.schools?.cnpj !== undefined) {
      return process;
    }

    const cached = fullProcessCacheRef.current.get(process.id);
    if (cached) return cached;

    const { data, error } = await supabase
      .from('accountability_processes')
      .select(`
        *,
        schools(*),
        financial_entries(*, schools(*), programs(name), rubrics(name), suppliers(*), payment_methods(name), supplier_contracts(*, schools(*), programs(name), rubrics(name), suppliers(*))),
        supplier_contracts(*, schools(*), programs(name), rubrics(name), suppliers(*)),
        accountability_items(*),
        accountability_quotes(*, suppliers(*), accountability_quote_items(*))
      `)
      .eq('id', process.id)
      .single();

    if (error || !data) {
      throw new Error(error?.message || 'Não foi possível carregar os detalhes completos da prestação para impressão.');
    }

    const resolvedContract = (data as any).supplier_contracts || (data as any).financial_entries?.supplier_contracts || null;
    const hydrated: any = {
      ...data,
      schools: (data as any).financial_entries?.schools || resolvedContract?.schools || (data as any).schools || null,
      programs: (data as any).financial_entries?.programs || resolvedContract?.programs || null,
      contract: resolvedContract,
      ...(Array.isArray(existing.batch_entries) ? { batch_entries: existing.batch_entries } : {}),
      ...(Array.isArray(existing.batch_rubrics) ? { batch_rubrics: existing.batch_rubrics } : {}),
      ...(typeof existing.batch_total_value === 'number' ? { batch_total_value: existing.batch_total_value } : {}),
      ...(Array.isArray(existing.partial_balance_children) ? { partial_balance_children: existing.partial_balance_children } : {}),
    };

    fullProcessCacheRef.current.set(process.id, hydrated);
    return hydrated as AccountabilityProcess;
  };

  const handlePrint = async (process: AccountabilityProcess, type: string) => {
    try {
      const fullProcess = await hydrateProcessForPrint(process);
      let html = '';
      
      switch (type) {
        case 'ata':
          html = generateAtaHTML(fullProcess);
          break;
        case 'ordem':
          html = generateOrdemHTML(fullProcess, { customRules: orderAuthRules });
          break;
        case 'consolidacao':
          html = generateConsolidacaoHTML(fullProcess);
          break;
        case 'recibo':
          html = generateReciboHTML(fullProcess);
          break;
        case 'cotacao1':
          html = generateCotacaoHTML(fullProcess, 0);
          break;
        case 'cotacao2':
          html = generateCotacaoHTML(fullProcess, 1);
          break;
        case 'cotacao3':
          html = generateCotacaoHTML(fullProcess, 2);
          break;
        case 'contrato':
          html = generateContratoServicoHTML(fullProcess);
          break;
        case 'todos':
          html = generateAllDocumentsHTML(fullProcess, { customRules: orderAuthRules });
          break;
        default:
          return;
      }
      if (type === 'ordem' || type === 'todos') {
        const firstWarning = resolveOrdemAuthorizationText(fullProcess, { customRules: orderAuthRules }).warnings[0];
        if (firstWarning) {
          addToast(firstWarning, 'warning');
        }
      }
      const printTitle = getDocumentPrintTitle(fullProcess, type);
      printDocument(html, printTitle);
    } catch (error: any) {
      addToast(error.message, 'error');
    }
  };

  const handlePrintContract = (contract: any) => {
    try {
      let parentContract = null;
      if (contract.terms_json?.parent_contract_id) {
        parentContract = contracts.find((c: any) => c.id === contract.terms_json.parent_contract_id);
      }

      // Wrap contract in a structure similar to process for the template
      const pseudoProcess = {
        id: contract.id,
        contract: contract,
        parent_contract: parentContract,
        financial_entries: [{
          schools: contract.schools,
          suppliers: contract.suppliers,
          programs: contract.programs,
          rubrics: contract.rubrics,
          description: contract.description,
          date: contract.start_date,
          category: contract.category
        }]
      };

      let html = '';
      if (contract.terms_json?.is_aditivo) {
        html = generateAditivoHTML(pseudoProcess);
      } else if (contract.category === 'GÁS') {
        html = generateContratoGasHTML(pseudoProcess);
      } else {
        html = generateContratoServicoHTML(pseudoProcess);
      }
      
      printDocument(html, getContractPrintTitle(pseudoProcess));
    } catch (error: any) {
      addToast(error.message, 'error');
    }
  };

  const handlePrintAllContractDocs = async (contract: any) => {
    try {
      const { data: procData, error: procError } = await supabase
        .from('accountability_processes')
        .select(`
          *,
          accountability_items(*),
          accountability_quotes(*, suppliers(*), accountability_quote_items(*))
        `)
        .eq('contract_id', contract.id)
        .is('financial_entry_id', null)
        .maybeSingle();

      if (procError) throw procError;

      let parentContract = null;
      if (contract.terms_json?.parent_contract_id) {
        parentContract = contracts.find((c: any) => c.id === contract.terms_json.parent_contract_id) || null;
        if (!parentContract) {
          const { data: pContract } = await supabase
            .from('supplier_contracts')
            .select('*')
            .eq('id', contract.terms_json.parent_contract_id)
            .maybeSingle();
          parentContract = pContract;
        }
      }

      const sDate = new Date(contract.start_date + 'T12:00:00');
      const eDate = new Date(contract.end_date + 'T12:00:00');
      let contractMonths = (eDate.getFullYear() - sDate.getFullYear()) * 12 + (eDate.getMonth() - sDate.getMonth());
      if (contractMonths <= 0) contractMonths = 12;

      const isGas = contract.category === 'GÁS';
      const gasQty = contract.terms_json?.gas_quantity || 0;
      const gasPrice = contract.terms_json?.gas_unit_price || 0;

      let docItems = procData?.accountability_items || [];
      if (docItems.length === 0) {
        docItems = isGas
          ? [{ description: contract.description, quantity: gasQty, unit: 'Botijão', winner_unit_price: gasPrice }]
          : [{ description: contract.description, quantity: contractMonths, unit: 'Mês', winner_unit_price: contract.monthly_value }];
      } else {
        docItems = docItems.map((it: any) => {
          if (isGas) {
            return { ...it, quantity: gasQty, unit: 'Botijão', winner_unit_price: gasPrice };
          }
          if (it.unit === 'Mês') {
            return { ...it, quantity: contractMonths, winner_unit_price: contract.monthly_value };
          }
          return it;
        });
      }

      const rawQuotes = procData?.accountability_quotes || [];
      const winnerQuote = rawQuotes.find((q: any) => q.is_winner);
      const competitorQuotes = rawQuotes.filter((q: any) => !q.is_winner);

      const fullQuotes = [
        winnerQuote
          ? {
              ...winnerQuote,
              suppliers: winnerQuote.suppliers || contract.suppliers,
              accountability_quote_items:
                winnerQuote.accountability_quote_items?.length > 0
                  ? winnerQuote.accountability_quote_items
                  : docItems.map((it: any) => ({
                      description: it.description,
                      quantity: it.quantity,
                      unit: it.unit,
                      unit_price: it.winner_unit_price
                    }))
            }
          : {
              supplier_name: contract.suppliers?.name || 'Vencedor',
              supplier_cnpj: contract.suppliers?.cnpj || null,
              is_winner: true,
              total_value: sumItemTotals(docItems, (it: any) => it.quantity, (it: any) => it.winner_unit_price),
              suppliers: contract.suppliers,
              accountability_quote_items: docItems.map((it: any) => ({
                description: it.description,
                quantity: it.quantity,
                unit: it.unit,
                unit_price: it.winner_unit_price
              }))
            },
        ...competitorQuotes.map((q: any) => ({
          ...q,
          suppliers: q.suppliers || suppliers.find((s: any) => s.id === q.supplier_id)
        }))
      ].filter((q: any) => q.supplier_name);

      const pseudoProcess = {
        id: procData?.id || contract.id,
        contract,
        parent_contract: parentContract,
        schools: contract.schools,
        programs: contract.programs,
        accountability_items: docItems,
        accountability_quotes: fullQuotes,
        financial_entry: {
          schools: contract.schools,
          suppliers: contract.suppliers,
          programs: contract.programs,
          rubrics: contract.rubrics,
          description: contract.description,
          date: contract.start_date,
          category: contract.category
        },
        financial_entries: [{
          schools: contract.schools,
          suppliers: contract.suppliers,
          programs: contract.programs,
          rubrics: contract.rubrics,
          description: contract.description,
          date: contract.start_date,
          category: contract.category
        }]
      };

      const html = generateAllContractDocumentsHTML(pseudoProcess, { customRules: orderAuthRules });
      const firstWarning = resolveOrdemAuthorizationText(pseudoProcess, { customRules: orderAuthRules }).warnings[0];
      if (firstWarning) {
        addToast(firstWarning, 'warning');
      }
      printDocument(html, getDocumentPrintTitle(pseudoProcess, 'todos', { isContract: true }));
    } catch (error: any) {
      addToast('Erro ao gerar documentos do contrato: ' + error.message, 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!reportPerm.canDelete && user.role !== UserRole.ADMIN) {
      addToast('Apenas administradores (ou usuários autorizados) podem excluir prestações definitivamente. Utilize a opção Suspender.', 'warning');
      return;
    }
    if (!await confirm({
      title: 'Excluir Prestação de Contas',
      message: 'Tem certeza que deseja excluir esta prestação de contas? Esta ação é irreversível.',
      isDestructive: true
    })) return;

    const target = processes.find((p: any) => p.id === id);
    const { error } = await supabase.from('accountability_processes').delete().eq('id', id);

    if (error) {
      addToast('Erro ao excluir: ' + error.message, 'error');
    } else {
      await logAuditEvent({
        user,
        action: 'DELETE',
        entityType: 'accountability',
        entityId: id,
        entryId: (target as any)?.financial_entry_id || null,
        schoolId: (target as any)?.school_id || null,
        summary: `Prestação de contas excluída: ${(target as any)?.financial_entries?.description || (target as any)?.description || id}`,
      });
      addToast('Excluído com sucesso.', 'success');
      refresh();
    }
  };

  const handleConfirmSuspendProcess = async (reason: string) => {
    if (!suspendingProcess) return;
    if (!reportPerm.canSuspend) {
      addToast('Você não tem permissão para suspender prestações de contas.', 'warning');
      return;
    }
    setIsSuspendingProcess(true);
    try {
      const { error } = await supabase
        .from('accountability_processes')
        .update({
          is_suspended: true,
          suspended_at: new Date().toISOString(),
          suspended_by: user.id,
          suspended_by_name: user.name,
          suspension_reason: reason,
        })
        .eq('id', suspendingProcess.id);
      if (error) throw error;

      const label = (suspendingProcess as any)?.financial_entries?.description || suspendingProcess.description || 'Prestação de Contas';
      await logAuditEvent({
        user,
        action: 'SUSPEND',
        entityType: 'accountability',
        entityId: suspendingProcess.id,
        entryId: suspendingProcess.financial_entry_id || null,
        schoolId: suspendingProcess.school_id || null,
        summary: `Prestação de contas suspensa: ${label} (Motivo: ${reason})`,
        changes: {
          is_suspended: { old: false, new: true },
          suspension_reason: { old: (suspendingProcess as any).suspension_reason || null, new: reason },
        },
      });
      addToast('Prestação de contas suspensa e destacada nos alertas do painel.', 'success');
      setSuspendingProcess(null);
      refresh();
    } catch (err: any) {
      addToast('Erro ao suspender prestação: ' + err.message, 'error');
    } finally {
      setIsSuspendingProcess(false);
    }
  };

  const handleReactivateProcess = async (proc: AccountabilityProcess) => {
    if (!reportPerm.canSuspend) {
      addToast('Você não tem permissão para reativar prestações de contas.', 'warning');
      return;
    }
    const label = (proc as any)?.financial_entries?.description || proc.description || 'Prestação de Contas';
    if (!await confirm({
      title: 'Reativar Prestação de Contas',
      message: `Deseja reativar "${label}"? Ela voltará a constar como válida no sistema.`,
    })) return;

    const { error } = await supabase
      .from('accountability_processes')
      .update({
        is_suspended: false,
        suspended_at: null,
        suspended_by: null,
        suspended_by_name: null,
        suspension_reason: null,
      })
      .eq('id', proc.id);

    if (error) {
      addToast('Erro ao reativar: ' + error.message, 'error');
      return;
    }

    await logAuditEvent({
      user,
      action: 'REACTIVATE',
      entityType: 'accountability',
      entityId: proc.id,
      entryId: proc.financial_entry_id || null,
      schoolId: proc.school_id || null,
      summary: `Prestação de contas reativada: ${label}`,
      changes: { is_suspended: { old: true, new: false } },
    });
    addToast('Prestação de contas reativada com sucesso!', 'success');
    refresh();
  };

  const handleDeleteContract = async (id: string) => {
    if (!reportPerm.canDelete && user.role !== UserRole.ADMIN) {
      addToast('Apenas administradores (ou usuários autorizados) podem excluir contratos.', 'warning');
      return;
    }
    if (!await confirm({
      title: 'Excluir Contrato de Fornecedor',
      message: 'Tem certeza que deseja excluir este contrato? Isso não excluirá os lançamentos vinculados.',
      isDestructive: true
    })) return;

    const target = contracts.find((c: any) => c.id === id);
    const { error } = await supabase.from('supplier_contracts').delete().eq('id', id);

    if (error) {
      addToast('Erro ao excluir contrato: ' + error.message, 'error');
    } else {
      await logAuditEvent({
        user,
        action: 'DELETE',
        entityType: 'contract',
        entityId: id,
        schoolId: target?.school_id || null,
        summary: `Contrato excluído: ${target?.description || id}`,
      });
      addToast('Contrato excluído com sucesso.', 'success');
      refresh();
    }
  };

  const handleUnlinkEntryFromContract = async (contract: any, entry: any) => {
    if (!reportPerm.canEdit) {
      addToast('Você não tem permissão para desvincular lançamentos de contratos.', 'warning');
      return;
    }
    if (!await confirm({
      title: 'Desvincular Lançamento do Contrato',
      message: `Deseja desvincular "${entry.description || 'este lançamento'}" do contrato ${contract.contract_number ? `Nº ${contract.contract_number}` : contract.description}? O lançamento continuará existindo normalmente e o saldo do contrato será recalculado.`,
    })) return;

    try {
      const { error: entryErr } = await supabase
        .from('financial_entries')
        .update({ contract_id: null })
        .eq('id', entry.id);
      if (entryErr) throw entryErr;

      await supabase
        .from('accountability_processes')
        .update({ contract_id: null })
        .eq('financial_entry_id', entry.id);

      await updateContractStatusFromEntries(contract.id);

      await logAuditEvent({
        user,
        action: 'UPDATE',
        entityType: 'contract',
        entityId: contract.id,
        entryId: entry.id,
        schoolId: contract.school_id || null,
        summary: `Lançamento "${entry.description || entry.id}" desvinculado do contrato ${contract.contract_number || contract.id}`,
        changes: { contract_id: { old: contract.id, new: null } },
      });

      addToast('Lançamento desvinculado e saldo do contrato recalculado!', 'success');
      refresh();
    } catch (err: any) {
      addToast(`Erro ao desvincular lançamento: ${err.message}`, 'error');
    }
  };

  const handleLinkEntryToContract = async (contract: any, entry: any) => {
    if (!reportPerm.canEdit) {
      addToast('Você não tem permissão para vincular lançamentos a contratos.', 'warning');
      return;
    }
    try {
      const { error: entryErr } = await supabase
        .from('financial_entries')
        .update({ contract_id: contract.id })
        .eq('id', entry.id);
      if (entryErr) throw entryErr;

      await supabase
        .from('accountability_processes')
        .update({ contract_id: contract.id })
        .eq('financial_entry_id', entry.id);

      await updateContractStatusFromEntries(contract.id);

      await logAuditEvent({
        user,
        action: 'UPDATE',
        entityType: 'contract',
        entityId: contract.id,
        entryId: entry.id,
        schoolId: contract.school_id || null,
        summary: `Lançamento "${entry.description || entry.id}" vinculado ao contrato ${contract.contract_number || contract.id}`,
        changes: { contract_id: { old: null, new: contract.id } },
      });

      addToast('Lançamento vinculado ao contrato com sucesso!', 'success');
      refresh();
    } catch (err: any) {
      addToast(`Erro ao vincular lançamento: ${err.message}`, 'error');
    }
  };

  const handleEditProcess = async (p: AccountabilityProcess) => {
    if (p.contract_id && !p.financial_entry_id) {
      try {
        const { data: contract, error } = await supabase
          .from('supplier_contracts')
          .select('*, schools(*), programs(*), rubrics(*), suppliers(*)')
          .eq('id', p.contract_id)
          .single();

        if (error) throw error;

        setSelectedContractForDocs(contract);
        setSelectedProcessIdForDocs(p.id);
        setShowContractDocsModal(true);
      } catch (err: any) {
        addToast('Erro ao carregar dados do contrato: ' + err.message, 'error');
      }
    } else {
      setEditingProcessId(p.id);
      setShowNewProcessModal(true);
    }
  };

  const handleEditEntry = (entry: any) => {
    setEditingEntryId(entry.id);
    setShowEntryForm(true);
  };

  const handleManageDocuments = async (contract: any) => {
    try {
      // Find initial process: p.contract_id === contract.id and financial_entry_id === null
      let proc = processes.find(
        (p) => p.contract_id === contract.id && !p.financial_entry_id
      );

      if (!proc) {
        // If not found, double check directly in the database to avoid race conditions or caching
        const { data: existingProc, error: fetchError } = await supabase
          .from('accountability_processes')
          .select('*')
          .eq('contract_id', contract.id)
          .is('financial_entry_id', null)
          .maybeSingle();

        if (fetchError) throw fetchError;

        if (existingProc) {
          proc = existingProc;
        } else {
          // Create process
          const { data: newProc, error: pError } = await supabase
            .from('accountability_processes')
            .insert({
              school_id: contract.school_id,
              contract_id: contract.id,
              status: 'Em Andamento',
              is_contract_based: false,
              description: `COTAÇÃO DE PREÇOS: ${contract.description.toUpperCase()}`
            })
            .select()
            .single();

          if (pError) throw pError;

          // Insert default item
          const sDate = new Date(contract.start_date + 'T12:00:00');
          const eDate = new Date(contract.end_date + 'T12:00:00');
          let months = (eDate.getFullYear() - sDate.getFullYear()) * 12 + (eDate.getMonth() - sDate.getMonth());
          if (months <= 0) months = 12;

          const isGas = contract.category === 'GÁS';
          const gasQty = contract.terms_json?.gas_quantity || 0;
          const gasPrice = contract.terms_json?.gas_unit_price || 0;

          await supabase.from('accountability_items').insert({
            process_id: newProc.id,
            description: contract.description.toUpperCase(),
            quantity: isGas ? gasQty : months,
            unit: isGas ? 'Botijão' : 'Mês',
            winner_unit_price: isGas ? gasPrice : contract.monthly_value
          });

          // Insert winner quote
          await supabase.from('accountability_quotes').insert({
            process_id: newProc.id,
            supplier_id: contract.supplier_id,
            supplier_name: contract.suppliers?.name || 'Vencedor',
            supplier_cnpj: contract.suppliers?.cnpj || null,
            is_winner: true,
            total_value: contract.total_value || 0
          });

          proc = newProc;
          // Refresh list to update parent's process array
          refresh();
        }
      }

      if (!proc) {
        throw new Error('Não foi possível encontrar ou criar a prestação de contas vinculada a este contrato.');
      }

      setSelectedContractForDocs(contract);
      setSelectedProcessIdForDocs(proc.id);
      setShowContractDocsModal(true);
    } catch (err: any) {
      addToast('Erro ao inicializar documentos: ' + err.message, 'error');
    }
  };

  return (
    <div className="flex flex-col gap-6 w-full p-4 md:p-8 max-w-7xl mx-auto animate-in fade-in duration-500 pb-32">
      {/* Header Area */}
      <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-black text-white">Prestação de Contas</h1>
          <p className="text-slate-400 text-sm">Controle de cotações, itens de nota e finalização documental.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4 lg:gap-3">
          {/* View Toggle */}
          <div className="flex bg-white/5 p-1 rounded-2xl border border-white/5">
            <button
              onClick={() => { setView('processes'); setFilters({ ...filters, status: '' }); }}
              className={`px-4 md:px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${view === 'processes' ? 'bg-primary text-white shadow-lg' : 'text-slate-500 hover:text-white'}`}
            >
              Prestações
            </button>
            <button
              onClick={() => { setView('contracts'); setFilters({ ...filters, status: '' }); }}
              className={`px-4 md:px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${view === 'contracts' ? 'bg-primary text-white shadow-lg' : 'text-slate-500 hover:text-white'}`}
            >
              Contratos
            </button>
          </div>

          {/* Action Buttons */}
          {reportPerm.canCreate && !isSupplier && (
            <div className="flex items-center gap-2 md:gap-3 flex-wrap">
              <button
                onClick={() => setShowNewContractModal(true)}
                className="h-12 px-4 md:px-6 bg-white/5 hover:bg-white/10 text-white rounded-2xl flex items-center gap-2 transition-all border border-white/10 group whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-primary group-hover:scale-110 transition-transform text-xl">history_edu</span>
                <span className="text-[10px] font-black uppercase tracking-widest">Contrato</span>
              </button>

              <button
                onClick={() => {
                  setEditingProcessId(null);
                  setShowNewProcessModal(true);
                }}
                className="h-12 px-4 md:px-6 bg-primary hover:bg-primary-hover text-white rounded-2xl flex items-center gap-2 shadow-xl shadow-primary/20 active:scale-95 transition-all group whitespace-nowrap"
              >
                <span className="material-symbols-outlined group-hover:rotate-12 transition-transform text-xl">add_circle</span>
                <span className="text-[10px] font-black uppercase tracking-widest">Nova Prestação</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Warning Area */}
      {requiredPendingEntries.length > 0 && (
        <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="material-symbols-outlined text-red-500 shrink-0">warning</span>
            <span className="text-sm font-bold text-red-200">
              Atenção: {requiredPendingEntries.length === 1
                ? 'Existe 1 lançamento aguardando prestação de contas.'
                : `Existem ${requiredPendingEntries.length} lançamentos aguardando prestação de contas.`}
            </span>
          </div>
          <button onClick={() => { setEditingProcessId(null); setShowNewProcessModal(true); }} className="text-xs bg-red-500 text-white px-4 py-2 rounded-lg font-bold hover:bg-red-600 transition-colors shrink-0 self-end sm:self-auto">
            Resolver Agora
          </button>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {(view === 'contracts' ? [
          { label: 'Contratos Ativos', val: stats.activeContracts || 0, icon: 'history_edu', color: 'amber' },
          { label: 'Total Contratado', val: formatCurrency(stats.totalContracted || 0), icon: 'account_balance_wallet', color: 'emerald' },
          { label: 'Total Executado', val: formatCurrency(stats.totalExecuted || 0), icon: 'payments', color: 'blue' },
          { label: 'Saldo Restante', val: formatCurrency(stats.remainingBalance || 0), icon: 'savings', color: 'cyan' },
        ] : [
          { label: 'Processos em Aberto', val: stats.pendingProcesses, icon: 'pending_actions', color: 'amber' },
          { label: 'Processos Concluídos', val: stats.completedProcesses, icon: 'verified', color: 'emerald' },
          { label: 'Total em Notas', val: formatCurrency(stats.totalNotesValue), icon: 'receipt', color: 'blue' },
          { label: 'Cotações Realizadas', val: stats.totalQuotes, icon: 'request_quote', color: 'cyan' },
        ]).map((s, idx) => {
          const colorClasses = {
            amber: { bg: 'bg-amber-500/10', text: 'text-amber-500' },
            emerald: { bg: 'bg-emerald-500/10', text: 'text-emerald-500' },
            blue: { bg: 'bg-blue-500/10', text: 'text-blue-500' },
            cyan: { bg: 'bg-cyan-500/10', text: 'text-cyan-500' }
          }[s.color] || { bg: 'bg-cyan-500/10', text: 'text-cyan-500' };

          return (
            <div key={idx} className="bg-[#111a22] p-6 rounded-3xl border border-white/5 flex items-center gap-5 hover:border-primary/20 transition-all group">
              <div className={`w-14 h-14 rounded-2xl ${colorClasses.bg} flex items-center justify-center ${colorClasses.text} shrink-0 group-hover:scale-110 transition-transform`}>
                <span className="material-symbols-outlined text-3xl">{s.icon}</span>
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1 truncate">{s.label}</span>
                <span className="text-xl font-black text-white block truncate">{s.val}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="bg-[#111a22] border border-surface-border rounded-2xl p-4 md:p-6 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 items-end">
        <div className="flex flex-col gap-2">
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest ml-1">Status das Escolas</label>
            <select
                title="Filtrar por Status das Escolas"
                aria-label="Filtrar por Status das Escolas"
                value={filters.schoolStatus}
                onChange={(e) => setFilters({ ...filters, schoolStatus: e.target.value as SchoolStatusFilter, schoolId: '' })}
                className="w-full h-11 bg-black/40 border border-white/10 rounded-xl px-4 text-xs text-white outline-none focus:border-primary transition-all"
            >
                {SCHOOL_STATUS_FILTER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
            </select>
        </div>
        <div className="flex flex-col gap-2">
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest ml-1">Escola</label>
            <select
                title="Filtrar por Escola"
                aria-label="Filtrar por Escola"
                value={filters.schoolId}
                onChange={(e) => setFilters({ ...filters, schoolId: e.target.value })}
                className="w-full h-11 bg-black/40 border border-white/10 rounded-xl px-4 text-xs text-white outline-none focus:border-primary transition-all"
            >
                <option value="">Todas as Escolas ({SCHOOL_STATUS_FILTER_OPTIONS.find(o => o.value === filters.schoolStatus)?.label})</option>
                {filterableSchools.map(s => {
                    const st = getSchoolStatus(s);
                    const suffix = st === 'isolada' ? ' [Isolada]' : st === 'inativa' ? ' [Inativa]' : '';
                    return <option key={s.id} value={s.id}>{s.name}{suffix}</option>;
                })}
            </select>
        </div>
        <div className="flex flex-col gap-2">
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest ml-1">Programa</label>
            <select
                title="Filtrar por Programa"
                aria-label="Filtrar por Programa"
                value={filters.programId}
                onChange={(e) => setFilters({ ...filters, programId: e.target.value })}
                className="w-full h-11 bg-black/40 border border-white/10 rounded-xl px-4 text-xs text-white outline-none focus:border-primary transition-all"
            >
                <option value="">Todos os Programas</option>
                {programs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
        </div>
        <div className="flex flex-col gap-2">
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest ml-1">Status</label>
            <select
                title="Filtrar por Status"
                aria-label="Filtrar por Status"
                value={filters.status}
                onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                className="w-full h-11 bg-black/40 border border-white/10 rounded-xl px-4 text-xs text-white outline-none focus:border-primary transition-all"
            >
                <option value="">Todos os Status</option>
                {view === 'contracts' ? (
                    <>
                        <option value="Ativo">Ativo</option>
                        <option value="Encerrado">Encerrado</option>
                        <option value="Suspenso">Suspenso</option>
                    </>
                ) : (
                    <>
                        <option value="Em Andamento">Em Andamento</option>
                        <option value="Concluído">Concluído</option>
                    </>
                )}
            </select>
        </div>
        <div className="flex flex-col gap-2">
            <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest ml-1">Busca Rápida</label>
            <input
                placeholder="Buscar por descrição, valor, escola, fornecedor..."
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                className="w-full h-11 bg-black/40 border border-white/10 rounded-xl px-4 text-xs text-white outline-none focus:border-primary transition-all"
            />
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFilters({ schoolStatus: 'ativa', schoolId: '', programId: '', status: '', search: '', startDate: '', endDate: '' })}
            className="w-full bg-white/5 border border-white/10 text-white text-[10px] font-black uppercase tracking-widest h-11 rounded-xl hover:bg-slate-700 transition-all active:scale-95"
          >
            Limpar Filtros
          </button>
        </div>
      </div>

      {/* List Section */}
      {(view === 'processes' ? loading : loadingContracts) ? (
        <div className="space-y-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-24 bg-surface-dark border border-surface-border rounded-2xl animate-pulse"></div>
          ))}
        </div>
      ) : view === 'processes' ? (
        <ReportsTable
          processes={processes}
          onEdit={handleEditProcess}
          onDelete={handleDelete}
          onSuspend={(proc) => setSuspendingProcess(proc)}
          onReactivate={handleReactivateProcess}
          onPrint={handlePrint}
          onEditEntry={handleEditEntry}
          canEdit={reportPerm.canEdit}
          canSuspend={reportPerm.canSuspend}
          canDelete={reportPerm.canDelete}
          canEditEntry={entryPerm.canEdit}
          isSupplier={isSupplier}
        />
      ) : (
        <ContractsTable
          contracts={contracts}
          onDelete={handleDeleteContract}
          onEdit={(c) => { setRenewingContract(null); setEditingContractId(c.id); setShowNewContractModal(true); }}
          onRenew={(c) => { setEditingContractId(null); setRenewingContract(c); setShowNewContractModal(true); }}
          onPrint={handlePrintContract}
          onPrintAll={handlePrintAllContractDocs}
          onManageDocuments={handleManageDocuments}
          onUnlinkEntry={handleUnlinkEntryFromContract}
          onLinkEntry={(c) => setLinkingContract(c)}
          canEdit={reportPerm.canEdit}
          canDelete={reportPerm.canDelete}
          isSupplier={isSupplier}
        />
      )}

      {/* Modals */}
      <EntryFormModal
        isOpen={showEntryForm}
        onClose={() => setShowEntryForm(false)}
        user={user}
        editingId={editingEntryId}
        editingBatchId={null}
        auxData={auxData}
        accessibleSchools={filterableSchools.filter((s: any) => isSchoolOperational(s))}
        onSave={refreshWithPrintCache}
      />
      <AccountabilityProcessModal
        isOpen={showNewProcessModal}
        onClose={() => setShowNewProcessModal(false)}
        user={user}
        editingId={editingProcessId}
        onSave={refreshWithPrintCache}
        onDismissAccountability={async (entry) => {
          try {
            await dismissEntryAccountability(entry);
            addToast('Lançamento marcado para não fazer prestação de contas.', 'success');
          } catch (err: any) {
            addToast(`Erro ao dispensar prestação: ${err?.message || 'falha inesperada'}`, 'error');
          }
        }}
        activeFilterLabel={[
          filters.schoolId ? schools.find((s: any) => s.id === filters.schoolId)?.name : null,
          filters.programId ? programs.find((p: any) => p.id === filters.programId)?.name : null
        ].filter(Boolean).join(' • ') || undefined}
        auxData={{
          schools: operationalSchools,
          programs,
          suppliers,
          templateUrl,
          availableEntries
        }}
      />

      <SupplierContractModal
        isOpen={showNewContractModal}
        onClose={() => { setShowNewContractModal(false); setEditingContractId(null); setRenewingContract(null); }}
        user={user}
        auxData={{ schools: operationalSchools, programs, suppliers }}
        onSave={refresh}
        editingId={editingContractId}
        defaultSchoolId={filters.schoolId}
        renewFromContract={renewingContract}
      />

      <SuspendRecordModal
        isOpen={Boolean(suspendingProcess)}
        onClose={() => setSuspendingProcess(null)}
        onConfirm={handleConfirmSuspendProcess}
        title="Suspender Prestação de Contas"
        recordLabel={(suspendingProcess as any)?.financial_entries?.description || suspendingProcess?.description || 'Prestação de Contas'}
        isSubmitting={isSuspendingProcess}
      />

      <LinkContractEntryModal
        isOpen={Boolean(linkingContract)}
        onClose={() => setLinkingContract(null)}
        contract={linkingContract}
        onLinkEntry={handleLinkEntryToContract}
      />

      {selectedContractForDocs && (
        <ContractDocsModal
          isOpen={showContractDocsModal}
          onClose={() => {
            setShowContractDocsModal(false);
            setSelectedContractForDocs(null);
            setSelectedProcessIdForDocs(null);
          }}
          user={user}
          contract={selectedContractForDocs}
          processId={selectedProcessIdForDocs}
          auxData={{ suppliers }}
          onSave={refresh}
        />
      )}
    </div>
  );
};

export default Reports;
