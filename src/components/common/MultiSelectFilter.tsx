import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';

export interface MultiSelectOption {
    value: string;
    label: string;
    sublabel?: string;
    group?: string;
    searchText?: string;
}

interface MultiSelectFilterProps {
    options: MultiSelectOption[];
    selected: string[];
    onChange: (next: string[]) => void;
    placeholder?: string;
    searchPlaceholder?: string;
    emptyMessage?: string;
    ariaLabel?: string;
    triggerClassName?: string;
    showChips?: boolean;
    maxChips?: number;
}

const MultiSelectFilter: React.FC<MultiSelectFilterProps> = ({
    options,
    selected,
    onChange,
    placeholder = 'Todos',
    searchPlaceholder = 'Buscar...',
    emptyMessage = 'Nenhuma opção encontrada',
    ariaLabel,
    triggerClassName = 'w-full bg-[#1c2936] text-white text-xs h-10 px-3 rounded-xl border border-white/10 hover:border-white/20 focus:border-primary',
    showChips = false,
    maxChips = 3,
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [coords, setCoords] = useState<{ top: number; left: number; width: number; openUpward: boolean } | null>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    const selectedSet = useMemo(() => new Set(selected), [selected]);

    const optionMap = useMemo(() => {
        const map = new Map<string, MultiSelectOption>();
        options.forEach((opt) => map.set(opt.value, opt));
        return map;
    }, [options]);

    const filteredOptions = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return options;
        const termDigits = term.replace(/\D/g, '');
        return options.filter((opt) => {
            if (opt.label.toLowerCase().includes(term)) return true;
            if (opt.sublabel?.toLowerCase().includes(term)) return true;
            if (opt.group?.toLowerCase().includes(term)) return true;
            if (opt.searchText?.toLowerCase().includes(term)) return true;
            if (termDigits.length >= 2) {
                const subDigits = (opt.sublabel || '').replace(/\D/g, '');
                const extraDigits = (opt.searchText || '').replace(/\D/g, '');
                if (subDigits.includes(termDigits) || extraDigits.includes(termDigits)) return true;
            }
            return false;
        });
    }, [options, search]);

    const groupedOptions = useMemo(() => {
        const hasAnyGroup = filteredOptions.some((o) => Boolean(o.group));
        if (!hasAnyGroup) {
            return [{ group: '', items: filteredOptions }];
        }
        const groups = new Map<string, MultiSelectOption[]>();
        filteredOptions.forEach((opt) => {
            const key = opt.group || '';
            const arr = groups.get(key) || [];
            arr.push(opt);
            groups.set(key, arr);
        });
        return Array.from(groups.entries()).map(([group, items]) => ({ group, items }));
    }, [filteredOptions]);

    const updatePosition = useCallback(() => {
        if (!triggerRef.current) return;
        const rect = triggerRef.current.getBoundingClientRect();
        const viewportH = window.innerHeight;
        const viewportW = window.innerWidth;
        const estimatedHeight = 310;
        const spaceBelow = viewportH - rect.bottom;
        const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
        const width = Math.max(rect.width, 260);
        const clampedLeft = Math.min(Math.max(8, rect.left), Math.max(8, viewportW - width - 8));
        setCoords({
            top: openUpward ? rect.top - 6 : rect.bottom + 6,
            left: clampedLeft,
            width,
            openUpward,
        });
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        updatePosition();
        const timer = window.setTimeout(() => {
            searchInputRef.current?.focus();
        }, 20);

        const handleOutside = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                triggerRef.current?.contains(target) ||
                popoverRef.current?.contains(target)
            ) {
                return;
            }
            setIsOpen(false);
        };
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsOpen(false);
        };
        const handleReposition = () => updatePosition();

        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleKey);
        window.addEventListener('resize', handleReposition);
        window.addEventListener('scroll', handleReposition, true);

        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleKey);
            window.removeEventListener('resize', handleReposition);
            window.removeEventListener('scroll', handleReposition, true);
        };
    }, [isOpen, updatePosition]);

    const toggleValue = (val: string) => {
        if (selectedSet.has(val)) {
            onChange(selected.filter((v) => v !== val));
        } else {
            onChange([...selected, val]);
        }
    };

    const handleSelectVisible = () => {
        const next = new Set(selected);
        filteredOptions.forEach((opt) => next.add(opt.value));
        onChange(Array.from(next));
    };

    const handleClear = (e?: React.MouseEvent) => {
        e?.stopPropagation();
        onChange([]);
    };

    const selectedOptions = useMemo(
        () => selected.map((v) => optionMap.get(v)).filter(Boolean) as MultiSelectOption[],
        [selected, optionMap]
    );

    const triggerSummary = useMemo(() => {
        const firstId = selected[0];
        if (!firstId) return placeholder;
        if (selected.length === 1) {
            return optionMap.get(firstId)?.label || '1 selecionado';
        }
        const firstLabel = optionMap.get(firstId)?.label;
        return firstLabel
            ? `${firstLabel} +${selected.length - 1}`
            : `${selected.length} selecionados`;
    }, [selected, optionMap, placeholder]);

    return (
        <div className="w-full min-w-0">
            <button
                ref={triggerRef}
                type="button"
                aria-label={ariaLabel || placeholder}
                aria-expanded={isOpen}
                aria-haspopup="listbox"
                title={selectedOptions.length > 0 ? selectedOptions.map((o) => o.label).join(', ') : placeholder}
                onClick={() => {
                    setSearch('');
                    setIsOpen((prev) => !prev);
                }}
                className={`${triggerClassName} outline-none transition-colors flex items-center justify-between gap-2 text-left cursor-pointer`}
            >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {selected.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-primary text-white text-[9px] font-black leading-none shrink-0">
                            {selected.length}
                        </span>
                    )}
                    <span className={`truncate ${selected.length === 0 ? 'text-slate-400' : 'text-white font-medium'}`}>
                        {triggerSummary}
                    </span>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                    {selected.length > 0 && (
                        <span
                            role="button"
                            tabIndex={-1}
                            title="Limpar seleção"
                            aria-label="Limpar seleção"
                            onClick={handleClear}
                            className="w-5 h-5 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                        >
                            <span className="material-symbols-outlined text-[14px]">close</span>
                        </span>
                    )}
                    <span className={`material-symbols-outlined text-slate-500 text-[18px] transition-transform ${isOpen ? 'rotate-180 text-primary' : ''}`}>
                        expand_more
                    </span>
                </div>
            </button>

            {showChips && selectedOptions.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                    {selectedOptions.slice(0, maxChips).map((opt) => (
                        <span
                            key={opt.value}
                            className="inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-lg bg-primary/15 border border-primary/30 text-[10px] font-bold text-sky-200"
                        >
                            <span className="truncate max-w-[140px]">{opt.label}</span>
                            <button
                                type="button"
                                aria-label={`Remover ${opt.label}`}
                                onClick={() => toggleValue(opt.value)}
                                className="text-sky-300 hover:text-white leading-none"
                            >
                                <span className="material-symbols-outlined text-[12px]">close</span>
                            </button>
                        </span>
                    ))}
                    {selectedOptions.length > maxChips && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-[10px] font-bold text-slate-400">
                            +{selectedOptions.length - maxChips}
                        </span>
                    )}
                </div>
            )}

            {isOpen && coords && createPortal(
                <div
                    ref={popoverRef}
                    role="listbox"
                    aria-multiselectable="true"
                    style={{
                        position: 'fixed',
                        top: coords.top,
                        left: coords.left,
                        width: coords.width,
                        transform: coords.openUpward ? 'translateY(-100%)' : undefined,
                    }}
                    className="z-[220] bg-[#0f172a] border border-white/15 rounded-2xl shadow-2xl shadow-black/60 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
                >
                    {/* Search input */}
                    <div className="p-2.5 border-b border-white/10 bg-[#111c2b]">
                        <div className="relative">
                            <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 text-[15px] pointer-events-none">
                                search
                            </span>
                            <input
                                ref={searchInputRef}
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={searchPlaceholder}
                                className="w-full h-8 bg-[#0b1220] text-white text-xs pl-8 pr-7 rounded-xl border border-white/10 outline-none focus:border-primary placeholder:text-slate-500"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                                >
                                    <span className="material-symbols-outlined text-[14px]">close</span>
                                </button>
                            )}
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-2 px-0.5">
                            <button
                                type="button"
                                onClick={handleSelectVisible}
                                disabled={filteredOptions.length === 0}
                                className="text-[10px] font-black uppercase tracking-wider text-primary hover:text-sky-300 disabled:opacity-40 transition-colors"
                            >
                                {search ? `Marcar filtrados (${filteredOptions.length})` : `Selecionar todos (${options.length})`}
                            </button>
                            {selected.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => onChange([])}
                                    className="text-[10px] font-black uppercase tracking-wider text-rose-400 hover:text-rose-300 transition-colors"
                                >
                                    Limpar ({selected.length})
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Options list */}
                    <div className="max-h-60 overflow-y-auto custom-scrollbar p-1.5 space-y-1">
                        {filteredOptions.length === 0 ? (
                            <div className="py-6 px-3 text-center text-xs text-slate-500 italic">
                                {emptyMessage}
                            </div>
                        ) : (
                            groupedOptions.map(({ group, items }) => (
                                <div key={group || '__ungrouped'} className="space-y-0.5">
                                    {group && (
                                        <div className="px-2.5 pt-2 pb-1 text-[9px] font-black uppercase tracking-widest text-slate-500 sticky top-0 bg-[#0f172a]/95 backdrop-blur-sm">
                                            {group}
                                        </div>
                                    )}
                                    {items.map((opt) => {
                                        const isChecked = selectedSet.has(opt.value);
                                        return (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                role="option"
                                                aria-selected={isChecked}
                                                onClick={() => toggleValue(opt.value)}
                                                className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors ${
                                                    isChecked
                                                        ? 'bg-primary/15 text-white'
                                                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                                                }`}
                                            >
                                                <span
                                                    className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                                        isChecked
                                                            ? 'bg-primary border-primary text-white'
                                                            : 'bg-[#0b1220] border-white/20 text-transparent'
                                                    }`}
                                                >
                                                    <span className="material-symbols-outlined text-[12px] font-black">check</span>
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                    <div className="text-xs font-semibold leading-snug break-words">
                                                        {opt.label}
                                                    </div>
                                                    {opt.sublabel && (
                                                        <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                                            {opt.sublabel}
                                                        </div>
                                                    )}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            ))
                        )}
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default MultiSelectFilter;
