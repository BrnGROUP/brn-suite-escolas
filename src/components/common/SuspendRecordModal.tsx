import React, { useState, useEffect } from 'react';

interface SuspendRecordModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (reason: string) => Promise<void> | void;
    title: string;
    recordLabel: string;
    recordMeta?: string;
    isSubmitting?: boolean;
}

const SuspendRecordModal: React.FC<SuspendRecordModalProps> = ({
    isOpen,
    onClose,
    onConfirm,
    title,
    recordLabel,
    recordMeta,
    isSubmitting = false,
}) => {
    const [reason, setReason] = useState('');

    useEffect(() => {
        if (isOpen) setReason('');
    }, [isOpen]);

    if (!isOpen) return null;

    const trimmed = reason.trim();
    const canSubmit = trimmed.length >= 5 && !isSubmitting;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canSubmit) return;
        await onConfirm(trimmed);
    };

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="w-full max-w-lg bg-[#0f172a] border border-amber-500/30 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between p-5 border-b border-white/5 bg-amber-500/[0.08]">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[22px]">pause_circle</span>
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-black text-white uppercase tracking-wider">{title}</h3>
                            <p className="text-xs text-slate-400 truncate">{recordLabel}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                        aria-label="Fechar modal de suspensão"
                        className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-all"
                    >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-5 space-y-4">
                    {recordMeta && (
                        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5 text-xs text-slate-300 font-medium">
                            {recordMeta}
                        </div>
                    )}

                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-100/90 space-y-1 leading-relaxed">
                        <p className="font-bold text-amber-300">O que acontece ao suspender:</p>
                        <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-100/80">
                            <li>O registro <strong>deixa de entrar nos cálculos financeiros</strong> e saldos.</li>
                            <li>Fica em destaque como <strong>SUSPENSO</strong> e gera um alerta na tela principal.</li>
                            <li>A ação fica registrada no <strong>Histórico de Auditoria</strong>.</li>
                            <li>Poderá ser reativado ou excluído definitivamente pelo Administrador.</li>
                        </ul>
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="suspend-reason" className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">
                            Motivo da Suspensão (obrigatório)
                        </label>
                        <textarea
                            id="suspend-reason"
                            rows={3}
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="Descreva o motivo (ex.: nota lançada em duplicidade, pagamento cancelado aguardando exclusão do ADM...)"
                            className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-xs text-white placeholder:text-slate-600 focus:border-amber-500/50 outline-none resize-none"
                            required
                        />
                        {trimmed.length > 0 && trimmed.length < 5 && (
                            <p className="text-[10px] text-amber-400">Informe pelo menos 5 caracteres.</p>
                        )}
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={isSubmitting}
                            className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold transition-all"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={!canSubmit}
                            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all"
                        >
                            {isSubmitting ? (
                                <span className="material-symbols-outlined text-sm animate-spin">sync</span>
                            ) : (
                                <span className="material-symbols-outlined text-sm">pause_circle</span>
                            )}
                            Confirmar Suspensão
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default SuspendRecordModal;
