import { describe, it, expect } from 'vitest';
import {
    INITIAL_VAULT_FILTERS,
    buildVaultDocuments,
    buildZipPathForDoc,
    computeDocumentationGaps,
    computeVaultStats,
    filterVaultDocuments,
    formatIsoDateBR,
    getChecklistStatus,
    groupDocumentsIntoDossiers,
} from './documentSafeUtils';
import { createZipArchive, crc32 } from './zipExporter';

describe('documentSafeUtils', () => {
    const sampleEntries = [
        {
            id: 'e1',
            date: '2026-08-17',
            payment_date: '2026-08-18',
            description: 'FARDAMENTO DOS ALUNOS',
            value: -7130,
            type: 'Saída',
            status: 'Pago',
            category: 'Compra de Produtos',
            document_number: '39',
            school_id: 's1',
            program_id: 'p1',
            supplier_id: 'sup1',
            schools: { name: 'ESCOLA BENEDITA' },
            programs: { name: 'Escola da Hora' },
            suppliers: { name: 'FORNECEDOR A' },
            attachments: [
                { id: 'att-nf', name: 'nota.pdf', url: 'https://cdn/nota.pdf', category: 'Nota Fiscal' },
                { id: 'att-comp', name: 'comp.pdf', url: 'https://cdn/comp.pdf', category: 'Comprovante' },
                { id: 'att-full', name: 'dossie.pdf', url: 'https://cdn/dossie.pdf', category: 'Prestação Completa' },
            ],
        },
        {
            id: 'e2',
            date: '2026-08-20',
            description: 'COMPRA SEM ANEXO',
            value: -1500,
            type: 'Saída',
            status: 'Pago',
            category: 'Compra de Produtos',
            school_id: 's1',
            program_id: 'p1',
            supplier_id: 'sup1',
            schools: { name: 'ESCOLA BENEDITA' },
            programs: { name: 'Escola da Hora' },
            suppliers: { name: 'FORNECEDOR A' },
            attachments: [],
        },
    ];

    const sampleProcesses = [
        {
            id: 'proc-1',
            financial_entry_id: 'e1',
            school_id: 's1',
            status: 'Concluído',
            schools: { name: 'ESCOLA BENEDITA' },
            financial_entries: sampleEntries[0],
            attachments: [
                // Mesma URL que já está em e1 (deve deduplicar!)
                { id: 'att-full-copy', name: 'dossie.pdf', url: 'https://cdn/dossie.pdf', category: 'Prestação Completa' },
                { id: 'att-ata', name: 'ata.pdf', url: 'https://cdn/ata.pdf', category: 'Ata de Assembleia' },
            ],
        },
    ];

    const sampleChecklists = [
        {
            attachment_id: 'att-nf',
            has_signature: true,
            has_stamp: true,
            is_legible: true,
            is_correct_value: true,
            is_correct_date: true,
            notes: '',
        },
        {
            attachment_id: 'att-comp',
            has_signature: true,
            has_stamp: false,
            is_legible: true,
            is_correct_value: true,
            is_correct_date: true,
            notes: 'Falta carimbo',
        },
    ];

    it('deduplica anexos por URL entre lancamento e prestacao e calcula KPIs corretamente', () => {
        const docs = buildVaultDocuments(sampleEntries, sampleProcesses, sampleChecklists);
        expect(docs).toHaveLength(4); // nota, comp, dossie (sem duplicar), ata

        const stats = computeVaultStats(docs);
        expect(stats.total).toBe(4);
        expect(stats.validated).toBe(1);
        expect(stats.issues).toBe(1);
        expect(stats.pending).toBe(2);
        expect(stats.fullPackets).toBe(1);
    });

    it('agrupa documentos em dossies com indicadores de completude e contagem de checklist', () => {
        const docs = buildVaultDocuments(sampleEntries, sampleProcesses, sampleChecklists);
        const dossiers = groupDocumentsIntoDossiers(docs);

        expect(dossiers).toHaveLength(1);
        const d = dossiers[0]!;
        expect(d.documents).toHaveLength(4);
        expect(d.documents[0]?.has_full_packet).toBe(true); // Prestação Completa fixada no topo
        expect(d.completeness.hasInvoice).toBe(true);
        expect(d.completeness.hasVoucher).toBe(true);
        expect(d.completeness.hasFullPacket).toBe(true);
        expect(d.validatedCount).toBe(1);
        expect(d.issuesCount).toBe(1);
        expect(d.pendingCount).toBe(2);
    });

    it('filtra por quick pills, categorias, periodo e termo de busca sem deslocar datas', () => {
        const docs = buildVaultDocuments(sampleEntries, sampleProcesses, sampleChecklists);

        const onlyIssues = filterVaultDocuments(docs, { ...INITIAL_VAULT_FILTERS, quick: 'issues' });
        expect(onlyIssues).toHaveLength(1);
        expect(getChecklistStatus(onlyIssues[0]?.checklist)).toBe('ressalvas');

        const onlyFull = filterVaultDocuments(docs, { ...INITIAL_VAULT_FILTERS, quick: 'full_packet' });
        expect(onlyFull).toHaveLength(1);
        expect(onlyFull[0]?.category).toBe('Prestação Completa');

        const byNotes = filterVaultDocuments(docs, { ...INITIAL_VAULT_FILTERS, quick: 'with_notes' });
        expect(byNotes).toHaveLength(1);

        expect(formatIsoDateBR('2026-08-17')).toBe('17/08/2026');
        expect(buildZipPathForDoc(onlyFull[0]!)).toContain('ESCOLA BENEDITA/Escola da Hora/');
    });

    it('identifica lacunas documentais em despesas pagas sem anexos obrigatorios', () => {
        const gaps = computeDocumentationGaps(sampleEntries, sampleProcesses, INITIAL_VAULT_FILTERS);
        // e1 tem Prestação Completa (0 lacunas); e2 está paga sem nenhum anexo (4 lacunas)
        expect(gaps).toHaveLength(1);
        expect(gaps[0]?.entry_id).toBe('e2');
        expect(gaps[0]?.missingDocs).toEqual([
            'Nota Fiscal',
            'Comprovante',
            'Certidões / CNPJ',
            'Prestação Completa',
        ]);
    });

    it('gera arquivo ZIP valido com assinaturas PKZIP e CRC-32 correto', () => {
        const encoder = new TextEncoder();
        const bytes = encoder.encode('conteudo de teste BRN');
        expect(crc32(encoder.encode('123456789'))).toBe(0xcbf43926);

        const zip = createZipArchive([
            { path: 'Escola/Programa/Prestação Completa.txt', data: bytes },
            { path: 'Escola/Programa/Prestação Completa.txt', data: bytes }, // Testa deduplicação de nome
        ]);

        // Local file header magic: PK\x03\x04
        expect(zip[0]).toBe(0x50);
        expect(zip[1]).toBe(0x4b);
        expect(zip[2]).toBe(0x03);
        expect(zip[3]).toBe(0x04);

        // End of central directory magic: PK\x05\x06 at last 22 bytes
        const eocdOffset = zip.length - 22;
        expect(zip[eocdOffset]).toBe(0x50);
        expect(zip[eocdOffset + 1]).toBe(0x4b);
        expect(zip[eocdOffset + 2]).toBe(0x05);
        expect(zip[eocdOffset + 3]).toBe(0x06);
    });
});
