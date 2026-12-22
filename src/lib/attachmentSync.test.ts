import { describe, it, expect } from 'vitest';
import {
  removeAttachmentsByKeys,
  stripAttachmentUiMeta,
  syncEntryAttachmentsFromProcess,
} from './attachmentSync';

describe('attachmentSync', () => {
  it('remove anexos por URL (e por ID quando sem URL) em ambos os lados', () => {
    const list = [
      { id: '1', name: 'nf.pdf', url: 'https://cdn/nf.pdf', category: 'Nota Fiscal' },
      { id: '2', name: 'dossie.pdf', url: 'https://cdn/dossie.pdf', category: 'Prestação Completa' },
      { id: '3', name: 'legado.pdf', category: 'Outros' },
    ];

    const result = removeAttachmentsByKeys(
      list,
      new Set(['https://cdn/dossie.pdf']),
      new Set(['3'])
    );

    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe('1');
  });

  it('sincroniza exclusao da Prestacao para o Lancamento sem ressuscitar o arquivo removido', () => {
    const entryAtts = [
      { id: 'e1', name: 'nf.pdf', url: 'https://cdn/nf.pdf', category: 'Nota Fiscal' },
      { id: 'e2', name: 'dossie.pdf', url: 'https://cdn/dossie.pdf', category: 'Prestação Completa' },
    ];
    // Usuário apagou dossie.pdf na Prestação e anexou um novo comprovante
    const processAtts = [
      { id: 'p3', name: 'comp.pdf', url: 'https://cdn/comp.pdf', category: 'Comprovante de Pagamento' },
    ];

    const synced = syncEntryAttachmentsFromProcess(
      entryAtts,
      processAtts,
      new Set(['https://cdn/dossie.pdf']),
      new Set(['p2'])
    );

    expect(synced.map((a) => a.url)).toEqual([
      'https://cdn/nf.pdf',
      'https://cdn/comp.pdf',
    ]);
  });

  it('nao duplica anexos ja existentes e remove metadado visual source antes de salvar', () => {
    const entryAtts = [
      { id: 'e1', name: 'nf.pdf', url: 'https://cdn/nf.pdf', category: 'Nota Fiscal', source: 'accountability' },
    ];
    const processAtts = [
      { id: 'p1', name: 'nf.pdf', url: 'https://cdn/nf.pdf', category: 'Nota Fiscal' },
    ];

    const synced = syncEntryAttachmentsFromProcess(entryAtts, processAtts, new Set());
    expect(synced).toHaveLength(1);
    expect('source' in synced[0]!).toBe(false);

    const stripped = stripAttachmentUiMeta(entryAtts);
    expect('source' in stripped[0]!).toBe(false);
  });
});
