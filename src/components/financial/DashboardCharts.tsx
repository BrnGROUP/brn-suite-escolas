import React, { useMemo, useState } from 'react';
import {
    ResponsiveContainer,
    ComposedChart,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    Legend,
    Bar,
    Line,
    PieChart,
    Pie,
    Cell,
    ReferenceLine
} from 'recharts';
import Card from '../common/Card';
import { ProgramSummaryItem } from '../../hooks/useDashboard';

const COLORS = ['#137fec', '#10b981', '#f59e0b', '#06b6d4', '#f97316', '#94a3b8'];

const formatBRL = (value: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value || 0));

const formatCompactBRL = (value: number) => {
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (abs >= 1_000_000) return `${sign}R$ ${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${sign}R$ ${Math.round(abs / 1_000)}k`;
    return `${sign}R$ ${Math.round(abs)}`;
};

const ChartEmptyState: React.FC<{ message: string; icon: string }> = ({ message, icon }) => (
    <div className="flex flex-col items-center justify-center h-full w-full py-12 text-center animate-in fade-in zoom-in duration-500">
        <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center mb-4 border border-white/10">
            <span className="material-symbols-outlined text-4xl text-text-secondary opacity-40">{icon}</span>
        </div>
        <h4 className="text-white/80 font-bold text-sm mb-1.5">Sem dados no período</h4>
        <p className="text-text-secondary text-xs max-w-[260px] leading-relaxed px-4">{message}</p>
    </div>
);

interface DashboardChartsProps {
    flowData: any[];
    pieData: { name: string; value: number }[];
    pieByProgram?: { name: string; value: number }[];
    programSummary?: ProgramSummaryItem[];
    activeProgramId?: string;
    onSelectProgram?: (programId: string) => void;
}

const DashboardCharts: React.FC<DashboardChartsProps> = ({
    flowData,
    pieData,
    pieByProgram = [],
    programSummary = [],
    activeProgramId = '',
    onSelectProgram
}) => {
    const [flowWindow, setFlowWindow] = useState<'12m' | 'year' | 'all'>('all');
    const [pieMode, setPieMode] = useState<'nature' | 'program'>('nature');

    const visibleFlowData = useMemo(() => {
        if (flowWindow === '12m') {
            return flowData.slice(-12);
        }
        if (flowWindow === 'year') {
            const currentYear = new Date().getFullYear();
            const currentYearData = flowData.filter((d) => d.year === currentYear);
            return currentYearData.length > 0 ? currentYearData : flowData;
        }
        return flowData;
    }, [flowData, flowWindow]);

    const activePieData = pieMode === 'program' && pieByProgram.length > 0 ? pieByProgram : pieData;
    const pieTotal = useMemo(
        () => activePieData.reduce((sum, item) => sum + Number(item.value || 0), 0),
        [activePieData]
    );

    const hasNegativeLine = useMemo(
        () => visibleFlowData.some((d) => Number(d.saldoAcumulado || 0) < 0),
        [visibleFlowData]
    );

    return (
        <div className="flex flex-col gap-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Fluxo de Caixa */}
                <Card className="lg:col-span-2 p-5 md:p-6 flex flex-col min-h-[410px]" animate={false}>
                    <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
                        <div>
                            <h3 className="text-white font-bold text-lg leading-tight">Fluxo de Caixa</h3>
                            <p className="text-text-secondary text-xs mt-0.5">
                                Comparativo Receita vs Despesa e evolução do saldo acumulado
                            </p>
                        </div>

                        {flowData.length > 0 && (
                            <div
                                role="group"
                                aria-label="Janela do fluxo de caixa"
                                className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/25 border border-white/10"
                            >
                                {[
                                    { id: '12m' as const, label: '12 meses' },
                                    { id: 'year' as const, label: String(new Date().getFullYear()) },
                                    { id: 'all' as const, label: 'Tudo' },
                                ].map((opt) => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setFlowWindow(opt.id)}
                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                                            flowWindow === opt.id
                                                ? 'bg-primary text-white shadow'
                                                : 'text-slate-400 hover:text-white'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="flex-1 w-full min-h-[300px]">
                        {visibleFlowData.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart data={visibleFlowData}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#2d3f52" vertical={false} />
                                    <XAxis
                                        dataKey="name"
                                        stroke="#92adc9"
                                        fontSize={11}
                                        tickLine={false}
                                        axisLine={false}
                                    />
                                    <YAxis
                                        stroke="#92adc9"
                                        fontSize={11}
                                        tickLine={false}
                                        axisLine={false}
                                        width={68}
                                        tickFormatter={(value) => formatCompactBRL(Number(value || 0))}
                                    />
                                    {hasNegativeLine && (
                                        <ReferenceLine
                                            y={0}
                                            stroke="#64748b"
                                            strokeDasharray="4 4"
                                            strokeWidth={1.5}
                                        />
                                    )}
                                    <Tooltip
                                        formatter={(value: any) => formatBRL(Number(value || 0))}
                                        contentStyle={{
                                            backgroundColor: '#111a22',
                                            borderColor: '#2d3f52',
                                            borderRadius: '12px',
                                            boxShadow: '0 10px 25px -3px rgba(0,0,0,0.6)',
                                        }}
                                        itemStyle={{ color: '#fff', fontSize: '12px', fontWeight: 'bold' }}
                                        labelStyle={{
                                            color: '#94a3b8',
                                            fontSize: '10px',
                                            fontWeight: 'bold',
                                            textTransform: 'uppercase',
                                            marginBottom: '4px',
                                        }}
                                    />
                                    <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                                    <Bar dataKey="receita" fill="#10b981" radius={[4, 4, 0, 0]} name="Receita" />
                                    <Bar dataKey="despesa" fill="#ef4444" radius={[4, 4, 0, 0]} name="Despesa" />
                                    <Line
                                        type="monotone"
                                        dataKey="saldoAcumulado"
                                        stroke="#3b82f6"
                                        strokeWidth={3}
                                        name="Saldo em Conta"
                                        dot={{ r: 3.5 }}
                                        activeDot={{ r: 6 }}
                                    />
                                </ComposedChart>
                            </ResponsiveContainer>
                        ) : (
                            <ChartEmptyState
                                message="Não encontramos lançamentos financeiros com os filtros aplicados para gerar o comparativo mensal."
                                icon="bar_chart_4_bars"
                            />
                        )}
                    </div>
                </Card>

                {/* Resumo / Distribuição de Despesas */}
                <Card className="p-5 md:p-6 flex flex-col min-h-[410px]" animate={false}>
                    <div className="flex items-start justify-between gap-2 mb-4">
                        <div>
                            <h3 className="text-white font-bold text-lg leading-tight">Distribuição</h3>
                            <p className="text-text-secondary text-xs mt-0.5">
                                {pieMode === 'nature' ? 'Execução por natureza' : 'Execução por programa'}
                            </p>
                        </div>

                        {pieByProgram.length > 0 && (
                            <div
                                role="group"
                                aria-label="Modo de distribuição"
                                className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/25 border border-white/10 shrink-0"
                            >
                                <button
                                    type="button"
                                    onClick={() => setPieMode('nature')}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                                        pieMode === 'nature' ? 'bg-primary text-white shadow' : 'text-slate-400 hover:text-white'
                                    }`}
                                >
                                    Natureza
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPieMode('program')}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                                        pieMode === 'program' ? 'bg-primary text-white shadow' : 'text-slate-400 hover:text-white'
                                    }`}
                                >
                                    Programa
                                </button>
                            </div>
                        )}
                    </div>

                    {activePieData.length > 0 ? (
                        <div className="flex-1 flex flex-col justify-between gap-4">
                            <div className="relative h-[195px] w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={activePieData}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={58}
                                            outerRadius={82}
                                            paddingAngle={3}
                                            dataKey="value"
                                            stroke="none"
                                        >
                                            {activePieData.map((_entry, index) => (
                                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                            ))}
                                        </Pie>
                                        <Tooltip
                                            formatter={(value: any) => formatBRL(Number(value || 0))}
                                            contentStyle={{
                                                backgroundColor: '#111a22',
                                                border: '1px solid #2d3f52',
                                                borderRadius: '12px',
                                                boxShadow: '0 10px 25px -3px rgba(0,0,0,0.6)',
                                            }}
                                            itemStyle={{ color: '#fff', fontSize: '12px', fontWeight: 'bold' }}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>

                                {/* Total centered inside donut */}
                                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
                                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                                        Total
                                    </span>
                                    <span className="text-sm font-black text-white leading-tight mt-0.5">
                                        {formatCompactBRL(pieTotal)}
                                    </span>
                                </div>
                            </div>

                            {/* Itemized breakdown with % and R$ */}
                            <div className="flex flex-col gap-2 max-h-[150px] overflow-y-auto pr-1 custom-scrollbar">
                                {activePieData.map((item, idx) => {
                                    const pct = pieTotal > 0 ? (item.value / pieTotal) * 100 : 0;
                                    const color = COLORS[idx % COLORS.length];
                                    return (
                                        <div key={item.name} className="flex flex-col gap-1">
                                            <div className="flex items-center justify-between gap-2 text-xs">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <span
                                                        className="w-2.5 h-2.5 rounded-full shrink-0"
                                                        style={{ backgroundColor: color }}
                                                    />
                                                    <span className="text-slate-200 font-bold truncate" title={item.name}>
                                                        {item.name}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className="text-[10px] text-slate-400 font-black">
                                                        {pct.toFixed(1)}%
                                                    </span>
                                                    <span className="text-[11px] text-white font-black tabular-nums">
                                                        {formatBRL(item.value)}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="w-full h-1 rounded-full bg-white/5 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full"
                                                    style={{ width: `${Math.min(100, pct)}%`, backgroundColor: color }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ) : (
                        <ChartEmptyState
                            message="A distribuição de despesas será exibida assim que houver pagamentos registrados."
                            icon="pie_chart"
                        />
                    )}
                </Card>
            </div>

            {/* Executive Panel: Execução por Programa */}
            {programSummary.length > 0 && (
                <Card className="p-5 md:p-6 flex flex-col gap-4" animate={false}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 className="text-white font-bold text-base leading-tight">Execução por Programa</h3>
                            <p className="text-text-secondary text-xs mt-0.5">
                                Recursos disponíveis vs execução e saldo atual em cada programa
                                {onSelectProgram ? ' — clique para filtrar' : ''}
                            </p>
                        </div>
                        {activeProgramId && onSelectProgram && (
                            <button
                                type="button"
                                onClick={() => onSelectProgram('')}
                                className="text-[10px] font-black uppercase tracking-wider text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
                            >
                                <span className="material-symbols-outlined text-sm">close</span>
                                Limpar programa
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        {programSummary.slice(0, 9).map((prog) => {
                            const isNeg = prog.saldo < 0;
                            const isSelected = activeProgramId === prog.id;
                            const available = prog.repasses + prog.reprogramado;
                            const barPct = Math.min(100, Math.max(0, prog.executionPct));

                            return (
                                <button
                                    key={prog.id}
                                    type="button"
                                    disabled={!onSelectProgram || prog.id === 'sem-programa'}
                                    onClick={() => onSelectProgram?.(isSelected ? '' : prog.id)}
                                    className={`text-left p-3.5 rounded-2xl border transition-all flex flex-col gap-2 ${
                                        isSelected
                                            ? 'bg-primary/15 border-primary/50 ring-1 ring-primary/40'
                                            : isNeg
                                                ? 'bg-rose-500/[0.04] border-rose-500/20 hover:border-rose-500/40'
                                                : 'bg-white/[0.02] border-white/10 hover:border-white/20 hover:bg-white/[0.04]'
                                    } disabled:cursor-default`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-black text-white truncate" title={prog.name}>
                                            {prog.name}
                                        </span>
                                        <span
                                            className={`text-[10px] font-black px-1.5 py-0.5 rounded shrink-0 ${
                                                isNeg
                                                    ? 'bg-rose-500/20 text-rose-300'
                                                    : 'bg-white/5 text-slate-300'
                                            }`}
                                        >
                                            {prog.executionPct}%
                                        </span>
                                    </div>

                                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                                        <div
                                            className={`h-full rounded-full ${
                                                isNeg ? 'bg-rose-500' : prog.executionPct >= 80 ? 'bg-amber-400' : 'bg-emerald-400'
                                            }`}
                                            style={{ width: `${barPct}%` }}
                                        />
                                    </div>

                                    <div className="flex items-center justify-between gap-2 text-[10px] tabular-nums">
                                        <span className="text-slate-400 truncate">
                                            Disp: <strong className="text-slate-200">{formatCompactBRL(available)}</strong>
                                            {' • '}
                                            Exec: <strong className="text-slate-200">{formatCompactBRL(prog.despesa)}</strong>
                                        </span>
                                        <span className={`font-black shrink-0 ${isNeg ? 'text-rose-400' : 'text-emerald-400'}`}>
                                            {formatBRL(prog.saldo)}
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </Card>
            )}
        </div>
    );
};

export default DashboardCharts;
