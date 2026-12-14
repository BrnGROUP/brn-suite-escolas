import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, UserRole } from '../types';
import { useAccessibleSchools } from '../hooks/usePermissions';
import {
    filterSchoolsByStatus,
    getSchoolStatus,
    SCHOOL_STATUS_FILTER_OPTIONS,
    SchoolStatusFilter
} from '../lib/schoolStatus';
import { useSemesterClosure } from '../hooks/useSemesterClosure';
import { formatCurrency } from '../lib/printUtils';
import { deriveLinePreviousBalance, deriveLineToReprogram } from '../lib/semesterClosureUtils';
import {
    generateDemonstrativoHTML,
    generateConciliacaoConsolidadaHTML,
    printClosureDocument
} from '../lib/closureDocuments';
import ProgramDocumentsPanel from '../components/closure/ProgramDocumentsPanel';
import AdminOverrideClosureModal from '../components/closure/AdminOverrideClosureModal';

const currentYear = new Date().getFullYear();
const currentSemester = new Date().getMonth() < 6 ? 1 : 2;
const MONTH_NAMES_SHORT = ['', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

type ActiveValidationDrawer = 'reconciled' | 'accountable' | 'pending' | null;

const SemesterClosure: React.FC<{ user: User }> = ({ user }) => {
    const navigate = useNavigate();
    const [schoolStatusFilter, setSchoolStatusFilter] = useState<SchoolStatusFilter>('ativa');
    const [selectedSchoolId, setSelectedSchoolId] = useState(user.schoolId || '');
    const [year, setYear] = useState(currentYear);
    const [semesterNumber, setSemesterNumber] = useState<1 | 2>(currentSemester as 1 | 2);
    const [openValidationDrawer, setOpenValidationDrawer] = useState<ActiveValidationDrawer>(null);
    const [showAdminOverrideModal, setShowAdminOverrideModal] = useState(false);

    const {
        existingClosure,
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
        loadingClosure,
        isCalculating,
        isExecuting,
        isReopening,
        isSavingDocExtras,
        executeClosure,
        reopenClosure,
        saveProgramDocExtras
    } = useSemesterClosure({
        user,
        schoolId: selectedSchoolId,
        year,
        semesterNumber
    });

    const rawAccessibleSchools = useAccessibleSchools(user, auxData.schools as any);
    const accessibleSchools = useMemo(
        () => filterSchoolsByStatus(rawAccessibleSchools, schoolStatusFilter),
        [rawAccessibleSchools, schoolStatusFilter]
    );

    const isClosed = existingClosure?.status === 'Concluído';
    const isReopened = existingClosure?.status === 'Reaberto';
    const selectedSchoolObj = auxData.schools.find((s: any) => s.id === selectedSchoolId);
    const schoolName = selectedSchoolObj?.name || '';

    // Group lines by program for display
    const groupedByProgram = useMemo(() => {
        const map = new Map<string, { name: string; lines: any[] }>();
        activeLines.forEach((l: any) => {
            const prog = auxData.programs.find((p: any) => p.id === l.program_id);
            const name = prog?.name || l.programs?.name || 'Programa não identificado';
            if (!map.has(l.program_id)) map.set(l.program_id, { name, lines: [] });
            map.get(l.program_id)!.lines.push(l);
        });
        return Array.from(map.entries());
    }, [activeLines, auxData.programs]);

    const buildDocData = () => ({
        schoolName,
        schoolCouncil: selectedSchoolObj?.conselho_escolar || '',
        schoolCnpj: selectedSchoolObj?.cnpj || '',
        schoolInep: selectedSchoolObj?.inep || '',
        semester: semesterLabel,
        year,
        semesterNumber,
        dateStart,
        dateEnd,
        lines: activeLines,
        stats: summaryStats,
        programs: auxData.programs,
        rubrics: auxData.rubrics,
        bankAccounts: auxData.bankAccounts
    });

    const handlePrintDemonstrativo = () => {
        const html = generateDemonstrativoHTML(buildDocData());
        printClosureDocument(html, `Demonstrativo_${semesterLabel}_${schoolName}`);
    };

    const handlePrintConciliacao = () => {
        const html = generateConciliacaoConsolidadaHTML(buildDocData());
        printClosureDocument(html, `Conciliacao_${semesterLabel}_${schoolName}`);
    };

    const handleOpenHistoryItem = (h: any) => {
        if (h.school_id) {
            const sch = auxData.schools.find((s: any) => s.id === h.school_id);
            if (sch) {
                const st = getSchoolStatus(sch);
                if (st !== 'ativa') setSchoolStatusFilter('todas');
            }
            setSelectedSchoolId(h.school_id);
        }
        if (h.year) setYear(Number(h.year));
        if (h.semester_number === 1 || h.semester_number === 2) {
            setSemesterNumber(h.semester_number);
        }
        setOpenValidationDrawer(null);
    };

    const yearOptions = Array.from({ length: 5 }, (_, i) => currentYear - 2 + i);
    const missingMonthLabels = validationChecks.missingMonths.map((m) => MONTH_NAMES_SHORT[m] || String(m));

    const drawerMeta = useMemo(() => {
        if (openValidationDrawer === 'reconciled') {
            return {
                title: 'Lançamentos Ainda Não Conciliados',
                items: validationChecks.unreconciledItems,
                actionLabel: 'Ir para Conciliação Bancária',
                actionRoute: '/reconciliation',
            };
        }
        if (openValidationDrawer === 'accountable') {
            return {
                title: 'Pagamentos Elegíveis Sem Prestação de Contas',
                items: validationChecks.unaccountedItems,
                actionLabel: 'Ir para Prestação de Contas',
                actionRoute: '/reports',
            };
        }
        if (openValidationDrawer === 'pending') {
            return {
                title: 'Lançamentos com Status Pendente',
                items: validationChecks.pendingItems,
                actionLabel: 'Ir para Lançamentos Financeiros',
                actionRoute: '/entries',
            };
        }
        return null;
    }, [openValidationDrawer, validationChecks]);

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            {/* Filters */}
            <div className="card p-5 md:p-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {!user.schoolId && (
                        <div>
                            <label htmlFor="closure_school_status" className="text-[10px] text-slate-400 font-black uppercase tracking-widest block mb-1.5 pl-1">
                                Status das Escolas
                            </label>
                            <select
                                id="closure_school_status"
                                value={schoolStatusFilter}
                                onChange={(e) => {
                                    setSchoolStatusFilter(e.target.value as SchoolStatusFilter);
                                    setSelectedSchoolId('');
                                    setOpenValidationDrawer(null);
                                }}
                                className="w-full h-11 bg-surface-dark border border-surface-border rounded-xl px-3.5 text-xs text-white focus:border-primary outline-none transition-all"
                            >
                                {SCHOOL_STATUS_FILTER_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className={user.schoolId ? 'sm:col-span-2' : ''}>
                        <label htmlFor="closure_school" className="text-[10px] text-slate-400 font-black uppercase tracking-widest block mb-1.5 pl-1">
                            Escola
                        </label>
                        {user.schoolId ? (
                            <div className="h-11 bg-surface-dark border border-surface-border rounded-xl px-3.5 text-xs text-white font-bold flex items-center truncate">
                                {schoolName || 'Minha Escola'}
                            </div>
                        ) : (
                            <select
                                id="closure_school"
                                value={selectedSchoolId}
                                onChange={(e) => {
                                    setSelectedSchoolId(e.target.value);
                                    setOpenValidationDrawer(null);
                                }}
                                className="w-full h-11 bg-surface-dark border border-surface-border rounded-xl px-3.5 text-xs text-white focus:border-primary outline-none transition-all"
                            >
                                <option value="">
                                    Selecione a escola ({SCHOOL_STATUS_FILTER_OPTIONS.find((o) => o.value === schoolStatusFilter)?.label})...
                                </option>
                                {accessibleSchools.map((s: any) => {
                                    const st = getSchoolStatus(s);
                                    const suffix = st === 'isolada' ? ' [Isolada]' : st === 'inativa' ? ' [Inativa]' : '';
                                    return (
                                        <option key={s.id} value={s.id}>{s.name}{suffix}</option>
                                    );
                                })}
                            </select>
                        )}
                    </div>

                    <div>
                        <label htmlFor="closure_year" className="text-[10px] text-slate-400 font-black uppercase tracking-widest block mb-1.5 pl-1">
                            Ano
                        </label>
                        <select
                            id="closure_year"
                            value={year}
                            onChange={(e) => {
                                setYear(Number(e.target.value));
                                setOpenValidationDrawer(null);
                            }}
                            className="w-full h-11 bg-surface-dark border border-surface-border rounded-xl px-3.5 text-xs text-white focus:border-primary outline-none transition-all"
                        >
                            {yearOptions.map((y) => (
                                <option key={y} value={y}>{y}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label htmlFor="closure_sem" className="text-[10px] text-slate-400 font-black uppercase tracking-widest block mb-1.5 pl-1">
                            Semestre
                        </label>
                        <select
                            id="closure_sem"
                            value={semesterNumber}
                            onChange={(e) => {
                                setSemesterNumber(Number(e.target.value) as 1 | 2);
                                setOpenValidationDrawer(null);
                            }}
                            className="w-full h-11 bg-surface-dark border border-surface-border rounded-xl px-3.5 text-xs text-white focus:border-primary outline-none transition-all"
                        >
                            <option value={1}>1º Semestre (Jan–Jun)</option>
                            <option value={2}>2º Semestre (Jul–Dez)</option>
                        </select>
                    </div>
                </div>
            </div>

            {!selectedSchoolId && (
                <div className="card p-16 text-center">
                    <span className="material-symbols-outlined text-6xl text-slate-600 mb-3">school</span>
                    <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">
                        Selecione uma escola para visualizar e validar o fechamento semestral
                    </p>
                </div>
            )}

            {selectedSchoolId && (loadingClosure || isCalculating) && (
                <div className="card p-16 text-center">
                    <span className="material-symbols-outlined text-4xl animate-spin text-amber-500">sync</span>
                    <p className="text-sm text-slate-400 mt-4">Calculando saldos acumulados e validações do período...</p>
                </div>
            )}

            {selectedSchoolId && !loadingClosure && !isCalculating && (
                <>
                    {/* Status & Opening Balance Banners */}
                    {isClosed && (() => {
                        const snap = (existingClosure as any)?.summary_snapshot;
                        const wasAdminOverride = Boolean(snap?.admin_override);
                        const ignoredReasons: string[] = Array.isArray(snap?.ignored_blocking_reasons) ? snap.ignored_blocking_reasons : [];
                        return (
                        <div className={`rounded-2xl p-4 sm:p-5 border space-y-3 ${
                            wasAdminOverride
                                ? 'bg-amber-500/10 border-amber-500/40'
                                : 'bg-emerald-500/10 border-emerald-500/30'
                        }`}>
                            <div className="flex flex-wrap items-center gap-4">
                                <span className={`material-symbols-outlined text-2xl ${wasAdminOverride ? 'text-amber-400' : 'text-emerald-400'}`}>
                                    {wasAdminOverride ? 'gpp_maybe' : 'verified'}
                                </span>
                                <div className="flex-1 min-w-[200px]">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className={`font-bold text-sm ${wasAdminOverride ? 'text-amber-200' : 'text-emerald-300'}`}>
                                            {wasAdminOverride
                                                ? `Período ${semesterLabel} Encerrado com Pendências (Exceção ADM)`
                                                : `Período ${semesterLabel} Encerrado Oficialmente`}
                                        </p>
                                        {wasAdminOverride && (
                                            <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-black uppercase tracking-wider">
                                                Atenção • Pendências Registradas
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-400 mt-0.5">
                                        Encerrado por {existingClosure?.users?.name || snap?.override_by || '—'} em{' '}
                                        {existingClosure?.executed_at ? new Date(existingClosure.executed_at).toLocaleDateString('pt-BR') : '—'}
                                    </p>
                                </div>
                                {user.role === UserRole.ADMIN && (
                                    <button
                                        type="button"
                                        onClick={reopenClosure}
                                        disabled={isReopening}
                                        className="px-4 py-2 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold uppercase rounded-xl transition-all flex items-center gap-2"
                                    >
                                        <span className="material-symbols-outlined text-sm">lock_open</span>
                                        {isReopening ? 'Reabrindo...' : 'Reabrir Período'}
                                    </button>
                                )}
                            </div>
                            {wasAdminOverride && (
                                <div className="p-3.5 rounded-xl bg-black/30 border border-rose-500/25 space-y-2 text-xs">
                                    {snap?.override_reason && (
                                        <p className="text-amber-100">
                                            <strong className="text-amber-300 uppercase text-[10px] tracking-wider mr-1.5">Justificativa ADM:</strong>
                                            {snap.override_reason}
                                        </p>
                                    )}
                                    {ignoredReasons.length > 0 && (
                                        <div>
                                            <p className="text-[10px] font-black uppercase tracking-wider text-rose-300 mb-1">
                                                Pendências existentes no momento do fechamento:
                                            </p>
                                            <ul className="list-disc list-inside text-rose-200/90 space-y-0.5">
                                                {ignoredReasons.map((r, i) => (
                                                    <li key={i}>{r}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                        );
                    })()}

                    {isReopened && (
                        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex items-center gap-3">
                            <span className="material-symbols-outlined text-amber-400 text-2xl shrink-0">lock_open</span>
                            <div>
                                <p className="text-amber-300 font-bold text-sm">Período {semesterLabel} Reaberto</p>
                                <p className="text-xs text-slate-300">
                                    Os saldos abaixo foram recalculados em tempo real. Assim que as validações estiverem 100% conformes, você poderá executar o novo encerramento.
                                </p>
                            </div>
                        </div>
                    )}

                    {!isClosed && !prevClosureCompleted && openingBalanceSource === 'calculated' && Math.abs(summaryStats.totalPreviousBalance) > 0.005 && (
                        <div className="bg-sky-500/10 border border-sky-500/25 rounded-2xl p-4 flex items-start gap-3">
                            <span className="material-symbols-outlined text-sky-400 text-xl shrink-0 mt-0.5">info</span>
                            <div className="text-xs text-slate-300 leading-relaxed">
                                <strong className="text-sky-300">Saldo Anterior calculado automaticamente:</strong> o semestre anterior ({prevSemesterLabel}) ainda não foi encerrado oficialmente. Para refletir a posição financeira real, o sistema somou os saldos reprogramados anteriores + movimentações efetivadas antes de{' '}
                                <span className="font-mono text-white">{new Date(dateStart + 'T00:00:00').toLocaleDateString('pt-BR')}</span>.
                            </div>
                        </div>
                    )}

                    {/* Summary Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                        <div className="card p-4 flex flex-col gap-1">
                            <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest">Saldo Anterior</p>
                            <p className={`text-lg xl:text-xl font-black font-mono ${summaryStats.totalPreviousBalance >= 0 ? 'text-sky-400' : 'text-rose-400'}`}>
                                {formatCurrency(summaryStats.totalPreviousBalance)}
                            </p>
                            <span className="text-[10px] text-slate-500">
                                {openingBalanceSource === 'closure' ? `Do fechamento ${prevSemesterLabel}` : 'Acumulado anterior'}
                            </span>
                        </div>

                        <div className="card p-4 flex flex-col gap-1">
                            <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest">Receitas ({semesterLabel})</p>
                            <p className="text-lg xl:text-xl font-black text-emerald-400 font-mono">
                                {formatCurrency(summaryStats.totalIncome)}
                            </p>
                            <span className="text-[10px] text-slate-500">Entradas no semestre</span>
                        </div>

                        <div className="card p-4 flex flex-col gap-1">
                            <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest">Despesas ({semesterLabel})</p>
                            <p className="text-lg xl:text-xl font-black text-rose-400 font-mono">
                                {formatCurrency(summaryStats.totalExpense)}
                            </p>
                            <span className="text-[10px] text-slate-500">Saídas no semestre</span>
                        </div>

                        <div className="card p-4 flex flex-col gap-1">
                            <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest">Saldo Final</p>
                            <p className={`text-lg xl:text-xl font-black font-mono ${summaryStats.totalBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {formatCurrency(summaryStats.totalBalance)}
                            </p>
                            <span className="text-[10px] text-slate-400 truncate">
                                Cust: {formatCurrency(summaryStats.custeio.balance)} • Cap: {formatCurrency(summaryStats.capital.balance)}
                            </span>
                        </div>

                        <div className="card p-4 flex flex-col gap-1 border border-amber-500/20 bg-amber-500/[0.04] col-span-2 lg:col-span-1">
                            <p className="text-[10px] text-amber-400/90 uppercase font-black tracking-widest">A Reprogramar</p>
                            <p className="text-lg xl:text-xl font-black text-amber-400 font-mono">
                                {formatCurrency(summaryStats.totalToReprogram)}
                            </p>
                            <span className="text-[10px] text-slate-400">Para {nextSemesterLabel} (linhas positivas)</span>
                        </div>
                    </div>

                    {/* Interactive Validation Checklist */}
                    <div className="card p-5 md:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-xs font-black text-white uppercase tracking-widest flex items-center gap-2">
                                <span className="material-symbols-outlined text-base text-amber-500">checklist</span>
                                Validações Obrigatórias do Período ({semesterLabel})
                            </h3>
                            <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${
                                validationChecks.canExecuteClosure
                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                    : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                            }`}>
                                {validationChecks.canExecuteClosure ? 'Apto para Encerramento' : `${validationChecks.blockingReasons.length} Pendência(s) Bloqueante(s)`}
                            </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                            {[
                                {
                                    key: 'reconciled' as const,
                                    label: 'Lançamentos Conciliados',
                                    passed: validationChecks.allReconciled,
                                    detail: validationChecks.allReconciled
                                        ? `${validationChecks.reconciledCount} / ${validationChecks.totalEntries} conciliados`
                                        : `${validationChecks.reconciledCount} / ${validationChecks.totalEntries} • ${validationChecks.unreconciledItems.length} pendente(s)`,
                                    clickable: !validationChecks.allReconciled,
                                    onClick: () => setOpenValidationDrawer((prev) => (prev === 'reconciled' ? null : 'reconciled')),
                                },
                                {
                                    key: 'accountable' as const,
                                    label: 'Prestações de Contas',
                                    passed: validationChecks.allAccountable,
                                    detail: validationChecks.allAccountable
                                        ? 'Todas elegíveis concluídas'
                                        : `${validationChecks.unaccountedCount} pagamento(s) sem prestação`,
                                    clickable: !validationChecks.allAccountable,
                                    onClick: () => setOpenValidationDrawer((prev) => (prev === 'accountable' ? null : 'accountable')),
                                },
                                {
                                    key: 'statements' as const,
                                    label: 'Extratos Bancários',
                                    passed: validationChecks.allStatements,
                                    detail: validationChecks.allStatements
                                        ? 'Todos os 6 meses enviados'
                                        : `Faltam: ${missingMonthLabels.join(', ')}`,
                                    clickable: !validationChecks.allStatements,
                                    onClick: () => navigate('/reconciliation'),
                                },
                                {
                                    key: 'pending' as const,
                                    label: 'Pendências',
                                    passed: validationChecks.pendingCount === 0,
                                    detail: validationChecks.pendingCount === 0
                                        ? 'Nenhuma pendência'
                                        : `${validationChecks.pendingCount} lançamento(s) pendente(s)`,
                                    clickable: validationChecks.pendingCount > 0,
                                    onClick: () => setOpenValidationDrawer((prev) => (prev === 'pending' ? null : 'pending')),
                                }
                            ].map((check) => {
                                const isSelected = openValidationDrawer === check.key;
                                return (
                                    <button
                                        key={check.key}
                                        type="button"
                                        disabled={!check.clickable}
                                        onClick={check.onClick}
                                        className={`p-4 rounded-xl border flex items-start justify-between gap-3 text-left transition-all ${
                                            check.passed
                                                ? 'bg-emerald-500/5 border-emerald-500/20 cursor-default'
                                                : isSelected
                                                    ? 'bg-amber-500/15 border-amber-400/50 ring-1 ring-amber-400/40'
                                                    : 'bg-amber-500/5 border-amber-500/25 hover:bg-amber-500/10 hover:border-amber-500/45 cursor-pointer'
                                        }`}
                                    >
                                        <div className="flex items-start gap-3 min-w-0">
                                            <span className={`material-symbols-outlined text-lg mt-0.5 shrink-0 ${check.passed ? 'text-emerald-400' : 'text-amber-400'}`}>
                                                {check.passed ? 'check_circle' : 'warning'}
                                            </span>
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold text-white">{check.label}</p>
                                                <p className="text-[10px] text-slate-400 mt-0.5">{check.detail}</p>
                                                {check.clickable && (
                                                    <span className="inline-block text-[9px] font-black uppercase tracking-wider text-amber-400 mt-1.5">
                                                        {check.key === 'statements' ? 'Ir enviar extratos →' : isSelected ? 'Ocultar lista ▲' : 'Ver itens ▼'}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Expandable Validation Items Inspector */}
                        {drawerMeta && drawerMeta.items.length > 0 && (
                            <div className="rounded-2xl border border-amber-500/25 bg-black/25 p-4 space-y-3 animate-in fade-in slide-in-from-top-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-xs font-black uppercase tracking-wider text-amber-300">
                                        {drawerMeta.title} ({drawerMeta.items.length})
                                    </p>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => navigate(drawerMeta.actionRoute)}
                                            className="px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-white text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1"
                                        >
                                            <span>{drawerMeta.actionLabel}</span>
                                            <span className="material-symbols-outlined text-xs">arrow_forward</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setOpenValidationDrawer(null)}
                                            className="p-1 text-slate-400 hover:text-white"
                                        >
                                            <span className="material-symbols-outlined text-base">close</span>
                                        </button>
                                    </div>
                                </div>

                                <div className="max-h-56 overflow-y-auto divide-y divide-white/5 pr-1 custom-scrollbar">
                                    {drawerMeta.items.slice(0, 30).map((item) => {
                                        const progName = auxData.programs.find((p: any) => p.id === item.program_id)?.name || '';
                                        return (
                                            <div key={item.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <span className="font-mono text-[10px] text-slate-500">
                                                            {new Date(item.date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
                                                        </span>
                                                        <span className="text-white font-bold truncate">{item.description}</span>
                                                        {item.isRateio && (
                                                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[8px] font-black uppercase">
                                                                Rateio
                                                            </span>
                                                        )}
                                                    </div>
                                                    {progName && (
                                                        <span className="text-[10px] text-slate-500 uppercase">{progName}</span>
                                                    )}
                                                </div>
                                                <span className="font-mono font-black text-rose-400 shrink-0">
                                                    {formatCurrency(item.value)}
                                                </span>
                                            </div>
                                        );
                                    })}
                                    {drawerMeta.items.length > 30 && (
                                        <p className="pt-2 text-[10px] text-slate-500 text-center">
                                            Exibindo os primeiros 30 de {drawerMeta.items.length} itens.
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Detail Table */}
                    {activeLines.length > 0 ? (
                        <div className="card overflow-hidden">
                            <div className="p-5 md:p-6 border-b border-surface-border flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-xs font-black text-white uppercase tracking-widest flex items-center gap-2">
                                    <span className="material-symbols-outlined text-base text-blue-400">table_chart</span>
                                    Detalhamento por Programa e Rubrica
                                </h3>
                                {summaryStats.negativeLinesCount > 0 && (
                                    <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[10px] font-black uppercase">
                                        {summaryStats.negativeLinesCount} linha(s) com saldo negativo
                                    </span>
                                )}
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left min-w-[820px]">
                                    <thead className="bg-[#0f172a] text-[10px] font-black text-slate-500 uppercase tracking-widest">
                                        <tr>
                                            <th className="px-6 py-3">Programa / Rubrica</th>
                                            <th className="px-4 py-3">Natureza</th>
                                            <th className="px-4 py-3 text-right">Saldo Anterior</th>
                                            <th className="px-4 py-3 text-right">Receitas</th>
                                            <th className="px-4 py-3 text-right">Despesas</th>
                                            <th className="px-4 py-3 text-right">Saldo Final</th>
                                            <th className="px-6 py-3 text-right">A Reprogramar</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5 text-slate-100">
                                        {groupedByProgram.map(([programId, group]) => (
                                            <React.Fragment key={programId}>
                                                <tr className="bg-white/[0.03]">
                                                    <td colSpan={7} className="px-6 py-2.5 text-xs font-black text-blue-400 uppercase tracking-wide">
                                                        {group.name}
                                                    </td>
                                                </tr>
                                                {group.lines.map((line: any, idx: number) => {
                                                    const rubricName =
                                                        line.rubrics?.name ||
                                                        auxData.rubrics.find((r: any) => r.id === line.rubric_id)?.name ||
                                                        'Natureza Direta';
                                                    const account = auxData.bankAccounts.find((ba: any) => ba.id === line.bank_account_id);
                                                    const prevBal = deriveLinePreviousBalance(line);
                                                    const balance = Number(line.balance || 0);
                                                    const toReprog = deriveLineToReprogram(line);
                                                    return (
                                                        <tr key={`${programId}-${idx}`} className="hover:bg-white/[0.02]">
                                                            <td className="px-6 py-3 pl-10">
                                                                <div className="flex flex-col">
                                                                    <span className="text-xs font-bold text-slate-200">{rubricName}</span>
                                                                    {account && (
                                                                        <span className="text-[10px] text-slate-500">
                                                                            {account.name}{account.account_number ? ` • Cc ${account.account_number}` : ''}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${
                                                                    line.nature === 'Custeio'
                                                                        ? 'bg-sky-500/10 text-sky-300 border-sky-500/25'
                                                                        : 'bg-amber-500/10 text-amber-300 border-amber-500/25'
                                                                }`}>
                                                                    {line.nature}
                                                                </span>
                                                            </td>
                                                            <td className={`px-4 py-3 text-right text-xs font-mono ${prevBal >= 0 ? 'text-sky-300' : 'text-rose-400'}`}>
                                                                {formatCurrency(prevBal)}
                                                            </td>
                                                            <td className="px-4 py-3 text-right text-xs font-mono text-emerald-400">
                                                                {formatCurrency(Number(line.total_income || 0))}
                                                            </td>
                                                            <td className="px-4 py-3 text-right text-xs font-mono text-rose-400">
                                                                {formatCurrency(Number(line.total_expense || 0))}
                                                            </td>
                                                            <td className={`px-4 py-3 text-right text-xs font-mono font-bold ${balance >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                                                {formatCurrency(balance)}
                                                            </td>
                                                            <td className="px-6 py-3 text-right text-xs font-mono font-bold text-amber-400">
                                                                {formatCurrency(toReprog)}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </React.Fragment>
                                        ))}
                                        <tr className="bg-white/[0.05] border-t-2 border-white/10">
                                            <td colSpan={2} className="px-6 py-4 text-xs font-black text-white uppercase">Total Geral</td>
                                            <td className={`px-4 py-4 text-right text-sm font-mono font-bold ${summaryStats.totalPreviousBalance >= 0 ? 'text-sky-300' : 'text-rose-400'}`}>
                                                {formatCurrency(summaryStats.totalPreviousBalance)}
                                            </td>
                                            <td className="px-4 py-4 text-right text-sm font-mono font-bold text-emerald-400">
                                                {formatCurrency(summaryStats.totalIncome)}
                                            </td>
                                            <td className="px-4 py-4 text-right text-sm font-mono font-bold text-rose-400">
                                                {formatCurrency(summaryStats.totalExpense)}
                                            </td>
                                            <td className={`px-4 py-4 text-right text-sm font-mono font-bold ${summaryStats.totalBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                                {formatCurrency(summaryStats.totalBalance)}
                                            </td>
                                            <td className="px-6 py-4 text-right text-sm font-mono font-bold text-amber-400">
                                                {formatCurrency(summaryStats.totalToReprogram)}
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ) : (
                        <div className="card p-12 text-center text-slate-500 text-xs uppercase font-bold tracking-widest">
                            Nenhuma movimentação ou saldo anterior encontrado para {semesterLabel}.
                        </div>
                    )}

                    {/* Official Program Documents Dossier Panel */}
                    <ProgramDocumentsPanel
                        school={selectedSchoolObj}
                        year={year}
                        semesterNumber={semesterNumber}
                        dateStart={dateStart}
                        dateEnd={dateEnd}
                        activeLines={activeLines}
                        semesterEntries={semesterEntries}
                        programs={auxData.programs}
                        rubrics={auxData.rubrics}
                        suppliers={auxData.suppliers}
                        bankAccounts={auxData.bankAccounts}
                        globalConfig={auxData.globalDocConfig}
                        chamadaPublicaEntryIds={chamadaPublicaEntryIds}
                        chamadaPublicaBatchIds={chamadaPublicaBatchIds}
                        programDocExtrasMap={programDocExtrasMap}
                        isSavingDocExtras={isSavingDocExtras}
                        onSaveProgramDocExtras={saveProgramDocExtras}
                        onPrintConsolidatedDemonstrativo={handlePrintDemonstrativo}
                        onPrintConsolidatedConciliacao={handlePrintConciliacao}
                    />

                    {/* Execute / Blocking Panel */}
                    {!isClosed && (
                        <div className={`card p-5 md:p-6 border ${
                            validationChecks.canExecuteClosure
                                ? 'bg-emerald-500/[0.06] border-emerald-500/25'
                                : 'bg-rose-500/[0.05] border-rose-500/25'
                        }`}>
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                <div className="flex items-start gap-3">
                                    <span className={`material-symbols-outlined text-3xl shrink-0 ${
                                        validationChecks.canExecuteClosure ? 'text-emerald-400' : 'text-rose-400'
                                    }`}>
                                        {validationChecks.canExecuteClosure ? 'verified_user' : 'gpp_bad'}
                                    </span>
                                    <div>
                                        <p className="text-white font-bold text-sm">
                                            {validationChecks.canExecuteClosure
                                                ? `Pronto para Encerrar — ${semesterLabel}`
                                                : `Fechamento Bloqueado — Pendências Críticas em ${semesterLabel}`}
                                        </p>
                                        {validationChecks.canExecuteClosure ? (
                                            <p className="text-xs text-slate-300 mt-0.5">
                                                Todas as validações passaram. O encerramento travará os lançamentos de {semesterLabel} e reprogramará{' '}
                                                <strong className="text-amber-300">{formatCurrency(summaryStats.totalToReprogram)}</strong> para {nextSemesterLabel}.
                                            </p>
                                        ) : (
                                            <ul className="mt-1.5 space-y-0.5 text-xs text-rose-200/90 list-disc list-inside">
                                                {validationChecks.blockingReasons.map((reason, i) => (
                                                    <li key={i}>{reason}</li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                </div>
                                {validationChecks.canExecuteClosure ? (
                                    <button
                                        type="button"
                                        onClick={() => executeClosure()}
                                        disabled={isExecuting}
                                        className="px-7 py-3 rounded-xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 whitespace-nowrap transition-all shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20"
                                    >
                                        {isExecuting ? (
                                            <><span className="material-symbols-outlined animate-spin text-sm">sync</span> Executando...</>
                                        ) : (
                                            <><span className="material-symbols-outlined text-base">lock</span> Executar Encerramento</>
                                        )}
                                    </button>
                                ) : user.role === UserRole.ADMIN && activeLines.length > 0 ? (
                                    <button
                                        type="button"
                                        onClick={() => setShowAdminOverrideModal(true)}
                                        disabled={isExecuting}
                                        className="px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 whitespace-nowrap transition-all shrink-0 bg-amber-500/20 hover:bg-rose-600 text-amber-200 hover:text-white border border-amber-500/40 hover:border-rose-500 shadow-lg shadow-rose-900/20"
                                    >
                                        <span className="material-symbols-outlined text-base">admin_panel_settings</span>
                                        Encerrar com Pendências (ADM)
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        disabled
                                        className="px-7 py-3 rounded-xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 whitespace-nowrap transition-all shrink-0 bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed"
                                    >
                                        <span className="material-symbols-outlined text-base">lock</span> Executar Encerramento
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    <AdminOverrideClosureModal
                        isOpen={showAdminOverrideModal}
                        onClose={() => setShowAdminOverrideModal(false)}
                        schoolName={schoolName}
                        semesterLabel={semesterLabel}
                        nextSemesterLabel={nextSemesterLabel}
                        dateStart={dateStart}
                        dateEnd={dateEnd}
                        totalToReprogram={summaryStats.totalToReprogram}
                        negativeLinesCount={summaryStats.negativeLinesCount}
                        blockingReasons={validationChecks.blockingReasons}
                        isExecuting={isExecuting}
                        onConfirm={async (reason) => {
                            await executeClosure({ adminOverride: true, overrideReason: reason });
                            setShowAdminOverrideModal(false);
                        }}
                    />
                </>
            )}

            {/* History (always accessible and clickable to jump straight to that closure) */}
            {closureHistory.length > 0 && (
                <div className="card overflow-hidden">
                    <div className="p-5 md:p-6 border-b border-surface-border">
                        <h3 className="text-xs font-black text-white uppercase tracking-widest flex items-center gap-2">
                            <span className="material-symbols-outlined text-base text-slate-400">history</span>
                            Histórico de Fechamentos ({closureHistory.length})
                        </h3>
                    </div>
                    <div className="divide-y divide-white/5">
                        {closureHistory.map((h: any) => {
                            const hasOverride = h.status === 'Concluído' && Boolean(h.summary_snapshot?.admin_override);
                            return (
                            <button
                                key={h.id}
                                type="button"
                                onClick={() => handleOpenHistoryItem(h)}
                                title={hasOverride && h.summary_snapshot?.override_reason ? `Exceção ADM: ${h.summary_snapshot.override_reason}` : undefined}
                                className="w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors text-left"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                        hasOverride
                                            ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)]'
                                            : h.status === 'Concluído'
                                                ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                                                : h.status === 'Reaberto'
                                                    ? 'bg-amber-500'
                                                    : 'bg-slate-500'
                                    }`} />
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-white">{h.semester}</p>
                                        <p className="text-[10px] text-slate-400 truncate">{h.schools?.name || 'Escola'}</p>
                                    </div>
                                </div>
                                <div className="text-right shrink-0">
                                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                                        {hasOverride && (
                                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/35 text-rose-300">
                                                Com Pendências (ADM)
                                            </span>
                                        )}
                                        <span className={`text-[10px] font-black uppercase px-2 py-1 rounded ${
                                            h.status === 'Concluído'
                                                ? 'bg-emerald-500/10 text-emerald-400'
                                                : h.status === 'Reaberto'
                                                    ? 'bg-amber-500/10 text-amber-400'
                                                    : 'bg-slate-500/10 text-slate-400'
                                        }`}>
                                            {h.status}
                                        </span>
                                    </div>
                                    {h.executed_at && (
                                        <p className="text-[9px] text-slate-500 mt-1">
                                            {new Date(h.executed_at).toLocaleDateString('pt-BR')} • {h.users?.name || '—'}
                                        </p>
                                    )}
                                </div>
                            </button>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};

export default SemesterClosure;
