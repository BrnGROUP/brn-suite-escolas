import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import OrderTextsSection from './OrderTextsSection';
import { CustomOrderAuthorizationRule } from '../../lib/orderAuthorizationText';

vi.mock('../../context/ToastContext', () => ({
    useToast: () => ({ addToast: vi.fn(), removeToast: vi.fn() }),
}));

vi.mock('../../context/ConfirmContext', () => ({
    useConfirm: () => ({ confirm: vi.fn().mockResolvedValue(true) }),
}));

const programs = [
    { id: 'prog-escola-hora', name: 'Escola da Hora' },
    { id: 'prog-mais-merenda', name: 'Mais Merenda' },
];

const rubrics = [
    { id: 'rub-1', name: 'Manutenção Predial', program_id: 'prog-escola-hora' },
    { id: 'rub-2', name: 'Escola Tec', program_id: 'prog-escola-hora' },
    { id: 'rub-3', name: 'Complementação Nutricional', program_id: 'prog-mais-merenda' },
];

describe('OrderTextsSection', () => {
    it('filtra rubricas pelo programa selecionado, carrega o texto padrão e cadastra nova regra', () => {
        const onSaveRules = vi.fn();

        render(
            <OrderTextsSection
                rules={[]}
                programs={programs}
                rubrics={rubrics}
                saving={false}
                onSaveRules={onSaveRules}
            />
        );

        const programSelect = screen.getByLabelText(/Programa \*/i);
        fireEvent.change(programSelect, { target: { value: 'prog-escola-hora' } });

        const rubricSelect = screen.getByLabelText(/Rubrica \/ Ação/i);
        expect(rubricSelect.textContent).toContain('Manutenção Predial');
        expect(rubricSelect.textContent).toContain('Escola Tec');
        expect(rubricSelect.textContent).not.toContain('Complementação Nutricional');

        fireEvent.change(rubricSelect, { target: { value: 'rub-2' } });
        fireEvent.click(screen.getByRole('button', { name: /Carregar texto padrão do sistema/i }));

        const textarea = screen.getByLabelText(/Texto Integral de Autorização/i) as HTMLTextAreaElement;
        expect(textarea.value).toContain('Portaria/SEDUC nº 9.355/2026');

        fireEvent.change(screen.getByLabelText(/Vigência a partir de/i), {
            target: { value: '2026-01-01' },
        });
        fireEvent.change(screen.getByLabelText(/Referência da Portaria/i), {
            target: { value: 'Portaria/SEDUC nº 9.355/2026' },
        });

        fireEvent.click(screen.getByRole('button', { name: /Cadastrar Texto/i }));

        expect(onSaveRules).toHaveBeenCalledTimes(1);
        const [savedRules] = onSaveRules.mock.calls[0] as [CustomOrderAuthorizationRule[], string];
        expect(savedRules).toHaveLength(1);
        expect(savedRules[0]).toMatchObject({
            program_id: 'prog-escola-hora',
            program_name: 'Escola da Hora',
            rubric_id: 'rub-2',
            rubric_name: 'Escola Tec',
            category_kind: 'PRODUCT_PURCHASE',
            valid_from: '2026-01-01',
            notes: 'Portaria/SEDUC nº 9.355/2026',
            active: true,
        });
    });

    it('permite alternar status ativo/inativo de uma regra existente', () => {
        const onSaveRules = vi.fn();
        const existingRules: CustomOrderAuthorizationRule[] = [
            {
                id: 'rule-1',
                program_id: 'prog-mais-merenda',
                program_name: 'Mais Merenda',
                rubric_id: null,
                rubric_name: null,
                category_kind: 'PRODUCT_PURCHASE',
                valid_from: '2026-02-05',
                notes: 'Portaria/SEDUC nº 4.976/2026',
                text: 'Autorizo o fornecimento conforme Portaria/SEDUC nº 4.976/2026.',
                active: true,
            },
        ];

        render(
            <OrderTextsSection
                rules={existingRules}
                programs={programs}
                rubrics={rubrics}
                saving={false}
                onSaveRules={onSaveRules}
            />
        );

        expect(screen.getByText('Portaria/SEDUC nº 4.976/2026')).toBeTruthy();
        fireEvent.click(screen.getByTitle('Desativar texto'));

        expect(onSaveRules).toHaveBeenCalledTimes(1);
        const [updatedRules] = onSaveRules.mock.calls[0] as [CustomOrderAuthorizationRule[], string];
        expect(updatedRules[0]?.active).toBe(false);
    });
});
