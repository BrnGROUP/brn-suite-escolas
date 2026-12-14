import React from 'react';
import Card from '../common/Card';

interface DashboardStatsProps {
    stats: {
        totalDisponivel: number;
        reprogramado: number;
        repasses: number;
        rendimentos: number;
        despesa: number;
        tarifas: number;
        impostosDevolucoes: number;
        reembolsos?: number;
    };
    loading: boolean;
}

const DashboardStats: React.FC<DashboardStatsProps> = ({ stats, loading }) => {
    const formatCurrency = (val: number) =>
        val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    if (loading) {
        return (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
                {[1, 2, 3, 4].map((i) => (
                    <Card key={i} className="h-32 animate-pulse p-5 flex flex-col gap-3">
                        <div className="h-2.5 w-24 bg-white/5 rounded" />
                        <div className="h-7 w-36 bg-white/10 rounded" />
                        <div className="h-2 w-28 bg-white/5 rounded mt-auto" />
                    </Card>
                ))}
            </div>
        );
    }

    const isNegativeBalance = stats.totalDisponivel < 0;
    const totalRecursos = Math.max(0, stats.repasses + stats.reprogramado + stats.rendimentos + (stats.reembolsos || 0));
    const executionPct = totalRecursos > 0
        ? Math.round((stats.despesa / totalRecursos) * 100)
        : (stats.despesa > 0 ? 100 : 0);
    const barWidthPct = Math.min(100, Math.max(0, executionPct));

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-5">
            {/* 1. Saldo Total */}
            <Card
                className={`p-5 flex flex-col justify-between gap-2 relative overflow-hidden group border shadow-xl ${
                    isNegativeBalance
                        ? 'border-rose-500/35 bg-rose-500/[0.06]'
                        : 'border-blue-500/20 bg-blue-500/[0.05]'
                }`}
                animate={false}
            >
                <div className="absolute -right-2 -bottom-2 opacity-10 group-hover:opacity-20 transition-opacity pointer-events-none">
                    <span className={`material-symbols-outlined text-7xl ${isNegativeBalance ? 'text-rose-400' : 'text-blue-400'}`}>
                        account_balance
                    </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                    <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest truncate">
                        Saldo Total
                    </p>
                    {isNegativeBalance ? (
                        <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/35 text-rose-300 text-[9px] font-black uppercase tracking-wider shrink-0">
                            Déficit
                        </span>
                    ) : (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 text-[9px] font-black uppercase tracking-wider shrink-0">
                            Disponível
                        </span>
                    )}
                </div>

                <h3
                    className={`text-xl md:text-2xl xl:text-[28px] font-black tracking-tight leading-none ${
                        isNegativeBalance ? 'text-rose-400' : 'text-white'
                    }`}
                >
                    {formatCurrency(stats.totalDisponivel)}
                </h3>

                <div className="flex flex-col gap-0.5 pt-1">
                    {stats.reembolsos !== undefined && stats.reembolsos > 0 ? (
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-300 font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                            <span className="truncate">Reembolsos: {formatCurrency(stats.reembolsos)}</span>
                        </div>
                    ) : (
                        <span className="text-[10px] text-slate-400 font-semibold truncate">
                            {isNegativeBalance ? 'Execução acima dos recursos no filtro' : 'Saldo consolidado em conta'}
                        </span>
                    )}
                </div>
            </Card>

            {/* 2. Novos Repasses */}
            <Card
                className="p-5 flex flex-col justify-between gap-2 relative overflow-hidden group border border-emerald-500/20 bg-emerald-500/[0.05] shadow-xl"
                animate={false}
            >
                <div className="absolute -right-2 -bottom-2 opacity-10 group-hover:opacity-20 transition-opacity pointer-events-none">
                    <span className="material-symbols-outlined text-7xl text-emerald-400">trending_up</span>
                </div>

                <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest truncate">
                    Novos Repasses
                </p>
                <h3 className="text-white text-xl md:text-2xl xl:text-[28px] font-black tracking-tight leading-none">
                    {formatCurrency(stats.repasses)}
                </h3>
                <span className="text-[10px] text-emerald-300/80 font-semibold pt-1 truncate">
                    Recebimentos no período selecionado
                </span>
            </Card>

            {/* 3. Reserva & Rendimentos */}
            <Card
                className="p-5 flex flex-col justify-between gap-2 relative overflow-hidden group border border-amber-500/20 bg-amber-500/[0.05] shadow-xl"
                animate={false}
            >
                <div className="absolute -right-2 -bottom-2 opacity-10 group-hover:opacity-20 transition-opacity pointer-events-none">
                    <span className="material-symbols-outlined text-7xl text-amber-400">savings</span>
                </div>

                <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest truncate">
                    Reserva &amp; Rendimentos
                </p>
                <h3 className="text-white text-xl md:text-2xl xl:text-[28px] font-black tracking-tight leading-none">
                    {formatCurrency(stats.reprogramado + stats.rendimentos)}
                </h3>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-1">
                    <span className="inline-flex items-center gap-1.5 text-[10px] text-slate-300 font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                        Reprog: {formatCurrency(stats.reprogramado)}
                    </span>
                    {stats.rendimentos > 0 && (
                        <span className="inline-flex items-center gap-1.5 text-[10px] text-slate-300 font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-yellow-400 shrink-0" />
                            Rend: {formatCurrency(stats.rendimentos)}
                        </span>
                    )}
                </div>
            </Card>

            {/* 4. Execução (Saídas) */}
            <Card
                className="p-5 flex flex-col justify-between gap-2 relative overflow-hidden group border border-red-500/20 bg-red-500/[0.05] shadow-xl"
                animate={false}
            >
                <div className="absolute -right-2 -bottom-2 opacity-10 group-hover:opacity-20 transition-opacity pointer-events-none">
                    <span className="material-symbols-outlined text-7xl text-red-400">trending_down</span>
                </div>

                <div className="flex items-center justify-between gap-2">
                    <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest truncate">
                        Execução (Saídas)
                    </p>
                    <span
                        className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider shrink-0 border ${
                            executionPct > 100
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/35'
                                : 'bg-white/5 text-slate-300 border-white/10'
                        }`}
                        title="Percentual executado em relação aos recursos disponíveis (Repasses + Reserva + Rendimentos)"
                    >
                        {executionPct}% exec.
                    </span>
                </div>

                <h3 className="text-white text-xl md:text-2xl xl:text-[28px] font-black tracking-tight leading-none">
                    {formatCurrency(stats.despesa)}
                </h3>

                <div className="flex flex-col gap-1.5 pt-1">
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                            className={`h-full rounded-full transition-all duration-500 ${
                                executionPct > 100 ? 'bg-rose-500' : executionPct >= 80 ? 'bg-amber-400' : 'bg-emerald-400'
                            }`}
                            style={{ width: `${barWidthPct}%` }}
                        />
                    </div>
                    <span className="text-[10px] text-slate-400 font-semibold truncate">
                        Tarifas: {formatCurrency(stats.tarifas)}
                        {stats.impostosDevolucoes > 0 ? ` • Imp/Dev: ${formatCurrency(stats.impostosDevolucoes)}` : ''}
                    </span>
                </div>
            </Card>
        </div>
    );
};

export default DashboardStats;
