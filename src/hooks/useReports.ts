import { useMemo } from 'react';
import { supabase, fetchAllRows } from '../lib/supabaseClient';
import { User, UserRole, AccountabilityProcess, FinancialEntry, Supplier } from '../types';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getIncludedSchoolIds,
    isSchoolOperational,
    SchoolStatusFilter
} from '../lib/schoolStatus';
import {
    filterRequiredPendingEntries,
    groupAvailableEntriesByBatch,
    getBatchTotalValue,
    getBatchItemRubricLabel
} from '../lib/batchRateioUtils';
import { calculateContractExecutedValue } from '../lib/contractStatusHelper';
import { getUserSupplierIds } from '../lib/permissions';

interface ReportsFilters {
    schoolStatus?: SchoolStatusFilter;
    schoolId: string;
    programId: string;
    status: string;
    search: string;
}

export const useReports = (user: User, filters: ReportsFilters) => {
    const queryClient = useQueryClient();
    // Queries
    const { data: auxData = { schools: [], programs: [], templateUrl: null } } = useQuery({
        queryKey: ['reports_aux'],
        queryFn: async () => {
            const [s, p, t] = await Promise.all([
                supabase.from('schools').select('id, name, inep, active, status').order('name'),
                supabase.from('programs').select('id, name').order('name'),
                supabase.from('system_settings').select('value').eq('key', 'import_template_url').maybeSingle()
            ]);
            return {
                schools: s.data || [],
                programs: p.data || [],
                templateUrl: (t.data as any)?.value || null
            };
        },
        staleTime: 1000 * 60 * 30
    });

    const { data: suppliers = [] } = useQuery({
        queryKey: ['suppliers_list'],
        queryFn: async () => (await supabase.from('suppliers').select('*').order('name')).data || [],
        staleTime: 1000 * 60 * 10
    });

    const { data: rawAvailableEntries = [], isLoading: loadingEntries } = useQuery({
        queryKey: ['available_entries', user.id, user.schoolId, user.assignedSchools],
        queryFn: async () => {
            const buildEntriesQuery = () => {
                let entriesQuery = supabase
                    .from('financial_entries')
                    .select('id, type, school_id, program_id, rubric_id, supplier_id, batch_id, contract_id, date, invoice_date, payment_date, document_number, description, value, nature, category, status, is_suspended, skip_accountability, parent_entry_id, schools(id, name, active, status), programs(name), rubrics(name), suppliers(id, name, cnpj)')
                    .eq('type', 'Saída')
                    .order('date', { ascending: false })
                    .order('id', { ascending: true });

                if (user.role !== UserRole.ADMIN && user.role !== UserRole.OPERADOR) {
                    if (user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE) {
                        entriesQuery = entriesQuery.eq('school_id', user.schoolId || '');
                    } else if (user.role === UserRole.TECNICO_GEE) {
                        if (user.assignedSchools && user.assignedSchools.length > 0) {
                            entriesQuery = entriesQuery.in('school_id', user.assignedSchools);
                        } else return null;
                    }
                }
                return entriesQuery;
            };

            if (!buildEntriesQuery()) return [];

            const [allOutflows, existingRes] = await Promise.all([
                fetchAllRows<any>(() => buildEntriesQuery()!),
                fetchAllRows<{ financial_entry_id: string | null; is_suspended?: boolean }>(() =>
                    supabase.from('accountability_processes').select('financial_entry_id, is_suspended').order('id', { ascending: true })
                )
            ]);

            const activeOutflows = allOutflows.filter((e: any) => !e.is_suspended);
            const usedIds = new Set(
                existingRes
                    .filter((p) => !p.is_suspended)
                    .map((p) => p.financial_entry_id)
                    .filter((id): id is string => Boolean(id))
            );
            return groupAvailableEntriesByBatch(activeOutflows, usedIds);
        },
        enabled: !!user.id && user.role !== UserRole.FORNECEDOR,
        staleTime: 1000 * 60 * 3
    });

    const userSupplierIds = useMemo(() => getUserSupplierIds(user), [user.supplierId, user.assignedSuppliers]);

    const { data: allProcesses = [], isLoading: loadingProcesses, refetch: refreshProcesses } = useQuery({
        queryKey: ['accountability_processes', user.id, user.schoolId, userSupplierIds.join(','), user.assignedSchools],
        queryFn: async () => {
            // Lightweight list projection: skips 6k+ accountability_items & 17k+ accountability_quote_items
            // (full nested tree is fetched on-demand only when printing or editing a specific process)
            let query = supabase
                .from('accountability_processes')
                .select(`
                    id, school_id, financial_entry_id, contract_id, status, description,
                    discount, show_discount_in_docs, is_contract_based, is_chamada_publica,
                    is_suspended, suspension_reason, suspended_by_name, attachments, created_at,
                    schools(id, name),
                    financial_entries(
                        id, school_id, program_id, rubric_id, supplier_id, batch_id, contract_id,
                        date, invoice_date, payment_date, document_number, description, value,
                        nature, category, status, is_suspended, attachments,
                        schools(id, name), programs(id, name), rubrics(id, name), suppliers(id, name)
                    ),
                    supplier_contracts(
                        id, school_id, program_id, supplier_id, contract_number, category, description,
                        schools(id, name), programs(id, name), suppliers(id, name)
                    ),
                    accountability_quotes(id, supplier_id, supplier_name, is_winner, total_value)
                `)
                .order('created_at', { ascending: false });

            if (user.role === UserRole.FORNECEDOR) {
                if (userSupplierIds.length === 0) return [];
            } else if (user.role !== UserRole.ADMIN && user.role !== UserRole.OPERADOR) {
                if (user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE) {
                    query = query.eq('school_id', user.schoolId);
                } else if (user.role === UserRole.TECNICO_GEE) {
                    if (user.assignedSchools && user.assignedSchools.length > 0) {
                        query = query.in('school_id', user.assignedSchools);
                    } else return [];
                }
            }

            const { data, error } = await query;
            if (error) throw error;

            let results = (data || []).map((p: any) => {
                const resolvedContract = p.supplier_contracts || p.financial_entries?.supplier_contracts || null;
                const schoolObj = p.financial_entries?.schools || resolvedContract?.schools || p.schools || null;
                const programObj = p.financial_entries?.programs || resolvedContract?.programs || null;
                return {
                    ...p,
                    schools: schoolObj,
                    programs: programObj,
                    contract: resolvedContract
                };
            });

            // Filter out contract-only quotation processes (they have a contract_id but no financial_entry_id)
            results = results.filter((p: any) => !(p.contract_id && !p.financial_entry_id));

            // Defense-in-depth client scope for Fornecedor (mirrors Supabase RLS)
            if (user.role === UserRole.FORNECEDOR) {
                const supplierSet = new Set(userSupplierIds);
                results = results.filter((p: any) =>
                    (p.financial_entries?.supplier_id && supplierSet.has(p.financial_entries.supplier_id)) ||
                    (p.accountability_quotes || []).some((q: any) => q.is_winner && q.supplier_id && supplierSet.has(q.supplier_id))
                );
            }

            // Enrich processes whose financial_entry belongs to a batch rateio (batch_id)
            const batchIds = Array.from(
                new Set(
                    results
                        .map((p: any) => p.financial_entries?.batch_id)
                        .filter((bid: any): bid is string => Boolean(bid))
                )
            );

            if (batchIds.length > 0) {
                const { data: batchRows } = await supabase
                    .from('financial_entries')
                    .select('id, batch_id, value, nature, description, rubric_id, status, is_reconciled, rubrics(name), programs(name)')
                    .in('batch_id', batchIds);

                const batchMap = new Map<string, any[]>();
                (batchRows || []).forEach((row: any) => {
                    if (!row.batch_id) return;
                    const list = batchMap.get(row.batch_id) || [];
                    list.push(row);
                    batchMap.set(row.batch_id, list);
                });

                results = results.map((p: any) => {
                    const bid = p.financial_entries?.batch_id;
                    const entries = bid ? batchMap.get(bid) : undefined;
                    if (!entries || entries.length <= 1) return p;
                    const rubricsSet = new Set<string>();
                    const batchRubrics: string[] = [];
                    entries.forEach((item: any) => {
                        const lbl = getBatchItemRubricLabel(item);
                        if (lbl && !rubricsSet.has(lbl.toUpperCase())) {
                            rubricsSet.add(lbl.toUpperCase());
                            batchRubrics.push(lbl);
                        }
                    });
                    return {
                        ...p,
                        batch_entries: entries,
                        batch_rubrics: batchRubrics,
                        batch_total_value: getBatchTotalValue(p.financial_entries, entries)
                    };
                });
            }

            // Enrich processes whose financial_entry has linked partial balance ([SALDO]) children via parent_entry_id
            // Uses .not('parent_entry_id', 'is', null) instead of passing 500+ UUIDs in a GET query string
            if (results.length > 0) {
                let partialQuery = supabase
                    .from('financial_entries')
                    .select('id, parent_entry_id, value, date, payment_date, description, status')
                    .not('parent_entry_id', 'is', null);

                if (user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE) {
                    if (user.schoolId) partialQuery = partialQuery.eq('school_id', user.schoolId);
                }

                const { data: partialChildren } = await partialQuery;

                if (partialChildren && partialChildren.length > 0) {
                    const childrenMap = new Map<string, any[]>();
                    partialChildren.forEach((child: any) => {
                        if (!child.parent_entry_id) return;
                        const list = childrenMap.get(child.parent_entry_id) || [];
                        list.push(child);
                        childrenMap.set(child.parent_entry_id, list);
                    });

                    results = results.map((p: any) => {
                        const eid = p.financial_entry_id || p.financial_entries?.id;
                        const kids = eid ? childrenMap.get(eid) : undefined;
                        if (!kids || kids.length === 0) return p;
                        const baseTotal =
                            typeof p.batch_total_value === 'number'
                                ? p.batch_total_value
                                : Math.abs(Number(p.financial_entries?.value || 0));
                        const kidsSum = kids.reduce((acc, c) => acc + Math.abs(Number(c.value || 0)), 0);
                        return {
                            ...p,
                            partial_balance_children: kids,
                            batch_total_value: Number((baseTotal + kidsSum).toFixed(2)),
                        };
                    });
                }
            }

            return results as AccountabilityProcess[];
        },
        enabled: !!user.id,
        staleTime: 1000 * 60 * 3
    });

    const { data: allContracts = [], isLoading: loadingContracts, refetch: refreshContracts } = useQuery({
        queryKey: ['supplier_contracts', user.id, user.schoolId, userSupplierIds.join(','), user.assignedSchools],
        queryFn: async () => {
            let query = supabase
                .from('supplier_contracts')
                .select(`
                    *,
                    schools(*),
                    suppliers(*),
                    programs(name),
                    rubrics(name),
                    financial_entries(id, date, invoice_date, payment_date, description, value, status, is_suspended, document_number)
                `)
                .order('created_at', { ascending: false });

            if (user.role === UserRole.FORNECEDOR) {
                if (userSupplierIds.length === 0) return [];
                query = query.in('supplier_id', userSupplierIds);
            } else if (user.role !== UserRole.ADMIN && user.role !== UserRole.OPERADOR) {
                if (user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE) {
                    query = query.eq('school_id', user.schoolId);
                } else if (user.role === UserRole.TECNICO_GEE) {
                    if (user.assignedSchools && user.assignedSchools.length > 0) {
                        query = query.in('school_id', user.assignedSchools);
                    } else return [];
                }
            }

            const { data, error } = await query;
            if (error) throw error;

            // Calculate executed value for each contract (excluding suspended and reversed entries)
            return (data || []).map((c: any) => {
                const executed_value = calculateContractExecutedValue(c.financial_entries);
                return { ...c, executed_value };
            });
        },
        enabled: !!user.id,
        staleTime: 1000 * 60 * 3
    });

    const includedSchoolIds = useMemo(() => {
        const statusFilter: SchoolStatusFilter = filters.schoolStatus || 'ativa';
        const effectiveExplicitSchoolId =
            filters.schoolId ||
            ((user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE) &&
            user.schoolId &&
            isSchoolOperational(auxData.schools.find((s: any) => s.id === user.schoolId))
                ? user.schoolId
                : undefined);
        return getIncludedSchoolIds(auxData.schools, statusFilter, effectiveExplicitSchoolId);
    }, [auxData.schools, filters.schoolStatus, filters.schoolId, user.role, user.schoolId]);

    // Pending entries shown in alert banner and entry selector modal (obeys schoolStatus, schoolId and programId filters)
    const availableEntries = useMemo(() => {
        return rawAvailableEntries
            .filter((e: any) => {
                if (auxData.schools.length > 0 && !includedSchoolIds.has(e.school_id)) {
                    return false;
                }
                if (filters.programId && e.program_id !== filters.programId) {
                    return false;
                }
                return true;
            })
            .sort((a: any, b: any) => {
                const dateA = a.payment_date || a.date || '';
                const dateB = b.payment_date || b.date || '';
                return dateB.localeCompare(dateA);
            });
    }, [rawAvailableEntries, auxData.schools.length, includedSchoolIds, filters.programId]);

    // Mandatory pending entries shown in the red warning banner (excludes optional Estornado & skipped)
    const requiredPendingEntries = useMemo(
        () => filterRequiredPendingEntries(availableEntries),
        [availableEntries]
    );

    // Client-side school, program, status & advanced search for processes (instant 0ms filtering)
    const processes = useMemo(() => {
        let base = allProcesses;
        if (user.role !== UserRole.FORNECEDOR && auxData.schools.length > 0) {
            base = base.filter((p: any) => {
                const sid = p.school_id || p.financial_entries?.school_id || p.supplier_contracts?.school_id;
                return sid ? includedSchoolIds.has(sid) : true;
            });
        }
        if (filters.schoolId) {
            base = base.filter((p: any) =>
                (p.school_id || p.financial_entries?.school_id || p.supplier_contracts?.school_id) === filters.schoolId
            );
        }
        if (filters.programId) {
            base = base.filter((p: any) =>
                p.financial_entries?.program_id === filters.programId ||
                p.supplier_contracts?.program_id === filters.programId
            );
        }
        if (filters.status) {
            base = base.filter((p: any) => p.status === filters.status);
        }

        if (!filters.search) return base;

        const searchLower = filters.search.toLowerCase().trim();
        if (!searchLower) return base;

        const searchDigits = searchLower.replace(/\D/g, '');

        return base.filter((p: any) => {
            // Check description (process or entry)
            if (p.description?.toLowerCase().includes(searchLower)) return true;
            if (p.financial_entries?.description?.toLowerCase().includes(searchLower)) return true;

            // Check school
            const schoolName = p.schools?.name || p.financial_entries?.schools?.name || '';
            if (schoolName.toLowerCase().includes(searchLower)) return true;

            // Check supplier
            const supplierName = p.financial_entries?.suppliers?.name || p.supplier_contracts?.suppliers?.name || '';
            if (supplierName.toLowerCase().includes(searchLower)) return true;

            // Check program & rateio metadata
            const programName = p.financial_entries?.programs?.name || p.supplier_contracts?.programs?.name || '';
            if (programName.toLowerCase().includes(searchLower)) return true;

            const isRateio = Array.isArray(p.batch_entries) && p.batch_entries.length > 1;
            if (isRateio && 'rateio'.includes(searchLower)) return true;
            if (Array.isArray(p.batch_rubrics) && p.batch_rubrics.some((r: string) => r.toLowerCase().includes(searchLower))) {
                return true;
            }

            // Check both total invoice value (for unified rateio) and individual entry value
            const candidateValues: number[] = [];
            if (typeof p.batch_total_value === 'number' && !Number.isNaN(p.batch_total_value)) {
                candidateValues.push(p.batch_total_value);
            }
            if (p.financial_entries?.value !== undefined && p.financial_entries?.value !== null) {
                const entryVal = Number(p.financial_entries.value);
                if (!Number.isNaN(entryVal)) candidateValues.push(entryVal);
            }

            const matchesValue = (val: number) => {
                const absVal = Math.abs(val);
                const rawValStr = String(val).toLowerCase();
                const absValStr = String(absVal).toLowerCase();
                const fixed2 = absVal.toFixed(2);
                const fixed2Comma = fixed2.replace('.', ',');
                const formattedBRL = absVal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).toLowerCase();
                const formattedBRLNoSymbol = absVal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).toLowerCase();

                if (
                    rawValStr.includes(searchLower) ||
                    absValStr.includes(searchLower) ||
                    fixed2.includes(searchLower) ||
                    fixed2Comma.includes(searchLower) ||
                    formattedBRL.includes(searchLower) ||
                    formattedBRLNoSymbol.includes(searchLower)
                ) {
                    return true;
                }

                if (searchDigits) {
                    const valueDigits = String(absVal).replace(/\D/g, '');
                    const centsStr = String(Math.round(absVal * 100));
                    const valueNoDecimalsStr = String(Math.trunc(absVal));

                    if (
                        centsStr.includes(searchDigits) ||
                        valueNoDecimalsStr.includes(searchDigits) ||
                        valueDigits.includes(searchDigits)
                    ) {
                        return true;
                    }
                }
                return false;
            };

            if (candidateValues.some(matchesValue)) return true;

            return false;
        });
    }, [allProcesses, auxData.schools.length, includedSchoolIds, filters.schoolId, filters.programId, filters.status, filters.search]);

    // Client-side school, program, status & advanced search for contracts (instant 0ms filtering)
    const contracts = useMemo(() => {
        let base = allContracts;
        if (user.role !== UserRole.FORNECEDOR && auxData.schools.length > 0) {
            base = base.filter((c: any) => includedSchoolIds.has(c.school_id));
        }
        if (filters.schoolId) {
            base = base.filter((c: any) => c.school_id === filters.schoolId);
        }
        if (filters.programId) {
            base = base.filter((c: any) => c.program_id === filters.programId);
        }
        if (filters.status) {
            base = base.filter((c: any) => c.status === filters.status);
        }

        if (!filters.search) return base;

        const searchLower = filters.search.toLowerCase().trim();
        if (!searchLower) return base;

        const searchDigits = searchLower.replace(/\D/g, '');

        return base.filter((c: any) => {
            // Check description or number
            if (c.description?.toLowerCase().includes(searchLower)) return true;
            if (c.contract_number?.toLowerCase().includes(searchLower)) return true;

            // Check school
            if (c.schools?.name?.toLowerCase().includes(searchLower)) return true;

            // Check supplier
            if (c.suppliers?.name?.toLowerCase().includes(searchLower)) return true;

            // Check program
            if (c.programs?.name?.toLowerCase().includes(searchLower)) return true;

            // Check value
            const val = c.total_value;
            if (val !== undefined && val !== null) {
                const rawValStr = String(val).toLowerCase();
                const absValStr = String(Math.abs(val)).toLowerCase();
                const formattedBRL = val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).toLowerCase();
                const formattedBRLNoSymbol = formattedBRL.replace('r$', '').trim();

                if (
                    rawValStr.includes(searchLower) ||
                    absValStr.includes(searchLower) ||
                    formattedBRL.includes(searchLower) ||
                    formattedBRLNoSymbol.includes(searchLower)
                ) {
                    return true;
                }

                if (searchDigits) {
                    const valueDigits = String(Math.abs(val)).replace(/\D/g, '');
                    const valueInCents = Math.round(val * 100);
                    const centsStr = String(Math.abs(valueInCents));
                    const valueNoDecimalsStr = String(Math.abs(Math.trunc(val)));

                    if (
                        centsStr.includes(searchDigits) ||
                        valueNoDecimalsStr.includes(searchDigits) ||
                        valueDigits.includes(searchDigits)
                    ) {
                        return true;
                    }
                }
            }

            return false;
        });
    }, [allContracts, auxData.schools.length, includedSchoolIds, filters.schoolId, filters.programId, filters.status, filters.search]);

    const deleteProcessMut = useMutation({
        mutationFn: async (id: string) => {
            const { error } = await supabase.from('accountability_processes').delete().eq('id', id);
            if (error) throw error;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['accountability_processes'] });
            queryClient.invalidateQueries({ queryKey: ['available_entries'] });
        }
    });

    const dismissEntryAccountabilityMut = useMutation({
        mutationFn: async (entry: { id: string; batch_id?: string | null }) => {
            const query = entry.batch_id
                ? supabase
                      .from('financial_entries')
                      .update({ skip_accountability: true })
                      .eq('batch_id', entry.batch_id)
                : supabase
                      .from('financial_entries')
                      .update({ skip_accountability: true })
                      .eq('id', entry.id);
            const { error } = await query;
            if (error) throw error;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['available_entries'] });
            queryClient.invalidateQueries({ queryKey: ['financial_entries'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard_data'] });
            queryClient.invalidateQueries({ queryKey: ['closure_calc'] });
        }
    });

    const { schools, programs, templateUrl } = auxData;
    const stats = useMemo(() => {
        // Prestações stats
        const pendingProcesses = processes.filter(p => p.status !== 'Concluído').length;
        const completedProcesses = processes.filter(p => p.status === 'Concluído').length;
        // The join result in the query is named 'financial_entries'; use unified batch total when present
        const totalNotesValue = processes.reduce((acc, p) => {
            const total = typeof (p as any).batch_total_value === 'number'
                ? (p as any).batch_total_value
                : Math.abs((p as any).financial_entries?.value || 0);
            return acc + total;
        }, 0);
        // The join result in the query is named 'accountability_quotes'
        const totalQuotes = processes.reduce((acc, p) => acc + ((p as any).accountability_quotes?.length || 0), 0);

        // Contratos stats
        const activeContracts = contracts.filter(c => c.status === 'Ativo').length;
        const totalContracted = contracts.reduce((acc, c) => acc + (c.total_value || 0), 0);
        const totalExecuted = contracts.reduce((acc, c) => acc + (c.executed_value || 0), 0);
        const remainingBalance = totalContracted - totalExecuted;

        return { 
            pendingProcesses, 
            completedProcesses, 
            totalNotesValue, 
            totalQuotes,
            activeContracts,
            totalContracted,
            totalExecuted,
            remainingBalance
        };
    }, [processes, contracts]);

    return {
        loading: loadingProcesses,
        loadingContracts,
        loadingEntries,
        processes,
        contracts,
        availableEntries,
        requiredPendingEntries,
        suppliers,
        schools,
        programs,
        templateUrl,
        stats,
        refresh: () => {
            queryClient.invalidateQueries({ queryKey: ['accountability_processes'] });
            queryClient.invalidateQueries({ queryKey: ['available_entries'] });
            queryClient.invalidateQueries({ queryKey: ['supplier_contracts'] });
            queryClient.invalidateQueries({ queryKey: ['financial_entries'] });
            queryClient.invalidateQueries({ queryKey: ['suppliers_list'] });
            queryClient.invalidateQueries({ queryKey: ['aux_data'] });
            queryClient.invalidateQueries({ queryKey: ['reports_aux'] });
        },
        deleteProcess: deleteProcessMut.mutate,
        dismissEntryAccountability: dismissEntryAccountabilityMut.mutateAsync
    };
};
