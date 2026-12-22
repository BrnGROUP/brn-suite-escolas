import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase, fetchAllRows } from '../lib/supabaseClient';
import { User, UserRole } from '../types';
import { useToast } from '../context/ToastContext';
import {
    FULL_PASS_CHECKLIST,
    VaultChecklist,
    VaultContractRecord,
    VaultDocument,
    VaultStatementRecord,
    buildVaultDocuments,
    buildZipPathForDoc,
    sanitizePathSegment,
} from '../lib/documentSafeUtils';
import {
    RemoteZipFileItem,
    ZipDownloadProgress,
    downloadRemoteFilesAsZip,
} from '../lib/zipExporter';

export const useDocumentSafe = (user: User) => {
    const { addToast } = useToast();

    const [loading, setLoading] = useState(true);
    const [loadingExtra, setLoadingExtra] = useState(false);
    const [rawEntries, setRawEntries] = useState<any[]>([]);
    const [rawProcesses, setRawProcesses] = useState<any[]>([]);
    const [documents, setDocuments] = useState<VaultDocument[]>([]);
    const [statements, setStatements] = useState<VaultStatementRecord[]>([]);
    const [contracts, setContracts] = useState<VaultContractRecord[]>([]);

    const [schools, setSchools] = useState<any[]>([]);
    const [programs, setPrograms] = useState<any[]>([]);
    const [suppliers, setSuppliers] = useState<any[]>([]);

    const [isSavingChecklist, setIsSavingChecklist] = useState(false);
    const [zipProgress, setZipProgress] = useState<ZipDownloadProgress | null>(null);

    const supplierScopeIds = useMemo(() => {
        if (user.role !== UserRole.FORNECEDOR) return [];
        const list = Array.isArray(user.assignedSuppliers) && user.assignedSuppliers.length > 0
            ? user.assignedSuppliers
            : user.supplierId
                ? [user.supplierId]
                : [];
        return list.filter(Boolean);
    }, [user.role, user.assignedSuppliers, user.supplierId]);

    const applyScopeFilter = useCallback(
        (query: any, options: { hasSupplierColumn?: boolean } = {}) => {
            if (user.role === UserRole.ADMIN || user.role === UserRole.OPERADOR) {
                return query;
            }
            if (user.role === UserRole.FORNECEDOR) {
                if (options.hasSupplierColumn && supplierScopeIds.length > 0) {
                    return query.in('supplier_id', supplierScopeIds);
                }
                return query;
            }
            if (user.schoolId && user.schoolId !== 'all') {
                return query.eq('school_id', user.schoolId);
            }
            if (user.assignedSchools && user.assignedSchools.length > 0) {
                return query.in('school_id', user.assignedSchools);
            }
            return query;
        },
        [user.role, user.schoolId, user.assignedSchools, supplierScopeIds]
    );

    const fetchVaultCore = useCallback(async () => {
        setLoading(true);
        try {
            const [schoolsRes, programsRes, suppliersRes, entries, processes, checklists] = await Promise.all([
                supabase.from('schools').select('id, name, active, status').order('name'),
                supabase.from('programs').select('id, name').order('name'),
                supabase.from('suppliers').select('id, name, cnpj').order('name'),
                fetchAllRows<any>((from, to) => {
                    const q = supabase
                        .from('financial_entries')
                        .select(`
                            id, date, invoice_date, payment_date, description, value, type, status, category,
                            document_number, skip_accountability, is_suspended, attachments,
                            school_id, program_id, supplier_id, contract_id,
                            schools(name), programs(name), suppliers(name)
                        `)
                        .order('date', { ascending: false })
                        .range(from, to);
                    return applyScopeFilter(q, { hasSupplierColumn: true });
                }),
                fetchAllRows<any>((from, to) => {
                    const q = supabase
                        .from('accountability_processes')
                        .select(`
                            id, financial_entry_id, contract_id, school_id, status, is_suspended, attachments, created_at,
                            schools(name),
                            financial_entries(
                                id, description, date, invoice_date, payment_date, value, type, status, category,
                                document_number, is_suspended, school_id, program_id, supplier_id,
                                schools(name), programs(name), suppliers(name)
                            )
                        `)
                        .order('created_at', { ascending: false })
                        .range(from, to);
                    return applyScopeFilter(q);
                }),
                fetchAllRows<any>((from, to) =>
                    supabase
                        .from('document_checklists')
                        .select('attachment_id, entry_id, has_signature, has_stamp, is_legible, is_correct_value, is_correct_date, notes, updated_at')
                        .range(from, to)
                ),
            ]);

            if (schoolsRes.data) setSchools(schoolsRes.data);
            if (programsRes.data) setPrograms(programsRes.data);
            if (suppliersRes.data) setSuppliers(suppliersRes.data);

            // Extra client-side filter for Supplier users on accountability_processes (which filter via financial_entries.supplier_id)
            const scopedProcesses =
                user.role === UserRole.FORNECEDOR && supplierScopeIds.length > 0
                    ? processes.filter((p: any) =>
                          supplierScopeIds.includes(p.financial_entries?.supplier_id)
                      )
                    : processes;

            setRawEntries(entries);
            setRawProcesses(scopedProcesses);
            setDocuments(buildVaultDocuments(entries, scopedProcesses, checklists));
        } catch (err: any) {
            console.error('Error loading DocumentSafe:', err);
            addToast(`Erro ao carregar Cofre Digital: ${err?.message || 'falha inesperada'}`, 'error');
        } finally {
            setLoading(false);
        }
    }, [applyScopeFilter, user.role, supplierScopeIds, addToast]);

    const fetchExtraArchives = useCallback(
        async (processesSnapshot: any[]) => {
            if (user.role === UserRole.FORNECEDOR) {
                setStatements([]);
                setContracts([]);
                return;
            }
            setLoadingExtra(true);
            try {
                const [rawStatements, rawContracts] = await Promise.all([
                    fetchAllRows<any>((from, to) => {
                        const q = supabase
                            .from('bank_statement_uploads')
                            .select(`
                                id, school_id, bank_account_id, month, year, account_type,
                                pdf_url, pdf_name, file_url, file_name,
                                no_movement, no_movement_reason, reported_balance, created_at,
                                schools(name),
                                bank_accounts(name, agency, account_number, program_id, programs(name))
                            `)
                            .order('year', { ascending: false })
                            .order('month', { ascending: false })
                            .range(from, to);
                        return applyScopeFilter(q);
                    }),
                    fetchAllRows<any>((from, to) => {
                        const q = supabase
                            .from('supplier_contracts')
                            .select(`
                                id, contract_number, description, category, status,
                                start_date, end_date, signing_date, monthly_value, total_value,
                                school_id, program_id, supplier_id,
                                schools(name), programs(name), suppliers(name)
                            `)
                            .order('start_date', { ascending: false })
                            .range(from, to);
                        return applyScopeFilter(q, { hasSupplierColumn: true });
                    }),
                ]);

                const mappedStatements: VaultStatementRecord[] = rawStatements.map((s: any) => ({
                    id: s.id,
                    school_id: s.school_id || '',
                    school_name: s.schools?.name || 'Escola não vinculada',
                    program_id: s.bank_accounts?.program_id || '',
                    program_name: s.bank_accounts?.programs?.name || 'Geral',
                    bank_account_id: s.bank_account_id || '',
                    bank_account_label: s.bank_accounts
                        ? `${s.bank_accounts.name || 'Conta'} (Ag ${s.bank_accounts.agency || '—'} / Cc ${s.bank_accounts.account_number || '—'})`
                        : 'Conta Bancária',
                    account_type: s.account_type || 'Conta Corrente',
                    month: Number(s.month) || 1,
                    year: Number(s.year) || new Date().getFullYear(),
                    pdf_url: s.pdf_url,
                    pdf_name: s.pdf_name,
                    file_url: s.file_url,
                    file_name: s.file_name,
                    no_movement: Boolean(s.no_movement),
                    no_movement_reason: s.no_movement_reason,
                    reported_balance: s.reported_balance != null ? Number(s.reported_balance) : null,
                    created_at: s.created_at,
                }));

                // Group attachments per contract from accountability_processes linked to contract_id
                const procByContract = new Map<string, { procId: string; atts: any[] }>();
                for (const p of processesSnapshot || []) {
                    if (!p?.contract_id) continue;
                    const existing: { procId: string; atts: any[] } = procByContract.get(p.contract_id) || {
                        procId: p.id,
                        atts: [],
                    };
                    const pAtts = Array.isArray(p.attachments) ? p.attachments : [];
                    for (const a of pAtts) {
                        if (a?.url && !existing.atts.some((e) => e.url === a.url)) {
                            existing.atts.push(a);
                        }
                    }
                    procByContract.set(p.contract_id, existing);
                }

                const mappedContracts: VaultContractRecord[] = rawContracts.map((c: any) => {
                    const linked = procByContract.get(c.id);
                    return {
                        id: c.id,
                        contract_number: c.contract_number,
                        description: c.description || 'Contrato sem descrição',
                        category: c.category,
                        status: c.status || 'Ativo',
                        start_date: c.start_date,
                        end_date: c.end_date,
                        signing_date: c.signing_date,
                        monthly_value: Number(c.monthly_value) || 0,
                        total_value: Number(c.total_value) || 0,
                        school_id: c.school_id || '',
                        school_name: c.schools?.name || 'Escola não vinculada',
                        program_id: c.program_id || '',
                        program_name: c.programs?.name || 'Geral',
                        supplier_id: c.supplier_id || '',
                        supplier_name: c.suppliers?.name || 'Sem fornecedor',
                        process_id: linked?.procId || null,
                        attachments: linked?.atts || [],
                    };
                });

                setStatements(mappedStatements);
                setContracts(mappedContracts);
            } catch (err: any) {
                console.error('Error loading extra vault archives:', err);
            } finally {
                setLoadingExtra(false);
            }
        },
        [applyScopeFilter, user.role]
    );

    useEffect(() => {
        fetchVaultCore();
    }, [fetchVaultCore]);

    useEffect(() => {
        if (!loading) {
            fetchExtraArchives(rawProcesses);
        }
    }, [loading, rawProcesses, fetchExtraArchives]);

    const saveChecklist = useCallback(
        async (doc: VaultDocument, checklist: VaultChecklist): Promise<boolean> => {
            setIsSavingChecklist(true);
            try {
                const nowIso = new Date().toISOString();
                const payload = {
                    attachment_id: doc.id,
                    entry_id: doc.entry_id || null,
                    has_signature: Boolean(checklist.has_signature),
                    has_stamp: Boolean(checklist.has_stamp),
                    is_legible: Boolean(checklist.is_legible),
                    is_correct_value: Boolean(checklist.is_correct_value),
                    is_correct_date: Boolean(checklist.is_correct_date),
                    notes: checklist.notes || '',
                    checked_by: user.id,
                    updated_at: nowIso,
                };

                const { error } = await supabase
                    .from('document_checklists')
                    .upsert(payload, { onConflict: 'attachment_id' });

                if (error) throw error;

                // Optimistic in-place update (no full reload of 2,000+ rows!)
                const updatedChecklist: VaultChecklist = {
                    has_signature: payload.has_signature,
                    has_stamp: payload.has_stamp,
                    is_legible: payload.is_legible,
                    is_correct_value: payload.is_correct_value,
                    is_correct_date: payload.is_correct_date,
                    notes: payload.notes,
                    updated_at: nowIso,
                };

                setDocuments((prev) =>
                    prev.map((item) =>
                        item.id === doc.id ? { ...item, checklist: updatedChecklist } : item
                    )
                );
                return true;
            } catch (err: any) {
                addToast(`Erro ao salvar conferência: ${err?.message || 'falha inesperada'}`, 'error');
                return false;
            } finally {
                setIsSavingChecklist(false);
            }
        },
        [user.id, addToast]
    );

    const batchValidateDocs = useCallback(
        async (targetDocs: VaultDocument[]): Promise<boolean> => {
            if (targetDocs.length === 0) return false;
            setIsSavingChecklist(true);
            try {
                const nowIso = new Date().toISOString();
                const rows = targetDocs.map((doc) => ({
                    attachment_id: doc.id,
                    entry_id: doc.entry_id || null,
                    ...FULL_PASS_CHECKLIST,
                    notes: doc.checklist?.notes || '',
                    checked_by: user.id,
                    updated_at: nowIso,
                }));

                const { error } = await supabase
                    .from('document_checklists')
                    .upsert(rows, { onConflict: 'attachment_id' });

                if (error) throw error;

                const targetIds = new Set(targetDocs.map((d) => d.id));
                setDocuments((prev) =>
                    prev.map((item) =>
                        targetIds.has(item.id)
                            ? {
                                  ...item,
                                  checklist: {
                                      ...FULL_PASS_CHECKLIST,
                                      notes: item.checklist?.notes || '',
                                      updated_at: nowIso,
                                  },
                              }
                            : item
                    )
                );
                addToast(`${targetDocs.length} documento(s) validado(s) com sucesso!`, 'success');
                return true;
            } catch (err: any) {
                addToast(`Erro na validação em lote: ${err?.message || 'falha inesperada'}`, 'error');
                return false;
            } finally {
                setIsSavingChecklist(false);
            }
        },
        [user.id, addToast]
    );

    const batchResetDocs = useCallback(
        async (targetDocs: VaultDocument[]): Promise<boolean> => {
            if (targetDocs.length === 0) return false;
            setIsSavingChecklist(true);
            try {
                const ids = targetDocs.map((d) => d.id);
                const { error } = await supabase
                    .from('document_checklists')
                    .delete()
                    .in('attachment_id', ids);

                if (error) throw error;

                const idSet = new Set(ids);
                setDocuments((prev) =>
                    prev.map((item) => (idSet.has(item.id) ? { ...item, checklist: undefined } : item))
                );
                addToast(`${targetDocs.length} documento(s) marcado(s) como Pendente.`, 'success');
                return true;
            } catch (err: any) {
                addToast(`Erro ao reabrir conferência: ${err?.message || 'falha inesperada'}`, 'error');
                return false;
            } finally {
                setIsSavingChecklist(false);
            }
        },
        [addToast]
    );

    const exportDocsAsZip = useCallback(
        async (targetDocs: VaultDocument[], zipTitle: string) => {
            const validDocs = targetDocs.filter((d) => Boolean(d.url));
            if (validDocs.length === 0) {
                addToast('Nenhum arquivo disponível para exportar.', 'warning');
                return;
            }
            if (validDocs.length > 250) {
                addToast(
                    `O recorte possui ${validDocs.length} arquivos. Filtre por escola/programa ou selecione até 250 arquivos por vez para baixar o ZIP com rapidez.`,
                    'warning'
                );
                return;
            }

            const items: RemoteZipFileItem[] = validDocs.map((doc) => ({
                url: doc.url,
                path: buildZipPathForDoc(doc),
            }));

            setZipProgress({ completed: 0, total: items.length, failed: 0 });
            try {
                const safeZipName = `${sanitizePathSegment(zipTitle, 60)}.zip`;
                const result = await downloadRemoteFilesAsZip(items, safeZipName, (prog) => {
                    setZipProgress(prog);
                });

                if (result.added === 0) {
                    addToast('Não foi possível baixar os arquivos para gerar o ZIP.', 'error');
                } else if (result.failed > 0) {
                    addToast(
                        `ZIP gerado com ${result.added} arquivo(s) (${result.failed} não puderam ser baixados).`,
                        'warning'
                    );
                } else {
                    addToast(`ZIP gerado com ${result.added} arquivo(s) organizado(s) em pastas!`, 'success');
                }
            } catch (err: any) {
                addToast(`Erro ao gerar ZIP: ${err?.message || 'falha inesperada'}`, 'error');
            } finally {
                setZipProgress(null);
            }
        },
        [addToast]
    );

    const exportStatementsAsZip = useCallback(
        async (targetStatements: VaultStatementRecord[], zipTitle: string) => {
            const items: RemoteZipFileItem[] = [];
            for (const st of targetStatements) {
                const schoolDir = sanitizePathSegment(st.school_name, 50);
                const periodDir = `${st.year}-${String(st.month).padStart(2, '0')}`;
                const accDir = sanitizePathSegment(`${st.program_name} - ${st.account_type}`, 50);
                if (st.pdf_url && st.pdf_url !== 'EXEMPT') {
                    items.push({
                        url: st.pdf_url,
                        path: `${schoolDir}/${periodDir}/${accDir}/${sanitizePathSegment(st.pdf_name || 'extrato.pdf', 80)}`,
                    });
                }
                if (st.file_url && st.file_url !== 'EXEMPT') {
                    items.push({
                        url: st.file_url,
                        path: `${schoolDir}/${periodDir}/${accDir}/${sanitizePathSegment(st.file_name || 'extrato_dados.ofx', 80)}`,
                    });
                }
            }

            if (items.length === 0) {
                addToast('Nenhum arquivo de extrato disponível para baixar neste filtro.', 'warning');
                return;
            }
            if (items.length > 250) {
                addToast(
                    `Há ${items.length} arquivos de extrato. Filtre por escola ou ano/mês para exportar até 250 por vez.`,
                    'warning'
                );
                return;
            }

            setZipProgress({ completed: 0, total: items.length, failed: 0 });
            try {
                const result = await downloadRemoteFilesAsZip(
                    items,
                    `${sanitizePathSegment(zipTitle, 60)}.zip`,
                    (prog) => setZipProgress(prog)
                );
                if (result.added > 0) {
                    addToast(
                        `ZIP de extratos gerado com ${result.added} arquivo(s)${result.failed > 0 ? ` (${result.failed} falharam)` : ''}!`,
                        result.failed > 0 ? 'warning' : 'success'
                    );
                } else {
                    addToast('Não foi possível baixar os extratos.', 'error');
                }
            } finally {
                setZipProgress(null);
            }
        },
        [addToast]
    );

    return {
        loading,
        loadingExtra,
        rawEntries,
        rawProcesses,
        documents,
        statements,
        contracts,
        schools,
        programs,
        suppliers,
        isSavingChecklist,
        zipProgress,
        refresh: fetchVaultCore,
        saveChecklist,
        batchValidateDocs,
        batchResetDocs,
        exportDocsAsZip,
        exportStatementsAsZip,
    };
};
