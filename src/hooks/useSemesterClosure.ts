import { useMemo } from 'react';
import { supabase, fetchAllRows } from '../lib/supabaseClient';
import { User, UserRole, SemesterClosure } from '../types';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import {
    calculateClosureLines,
    computeClosureValidations,
    deriveLinePreviousBalance,
    getNextSemesterLabel,
    getPrevSemesterLabel,
    getSemesterDates,
    getSemesterLabel,
    summarizeClosureLines,
} from '../lib/semesterClosureUtils';
import { DEFAULT_CLOSURE_DOC_CONFIG, ClosureDocGlobalConfig } from '../components/settings/ClosureDocConfigSection';
import { ProgramClosureDocExtras } from '../lib/closure';

interface UseSemesterClosureProps {
    user: User;
    schoolId: string;
    year: number;
    semesterNumber: 1 | 2;
}

export const useSemesterClosure = ({ user, schoolId, year, semesterNumber }: UseSemesterClosureProps) => {
    const { addToast } = useToast();
    const { confirm } = useConfirm();
    const queryClient = useQueryClient();

    const semesterLabel = getSemesterLabel(year, semesterNumber);
    const prevSemesterLabel = getPrevSemesterLabel(year, semesterNumber);
    const nextSemesterLabel = getNextSemesterLabel(year, semesterNumber);
    const { start: dateStart, end: dateEnd } = getSemesterDates(year, semesterNumber);

    // Aux data (includes official school fields, suppliers, and global SEDUC settings for official PDFs)
    const { data: auxData = { schools: [], programs: [], rubrics: [], bankAccounts: [], suppliers: [], globalDocConfig: DEFAULT_CLOSURE_DOC_CONFIG } } = useQuery({
        queryKey: ['closure_aux'],
        queryFn: async () => {
            const [s, p, r, ba, sup, cfg] = await Promise.all([
                supabase.from('schools').select('id, name, inep, cnpj, conselho_escolar, address, city, uf, director, gee, fiscal_council, active, status').order('name'),
                supabase.from('programs').select('id, name').order('name'),
                supabase.from('rubrics').select('id, name, program_id').order('name'),
                supabase.from('bank_accounts').select('id, name, bank_name, agency, account_number, school_id, program_id').order('name'),
                supabase.from('suppliers').select('id, name, cnpj').order('name'),
                supabase.from('system_settings').select('value').eq('key', 'closure_doc_config').maybeSingle()
            ]);
            const mergedConfig: ClosureDocGlobalConfig =
                cfg.data?.value && typeof cfg.data.value === 'object'
                    ? { ...DEFAULT_CLOSURE_DOC_CONFIG, ...(cfg.data.value as any) }
                    : DEFAULT_CLOSURE_DOC_CONFIG;
            return {
                schools: s.data || [],
                programs: p.data || [],
                rubrics: r.data || [],
                bankAccounts: ba.data || [],
                suppliers: sup.data || [],
                globalDocConfig: mergedConfig,
            };
        },
        staleTime: 1000 * 60 * 10
    });

    // Existing closure for this school + semester
    const { data: existingClosure, isLoading: loadingClosure } = useQuery({
        queryKey: ['semester_closure', schoolId, semesterLabel],
        queryFn: async () => {
            if (!schoolId) return null;
            const { data, error } = await supabase
                .from('semester_closures')
                .select(`
                    *,
                    schools(name, inep, cnpj, conselho_escolar),
                    users(name),
                    semester_closure_lines(*,
                        programs(name),
                        rubrics(name),
                        bank_accounts(name, bank_name, agency, account_number)
                    ),
                    semester_closure_documents(*)
                `)
                .eq('school_id', schoolId)
                .eq('semester', semesterLabel)
                .maybeSingle();
            if (error) throw error;
            return data as SemesterClosure | null;
        },
        enabled: !!schoolId
    });

    const isClosed = existingClosure?.status === 'Concluído';

    // All closures for history (for selected school or all accessible)
    const { data: closureHistory = [], isLoading: loadingHistory } = useQuery({
        queryKey: ['closure_history', schoolId],
        queryFn: async () => {
            let query = supabase
                .from('semester_closures')
                .select('*, schools(name), users(name)')
                .order('year', { ascending: false })
                .order('semester_number', { ascending: false });
            if (schoolId) query = query.eq('school_id', schoolId);
            const { data, error } = await query;
            if (error) throw error;
            return data || [];
        }
    });

    // Calculate live balances + fetch data for validations (runs whenever NOT officially Concluído, including Reaberto!)
    const { data: calcBundle, isLoading: isCalculating } = useQuery({
        queryKey: ['closure_calc', schoolId, semesterLabel, isClosed],
        queryFn: async () => {
            if (!schoolId) {
                return {
                    lines: [],
                    openingBalanceSource: 'calculated' as const,
                    prevClosureCompleted: false,
                    semesterEntries: [],
                    allSchoolEntries: [],
                    processes: [],
                    uploads: [],
                };
            }

            const [allEntries, allReprogs, prevClosureRes, processes, uploads] = await Promise.all([
                fetchAllRows((from, to) =>
                    supabase
                        .from('financial_entries')
                        .select('id, batch_id, program_id, rubric_id, bank_account_id, supplier_id, nature, type, value, date, invoice_date, payment_date, document_number, auth_number, status, category, description, is_reconciled, skip_accountability, is_suspended')
                        .eq('school_id', schoolId)
                        .neq('is_suspended', true)
                        .lte('date', dateEnd)
                        .order('date', { ascending: true })
                        .order('id', { ascending: true })
                        .range(from, to)
                ),
                fetchAllRows((from, to) =>
                    supabase
                        .from('reprogrammed_balances')
                        .select('program_id, rubric_id, nature, period, value')
                        .eq('school_id', schoolId)
                        .order('id', { ascending: true })
                        .range(from, to)
                ),
                supabase
                    .from('semester_closures')
                    .select('id, status')
                    .eq('school_id', schoolId)
                    .eq('semester', prevSemesterLabel)
                    .maybeSingle(),
                fetchAllRows((from, to) =>
                    supabase
                        .from('accountability_processes')
                        .select('id, status, financial_entry_id, is_chamada_publica, is_suspended')
                        .eq('school_id', schoolId)
                        .neq('is_suspended', true)
                        .order('id', { ascending: true })
                        .range(from, to)
                ),
                fetchAllRows((from, to) =>
                    supabase
                        .from('bank_statement_uploads')
                        .select('id, bank_account_id, month, year, account_type, file_url, pdf_url, no_movement')
                        .eq('school_id', schoolId)
                        .eq('year', year)
                        .order('id', { ascending: true })
                        .range(from, to)
                ),
            ]);

            if (prevClosureRes.error) throw prevClosureRes.error;
            const prevClosureCompleted = prevClosureRes.data?.status === 'Concluído';

            const schoolBankAccounts = auxData.bankAccounts.filter((ba: any) => ba.school_id === schoolId);
            const { lines, openingBalanceSource } = calculateClosureLines({
                allSchoolEntries: allEntries as any[],
                allSchoolReprogs: allReprogs as any[],
                bankAccounts: schoolBankAccounts,
                year,
                semesterNumber,
                prevClosureCompleted,
            });

            const semesterEntries = (allEntries as any[]).filter((e) => {
                const d = String(e.date || '').slice(0, 10);
                return d >= dateStart && d <= dateEnd;
            });

            return {
                lines,
                openingBalanceSource,
                prevClosureCompleted,
                semesterEntries,
                allSchoolEntries: allEntries as any[],
                processes: processes as any[],
                uploads: uploads as any[],
            };
        },
        enabled: !!schoolId,
    });

    const calculatedLines = calcBundle?.lines || [];
    const openingBalanceSource = calcBundle?.openingBalanceSource || 'calculated';
    const prevClosureCompleted = Boolean(calcBundle?.prevClosureCompleted);
    const semesterEntries = calcBundle?.semesterEntries || [];

    const { chamadaPublicaEntryIds, chamadaPublicaBatchIds } = useMemo(() => {
        const entryIds = new Set<string>();
        const batchIds = new Set<string>();
        const processes = calcBundle?.processes || [];
        const allEntries = calcBundle?.allSchoolEntries || [];
        processes.forEach((p: any) => {
            if (p.is_chamada_publica && p.financial_entry_id) {
                entryIds.add(p.financial_entry_id);
            }
        });
        allEntries.forEach((e: any) => {
            if (e.batch_id && entryIds.has(e.id)) {
                batchIds.add(e.batch_id);
            }
        });
        return { chamadaPublicaEntryIds: entryIds, chamadaPublicaBatchIds: batchIds };
    }, [calcBundle]);

    const programDocExtrasMap: Record<string, ProgramClosureDocExtras> = useMemo(() => {
        const snap = (existingClosure as any)?.summary_snapshot;
        return (snap && typeof snap === 'object' && snap.programDocs) ? snap.programDocs : {};
    }, [existingClosure]);

    const saveProgramDocExtrasMutation = useMutation({
        mutationFn: async ({ programId, extras }: { programId: string; extras: ProgramClosureDocExtras }) => {
            if (!schoolId) throw new Error('Escola não selecionada');
            const prevSnap = (existingClosure as any)?.summary_snapshot || {};
            const nextSnap = {
                ...prevSnap,
                programDocs: {
                    ...(prevSnap.programDocs || {}),
                    [programId]: extras,
                },
            };

            if (existingClosure?.id) {
                const { error } = await supabase
                    .from('semester_closures')
                    .update({
                        summary_snapshot: nextSnap,
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', existingClosure.id);
                if (error) throw error;
            } else {
                const { error } = await supabase
                    .from('semester_closures')
                    .insert({
                        school_id: schoolId,
                        semester: semesterLabel,
                        year,
                        semester_number: semesterNumber,
                        status: 'Em Andamento',
                        summary_snapshot: nextSnap,
                    });
                if (error) throw error;
            }
        },
        onSuccess: () => {
            addToast('Dados complementares dos documentos salvos!', 'success');
            queryClient.invalidateQueries({ queryKey: ['semester_closure', schoolId, semesterLabel] });
            queryClient.invalidateQueries({ queryKey: ['closure_history'] });
        },
        onError: (err: any) => {
            addToast(`Erro ao salvar dados complementares: ${err.message}`, 'error');
        },
    });

    // Active display lines (saved lines when Concluído with derived previous_balance; live calculated lines when open/Reaberto)
    const activeLines = useMemo(() => {
        if (isClosed && existingClosure?.semester_closure_lines && existingClosure.semester_closure_lines.length > 0) {
            return existingClosure.semester_closure_lines.map((l: any) => ({
                ...l,
                previous_balance: deriveLinePreviousBalance(l),
            }));
        }
        return calculatedLines;
    }, [isClosed, existingClosure, calculatedLines]);

    const summaryStats = useMemo(() => summarizeClosureLines(activeLines), [activeLines]);

    const pnaeProgramIds = useMemo(
        () =>
            new Set(
                (auxData.programs || [])
                    .filter((p: any) => String(p.name || '').toUpperCase().includes('PNAE'))
                    .map((p: any) => p.id)
            ),
        [auxData.programs]
    );

    const validationChecks = useMemo(() => {
        if (!calcBundle) {
            return {
                allReconciled: false,
                allAccountable: false,
                allStatements: false,
                pendingCount: 0,
                totalEntries: 0,
                reconciledCount: 0,
                exitEntries: 0,
                unaccountedCount: 0,
                missingMonths: [],
                unreconciledItems: [],
                unaccountedItems: [],
                pendingItems: [],
                blockingReasons: ['Carregando validações do período...'],
                canExecuteClosure: false,
            };
        }

        return computeClosureValidations({
            semesterEntries: calcBundle.semesterEntries,
            allSchoolEntriesForBatches: calcBundle.allSchoolEntries,
            processes: calcBundle.processes,
            uploads: calcBundle.uploads,
            year,
            semesterNumber,
            negativeLinesCount: summaryStats.negativeLinesCount,
            hasLines: activeLines.length > 0,
            nonReconcilableProgramIds: pnaeProgramIds,
        });
    }, [calcBundle, year, semesterNumber, summaryStats.negativeLinesCount, activeLines.length, pnaeProgramIds]);

    // Execute closure (strictly blocked for non-admins; ADM may force-close with mandatory justification & audit log)
    const executeClosureMutation = useMutation({
        mutationFn: async (options?: { adminOverride?: boolean; overrideReason?: string }) => {
            if (!schoolId) throw new Error('Escola não selecionada');
            if (activeLines.length === 0) {
                throw new Error('Nenhum saldo ou movimentação encontrada para o período.');
            }

            const isAdminOverride = Boolean(options?.adminOverride) && !validationChecks.canExecuteClosure;
            const trimmedReason = String(options?.overrideReason || '').trim();

            if (!validationChecks.canExecuteClosure) {
                if (!isAdminOverride || user.role !== UserRole.ADMIN) {
                    throw new Error(
                        `Não é possível encerrar o semestre com pendências críticas:\n• ${validationChecks.blockingReasons.join('\n• ')}`
                    );
                }
                if (trimmedReason.length < 10) {
                    throw new Error('Informe uma justificativa de pelo menos 10 caracteres para o encerramento excepcional.');
                }
            }

            if (!isAdminOverride) {
                const confirmed = await confirm({
                    title: 'Executar Fechamento Semestral',
                    message: `Confirma o encerramento oficial do semestre ${semesterLabel} para esta escola?\n\nIsso irá:\n• Travar todos os lançamentos do período (${dateStart} a ${dateEnd})\n• Reprogramar ${summaryStats.totalToReprogram.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} para ${nextSemesterLabel}\n\nEsta ação poderá ser revertida apenas por um Administrador.`,
                    isDestructive: true
                });
                if (!confirmed) throw new Error('CANCELLED');
            }

            const snapshotPayload = {
                ...((existingClosure as any)?.summary_snapshot || {}),
                stats: summaryStats,
                validation: {
                    totalEntries: validationChecks.totalEntries,
                    reconciledCount: validationChecks.reconciledCount,
                    exitEntries: validationChecks.exitEntries,
                    unaccountedCount: validationChecks.unaccountedCount,
                    pendingCount: validationChecks.pendingCount,
                    missingMonths: validationChecks.missingMonths,
                    negativeLinesCount: summaryStats.negativeLinesCount,
                },
                openingBalanceSource,
                admin_override: isAdminOverride,
                override_reason: isAdminOverride ? trimmedReason : null,
                override_by: isAdminOverride ? user.name : null,
                override_at: isAdminOverride ? new Date().toISOString() : null,
                ignored_blocking_reasons: isAdminOverride ? [...validationChecks.blockingReasons] : [],
            };

            // 1. Create or update closure record
            let closure: any;
            if (existingClosure?.id) {
                const { data, error } = await supabase
                    .from('semester_closures')
                    .update({
                        status: 'Concluído',
                        executed_by: user.id,
                        executed_at: new Date().toISOString(),
                        summary_snapshot: snapshotPayload,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', existingClosure.id)
                    .select()
                    .single();
                if (error) throw error;
                closure = data;

                // Clean any leftover lines from previous attempt
                await supabase
                    .from('semester_closure_lines')
                    .delete()
                    .eq('closure_id', closure.id);
            } else {
                const { data, error } = await supabase
                    .from('semester_closures')
                    .insert({
                        school_id: schoolId,
                        semester: semesterLabel,
                        year,
                        semester_number: semesterNumber,
                        status: 'Concluído',
                        executed_by: user.id,
                        executed_at: new Date().toISOString(),
                        summary_snapshot: snapshotPayload,
                    })
                    .select()
                    .single();
                if (error) throw error;
                closure = data;
            }

            // 2. Insert closure lines
            const lineInserts = calculatedLines.map((line) => ({
                closure_id: closure.id,
                program_id: line.program_id,
                rubric_id: line.rubric_id || null,
                bank_account_id: line.bank_account_id || null,
                nature: line.nature,
                total_income: line.total_income,
                total_expense: line.total_expense,
                balance: line.balance,
                reprogrammed_value: line.reprogrammed_value
            }));

            if (lineInserts.length > 0) {
                const { error: linesErr } = await supabase
                    .from('semester_closure_lines')
                    .insert(lineInserts);
                if (linesErr) throw linesErr;
            }

            // 3. Lock entries for the period
            const { error: lockErr } = await supabase
                .from('financial_entries')
                .update({ is_locked: true, locked_by_closure_id: closure.id })
                .eq('school_id', schoolId)
                .gte('date', dateStart)
                .lte('date', dateEnd);
            if (lockErr) throw lockErr;

            // 4. Replace reprogrammed balances cleanly for the next semester
            await supabase
                .from('reprogrammed_balances')
                .delete()
                .eq('school_id', schoolId)
                .eq('period', nextSemesterLabel);

            const reprogInserts = calculatedLines
                .filter((line) => line.reprogrammed_value > 0)
                .map((line) => ({
                    school_id: schoolId,
                    program_id: line.program_id,
                    rubric_id: line.rubric_id || null,
                    nature: line.nature,
                    period: nextSemesterLabel,
                    value: line.reprogrammed_value
                }));

            if (reprogInserts.length > 0) {
                const { error: reprogErr } = await supabase
                    .from('reprogrammed_balances')
                    .insert(reprogInserts);
                if (reprogErr) throw reprogErr;
            }

            if (isAdminOverride) {
                try {
                    const schoolLabel = auxData.schools.find((s: any) => s.id === schoolId)?.name || schoolId;
                    await supabase.from('audit_logs').insert({
                        user_name: user.name,
                        action: 'ADMIN_OVERRIDE_CLOSURE',
                        details: `ADMIN OVERRIDE: Fechamento ${semesterLabel} (${schoolLabel}) encerrado com pendências. Justificativa: "${trimmedReason}". Pendências ignoradas: ${validationChecks.blockingReasons.join('; ')}`,
                    });
                } catch (logErr) {
                    console.error('Failed to record admin override audit log:', logErr);
                }
            }

            return { closure, isAdminOverride };
        },
        onSuccess: (result: any) => {
            if (result?.isAdminOverride) {
                addToast('Semestre encerrado com pendências (Exceção ADM registrada em auditoria).', 'warning');
            } else {
                addToast('Fechamento semestral executado com sucesso!', 'success');
            }
            queryClient.invalidateQueries({ queryKey: ['semester_closure'] });
            queryClient.invalidateQueries({ queryKey: ['closure_history'] });
            queryClient.invalidateQueries({ queryKey: ['closure_calc'] });
            queryClient.invalidateQueries({ queryKey: ['reprogrammed_balances'] });
            queryClient.invalidateQueries({ queryKey: ['financial_entries'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard_data'] });
        },
        onError: (err: any) => {
            if (err.message === 'CANCELLED') return;
            addToast('Erro ao executar fechamento: ' + err.message, 'error');
        }
    });

    // Reopen closure
    const reopenClosureMutation = useMutation({
        mutationFn: async () => {
            if (!existingClosure) throw new Error('Nenhum fechamento encontrado');
            if (user.role !== UserRole.ADMIN) throw new Error('Apenas Administradores podem reabrir períodos');

            const confirmed = await confirm({
                title: 'Reabrir Período Encerrado',
                message: `Tem certeza que deseja reabrir o semestre ${semesterLabel}?\n\nIsso irá:\n• Desbloquear todos os lançamentos do período\n• Remover os saldos reprogramados gerados para ${nextSemesterLabel}\n\nVocê poderá ajustar os lançamentos e executar o fechamento novamente.`,
                isDestructive: true
            });
            if (!confirmed) throw new Error('CANCELLED');

            const closureId = existingClosure.id;

            // 1. Unlock entries
            await supabase
                .from('financial_entries')
                .update({ is_locked: false, locked_by_closure_id: null })
                .eq('locked_by_closure_id', closureId);

            // 2. Remove reprogrammed balances generated for the next semester
            await supabase
                .from('reprogrammed_balances')
                .delete()
                .eq('school_id', schoolId)
                .eq('period', nextSemesterLabel);

            // 3. Delete closure lines
            await supabase
                .from('semester_closure_lines')
                .delete()
                .eq('closure_id', closureId);

            // 4. Update closure status
            const { error } = await supabase
                .from('semester_closures')
                .update({ status: 'Reaberto', updated_at: new Date().toISOString() })
                .eq('id', closureId);
            if (error) throw error;
        },
        onSuccess: () => {
            addToast('Período reaberto com sucesso!', 'success');
            queryClient.invalidateQueries({ queryKey: ['semester_closure'] });
            queryClient.invalidateQueries({ queryKey: ['closure_history'] });
            queryClient.invalidateQueries({ queryKey: ['closure_calc'] });
            queryClient.invalidateQueries({ queryKey: ['reprogrammed_balances'] });
            queryClient.invalidateQueries({ queryKey: ['financial_entries'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard_data'] });
        },
        onError: (err: any) => {
            if (err.message === 'CANCELLED') return;
            addToast('Erro ao reabrir período: ' + err.message, 'error');
        }
    });

    return {
        // Data
        existingClosure,
        calculatedLines,
        activeLines,
        semesterEntries,
        chamadaPublicaEntryIds,
        chamadaPublicaBatchIds,
        programDocExtrasMap,
        closureHistory,
        summaryStats,
        validationChecks,
        auxData,
        semesterLabel,
        prevSemesterLabel,
        nextSemesterLabel,
        openingBalanceSource,
        prevClosureCompleted,
        dateStart,
        dateEnd,

        // Loading
        loadingClosure,
        loadingHistory,
        isCalculating,
        isExecuting: executeClosureMutation.isPending,
        isReopening: reopenClosureMutation.isPending,
        isSavingDocExtras: saveProgramDocExtrasMutation.isPending,

        // Actions
        executeClosure: (options?: { adminOverride?: boolean; overrideReason?: string }) =>
            executeClosureMutation.mutateAsync(options),
        reopenClosure: () => reopenClosureMutation.mutate(),
        saveProgramDocExtras: (programId: string, extras: ProgramClosureDocExtras) =>
            saveProgramDocExtrasMutation.mutateAsync({ programId, extras }),

        // Helpers
        getSemesterDates,
        getSemesterLabel
    };
};
