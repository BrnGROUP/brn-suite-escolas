import { useCallback, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase, fetchAllRows } from '../lib/supabaseClient';
import { Supplier, User } from '../types';
import { calculateContractExecutedValue } from '../lib/contractStatusHelper';
import { getUserSupplierIds } from '../lib/permissions';
import {
  buildSupplierInvoices,
  calculateSupplierPortalStats,
  filterSupplierInvoices,
  groupSupplierSummaryBySchool,
  SupplierPortalFilters,
} from '../lib/supplierPortalUtils';

const FULL_PROCESS_PRINT_SELECT = `
  *,
  schools(*),
  financial_entries(*, schools(*), programs(name), rubrics(name), suppliers(*), payment_methods(name), supplier_contracts(*, schools(*), programs(name), rubrics(name), suppliers(*))),
  supplier_contracts(*, schools(*), programs(name), rubrics(name), suppliers(*)),
  accountability_items(*),
  accountability_quotes(*, suppliers(*), accountability_quote_items(*))
`;

export const useSupplierPortal = (user: User, filters: SupplierPortalFilters) => {
  const supplierIds = useMemo(
    () => getUserSupplierIds(user),
    [user.supplierId, user.assignedSuppliers]
  );
  const supplierIdsKey = supplierIds.join(',');
  const fullProcessCacheRef = useRef<Map<string, any>>(new Map());

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['supplier_portal', user.id, supplierIdsKey],
    enabled: Boolean(user.id && supplierIds.length > 0),
    staleTime: 1000 * 60 * 3,
    queryFn: async () => {
      const [suppliersRes, entriesData, processesData, contractsRes] = await Promise.all([
        supabase
          .from('suppliers')
          .select('*')
          .in('id', supplierIds)
          .order('name'),
        fetchAllRows((from: number, to: number) =>
          supabase
            .from('financial_entries')
            .select(
              'id, school_id, program_id, rubric_id, supplier_id, batch_id, contract_id, date, invoice_date, payment_date, document_number, auth_number, description, value, nature, category, type, status, is_suspended, attachments, schools(id, name), programs(id, name), rubrics(id, name), suppliers(id, name, cnpj), payment_methods(name)'
            )
            .in('supplier_id', supplierIds)
            .eq('type', 'Saída')
            .order('date', { ascending: false })
            .order('id', { ascending: true })
            .range(from, to)
        ),
        // Lightweight projection on list load (full items & quote items are hydrated on-demand when printing)
        fetchAllRows((from: number, to: number) =>
          supabase
            .from('accountability_processes')
            .select(`
              id, school_id, financial_entry_id, contract_id, status, description,
              discount, show_discount_in_docs, is_contract_based, is_chamada_publica,
              is_suspended, attachments, created_at,
              schools(id, name),
              financial_entries(id, supplier_id, batch_id),
              supplier_contracts(id, supplier_id),
              accountability_quotes(id, supplier_id, supplier_name, is_winner, total_value)
            `)
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
            .range(from, to)
        ),
        supabase
          .from('supplier_contracts')
          .select(`
            *,
            schools(*),
            programs(name),
            rubrics(name),
            suppliers(*),
            financial_entries(id, date, invoice_date, payment_date, description, value, status, is_suspended, document_number)
          `)
          .in('supplier_id', supplierIds)
          .order('start_date', { ascending: false }),
      ]);

      if (suppliersRes.error) throw suppliersRes.error;
      if (contractsRes.error) throw contractsRes.error;

      const supplierIdSet = new Set(supplierIds);

      // Filter accountability processes strictly to the user's linked companies (defense-in-depth alongside RLS)
      const supplierProcesses = (processesData || [])
        .map((p: any) => ({
          ...p,
          contract: p.supplier_contracts || null,
        }))
        .filter((p: any) => {
          if (p.is_suspended) return false;
          const entrySup = p.financial_entries?.supplier_id;
          const contractSup = p.contract?.supplier_id;
          const hasMyWinQuote = Array.isArray(p.accountability_quotes)
            ? p.accountability_quotes.some(
                (q: any) => q.is_winner && q.supplier_id && supplierIdSet.has(q.supplier_id)
              )
            : false;
          return (
            (entrySup && supplierIdSet.has(entrySup)) ||
            (contractSup && supplierIdSet.has(contractSup)) ||
            hasMyWinQuote
          );
        });

      const contracts = (contractsRes.data || []).map((c: any) => ({
        ...c,
        executed_value: calculateContractExecutedValue(c.financial_entries),
      }));

      return {
        supplierProfiles: (suppliersRes.data || []) as Supplier[],
        entries: entriesData || [],
        processes: supplierProcesses,
        contracts,
      };
    },
  });

  const hydrateProcessForPrint = useCallback(async (lightProcess: any) => {
    if (!lightProcess?.id) return lightProcess;
    const cached = fullProcessCacheRef.current.get(lightProcess.id);
    if (cached) {
      return {
        ...cached,
        ...(lightProcess.batch_entries ? { batch_entries: lightProcess.batch_entries } : {}),
      };
    }

    const { data: full, error } = await supabase
      .from('accountability_processes')
      .select(FULL_PROCESS_PRINT_SELECT)
      .eq('id', lightProcess.id)
      .maybeSingle();

    if (error || !full) return lightProcess;

    const hydrated = {
      ...full,
      contract: (full as any).supplier_contracts || (full as any).financial_entries?.supplier_contracts || null,
      ...(lightProcess.batch_entries ? { batch_entries: lightProcess.batch_entries } : {}),
    };

    fullProcessCacheRef.current.set(lightProcess.id, hydrated);
    return hydrated;
  }, []);

  const fetchContractProcessForPrint = useCallback(async (contract: any) => {
    if (!contract?.id) return null;
    const { data: full, error } = await supabase
      .from('accountability_processes')
      .select(FULL_PROCESS_PRINT_SELECT)
      .eq('contract_id', contract.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !full) return null;
    return {
      ...full,
      contract: (full as any).supplier_contracts || contract,
    };
  }, []);

  const supplierProfiles = data?.supplierProfiles || [];
  const hasMultipleSuppliers = supplierProfiles.length > 1;
  const activeSupplierProfile = useMemo(() => {
    if (filters.supplierId) {
      return supplierProfiles.find((s) => s.id === filters.supplierId) || null;
    }
    return supplierProfiles.length === 1 ? supplierProfiles[0] : null;
  }, [supplierProfiles, filters.supplierId]);

  const allInvoices = useMemo(
    () =>
      buildSupplierInvoices({
        entries: data?.entries || [],
        processes: data?.processes || [],
        supplierIds,
      }),
    [data?.entries, data?.processes, supplierIds]
  );

  const filteredInvoices = useMemo(
    () => filterSupplierInvoices(allInvoices, filters),
    [allInvoices, filters]
  );

  const filteredContracts = useMemo(() => {
    const list = data?.contracts || [];
    const term = filters.search.trim().toLowerCase();
    return list.filter((c: any) => {
      if (filters.supplierId && c.supplier_id !== filters.supplierId) return false;
      if (filters.schoolId && c.school_id !== filters.schoolId) return false;
      if (filters.programId && c.program_id !== filters.programId) return false;
      if (term) {
        const hay = `${c.contract_number || ''} ${c.description || ''} ${c.schools?.name || ''} ${c.programs?.name || ''} ${c.suppliers?.name || ''}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [data?.contracts, filters.supplierId, filters.schoolId, filters.programId, filters.search]);

  const stats = useMemo(
    () => calculateSupplierPortalStats(filteredInvoices, filteredContracts),
    [filteredInvoices, filteredContracts]
  );

  const schoolSummary = useMemo(
    () => groupSupplierSummaryBySchool(filteredInvoices),
    [filteredInvoices]
  );

  // Only schools and programs where these linked companies actually have invoices or contracts
  const availableSchools = useMemo(() => {
    const map = new Map<string, string>();
    allInvoices.forEach((inv) => {
      if (filters.supplierId && inv.supplierId !== filters.supplierId) return;
      if (inv.schoolId && inv.schoolName) map.set(inv.schoolId, inv.schoolName);
    });
    (data?.contracts || []).forEach((c: any) => {
      if (filters.supplierId && c.supplier_id !== filters.supplierId) return;
      if (c.school_id && c.schools?.name) map.set(c.school_id, c.schools.name);
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [allInvoices, data?.contracts, filters.supplierId]);

  const availablePrograms = useMemo(() => {
    const map = new Map<string, string>();
    allInvoices.forEach((inv) => {
      if (filters.supplierId && inv.supplierId !== filters.supplierId) return;
      if (inv.programId && inv.programName) map.set(inv.programId, inv.programName);
    });
    (data?.contracts || []).forEach((c: any) => {
      if (filters.supplierId && c.supplier_id !== filters.supplierId) return;
      if (c.program_id && c.programs?.name) map.set(c.program_id, c.programs.name);
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [allInvoices, data?.contracts, filters.supplierId]);

  return {
    supplierIds,
    supplierProfiles,
    hasMultipleSuppliers,
    supplierProfile: activeSupplierProfile || supplierProfiles[0] || null,
    activeSupplierProfile,
    allInvoices,
    invoices: filteredInvoices,
    contracts: filteredContracts,
    stats,
    schoolSummary,
    availableSchools,
    availablePrograms,
    isLoading,
    refetch,
    hydrateProcessForPrint,
    fetchContractProcessForPrint,
  };
};
