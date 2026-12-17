import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabaseClient';
import { formatCurrency } from '../../lib/printUtils';
import { calculateContractExecutedValue, checkContractLinkWarnings } from '../../lib/contractStatusHelper';

interface LinkContractEntryModalProps {
    isOpen: boolean;
    onClose: () => void;
    contract: any | null;
    onLinkEntry: (contract: any, entry: any) => Promise<void>;
}

const formatDateShort = (iso?: string | null) => {
    if (!iso) return '---';
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

const LinkContractEntryModal: React.FC<LinkContractEntryModalProps> = ({
    isOpen,
    onClose,
    contract,
    onLinkEntry,
}) => {
    const [search, setSearch] = useState('');
    const [linkingId, setLinkingId] = useState<string | null>(null);

    const { data: candidates = [], isLoading } = useQuery({
        queryKey: ['unlinked_contract_entries', contract?.id, contract?.school_id, contract?.supplier_id],
        queryFn: async () => {
            if (!contract?.school_id || !contract?.supplier_id) return [];
            const { data, error } = await supabase
                .from('financial_entries')
                .select('id, date, invoice_date, payment_date, description, value, document_number, status, is_suspended')
                .eq('school_id', contract.school_id)
                .eq('supplier_id', contract.supplier_id)
                .eq('type', 'Saída')
                .is('contract_id', null)
                .neq('is_suspended', true)
                .neq('status', 'Estornado')
                .order('date', { ascending: false });

            if (error) throw error;
            return data || [];
        },
        enabled: isOpen && !!contract?.id,
    });

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return candidates;
        return candidates.filter((e: any) =>
            String(e.description || '').toLowerCase().includes(q) ||
            String(e.document_number || '').toLowerCase().includes(q) ||
            formatCurrency(Math.abs(Number(e.value) || 0)).toLowerCase().includes(q)
        );
    }, [candidates, search]);

    if (!isOpen || !contract) return null;

    const currentExecuted = calculateContractExecutedValue(contract.financial_entries);
    const total = Math.abs(Number(contract.total_value) || 0);
    const remaining = Math.max(0, Number((total - currentExecuted).toFixed(2)));

    const handleLink = async (entry: any) => {
        setLinkingId(entry.id);
        try {
            await onLinkEntry(contract, entry);
            onClose();
        } finally {
            setLinkingId(null);
        }
    };

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="w-full max-w-2xl bg-[#0f172a] border border-cyan-500/30 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-in zoom-in-95 duration-150">
                <div className="p-5 border-b border-white/5 bg-cyan-500/[0.06] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined">add_link</span>
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-black text-white uppercase tracking-wider">Vincular Lançamento ao Contrato</h3>
                            <p className="text-xs text-slate-400 truncate">
                                {contract.suppliers?.name} • {contract.contract_number ? `Nº ${contract.contract_number}` : 'Sem número'} • Vigência: {formatDateShort(contract.start_date)} a {formatDateShort(contract.end_date)} • Saldo: <strong className="text-emerald-400">{formatCurrency(remaining)}</strong>
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Fechar modal"
                        className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center"
                    >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                </div>

                <div className="p-5 space-y-4 overflow-y-auto custom-scrollbar">
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar lançamento por descrição, NF ou valor..."
                        className="w-full h-11 bg-black/40 border border-white/10 rounded-xl px-4 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 outline-none"
                    />

                    {isLoading ? (
                        <div className="py-12 text-center text-slate-400 flex flex-col items-center gap-2">
                            <div className="w-7 h-7 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
                            <span className="text-xs">Buscando lançamentos disponíveis...</span>
                        </div>
                    ) : filtered.length === 0 ? (
                        <div className="py-12 text-center text-slate-500 space-y-1.5">
                            <span className="material-symbols-outlined text-4xl opacity-30">link_off</span>
                            <p className="text-sm font-bold text-slate-300">Nenhum lançamento disponível para vincular</p>
                            <p className="text-xs text-slate-500 max-w-md mx-auto">
                                Apenas lançamentos de saída desta escola e deste mesmo fornecedor que ainda não possuem contrato vinculado aparecem aqui.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-2.5">
                            {filtered.map((entry: any) => {
                                const refDate = entry.payment_date || entry.invoice_date || entry.date;
                                const check = checkContractLinkWarnings(contract, refDate, Math.abs(Number(entry.value) || 0), {
                                    executedExcludingSelf: currentExecuted,
                                });
                                return (
                                    <div
                                        key={entry.id}
                                        className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-cyan-500/40 transition-all space-y-2"
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-black text-white uppercase truncate">
                                                    {entry.description || 'Lançamento sem descrição'}
                                                </p>
                                                <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] text-slate-400 font-bold">
                                                    <span>Data: {formatDateShort(refDate)}</span>
                                                    {entry.document_number && <span>• NF {entry.document_number}</span>}
                                                    <span>• {entry.status}</span>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3 shrink-0">
                                                <span className="text-sm font-black text-white font-mono">
                                                    {formatCurrency(Math.abs(Number(entry.value) || 0))}
                                                </span>
                                                <button
                                                    type="button"
                                                    disabled={linkingId !== null}
                                                    onClick={() => handleLink(entry)}
                                                    className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all"
                                                >
                                                    {linkingId === entry.id ? (
                                                        <span className="material-symbols-outlined text-sm animate-spin">sync</span>
                                                    ) : (
                                                        <span className="material-symbols-outlined text-sm">link</span>
                                                    )}
                                                    Vincular
                                                </button>
                                            </div>
                                        </div>

                                        {check.warnings.length > 0 && (
                                            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-1">
                                                {check.warnings.map((w, i) => (
                                                    <p key={i} className="text-[11px] text-amber-200 flex items-start gap-1.5 leading-snug">
                                                        <span className="material-symbols-outlined text-[14px] text-amber-400 shrink-0 mt-0.5">warning</span>
                                                        <span>{w}</span>
                                                    </p>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default LinkContractEntryModal;
