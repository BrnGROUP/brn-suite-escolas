
import React from 'react';
import { getSchoolStatus, SCHOOL_STATUS_FILTER_OPTIONS } from '../../lib/schoolStatus';

interface FilterBarProps {
    filters: any;
    setFilters: (filters: any) => void;
    showFilters: boolean;
    setShowFilters: (show: boolean) => void;
    quickFilter: string;
    setQuickFilter: (filter: string) => void;
    auxData: {
        schools: any[];
        programs: any[];
        rubrics: any[];
        suppliers: any[];
        periods: any[];
    };
    onPrintReport: () => void;
}

const FilterBar: React.FC<FilterBarProps> = ({
    filters,
    setFilters,
    showFilters,
    setShowFilters,
    quickFilter,
    setQuickFilter,
    auxData,
    onPrintReport
}) => {
    const [supplierSearch, setSupplierSearch] = React.useState('');
    const [selectedPeriod, setSelectedPeriod] = React.useState('');

    const clearFilters = () => {
        setFilters({
            schoolStatus: 'ativa',
            school: '',
            program: '',
            rubric: '',
            supplier: '',
            startDate: '',
            endDate: '',
            nature: '',
            search: ''
        });
        setSupplierSearch('');
        setSelectedPeriod('');
    };

    const filteredSuppliers = React.useMemo(() => {
        if (!supplierSearch) return auxData.suppliers;
        const s = supplierSearch.toLowerCase().trim();
        const sClean = s.replace(/[^\d]/g, '');

        return auxData.suppliers.filter((supp: any) => {
            if (supp.id === filters.supplier) return true;

            const matchName = supp.name?.toLowerCase().includes(s);
            let matchCnpj = false;

            if (supp.cnpj) {
                if (supp.cnpj.toLowerCase().includes(s)) {
                    matchCnpj = true;
                } else if (sClean.length > 0) {
                    const cnpjClean = supp.cnpj.replace(/[^\d]/g, '');
                    if (cnpjClean.includes(sClean)) {
                        matchCnpj = true;
                    }
                }
            }

            return matchName || matchCnpj;
        });
    }, [auxData.suppliers, supplierSearch, filters.supplier]);

    const activeAdvancedCount = React.useMemo(() => {
        let count = 0;
        if (filters.schoolStatus && filters.schoolStatus !== 'ativa') count += 1;
        if (filters.school) count += 1;
        if (filters.program) count += 1;
        if (filters.rubric) count += 1;
        if (filters.supplier) count += 1;
        if (filters.startDate || filters.endDate) count += 1;
        if (filters.nature) count += 1;
        return count;
    }, [filters]);

    const flowFilters = [
        {
            id: 'all',
            label: 'Todos',
            icon: 'list_alt',
            activeClass: 'bg-white text-slate-950 border-white shadow-sm',
            iconInactiveClass: 'text-slate-400',
        },
        {
            id: 'entradas',
            label: 'Entradas',
            icon: 'arrow_downward',
            activeClass: 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-500/20',
            iconInactiveClass: 'text-emerald-400',
        },
        {
            id: 'saidas',
            label: 'Saídas',
            icon: 'arrow_upward',
            activeClass: 'bg-rose-500 text-white border-rose-400 shadow-lg shadow-rose-500/20',
            iconInactiveClass: 'text-rose-400',
        },
        {
            id: 'pending',
            label: 'Pendentes',
            icon: 'schedule',
            activeClass: 'bg-amber-400 text-slate-950 border-amber-300 shadow-lg shadow-amber-400/20',
            iconInactiveClass: 'text-amber-400',
        },
    ];

    const auditFilters = [
        {
            id: 'prestacao_contas',
            label: 'Prestação de Contas',
            icon: 'description',
            activeClass: 'bg-sky-500 text-slate-950 border-sky-400 shadow-lg shadow-sky-500/20',
            iconInactiveClass: 'text-sky-400',
        },
        {
            id: 'missing_info',
            label: 'Sem Comprovante',
            title: 'Sem dados de pagamento ou comprovante anexado',
            icon: 'warning',
            activeClass: 'bg-orange-500 text-white border-orange-400 shadow-lg shadow-orange-500/20',
            iconInactiveClass: 'text-orange-400',
        },
        {
            id: 'with_notes',
            label: 'Com Avisos',
            icon: 'notification_important',
            activeClass: 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/20',
            iconInactiveClass: 'text-amber-400',
        },
        {
            id: 'rateio',
            label: 'Rateios',
            icon: 'call_split',
            activeClass: 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-lg shadow-cyan-500/20',
            iconInactiveClass: 'text-cyan-400',
        },
        {
            id: 'suspended',
            label: 'Suspensos',
            title: 'Lançamentos suspensos (excluídos dos cálculos, aguardando revisão do ADM)',
            icon: 'pause_circle',
            activeClass: 'bg-rose-500 text-white border-rose-400 shadow-lg shadow-rose-500/20',
            iconInactiveClass: 'text-rose-400',
        },
    ];

    const bankingFilters = [
        {
            id: 'repasses',
            label: 'Repasses',
            icon: 'account_balance',
            activeClass: 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-500/20',
            iconInactiveClass: 'text-emerald-400',
        },
        {
            id: 'tarifas',
            label: 'Tarifas',
            icon: 'receipt_long',
            activeClass: 'bg-amber-600 text-white border-amber-500 shadow-lg shadow-amber-600/20',
            iconInactiveClass: 'text-amber-500',
        },
        {
            id: 'rendimentos',
            label: 'Rendimentos',
            icon: 'trending_up',
            activeClass: 'bg-orange-500 text-white border-orange-400 shadow-lg shadow-orange-500/20',
            iconInactiveClass: 'text-orange-400',
        },
    ];

    const renderChip = (item: {
        id: string;
        label: string;
        title?: string;
        icon: string;
        activeClass: string;
        iconInactiveClass: string;
    }) => {
        const isActive = quickFilter === item.id;
        return (
            <button
                key={item.id}
                type="button"
                title={item.title || item.label}
                aria-pressed={isActive}
                onClick={() => setQuickFilter(item.id)}
                className={`h-8 px-3 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all border inline-flex items-center gap-1.5 shrink-0 ${
                    isActive
                        ? item.activeClass
                        : 'bg-[#111a22] text-slate-300 border-white/10 hover:text-white hover:border-white/20 hover:bg-white/[0.06]'
                }`}
            >
                <span className={`material-symbols-outlined text-[15px] leading-none ${isActive ? '' : item.iconInactiveClass}`}>
                    {item.icon}
                </span>
                <span>{item.label}</span>
            </button>
        );
    };

    return (
        <div className="flex flex-col gap-3">
            {/* Row 1: Primary Flow Control + Inline Quick Search + Advanced Filters Action */}
            <div className="flex flex-wrap items-center gap-2.5">
                <div
                    role="group"
                    aria-label="Filtros principais de fluxo"
                    className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-[#111a22] border border-white/10 shrink-0"
                >
                    {flowFilters.map((item) => {
                        const isActive = quickFilter === item.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                aria-pressed={isActive}
                                onClick={() => setQuickFilter(item.id)}
                                className={`h-8 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-all border inline-flex items-center gap-1.5 ${
                                    isActive
                                        ? item.activeClass
                                        : 'bg-transparent text-slate-400 border-transparent hover:text-white hover:bg-white/5'
                                }`}
                            >
                                <span className={`material-symbols-outlined text-[15px] leading-none ${isActive ? '' : item.iconInactiveClass}`}>
                                    {item.icon}
                                </span>
                                <span>{item.label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* Compact Inline Search Input */}
                <div className="relative flex-1 min-w-[200px] sm:min-w-[240px] lg:max-w-[340px] xl:max-w-[380px]">
                    <span
                        className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                        style={{ fontSize: '16px' }}
                    >
                        search
                    </span>
                    <input
                        type="text"
                        aria-label="Pesquisar Lançamento"
                        value={filters.search}
                        onChange={e => setFilters({ ...filters, search: e.target.value })}
                        placeholder="Pesquisar descrição, valor, NF, fornecedor..."
                        className="w-full h-9 bg-[#111a22] text-white text-xs pl-9 pr-8 rounded-xl border border-white/10 outline-none focus:border-primary placeholder:text-slate-500 transition-colors"
                    />
                    {filters.search && (
                        <button
                            type="button"
                            aria-label="Limpar pesquisa"
                            title="Limpar pesquisa"
                            onClick={() => setFilters({ ...filters, search: '' })}
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                        >
                            <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>close</span>
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-2 ml-auto shrink-0">
                    {filters.schoolStatus && filters.schoolStatus !== 'ativa' && (
                        <span className="h-9 px-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] font-black uppercase tracking-wider whitespace-nowrap inline-flex items-center">
                            {SCHOOL_STATUS_FILTER_OPTIONS.find(o => o.value === filters.schoolStatus)?.label}
                        </span>
                    )}

                    <button
                        type="button"
                        onClick={() => setShowFilters(!showFilters)}
                        className={`h-9 px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all border inline-flex items-center gap-2 ${
                            showFilters
                                ? 'bg-primary text-white border-primary shadow-lg shadow-primary/20'
                                : 'bg-white/5 text-white border-white/10 hover:bg-white/10'
                        }`}
                    >
                        <span className="material-symbols-outlined text-[17px] leading-none">
                            {showFilters ? 'close' : 'tune'}
                        </span>
                        <span>{showFilters ? 'Fechar Filtros' : 'Filtros Avançados'}</span>
                        {!showFilters && activeAdvancedCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-primary text-white text-[10px] font-black leading-none">
                                {activeAdvancedCount}
                            </span>
                        )}
                    </button>
                </div>
            </div>

            {/* Row 2: Secondary Audit & Banking Quick Filters (Responsive Wrap) */}
            <div className="flex flex-wrap items-center gap-1.5">
                <div role="group" aria-label="Filtros de auditoria e prestação" className="flex flex-wrap items-center gap-1.5">
                    {auditFilters.map(renderChip)}
                </div>

                <span className="hidden lg:inline-block w-px h-5 bg-white/10 mx-1" aria-hidden="true" />

                <div role="group" aria-label="Filtros bancários" className="flex flex-wrap items-center gap-1.5">
                    {bankingFilters.map(renderChip)}
                </div>

                {quickFilter !== 'all' && (
                    <button
                        type="button"
                        onClick={() => setQuickFilter('all')}
                        className="h-8 px-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider text-slate-400 hover:text-white hover:bg-white/5 transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                    >
                        <span className="material-symbols-outlined text-[14px]">restart_alt</span>
                        Ver Todos
                    </button>
                )}
            </div>

            {showFilters && (
                <div className="bg-[#111a22] border border-surface-border rounded-2xl p-4 md:p-6 grid grid-cols-1 md:grid-cols-4 lg:grid-cols-6 gap-6 items-end animate-in fade-in slide-in-from-top-4">
                    <div className="flex flex-col gap-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Status das Escolas</label>
                        <select title="Filtrar por Status das Escolas" aria-label="Filtrar por Status das Escolas"
                            value={filters.schoolStatus || 'ativa'}
                            onChange={e => setFilters({ ...filters, schoolStatus: e.target.value, school: '' })}
                            className="w-full bg-[#1c2936] text-white text-xs h-10 px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
                        >
                            {SCHOOL_STATUS_FILTER_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                        </select>
                    </div>
                    <div className="flex flex-col gap-2">
                        <label htmlFor="entries_school_filter" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Escola</label>
                        <select
                            id="entries_school_filter"
                            title="Filtrar por Escola"
                            aria-label="Filtrar por Escola"
                            value={filters.school}
                            onChange={e => setFilters({ ...filters, school: e.target.value })}
                            className="w-full bg-[#1c2936] text-white text-xs h-10 px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
                        >
                            <option value="">Todas as Escolas ({SCHOOL_STATUS_FILTER_OPTIONS.find(o => o.value === (filters.schoolStatus || 'ativa'))?.label})</option>
                            {auxData.schools.map((s: any, i: number) => {
                                const st = getSchoolStatus(s);
                                const suffix = st === 'isolada' ? ' [Isolada]' : st === 'inativa' ? ' [Inativa]' : '';
                                return <option key={s.id || `school-${i}`} value={s.id}>{s.name}{suffix}</option>;
                            })}
                        </select>
                    </div>
                    <div className="flex flex-col gap-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Programa / Recurso</label>
                        <select title="Filtrar por Programa" aria-label="Filtrar por Programa"
                            value={filters.program}
                            onChange={e => setFilters({ ...filters, program: e.target.value, rubric: '' })}
                            className="w-full bg-[#1c2936] text-white text-xs h-10 px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
                        >
                            <option value="">Todos</option>
                            {auxData.programs.map((p, i) => <option key={p.id || `prog-${i}`} value={p.id}>{p.name}</option>)}
                        </select>
                    </div>
                    <div className="flex flex-col gap-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Rubrica</label>
                        <select title="Filtrar por Rubrica" aria-label="Filtrar por Rubrica"
                            value={filters.rubric}
                            onChange={e => setFilters({ ...filters, rubric: e.target.value })}
                            className="w-full bg-[#1c2936] text-white text-xs h-10 px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
                        >
                            <option value="">Todas</option>
                            <option value="none">Nenhuma / Natureza Direta</option>
                            {auxData.rubrics
                                .filter(r => !filters.program || r.program_id === filters.program)
                                .filter(r => !filters.school || !r.school_id || r.school_id === filters.school)
                                .map((r, i) => <option key={r.id || `rubric-${i}`} value={r.id}>{r.name}</option>)}
                        </select>
                    </div>
                    <div className="flex flex-col gap-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Período</label>
                        <select title="Selecionar Período Pré-definido" aria-label="Selecionar Período Pré-definido"
                            value={selectedPeriod}
                            onChange={(e) => {
                                const val = e.target.value;
                                setSelectedPeriod(val);
                                if (!val) {
                                    setFilters({ ...filters, startDate: '', endDate: '' });
                                    return;
                                }
                                const year = parseInt(val.match(/\d{4}/)?.[0] || new Date().getFullYear().toString());
                                if (val.includes('1º') || val.includes('.1')) {
                                    setFilters({ ...filters, startDate: `${year}-01-01`, endDate: `${year}-06-30` });
                                } else if (val.includes('2º') || val.includes('.2')) {
                                    setFilters({ ...filters, startDate: `${year}-07-01`, endDate: `${year}-12-31` });
                                } else {
                                    setFilters({ ...filters, startDate: `${year}-01-01`, endDate: `${year}-12-31` });
                                }
                            }}
                            className="bg-[#1c2936] text-white text-xs h-10 px-3 rounded-xl border border-white/10 outline-none focus:border-primary"
                        >
                            <option value="">Personalizado...</option>
                            {auxData.periods.map((p, i) => <option key={p.id || `period-${i}`} value={p.name}>{p.name}</option>)}
                        </select>
                    </div>
                    <div className="flex flex-col gap-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Data Inicial</label>
                        <input type="date" aria-label="Data Inicial" value={filters.startDate} onChange={e => setFilters({ ...filters, startDate: e.target.value })} className="w-full bg-[#1c2936] text-white text-xs h-10 px-3 rounded-xl border border-white/10 outline-none focus:border-primary" />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Data Final</label>
                        <input type="date" aria-label="Data Final" value={filters.endDate} onChange={e => setFilters({ ...filters, endDate: e.target.value })} className="w-full bg-[#1c2936] text-white text-xs h-10 px-3 rounded-xl border border-white/10 outline-none focus:border-primary" />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Natureza</label>
                        <select title="Filtrar por Natureza" aria-label="Filtrar por Natureza" value={filters.nature} onChange={e => setFilters({ ...filters, nature: e.target.value })} className="w-full bg-[#1c2936] text-white text-xs h-10 px-3 rounded-xl border border-white/10 outline-none focus:border-primary">
                            <option value="">Todas</option>
                            <option value="Custeio">Custeio</option>
                            <option value="Capital">Capital</option>
                        </select>
                    </div>
                    <div className="flex flex-col gap-2 relative min-w-0">
                        <div className="flex justify-between items-center gap-2 px-1 min-w-0">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest shrink-0">Fornecedor</label>
                            <div className="relative flex-1 max-w-[115px] min-w-[72px]">
                                <input
                                    type="text"
                                    placeholder="Buscar..."
                                    value={supplierSearch}
                                    onChange={e => setSupplierSearch(e.target.value)}
                                    className="w-full bg-[#1c2936]/50 border border-white/5 rounded-lg h-6 px-2 pl-6 text-[10px] text-white outline-none focus:border-primary transition-colors placeholder:text-slate-600"
                                />
                                <span className="material-symbols-outlined absolute left-1.5 top-1 text-[12px] text-slate-500">search</span>
                            </div>
                        </div>
                        <select title="Filtrar por Fornecedor" aria-label="Filtrar por Fornecedor" value={filters.supplier} onChange={e => setFilters({ ...filters, supplier: e.target.value })} className="w-full bg-[#1c2936] text-white text-xs h-10 px-3 rounded-xl border border-white/10 outline-none focus:border-primary">
                            <option value="">Todos</option>
                            {filteredSuppliers.map((s: any, i: number) => <option key={s.id || `supplier-${i}`} value={s.id}>{s.name}{s.cnpj ? ` (${s.cnpj})` : ''}</option>)}
                        </select>
                    </div>
                    <div className="md:col-span-3 lg:col-span-2 lg:col-start-5 grid grid-cols-2 gap-2">
                        <button onClick={clearFilters} className="bg-white/5 border border-white/10 text-white text-[10px] font-black uppercase tracking-tighter h-10 rounded-xl hover:bg-white/10 transition-colors">Limpar</button>
                        <button onClick={onPrintReport} className="bg-blue-600 border border-blue-500 text-white text-[10px] font-black uppercase tracking-tighter h-10 rounded-xl hover:bg-blue-700 transition-colors flex items-center justify-center gap-2">
                            <span className="material-symbols-outlined text-sm">print</span>
                            Relatório
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default FilterBar;
