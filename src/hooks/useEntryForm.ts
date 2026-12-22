import * as React from 'react';
import { supabase } from '../lib/supabaseClient';
import { TransactionStatus, TransactionNature, User, UserRole } from '../types';
import { useToast } from '../context/ToastContext';
import { useFileUpload } from './useFileUpload';
import { ENTRY_CATEGORIES, EXIT_CATEGORIES } from '../lib/constants';
import { isSchoolOperational } from '../lib/schoolStatus';
import { calculateContractExecutedValue, updateContractStatusFromEntries } from '../lib/contractStatusHelper';
import {
    DuplicateCheckResult,
    ExistingEntrySnapshot,
    evaluateDuplicateRisk,
    findInlineInvoiceMatches,
    findInlinePaymentMatches,
    normalizeAuthNumber,
    normalizeDocumentNumber,
} from '../lib/entryDuplicateCheck';
import {
    ENTRY_FIELD_DOM_IDS,
    EntryFieldErrors,
    EntryValidationField,
    GENERAL_RUBRIC_SENTINEL,
    getMissingPaidRequirements,
    hasPaymentVoucherAttachment,
    isEntryStatusPaidLike,
    normalizeRubricIdForDb,
    shouldAutoConcludeAccountability,
    validateEntryForm,
} from '../lib/entryValidation';
import { removeAttachmentsByKeys, stripAttachmentUiMeta } from '../lib/attachmentSync';

export interface SplitItem {
    id: string;
    rubricId: string;
    rubricName: string;
    nature: TransactionNature;
    value: number;
    description: string;
}

export interface PlanItemPrefill {
    planItemId: string;
    schoolId: string;
    programId: string;
    rubricId?: string;
    nature: 'Custeio' | 'Capital';
    description: string;
    category?: string;
    value?: number;
    contractId?: string;
}

interface UseEntryFormProps {
    isOpen: boolean;
    onClose: () => void;
    user: User;
    editingId: string | null;
    editingBatchId: string | null;
    auxData: any;
    accessibleSchools: any[];
    onSave: () => void;
    prefillFromPlanItem?: PlanItemPrefill | null;
}

export const useEntryForm = ({
    isOpen,
    onClose,
    user,
    editingId,
    editingBatchId,
    auxData,
    accessibleSchools,
    onSave,
    prefillFromPlanItem = null
}: UseEntryFormProps) => {
    // UI States
    const [activeTab, setActiveTab] = React.useState<'dados' | 'historico'>('dados');
    const [isSaving, setIsSaving] = React.useState(false);
    const isSavingRef = React.useRef(false);
    const [inlineDocWarning, setInlineDocWarning] = React.useState<ExistingEntrySnapshot | null>(null);
    const [inlineAuthWarning, setInlineAuthWarning] = React.useState<ExistingEntrySnapshot | null>(null);
    const [duplicateAlert, setDuplicateAlert] = React.useState<DuplicateCheckResult | null>(null);
    const [fieldErrors, setFieldErrors] = React.useState<EntryFieldErrors>({});
    const schoolEntriesCacheRef = React.useRef<{ schoolId: string; rows: ExistingEntrySnapshot[]; fetchedAt: number } | null>(null);
    const { addToast } = useToast();
    const { uploadFile, isUploading } = useFileUpload({ bucket: 'documents', compress: true });

    // Form State
    const [type, setType] = React.useState<'Entrada' | 'Saída'>('Saída');
    const [category, setCategory] = React.useState('');
    const [selectedSchoolId, setSelectedSchoolId] = React.useState('');
    const [date, setDate] = React.useState('');
    const [selectedProgramId, setSelectedProgramId] = React.useState('');
    const [totalValue, setTotalValue] = React.useState('');
    const [mainDescription, setMainDescription] = React.useState('');
    const [notes, setNotes] = React.useState('');
    const [selectedSupplierId, setSelectedSupplierId] = React.useState('');
    const [supplierSearch, setSupplierSearch] = React.useState('');
    const [schoolSearch, setSchoolSearch] = React.useState('');
    const [programSearch, setProgramSearch] = React.useState('');
    const [status, setStatus] = React.useState<TransactionStatus>(TransactionStatus.PENDENTE);
    const [skipAccountability, setSkipAccountability] = React.useState(false);
    const [invoiceDate, setInvoiceDate] = React.useState('');
    const [paymentDate, setPaymentDate] = React.useState('');
    const [selectedBankAccountId, setSelectedBankAccountId] = React.useState('');
    const [selectedPaymentMethodId, setSelectedPaymentMethodId] = React.useState('');
    const [documentNumber, setDocumentNumber] = React.useState('');
    const [authNumber, setAuthNumber] = React.useState('');
    const [customPaymentLabel, setCustomPaymentLabel] = React.useState('');
    const [attachments, setAttachments] = React.useState<any[]>([]);
    const removedAttachmentUrlsRef = React.useRef<Set<string>>(new Set());
    const removedAttachmentIdsRef = React.useRef<Set<string>>(new Set());
    const [technicalProcess, setTechnicalProcess] = React.useState<any>(null);
    const [entryLogs, setEntryLogs] = React.useState<any[]>([]);
    const [linkedStatements, setLinkedStatements] = React.useState<any[]>([]);
    const lastFetchRef = React.useRef<{ accId: string; date: string } | null>(null);
    const [selectedContractId, setSelectedContractId] = React.useState('');
    const [schoolContracts, setSchoolContracts] = React.useState<any[]>([]);
    const [selectedPlanItemId, setSelectedPlanItemId] = React.useState('');
    const [schoolPlanItems, setSchoolPlanItems] = React.useState<any[]>([]);
    const [auditInfo, setAuditInfo] = React.useState<{ created_by?: string; updated_by?: string; created_at?: string } | null>(null);

    const [isSplitMode, setIsSplitMode] = React.useState(false);
    const [splitItems, setSplitItems] = React.useState<SplitItem[]>([]);
    const [singleRubricId, setSingleRubricId] = React.useState('');
    const [singleNature, setSingleNature] = React.useState<TransactionNature>(TransactionNature.CUSTEIO);

    const { programs, rubrics: allRubrics, suppliers, paymentMethods, bankAccounts } = auxData;

    const clearFieldError = React.useCallback((field: EntryValidationField) => {
        setFieldErrors((prev) => {
            if (!prev[field]) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });
    }, []);

    // Memoized filters and properties
    const filteredRubrics = React.useMemo(() => {
        if (selectedProgramId && allRubrics) {
            return allRubrics.filter((r: any) => 
                r.program_id === selectedProgramId && 
                (!r.school_id || r.school_id === selectedSchoolId)
            );
        }
        return [];
    }, [selectedProgramId, selectedSchoolId, allRubrics]);

    const isSimplified = React.useMemo(() => {
        const simplifiedCats = [
            'Tarifa Bancária',
            'Rendimento de Aplicação',
            'Aplicação Financeira',
            'Resgate de Aplicação',
            'Devolução de Recurso (FNDE/Estado)',
            'Repasse / Crédito',
            'Doação/Recursos próprios',
            'Impostos / Tributos',
            'Reembolso / Estorno'
        ];
        return simplifiedCats.some(cat => category?.trim().toUpperCase() === cat.trim().toUpperCase());
    }, [category]);

    React.useEffect(() => {
        const d = isSimplified ? date : (paymentDate || invoiceDate);
        if (d) {
            setDate(d);
        }
    }, [paymentDate, invoiceDate, isSimplified]);

    const isBankOp = React.useMemo(() => {
        const bankCats = ['Tarifa Bancária', 'Rendimento de Aplicação', 'Aplicação Financeira', 'Resgate de Aplicação', 'Repasse / Crédito'];
        return bankCats.some(cat => category?.trim().toUpperCase() === cat.trim().toUpperCase());
    }, [category]);

    const isPnaeProgram = React.useMemo(() => {
        if (!selectedProgramId || !programs) return false;
        const prog = programs.find((p: any) => p.id === selectedProgramId);
        return Boolean(prog && (prog.name || '').toUpperCase().includes('PNAE'));
    }, [selectedProgramId, programs]);

    const isClassificationHidden = React.useMemo(() => {
        if (!selectedProgramId || !programs) return false;
        const prog = programs.find((p: any) => p.id === selectedProgramId);
        if (!prog) return false;
        const nameUpper = (prog.name || '').toUpperCase().trim();
        const isPnae = nameUpper.includes('PNAE');
        const isMaisMerenda = nameUpper.includes('MAIS MERENDA');
        const isSpecialProgram = isMaisMerenda || (isPnae && type === 'Entrada');
        if (isSpecialProgram) {
            const hasSchoolSpecificRubrics = allRubrics?.some(
                (r: any) => r.program_id === selectedProgramId && r.school_id === selectedSchoolId
            );
            return !hasSchoolSpecificRubrics;
        }
        return false;
    }, [type, selectedProgramId, programs, allRubrics, selectedSchoolId]);

    const availableBankAccountsCount = React.useMemo(() => {
        if (!Array.isArray(bankAccounts) || !selectedSchoolId || !selectedProgramId) return 0;
        return bankAccounts.filter(
            (b: any) => b.school_id === selectedSchoolId && b.program_id === selectedProgramId
        ).length;
    }, [bankAccounts, selectedSchoolId, selectedProgramId]);

    const missingPaidRequirements = React.useMemo(
        () =>
            getMissingPaidRequirements({
                type,
                isSimplified,
                isPnae: isPnaeProgram,
                availableBankAccountsCount,
                selectedBankAccountId,
                selectedPaymentMethodId,
                authNumber,
                paymentDate,
                attachments,
            }),
        [
            type,
            isSimplified,
            isPnaeProgram,
            availableBankAccountsCount,
            selectedBankAccountId,
            selectedPaymentMethodId,
            authNumber,
            paymentDate,
            attachments,
        ]
    );
    const canMarkAsPaid = missingPaidRequirements.length === 0;

    // Clear individual validation errors automatically as the user updates each field
    React.useEffect(() => { if (totalValue && parseFloat(totalValue) !== 0) clearFieldError('totalValue'); }, [totalValue, clearFieldError]);
    React.useEffect(() => { if (date) clearFieldError('date'); }, [date, clearFieldError]);
    React.useEffect(() => { if (selectedSchoolId) clearFieldError('selectedSchoolId'); }, [selectedSchoolId, clearFieldError]);
    React.useEffect(() => { if (selectedProgramId) clearFieldError('selectedProgramId'); }, [selectedProgramId, clearFieldError]);
    React.useEffect(() => { if (selectedSupplierId) clearFieldError('selectedSupplierId'); }, [selectedSupplierId, clearFieldError]);
    React.useEffect(() => { if (mainDescription.trim()) clearFieldError('mainDescription'); }, [mainDescription, clearFieldError]);
    React.useEffect(() => { if (selectedBankAccountId) clearFieldError('selectedBankAccountId'); }, [selectedBankAccountId, clearFieldError]);
    React.useEffect(() => { if (selectedPaymentMethodId) clearFieldError('selectedPaymentMethodId'); }, [selectedPaymentMethodId, clearFieldError]);
    React.useEffect(() => { if (documentNumber.trim()) clearFieldError('documentNumber'); }, [documentNumber, clearFieldError]);
    React.useEffect(() => { if (authNumber.trim()) clearFieldError('authNumber'); }, [authNumber, clearFieldError]);
    React.useEffect(() => { if (invoiceDate) clearFieldError('invoiceDate'); }, [invoiceDate, clearFieldError]);
    React.useEffect(() => { if (paymentDate) clearFieldError('paymentDate'); }, [paymentDate, clearFieldError]);
    React.useEffect(() => { if (hasPaymentVoucherAttachment(attachments)) clearFieldError('paymentVoucher'); }, [attachments, clearFieldError]);
    React.useEffect(() => { if (singleRubricId) clearFieldError('singleRubricId'); }, [singleRubricId, clearFieldError]);
    React.useEffect(() => { if (singleNature) clearFieldError('singleNature'); }, [singleNature, clearFieldError]);
    React.useEffect(() => { clearFieldError('splitItems'); }, [splitItems, isSplitMode, totalValue, clearFieldError]);
    React.useEffect(() => { setFieldErrors({}); }, [type, category, isOpen]);

    const attachLabel = type === 'Entrada' ? 'Anexar Comprovante de Crédito' : 'Anexar Documentos de Despesa';

    const resetForm = React.useCallback(() => {
        setFieldErrors({});
        setType('Saída');
        setCategory('Compra de Produtos');
        setDate(new Date().toISOString().split('T')[0] || '');
        setTotalValue('');
        setMainDescription('');
        setNotes('');
        setSelectedSupplierId('');
        setSelectedSchoolId(user.schoolId || '');
        setSupplierSearch('');
        setSchoolSearch('');
        setProgramSearch('');
        setSelectedProgramId('');
        setStatus(TransactionStatus.PENDENTE);
        setSkipAccountability(false);
        setInvoiceDate('');
        setSelectedBankAccountId('');
        setSelectedPaymentMethodId('');
        setDocumentNumber('');
        setAuthNumber('');
        setCustomPaymentLabel('');
        setPaymentDate('');
        setAttachments([]);
        removedAttachmentUrlsRef.current.clear();
        removedAttachmentIdsRef.current.clear();
        setTechnicalProcess(null);
        setLinkedStatements([]);
        setIsSplitMode(false);
        setSplitItems([]);
        setSingleRubricId('');
        setSingleNature(TransactionNature.CUSTEIO);
        setActiveTab('dados');
        setSelectedContractId('');
        setSelectedPlanItemId('');
        setInlineDocWarning(null);
        setInlineAuthWarning(null);
        setDuplicateAlert(null);
        schoolEntriesCacheRef.current = null;
    }, [user.schoolId]);

    const fetchSchoolEntriesForDuplicateCheck = React.useCallback(async (schoolId: string, forceFresh = false): Promise<ExistingEntrySnapshot[]> => {
        if (!schoolId) return [];
        const cached = schoolEntriesCacheRef.current;
        if (!forceFresh && cached && cached.schoolId === schoolId && Date.now() - cached.fetchedAt < 15000) {
            return cached.rows;
        }
        try {
            const { data, error } = await supabase
                .from('financial_entries')
                .select('id, school_id, supplier_id, batch_id, type, date, invoice_date, payment_date, value, status, description, document_number, auth_number, schools(name), programs(name), suppliers(name)')
                .eq('school_id', schoolId);

            if (error || !Array.isArray(data)) return [];

            const mapped: ExistingEntrySnapshot[] = data.map((row: any) => ({
                id: row.id,
                school_id: row.school_id,
                school_name: row.schools?.name || undefined,
                program_name: row.programs?.name || undefined,
                supplier_id: row.supplier_id || null,
                supplier_name: row.suppliers?.name || undefined,
                batch_id: row.batch_id || null,
                type: row.type,
                date: row.date,
                invoice_date: row.invoice_date || null,
                payment_date: row.payment_date || null,
                value: Number(row.value) || 0,
                status: row.status,
                description: row.description || '',
                document_number: row.document_number || null,
                auth_number: row.auth_number || null,
            }));

            schoolEntriesCacheRef.current = { schoolId, rows: mapped, fetchedAt: Date.now() };
            return mapped;
        } catch {
            return [];
        }
    }, []);

    React.useEffect(() => {
        setInlineDocWarning(null);
    }, [documentNumber, selectedSchoolId, selectedSupplierId]);

    React.useEffect(() => {
        setInlineAuthWarning(null);
    }, [authNumber, customPaymentLabel, selectedSchoolId]);

    const checkDocumentNumberBlur = React.useCallback(async () => {
        if (!selectedSchoolId || !selectedSupplierId || !normalizeDocumentNumber(documentNumber)) {
            setInlineDocWarning(null);
            return;
        }
        const rows = await fetchSchoolEntriesForDuplicateCheck(selectedSchoolId, false);
        const matches = findInlineInvoiceMatches(
            selectedSchoolId,
            selectedSupplierId,
            documentNumber,
            rows,
            editingId,
            editingBatchId
        );
        setInlineDocWarning(matches[0] || null);
    }, [selectedSchoolId, selectedSupplierId, documentNumber, editingId, editingBatchId, fetchSchoolEntriesForDuplicateCheck]);

    const checkAuthNumberBlur = React.useCallback(async () => {
        if (!selectedSchoolId || !normalizeAuthNumber(authNumber)) {
            setInlineAuthWarning(null);
            return;
        }
        const rows = await fetchSchoolEntriesForDuplicateCheck(selectedSchoolId, false);
        const matches = findInlinePaymentMatches(
            selectedSchoolId,
            authNumber,
            rows,
            editingId,
            editingBatchId
        );
        setInlineAuthWarning(matches[0] || null);
    }, [selectedSchoolId, authNumber, editingId, editingBatchId, fetchSchoolEntriesForDuplicateCheck]);

    const fetchLinkedStatement = React.useCallback(async (accId?: string, entryDateStr?: string) => {
        const targetAccId = accId || selectedBankAccountId;
        const targetDate = entryDateStr || paymentDate || date;

        if (!targetAccId || !targetDate) {
            lastFetchRef.current = null;
            setLinkedStatements([]);
            return;
        }

        const currentFetch = { accId: targetAccId, date: targetDate };
        lastFetchRef.current = currentFetch;

        try {
            const parts = targetDate.split('-');
            if (parts.length < 2) return;

            const year = parseInt(parts[0] || '');
            const month = parseInt(parts[1] || '');

            const { data, error } = await supabase
                .from('bank_statement_uploads')
                .select('*')
                .eq('bank_account_id', targetAccId)
                .eq('month', month)
                .eq('year', year);

            if (error) throw error;
            if (lastFetchRef.current === currentFetch) {
                setLinkedStatements(data || []);
            }
        } catch (error) {
            console.error('Erro ao buscar extrato vinculado:', error);
        }
    }, [selectedBankAccountId, paymentDate, date]);

    const fetchLogs = React.useCallback(async () => {
        if (!editingId && !editingBatchId) return;
        try {
            let query = supabase.from('audit_logs').select('*');
            
            if (editingId && editingBatchId) {
                query = query.or(`entry_id.eq.${editingId},details.ilike.%${editingBatchId}%`);
            } else if (editingId) {
                query = query.eq('entry_id', editingId);
            } else if (editingBatchId) {
                query = query.ilike('details', `%${editingBatchId}%`);
            }
            
            const { data, error } = await query.order('timestamp', { ascending: false });
            if (error) {
                const fallback = await supabase.from('audit_logs').select('*').eq('entry_id', editingId || '').order('timestamp', { ascending: false });
                setEntryLogs(fallback.data || []);
            } else {
                setEntryLogs(data || []);
            }
        } catch (error) {
            console.error('Erro ao buscar logs:', error);
        }
    }, [editingId, editingBatchId]);

    const fetchTechnicalProcess = React.useCallback(async () => {
        if (!selectedSchoolId || !selectedProgramId || !date) return;
        try {
            const year = new Date(date).getFullYear();
            const { data, error } = await supabase
                .from('accountability_processes')
                .select('*')
                .eq('school_id', selectedSchoolId)
                .eq('program_id', selectedProgramId)
                .eq('year', year)
                .single();
            if (error && error.code !== 'PGRST116') throw error;
            setTechnicalProcess(data);
        } catch (error) {
            console.error('Erro ao buscar processo técnico:', error);
        }
    }, [selectedSchoolId, selectedProgramId, date]);

    const fetchEntryData = React.useCallback(async () => {
        try {
            if (editingBatchId) {
                const { data: entries, error } = await supabase
                    .from('financial_entries')
                    .select('*, schools(name), programs(name), suppliers(name), bank_accounts(name, agency, account_number)')
                    .eq('batch_id', editingBatchId);

                if (error) throw error;
                if (entries && entries.length > 0) {
                    const first = entries[0];
                    setIsSplitMode(true);
                    setType(first.type === 'Entrada' ? 'Entrada' : 'Saída');
                    setCategory(first.category);
                    setSelectedSchoolId(first.school_id);
                    setSelectedProgramId(first.program_id);
                    setDate(first.date);
                    setStatus(first.status);
                    setSkipAccountability(entries.some((e: any) => Boolean(e.skip_accountability)));
                    setInvoiceDate(first.invoice_date || '');
                    setSelectedBankAccountId(first.bank_account_id || '');
                    setSelectedPaymentMethodId(first.payment_method_id || '');
                    setDocumentNumber(first.document_number || '');
                    
                    let loadedAuthNum = first.auth_number || '';
                    let loadedLabel = '';
                    if (loadedAuthNum.includes('|||')) {
                        const parts = loadedAuthNum.split('|||');
                        loadedLabel = parts[0];
                        loadedAuthNum = parts[1];
                    }
                    setAuthNumber(loadedAuthNum);
                    setCustomPaymentLabel(loadedLabel);

                    setPaymentDate(first.payment_date || '');
                    setAttachments(first.attachments || []);
                    removedAttachmentUrlsRef.current.clear();
                    removedAttachmentIdsRef.current.clear();
                    setSelectedContractId(first.contract_id || '');
                    setSelectedPlanItemId(first.plan_item_id || '');
                    setSelectedSupplierId(first.supplier_id || '');
                    const descParts = first.description.split(' - ');
                    setMainDescription(descParts[0]);
                    setNotes(first.notes || '');
                    setSplitItems(entries.map((e: any) => ({
                        id: e.id,
                        rubricId: e.rubric_id || GENERAL_RUBRIC_SENTINEL,
                        rubricName: e.rubrics?.name || '',
                        nature: e.nature,
                        value: Math.abs(e.value),
                        description: e.description.split(' - ')[1] || ''
                    })));
                    const total = entries.reduce((acc: number, e: any) => acc + Math.abs(e.value), 0);
                    setTotalValue(total.toString());
                    setAuditInfo({
                        created_by: first.created_by_name,
                        updated_by: first.updated_by_name,
                        created_at: first.created_at
                    });
                    fetchLinkedStatement(first.bank_account_id || undefined, first.payment_date || first.date || undefined);

                    const siblingIds = entries.map((e: any) => e.id).filter(Boolean);
                    const { data: linkedProc } = await supabase
                        .from('accountability_processes')
                        .select('attachments')
                        .in('financial_entry_id', siblingIds)
                        .limit(1)
                        .maybeSingle();
                    if (linkedProc?.attachments?.length) {
                        const entryAtts = first.attachments || [];
                        const entryUrls = new Set(entryAtts.map((a: any) => a.url));
                        const procAtts = linkedProc.attachments
                            .filter((a: any) => !entryUrls.has(a.url))
                            .map((a: any) => ({ ...a, source: 'accountability' }));
                        if (procAtts.length > 0) setAttachments([...entryAtts, ...procAtts]);
                    }
                }
            } else if (editingId) {
                const { data, error } = await supabase
                    .from('financial_entries')
                    .select('*, schools(name), programs(name), suppliers(name), bank_accounts(name, agency, account_number)')
                    .eq('id', editingId)
                    .single();

                if (error) throw error;
                if (data) {
                    setIsSplitMode(false);
                    setType(data.type === 'Entrada' ? 'Entrada' : 'Saída');
                    setCategory(data.category);
                    setSelectedSchoolId(data.school_id);
                    setSelectedProgramId(data.program_id);
                    setDate(data.date);
                    setTotalValue(Math.abs(data.value).toString());
                    setMainDescription(data.description);
                    setNotes(data.notes || '');
                    setSelectedSupplierId(data.supplier_id || '');
                    setStatus(data.status);
                    setSkipAccountability(Boolean(data.skip_accountability));
                    setInvoiceDate(data.invoice_date || '');
                    setSelectedBankAccountId(data.bank_account_id || '');
                    setSelectedPaymentMethodId(data.payment_method_id || '');
                    setDocumentNumber(data.document_number || '');
                    
                    let loadedAuthNum = data.auth_number || '';
                    let loadedLabel = '';
                    if (loadedAuthNum.includes('|||')) {
                        const parts = loadedAuthNum.split('|||');
                        loadedLabel = parts[0];
                        loadedAuthNum = parts[1];
                    }
                    setAuthNumber(loadedAuthNum);
                    setCustomPaymentLabel(loadedLabel);

                    setPaymentDate(data.payment_date || '');
                    setAttachments(data.attachments || []);
                    removedAttachmentUrlsRef.current.clear();
                    removedAttachmentIdsRef.current.clear();
                    setSingleRubricId(data.rubric_id || GENERAL_RUBRIC_SENTINEL);
                    setSelectedContractId(data.contract_id || '');
                    setSelectedPlanItemId(data.plan_item_id || '');
                    setSingleNature(data.nature);
                    setAuditInfo({
                        created_by: data.created_by_name,
                        updated_by: data.updated_by_name,
                        created_at: data.created_at
                    });
                    fetchLinkedStatement(data.bank_account_id || undefined, data.payment_date || data.date || undefined);

                    const { data: linkedProc } = await supabase
                        .from('accountability_processes')
                        .select('attachments')
                        .eq('financial_entry_id', editingId)
                        .maybeSingle();
                    if (linkedProc?.attachments?.length) {
                        const entryAtts = data.attachments || [];
                        const entryUrls = new Set(entryAtts.map((a: any) => a.url));
                        const procAtts = linkedProc.attachments
                            .filter((a: any) => !entryUrls.has(a.url))
                            .map((a: any) => ({ ...a, source: 'accountability' }));
                        if (procAtts.length > 0) setAttachments([...entryAtts, ...procAtts]);
                    }
                }
            }
            fetchLogs();
            fetchTechnicalProcess();
        } catch (error: any) {
            addToast(`Erro ao carregar dados: ${error.message}`, 'error');
        }
    }, [editingId, editingBatchId, fetchLinkedStatement, fetchLogs, fetchTechnicalProcess, addToast]);

    // File handling
    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, cat: string) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const fileExt = file.name.split('.').pop();
            const fileName = `entries/${Math.random()}.${fileExt}`;
            
            const { publicUrl } = await uploadFile(file, fileName);
            
            const newAttachment = {
                id: Math.random().toString(),
                name: file.name,
                category: cat,
                url: publicUrl,
                timestamp: new Date().toISOString()
            };
            setAttachments(prev => [...prev, newAttachment]);
            addToast('Upload concluído com sucesso!', 'success');
        } catch (error: any) {
            console.error('Upload error details:', error);
        } finally {
            e.target.value = '';
        }
    };

    const removeAttachment = (id: string) => {
        setAttachments(prev => {
            const target = prev.find(a => a.id === id);
            const targetUrl = (target?.url || '').trim();
            if (targetUrl) removedAttachmentUrlsRef.current.add(targetUrl);
            if (id) removedAttachmentIdsRef.current.add(String(id));
            return prev.filter(a => {
                if (a.id === id) return false;
                if (targetUrl && (a.url || '').trim() === targetUrl) return false;
                return true;
            });
        });
    };

    // Save handling
    const executeSave = async (bypassWarnings = false) => {
        if (isSavingRef.current) return;

        const validation = validateEntryForm({
            type,
            category,
            isSimplified,
            isPnae: isPnaeProgram,
            isClassificationHidden,
            availableBankAccountsCount,
            filteredRubricsCount: filteredRubrics.length,
            totalValue,
            date,
            selectedSchoolId,
            selectedProgramId,
            selectedSupplierId,
            mainDescription,
            selectedBankAccountId,
            selectedPaymentMethodId,
            status,
            documentNumber,
            authNumber,
            invoiceDate,
            paymentDate,
            attachments,
            isSplitMode,
            singleRubricId,
            singleNature,
            splitItems,
        });

        if (!validation.isValid) {
            setFieldErrors(validation.errors);
            if (activeTab !== 'dados') setActiveTab('dados');

            const firstKey = validation.firstErrorField;
            const toastMessage =
                validation.summaryLabels.length === 1 && firstKey && validation.errors[firstKey]
                    ? validation.errors[firstKey]!
                    : `Preencha/corrija os campos obrigatórios: ${validation.summaryLabels.join(', ')}.`;
            addToast(toastMessage, 'warning');

            if (firstKey && typeof document !== 'undefined') {
                const domId = ENTRY_FIELD_DOM_IDS[firstKey];
                window.setTimeout(() => {
                    const el = document.getElementById(domId);
                    if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        const focusable = el.matches('input, select, textarea')
                            ? el
                            : el.querySelector<HTMLElement>('input, select, textarea');
                        focusable?.focus();
                    }
                }, 40);
            }
            return;
        }

        setFieldErrors({});
        const finalDate = isSimplified ? date : (paymentDate || invoiceDate);
        const valNum = parseFloat(totalValue);

        isSavingRef.current = true;
        setIsSaving(true);

        try {
            const formattedAuthValue = customPaymentLabel ? `${customPaymentLabel}|||${authNumber}` : (authNumber || null);

            // Check for duplicates scoped to the same school before persisting
            const freshSchoolRows = await fetchSchoolEntriesForDuplicateCheck(selectedSchoolId, true);
            const dupCheck = evaluateDuplicateRisk(
                {
                    schoolId: selectedSchoolId,
                    supplierId: selectedSupplierId || null,
                    type,
                    value: valNum,
                    date: finalDate,
                    invoiceDate: invoiceDate || null,
                    paymentDate: paymentDate || null,
                    documentNumber: documentNumber || null,
                    authNumber: formattedAuthValue,
                    status,
                    editingId,
                    editingBatchId,
                },
                freshSchoolRows
            );

            if (dupCheck.severity === 'block') {
                setDuplicateAlert(dupCheck);
                return;
            }

            if (dupCheck.severity === 'warn' && !bypassWarnings) {
                setDuplicateAlert(dupCheck);
                return;
            }

            setDuplicateAlert(null);
            const duplicateBypassSuffix = bypassWarnings ? ' (Confirmado pelo usuário após alerta de possível duplicidade)' : '';

            const batchId = editingBatchId || (isSplitMode ? (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16); })) : null);
            let originalData: any = null;
            let originalEntries: any[] = [];
            if (editingId) {
                const { data } = await supabase.from('financial_entries').select('*').eq('id', editingId).single();
                originalData = data;
                if (originalData?.is_locked && user.role !== UserRole.ADMIN) {
                    addToast('Este lançamento está travado por um fechamento semestral e não pode ser alterado.', 'warning');
                    return;
                }
            } else if (editingBatchId) {
                const { data } = await supabase.from('financial_entries').select('*').eq('batch_id', editingBatchId);
                originalEntries = data || [];
                if (originalEntries.length > 0) {
                    originalData = originalEntries[0];
                    if (originalEntries.some((e: any) => e.is_locked) && user.role !== UserRole.ADMIN) {
                        addToast('Um ou mais lançamentos deste lote estão travados por um fechamento semestral e não podem ser alterados.', 'warning');
                        return;
                    }
                }
            }

            const effectiveSkipAccountability =
                type === 'Saída' && status === TransactionStatus.ESTORNADO ? Boolean(skipAccountability) : false;
            const cleanAttachments = stripAttachmentUiMeta(attachments);

            if (isSplitMode) {
                if (editingBatchId) {
                    await supabase.from('financial_entries').delete().eq('batch_id', editingBatchId);
                } else if (editingId) {
                    await supabase.from('financial_entries').delete().eq('id', editingId);
                }
                const entriesToSave = splitItems.map(item => {
                    const orig = originalEntries.find(oe => oe.id === item.id);
                    return {
                        school_id: selectedSchoolId,
                        program_id: selectedProgramId,
                        date: finalDate,
                        description: item.description ? `${mainDescription} - ${item.description.toUpperCase()}` : mainDescription,
                        value: item.value * (type === 'Saída' ? -1 : 1),
                        type,
                        status: status === TransactionStatus.ESTORNADO ? TransactionStatus.ESTORNADO : (orig ? orig.status : status),
                        skip_accountability: effectiveSkipAccountability,
                        category,
                        nature: item.nature,
                        rubric_id: normalizeRubricIdForDb(item.rubricId),
                        supplier_id: selectedSupplierId || null,
                        bank_account_id: selectedBankAccountId || null,
                        payment_method_id: selectedPaymentMethodId || null,
                        invoice_date: invoiceDate || null,
                        document_number: documentNumber || null,
                        auth_number: formattedAuthValue,
                        payment_date: paymentDate || null,
                        attachments: cleanAttachments,
                        notes: notes.trim() || null,
                        batch_id: batchId,
                        contract_id: selectedContractId || null,
                        plan_item_id: type === 'Saída' ? (selectedPlanItemId || null) : null,
                        is_reconciled: orig ? (orig.is_reconciled ?? false) : false,
                        reconciled_at: orig ? (orig.reconciled_at ?? null) : null,
                        bank_transaction_ref: orig ? (orig.bank_transaction_ref ?? null) : null,
                        created_by_name: editingBatchId ? undefined : user.name,
                        updated_by_name: user.name
                    };
                });

                const { data: savedEntries, error } = await supabase.from('financial_entries').insert(entriesToSave).select();
                if (error) throw error;
                if (savedEntries && savedEntries.length > 0) {
                    const hasLockedOriginal = originalEntries.some((e: any) => e.is_locked);
                    await supabase.from('audit_logs').insert({
                        entry_id: savedEntries[0].id,
                        user_id: user.id,
                        user_name: user.name,
                        user_role: user.role,
                        entity_type: 'entry',
                        entity_id: savedEntries[0].id,
                        school_id: selectedSchoolId || null,
                        action: editingBatchId ? 'UPDATE' : 'CREATE',
                        summary: editingBatchId
                            ? `Rateio atualizado: ${mainDescription}`
                            : `Novo rateio criado: ${mainDescription}`,
                        details: (editingBatchId 
                            ? `${hasLockedOriginal ? 'ADMIN BYPASS: ' : ''}Edição de lote (rateio) - ID Lote: ${batchId}` 
                            : `Criação de lote (rateio) - ID Lote: ${batchId}`) + duplicateBypassSuffix
                    }).select();
                }
            } else {
                if (editingBatchId) {
                    if (editingId) {
                        await supabase.from('financial_entries').delete().eq('batch_id', editingBatchId).neq('id', editingId);
                    } else {
                        await supabase.from('financial_entries').delete().eq('batch_id', editingBatchId);
                    }
                }

                const payload = {
                    school_id: selectedSchoolId,
                    program_id: selectedProgramId,
                    date: finalDate,
                    description: mainDescription,
                    value: valNum * (type === 'Saída' ? -1 : 1),
                    type,
                    status,
                    skip_accountability: effectiveSkipAccountability,
                    category,
                    nature: singleNature,
                    rubric_id: normalizeRubricIdForDb(singleRubricId),
                    supplier_id: selectedSupplierId || null,
                    bank_account_id: selectedBankAccountId || null,
                    payment_method_id: selectedPaymentMethodId || null,
                    invoice_date: invoiceDate || null,
                    document_number: documentNumber || null,
                    auth_number: formattedAuthValue,
                    payment_date: paymentDate || null,
                    attachments: cleanAttachments,
                    notes: notes.trim() || null,
                    batch_id: null,
                    contract_id: selectedContractId || null,
                    plan_item_id: type === 'Saída' ? (selectedPlanItemId || null) : null,
                    created_by_name: editingId ? undefined : user.name,
                    updated_by_name: user.name
                };

                const { data: savedData, error } = editingId
                    ? await supabase.from('financial_entries').update(payload).eq('id', editingId).select().single()
                    : await supabase.from('financial_entries').insert([payload]).select().single();

                if (error) throw error;
                const savedId = savedData?.id;
                if (savedId) {
                    const changes: any = {};
                    if (editingId && originalData) {
                        const fields = ['description', 'notes', 'value', 'status', 'skip_accountability', 'date', 'category', 'nature', 'rubric_id', 'supplier_id', 'bank_account_id', 'payment_method_id', 'invoice_date', 'document_number', 'auth_number', 'payment_date'];
                        fields.forEach(f => {
                            if (JSON.stringify(originalData[f]) !== JSON.stringify(payload[f as keyof typeof payload])) {
                                changes[f] = { old: originalData[f], new: (payload as any)[f] };
                            }
                        });
                    }
                    const isLockedOriginal = originalData?.is_locked;
                    await supabase.from('audit_logs').insert({
                        entry_id: savedId,
                        user_id: user.id,
                        user_name: user.name,
                        user_role: user.role,
                        entity_type: 'entry',
                        entity_id: savedId,
                        school_id: selectedSchoolId || null,
                        action: editingId ? 'UPDATE' : 'CREATE',
                        summary: editingId
                            ? `Lançamento atualizado: ${mainDescription}`
                            : `Novo lançamento criado: ${mainDescription}`,
                        changes: editingId ? (Object.keys(changes).length > 0 ? changes : null) : null,
                        details: (editingId 
                            ? `${isLockedOriginal ? 'ADMIN BYPASS: ' : ''}Alteração de dados cadastrais` 
                            : 'Criação do lançamento') + duplicateBypassSuffix
                    }).select();
                }
            }

            // Keep linked accountability process contract_id in sync when editing an entry
            if (editingId && (originalData?.contract_id || null) !== (selectedContractId || null)) {
                await supabase
                    .from('accountability_processes')
                    .update({ contract_id: selectedContractId || null })
                    .eq('financial_entry_id', editingId);
            }

            // Sync removed attachments bidirectionally to linked accountability process(es)
            const linkedEntryIds = Array.from(
                new Set([
                    ...(editingId ? [editingId] : []),
                    ...originalEntries.map((e: any) => e.id).filter(Boolean),
                ])
            );

            if (
                linkedEntryIds.length > 0 &&
                (removedAttachmentUrlsRef.current.size > 0 || removedAttachmentIdsRef.current.size > 0)
            ) {
                const { data: linkedProcs } = await supabase
                    .from('accountability_processes')
                    .select('id, attachments')
                    .in('financial_entry_id', linkedEntryIds);

                for (const proc of linkedProcs || []) {
                    const currentAtts = Array.isArray(proc.attachments) ? proc.attachments : [];
                    const nextAtts = removeAttachmentsByKeys(
                        currentAtts,
                        removedAttachmentUrlsRef.current,
                        removedAttachmentIdsRef.current
                    );
                    if (nextAtts.length !== currentAtts.length) {
                        await supabase
                            .from('accountability_processes')
                            .update({ attachments: nextAtts, updated_at: new Date().toISOString() })
                            .eq('id', proc.id);
                    }
                }
            }

            // Auto-conclude linked accountability process if entry is paid and Prestação Completa is attached
            if (editingId && isEntryStatusPaidLike(status)) {
                const { data: linkedProc } = await supabase
                    .from('accountability_processes')
                    .select('id, status, attachments')
                    .eq('financial_entry_id', editingId)
                    .maybeSingle();

                if (
                    linkedProc &&
                    linkedProc.status !== 'Concluído' &&
                    shouldAutoConcludeAccountability(status, [
                        ...cleanAttachments,
                        ...(linkedProc.attachments || []),
                    ])
                ) {
                    await supabase
                        .from('accountability_processes')
                        .update({ status: 'Concluído', updated_at: new Date().toISOString() })
                        .eq('id', linkedProc.id);
                }
            }

            // Automatically check and update contract statuses
            if (selectedContractId) {
                await updateContractStatusFromEntries(selectedContractId);
            }
            if (originalData?.contract_id && originalData.contract_id !== selectedContractId) {
                await updateContractStatusFromEntries(originalData.contract_id);
            }

            schoolEntriesCacheRef.current = null;
            onSave();
            addToast('Lançamento salvo com sucesso!', 'success');
            onClose();
        } catch (err: any) {
            addToast(`Erro ao salvar: ${err.message}`, 'error');
        } finally {
            isSavingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleSave = () => executeSave(false);
    const confirmDuplicateSave = () => executeSave(true);
    const cancelDuplicateSave = () => setDuplicateAlert(null);

    // Trigger loads
    React.useEffect(() => {
        if (isOpen) {
            if (editingId || editingBatchId) {
                fetchEntryData();
            } else {
                resetForm();
                if (prefillFromPlanItem) {
                    setType('Saída');
                    setSelectedSchoolId(prefillFromPlanItem.schoolId || user.schoolId || '');
                    setSelectedProgramId(prefillFromPlanItem.programId || '');
                    setSingleRubricId(prefillFromPlanItem.rubricId || GENERAL_RUBRIC_SENTINEL);
                    setSingleNature(
                        prefillFromPlanItem.nature === 'Capital' ? TransactionNature.CAPITAL : TransactionNature.CUSTEIO
                    );
                    setMainDescription(prefillFromPlanItem.description || '');
                    if (prefillFromPlanItem.category && EXIT_CATEGORIES.includes(prefillFromPlanItem.category)) {
                        setCategory(prefillFromPlanItem.category);
                    }
                    if (typeof prefillFromPlanItem.value === 'number' && prefillFromPlanItem.value > 0) {
                        setTotalValue(String(prefillFromPlanItem.value));
                    }
                    if (prefillFromPlanItem.contractId) {
                        setSelectedContractId(prefillFromPlanItem.contractId);
                    }
                    setSelectedPlanItemId(prefillFromPlanItem.planItemId);
                }
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, editingId, editingBatchId, prefillFromPlanItem]);

    // Reset skip_accountability automatically when status is no longer Estornado or entry is Entrada
    React.useEffect(() => {
        if (type !== 'Saída' || status !== TransactionStatus.ESTORNADO) {
            setSkipAccountability(false);
        }
    }, [type, status]);

    // Force valid category when type changes
    React.useEffect(() => {
        if (!isOpen) return;
        const validCategories = type === 'Saída' ? EXIT_CATEGORIES : ENTRY_CATEGORIES;
        if (!validCategories.includes(category)) {
            setCategory(validCategories[0] || '');
        }
    }, [type, isOpen, category]);

    // Force Custeio nature for PNAE and Mais Merenda programs, force default empty rubric for PNAE inflow, and reset bank account for PNAE
    React.useEffect(() => {
        if (!isOpen || !selectedProgramId || !programs) return;
        const prog = programs.find((p: any) => p.id === selectedProgramId);
        if (!prog) return;
        const nameUpper = (prog.name || '').toUpperCase().trim();
        const isPnae = nameUpper.includes('PNAE');
        const isMaisMerenda = nameUpper.includes('MAIS MERENDA');

        if (isMaisMerenda || isPnae) {
            setSingleNature(TransactionNature.CUSTEIO);
            setSplitItems(prev => {
                const hasNonCusteio = prev.some(item => item.nature !== TransactionNature.CUSTEIO);
                if (hasNonCusteio) {
                    return prev.map(item => ({ ...item, nature: TransactionNature.CUSTEIO }));
                }
                return prev;
            });
        }

        const hasSchoolSpecificRubrics = allRubrics?.some((r: any) => 
            r.program_id === selectedProgramId && 
            r.school_id === selectedSchoolId
        );

        if (((isPnae && type === 'Entrada') || isMaisMerenda) && !hasSchoolSpecificRubrics) {
            setSingleRubricId('');
            setIsSplitMode(false);
        }

        if (isPnae) {
            setSelectedBankAccountId('');
            if (paymentMethods && paymentMethods.length > 0) {
                const debitCard = paymentMethods.find((pm: any) => {
                    const nameUpper = (pm.name || '').toUpperCase().trim();
                    return nameUpper.includes('DÉBITO') || nameUpper.includes('DEBITO') || nameUpper.includes('CARTÃO DE DÉBITO');
                });
                if (debitCard) {
                    setSelectedPaymentMethodId(debitCard.id);
                }
            }
        }
    }, [selectedProgramId, programs, isOpen, type, paymentMethods, allRubrics, selectedSchoolId]);

    // Contracts loader (always includes currently linked contract even if Encerrado/Suspenso, and clears stale link on school/supplier change)
    React.useEffect(() => {
        if (!isOpen || !selectedSchoolId || !selectedSupplierId) {
            setSchoolContracts([]);
            if (isOpen && selectedContractId) {
                setSelectedContractId('');
            }
            return;
        }
        let cancelled = false;
        const fetchContracts = async () => {
            const { data: activeContracts } = await supabase
                .from('supplier_contracts')
                .select('*, financial_entries(id, value, status, is_suspended)')
                .eq('school_id', selectedSchoolId)
                .eq('supplier_id', selectedSupplierId)
                .eq('status', 'Ativo');

            let list: any[] = activeContracts || [];

            if (selectedContractId && !list.some((c) => c.id === selectedContractId)) {
                const { data: linkedContract } = await supabase
                    .from('supplier_contracts')
                    .select('*, financial_entries(id, value, status, is_suspended)')
                    .eq('id', selectedContractId)
                    .maybeSingle();

                if (linkedContract) {
                    const sameScope =
                        linkedContract.school_id === selectedSchoolId &&
                        linkedContract.supplier_id === selectedSupplierId;
                    if (sameScope) {
                        list = [linkedContract, ...list];
                    } else if (!cancelled) {
                        // School or supplier changed — clear mismatched contract link automatically
                        setSelectedContractId('');
                    }
                }
            }

            if (cancelled) return;
            const processed = list.map((c: any) => ({
                ...c,
                executed_value: calculateContractExecutedValue(c.financial_entries),
            }));
            setSchoolContracts(processed);
        };
        fetchContracts();
        return () => {
            cancelled = true;
        };
    }, [selectedSchoolId, selectedSupplierId, selectedContractId, isOpen]);

    // Statement automatic loader
    React.useEffect(() => {
        if (isOpen) {
            if (selectedBankAccountId && (paymentDate || date)) {
                fetchLinkedStatement();
            } else {
                setLinkedStatements([]);
            }
        }
    }, [selectedBankAccountId, date, paymentDate, fetchLinkedStatement, isOpen]);

    // Annual Planning items loader (for optional Saída -> planned item link)
    React.useEffect(() => {
        if (!isOpen || type !== 'Saída' || !selectedSchoolId) {
            setSchoolPlanItems([]);
            return;
        }
        let cancelled = false;
        const loadPlanItems = async () => {
            try {
                const refDate = paymentDate || invoiceDate || date;
                const yearMatch = String(refDate || '').match(/^(\d{4})/);
                const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();

                const { data: plan } = await supabase
                    .from('annual_plans')
                    .select('id')
                    .eq('school_id', selectedSchoolId)
                    .eq('year', year)
                    .maybeSingle();

                if (cancelled) return;
                if (!plan) {
                    setSchoolPlanItems([]);
                    return;
                }

                const { data: items } = await supabase
                    .from('annual_plan_items')
                    .select('id, title, program_id, rubric_id, nature, planned_amount, status, target_quarter')
                    .eq('plan_id', plan.id)
                    .order('title', { ascending: true });

                if (cancelled) return;
                const filtered = (items || []).filter(
                    (it: any) =>
                        (it.status !== 'Cancelado' || it.id === selectedPlanItemId) &&
                        (!selectedProgramId || it.program_id === selectedProgramId || it.id === selectedPlanItemId)
                );
                setSchoolPlanItems(filtered);
            } catch {
                if (!cancelled) setSchoolPlanItems([]);
            }
        };
        loadPlanItems();
        return () => {
            cancelled = true;
        };
    }, [isOpen, type, selectedSchoolId, selectedProgramId, date, paymentDate, invoiceDate, selectedPlanItemId]);

    // Filters logic (exclude inactive schools for new entries, while preserving the current school when editing)
    const filteredSchools = React.useMemo(() => {
        const baseList = accessibleSchools.filter(
            (school) => isSchoolOperational(school) || school.id === selectedSchoolId
        );
        const listWithSelected =
            selectedSchoolId && !baseList.some((s) => s.id === selectedSchoolId)
                ? [
                      ...baseList,
                      ...((auxData?.schools || []).filter((s: any) => s.id === selectedSchoolId)),
                  ]
                : baseList;

        if (!schoolSearch) return listWithSelected;
        const s = schoolSearch.toLowerCase().trim();
        return listWithSelected.filter((school) =>
            school.id === selectedSchoolId ||
            school.name.toLowerCase().includes(s)
        );
    }, [accessibleSchools, auxData?.schools, schoolSearch, selectedSchoolId]);

    const filteredPrograms = React.useMemo(() => {
        if (!programSearch) return programs;
        const s = programSearch.toLowerCase().trim();
        return programs.filter((prog: any) => 
            prog.id === selectedProgramId || 
            prog.name.toLowerCase().includes(s)
        );
    }, [programs, programSearch, selectedProgramId]);

    const filteredSuppliers = React.useMemo(() => {
        if (!supplierSearch) return suppliers;
        const s = supplierSearch.toLowerCase().trim();
        const sClean = s.replace(/[^\d]/g, '');

        return suppliers.filter((supp: any) => {
            if (supp.id === selectedSupplierId) return true;
            
            const matchName = supp.name?.toLowerCase().includes(s);
            let matchCnpj = false;
            
            if (supp.cnpj) {
                if (supp.cnpj.toLowerCase().includes(s)) {
                    matchCnpj = true;
                } else if (sClean.length > 0) {
                    const cnpjClean = supp.cnpj.replace(/[^\d]/g, '');
                    if (cnpjClean.includes(sClean)) {
                        matchCnpj = true;
                    }
                }
            }
            
            return matchName || matchCnpj;
        });
    }, [suppliers, supplierSearch, selectedSupplierId]);

    return {
        // UI States
        activeTab,
        setActiveTab,
        isUploading,
        isSaving,
        inlineDocWarning,
        inlineAuthWarning,
        duplicateAlert,

        // Form States
        type,
        setType,
        category,
        setCategory,
        selectedSchoolId,
        setSelectedSchoolId,
        date,
        setDate,
        selectedProgramId,
        setSelectedProgramId,
        totalValue,
        setTotalValue,
        mainDescription,
        setMainDescription,
        notes,
        setNotes,
        selectedSupplierId,
        setSelectedSupplierId,
        supplierSearch,
        setSupplierSearch,
        schoolSearch,
        setSchoolSearch,
        programSearch,
        setProgramSearch,
        status,
        setStatus,
        skipAccountability,
        setSkipAccountability,
        invoiceDate,
        setInvoiceDate,
        paymentDate,
        setPaymentDate,
        selectedBankAccountId,
        setSelectedBankAccountId,
        selectedPaymentMethodId,
        setSelectedPaymentMethodId,
        documentNumber,
        setDocumentNumber,
        authNumber,
        setAuthNumber,
        customPaymentLabel,
        setCustomPaymentLabel,
        attachments,
        technicalProcess,
        entryLogs,
        linkedStatements,
        selectedContractId,
        setSelectedContractId,
        schoolContracts,
        selectedPlanItemId,
        setSelectedPlanItemId,
        schoolPlanItems,
        auditInfo,
        isSplitMode,
        setIsSplitMode,
        splitItems,
        setSplitItems,
        singleRubricId,
        setSingleRubricId,
        singleNature,
        setSingleNature,

        // Computed Lists
        filteredRubrics,
        isSimplified,
        isBankOp,
        isPnaeProgram,
        isClassificationHidden,
        availableBankAccountsCount,
        attachLabel,
        filteredSchools,
        filteredPrograms,
        filteredSuppliers,
        fieldErrors,
        clearFieldError,
        missingPaidRequirements,
        canMarkAsPaid,

        // Actions
        handleFileUpload,
        removeAttachment,
        checkDocumentNumberBlur,
        checkAuthNumberBlur,
        handleSave,
        confirmDuplicateSave,
        cancelDuplicateSave
    };
};
