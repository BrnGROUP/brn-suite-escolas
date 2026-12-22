import React from 'react';
import { VaultQuickFilter } from '../../lib/documentSafeUtils';

interface VaultStatsCardsProps {
    totalFiltered: number;
    totalOverall: number;
    validated: number;
    issues: number;
    pending: number;
    fullPackets: number;
    activeQuick: VaultQuickFilter;
    onSelectQuick: (q: VaultQuickFilter) => void;
}

export const VaultStatsCards: React.FC<VaultStatsCardsProps> = ({
    totalFiltered,
    totalOverall,
    validated,
    issues,
    pending,
    fullPackets,
    activeQuick,
    onSelectQuick,
}) => {
    const base = totalFiltered || 1;
    const pct = (n: number) => Math.round((n / base) * 100);

    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <button
                type="button"
                onClick={() => onSelectQuick('all')}
                className={`text-left bg-card-dark/50 border p-5 rounded-2xl flex flex-col gap-2 transition-all hover:border-cyan-500/40 ${
                    activeQuick === 'all' ? 'border-cyan-500/40 ring-1 ring-cyan-500/20' : 'border-white/5'
                }`}
            >
                <div className="flex justify-between items-center">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        Arquivos no Recorte
                    </span>
                    <span className="material-symbols-outlined text-cyan-400 text-xl">inventory_2</span>
                </div>
                <div className="flex items-baseline gap-2">
                    <span className="text-2xl sm:text-3xl font-black text-white">{totalFiltered}</span>
                    {totalFiltered !== totalOverall && (
                        <span className="text-[11px] font-bold text-slate-500">de {totalOverall}</span>
                    )}
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 font-bold mt-1">
                    <span className="text-emerald-400 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[13px]">folder_zip</span>
                        {fullPackets} Prest. Completa
                    </span>
                    <span>100%</span>
                </div>
            </button>

            <button
                type="button"
                onClick={() => onSelectQuick(activeQuick === 'validated' ? 'all' : 'validated')}
                className={`text-left bg-emerald-500/[0.04] border p-5 rounded-2xl flex flex-col gap-2 transition-all hover:border-emerald-500/40 ${
                    activeQuick === 'validated' ? 'border-emerald-500/50 ring-1 ring-emerald-500/25' : 'border-emerald-500/15'
                }`}
            >
                <div className="flex justify-between items-center">
                    <span className="text-[10px] font-black text-emerald-400/80 uppercase tracking-widest">
                        Validados (5/5)
                    </span>
                    <span className="material-symbols-outlined text-emerald-400 text-xl">verified</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                    <span className="text-2xl sm:text-3xl font-black text-emerald-400">{validated}</span>
                    <span className="text-xs font-black text-emerald-400/80">{pct(validated)}%</span>
                </div>
                <div className="h-1.5 w-full bg-emerald-500/10 rounded-full overflow-hidden mt-1">
                    <div
                        className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                        style={{ width: `${pct(validated)}%` }}
                    />
                </div>
            </button>

            <button
                type="button"
                onClick={() => onSelectQuick(activeQuick === 'issues' ? 'all' : 'issues')}
                className={`text-left bg-amber-500/[0.04] border p-5 rounded-2xl flex flex-col gap-2 transition-all hover:border-amber-500/40 ${
                    activeQuick === 'issues' ? 'border-amber-500/50 ring-1 ring-amber-500/25' : 'border-amber-500/15'
                }`}
            >
                <div className="flex justify-between items-center">
                    <span className="text-[10px] font-black text-amber-400/80 uppercase tracking-widest">
                        Com Ressalvas
                    </span>
                    <span className="material-symbols-outlined text-amber-400 text-xl">gpp_maybe</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                    <span className="text-2xl sm:text-3xl font-black text-amber-400">{issues}</span>
                    <span className="text-xs font-black text-amber-400/80">{pct(issues)}%</span>
                </div>
                <div className="h-1.5 w-full bg-amber-500/10 rounded-full overflow-hidden mt-1">
                    <div
                        className="h-full bg-amber-500 rounded-full transition-all duration-300"
                        style={{ width: `${pct(issues)}%` }}
                    />
                </div>
            </button>

            <button
                type="button"
                onClick={() => onSelectQuick(activeQuick === 'pending' ? 'all' : 'pending')}
                className={`text-left bg-sky-500/[0.04] border p-5 rounded-2xl flex flex-col gap-2 transition-all hover:border-sky-500/40 ${
                    activeQuick === 'pending' ? 'border-sky-500/50 ring-1 ring-sky-500/25' : 'border-white/5'
                }`}
            >
                <div className="flex justify-between items-center">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        Pendentes
                    </span>
                    <span className="material-symbols-outlined text-sky-400 text-xl">pending_actions</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                    <span className="text-2xl sm:text-3xl font-black text-white">{pending}</span>
                    <span className="text-xs font-black text-slate-400">{pct(pending)}%</span>
                </div>
                <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden mt-1">
                    <div
                        className="h-full bg-sky-500 rounded-full transition-all duration-300"
                        style={{ width: `${pct(pending)}%` }}
                    />
                </div>
            </button>
        </div>
    );
};
