import { useMemo } from 'react';
import { supabase } from '../lib/supabaseClient';
import { User, UserRole, AccountabilityProcess, FinancialEntry, Supplier } from '../types';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getIncludedSchoolIds,
    isSchoolOperational,
    SchoolStatusFilter
} from '../lib/schoolStatus';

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
            let entriesQuery = supabase
                .from('financial_entries')
                .select('*, schools(*), programs(name), rubrics(name), suppliers(id, name, cnpj)')
                .eq('type', 'Saída');

            if (user.role !== UserRole.ADMIN && user.role !== UserRole.OPERADOR) {
                if (user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE) {
                    entriesQuery = entriesQuery.eq('school_id', user.schoolId || '');
                } else if (user.role === UserRole.TECNICO_GEE) {
                    if (user.assignedSchools && user.assignedSchools.length > 0) {
                        entriesQuery = entriesQuery.in('school_id', user.assignedSchools);
                    } else return [];
                }
            }

            const [entriesRes, existingRes] = await Promise.all([
                entriesQuery,
                supabase.from('accountability_processes').select('financial_entry_id')
            ]);

            const usedIds = new Set((existingRes.data || []).map(p => p.financial_entry_id));
            return (entriesRes.data || []).filter(e =>
                !usedIds.has(e.id) &&
                e.category !== 'Tarifa Bancária' &&
                e.category !== 'Rendimento de Aplicação' &&
                e.category !== 'Impostos / Tributos' &&
                !e.description.startsWith('[SALDO]') // Saldo de split pertence ao processo do lançamento original
            ) as FinancialEntry[];
        },
        enabled: !!user.id
    });

    const { data: allProcesses = [], isLoading: loadingProcesses, refetch: refreshProcesses } = useQuery({
        queryKey: ['accountability_processes', user.id, { ...filters, search: undefined, schoolStatus: undefined }],
        queryFn: async () => {
            let query = supabase
                .from('accountability_processes')
                .select(`
                    *, 
                    schools(name),
                    financial_entries(*, schools(*), programs(name), rubrics(name), suppliers(*), payment_methods(name), supplier_contracts(*, schools(*), programs(name), rubrics(name), suppliers(*))),
                    supplier_contracts(*, schools(*), programs(name), rubrics(name), suppliers(*)),
                    accountability_items(*),
                    accountability_quotes(*, suppliers(*), accountability_quote_items(*))
                `)
                .order('created_at', { ascending: false });

            if (filters.schoolId) query = query.eq('school_id', filters.schoolId);
            if (filters.status) query = query.eq('status', filters.status);

            if (user.role !== UserRole.ADMIN && user.role !== UserRole.OPERADOR) {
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

            if (filters.programId) {
                results = results.filter((p: any) => 
                    p.financial_entries?.program_id === filters.programId || 
                    p.supplier_contracts?.program_id === filters.programId
                );
            }

            return results as AccountabilityProcess[];
        },
        enabled: !!user.id
    });

    const { data: allContracts = [], isLoading: loadingContracts, refetch: refreshContracts } = useQuery({
        queryKey: ['supplier_contracts', user.id, { ...filters, search: undefined, schoolStatus: undefined }],
        queryFn: async () => {
            let query = supabase
                .from('supplier_contracts')
                .select(`
                    *,
                    schools(*),
                    suppliers(*),
                    programs(name),
                    rubrics(name),
                    financial_entries(date, description, value)
                `)
                .order('created_at', { ascending: false });

            if (filters.schoolId) query = query.eq('school_id', filters.schoolId);
            if (filters.programId) query = query.eq('program_id', filters.programId);
            if (filters.status) query = query.eq('status', filters.status);

            if (user.role !== UserRole.ADMIN && user.role !== UserRole.OPERADOR) {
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

            // Calculate executed value for each contract
            return (data || []).map((c: any) => {
                const executed_value = (c.financial_entries || []).reduce((acc: number, entry: any) => acc + Math.abs(entry.value), 0);
                return { ...c, executed_value };
            });
        },
        enabled: !!user.id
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

    const operationalSchoolIds = useMemo(
        () => new Set(auxData.schools.filter((s: any) => isSchoolOperational(s)).map((s: any) => s.id)),
        [auxData.schools]
    );

    // Pending entries shown in alert banner (respects schoolStatus filter)
    const availableEntries = useMemo(() => {
        if (auxData.schools.length === 0) return rawAvailableEntries;
        return rawAvailableEntries.filter((e: any) => includedSchoolIds.has(e.school_id));
    }, [rawAvailableEntries, auxData.schools.length, includedSchoolIds]);

    // Pending entries available for creating new accountability processes (ativa + isolada, never inativa)
    const operationalAvailableEntries = useMemo(() => {
        if (auxData.schools.length === 0) return rawAvailableEntries;
        return rawAvailableEntries.filter((e: any) => operationalSchoolIds.has(e.school_id));
    }, [rawAvailableEntries, auxData.schools.length, operationalSchoolIds]);

    // Client-side status & advanced search for processes
    const processes = useMemo(() => {
        let base = allProcesses;
        if (auxData.schools.length > 0) {
            base = base.filter((p: any) => {
                const sid = p.school_id || p.financial_entries?.school_id || p.supplier_contracts?.school_id;
                return sid ? includedSchoolIds.has(sid) : true;
            });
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

            // Check program
            const programName = p.financial_entries?.programs?.name || p.supplier_contracts?.programs?.name || '';
            if (programName.toLowerCase().includes(searchLower)) return true;

            // Check value
            const val = p.financial_entries?.value || p.financial_entries?.value === 0 ? p.financial_entries.value : null;
            if (val !== null) {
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
    }, [allProcesses, auxData.schools.length, includedSchoolIds, filters.search]);

    // Client-side status & advanced search for contracts
    const contracts = useMemo(() => {
        let base = allContracts;
        if (auxData.schools.length > 0) {
            base = base.filter((c: any) => includedSchoolIds.has(c.school_id));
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
    }, [allContracts, auxData.schools.length, includedSchoolIds, filters.search]);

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

    const { schools, programs, templateUrl } = auxData;
    const stats = useMemo(() => {
        // Prestações stats
        const pendingProcesses = processes.filter(p => p.status !== 'Concluído').length;
        const completedProcesses = processes.filter(p => p.status === 'Concluído').length;
        // The join result in the query is named 'financial_entries'
        const totalNotesValue = processes.reduce((acc, p) => acc + Math.abs((p as any).financial_entries?.value || 0), 0);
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
        loading: loadingProcesses || loadingEntries || loadingContracts,
        processes,
        contracts,
        availableEntries,
        operationalAvailableEntries,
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
        deleteProcess: deleteProcessMut.mutate
    };
};
