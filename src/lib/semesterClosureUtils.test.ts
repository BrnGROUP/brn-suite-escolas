import { describe, it, expect } from 'vitest';
import {
    calculateClosureLines,
    summarizeClosureLines,
    computeClosureValidations,
} from './semesterClosureUtils';

describe('semesterClosureUtils — Cálculos e Validações de Fechamento Semestral', () => {
    it('calcula Saldo Anterior automaticamente (Opção A) quando o semestre anterior não foi encerrado e unifica na mesma linha', () => {
        const { lines, openingBalanceSource } = calculateClosureLines({
            year: 2026,
            semesterNumber: 2,
            prevClosureCompleted: false,
            bankAccounts: [{ id: 'ba-1', program_id: 'prog-mm' }],
            allSchoolReprogs: [
                { program_id: 'prog-mm', rubric_id: null, nature: 'Custeio', period: '2025.2', value: 10000 },
            ],
            allSchoolEntries: [
                // 1º semestre 2026: +50.000 entrada, -5.000 saída => saldo anterior acumulado = 55.000
                { id: 'e1', program_id: 'prog-mm', rubric_id: null, bank_account_id: 'ba-1', nature: 'Custeio', type: 'Entrada', value: 50000, date: '2026-03-10' },
                { id: 'e2', program_id: 'prog-mm', rubric_id: null, bank_account_id: 'ba-1', nature: 'Custeio', type: 'Saída', value: -5000, date: '2026-04-12' },
                // 2º semestre 2026: +10.000 entrada, -60.000 saída => saldo final = 55.000 + 10.000 - 60.000 = +5.000
                { id: 'e3', program_id: 'prog-mm', rubric_id: null, bank_account_id: 'ba-1', nature: 'Custeio', type: 'Entrada', value: 10000, date: '2026-08-05' },
                { id: 'e4', program_id: 'prog-mm', rubric_id: null, bank_account_id: 'ba-1', nature: 'Custeio', type: 'Saída', value: -60000, date: '2026-09-15' },
            ],
        });

        expect(openingBalanceSource).toBe('calculated');
        expect(lines).toHaveLength(1);
        expect(lines[0]!.previous_balance).toBe(55000);
        expect(lines[0]!.total_income).toBe(10000);
        expect(lines[0]!.total_expense).toBe(60000);
        expect(lines[0]!.balance).toBe(5000);
        expect(lines[0]!.reprogrammed_value).toBe(5000);
        expect(lines[0]!.bank_account_id).toBe('ba-1');
    });

    it('soma corretamente A Reprogramar apenas das linhas positivas sem que déficit de outro programa zere o total', () => {
        const stats = summarizeClosureLines([
            { program_id: 'p1', nature: 'Custeio', previous_balance: 0, total_income: 10000, total_expense: 2000, balance: 8000, reprogrammed_value: 8000 },
            { program_id: 'p2', nature: 'Capital', previous_balance: 0, total_income: 1000, total_expense: 11000, balance: -10000, reprogrammed_value: 0 },
        ]);

        expect(stats.totalBalance).toBe(-2000);
        expect(stats.totalToReprogram).toBe(8000);
        expect(stats.negativeLinesCount).toBe(1);
    });

    it('valida prestações respeitando rateios unificados, ignora tarifas/estornados e bloqueia fechamento com pendências críticas', () => {
        const entries = [
            // Rateio de 2 parcelas onde apenas e-r1 tem processo vinculado -> lote inteiro OK!
            { id: 'e-r1', batch_id: 'b-1', program_id: 'p1', nature: 'Capital', type: 'Saída' as const, value: -3652, date: '2026-08-10', status: 'Conciliado', category: 'Compra de Produtos', is_reconciled: true },
            { id: 'e-r2', batch_id: 'b-1', program_id: 'p1', nature: 'Capital', type: 'Saída' as const, value: -3652, date: '2026-08-10', status: 'Conciliado', category: 'Compra de Produtos', is_reconciled: true },
            // Tarifa bancária não exige prestação de contas
            { id: 'e-tar', program_id: 'p1', nature: 'Custeio', type: 'Saída' as const, value: -15, date: '2026-08-12', status: 'Conciliado', category: 'Tarifa Bancária', is_reconciled: true },
            // Rateio pendente de prestação de 2 parcelas -> deve contar como apenas 1 pendência no valor total (2000)
            { id: 'e-p1', batch_id: 'b-2', program_id: 'p1', nature: 'Custeio', type: 'Saída' as const, value: -1000, date: '2026-09-01', status: 'Pago', category: 'Compra de Produtos', is_reconciled: false },
            { id: 'e-p2', batch_id: 'b-2', program_id: 'p1', nature: 'Custeio', type: 'Saída' as const, value: -1000, date: '2026-09-01', status: 'Pago', category: 'Compra de Produtos', is_reconciled: false },
            // Estornado não deve contar como pendência
            { id: 'e-est', program_id: 'p1', nature: 'Custeio', type: 'Saída' as const, value: -500, date: '2026-09-05', status: 'Estornado', category: 'Compra de Produtos', is_reconciled: false },
            // Pagamento complementar [SALDO] não exige nova prestação de contas (já vinculada ao valor principal)
            { id: 'e-saldo', program_id: 'p1', nature: 'Custeio', type: 'Saída' as const, value: -0.06, date: '2026-07-10', status: 'Conciliado', category: 'Compra de Produtos', description: '[SALDO] MATERIAIS DE LIMPEZA', is_reconciled: true },
        ];

        const validation = computeClosureValidations({
            semesterEntries: entries,
            allSchoolEntriesForBatches: entries,
            processes: [{ financial_entry_id: 'e-r1' }],
            uploads: [
                { month: 7, year: 2026, pdf_url: 'ok' },
                { month: 8, year: 2026, pdf_url: 'ok' },
                { month: 9, year: 2026, no_movement: true },
                { month: 10, year: 2026, file_url: 'ok' },
                { month: 11, year: 2026, pdf_url: 'ok' },
                { month: 12, year: 2026, pdf_url: 'ok' },
            ],
            year: 2026,
            semesterNumber: 2,
            negativeLinesCount: 0,
            hasLines: true,
        });

        expect(validation.allStatements).toBe(true);
        expect(validation.missingMonths).toEqual([]);
        expect(validation.unaccountedCount).toBe(1);
        expect(validation.unaccountedItems[0]!.value).toBe(2000);
        expect(validation.unaccountedItems[0]!.isRateio).toBe(true);
        expect(validation.unreconciledItems).toHaveLength(2);
        expect(validation.canExecuteClosure).toBe(false);
        expect(validation.blockingReasons.length).toBeGreaterThan(0);
    });

    it('dispensa conciliação bancária para lançamentos do PNAE, mas mantém bloqueio se estiverem com status Pendente', () => {
        const pnaeEntries = [
            { id: 'pnae-in', program_id: 'prog-pnae', nature: 'Custeio', type: 'Entrada' as const, value: 4630.6, date: '2026-06-30', status: 'Pago', category: 'Repasse / Crédito', is_reconciled: false },
            { id: 'pnae-paid', program_id: 'prog-pnae', nature: 'Custeio', type: 'Saída' as const, value: -1000, date: '2026-06-15', status: 'Pago', category: 'Compra de Produtos', is_reconciled: false },
            { id: 'pnae-pend', program_id: 'prog-pnae', nature: 'Custeio', type: 'Saída' as const, value: -4748.44, date: '2026-06-20', status: 'Pendente', category: 'Compra de Produtos', is_reconciled: false },
            { id: 'peh-ok', program_id: 'prog-peh', nature: 'Custeio', type: 'Entrada' as const, value: 5000, date: '2026-05-01', status: 'Conciliado', category: 'Repasse / Crédito', is_reconciled: true },
        ];

        const validation = computeClosureValidations({
            semesterEntries: pnaeEntries,
            allSchoolEntriesForBatches: pnaeEntries,
            processes: [{ financial_entry_id: 'pnae-paid' }, { financial_entry_id: 'pnae-pend' }],
            uploads: [1, 2, 3, 4, 5, 6].map((m) => ({ month: m, year: 2026, pdf_url: 'ok' })),
            year: 2026,
            semesterNumber: 1,
            negativeLinesCount: 0,
            hasLines: true,
            nonReconcilableProgramIds: new Set(['prog-pnae']),
        });

        // PNAE não cobra conciliação bancária (apenas o 1 lançamento não-PNAE conta em Lançamentos Conciliados)
        expect(validation.allReconciled).toBe(true);
        expect(validation.totalEntries).toBe(1);
        expect(validation.reconciledCount).toBe(1);
        expect(validation.unreconciledItems).toHaveLength(0);

        // Porém o PNAE com status Pendente continua exigindo resolução em Pendências!
        expect(validation.pendingCount).toBe(1);
        expect(validation.pendingItems[0]!.id).toBe('pnae-pend');
        expect(validation.pendingItems[0]!.value).toBe(4748.44);
        expect(validation.canExecuteClosure).toBe(false);
    });
});
