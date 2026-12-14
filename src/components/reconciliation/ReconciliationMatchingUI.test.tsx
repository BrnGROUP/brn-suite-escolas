import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TransactionTable from './TransactionTable';
import ManualMatchModal from './ManualMatchModal';
import { BankTransaction } from '../../types';

describe('Reconciliation UI — TransactionTable e ManualMatchModal', () => {
  const systemEntries = [
    {
      id: 'se-matched',
      date: '2026-09-20',
      payment_date: '2026-09-20',
      description: 'COMPRA DE MERENDA COOPERVALE',
      value: -500,
      type: 'Saída',
      status: 'Pendente',
      is_reconciled: false,
      supplier_id: 'sup-1',
      program_id: 'prog-1',
      rubric_id: 'rub-1',
    },
    {
      id: 'se-tie-1',
      date: '2026-09-25',
      payment_date: '2026-09-25',
      description: 'INTERNET MAIO/2026',
      value: -318,
      type: 'Saída',
      status: 'Pendente',
      is_reconciled: false,
      supplier_id: 'sup-2',
      program_id: 'prog-1',
      rubric_id: 'rub-1',
    },
    {
      id: 'se-tie-2',
      date: '2026-09-25',
      payment_date: '2026-09-25',
      description: 'INTERNET JUNHO/2026',
      value: -318,
      type: 'Saída',
      status: 'Pendente',
      is_reconciled: false,
      supplier_id: 'sup-2',
      program_id: 'prog-1',
      rubric_id: 'rub-1',
    },
    {
      id: 'se-rev',
      date: '2026-07-02',
      payment_date: '2026-07-02',
      description: 'PAGAMENTO ERRADO ESTORNADO',
      value: -13406.92,
      type: 'Saída',
      status: 'Estornado',
      is_reconciled: false,
      supplier_id: 'sup-1',
      program_id: 'prog-1',
      rubric_id: 'rub-1',
    },
    {
      id: 'se-rec-rev',
      date: '2026-07-01',
      payment_date: '2026-07-01',
      description: 'DEBITO ESTORNADO JA CONCILIADO',
      value: -200,
      type: 'Saída',
      status: 'Estornado',
      is_reconciled: true,
      supplier_id: 'sup-1',
      program_id: 'prog-1',
      rubric_id: 'rub-1',
    },
  ];

  const transactions: BankTransaction[] = [
    {
      id: 'bt-matched',
      date: '2026-09-20',
      description: 'PIX COOPERVALE',
      value: 500,
      type: 'D',
      fitid: 'ofx_2026-09-20_D_500.00_1_1',
      matched_entry_id: 'se-matched',
      match_reason: 'Fornecedor + Data exata',
      status: 'matched',
      extract_type: 'Conta Corrente',
    },
    {
      id: 'bt-tie',
      date: '2026-09-25',
      description: 'PIX ENVIADO',
      value: 318,
      type: 'D',
      fitid: 'ofx_2026-09-25_D_318.00_2_1',
      candidate_entry_ids: ['se-tie-1', 'se-tie-2'],
      review_reason: 'ambiguous',
      status: 'review',
      extract_type: 'Conta Corrente',
    },
    {
      id: 'bt-rev',
      date: '2026-07-02',
      description: 'PIX ENVIADO',
      value: 13406.92,
      type: 'D',
      fitid: 'ofx_2026-07-02_D_13406.92_3_1',
      candidate_entry_ids: ['se-rev'],
      review_reason: 'reversed_only',
      status: 'review',
      extract_type: 'Conta Corrente',
    },
    {
      id: 'bt-rec-rev',
      date: '2026-07-01',
      description: 'PIX ESTORNADO',
      value: 200,
      type: 'D',
      fitid: 'ofx_2026-07-01_D_200.00_4_1',
      matched_entry_id: 'se-rec-rev',
      status: 'reconciled',
      extract_type: 'Conta Corrente',
    },
  ];

  it('exibe contador de itens p/ Conferir, exclui empates/estornados do Conciliar em Lote e abre vínculo manual ao clicar', () => {
    const onManualMatchStart = vi.fn();
    render(
      <TransactionTable
        transactions={transactions}
        systemEntries={systemEntries}
        isMatching={false}
        onFileUpload={vi.fn()}
        onBulkReconcile={vi.fn()}
        onConfirmMatch={vi.fn()}
        onQuickCreateStart={vi.fn()}
        onManualMatchStart={onManualMatchStart}
        onShowReport={vi.fn()}
        onClear={vi.fn()}
      />
    );

    // Apenas o 1 item 'matched' entra no botão Conciliar em lote (os 2 'review' ficam de fora)
    expect(screen.getByText(/Conciliar 1/i)).toBeTruthy();
    expect(screen.getByText(/2 p\/ Conferir/i)).toBeTruthy();

    // Motivo real do match exibido
    expect(screen.getAllByText(/Fornecedor \+ Data exata/i).length).toBeGreaterThan(0);

    // Cartões de Conferir (Empate e Estornado) e status preservado Conciliado (Estornado)
    expect(screen.getAllByText(/Conferir \(Empate • 2 candidatos\)/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Conferir \(Estornado\)/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Conciliado \(Estornado\)/i).length).toBeGreaterThan(0);

    // Clicar em "Escolher Lançamento" aciona onManualMatchStart com a transação empatada
    const chooseButtons = screen.getAllByRole('button', { name: /Escolher Lançamento/i });
    fireEvent.click(chooseButtons[0]!);
    expect(onManualMatchStart).toHaveBeenCalledWith(transactions[1]);
  });

  it('no ManualMatchModal posiciona candidatos sugeridos no topo, destaca selos Candidato/Estornado e ordena saídas por valor absoluto', () => {
    const btTie = transactions[1]!; // value 318, candidates se-tie-1 e se-tie-2
    render(
      <ManualMatchModal
        bt={btTie}
        systemEntries={systemEntries}
        suppliers={[
          { id: 'sup-1', name: 'COOPERVALE' },
          { id: 'sup-2', name: 'MACEIO NET' },
        ]}
        programs={[{ id: 'prog-1', name: 'Escola da Hora' }]}
        rubrics={[{ id: 'rub-1', name: 'Custeio' }]}
        manualSearch=""
        setManualSearch={vi.fn()}
        onConfirmMatch={vi.fn()}
        onClose={vi.fn()}
      />
    );

    // Candidatos sugeridos devem aparecer com selo "Candidato"
    expect(screen.getAllByText(/^Candidato$/i)).toHaveLength(2);
    // Lançamento estornado continua visível com selo "Estornado"
    expect(screen.getByText(/^Estornado$/i)).toBeTruthy();
    // Lançamento já conciliado não aparece na lista de disponíveis
    expect(screen.queryByText(/DEBITO ESTORNADO JA CONCILIADO/i)).toBeNull();

    // Verifica ordem: candidatos de 318 primeiro, depois 500 (mais próximo de 318), depois 13406.92
    const buttons = screen.getAllByRole('button').filter((b) =>
      /INTERNET|COOPERVALE|PAGAMENTO ERRADO/i.test(b.textContent || '')
    );
    expect(buttons[0]!.textContent).toContain('INTERNET');
    expect(buttons[1]!.textContent).toContain('INTERNET');
    expect(buttons[2]!.textContent).toContain('COOPERVALE');
    expect(buttons[3]!.textContent).toContain('PAGAMENTO ERRADO ESTORNADO');
  });

  it('destaca Rateio Detectado na TransactionTable e permite buscar pelo valor total da nota e selecionar lote em 1 clique no ManualMatchModal', () => {
    const rateioEntries = [
      {
        id: 'se-r1',
        batch_id: 'batch-imp-1',
        date: '2026-06-20',
        payment_date: '2026-06-20',
        description: 'IMPRESSORA BROTHER L5512 - AÇÕES DEMOCRÁTICAS',
        value: -3652,
        type: 'Saída',
        status: 'Consolidado',
        is_reconciled: false,
        supplier_id: 'sup-1',
        program_id: 'prog-1',
        rubric_id: 'rub-1',
      },
      {
        id: 'se-r2',
        batch_id: 'batch-imp-1',
        date: '2026-06-20',
        payment_date: '2026-06-20',
        description: 'IMPRESSORA BROTHER L5512 - CAPITAL',
        value: -3652,
        type: 'Saída',
        status: 'Consolidado',
        is_reconciled: false,
        supplier_id: 'sup-1',
        program_id: 'prog-1',
        rubric_id: 'rub-2',
      },
    ];

    const btRateio: BankTransaction = {
      id: 'bt-rateio',
      date: '2026-06-20',
      description: 'PIX ENVIADO JACKSON EDUARDO',
      value: 7304,
      type: 'D',
      fitid: 'ofx_2026-06-20_D_7304.00_1_1',
      candidate_entry_ids: ['se-r1', 'se-r2'],
      review_reason: 'rateio_batch',
      status: 'review',
      extract_type: 'Conta Corrente',
    };

    const onManualMatchStart = vi.fn();
    render(
      <TransactionTable
        transactions={[btRateio]}
        systemEntries={rateioEntries}
        suppliers={[{ id: 'sup-1', name: 'JACKSON EDUARDO DA SILVA' }]}
        isMatching={false}
        onFileUpload={vi.fn()}
        onBulkReconcile={vi.fn()}
        onConfirmMatch={vi.fn()}
        onQuickCreateStart={vi.fn()}
        onManualMatchStart={onManualMatchStart}
        onShowReport={vi.fn()}
        onClear={vi.fn()}
      />
    );

    expect(screen.getAllByText(/Rateio Detectado \(2 partes\)/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/JACKSON EDUARDO DA SILVA/i).length).toBeGreaterThan(0);
    const linkRateioBtn = screen.getAllByRole('button', { name: /Vincular Rateio/i })[0]!;
    fireEvent.click(linkRateioBtn);
    expect(onManualMatchStart).toHaveBeenCalledWith(btRateio);

    // ManualMatchModal: busca pelo valor total da nota ("7.304,00") encontra as duas partes de R$ 3.652,00
    const onConfirmMatch = vi.fn();
    render(
      <ManualMatchModal
        bt={btRateio}
        systemEntries={[...systemEntries, ...rateioEntries]}
        suppliers={[{ id: 'sup-1', name: 'JACKSON EDUARDO' }]}
        programs={[{ id: 'prog-1', name: 'Escola da Hora' }]}
        rubrics={[
          { id: 'rub-1', name: 'Ações Democráticas - CAPITAL' },
          { id: 'rub-2', name: 'Capital' },
        ]}
        manualSearch="7.304,00"
        setManualSearch={vi.fn()}
        onConfirmMatch={onConfirmMatch}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText(/IMPRESSORA BROTHER L5512 - AÇÕES DEMOCRÁTICAS/i)).toBeTruthy();
    expect(screen.getByText(/IMPRESSORA BROTHER L5512 - CAPITAL/i)).toBeTruthy();
    expect(screen.queryByText(/COMPRA DE MERENDA COOPERVALE/i)).toBeNull();

    // Clicar no selo "Rateio (2) • Total R$ 7.304,00" seleciona o lote inteiro de uma vez
    const rateioBadges = screen.getAllByText(/Rateio \(2\)/i);
    fireEvent.click(rateioBadges[0]!);

    expect(screen.getByText(/Itens Selecionados \(2\)/i)).toBeTruthy();
    const confirmBtn = screen.getByRole('button', { name: /Confirmar Vínculo/i });
    fireEvent.click(confirmBtn);
    expect(onConfirmMatch).toHaveBeenCalledWith(btRateio, ['se-r1', 'se-r2']);
  });
});
