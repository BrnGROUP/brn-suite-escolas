import { describe, it, expect } from 'vitest';
import {
    addDaysIso,
    calculateContractExecutedValue,
    checkContractLinkWarnings,
    findDuplicateContractNumber,
    findOverlappingContracts,
    formatContractOptionLabel,
    isEntryCountedInContract,
    suggestNextContractNumber,
} from './contractStatusHelper';

describe('contractStatusHelper', () => {
    it('exclui lancamentos suspensos e estornados do valor executado do contrato', () => {
        const entries = [
            { id: '1', value: -600, status: 'Pago', is_suspended: false },
            { id: '2', value: -300, status: 'Conciliado', is_suspended: true },
            { id: '3', value: -300, status: 'Estornado', is_suspended: false },
            { id: '4', value: -300, status: 'Pago', is_suspended: false },
        ];

        expect(isEntryCountedInContract(entries[0])).toBe(true);
        expect(isEntryCountedInContract(entries[1])).toBe(false);
        expect(isEntryCountedInContract(entries[2])).toBe(false);
        expect(calculateContractExecutedValue(entries)).toBe(900);
    });

    it('alerta em ambar quando lancamento esta fora da vigencia ou excede o saldo do contrato', () => {
        const contract = {
            id: 'c-1',
            contract_number: '01/2026',
            description: 'PRESTAÇÃO DE SERVIÇOS DE INTERNET',
            total_value: 1200,
            start_date: '2026-02-20',
            end_date: '2026-06-20',
            status: 'Ativo',
            financial_entries: [
                { id: 'e-1', value: -600, status: 'Pago', is_suspended: false },
                { id: 'e-2', value: -300, status: 'Pago', is_suspended: false },
            ],
        };

        // Out of validity period (September 2026 > June 2026)
        const outOfPeriod = checkContractLinkWarnings(contract, '2026-09-29', 300);
        expect(outOfPeriod.isOutsidePeriod).toBe(true);
        expect(outOfPeriod.isOverBalance).toBe(false);
        expect(outOfPeriod.warnings).toHaveLength(1);
        expect(outOfPeriod.warnings[0]).toContain('fora da vigência');

        // Exceeds remaining balance (remaining is 300, entry is 500)
        const overBalance = checkContractLinkWarnings(contract, '2026-05-15', 500);
        expect(overBalance.isOutsidePeriod).toBe(false);
        expect(overBalance.isOverBalance).toBe(true);
        expect(overBalance.warnings).toHaveLength(1);
        expect(overBalance.warnings[0]).toContain('ultrapassa o saldo restante');

        // Editing existing entry excludes its own value from executed base
        const editingSelf = checkContractLinkWarnings(contract, '2026-04-10', 600, { excludeEntryId: 'e-1' });
        expect(editingSelf.isOutsidePeriod).toBe(false);
        expect(editingSelf.isOverBalance).toBe(false);
        expect(editingSelf.warnings).toHaveLength(0);
    });

    it('formata o rotulo do contrato com ADITIVO, status, vigencia e saldo restante', () => {
        const label = formatContractOptionLabel({
            id: 'c-2',
            contract_number: '01/2026',
            description: 'INTERNET BANDA LARGA',
            total_value: 1200,
            start_date: '2026-06-21',
            end_date: '2026-10-20',
            status: 'Encerrado',
            terms_json: { is_aditivo: true },
            executed_value: 900,
        });

        expect(label).toContain('ADITIVO Nº 01/2026');
        expect(label).toContain('[ENCERRADO]');
        expect(label).toContain('21/06/2026 a 20/10/2026');
        expect(label).toContain('300,00');
    });

    it('soma dias em datas ISO sem deslocamento de fuso horario', () => {
        expect(addDaysIso('2026-06-20', 1)).toBe('2026-06-21');
        expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
        expect(addDaysIso('2026-02-28', 1)).toBe('2026-03-01');
        expect(addDaysIso('', 1)).toBe('');
    });

    it('sugere numeracao sequencial 01/[ANO] por escola e ano, ignorando aditivos', () => {
        const contracts = [
            { id: 'c1', contract_number: '01/2026', start_date: '2026-02-20' },
            { id: 'c1-ad1', contract_number: '01/2026/1º ADITIVO', start_date: '2026-06-21', terms_json: { is_aditivo: true, parent_contract_id: 'c1' } },
            { id: 'c2', contract_number: '02/2026', start_date: '2026-04-01' },
        ];

        // First contract in empty school/year
        expect(suggestNextContractNumber([], '2026-01-15')).toBe('01/2026');
        // Next sequential in 2026 (ignores aditivo)
        expect(suggestNextContractNumber(contracts, '2026-08-01')).toBe('03/2026');
        // Resets to 01 in new year 2027
        expect(suggestNextContractNumber(contracts, '2027-01-10')).toBe('01/2027');
        // Respects excludeContractId when editing
        expect(suggestNextContractNumber(contracts, '2026-04-01', { excludeContractId: 'c2' })).toBe('02/2026');
    });

    it('sugere numeracao sequencial de aditivos a partir do numero raiz do contrato', () => {
        const parent = { id: 'c1', contract_number: '01/2026', start_date: '2026-02-20' };
        const aditivo1 = {
            id: 'c1-ad1',
            contract_number: '01/2026/1º ADITIVO',
            start_date: '2026-06-21',
            terms_json: { is_aditivo: true, parent_contract_id: 'c1' },
        };

        // First aditivo for 01/2026
        expect(suggestNextContractNumber([parent], '2026-06-21', { mode: 'ADITIVO', parentContract: parent })).toBe('01/2026/1º ADITIVO');
        // Second aditivo for 01/2026
        expect(suggestNextContractNumber([parent, aditivo1], '2026-10-21', { mode: 'ADITIVO', parentContract: parent })).toBe('01/2026/2º ADITIVO');
        // Chaining aditivo from an existing aditivo strips the previous /1º ADITIVO suffix
        expect(suggestNextContractNumber([parent, aditivo1], '2026-10-21', { mode: 'ADITIVO', parentContract: aditivo1 })).toBe('01/2026/2º ADITIVO');
    });

    it('detecta numero de contrato duplicado na mesma escola ignorando caixa e espacos', () => {
        const contracts = [
            { id: 'c1', contract_number: '01/2026' },
            { id: 'c2', contract_number: '01/2026/1º ADITIVO' },
        ];

        expect(findDuplicateContractNumber(contracts, ' 01/2026 ')?.id).toBe('c1');
        expect(findDuplicateContractNumber(contracts, '01/2026/1º aditivo')?.id).toBe('c2');
        expect(findDuplicateContractNumber(contracts, '01/2026', 'c1')).toBeNull();
        expect(findDuplicateContractNumber(contracts, '02/2026')).toBeNull();
    });

    it('detecta contratos ativos sobrepostos para o mesmo fornecedor e escola', () => {
        const contracts = [
            { id: 'c1', supplier_id: 'sup-1', status: 'Ativo', start_date: '2026-02-20', end_date: '2026-06-20' },
            { id: 'c2', supplier_id: 'sup-1', status: 'Encerrado', start_date: '2026-06-21', end_date: '2026-10-20' },
            { id: 'c3', supplier_id: 'sup-2', status: 'Ativo', start_date: '2026-02-20', end_date: '2026-12-31' },
        ];

        // Overlaps c1
        expect(findOverlappingContracts(contracts, 'sup-1', '2026-06-01', '2026-09-30').map((c) => c.id)).toEqual(['c1']);
        // Starts day after c1 ends (c2 is Encerrado, so no active overlap)
        expect(findOverlappingContracts(contracts, 'sup-1', '2026-06-21', '2026-10-20')).toEqual([]);
        // Excludes self when editing
        expect(findOverlappingContracts(contracts, 'sup-1', '2026-02-20', '2026-06-20', 'c1')).toEqual([]);
    });
});
