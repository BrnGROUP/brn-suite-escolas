import React, { useEffect, useMemo, useState } from 'react';
import {
    buildProgramClosureBundle,
    generateConciliacaoFndeHTML,
    generateDemonstrativoExecucaoHTML,
    generateDemonstrativoSinteticoHTML,
    generateEscolaDaHoraFormHTML,
    generateFullProgramDossierHTML,
    generateMemorandoHTML,
    generateParecerFiscalHTML,
    ProgramClosureDocExtras,
    ClosureSchoolInfo,
} from '../../lib/closure';
import { printClosureDocument } from '../../lib/closureDocuments';
import { formatCurrency } from '../../lib/printUtils';
import ClosureDocConfigSection, { ClosureDocGlobalConfig } from '../settings/ClosureDocConfigSection';
import ClosureDocExtrasModal from './ClosureDocExtrasModal';

interface ProgramDocumentsPanelProps {
    school: ClosureSchoolInfo | undefined;
    year: number;
    semesterNumber: 1 | 2;
    dateStart: string;
    dateEnd: string;
    activeLines: any[];
    semesterEntries: any[];
    programs: any[];
    rubrics: any[];
    suppliers: any[];
    bankAccounts: any[];
    globalConfig: ClosureDocGlobalConfig;
    chamadaPublicaEntryIds: Set<string>;
    chamadaPublicaBatchIds: Set<string>;
    programDocExtrasMap: Record<string, ProgramClosureDocExtras>;
    isSavingDocExtras: boolean;
    onSaveProgramDocExtras: (programId: string, extras: ProgramClosureDocExtras) => Promise<void>;
    onPrintConsolidatedDemonstrativo: () => void;
    onPrintConsolidatedConciliacao: () => void;
}

const ProgramDocumentsPanel: React.FC<ProgramDocumentsPanelProps> = ({
    school,
    year,
    semesterNumber,
    dateStart,
    dateEnd,
    activeLines,
    semesterEntries,
    programs,
    rubrics,
    suppliers,
    bankAccounts,
    globalConfig,
    chamadaPublicaEntryIds,
    chamadaPublicaBatchIds,
    programDocExtrasMap,
    isSavingDocExtras,
    onSaveProgramDocExtras,
    onPrintConsolidatedDemonstrativo,
    onPrintConsolidatedConciliacao,
}) => {
    const availablePrograms = useMemo(() => {
        const ids = new Set<string>();
        activeLines.forEach((l) => {
            if (l.program_id) ids.add(l.program_id);
        });
        semesterEntries.forEach((e) => {
            if (e.program_id) ids.add(e.program_id);
        });

        return Array.from(ids)
            .map((id) => {
                const p = programs.find((pr) => pr.id === id);
                return { id, name: p?.name || 'Programa' };
            })
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [activeLines, semesterEntries, programs]);

    const [selectedProgramId, setSelectedProgramId] = useState<string>('');
    const [showExtrasModal, setShowExtrasModal] = useState(false);
    const [showSecretaryModal, setShowSecretaryModal] = useState(false);

    useEffect(() => {
        if (availablePrograms.length === 0) {
            setSelectedProgramId('');
        } else if (!availablePrograms.some((p) => p.id === selectedProgramId)) {
            setSelectedProgramId(availablePrograms[0]!.id);
        }
    }, [availablePrograms, selectedProgramId]);

    const activeProgram = availablePrograms.find((p) => p.id === selectedProgramId);

    const bundle = useMemo(() => {
        if (!school || !activeProgram) return null;
        const programLines = activeLines.filter((l) => l.program_id === activeProgram.id);
        const semesterProgramEntries = semesterEntries.filter((e) => e.program_id === activeProgram.id);
        const schoolAccounts = bankAccounts.filter((ba) => ba.school_id === school.id);

        return buildProgramClosureBundle({
            school,
            programId: activeProgram.id,
            programName: activeProgram.name,
            year,
            semesterNumber,
            dateStart,
            dateEnd,
            programLines,
            semesterProgramEntries,
            suppliers,
            rubrics,
            bankAccounts: schoolAccounts,
            chamadaPublicaEntryIds,
            chamadaPublicaBatchIds,
            extras: programDocExtrasMap[activeProgram.id] || {},
            globalConfig,
        });
    }, [
        school,
        activeProgram,
        activeLines,
        semesterEntries,
        bankAccounts,
        year,
        semesterNumber,
        dateStart,
        dateEnd,
        suppliers,
        rubrics,
        chamadaPublicaEntryIds,
        chamadaPublicaBatchIds,
        programDocExtrasMap,
        globalConfig,
    ]);

    if (!school || availablePrograms.length === 0) {
        return null;
    }

    const fiscalCouncilCount = Array.isArray(school.fiscal_council)
        ? school.fiscal_council.filter((m) => m?.name?.trim()).length
        : 0;

    return (
        <div className="card p-5 md:p-6 space-y-5">
            {/* Header + Actions */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                    <h3 className="text-xs font-black text-white uppercase tracking-widest flex items-center gap-2">
                        <span className="material-symbols-outlined text-base text-cyan-400">folder_zip</span>
                        Documentos Oficiais do Fechamento (por Programa)
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                        Selecione o programa abaixo para emitir os modelos oficiais SEDUC/AL e FNDE ou imprimir o dossiê completo.
                    </p>
                </div>

                {bundle && (
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setShowSecretaryModal(true)}
                            title="Editar nome e cargo do(a) Secretário(a) de Educação exibidos no Memorando"
                            className="h-9 px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1.5 transition-all"
                        >
                            <span className="material-symbols-outlined text-base text-cyan-400">badge</span>
                            Secretário(a) / SEDUC
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowExtrasModal(true)}
                            className="h-9 px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1.5 transition-all"
                        >
                            <span className="material-symbols-outlined text-base text-amber-400">edit_note</span>
                            Dados Complementares
                        </button>
                        <button
                            type="button"
                            onClick={() =>
                                printClosureDocument(
                                    generateFullProgramDossierHTML(bundle),
                                    `Dossie_${bundle.programName}_${bundle.semesterLabel}_${school.name}`
                                )
                            }
                            className="h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-white text-[11px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 shadow-lg shadow-primary/20 transition-all"
                        >
                            <span className="material-symbols-outlined text-base">print</span>
                            Imprimir Dossiê Completo
                        </button>
                    </div>
                )}
            </div>

            {/* Program Selector Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-black/25 border border-white/10">
                {availablePrograms.map((prog) => {
                    const isSelected = prog.id === selectedProgramId;
                    return (
                        <button
                            key={prog.id}
                            type="button"
                            onClick={() => setSelectedProgramId(prog.id)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                                isSelected
                                    ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/20'
                                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                            }`}
                        >
                            {prog.name}
                        </button>
                    );
                })}
            </div>

            {/* Live Program Mini Summary */}
            {bundle && (
                <>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 p-3.5 rounded-2xl bg-white/[0.02] border border-white/5 text-xs">
                        <div>
                            <span className="text-[9px] font-black uppercase tracking-widest text-slate-500 block">Receita Total</span>
                            <span className="font-mono font-black text-emerald-400">{formatCurrency(bundle.summary.totalRevenueConsolidated)}</span>
                        </div>
                        <div>
                            <span className="text-[9px] font-black uppercase tracking-widest text-slate-500 block">Despesa Realizada</span>
                            <span className="font-mono font-black text-rose-400">{formatCurrency(bundle.summary.expenseTotal)}</span>
                        </div>
                        <div>
                            <span className="text-[9px] font-black uppercase tracking-widest text-slate-500 block">Saldo Final</span>
                            <span className={`font-mono font-black ${bundle.summary.finalBalanceTotal >= 0 ? 'text-white' : 'text-rose-400'}`}>
                                {formatCurrency(bundle.summary.finalBalanceTotal)}
                            </span>
                        </div>
                        <div>
                            <span className="text-[9px] font-black uppercase tracking-widest text-slate-500 block">Pagamentos / Tarifas</span>
                            <span className="font-bold text-slate-200">
                                {bundle.payments.length} pagto(s) • {formatCurrency(bundle.summary.bankTariffsCusteio + bundle.summary.bankTariffsCapital)}
                            </span>
                        </div>
                    </div>

                    {fiscalCouncilCount < 4 && (
                        <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200 flex items-center gap-2">
                            <span className="material-symbols-outlined text-base text-amber-400 shrink-0">info</span>
                            <span>
                                Esta escola possui <strong>{fiscalCouncilCount}/4</strong> conselheiros fiscais cadastrados. Você pode completá-los em <strong>Escolas → Editar Escola → Conselho Fiscal</strong> para preenchimento automático do Parecer.
                            </span>
                        </div>
                    )}

                    {/* Individual Official Document Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        {/* 1. Memorando */}
                        <button
                            type="button"
                            onClick={() =>
                                printClosureDocument(
                                    generateMemorandoHTML(bundle),
                                    `Memorando_${bundle.programName}_${bundle.semesterLabel}_${school.name}`
                                )
                            }
                            className="p-4 rounded-xl border border-white/10 bg-white/[0.02] hover:bg-white/[0.06] hover:border-sky-500/35 transition-all text-left group flex items-start gap-3.5"
                        >
                            <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                                <span className="material-symbols-outlined text-xl">mail</span>
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-bold text-white group-hover:text-sky-300">Memorando</p>
                                    <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-white/5 text-slate-400">Retrato</span>
                                </div>
                                <p className="text-[10px] text-slate-400 mt-1">
                                    Encaminhamento oficial à Secretária com receita por extenso e tabela Custeio/Capital.
                                </p>
                            </div>
                        </button>

                        {/* 2. Parecer do Conselho Fiscal */}
                        <button
                            type="button"
                            onClick={() =>
                                printClosureDocument(
                                    generateParecerFiscalHTML(bundle),
                                    `Parecer_Conselho_Fiscal_${bundle.programName}_${bundle.semesterLabel}_${school.name}`
                                )
                            }
                            className="p-4 rounded-xl border border-white/10 bg-white/[0.02] hover:bg-white/[0.06] hover:border-amber-500/35 transition-all text-left group flex items-start gap-3.5"
                        >
                            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                                <span className="material-symbols-outlined text-xl">gavel</span>
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-bold text-white group-hover:text-amber-300">Parecer do Conselho Fiscal</p>
                                    <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-white/5 text-slate-400">Retrato</span>
                                </div>
                                <p className="text-[10px] text-slate-400 mt-1">
                                    Demonstração financeira + campos de assinatura dos 4 Conselheiros Fiscais ({fiscalCouncilCount}/4).
                                </p>
                            </div>
                        </button>

                        {/* 3. Conciliação Bancária FNDE */}
                        <button
                            type="button"
                            onClick={() =>
                                printClosureDocument(
                                    generateConciliacaoFndeHTML(bundle),
                                    `Conciliacao_Bancaria_${bundle.programName}_${bundle.semesterLabel}_${school.name}`
                                )
                            }
                            className="p-4 rounded-xl border border-white/10 bg-white/[0.02] hover:bg-white/[0.06] hover:border-emerald-500/35 transition-all text-left group flex items-start gap-3.5"
                        >
                            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                                <span className="material-symbols-outlined text-xl">account_balance</span>
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-bold text-white group-hover:text-emerald-300">Conciliação Bancária</p>
                                    <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-white/5 text-slate-400">Paisagem</span>
                                </div>
                                <p className="text-[10px] text-slate-400 mt-1">
                                    Modelo oficial ({bundle.isFederal ? 'FNDE' : 'SEDUC/AL'}) com Blocos 1 a 4, saldo do extrato e demonstração contábil.
                                </p>
                            </div>
                        </button>

                        {/* 4. Demonstrativo da Execução e Pagamentos Efetuados */}
                        <button
                            type="button"
                            onClick={() =>
                                printClosureDocument(
                                    generateDemonstrativoExecucaoHTML(bundle),
                                    `Demonstrativo_Execucao_${bundle.programName}_${bundle.semesterLabel}_${school.name}`
                                )
                            }
                            className="p-4 rounded-xl border border-white/10 bg-white/[0.02] hover:bg-white/[0.06] hover:border-blue-500/35 transition-all text-left group flex items-start gap-3.5"
                        >
                            <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0">
                                <span className="material-symbols-outlined text-xl">receipt_long</span>
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-bold text-white group-hover:text-blue-300">Demonstrativo de Execução e Pagamentos</p>
                                    <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-white/5 text-slate-400">Paisagem</span>
                                </div>
                                <p className="text-[10px] text-slate-400 mt-1">
                                    Síntese Bloco 2 + relação dos {bundle.payments.length} pagamento(s) efetuado(s) e tarifas consolidadas.
                                </p>
                            </div>
                        </button>

                        {/* 5. Demonstrativo Sintético PNAE / Mais Merenda */}
                        {bundle.syntheticMeal && (
                            <button
                                type="button"
                                onClick={() =>
                                    printClosureDocument(
                                        generateDemonstrativoSinteticoHTML(bundle),
                                        `Demonstrativo_Sintetico_${bundle.programName}_${bundle.semesterLabel}_${school.name}`
                                    )
                                }
                                className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.05] hover:bg-emerald-500/10 transition-all text-left group flex items-start gap-3.5"
                            >
                                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                                    <span className="material-symbols-outlined text-xl">restaurant</span>
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="text-xs font-bold text-white group-hover:text-emerald-300">
                                            Demonstrativo Sintético ({bundle.isPnae ? 'PNAE' : 'Mais Merenda'})
                                        </p>
                                        <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">Paisagem</span>
                                    </div>
                                    <p className="text-[10px] text-slate-300 mt-1">
                                        Modelo SEDUC/GEE • Agric. Familiar: <strong>{formatCurrency(bundle.syntheticMeal.familyFarmingExpense)}</strong>
                                        {bundle.syntheticMeal.mealsServed > 0 ? ` • ${bundle.syntheticMeal.mealsServed} refeições` : ' • Preencha execução física em Dados Complementares'}
                                    </p>
                                </div>
                            </button>
                        )}

                        {/* 6. Formulário Escola da Hora (Folhas 1 e 2) */}
                        {bundle.escolaDaHora && (
                            <button
                                type="button"
                                onClick={() =>
                                    printClosureDocument(
                                        generateEscolaDaHoraFormHTML(bundle),
                                        `Formulario_Escola_da_Hora_${bundle.semesterLabel}_${school.name}`
                                    )
                                }
                                className="p-4 rounded-xl border border-cyan-500/30 bg-cyan-500/[0.05] hover:bg-cyan-500/10 transition-all text-left group flex items-start gap-3.5"
                            >
                                <div className="w-10 h-10 rounded-xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center shrink-0">
                                    <span className="material-symbols-outlined text-xl">table_view</span>
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="text-xs font-bold text-white group-hover:text-cyan-300">
                                            Formulário Escola da Hora (1ª e 2ª Folha)
                                        </p>
                                        <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">2 Folhas</span>
                                    </div>
                                    <p className="text-[10px] text-slate-300 mt-1">
                                        Matriz completa por ação (Fardamento, Custeio/Capital, Gás, Escola Web, Ações Democráticas e Saldo Consolidado).
                                    </p>
                                </div>
                            </button>
                        )}
                    </div>

                    {/* Extras Modal */}
                    <ClosureDocExtrasModal
                        isOpen={showExtrasModal}
                        onClose={() => setShowExtrasModal(false)}
                        bundle={bundle}
                        initialExtras={programDocExtrasMap[bundle.programId] || {}}
                        isSaving={isSavingDocExtras}
                        onSave={(extras) => onSaveProgramDocExtras(bundle.programId, extras)}
                    />
                </>
            )}

            {/* Secretary / SEDUC Global Config Modal */}
            {showSecretaryModal && (
                <div
                    className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
                    onClick={() => setShowSecretaryModal(false)}
                >
                    <div
                        className="bg-[#0f172a] border border-white/10 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
                        onClick={(ev) => ev.stopPropagation()}
                    >
                        <div className="px-6 py-4 border-b border-white/10 bg-[#111a22] flex items-center justify-between gap-3">
                            <div>
                                <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                                    <span className="material-symbols-outlined text-cyan-400 text-lg">badge</span>
                                    Secretário(a) de Educação &amp; Dados da SEDUC
                                </h3>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                    Alterações salvas aqui valem para todos os Memorandos e Demonstrativos do sistema (também disponível em Configurações → Configurações Gerais).
                                </p>
                            </div>
                            <button
                                type="button"
                                aria-label="Fechar"
                                onClick={() => setShowSecretaryModal(false)}
                                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
                            >
                                <span className="material-symbols-outlined">close</span>
                            </button>
                        </div>
                        <div className="p-6 overflow-y-auto custom-scrollbar">
                            <ClosureDocConfigSection compact onSaved={() => setShowSecretaryModal(false)} />
                        </div>
                    </div>
                </div>
            )}

            {/* Legacy School-Wide Consolidated Reports (discreet footer strip) */}
            <div className="pt-3 border-t border-white/5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                    Relatórios Consolidados (Todos os Programas):
                </span>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={onPrintConsolidatedDemonstrativo}
                        className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 font-bold inline-flex items-center gap-1"
                    >
                        <span className="material-symbols-outlined text-sm">summarize</span>
                        Resumo Geral
                    </button>
                    <button
                        type="button"
                        onClick={onPrintConsolidatedConciliacao}
                        className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 font-bold inline-flex items-center gap-1"
                    >
                        <span className="material-symbols-outlined text-sm">account_balance_wallet</span>
                        Saldos por Conta
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ProgramDocumentsPanel;
