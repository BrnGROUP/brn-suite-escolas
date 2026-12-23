import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FinancialTable from './FinancialTable';
import { TransactionNature, TransactionStatus } from '../../types';
import { FinancialEntryExtended } from '../../hooks/useFinancialEntries';

const makeEntry = (overrides: Partial<FinancialEntryExtended> = {}): FinancialEntryExtended => ({
    id: 'entry-1',
    school_id: 'school-1',
    school: 'Escola Estadual Modelo',
    date: '2026-06-15',
    description: 'COMPRA DE MATERIAL ESCOLAR',
    value: -500,
    status: TransactionStatus.PAGO,
    type: 'Saída',
    program_id: 'prog-1',
    program: 'PDDE Manutenção',
    rubric: 'Custeio',
    supplier: 'Papelaria Central',
    nature: TransactionNature.CUSTEIO,
    category: 'Compra de Produtos',
    bank_account: 'Ag: 1234 / Cc: 5678',
    payment_method: 'Pix',
    is_reconciled: false,
    notes: null,
    ...overrides,
});

describe('FinancialTable — Ícone e leitura rápida de observações/avisos', () => {
    it('exibe ícone âmbar apenas em lançamentos com observação e abre popup rápido ao clicar', () => {
        const onEdit = vi.fn();
        const entryWithNote = makeEntry({
            id: 'entry-with-note',
            description: 'COMPRA COM PENDÊNCIA',
            notes: 'Aguardando substituição da nota fiscal pelo fornecedor.',
        });
        const entryWithoutNote = makeEntry({
            id: 'entry-no-note',
            description: 'COMPRA SEM AVISO',
            notes: '   ',
        });

        render(
            <FinancialTable
                entries={[entryWithNote, entryWithoutNote]}
                loading={false}
                selectedIds={[]}
                canEdit={true}
                isAdmin={true}
                onToggleSelect={vi.fn()}
                onToggleSelectAll={vi.fn()}
                onEdit={onEdit}
                onDelete={vi.fn()}
                onManageDocs={vi.fn()}
                onConciliate={vi.fn()}
            />
        );

        // Both mobile and desktop cards render for the 1 entry that has a note (2 buttons total, 0 for entry without note)
        const noteButtons = screen.getAllByLabelText('Ver observação/aviso do lançamento');
        expect(noteButtons).toHaveLength(2);
        expect(noteButtons[0]?.getAttribute('title')).toBe(
            'Aguardando substituição da nota fiscal pelo fornecedor.'
        );

        fireEvent.click(noteButtons[0]!);

        expect(screen.getByText('Observação / Aviso')).toBeTruthy();
        expect(screen.getByText('Aguardando substituição da nota fiscal pelo fornecedor.')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: /Editar Lançamento/i }));
        expect(onEdit).toHaveBeenCalledWith(entryWithNote);
    });

    it('exibe selo Rateio (N) e Total NF nos lançamentos rateados pelo mesmo batch_id', () => {
        const rateioEntry = makeEntry({
            id: 'entry-rateio-1',
            batch_id: 'batch-imp-1',
            batch_count: 2,
            batch_total_value: 7304,
            description: 'IMPRESSORA BROTHER L5512 - AÇÕES DEMOCRÁTICAS',
            value: -3652,
        });
        const normalEntry = makeEntry({
            id: 'entry-normal-1',
            batch_id: undefined,
            batch_count: 1,
            batch_total_value: 500,
            description: 'COMPRA AVULSA',
            value: -500,
        });

        render(
            <FinancialTable
                entries={[rateioEntry, normalEntry]}
                loading={false}
                selectedIds={[]}
                canEdit={true}
                isAdmin={true}
                onToggleSelect={vi.fn()}
                onToggleSelectAll={vi.fn()}
                onEdit={vi.fn()}
                onDelete={vi.fn()}
                onManageDocs={vi.fn()}
                onConciliate={vi.fn()}
            />
        );

        // Mobile + Desktop render 2 badges for the rateio entry and 0 for the normal entry
        expect(screen.getAllByText(/Rateio \(2\)/i)).toHaveLength(2);
        expect(screen.getAllByText(/Total NF:.*7\.304,00/i)).toHaveLength(2);
    });

    it('exibe badge NF com o numero da nota e a barra de contagem dos lancamentos filtrados', () => {
        const entryWithNf = makeEntry({
            id: 'entry-nf-1',
            document_number: '000458',
            description: 'BEBIDA LACTEA',
            value: -589.95,
        });
        const entryWithoutNf = makeEntry({
            id: 'entry-no-nf',
            document_number: '',
            description: 'TARIFA BANCARIA',
            value: -15,
        });

        const { rerender } = render(
            <FinancialTable
                entries={[]}
                totalCount={10}
                loading={true}
                selectedIds={[]}
                canEdit={true}
                isAdmin={true}
                onToggleSelect={vi.fn()}
                onToggleSelectAll={vi.fn()}
                onEdit={vi.fn()}
                onDelete={vi.fn()}
                onManageDocs={vi.fn()}
                onConciliate={vi.fn()}
            />
        );

        rerender(
            <FinancialTable
                entries={[entryWithNf, entryWithoutNf]}
                totalCount={10}
                loading={false}
                selectedIds={[]}
                canEdit={true}
                isAdmin={true}
                onToggleSelect={vi.fn()}
                onToggleSelectAll={vi.fn()}
                onEdit={vi.fn()}
                onDelete={vi.fn()}
                onManageDocs={vi.fn()}
                onConciliate={vi.fn()}
            />
        );

        // Mobile + Desktop render 2 NF badges only for the entry that has document_number
        expect(screen.getAllByText('NF 000458')).toHaveLength(2);
        // Summary strip shows filtered count vs totalCount and Filtro ativo pill
        expect(screen.getByText('Filtro ativo')).toBeTruthy();
        expect(screen.getByText(/Saídas:.*604,95/i)).toBeTruthy();
    });
});
