import React from 'react';

interface VaultPaginationProps {
    page: number;
    pageSize: number;
    totalItems: number;
    itemLabel?: string;
    onPageChange: (nextPage: number) => void;
    onPageSizeChange: (nextSize: number) => void;
    pageSizeOptions?: number[];
}

export const VaultPagination: React.FC<VaultPaginationProps> = ({
    page,
    pageSize,
    totalItems,
    itemLabel = 'itens',
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [20, 30, 50, 100],
}) => {
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    if (totalItems === 0) return null;

    const from = (page - 1) * pageSize + 1;
    const to = Math.min(totalItems, page * pageSize);

    return (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card-dark/40 border border-white/5 rounded-2xl px-4 py-3 text-xs text-slate-400">
            <div className="flex items-center gap-3 flex-wrap justify-center sm:justify-start">
                <span>
                    Mostrando <strong className="text-white">{from}–{to}</strong> de{' '}
                    <strong className="text-white">{totalItems}</strong> {itemLabel}
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500">Por página:</span>
                    <select
                        aria-label="Itens por página"
                        value={pageSize}
                        onChange={(e) => {
                            onPageSizeChange(Number(e.target.value));
                            onPageChange(1);
                        }}
                        className="bg-surface-dark border border-white/10 rounded-lg px-2 py-1 text-white text-xs outline-none focus:border-cyan-500"
                    >
                        {pageSizeOptions.map((opt) => (
                            <option key={opt} value={opt}>
                                {opt}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            <div className="flex items-center gap-1.5">
                <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => onPageChange(1)}
                    aria-label="Primeira página"
                    className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 disabled:opacity-30 flex items-center justify-center transition-all"
                >
                    <span className="material-symbols-outlined text-base">first_page</span>
                </button>
                <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => onPageChange(page - 1)}
                    aria-label="Página anterior"
                    className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 disabled:opacity-30 flex items-center justify-center transition-all"
                >
                    <span className="material-symbols-outlined text-base">chevron_left</span>
                </button>
                <span className="px-3 text-xs font-black text-white font-mono">
                    {page} / {totalPages}
                </span>
                <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => onPageChange(page + 1)}
                    aria-label="Próxima página"
                    className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 disabled:opacity-30 flex items-center justify-center transition-all"
                >
                    <span className="material-symbols-outlined text-base">chevron_right</span>
                </button>
                <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => onPageChange(totalPages)}
                    aria-label="Última página"
                    className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 disabled:opacity-30 flex items-center justify-center transition-all"
                >
                    <span className="material-symbols-outlined text-base">last_page</span>
                </button>
            </div>
        </div>
    );
};
