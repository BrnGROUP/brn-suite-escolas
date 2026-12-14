import React, { useEffect, useState } from 'react';
import { formatCurrency } from '../../lib/printUtils';

interface AdminOverrideClosureModalProps {
    isOpen: boolean;
    onClose: () => void;
    schoolName: string;
    semesterLabel: string;
    nextSemesterLabel: string;
    dateStart: string;
    dateEnd: string;
    totalToReprogram: number;
    negativeLinesCount: number;
    blockingReasons: string[];
    isExecuting: boolean;
    onConfirm: (reason: string) => Promise<void> | void;
}

const MIN_REASON_LENGTH = 10;

const AdminOverrideClosureModal: React.FC<AdminOverrideClosureModalProps> = ({
    isOpen,
    onClose,
    schoolName,
    semesterLabel,
    nextSemesterLabel,
    dateStart,
    dateEnd,
    totalToReprogram,
    negativeLinesCount,
    blockingReasons,
    isExecuting,
    onConfirm,
}) => {
    const [reason, setReason] = useState('');
    const [acknowledged, setAcknowledged] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setReason('');
            setAcknowledged(false);
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const trimmedReason = reason.trim();
    const reasonValid = trimmedReason.length >= MIN_REASON_LENGTH;
    const canSubmit = reasonValid && acknowledged && !isExecuting;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canSubmit) return;
        await onConfirm(trimmedReason);
    };

    return (
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => !isExecuting && onClose()}
        >
            <form
                onSubmit={handleSubmit}
                onClick={(ev) => ev.stopPropagation()}
                className="bg-[#0f172a] border-2 border-rose-500/40 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden"
            >
                {/* Danger Header */}
                <div className="px-6 py-5 bg-rose-500/15 border-b border-rose-500/30 flex items-start justify-between gap-4 shrink-0">
                    <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-300 flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-2xl">gpp_maybe</span>
                        </div>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm sm:text-base font-black text-white uppercase tracking-wider">
                                    Encerramento Excepcional com Pendências
                                </h3>
                                <span className="px-2 py-0.5 rounded-md bg-rose-500 text-white text-[9px] font-black uppercase tracking-widest">
                                    Exclusivo ADM
                                </span>
                            </div>
                            <p className="text-xs text-rose-200/90 mt-1">
                                {schoolName} • Semestre <strong>{semesterLabel}</strong>
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        disabled={isExecuting}
                        aria-label="Fechar"
                        onClick={onClose}
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
                    >
                        <span className="material-symbols-outlined">close</span>
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 overflow-y-auto custom-scrollbar space-y-5">
                    {/* Extra High-Contrast Red Alert for Negative Balance */}
                    {negativeLinesCount > 0 && (
                        <div className="p-4 rounded-2xl bg-red-600/20 border-2 border-red-500/70 flex items-start gap-3">
                            <span className="material-symbols-outlined text-red-400 text-2xl shrink-0 mt-0.5">error</span>
                            <div className="space-y-1">
                                <p className="text-xs font-black text-red-200 uppercase tracking-wider">
                                    Atenção Crítica: {negativeLinesCount} linha(s) com saldo negativo!
                                </p>
                                <p className="text-xs text-red-100/90 leading-relaxed">
                                    Existem rubricas/programas com despesa maior que a receita disponível no semestre. Linhas negativas serão gravadas com{' '}
                                    <strong>R$ 0,00</strong> a reprogramar para {nextSemesterLabel} e o alerta de exceção ficará visível no histórico até regularização.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Blocking Reasons List */}
                    <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 space-y-2.5">
                        <p className="text-[11px] font-black text-rose-300 uppercase tracking-widest flex items-center gap-2">
                            <span className="material-symbols-outlined text-base">warning</span>
                            Pendências críticas que serão ignoradas ({blockingReasons.length})
                        </p>
                        <ul className="space-y-1.5 text-xs text-rose-100">
                            {blockingReasons.map((item, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                    <span className="material-symbols-outlined text-rose-400 shrink-0 mt-0.5" style={{ fontSize: '15px' }}>
                                        report
                                    </span>
                                    <span>{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Impact Box */}
                    <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs text-slate-300 space-y-1">
                        <p className="font-bold text-white">Ao confirmar este encerramento excepcional:</p>
                        <p>• Todos os lançamentos de <strong>{dateStart.split('-').reverse().join('/')}</strong> a <strong>{dateEnd.split('-').reverse().join('/')}</strong> serão travados.</p>
                        <p>• Será reprogramado <strong className="text-amber-300">{formatCurrency(totalToReprogram)}</strong> (linhas positivas) para <strong>{nextSemesterLabel}</strong>.</p>
                        <p>• O semestre ficará sinalizado como <strong className="text-amber-300">Encerrado com Pendências (ADM)</strong> no histórico e no log de auditoria.</p>
                    </div>

                    {/* Mandatory Justification */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                            <label htmlFor="admin_override_reason" className="text-[10px] font-black text-amber-300 uppercase tracking-widest">
                                Justificativa do Administrador (Obrigatória) *
                            </label>
                            <span className={`text-[10px] font-bold ${reasonValid ? 'text-emerald-400' : 'text-slate-400'}`}>
                                {trimmedReason.length}/{MIN_REASON_LENGTH}+ caracteres
                            </span>
                        </div>
                        <textarea
                            id="admin_override_reason"
                            rows={3}
                            required
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="Ex: Encerramento excepcional autorizado para entrega no prazo da SEDUC; lançamento pendente será regularizado mediante reabertura..."
                            className="w-full bg-black/40 border border-white/15 focus:border-amber-400 rounded-xl p-3.5 text-xs text-white placeholder:text-slate-500 outline-none resize-none leading-relaxed"
                        />
                    </div>

                    {/* Explicit Acknowledgment Checkbox */}
                    <label className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 cursor-pointer hover:bg-amber-500/15 transition-colors">
                        <input
                            type="checkbox"
                            checked={acknowledged}
                            onChange={(e) => setAcknowledged(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded accent-amber-500 shrink-0 cursor-pointer"
                        />
                        <span className="text-xs text-amber-100 font-semibold leading-snug">
                            Estou ciente de todas as pendências críticas listadas acima{negativeLinesCount > 0 ? ' (incluindo saldo negativo)' : ''} e confirmo o encerramento excepcional do semestre {semesterLabel} como Administrador.
                        </span>
                    </label>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 bg-[#111a22] border-t border-white/10 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 shrink-0">
                    <button
                        type="button"
                        disabled={isExecuting}
                        onClick={onClose}
                        className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-bold uppercase tracking-wider transition-colors"
                    >
                        Cancelar
                    </button>
                    <button
                        type="submit"
                        disabled={!canSubmit}
                        className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-white/5 disabled:text-slate-500 disabled:border disabled:border-white/10 text-white text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 shadow-lg shadow-rose-600/20 transition-all"
                    >
                        <span className={`material-symbols-outlined text-base ${isExecuting ? 'animate-spin' : ''}`}>
                            {isExecuting ? 'sync' : 'admin_panel_settings'}
                        </span>
                        {isExecuting ? 'Encerrando...' : 'Confirmar Encerramento (ADM)'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default AdminOverrideClosureModal;
