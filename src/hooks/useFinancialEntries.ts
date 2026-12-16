import { useMemo } from 'react';
import { supabase, fetchAllRows } from '../lib/supabaseClient';
import { TransactionStatus, TransactionNature, User, UserRole } from '../types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { calculateFinancialStats, filterReprogrammedBalances } from '../lib/financialCalculations';
import { getIncludedSchoolIds, isSchoolOperational, SchoolStatusFilter } from '../lib/schoolStatus';
import { useAuxData } from './useAuxData';

export interface FinancialEntryExtended {
    id: string;
    date: string;
    description: string;
    value: number;
    type: 'Entrada' | 'Saída';
    status: TransactionStatus;
    category?: string;
    school: string;
    school_id: string;
    program: string;
    program_id: string;
    rubric: string;
    rubric_id?: string;
    nature: TransactionNature;
    supplier: string;
    supplier_id?: string;
    bank_account: string;
    bank_account_id?: string;
    payment_method: string;
    payment_method_id?: string;
    batch_id?: string;
    batch_total_value?: number;
    batch_count?: number;
    invoice_date?: string;
    document_number?: string;
    auth_number?: string;
    attachments?: any[];
    is_reconciled: boolean;
    bank_transaction_ref?: string;
    payment_date?: string;
    contract_id?: string;
    is_locked?: boolean;
    locked_by_closure_id?: string;
    notes?: string | null;
    is_suspended?: boolean;
    suspended_at?: string | null;
    suspended_by?: string | null;
    suspended_by_name?: string | null;
    suspension_reason?: string | null;
}

export function useFinancialEntries(user: User, filters: any = {}) {
    const queryClient = useQueryClient();

    // Query for Auxiliary Data
    const { data: auxData = {
        schools: [],
        programs: [],
        rubrics: [],
        suppliers: [],
        bankAccounts: [],
        paymentMethods: [],
        periods: []
    } } = useAuxData();

    // Query for Reprogrammed Balances (Fornecedor has no access to school balances)
    const { data: reprogrammedBalances = [] } = useQuery({
        queryKey: ['reprogrammed_balances', user.role],
        queryFn: async () => {
            if (user.role === UserRole.FORNECEDOR) return [];
            return fetchAllRows((from, to) =>
                supabase
                    .from('reprogrammed_balances')
                    .select('*, schools(name), programs(name), rubrics(name)')
                    .order('period', { ascending: false })
                    .order('id', { ascending: true })
                    .range(from, to)
            );
        },
        enabled: !!user && user.role !== UserRole.FORNECEDOR
    });

    // Main Query for Financial Entries (paginated to prevent Supabase 1000-row truncation)
    const { data: allEntries = [], isLoading: loading, refetch: refreshQuery } = useQuery({
        queryKey: ['financial_entries', user.id, { ...filters, search: undefined, schoolStatus: undefined }],
        queryFn: async () => {
            if (
                user.role !== UserRole.ADMIN &&
                user.role !== UserRole.OPERADOR &&
                user.role === UserRole.TECNICO_GEE &&
                (!user.assignedSchools || user.assignedSchools.length === 0)
            ) {
                return [];
            }

            if (user.role === UserRole.FORNECEDOR && !user.supplierId) {
                return [];
            }

            const data = await fetchAllRows((from, to) => {
                let q = supabase
                    .from('financial_entries')
                    .select(`
                        *, 
                        schools(name, inep), 
                        programs(name), 
                        rubrics(name), 
                        suppliers(name),
                        bank_accounts(agency, account_number),
                        payment_methods(name)
                    `)
                    .order('date', { ascending: false })
                    .order('id', { ascending: true })
                    .range(from, to);

                // Role-based security filters
                if (user.role === UserRole.FORNECEDOR) {
                    q = q.eq('supplier_id', user.supplierId || '');
                } else if (user.role !== UserRole.ADMIN && user.role !== UserRole.OPERADOR) {
                    if (user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE) {
                        q = q.eq('school_id', user.schoolId);
                    } else if (user.role === UserRole.TECNICO_GEE) {
                        q = q.in('school_id', user.assignedSchools || []);
                    }
                }

                // UI Filter logic
                if (filters.school) q = q.eq('school_id', filters.school);
                if (filters.program) q = q.eq('program_id', filters.program);
                if (filters.rubric) {
                    if (filters.rubric === 'none') {
                        q = q.is('rubric_id', null);
                    } else {
                        q = q.eq('rubric_id', filters.rubric);
                    }
                }
                if (filters.supplier) q = q.eq('supplier_id', filters.supplier);
                if (filters.startDate) q = q.gte('date', filters.startDate);
                if (filters.endDate) q = q.lte('date', filters.endDate);
                if (filters.nature) q = q.eq('nature', filters.nature);

                if (filters.quick === 'pending') q = q.eq('status', TransactionStatus.PENDENTE);
                if (filters.quick === 'paid') q = q.eq('status', TransactionStatus.PAGO);
                if (filters.quick === 'repasses') q = q.eq('category', 'Repasse / Crédito');
                if (filters.quick === 'tarifas') q = q.eq('category', 'Tarifa Bancária');
                if (filters.quick === 'rendimentos') q = q.eq('category', 'Rendimento de Aplicação');
                if (filters.quick === 'entradas') q = q.eq('type', 'Entrada');
                if (filters.quick === 'saidas') q = q.eq('type', 'Saída');
                if (filters.quick === 'prestacao_contas' || filters.quick === 'missing_info') {
                    q = q.eq('type', 'Saída')
                        .neq('category', 'Tarifa Bancária')
                        .neq('category', 'Aplicação Financeira')
                        .neq('category', 'Impostos / Tributos');
                }

                return q;
            });

            return data.map((i: any) => {
                const ba = Array.isArray(i.bank_accounts) ? i.bank_accounts[0] : i.bank_accounts;
                return {
                    ...i,
                    school: i.schools?.name || 'N/A',
                    program: i.programs?.name || 'N/A',
                    rubric: i.rubrics?.name || 'Geral',
                    supplier: i.suppliers?.name || 'Não Informado',
                    bank_account: ba ? `Ag: ${ba.agency || 'N/A'} / Cc: ${ba.account_number || 'N/A'}` : '-',
                    payment_method: i.payment_methods?.name || '-',
                    value: Number(i.value),
                    is_reconciled: i.is_reconciled,
                    bank_transaction_ref: i.bank_transaction_ref,
                    is_locked: i.is_locked,
                    locked_by_closure_id: i.locked_by_closure_id,
                    notes: i.notes || null,
                    is_suspended: Boolean(i.is_suspended),
                    suspended_at: i.suspended_at || null,
                    suspended_by: i.suspended_by || null,
                    suspended_by_name: i.suspended_by_name || null,
                    suspension_reason: i.suspension_reason || null
                };
            }) as FinancialEntryExtended[];
        },
        enabled: !!user // Only run if user is loaded
    });

    const includedSchoolIds = useMemo(() => {
        const statusFilter: SchoolStatusFilter = filters.schoolStatus || 'ativa';
        const effectiveExplicitSchoolId =
            filters.school ||
            ((user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE) &&
            user.schoolId &&
            isSchoolOperational(auxData.schools.find((s: any) => s.id === user.schoolId))
                ? user.schoolId
                : undefined);
        return getIncludedSchoolIds(auxData.schools, statusFilter, effectiveExplicitSchoolId);
    }, [auxData.schools, filters.schoolStatus, filters.school, user.role, user.schoolId]);

    // Enrich entries with batch rateio totals/counts across allEntries so total invoice value is searchable and visible
    const enrichedEntries = useMemo(() => {
        const batchStats = new Map<string, { total: number; count: number }>();
        for (const e of allEntries) {
            if (!e.batch_id) continue;
            const prev = batchStats.get(e.batch_id) || { total: 0, count: 0 };
            batchStats.set(e.batch_id, {
                total: Number((prev.total + Math.abs(Number(e.value) || 0)).toFixed(2)),
                count: prev.count + 1
            });
        }
        return allEntries.map((e) => {
            if (!e.batch_id) return e;
            const st = batchStats.get(e.batch_id);
            if (!st || st.count <= 1) return e;
            return {
                ...e,
                batch_total_value: st.total,
                batch_count: st.count
            };
        });
    }, [allEntries]);

    // Client-side advanced filtering based on school status and search query
    const entries = useMemo(() => {
        let result = enrichedEntries;

        if (user.role !== UserRole.FORNECEDOR && auxData.schools.length > 0) {
            result = result.filter((entry) => includedSchoolIds.has(entry.school_id));
        }

        if (filters.quick === 'suspended') {
            result = result.filter((entry) => Boolean(entry.is_suspended));
        }

        if (filters.quick === 'missing_info') {
            result = result.filter((entry) => {
                const hasPaymentData = entry.payment_date && entry.auth_number;
                const hasPaymentVoucher = entry.attachments?.some(a => 
                    a.category === 'Comprovante' || 
                    a.category === 'Comprovante de Pagamento' || 
                    a.name?.toLowerCase().includes('comprovante')
                ) || false;

                return !hasPaymentData || !hasPaymentVoucher;
            });
        }

        if (filters.quick === 'with_notes') {
            result = result.filter((entry) => Boolean(entry.notes && entry.notes.trim().length > 0));
        }

        if (filters.quick === 'rateio') {
            result = result.filter((entry) => Boolean(entry.batch_id && (entry.batch_count || 0) > 1));
        }

        if (filters.search) {
            const searchLower = filters.search.toLowerCase().trim();
            const searchDigits = searchLower.replace(/\D/g, '');

            const matchesAmount = (amount: number) => {
                const absVal = Math.abs(Number(amount) || 0);
                const absValStr = String(absVal).toLowerCase();
                const formattedBRL = absVal
                    .toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
                    .replace(/\u00a0/g, ' ')
                    .toLowerCase();
                const formattedBRLNoSymbol = formattedBRL.replace('r$', '').trim();
                const formattedNoDots = formattedBRLNoSymbol.replace(/\./g, '');

                if (
                    absValStr.includes(searchLower) ||
                    formattedBRL.includes(searchLower) ||
                    formattedBRLNoSymbol.includes(searchLower) ||
                    formattedNoDots.includes(searchLower)
                ) {
                    return true;
                }

                if (searchDigits) {
                    const valueDigits = formattedBRLNoSymbol.replace(/\D/g, '');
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

            result = result.filter((entry) => {
                // Check description, notes, document number, auth number, category, status, payment method
                if (entry.description?.toLowerCase().includes(searchLower)) return true;
                if (entry.notes?.toLowerCase().includes(searchLower)) return true;
                if (entry.document_number?.toLowerCase().includes(searchLower)) return true;
                if (entry.auth_number?.toLowerCase().includes(searchLower)) return true;
                if (entry.category?.toLowerCase().includes(searchLower)) return true;
                if (entry.status?.toLowerCase().includes(searchLower)) return true;
                if (entry.payment_method?.toLowerCase().includes(searchLower)) return true;
                if (searchLower.includes('rateio') && (entry.batch_count || 0) > 1) return true;

                // Check dates (ISO YYYY-MM-DD and Brazilian DD/MM/YYYY)
                const rawDates = [entry.date, entry.payment_date, entry.invoice_date].filter(Boolean) as string[];
                for (const d of rawDates) {
                    if (d.toLowerCase().includes(searchLower)) return true;
                    const parts = d.slice(0, 10).split('-');
                    if (parts.length === 3 && `${parts[2]}/${parts[1]}/${parts[0]}`.includes(searchLower)) {
                        return true;
                    }
                }

                // Check school
                if (entry.school?.toLowerCase().includes(searchLower)) return true;

                // Check program
                if (entry.program?.toLowerCase().includes(searchLower)) return true;

                // Check rubric
                if (entry.rubric?.toLowerCase().includes(searchLower)) return true;

                // Check supplier
                if (entry.supplier?.toLowerCase().includes(searchLower)) return true;

                // Check nature
                if (entry.nature?.toLowerCase().includes(searchLower)) return true;

                // Check individual value AND total batch (invoice) value
                if (String(entry.value).toLowerCase().includes(searchLower)) return true;
                if (matchesAmount(entry.value)) return true;
                if (entry.batch_total_value && matchesAmount(entry.batch_total_value)) return true;

                return false;
            });
        }

        // Sort descending: most recent display date first (payment_date || invoice_date || date)
        return [...result].sort((a, b) => {
            const dateA = a.payment_date || a.invoice_date || a.date;
            const dateB = b.payment_date || b.invoice_date || b.date;
            return dateB.localeCompare(dateA);
        });
    }, [enrichedEntries, auxData.schools.length, includedSchoolIds, filters.search, filters.quick]);

    // Compute stats derived from entries
    const stats = useMemo(() => {
        let allowedSchoolIds: string[] | undefined;
        if (user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE) {
            allowedSchoolIds = user.schoolId ? [user.schoolId] : [];
        } else if (user.role === UserRole.TECNICO_GEE) {
            allowedSchoolIds = user.assignedSchools || [];
        }

        if (auxData.schools.length > 0) {
            const statusAllowed = Array.from(includedSchoolIds);
            allowedSchoolIds = allowedSchoolIds
                ? allowedSchoolIds.filter((id) => includedSchoolIds.has(id))
                : statusAllowed;
        }

        const filteredReprog = filterReprogrammedBalances(reprogrammedBalances, {
            school: filters.school,
            program: filters.program,
            rubric: filters.rubric,
            nature: filters.nature,
            allowedSchoolIds
        });

        const reprogTotal = filteredReprog.reduce((acc, r: any) => acc + (Number(r.value) || 0), 0);

        const calculated = calculateFinancialStats(entries, reprogTotal);
        return {
            income: calculated.receita,
            expense: calculated.despesa,
            balance: calculated.saldo,
            pending: calculated.pendencias,
            repasses: calculated.repasses,
            rendimentos: calculated.rendimentos,
            tarifas: calculated.tarifas,
            impostosDevolucoes: calculated.impostosDevolucoes,
            reprogrammed: calculated.reprogramado,
            reembolsos: calculated.reembolsos
        };
    }, [entries, reprogrammedBalances, auxData.schools.length, includedSchoolIds, filters.school, filters.program, filters.rubric, filters.nature, user.role, user.schoolId, user.assignedSchools]);

    return {
        entries,
        loading,
        stats,
        auxData,
        reprogrammedBalances,
        fetchReprogrammedBalances: () => queryClient.invalidateQueries({ queryKey: ['reprogrammed_balances'] }),
        refresh: () => {
             queryClient.invalidateQueries({ queryKey: ['financial_entries'] });
             queryClient.invalidateQueries({ queryKey: ['dashboard_data'] });
             queryClient.invalidateQueries({ queryKey: ['reprogrammed_balances'] });
             queryClient.invalidateQueries({ queryKey: ['available_entries'] });
             queryClient.invalidateQueries({ queryKey: ['accountability_processes'] });
             queryClient.invalidateQueries({ queryKey: ['supplier_contracts'] });
             queryClient.invalidateQueries({ queryKey: ['suppliers_list'] });
             queryClient.invalidateQueries({ queryKey: ['aux_data'] });
             queryClient.invalidateQueries({ queryKey: ['reports_aux'] });
             queryClient.invalidateQueries({ queryKey: ['system_entries'] });
        }
    };
}
