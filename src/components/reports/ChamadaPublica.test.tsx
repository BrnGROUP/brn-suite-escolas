import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AccountabilityItemsTable } from './AccountabilityItemsTable';
import { ProcessChecklist } from './ProcessChecklist';
import {
  isChamadaPublicaEntry,
  ORDER_AUTHORIZATION_TEXTS,
  resolveOrdemAuthorizationText,
} from '../../lib/orderAuthorizationText';
import { generateAllDocumentsHTML } from '../../lib/documentTemplates';

describe('Chamada Pública (Agricultura Familiar) — dispensa de concorrentes e documentos', () => {
  it('identifica Chamada Pública pela flag do processo, rubrica ou descrição', () => {
    expect(
      isChamadaPublicaEntry(
        { description: 'COMPRA DE MERENDA - FARINHA DE MANDIOCA' },
        { is_chamada_publica: true }
      )
    ).toBe(true);

    expect(
      isChamadaPublicaEntry({
        description: 'COMPRA DE MERENDA - FARINHA DE MANDIOCA',
        rubrics: { name: 'Agricultura Familiar' },
      })
    ).toBe(true);

    expect(
      isChamadaPublicaEntry({
        description: 'CHAMADA PÚBLICA Nº 01/2026 - HORTIFRUTI',
      })
    ).toBe(true);

    expect(
      isChamadaPublicaEntry({
        description: 'COMPRA DE MERENDA - ARROZ E FEIJÃO',
        rubrics: { name: 'PNAE Convencional' },
      })
    ).toBe(false);
  });

  it('oculta Concorrente 1 e Concorrente 2 em AccountabilityItemsTable quando Chamada Pública está ativa', () => {
    const baseProps = {
      items: [{ description: 'Farinha de Mandioca', quantity: 20, unit: 'kg', winner_unit_price: 11.34 }],
      setItems: vi.fn(),
      competitorQuotes: [
        { supplier_id: '', supplier_name: '', supplier_cnpj: '', items: [{ description: 'Farinha de Mandioca', quantity: 20, unit: 'kg', unit_price: 0 }] },
        { supplier_id: '', supplier_name: '', supplier_cnpj: '', items: [{ description: 'Farinha de Mandioca', quantity: 20, unit: 'kg', unit_price: 0 }] },
      ],
      setCompetitorQuotes: vi.fn(),
      isContractBased: false,
      handleRemoveItem: vi.fn(),
      setShowSupplierModal: vi.fn(),
    };

    const { rerender } = render(<AccountabilityItemsTable {...baseProps} isChamadaPublica={false} />);
    expect(screen.getByText(/Concorrente 1/i)).toBeTruthy();
    expect(screen.getByText(/Concorrente 2/i)).toBeTruthy();

    rerender(<AccountabilityItemsTable {...baseProps} isChamadaPublica={true} />);
    expect(screen.queryByText(/Concorrente 1/i)).toBeNull();
    expect(screen.queryByText(/Concorrente 2/i)).toBeNull();
  });

  it('oculta itens de 3 orçamentos/menor preço no ProcessChecklist e exibe aviso de Chamada Pública', () => {
    const checklist = [
      { id: 'quotations', label: '3 Orçamentos anexados', checked: false },
      { id: 'winner_price', label: 'Vencedor validado com menor preço', checked: false },
      { id: 'invoice', label: 'Nota Fiscal anexa', checked: true },
      { id: 'certificates', label: 'Certidões negativas válidas', checked: false },
      { id: 'minutes', label: 'Ata de Assembleia assinada', checked: false },
    ];

    render(
      <ProcessChecklist
        checklist={checklist}
        setChecklist={vi.fn()}
        isContractBased={false}
        isChamadaPublica={true}
        selectedEntry={{ id: 'entry-1' }}
      />
    );

    expect(screen.queryByText('3 Orçamentos anexados')).toBeNull();
    expect(screen.queryByText('Vencedor validado com menor preço')).toBeNull();
    expect(screen.getByText('Nota Fiscal anexa')).toBeTruthy();
    expect(screen.getByText(/Aquisição via Chamada Pública/i)).toBeTruthy();
  });

  it('usa o texto de PNAE Agricultura Familiar na Ordem de Compra quando is_chamada_publica=true mesmo sem concorrentes nem menção na descrição', () => {
    const process = {
      id: 'proc-af-1',
      status: 'Em Andamento',
      is_chamada_publica: true,
      financial_entries: {
        description: 'COMPRA DE MERENDA - FARINHA DE MANDIOCA',
        category: 'Compra de Produtos',
        date: '2026-11-10',
        invoice_date: '2026-11-10',
        programs: { name: 'PNAE' },
        schools: { name: 'ESCOLA ESTADUAL TESTE', cnpj: '00.000.000/0001-00', city: 'Maceió' },
        suppliers: { name: 'COOPERVALE', cnpj: '11.111.111/0001-11' },
      },
      accountability_items: [
        { description: 'FARINHA DE MANDIOCA', quantity: 20, unit: 'KG', winner_unit_price: 11.34 },
      ],
      accountability_quotes: [
        { supplier_name: 'COOPERVALE', supplier_cnpj: '11.111.111/0001-11', is_winner: true, total_value: 226.8 },
      ],
    };

    const resolved = resolveOrdemAuthorizationText(process);
    expect(resolved.procedure).toBe('CHAMADA_PUBLICA');
    expect(resolved.text).toBe(ORDER_AUTHORIZATION_TEXTS.PNAE_AGRICULTURA_FAMILIAR_PRODUTOS);

    const allHtml = generateAllDocumentsHTML(process);
    expect(allHtml).toContain('class="doc-ordem"');
    expect(allHtml).toContain('class="doc-recibo"');
    expect(allHtml).toContain('selecionado mediante procedimento de Chamada Pública');
    expect(allHtml).not.toContain('class="doc-ata"');
    expect(allHtml).not.toContain('class="doc-consolidacao"');
    expect(allHtml).not.toContain('class="doc-cotacao');
  });
});
