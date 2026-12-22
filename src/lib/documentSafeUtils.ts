import { SchoolStatusFilter } from './schoolStatus';
import {
    hasFullAccountabilityPacketAttachment,
    hasPaymentVoucherAttachment,
    isEntryStatusPaidLike,
    isSimplifiedEntryCategory,
} from './entryValidation';

export interface VaultChecklist {
    has_signature: boolean;
    has_stamp: boolean;
    is_legible: boolean;
    is_correct_value: boolean;
    is_correct_date: boolean;
    notes: string;
    updated_at?: string;
}

export type ChecklistAuditStatus = 'validado' | 'ressalvas' | 'pendente';

export type VaultQuickFilter =
    | 'all'
    | 'pending'
    | 'validated'
    | 'issues'
    | 'full_packet'
    | 'with_notes';

export interface VaultDocument {
    id: string;
    name: string;
    url: string;
    type?: string;
    category: string;
    source: 'entry' | 'process';
    entry_id: string | null;
    process_id: string | null;
    dossier_key: string;
    entry_description: string;
    entry_date: string;
    entry_status: string;
    entry_type: 'Entrada' | 'Saída';
    entry_category: string;
    document_number?: string;
    is_suspended: boolean;
    school_id: string;
    school_name: string;
    program_id: string;
    program_name: string;
    supplier_id: string;
    supplier_name: string;
    value: number;
    has_full_packet: boolean;
    checklist?: VaultChecklist;
}

export interface VaultDossier {
    key: string;
    entry_id: string | null;
    process_id: string | null;
    description: string;
    date: string;
    value: number;
    entry_status: string;
    entry_type: 'Entrada' | 'Saída';
    document_number?: string;
    is_suspended: boolean;
    school_id: string;
    school_name: string;
    program_id: string;
    program_name: string;
    supplier_id: string;
    supplier_name: string;
    documents: VaultDocument[];
    validatedCount: number;
    issuesCount: number;
    pendingCount: number;
    completeness: {
        hasInvoice: boolean;
        hasMirror: boolean;
        hasVoucher: boolean;
        hasCerts: boolean;
        hasCnpj: boolean;
        hasFullPacket: boolean;
    };
}

export interface VaultGapRecord {
    entry_id: string;
    process_id: string | null;
    description: string;
    date: string;
    value: number;
    status: string;
    document_number?: string;
    school_id: string;
    school_name: string;
    program_id: string;
    program_name: string;
    supplier_id: string;
    supplier_name: string;
    attachmentCount: number;
    missingDocs: Array<'Nota Fiscal' | 'Comprovante' | 'Certidões / CNPJ' | 'Prestação Completa'>;
}

export interface VaultStatementRecord {
    id: string;
    school_id: string;
    school_name: string;
    program_id: string;
    program_name: string;
    bank_account_id: string;
    bank_account_label: string;
    account_type: string;
    month: number;
    year: number;
    pdf_url?: string | null;
    pdf_name?: string | null;
    file_url?: string | null;
    file_name?: string | null;
    no_movement?: boolean;
    no_movement_reason?: string | null;
    reported_balance?: number | null;
    created_at?: string;
}

export interface VaultContractRecord {
    id: string;
    contract_number?: string | null;
    description: string;
    category?: string | null;
    status: string;
    start_date?: string | null;
    end_date?: string | null;
    signing_date?: string | null;
    monthly_value: number;
    total_value: number;
    school_id: string;
    school_name: string;
    program_id: string;
    program_name: string;
    supplier_id: string;
    supplier_name: string;
    process_id: string | null;
    attachments: Array<{ id?: string; name?: string; url: string; category?: string }>;
}

export interface VaultFilters {
    search: string;
    schoolStatus: SchoolStatusFilter;
    schools: string[];
    programs: string[];
    categories: string[];
    suppliers: string[];
    period: string; // "MM-YYYY"
    startDate: string;
    endDate: string;
    quick: VaultQuickFilter;
}

export const INITIAL_VAULT_FILTERS: VaultFilters = {
    search: '',
    schoolStatus: 'ativa',
    schools: [],
    programs: [],
    categories: [],
    suppliers: [],
    period: '',
    startDate: '',
    endDate: '',
    quick: 'all',
};

export const FULL_PASS_CHECKLIST: VaultChecklist = {
    has_signature: true,
    has_stamp: true,
    is_legible: true,
    is_correct_value: true,
    is_correct_date: true,
    notes: '',
};

const normalizeText = (raw?: string | null): string =>
    (raw || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

export const normalizeCategoryGroup = (category?: string | null): string => {
    const raw = (category || '').trim();
    if (!raw) return 'Outros';
    const norm = normalizeText(raw);
    if (norm === 'prestacao completa') return 'Prestação Completa';
    if (norm === 'certidoes' || norm.startsWith('certidao')) return 'Certidões';
    if (norm === 'comprovante' || norm === 'comprovante de pagamento') return 'Comprovante';
    if (norm === 'justificativa / outros' || norm === 'justificativa / complementar') return 'Justificativa / Outros';
    return raw;
};

export const getChecklistPassedCount = (checklist?: VaultChecklist): number => {
    if (!checklist) return 0;
    return [
        checklist.has_signature,
        checklist.has_stamp,
        checklist.is_legible,
        checklist.is_correct_value,
        checklist.is_correct_date,
    ].filter(Boolean).length;
};

export const getChecklistStatus = (checklist?: VaultChecklist): ChecklistAuditStatus => {
    if (!checklist) return 'pendente';
    return getChecklistPassedCount(checklist) === 5 ? 'validado' : 'ressalvas';
};

export const formatIsoDateBR = (raw?: string | null): string => {
    if (!raw) return '—';
    const match = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[3]}/${match[2]}/${match[1]}`;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw);
    return d.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
};

export const extractYearMonthKey = (raw?: string | null): string => {
    if (!raw) return '';
    const match = String(raw).match(/^(\d{4})-(\d{2})/);
    if (match) return `${match[2]}-${match[1]}`;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    return `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${d.getUTCFullYear()}`;
};

export const buildVaultDocuments = (
    entries: any[],
    processes: any[],
    checklists: any[]
): VaultDocument[] => {
    const checklistById = new Map<string, VaultChecklist>();
    for (const c of checklists || []) {
        if (!c?.attachment_id) continue;
        checklistById.set(String(c.attachment_id), {
            has_signature: Boolean(c.has_signature),
            has_stamp: Boolean(c.has_stamp),
            is_legible: Boolean(c.is_legible),
            is_correct_value: Boolean(c.is_correct_value),
            is_correct_date: Boolean(c.is_correct_date),
            notes: c.notes || '',
            updated_at: c.updated_at,
        });
    }

    const processByEntryId = new Map<string, any>();
    for (const proc of processes || []) {
        if (proc?.financial_entry_id) {
            processByEntryId.set(proc.financial_entry_id, proc);
        }
    }

    const docs: VaultDocument[] = [];
    const seenUrls = new Set<string>();
    const seenIds = new Set<string>();

    const pushDoc = (doc: VaultDocument) => {
        const cleanUrl = (doc.url || '').trim();
        if (cleanUrl && seenUrls.has(cleanUrl)) {
            // If duplicate URL exists and the new record carries a saved checklist that the previous one didn't, enrich it
            if (doc.checklist) {
                const existing = docs.find((d) => (d.url || '').trim() === cleanUrl);
                if (existing && !existing.checklist) {
                    existing.checklist = doc.checklist;
                }
            }
            return;
        }
        if (seenIds.has(doc.id)) return;
        if (cleanUrl) seenUrls.add(cleanUrl);
        seenIds.add(doc.id);
        docs.push(doc);
    };

    // 1. Attachments from financial_entries
    for (const entry of entries || []) {
        const atts = Array.isArray(entry.attachments) ? entry.attachments : [];
        if (atts.length === 0) continue;
        const linkedProc = processByEntryId.get(entry.id);
        const dossierKey = linkedProc?.id ? `proc:${linkedProc.id}` : `entry:${entry.id}`;
        const dateStr = entry.payment_date || entry.invoice_date || entry.date || '';

        for (let idx = 0; idx < atts.length; idx++) {
            const att = atts[idx];
            if (!att?.url) continue;
            const attId = String(att.id || `${entry.id}-att-${idx}`);
            const category = (att.category || 'Outros').trim();
            pushDoc({
                id: attId,
                name: att.name || 'Documento sem nome',
                url: att.url,
                type: att.type,
                category,
                source: 'entry',
                entry_id: entry.id,
                process_id: linkedProc?.id || null,
                dossier_key: dossierKey,
                entry_description: entry.description || 'Sem descrição',
                entry_date: dateStr,
                entry_status: entry.status || 'Pendente',
                entry_type: entry.type === 'Entrada' ? 'Entrada' : 'Saída',
                entry_category: entry.category || '',
                document_number: entry.document_number || '',
                is_suspended: Boolean(entry.is_suspended),
                school_id: entry.school_id || '',
                school_name: entry.schools?.name || 'Escola não vinculada',
                program_id: entry.program_id || '',
                program_name: entry.programs?.name || 'Geral',
                supplier_id: entry.supplier_id || '',
                supplier_name: entry.suppliers?.name || 'Sem fornecedor',
                value: Math.abs(Number(entry.value) || 0),
                has_full_packet: hasFullAccountabilityPacketAttachment([att]),
                checklist: checklistById.get(attId),
            });
        }
    }

    // 2. Attachments from accountability_processes (technical + contract award processes)
    for (const proc of processes || []) {
        const atts = Array.isArray(proc.attachments) ? proc.attachments : [];
        if (atts.length === 0) continue;
        const entry = proc.financial_entries;
        const dossierKey = `proc:${proc.id}`;
        const dateStr = entry?.payment_date || entry?.invoice_date || entry?.date || proc.created_at || '';

        for (let idx = 0; idx < atts.length; idx++) {
            const att = atts[idx];
            if (!att?.url) continue;
            const attId = String(att.id || `${proc.id}-patt-${idx}`);
            const category = (att.category || 'Outros').trim();
            pushDoc({
                id: attId,
                name: att.name || 'Documento técnico',
                url: att.url,
                type: att.type,
                category,
                source: 'process',
                entry_id: proc.financial_entry_id || null,
                process_id: proc.id,
                dossier_key: dossierKey,
                entry_description: entry?.description || 'Documentação de Processo / Contrato',
                entry_date: dateStr,
                entry_status: entry?.status || proc.status || 'Em Andamento',
                entry_type: entry?.type === 'Entrada' ? 'Entrada' : 'Saída',
                entry_category: entry?.category || '',
                document_number: entry?.document_number || '',
                is_suspended: Boolean(proc.is_suspended || entry?.is_suspended),
                school_id: proc.school_id || entry?.school_id || '',
                school_name: proc.schools?.name || entry?.schools?.name || 'Escola não vinculada',
                program_id: entry?.program_id || '',
                program_name: entry?.programs?.name || 'Geral',
                supplier_id: entry?.supplier_id || '',
                supplier_name: entry?.suppliers?.name || 'Sem fornecedor',
                value: Math.abs(Number(entry?.value) || 0),
                has_full_packet: hasFullAccountabilityPacketAttachment([att]),
                checklist: checklistById.get(attId),
            });
        }
    }

    // Sort newest first, with Prestação Completa pinned within same date/dossier
    return docs.sort((a, b) => {
        const dateCmp = String(b.entry_date || '').localeCompare(String(a.entry_date || ''));
        if (dateCmp !== 0) return dateCmp;
        return (a.has_full_packet ? 0 : 1) - (b.has_full_packet ? 0 : 1);
    });
};

export const filterVaultDocuments = (
    docs: VaultDocument[],
    filters: VaultFilters,
    includedSchoolIds?: Set<string> | null
): VaultDocument[] => {
    const searchNorm = normalizeText(filters.search);
    const schoolSet = filters.schools.length > 0 ? new Set(filters.schools) : null;
    const programSet = filters.programs.length > 0 ? new Set(filters.programs) : null;
    const categorySet = filters.categories.length > 0 ? new Set(filters.categories) : null;
    const supplierSet = filters.suppliers.length > 0 ? new Set(filters.suppliers) : null;

    return docs.filter((doc) => {
        if (schoolSet) {
            if (!schoolSet.has(doc.school_id)) return false;
        } else if (includedSchoolIds && includedSchoolIds.size > 0 && doc.school_id) {
            if (!includedSchoolIds.has(doc.school_id)) return false;
        }

        if (programSet && !programSet.has(doc.program_id)) return false;
        if (supplierSet && !supplierSet.has(doc.supplier_id)) return false;

        if (categorySet) {
            const grouped = normalizeCategoryGroup(doc.category);
            if (!categorySet.has(grouped) && !categorySet.has(doc.category)) return false;
        }

        if (filters.period) {
            if (extractYearMonthKey(doc.entry_date) !== filters.period) return false;
        }

        const isoDay = String(doc.entry_date || '').slice(0, 10);
        if (filters.startDate && isoDay && isoDay < filters.startDate) return false;
        if (filters.endDate && isoDay && isoDay > filters.endDate) return false;

        if (filters.quick !== 'all') {
            const status = getChecklistStatus(doc.checklist);
            if (filters.quick === 'pending' && status !== 'pendente') return false;
            if (filters.quick === 'validated' && status !== 'validado') return false;
            if (filters.quick === 'issues' && status !== 'ressalvas') return false;
            if (filters.quick === 'full_packet' && !doc.has_full_packet) return false;
            if (filters.quick === 'with_notes' && !doc.checklist?.notes?.trim()) return false;
        }

        if (searchNorm) {
            const haystack = normalizeText(
                `${doc.name} ${doc.entry_description} ${doc.supplier_name} ${doc.school_name} ${doc.program_name} ${doc.category} ${doc.document_number || ''} ${doc.value}`
            );
            if (!haystack.includes(searchNorm)) return false;
        }

        return true;
    });
};

export const computeVaultStats = (docs: VaultDocument[]) => {
    let validated = 0;
    let issues = 0;
    let pending = 0;
    let fullPackets = 0;

    for (const doc of docs) {
        const st = getChecklistStatus(doc.checklist);
        if (st === 'validado') validated++;
        else if (st === 'ressalvas') issues++;
        else pending++;
        if (doc.has_full_packet) fullPackets++;
    }

    return {
        total: docs.length,
        validated,
        issues,
        pending,
        fullPackets,
    };
};

export const groupDocumentsIntoDossiers = (docs: VaultDocument[]): VaultDossier[] => {
    const map = new Map<string, VaultDossier>();

    for (const doc of docs) {
        let dossier = map.get(doc.dossier_key);
        if (!dossier) {
            dossier = {
                key: doc.dossier_key,
                entry_id: doc.entry_id,
                process_id: doc.process_id,
                description: doc.entry_description,
                date: doc.entry_date,
                value: doc.value,
                entry_status: doc.entry_status,
                entry_type: doc.entry_type,
                document_number: doc.document_number,
                is_suspended: doc.is_suspended,
                school_id: doc.school_id,
                school_name: doc.school_name,
                program_id: doc.program_id,
                program_name: doc.program_name,
                supplier_id: doc.supplier_id,
                supplier_name: doc.supplier_name,
                documents: [],
                validatedCount: 0,
                issuesCount: 0,
                pendingCount: 0,
                completeness: {
                    hasInvoice: false,
                    hasMirror: false,
                    hasVoucher: false,
                    hasCerts: false,
                    hasCnpj: false,
                    hasFullPacket: false,
                },
            };
            map.set(doc.dossier_key, dossier);
        }

        dossier.documents.push(doc);

        const st = getChecklistStatus(doc.checklist);
        if (st === 'validado') dossier.validatedCount++;
        else if (st === 'ressalvas') dossier.issuesCount++;
        else dossier.pendingCount++;

        const catNorm = normalizeText(doc.category);
        if (catNorm === 'nota fiscal' || catNorm.includes('guia')) dossier.completeness.hasInvoice = true;
        if (catNorm === 'espelho da nota') dossier.completeness.hasMirror = true;
        if (hasPaymentVoucherAttachment([doc])) dossier.completeness.hasVoucher = true;
        if (catNorm === 'certidoes' || catNorm.startsWith('certidao')) dossier.completeness.hasCerts = true;
        if (catNorm === 'cnpj') dossier.completeness.hasCnpj = true;
        if (doc.has_full_packet) dossier.completeness.hasFullPacket = true;
    }

    const list = Array.from(map.values());
    for (const d of list) {
        d.documents.sort((a, b) => (a.has_full_packet ? 0 : 1) - (b.has_full_packet ? 0 : 1));
    }

    return list.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
};

export const computeDocumentationGaps = (
    entries: any[],
    processes: any[],
    filters: Pick<VaultFilters, 'search' | 'schools' | 'programs' | 'suppliers' | 'period' | 'startDate' | 'endDate'>,
    includedSchoolIds?: Set<string> | null
): VaultGapRecord[] => {
    const procByEntry = new Map<string, any>();
    for (const p of processes || []) {
        if (p?.financial_entry_id) procByEntry.set(p.financial_entry_id, p);
    }

    const searchNorm = normalizeText(filters.search);
    const schoolSet = filters.schools.length > 0 ? new Set(filters.schools) : null;
    const programSet = filters.programs.length > 0 ? new Set(filters.programs) : null;
    const supplierSet = filters.suppliers.length > 0 ? new Set(filters.suppliers) : null;

    const gaps: VaultGapRecord[] = [];

    for (const entry of entries || []) {
        if (entry.type !== 'Saída') continue;
        if (entry.is_suspended) continue;
        if (entry.skip_accountability) continue;
        if (isSimplifiedEntryCategory(entry.category)) continue;
        if (String(entry.status || '').toLowerCase().includes('estorn')) continue;

        if (schoolSet) {
            if (!schoolSet.has(entry.school_id)) continue;
        } else if (includedSchoolIds && includedSchoolIds.size > 0 && entry.school_id) {
            if (!includedSchoolIds.has(entry.school_id)) continue;
        }

        if (programSet && !programSet.has(entry.program_id)) continue;
        if (supplierSet && !supplierSet.has(entry.supplier_id)) continue;

        const dateStr = entry.payment_date || entry.invoice_date || entry.date || '';
        if (filters.period && extractYearMonthKey(dateStr) !== filters.period) continue;
        const isoDay = String(dateStr).slice(0, 10);
        if (filters.startDate && isoDay && isoDay < filters.startDate) continue;
        if (filters.endDate && isoDay && isoDay > filters.endDate) continue;

        const linkedProc = procByEntry.get(entry.id);
        const mergedAtts = [
            ...(Array.isArray(entry.attachments) ? entry.attachments : []),
            ...(Array.isArray(linkedProc?.attachments) ? linkedProc.attachments : []),
        ];

        const hasFullPacket = hasFullAccountabilityPacketAttachment(mergedAtts);
        const hasInvoice = hasFullPacket || mergedAtts.some((a: any) => {
            const c = normalizeText(a?.category);
            return c === 'nota fiscal' || c.includes('guia');
        });
        const hasVoucher = hasPaymentVoucherAttachment(mergedAtts);
        const hasCertsOrCnpj = hasFullPacket || mergedAtts.some((a: any) => {
            const c = normalizeText(a?.category);
            return c === 'certidoes' || c.startsWith('certidao') || c === 'cnpj';
        });

        const missingDocs: VaultGapRecord['missingDocs'] = [];
        if (!hasInvoice) missingDocs.push('Nota Fiscal');
        if (isEntryStatusPaidLike(entry.status) && !hasVoucher) missingDocs.push('Comprovante');
        if (!hasCertsOrCnpj) missingDocs.push('Certidões / CNPJ');
        if (!hasFullPacket) missingDocs.push('Prestação Completa');

        if (missingDocs.length === 0) continue;

        const schoolName = entry.schools?.name || 'Escola não vinculada';
        const programName = entry.programs?.name || 'Geral';
        const supplierName = entry.suppliers?.name || 'Sem fornecedor';

        if (searchNorm) {
            const haystack = normalizeText(
                `${entry.description} ${schoolName} ${programName} ${supplierName} ${entry.document_number || ''}`
            );
            if (!haystack.includes(searchNorm)) continue;
        }

        gaps.push({
            entry_id: entry.id,
            process_id: linkedProc?.id || null,
            description: entry.description || 'Sem descrição',
            date: dateStr,
            value: Math.abs(Number(entry.value) || 0),
            status: entry.status || 'Pendente',
            document_number: entry.document_number || '',
            school_id: entry.school_id || '',
            school_name: schoolName,
            program_id: entry.program_id || '',
            program_name: programName,
            supplier_id: entry.supplier_id || '',
            supplier_name: supplierName,
            attachmentCount: mergedAtts.length,
            missingDocs,
        });
    }

    return gaps.sort((a, b) => b.missingDocs.length - a.missingDocs.length || String(b.date).localeCompare(String(a.date)));
};

export const sanitizePathSegment = (raw: string, maxLen = 60): string => {
    const cleaned = (raw || 'SEM_NOME')
        .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return (cleaned || 'SEM_NOME').slice(0, maxLen).trim();
};

export const buildZipPathForDoc = (doc: VaultDocument): string => {
    const schoolDir = sanitizePathSegment(doc.school_name, 50);
    const programDir = sanitizePathSegment(doc.program_name, 40);
    const dayPrefix = String(doc.entry_date || '').slice(0, 10) || 'SEM-DATA';
    const dossierDir = sanitizePathSegment(`${dayPrefix} - ${doc.entry_description}`, 55);
    const catTag = sanitizePathSegment(doc.category, 25);
    const fileName = sanitizePathSegment(doc.name, 80);
    return `${schoolDir}/${programDir}/${dossierDir}/[${catTag}] ${fileName}`;
};

export const isPreviewablePdf = (url?: string, name?: string): boolean => {
    const s = `${name || ''} ${url || ''}`.toLowerCase();
    return s.includes('.pdf');
};

export const isPreviewableImage = (url?: string, name?: string): boolean => {
    const s = `${name || ''} ${url || ''}`.toLowerCase();
    return /\.(png|jpe?g|webp|gif|bmp)(\?|$|\s)/.test(s);
};
