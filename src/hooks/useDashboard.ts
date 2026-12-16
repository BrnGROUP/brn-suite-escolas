import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase, fetchAllRows } from '../lib/supabaseClient';
import { User, UserRole, TransactionStatus } from '../types';
import { useToast } from '../context/ToastContext';
import { calculateFinancialStats } from '../lib/financialCalculations';
import { useAuxData } from './useAuxData';
import { getIncludedSchoolIds, SchoolStatusFilter } from '../lib/schoolStatus';

export interface DashboardFilters {
    schoolId: string;
    schoolStatus: SchoolStatusFilter;
    program: string;
    rubric: string;
    supplier: string;
    nature: string;
    period: string;
}

export interface ProgramSummaryItem {
    id: string;
    name: string;
    repasses: number;
    reprogramado: number;
    despesa: number;
    saldo: number;
    executionPct: number;
}

const NON_ACCOUNTABILITY_CATEGORIES = new Set([
    'tarifa bancária',
    'tarifa bancaria',
    'aplicação financeira',
    'aplicacao financeira',
    'impostos / tributos',
    'devolução de recurso (fnde/estado)',
    'devolucao de recurso (fnde/estado)',
    'devolução de recurso',
    'devolucao de recurso',
    'rendimento de aplicação',
    'rendimento de aplicacao',
]);

const resolvePeriodDateRange = (period: string): { startDate?: string; endDate?: string } => {
    if (!period) return {};
    if (period === 'last_12m') {
        const end = new Date();
        const start = new Date(end.getFullYear(), end.getMonth() - 11, 1);
        return {
            startDate: start.toISOString().split('T')[0],
            endDate: end.toISOString().split('T')[0],
        };
    }
    if (period.startsWith('year:')) {
        const year = Number(period.slice(5));
        if (!Number.isNaN(year)) {
            return { startDate: `${year}-01-01`, endDate: `${year}-12-31` };
        }
    }
    const yearMatch = period.match(/\d{4}/);
    const year = yearMatch ? parseInt(yearMatch[0], 10) : new Date().getFullYear();
    if (period.includes('1º') || period.includes('.1')) {
        return { startDate: `${year}-01-01`, endDate: `${year}-06-30` };
    }
    if (period.includes('2º') || period.includes('.2')) {
        return { startDate: `${year}-07-01`, endDate: `${year}-12-31` };
    }
    return { startDate: `${year}-01-01`, endDate: `${year}-12-31` };
};

export const useDashboard = (user: User) => {
    const queryClient = useQueryClient();
    const { addToast } = useToast();

    // -- STATE --
    const [filters, setFilters] = useState<DashboardFilters>({
        schoolId: user.schoolId || '',
        schoolStatus: 'ativa',
        program: '',
        rubric: '',
        supplier: '',
        nature: '',
        period: ''
    });

    const [broadcastForm, setBroadcastForm] = useState({
        title: '',
        message: '',
        targetRole: 'Todos'
    });

    const [showBroadcast, setShowBroadcast] = useState(false);
    const [selectedAlert, setSelectedAlert] = useState<any | null>(null);

    // -- QUERIES --

    // 1. Auxiliary Data (Schools, Programs, Rubrics, Suppliers, Bank Accounts, Periods)
    const { data: auxData = { schools: [], programs: [], rubrics: [], suppliers: [], bankAccounts: [], paymentMethods: [], periods: [] } } = useAuxData();

    // 2. Pending Users (Admin Only)
    const { data: pendingUsersCount = 0 } = useQuery({
        queryKey: ['pending_users_count'],
        queryFn: async () => {
            const { count } = await supabase
                .from('users')
                .select('*', { count: 'exact', head: true })
                .or('active.eq.false,and(role.eq.Cliente,school_id.is.null),and(role.eq.Diretor,school_id.is.null),and(role.eq.Fornecedor,supplier_id.is.null)');
            return count || 0;
        },
        enabled: user.role === UserRole.ADMIN,
        staleTime: 1000 * 60 * 5
    });

    // 3. Raw Data for Calculations (Entries, Processes, Reprogrammed, Uploads)
    // We fetch broadly based on role (paginating past PostgREST's 1000-row cap), then filter in memory
    const { data: rawData = { entries: [], processes: [], reprogrammed: [], uploads: [] }, isLoading } = useQuery({
        queryKey: ['dashboard_data', user.id, user.role, user.schoolId, user.assignedSchools],
        queryFn: async () => {
            const isRestrictedSingle =
                user.role !== UserRole.ADMIN &&
                user.role !== UserRole.OPERADOR &&
                (user.role === UserRole.DIRETOR || user.role === UserRole.CLIENTE);
            const isRestrictedGee =
                user.role !== UserRole.ADMIN &&
                user.role !== UserRole.OPERADOR &&
                user.role === UserRole.TECNICO_GEE;

            if (isRestrictedGee && (!user.assignedSchools || user.assignedSchools.length === 0)) {
                return { entries: [], processes: [], reprogrammed: [], uploads: [] };
            }

            const applyRoleFilter = (q: any) => {
                if (isRestrictedSingle) return q.eq('school_id', user.schoolId || '');
                if (isRestrictedGee) return q.in('school_id', user.assignedSchools || []);
                return q;
            };

            const [entries, processes, reprogrammed, uploads] = await Promise.all([
                fetchAllRows((from, to) =>
                    applyRoleFilter(
                        supabase
                            .from('financial_entries')
                            .select('*')
                            .order('date', { ascending: false })
                            .order('id', { ascending: true })
                            .range(from, to)
                    )
                ),
                fetchAllRows((from, to) =>
                    applyRoleFilter(
                        supabase
                            .from('accountability_processes')
                            .select('id, financial_entry_id, school_id, description, status, is_suspended, suspended_by_name, suspension_reason, suspended_at, created_at')
                            .order('id', { ascending: true })
                            .range(from, to)
                    )
                ),
                fetchAllRows((from, to) =>
                    applyRoleFilter(
                        supabase
                            .from('reprogrammed_balances')
                            .select('*')
                            .order('id', { ascending: true })
                            .range(from, to)
                    )
                ),
                fetchAllRows((from, to) =>
                    applyRoleFilter(
                        supabase
                            .from('bank_statement_uploads')
                            .select('*')
                            .order('id', { ascending: true })
                            .range(from, to)
                    )
                )
            ]);

            // Check for monthly reminders trigger (Admin side effect)
            if (user.role === UserRole.ADMIN) {
                // Fire and forget, don't await blocking
                supabase.rpc('launch_monthly_reminders').then(({ error }) => {
                    if (error) console.error('Error launching reminders:', error);
                });
            }

            return {
                entries,
                processes,
                reprogrammed,
                uploads
            };
        },
        staleTime: 1000 * 60 * 5 // 5 minutes
    });

    // -- DATA PROCESSING (useMemo) --

    const dashboardStats = useMemo(() => {
        const { entries, processes, reprogrammed, uploads } = rawData;
        const includedSchoolIds = getIncludedSchoolIds(
            auxData.schools,
            filters.schoolStatus || 'ativa',
            filters.schoolId || undefined
        );
        const hasSchoolsLoaded = auxData.schools.length > 0;

        // 1. Filter Data (respect school status scope; explicit school selection always includes that school)
        const allScopeEntries = hasSchoolsLoaded
            ? entries.filter((e: any) => includedSchoolIds.has(e.school_id))
            : entries;
        const suspendedScopeEntries = allScopeEntries.filter((e: any) => e.is_suspended === true);
        let scopeEntries = allScopeEntries.filter((e: any) => !e.is_suspended);
        const suspendedScopeProcesses = (processes || []).filter(
            (p: any) => p.is_suspended === true && (!hasSchoolsLoaded || includedSchoolIds.has(p.school_id))
        );
        let scopeReprog = hasSchoolsLoaded
            ? reprogrammed.filter((r: any) => includedSchoolIds.has(r.school_id))
            : reprogrammed;
        const scopeUploads = hasSchoolsLoaded
            ? (uploads || []).filter((u: any) => includedSchoolIds.has(u.school_id))
            : (uploads || []);

        let filteredEntries = scopeEntries;
        let filteredReprog = scopeReprog;

        if (filters.schoolId) {
            filteredEntries = filteredEntries.filter((e: any) => e.school_id === filters.schoolId);
            filteredReprog = filteredReprog.filter((r: any) => r.school_id === filters.schoolId);
        }
        if (filters.program) {
            filteredEntries = filteredEntries.filter((e: any) => e.program_id === filters.program);
            filteredReprog = filteredReprog.filter((r: any) => r.program_id === filters.program);
        }
        if (filters.rubric) {
            if (filters.rubric === 'none') {
                filteredEntries = filteredEntries.filter((e: any) => !e.rubric_id);
                filteredReprog = filteredReprog.filter((r: any) => !r.rubric_id);
            } else {
                filteredEntries = filteredEntries.filter((e: any) => e.rubric_id === filters.rubric);
                filteredReprog = filteredReprog.filter((r: any) => r.rubric_id === filters.rubric);
            }
        }
        if (filters.nature) {
            filteredEntries = filteredEntries.filter((e: any) => e.nature === filters.nature);
            filteredReprog = filteredReprog.filter((r: any) => r.nature === filters.nature);
        }
        if (filters.supplier) {
            filteredEntries = filteredEntries.filter((e: any) => e.supplier_id === filters.supplier);
        }

        // Available years derived from scope entries (for quick period selector)
        const yearSet = new Set<number>([new Date().getFullYear()]);
        scopeEntries.forEach((e: any) => {
            if (!e.date) return;
            const y = new Date(e.date).getUTCFullYear();
            if (!Number.isNaN(y) && y > 2000 && y < 2100) yearSet.add(y);
        });
        const availableYears = Array.from(yearSet).sort((a, b) => b - a);

        if (filters.period) {
            const { startDate, endDate } = resolvePeriodDateRange(filters.period);
            if (startDate) {
                filteredEntries = filteredEntries.filter((e: any) => String(e.date || '').slice(0, 10) >= startDate);
            }
            if (endDate) {
                filteredEntries = filteredEntries.filter((e: any) => String(e.date || '').slice(0, 10) <= endDate);
            }
        }

        // 2. Calculate Stats
        const reprogrammedVal = filteredReprog.reduce((acc: number, curr: any) => acc + Number(curr.value || 0), 0);
        const stats = calculateFinancialStats(filteredEntries, reprogrammedVal);

        const monthsMap: Record<string, { year: number; month: number; shortMonth: string; receita: number; despesa: number }> = {};
        const natureMap: Record<string, number> = {};
        const programMap: Record<string, { id: string; name: string; repasses: number; reprogramado: number; despesa: number }> = {};

        const getProgramBucket = (programId?: string | null) => {
            const id = programId || 'sem-programa';
            if (!programMap[id]) {
                const name = auxData.programs.find((p: any) => p.id === id)?.name || 'Sem Programa';
                programMap[id] = { id, name, repasses: 0, reprogramado: 0, despesa: 0 };
            }
            return programMap[id]!;
        };

        filteredReprog.forEach((r: any) => {
            const bucket = getProgramBucket(r.program_id);
            bucket.reprogramado += Number(r.value || 0);
        });

        const distinctYears = new Set<number>();
        filteredEntries.forEach((e: any) => {
            const val = Number(e.value) || 0;
            const absVal = Math.abs(val);

            // Charts Data - Flow
            const dateObj = new Date(e.date);
            const year = dateObj.getUTCFullYear();
            const month = dateObj.getUTCMonth();
            if (!Number.isNaN(year) && !Number.isNaN(month)) {
                distinctYears.add(year);
                const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
                const shortMonth = dateObj
                    .toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' })
                    .replace('.', '');

                if (!monthsMap[monthKey]) {
                    monthsMap[monthKey] = { year, month, shortMonth, receita: 0, despesa: 0 };
                }
                if (e.type === 'Entrada') monthsMap[monthKey].receita += absVal;
                else monthsMap[monthKey].despesa += absVal;
            }

            // Charts Data - Pie (Expense distribution by Nature)
            if (e.type === 'Saída' && e.nature) {
                natureMap[e.nature] = (natureMap[e.nature] || 0) + absVal;
            }

            // Program summary breakdown
            const bucket = getProgramBucket(e.program_id);
            if (e.type === 'Entrada') bucket.repasses += absVal;
            else bucket.despesa += absVal;
        });

        // 3. Final Formats
        const showYearSuffix = distinctYears.size > 1;
        const sortedMonthEntries = Object.entries(monthsMap).sort(([k1], [k2]) => k1.localeCompare(k2));

        let accBal = stats.reprogramado;
        const flowData = sortedMonthEntries.map(([monthKey, m]) => {
            accBal = Number((accBal + (m.receita - m.despesa)).toFixed(2));
            return {
                monthKey,
                year: m.year,
                name: showYearSuffix ? `${m.shortMonth}/${String(m.year).slice(-2)}` : m.shortMonth,
                receita: Number(m.receita.toFixed(2)),
                despesa: Number(m.despesa.toFixed(2)),
                saldoAcumulado: accBal
            };
        });

        const pieData = Object.entries(natureMap)
            .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
            .sort((a, b) => b.value - a.value);

        const programSummary: ProgramSummaryItem[] = Object.values(programMap)
            .map((p) => {
                const available = p.repasses + p.reprogramado;
                const saldo = Number((available - p.despesa).toFixed(2));
                const executionPct = available > 0 ? Math.round((p.despesa / available) * 100) : (p.despesa > 0 ? 100 : 0);
                return {
                    id: p.id,
                    name: p.name,
                    repasses: Number(p.repasses.toFixed(2)),
                    reprogramado: Number(p.reprogramado.toFixed(2)),
                    despesa: Number(p.despesa.toFixed(2)),
                    saldo,
                    executionPct,
                };
            })
            .filter((p) => p.repasses > 0 || p.reprogramado > 0 || p.despesa > 0)
            .sort((a, b) => b.despesa - a.despesa);

        const expensePrograms = programSummary.filter((p) => p.despesa > 0);
        const topPrograms = expensePrograms.slice(0, 5);
        const othersExpense = expensePrograms.slice(5).reduce((sum, p) => sum + p.despesa, 0);
        const pieByProgram = [
            ...topPrograms.map((p) => ({ name: p.name, value: p.despesa })),
            ...(othersExpense > 0 ? [{ name: 'Outros Programas', value: Number(othersExpense.toFixed(2)) }] : []),
        ];

        // 4. Alerts Generation
        const alerts: any[] = [];
        const today = new Date();

        // Alert: Pending Users
        if (user.role === UserRole.ADMIN && pendingUsersCount > 0) {
            alerts.push({
                id: 'pending-users-alert',
                title: 'Usuários Aguardando Aprovação',
                description: `Existem ${pendingUsersCount} usuários que ainda não foram vinculados a uma escola ou estão desativados.`,
                severity: 'Médio',
                category: 'Sistema',
                schoolId: 'global',
                schoolName: 'Sistema',
                timestamp: today.toISOString()
            });
        }

        // Alert: Suspended Entries (excluded from calculations, highlighted for ADM review)
        suspendedScopeEntries.forEach((e: any) => {
            const schName = auxData.schools.find((s: any) => s.id === e.school_id)?.name || 'Escola';
            const valStr = Math.abs(Number(e.value || 0)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
            const dateStr = e.date ? new Date(String(e.date).slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR') : '';
            const who = e.suspended_by_name ? ` por ${e.suspended_by_name}` : '';
            const reason = e.suspension_reason ? ` • Motivo: ${e.suspension_reason}` : '';
            alerts.push({
                id: `suspended-entry-${e.id}`,
                title: 'Lançamento Suspenso',
                description: `${e.description || 'Lançamento'} (${valStr}${dateStr ? ` • ${dateStr}` : ''}) suspenso${who}${reason}. Não entra nos cálculos até reativação ou exclusão pelo ADM.`,
                severity: 'Crítico',
                category: 'Auditoria',
                schoolId: e.school_id,
                schoolName: schName,
                timestamp: e.suspended_at || today.toISOString()
            });
        });

        // Alert: Suspended Accountability Processes
        suspendedScopeProcesses.forEach((p: any) => {
            const schName = auxData.schools.find((s: any) => s.id === p.school_id)?.name || 'Escola';
            const linkedEntry = entries.find((e: any) => e.id === p.financial_entry_id);
            const label = linkedEntry?.description || p.description || 'Prestação de Contas';
            const who = p.suspended_by_name ? ` por ${p.suspended_by_name}` : '';
            const reason = p.suspension_reason ? ` • Motivo: ${p.suspension_reason}` : '';
            alerts.push({
                id: `suspended-proc-${p.id}`,
                title: 'Prestação de Contas Suspensa',
                description: `${label} suspensa${who}${reason}. Aguardando revisão, reativação ou exclusão definitiva pelo ADM.`,
                severity: 'Crítico',
                category: 'Auditoria',
                schoolId: p.school_id,
                schoolName: schName,
                timestamp: p.suspended_at || today.toISOString()
            });
        });

        // Alert: Old Pending (only past dates > 15 days in active/selected scope)
        const longPending = scopeEntries.filter((e: any) => {
            if (e.status !== TransactionStatus.PENDENTE) return false;
            const diffMs = today.getTime() - new Date(e.date).getTime();
            return diffMs > 15 * 24 * 60 * 60 * 1000;
        });
        if (longPending.length > 0) {
            alerts.push({
                id: 'pending-alert',
                title: 'Pendências Antigas',
                description: `Existem ${longPending.length} lançamentos pendentes há mais de 15 dias.`,
                severity: 'Médio',
                category: 'Financeiro',
                timestamp: today.toISOString()
            });
        }

        // Alert: Missing Accountability (respects unified batch_id rateios and excludes tariffs/taxes/returns/skipped/[SALDO])
        const paidExpenses = scopeEntries.filter((e: any) => {
            if (e.type !== 'Saída') return false;
            if (e.skip_accountability) return false;
            if (String(e.description || '').trim().toUpperCase().startsWith('[SALDO]')) return false;
            if (e.status !== TransactionStatus.PAGO && e.status !== TransactionStatus.CONCILIADO) return false;
            const catNorm = String(e.category || '').trim().toLowerCase();
            if (NON_ACCOUNTABILITY_CATEGORIES.has(catNorm)) return false;
            return true;
        });
        const processedIds = new Set(
            processes.filter((p: any) => !p.is_suspended).map((p: any) => p.financial_entry_id)
        );
        const processedBatchIds = new Set<string>();
        entries.forEach((e: any) => {
            if (e.batch_id && processedIds.has(e.id)) {
                processedBatchIds.add(e.batch_id);
            }
        });
        const seenUnaccountedBatches = new Set<string>();
        const unaccounted = paidExpenses.filter((e: any) => {
            if (processedIds.has(e.id)) return false;
            if (e.batch_id) {
                if (processedBatchIds.has(e.batch_id)) return false;
                if (seenUnaccountedBatches.has(e.batch_id)) return false;
                seenUnaccountedBatches.add(e.batch_id);
            }
            return true;
        });

        if (unaccounted.length > 0) {
            alerts.push({
                id: 'unaccounted-alert',
                title: 'Falta Prestação de Contas',
                description: `${unaccounted.length} pagamentos confirmados (excluindo tarifas/tributos e agrupando rateios) ainda não possuem prestação de contas vinculada.`,
                severity: 'Crítico',
                category: 'Gestão',
                timestamp: today.toISOString()
            });
        }

        // Alert: Low/Negative Balances
        const balances: Record<string, { balance: number, programId: string, schoolId: string, nature: string }> = {};
        scopeReprog.forEach((r: any) => {
            const key = `${r.school_id}_${r.program_id}_${r.nature}`;
            if (!balances[key]) balances[key] = { balance: 0, programId: r.program_id, schoolId: r.school_id, nature: r.nature };
            balances[key].balance += Number(r.value || 0);
        });
        scopeEntries.forEach((e: any) => {
            const key = `${e.school_id}_${e.program_id}_${e.nature}`;
            if (!balances[key]) balances[key] = { balance: 0, programId: e.program_id, schoolId: e.school_id, nature: e.nature };
            balances[key].balance += (e.type === 'Entrada' ? Number(e.value) : -Math.abs(Number(e.value)));
        });

        Object.entries(balances).forEach(([key, data]) => {
            const progName = auxData.programs.find((p: any) => p.id === data.programId)?.name || 'Programa';
            const schName = auxData.schools.find((s: any) => s.id === data.schoolId)?.name || '';
            const val = data.balance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

            if (data.balance < 0) {
                alerts.push({
                    id: `bal-neg-${key}`,
                    title: 'Saldo Negativo Crítico',
                    description: `O programa ${progName} (${data.nature}) em ${schName} está com saldo de ${val}.`,
                    severity: 'Crítico',
                    category: 'Auditoria',
                    schoolId: data.schoolId,
                    schoolName: schName,
                    timestamp: today.toISOString()
                });
            } else if (data.balance > 0 && data.balance < 500) {
                alerts.push({
                    id: `bal-low-${key}`,
                    title: 'Saldo Baixo',
                    description: `Atenção: O programa ${progName} (${data.nature}) em ${schName} possui apenas ${val} restantes.`,
                    severity: 'Atenção',
                    category: 'Financeiro',
                    schoolId: data.schoolId,
                    schoolName: schName,
                    timestamp: today.toISOString()
                });
            }
        });

        // Alert: Missing Bank Statements (Compliance)
        const currentMonth = today.getMonth() + 1;
        const currentYear = today.getFullYear();
        // Check last 3 months
        const periodsToCheck: { month: number; year: number; }[] = [];
        for (let i = 1; i <= 3; i++) {
            let m = currentMonth - i;
            let y = currentYear;
            if (m <= 0) { m += 12; y -= 1; }
            periodsToCheck.push({ month: m, year: y });
        }

        const activeSchools = (filters.schoolId
            ? auxData.schools.filter((s: any) => s.id === filters.schoolId)
            : (user.role === UserRole.ADMIN || user.role === UserRole.OPERADOR
                ? auxData.schools
                : auxData.schools.filter((s: any) => user.assignedSchools?.includes(s.id) || s.id === user.schoolId))
        ).filter((s: any) => !hasSchoolsLoaded || includedSchoolIds.has(s.id));

        activeSchools.forEach((sch: any) => {
            const schAccounts = auxData.bankAccounts.filter((ba: any) => ba.school_id === sch.id);

            schAccounts.forEach(acc => {
                const missingDetails: string[] = [];

                periodsToCheck.forEach(period => {
                    const monthShort = new Date(period.year, period.month - 1)
                        .toLocaleString('pt-BR', { month: 'short' })
                        .replace('.', '');
                    const periodItems: string[] = [];

                    const types = ['Conta Corrente', 'Conta Investimento'];
                    types.forEach(type => {
                        const uploadRecord = (uploads || []).find((u: any) =>
                            u.bank_account_id === acc.id &&
                            u.month === period.month &&
                            u.year === period.year &&
                            u.account_type === type
                        );

                        const isContaCorrente = type === 'Conta Corrente';
                        const missingParts: string[] = [];

                        const isOFXExempt = uploadRecord?.file_url === 'EXEMPT';
                        const isPDFExempt = uploadRecord?.pdf_url === 'EXEMPT';

                        if (uploadRecord?.no_movement) {
                            if (!uploadRecord.pdf_url && !uploadRecord.file_url && !isPDFExempt) {
                                missingParts.push('PDF');
                            }
                        } else {
                            if (!uploadRecord) {
                                missingParts.push(isContaCorrente ? 'OFX/PDF' : 'PDF');
                            } else {
                                if (isContaCorrente && !uploadRecord.file_url && !isOFXExempt) {
                                    missingParts.push('OFX');
                                }
                                if (!uploadRecord.pdf_url && !isPDFExempt) {
                                    missingParts.push('PDF');
                                }
                            }
                        }

                        if (missingParts.length > 0) {
                            const shortType = isContaCorrente ? 'C. Corrente' : 'Invest.';
                            periodItems.push(`${shortType} (${missingParts.join('+')})`);
                        }
                    });

                    if (periodItems.length > 0) {
                        missingDetails.push(`${monthShort}/${period.year}: ${periodItems.join(', ')}`);
                    }
                });

                if (missingDetails.length > 0) {
                    const programName = auxData.programs.find((p: any) => p.id === acc.program_id)?.name || 'Sem Programa Vinculado';
                    const accountLabel = `${acc.agency ? `Ag ${acc.agency} ` : ''}${acc.account_number ? `Cc ${acc.account_number}` : acc.name || ''}`.trim();
                    alerts.push({
                        id: `missing-stmt-${acc.id}`,
                        title: `Extratos Pendentes — ${programName}`,
                        description: `${accountLabel ? `${accountLabel} • ` : ''}${missingDetails.join(' • ')}`,
                        severity: 'Crítico',
                        category: 'Conciliação',
                        schoolId: sch.id,
                        schoolName: sch.name,
                        missingMonthsCount: missingDetails.length,
                        timestamp: today.toISOString()
                    });
                }
            });
        });

        // Alert: Investment Yield Auditor (O Pulo do Gato)
        scopeUploads.filter((u: any) => u.account_type === 'Conta Investimento' && u.reported_revenue > 0).forEach((upload: any) => {
            const sch = auxData.schools.find((s: any) => s.id === upload.school_id);
            const acc = auxData.bankAccounts.find((a: any) => a.id === upload.bank_account_id);

            // Sum revenue entries for this school, account and month
            const monthEntries = scopeEntries.filter((e: any) =>
                e.school_id === upload.school_id &&
                e.bank_account_id === upload.bank_account_id &&
                e.type === 'Entrada' &&
                (e.category === 'Rendimento de Aplicação' || (e.description && e.description.toUpperCase().includes('RENDIMENTO'))) &&
                new Date(e.date).getUTCMonth() + 1 === upload.month &&
                new Date(e.date).getUTCFullYear() === upload.year
            );

            const netReported = Number(upload.reported_revenue) - Number(upload.reported_taxes || 0);
            const totalSystemRevenue = monthEntries.reduce((acc: number, curr: any) => acc + Number(curr.value), 0);
            const diff = Math.abs(totalSystemRevenue - netReported);

            if (diff > 0.05) { // More than 5 cents tolerance
                const monthName = new Date(upload.year, upload.month - 1).toLocaleString('pt-BR', { month: 'long' });
                const programName = auxData.programs.find((p: any) => p.id === acc?.program_id)?.name || 'N/A';
                
                alerts.push({
                    id: `yield-divergence-${upload.id}`,
                    title: 'Divergência de Rendimento',
                    description: `Divergência detectada no programa ${programName} (Conta: ${acc?.name || 'N/A'}). A escola ${sch?.name || 'Escola'} informou R$ ${netReported.toFixed(2)} líquido (R$ ${Number(upload.reported_revenue).toFixed(2)} bruto - R$ ${Number(upload.reported_taxes || 0).toFixed(2)} impostos) no extrato de ${monthName}, mas o sistema possui apenas R$ ${totalSystemRevenue.toFixed(2)} lançados.`,
                    severity: 'Crítico',
                    category: 'Auditoria',
                    schoolId: upload.school_id,
                    schoolName: sch?.name || '',
                    timestamp: today.toISOString()
                });
            }
        });

        // Alert: Conciliation Divergence (only past dates > 7 days, ignoring pending, reversed & PNAE which has no bank statements)
        const pnaeProgramIds = new Set(
            (auxData.programs || [])
                .filter((p: any) => String(p.name || '').toUpperCase().includes('PNAE'))
                .map((p: any) => p.id)
        );
        const unreconciledOld = scopeEntries.filter((e: any) => {
            if (e.is_reconciled) return false;
            if (e.program_id && pnaeProgramIds.has(e.program_id)) return false;
            if (e.status === TransactionStatus.PENDENTE) return false;
            if (String(e.status || '').toLowerCase().includes('estornado')) return false;
            const diffMs = today.getTime() - new Date(e.date).getTime();
            return diffMs > 7 * 24 * 60 * 60 * 1000;
        });

        if (unreconciledOld.length > 0) {
            alerts.push({
                id: 'conciliation-divergence',
                title: 'Divergência na Conciliação',
                description: `Existem ${unreconciledOld.length} lançamentos confirmados há mais de 7 dias sem conciliação bancária.`,
                severity: 'Crítico',
                category: 'Conciliação',
                timestamp: today.toISOString()
            });
        }

        return {
            stats,
            flowData,
            pieData,
            pieByProgram,
            programSummary,
            availableYears,
            alerts
        };
    }, [rawData, filters, auxData, user.role, pendingUsersCount]);

    // -- MUTATIONS --
    const broadcastMutation = useMutation({
        mutationFn: async () => {
            if (!broadcastForm.title || !broadcastForm.message) throw new Error('Preencha título e mensagem');

            let query = supabase.from('users').select('id');
            if (broadcastForm.targetRole !== 'Todos') {
                query = query.eq('role', broadcastForm.targetRole);
            }
            const { data: targetUsers, error: fetchError } = await query;
            if (fetchError) throw fetchError;

            if (!targetUsers || targetUsers.length === 0) return;

            const notifications = targetUsers.map(u => ({
                user_id: u.id,
                title: `📢 COMUNICADO: ${broadcastForm.title}`,
                message: broadcastForm.message,
                type: 'info',
                is_read: false
            }));

            const { error } = await supabase.from('notifications').insert(notifications);
            if (error) throw error;
        },
        onSuccess: () => {
            addToast('Comunicado enviado com sucesso!', 'success');
            setShowBroadcast(false);
            setBroadcastForm({ title: '', message: '', targetRole: 'Todos' });
        },
        onError: (e: any) => addToast(e.message, 'error')
    });

    return {
        // Data
        isLoading,
        auxData,
        ...dashboardStats,

        // State & Setters
        filters, setFilters,
        showBroadcast, setShowBroadcast,
        selectedAlert, setSelectedAlert,
        broadcastForm, setBroadcastForm,

        // Actions
        refresh: () => queryClient.invalidateQueries({ queryKey: ['dashboard_data'] }),
        sendBroadcast: broadcastMutation.mutate,
        isSendingBroadcast: broadcastMutation.isPending
    };
};
