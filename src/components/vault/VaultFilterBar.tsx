import React from 'react';
import MultiSelectFilter, { MultiSelectOption } from '../common/MultiSelectFilter';
import { SCHOOL_STATUS_FILTER_OPTIONS, SchoolStatusFilter } from '../../lib/schoolStatus';
import {
    INITIAL_VAULT_FILTERS,
    VaultFilters,
    VaultQuickFilter,
} from '../../lib/documentSafeUtils';

interface VaultFilterBarProps {
    filters: VaultFilters;
    setFilters: React.Dispatch<React.SetStateAction<VaultFilters>>;
    viewMode: 'dossier' | 'list';
    setViewMode: (mode: 'dossier' | 'list') => void;
    showViewToggle?: boolean;
    showCategoryFilter?: boolean;
    showQuickPills?: boolean;
    schoolOptions: MultiSelectOption[];
    programOptions: MultiSelectOption[];
    categoryOptions: MultiSelectOption[];
    supplierOptions: MultiSelectOption[];
    availablePeriods: Array<{ value: string; label: string }>;
    onExportZip?: () => void;
    exportZipLabel?: string;
    exportDisabled?: boolean;
    isExportingZip?: boolean;
}

const QUICK_PILLS: Array<{ id: VaultQuickFilter; label: string; icon: string }> = [
    { id: 'all', label: 'Todos', icon: 'apps' },
    { id: 'pending', label: 'Pendentes', icon: 'pending_actions' },
    { id: 'validated', label: 'Validados', icon: 'verified' },
    { id: 'issues', label: 'Com Ressalvas', icon: 'gpp_maybe' },
    { id: 'full_packet', label: 'Prestação Completa', icon: 'folder_zip' },
    { id: 'with_notes', label: 'Com Observações', icon: 'comment' },
];

export const VaultFilterBar: React.FC<VaultFilterBarProps> = ({
    filters,
    setFilters,
    viewMode,
    setViewMode,
    showViewToggle = true,
    showCategoryFilter = true,
    showQuickPills = true,
    schoolOptions,
    programOptions,
    categoryOptions,
    supplierOptions,
    availablePeriods,
    onExportZip,
    exportZipLabel = 'Baixar Recorte (.zip)',
    exportDisabled = false,
    isExportingZip = false,
}) => {
    const [showAdvanced, setShowAdvanced] = React.useState(false);

    const activeAdvancedCount =
        (filters.schoolStatus !== 'ativa' ? 1 : 0) +
        (filters.schools.length > 0 ? 1 : 0) +
        (filters.programs.length > 0 ? 1 : 0) +
        (filters.categories.length > 0 ? 1 : 0) +
        (filters.suppliers.length > 0 ? 1 : 0) +
        (filters.period ? 1 : 0) +
        (filters.startDate || filters.endDate ? 1 : 0);

    const hasAnyFilter =
        activeAdvancedCount > 0 || Boolean(filters.search.trim()) || filters.quick !== 'all';

    return (
        <div className="bg-card-dark/50 border border-surface-border rounded-2xl p-4 space-y-3">
            {/* Top Bar: Quick Search + View Mode + Advanced Toggle + Export ZIP */}
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                <div className="relative flex-1 min-w-0">
                    <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-lg pointer-events-none">
                        search
                    </span>
                    <input
                        type="text"
                        aria-label="Pesquisar no Cofre Digital"
                        value={filters.search}
                        onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                        placeholder="Pesquisar arquivo, descrição, nº NF, fornecedor, escola ou programa..."
                        className="w-full h-10 bg-surface-dark border border-white/10 rounded-xl pl-10 pr-8 text-xs text-white placeholder:text-slate-500 outline-none focus:border-cyan-500 transition-colors"
                    />
                    {filters.search && (
                        <button
                            type="button"
                            onClick={() => setFilters((f) => ({ ...f, search: '' }))}
                            aria-label="Limpar busca"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        >
                            <span className="material-symbols-outlined text-base">close</span>
                        </button>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {showViewToggle && (
                        <div className="inline-flex bg-surface-dark border border-white/10 p-1 rounded-xl">
                            <button
                                type="button"
                                onClick={() => setViewMode('dossier')}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all ${
                                    viewMode === 'dossier'
                                        ? 'bg-cyan-500 text-slate-950 shadow-sm'
                                        : 'text-slate-400 hover:text-white'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[15px]">folder_open</span>
                                Dossiês
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('list')}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all ${
                                    viewMode === 'list'
                                        ? 'bg-cyan-500 text-slate-950 shadow-sm'
                                        : 'text-slate-400 hover:text-white'
                                }`}
                            >
                                <span className="material-symbols-outlined text-[15px]">view_list</span>
                                Arquivos
                            </button>
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={() => setShowAdvanced((v) => !v)}
                        className={`h-10 px-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all ${
                            showAdvanced || activeAdvancedCount > 0
                                ? 'bg-cyan-500/10 border-cyan-500/40 text-cyan-300'
                                : 'bg-surface-dark border-white/10 text-slate-300 hover:border-white/20'
                        }`}
                    >
                        <span className="material-symbols-outlined text-[17px]">tune</span>
                        <span>Filtros</span>
                        {activeAdvancedCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-cyan-500 text-slate-950 text-[10px] font-black leading-none">
                                {activeAdvancedCount}
                            </span>
                        )}
                    </button>

                    {onExportZip && (
                        <button
                            type="button"
                            onClick={onExportZip}
                            disabled={exportDisabled || isExportingZip}
                            className="h-10 px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/30 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            <span className={`material-symbols-outlined text-[17px] ${isExportingZip ? 'animate-spin' : ''}`}>
                                {isExportingZip ? 'sync' : 'folder_zip'}
                            </span>
                            <span className="hidden sm:inline">{exportZipLabel}</span>
                        </button>
                    )}

                    {hasAnyFilter && (
                        <button
                            type="button"
                            onClick={() => setFilters(INITIAL_VAULT_FILTERS)}
                            className="h-10 px-3 rounded-xl bg-white/5 hover:bg-rose-500/15 text-slate-400 hover:text-rose-300 border border-white/10 text-[10px] font-black uppercase tracking-wider transition-all"
                        >
                            Limpar
                        </button>
                    )}
                </div>
            </div>

            {/* Quick Pills */}
            {showQuickPills && (
                <div className="flex flex-wrap items-center gap-1.5">
                    {QUICK_PILLS.map((pill) => {
                        const active = filters.quick === pill.id;
                        const isFullPill = pill.id === 'full_packet';
                        return (
                            <button
                                key={pill.id}
                                type="button"
                                onClick={() => setFilters((f) => ({ ...f, quick: pill.id }))}
                                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border transition-all ${
                                    active
                                        ? isFullPill
                                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                                            : 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                                        : 'bg-surface-dark/70 border-white/5 text-slate-400 hover:text-white hover:border-white/15'
                                }`}
                            >
                                <span className={`material-symbols-outlined text-[14px] ${isFullPill ? 'text-emerald-400' : ''}`}>
                                    {pill.icon}
                                </span>
                                {pill.label}
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Advanced Multi-Select Filters */}
            {showAdvanced && (
                <div className="pt-3 border-t border-white/5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 animate-in fade-in duration-150">
                    <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                            Status das Escolas
                        </label>
                        <select
                            aria-label="Filtrar por status das escolas"
                            value={filters.schoolStatus}
                            onChange={(e) =>
                                setFilters((f) => ({
                                    ...f,
                                    schoolStatus: e.target.value as SchoolStatusFilter,
                                    schools: [],
                                }))
                            }
                            className="h-10 bg-[#1c2936] border border-white/10 rounded-xl px-3 text-xs text-white outline-none focus:border-cyan-500"
                        >
                            {SCHOOL_STATUS_FILTER_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                            Escolas
                        </label>
                        <MultiSelectFilter
                            options={schoolOptions}
                            selected={filters.schools}
                            onChange={(next) => setFilters((f) => ({ ...f, schools: next }))}
                            placeholder="Todas as Escolas"
                            searchPlaceholder="Buscar escola..."
                            ariaLabel="Filtrar por escolas"
                        />
                    </div>

                    <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                            Programas
                        </label>
                        <MultiSelectFilter
                            options={programOptions}
                            selected={filters.programs}
                            onChange={(next) => setFilters((f) => ({ ...f, programs: next }))}
                            placeholder="Todos os Programas"
                            searchPlaceholder="Buscar programa..."
                            ariaLabel="Filtrar por programas"
                        />
                    </div>

                    {showCategoryFilter && (
                        <div className="flex flex-col gap-1">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                                Categorias
                            </label>
                            <MultiSelectFilter
                                options={categoryOptions}
                                selected={filters.categories}
                                onChange={(next) => setFilters((f) => ({ ...f, categories: next }))}
                                placeholder="Todas as Categorias"
                                searchPlaceholder="Buscar categoria..."
                                ariaLabel="Filtrar por categorias"
                            />
                        </div>
                    )}

                    <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                            Fornecedores
                        </label>
                        <MultiSelectFilter
                            options={supplierOptions}
                            selected={filters.suppliers}
                            onChange={(next) => setFilters((f) => ({ ...f, suppliers: next }))}
                            placeholder="Todos os Fornecedores"
                            searchPlaceholder="Nome ou CNPJ..."
                            ariaLabel="Filtrar por fornecedores"
                        />
                    </div>

                    <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                            Mês / Ano
                        </label>
                        <select
                            aria-label="Filtrar por mês e ano"
                            value={filters.period}
                            onChange={(e) => setFilters((f) => ({ ...f, period: e.target.value }))}
                            className="h-10 bg-[#1c2936] border border-white/10 rounded-xl px-3 text-xs text-white outline-none focus:border-cyan-500"
                        >
                            <option value="">Todos os Meses</option>
                            {availablePeriods.map((p) => (
                                <option key={p.value} value={p.value}>
                                    {p.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                            Data Início
                        </label>
                        <input
                            type="date"
                            aria-label="Data início"
                            value={filters.startDate}
                            onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
                            className="h-10 bg-[#1c2936] border border-white/10 rounded-xl px-3 text-xs text-white outline-none focus:border-cyan-500 [color-scheme:dark]"
                        />
                    </div>

                    <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                            Data Fim
                        </label>
                        <input
                            type="date"
                            aria-label="Data fim"
                            value={filters.endDate}
                            onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
                            className="h-10 bg-[#1c2936] border border-white/10 rounded-xl px-3 text-xs text-white outline-none focus:border-cyan-500 [color-scheme:dark]"
                        />
                    </div>
                </div>
            )}
        </div>
    );
};
