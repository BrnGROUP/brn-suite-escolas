import { describe, it, expect, vi } from 'vitest';
import { fetchAllRows } from './supabaseClient';

describe('fetchAllRows', () => {
    it('pagina automaticamente além do limite de 1000 linhas sem perder nem duplicar registros', async () => {
        const totalDataset = Array.from({ length: 2350 }, (_, idx) => ({ id: `row-${idx + 1}` }));
        const buildQuery = vi.fn(async (from: number, to: number) => ({
            data: totalDataset.slice(from, to + 1),
            error: null,
        }));

        const rows = await fetchAllRows(buildQuery, 1000);

        expect(rows).toHaveLength(2350);
        expect(rows[0]?.id).toBe('row-1');
        expect(rows[2349]?.id).toBe('row-2350');
        expect(buildQuery).toHaveBeenCalledTimes(3);
        expect(buildQuery).toHaveBeenNthCalledWith(1, 0, 999);
        expect(buildQuery).toHaveBeenNthCalledWith(2, 1000, 1999);
        expect(buildQuery).toHaveBeenNthCalledWith(3, 2000, 2999);
    });

    it('propaga erro quando a consulta falha', async () => {
        const buildQuery = vi.fn(async () => ({
            data: null,
            error: new Error('Falha na consulta'),
        }));

        await expect(fetchAllRows(buildQuery, 1000)).rejects.toThrow('Falha na consulta');
    });
});
