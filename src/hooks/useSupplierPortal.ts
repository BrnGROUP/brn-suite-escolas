import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase, fetchAllRows } from '../lib/supabaseClient';
import { User } from '../types';
import { calculateContractExecutedValue } from '../lib/contractStatusHelper';
import {
  buildSupplierInvoices,
  calculateSupplierPortalStats,
  filterSupplierInvoices,
  groupSupplierSummaryBySchool,
  SupplierPortalFilters,
} from '../lib/supplierPortalUtils';

export const useSupplierPortal = (user: User, filters: SupplierPortalFilters) => {
  const supplierId = user.supplierId || null;

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['supplier_portal', user.id, supplierId],
    enabled: Boolean(user.id && supplierId),
    queryFn: async () => {
      const [supplierRes, entriesData, processesRes, contractsRes] = await Promise.all([
        supabase
          .from('suppliers')
          .select('*')
          .eq('id', supplierId!)
          .maybeSingle(),
        fetchAllRows((from: number, to: number) =>
          supabase
            .from('financial_entries')
            .select(
              '*, schools(*), programs(name), rubrics(name), suppliers(*), payment_methods(name), supplier_contracts(*, schools(*), programs(name), rubrics(name), suppliers(*))'
            )
            .eq('supplier_id', supplierId!)
            .eq('type', 'Saída')
            .order('date', { ascending: false })
            .range(from, to)
        ),
        supabase
          .from('accountability_processes')
          .select(`
            *,
            schools(name),
            financial_entries(*, schools(*), programs(name), rubrics(name), suppliers(*), payment_methods(name), supplier_contracts(*, schools(*), programs(name), rubrics(name), suppliers(*))),
            supplier_contracts(*, schools(*), programs(name), rubrics(name), suppliers(*)),
            accountability_items(*),
            accountability_quotes(*, suppliers(*), accountability_quote_items(*))
          `)
          .order('created_at', { ascending: false }),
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
          .eq('supplier_id', supplierId!)
          .order('start_date', { ascending: false }),
      ]);

      if (processesRes.error) throw processesRes.error;
      if (contractsRes.error) throw contractsRes.error;

      // Filter accountability processes strictly to this supplier (defense-in-depth alongside RLS)
      const supplierProcesses = (processesRes.data || [])
        .map((p: any) => ({
          ...p,
          contract: p.supplier_contracts || p.financial_entries?.supplier_contracts || null,
        }))
        .filter((p: any) => {
          if (p.is_suspended) return false;
          const entrySup = p.financial_entries?.supplier_id;
          const contractSup = p.contract?.supplier_id;
          const hasMyQuote = Array.isArray(p.accountability_quotes)
            ? p.accountability_quotes.some((q: any) => q.supplier_id === supplierId)
            : false;
          return entrySup === supplierId || contractSup === supplierId || hasMyQuote;
        });

      const contracts = (contractsRes.data || []).map((c: any) => ({
        ...c,
        executed_value: calculateContractExecutedValue(c.financial_entries),
      }));

      return {
        supplierProfile: supplierRes.data || null,
        entries: entriesData || [],
        processes: supplierProcesses,
        contracts,
      };
    },
  });

  const allInvoices = useMemo(
    () =>
      buildSupplierInvoices({
        entries: data?.entries || [],
        processes: data?.processes || [],
        supplierId,
      }),
    [data?.entries, data?.processes, supplierId]
  );

  const filteredInvoices = useMemo(
    () => filterSupplierInvoices(allInvoices, filters),
    [allInvoices, filters]
  );

  const filteredContracts = useMemo(() => {
    const list = data?.contracts || [];
    const term = filters.search.trim().toLowerCase();
    return list.filter((c: any) => {
      if (filters.schoolId && c.school_id !== filters.schoolId) return false;
      if (filters.programId && c.program_id !== filters.programId) return false;
      if (term) {
        const hay = `${c.contract_number || ''} ${c.description || ''} ${c.schools?.name || ''} ${c.programs?.name || ''}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [data?.contracts, filters.schoolId, filters.programId, filters.search]);

  const stats = useMemo(
    () => calculateSupplierPortalStats(filteredInvoices, filteredContracts),
    [filteredInvoices, filteredContracts]
  );

  const schoolSummary = useMemo(
    () => groupSupplierSummaryBySchool(filteredInvoices),
    [filteredInvoices]
  );

  // Only schools and programs where this supplier actually has invoices or contracts
  const availableSchools = useMemo(() => {
    const map = new Map<string, string>();
    allInvoices.forEach((inv) => {
      if (inv.schoolId && inv.schoolName) map.set(inv.schoolId, inv.schoolName);
    });
    (data?.contracts || []).forEach((c: any) => {
      if (c.school_id && c.schools?.name) map.set(c.school_id, c.schools.name);
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [allInvoices, data?.contracts]);

  const availablePrograms = useMemo(() => {
    const map = new Map<string, string>();
    allInvoices.forEach((inv) => {
      if (inv.programId && inv.programName) map.set(inv.programId, inv.programName);
    });
    (data?.contracts || []).forEach((c: any) => {
      if (c.program_id && c.programs?.name) map.set(c.program_id, c.programs.name);
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [allInvoices, data?.contracts]);

  return {
    supplierProfile: data?.supplierProfile || null,
    allInvoices,
    invoices: filteredInvoices,
    contracts: filteredContracts,
    stats,
    schoolSummary,
    availableSchools,
    availablePrograms,
    isLoading,
    refetch,
  };
};
