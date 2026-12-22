import * as React from 'react';
import { User } from '../../types';
import { useEntryForm, PlanItemPrefill } from '../../hooks/useEntryForm';
import { EntryFormFields } from './EntryFormFields';
import { SplitModeSection } from './SplitModeSection';
import { AttachmentSection } from './AttachmentSection';
import { AuditLogTab } from './AuditLogTab';
import { stripPaymentLabelPrefix } from '../../lib/entryDuplicateCheck';
import { isEntryStatusPaidLike } from '../../lib/entryValidation';

const formatDateBR = (raw?: string | null): string => {
    if (!raw) return '—';
    const match = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return raw;
    return `${match[3]}/${match[2]}/${match[1]}`;
};

const formatCurrencyBR = (value: number): string =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Math.abs(Number(value) || 0));

const normalizeSearchText = (text: string): string =>
    text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

interface EntryFormModalProps {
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

const EntryFormModal: React.FC<EntryFormModalProps> = (props) => {
    const { isOpen, onClose, editingId, editingBatchId } = props;


    const {
        activeTab,
        setActiveTab,
        isUploading,
        isSaving,
        inlineDocWarning,
        inlineAuthWarning,
        duplicateAlert,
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
        filteredRubrics,
        isSimplified,
        isBankOp,
        attachLabel,
        filteredSchools,
        filteredPrograms,
        filteredSuppliers,
        fieldErrors,
        missingPaidRequirements,
        canMarkAsPaid,
        handleFileUpload,
        removeAttachment,
        checkDocumentNumberBlur,
        checkAuthNumberBlur,
        handleSave,
        confirmDuplicateSave,
        cancelDuplicateSave
    } = useEntryForm(props);

    const [planItemSearch, setPlanItemSearch] = React.useState('');

    // Reset plan item search when modal closes or school/program scope changes
    React.useEffect(() => {
        setPlanItemSearch('');
    }, [isOpen, selectedSchoolId, selectedProgramId]);

    const filteredPlanItems = React.useMemo(() => {
        const query = normalizeSearchText(planItemSearch);
        if (!query) return schoolPlanItems;
        return schoolPlanItems.filter((it: any) => {
            if (it.id === selectedPlanItemId) return true;
            const haystack = normalizeSearchText(
                `${it.title || ''} ${it.nature || ''} ${it.target_quarter || ''} ${formatCurrencyBR(Number(it.planned_amount || 0))} ${it.planned_amount ?? ''}`
            );
            return haystack.includes(query);
        });
    }, [schoolPlanItems, planItemSearch, selectedPlanItemId]);

    // Close duplicate popup first, or main modal on Escape key press
    React.useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (duplicateAlert) {
                    cancelDuplicateSave();
                } else {
                    onClose();
                }
            }
        };
        if (isOpen) {
            window.addEventListener('keydown', handleKeyDown);
        }
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose, duplicateAlert, cancelDuplicateSave]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
            <div className="w-full max-w-5xl bg-[#0f172a] border border-white/10 rounded-[32px] shadow-2xl flex flex-col min-h-[600px] max-h-[90vh] animate-in zoom-in-95 duration-200">
                
                {/* Header */}
                <div className="p-6 md:p-8 border-b border-white/5 flex flex-col gap-6 shrink-0">
                    <div className="flex justify-between items-center">
                        <h3 className="text-xl font-bold text-white flex items-center gap-2">
                            <span className="material-symbols-outlined text-cyan-400">edit_note</span>
                            {editingId || editingBatchId ? 'Editar Lançamento' : 'Novo Lançamento'}
                        </h3>
                        <button 
                            type="button"
                            onClick={onClose} 
                            className="text-slate-400 hover:text-white transition-colors"
                        >
                            <span className="material-symbols-outlined">close</span>
                        </button>
                    </div>
                    {(editingId || editingBatchId) && (
                        <div className="flex gap-1 bg-black/20 p-1 rounded-xl w-fit self-center">
                            <button 
                                type="button"
                                onClick={() => setActiveTab('dados')} 
                                className={`px-6 py-2 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${activeTab === 'dados' ? 'bg-cyan-500 text-white shadow-lg shadow-cyan-500/20' : 'text-slate-500 hover:text-slate-300'}`}
                            >
                                Dados Gerais
                            </button>
                            <button 
                                type="button"
                                onClick={() => setActiveTab('historico')} 
                                className={`px-6 py-2 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${activeTab === 'historico' ? 'bg-cyan-500 text-white shadow-lg shadow-cyan-500/20' : 'text-slate-500 hover:text-slate-300'}`}
                            >
                                Histórico ({entryLogs.length})
                            </button>
                        </div>
                    )}
                </div>

                {/* Body Content */}
                {activeTab === 'dados' ? (
                    <div className="flex-1 overflow-y-auto p-4 md:p-8 flex flex-col gap-6 custom-scrollbar">
                        <EntryFormFields
                            user={props.user}
                            type={type}
                            setType={setType}
                            totalValue={totalValue}
                            setTotalValue={setTotalValue}
                            date={date}
                            setDate={setDate}
                            selectedSchoolId={selectedSchoolId}
                            setSelectedSchoolId={setSelectedSchoolId}
                            schoolSearch={schoolSearch}
                            setSchoolSearch={setSchoolSearch}
                            filteredSchools={filteredSchools}
                            category={category}
                            setCategory={setCategory}
                            selectedProgramId={selectedProgramId}
                            setSelectedProgramId={setSelectedProgramId}
                            programSearch={programSearch}
                            setProgramSearch={setProgramSearch}
                            filteredPrograms={filteredPrograms}
                            isSimplified={isSimplified}
                            selectedSupplierId={selectedSupplierId}
                            setSelectedSupplierId={setSelectedSupplierId}
                            supplierSearch={supplierSearch}
                            setSupplierSearch={setSupplierSearch}
                            filteredSuppliers={filteredSuppliers}
                            mainDescription={mainDescription}
                            setMainDescription={setMainDescription}
                            notes={notes}
                            setNotes={setNotes}
                            isBankOp={isBankOp}
                            selectedBankAccountId={selectedBankAccountId}
                            setSelectedBankAccountId={setSelectedBankAccountId}
                            selectedPaymentMethodId={selectedPaymentMethodId}
                            setSelectedPaymentMethodId={setSelectedPaymentMethodId}
                            status={status}
                            setStatus={setStatus}
                            skipAccountability={skipAccountability}
                            setSkipAccountability={setSkipAccountability}
                            documentNumber={documentNumber}
                            setDocumentNumber={setDocumentNumber}
                            authNumber={authNumber}
                            setAuthNumber={setAuthNumber}
                            invoiceDate={invoiceDate}
                            setInvoiceDate={setInvoiceDate}
                            paymentDate={paymentDate}
                            setPaymentDate={setPaymentDate}
                            customPaymentLabel={customPaymentLabel}
                            setCustomPaymentLabel={setCustomPaymentLabel}
                            inlineDocWarning={inlineDocWarning}
                            inlineAuthWarning={inlineAuthWarning}
                            onDocumentNumberBlur={checkDocumentNumberBlur}
                            onAuthNumberBlur={checkAuthNumberBlur}
                            fieldErrors={fieldErrors}
                            missingPaidRequirements={missingPaidRequirements}
                            canMarkAsPaid={canMarkAsPaid}
                            auxData={props.auxData}
                        />

                        <SplitModeSection
                            isSplitMode={isSplitMode}
                            setIsSplitMode={setIsSplitMode}
                            splitItems={splitItems}
                            setSplitItems={setSplitItems}
                            singleRubricId={singleRubricId}
                            setSingleRubricId={setSingleRubricId}
                            singleNature={singleNature}
                            setSingleNature={setSingleNature}
                            filteredRubrics={filteredRubrics}
                            allRubrics={props.auxData.rubrics}
                            selectedProgramId={selectedProgramId}
                            programs={props.auxData.programs}
                            type={type}
                            selectedSchoolId={selectedSchoolId}
                            isSimplified={isSimplified}
                            fieldErrors={fieldErrors}
                        />

                        {type === 'Saída' && (schoolPlanItems.length > 0 || selectedPlanItemId) && (
                            <div className="shrink-0 w-full p-4 rounded-2xl bg-cyan-500/5 border border-cyan-500/20 flex flex-col gap-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
                                    <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                                        <span className="material-symbols-outlined text-cyan-400 text-lg shrink-0 mt-0.5 sm:mt-0">track_changes</span>
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <p className="text-[10px] font-black uppercase tracking-widest text-cyan-300">
                                                    Item do Planejamento Anual (Opcional)
                                                </p>
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-cyan-500/15 text-cyan-200">
                                                    {planItemSearch.trim()
                                                        ? `${filteredPlanItems.length} de ${schoolPlanItems.length}`
                                                        : `${schoolPlanItems.length} ${schoolPlanItems.length === 1 ? 'item' : 'itens'}`}
                                                </span>
                                            </div>
                                            <p className="text-[10px] text-slate-400 leading-snug">
                                                Vincule para acompanhar o executado direto no item planejado
                                            </p>
                                        </div>
                                    </div>
                                    <div className="relative w-full sm:w-64 shrink-0">
                                        <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[15px] text-slate-500 pointer-events-none">
                                            search
                                        </span>
                                        <input
                                            type="text"
                                            aria-label="Pesquisar item do planejamento anual"
                                            placeholder="Pesquisar item, natureza, valor..."
                                            value={planItemSearch}
                                            onChange={(e) => setPlanItemSearch(e.target.value)}
                                            className="w-full h-9 bg-black/40 border border-white/10 rounded-xl pl-8 pr-7 text-xs text-white placeholder:text-slate-500 outline-none focus:border-cyan-400 transition-colors"
                                        />
                                        {planItemSearch && (
                                            <button
                                                type="button"
                                                onClick={() => setPlanItemSearch('')}
                                                aria-label="Limpar pesquisa de planejamento"
                                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors flex items-center"
                                            >
                                                <span className="material-symbols-outlined text-[15px]">close</span>
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 min-w-0 w-full">
                                    <select
                                        aria-label="Vincular a Item do Planejamento Anual"
                                        value={selectedPlanItemId}
                                        onChange={(e) => setSelectedPlanItemId(e.target.value)}
                                        className="w-full max-w-full min-w-0 flex-1 h-11 bg-[#1e293b] border border-white/10 rounded-xl px-3.5 text-xs font-bold text-white outline-none focus:border-cyan-400 truncate"
                                    >
                                        <option value="">Sem vínculo específico (entra no consolidado por rubrica)</option>
                                        {filteredPlanItems.map((it: any) => (
                                            <option key={it.id} value={it.id}>
                                                {it.title} • {it.nature} • Previsto: {formatCurrencyBR(Number(it.planned_amount || 0))} ({it.target_quarter})
                                            </option>
                                        ))}
                                        {planItemSearch.trim() && filteredPlanItems.length === 0 && (
                                            <option value="" disabled>
                                                Nenhum item encontrado para "{planItemSearch.trim()}"
                                            </option>
                                        )}
                                    </select>
                                    {selectedPlanItemId && (
                                        <button
                                            type="button"
                                            onClick={() => setSelectedPlanItemId('')}
                                            title="Desvincular item do planejamento"
                                            className="w-full sm:w-auto px-3.5 h-11 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-white/10 text-[10px] font-black uppercase tracking-wider shrink-0 transition-all"
                                        >
                                            Limpar
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}

                        <AttachmentSection
                            isSimplified={isSimplified}
                            category={category}
                            type={type}
                            attachLabel={attachLabel}
                            isUploading={isUploading}
                            attachments={attachments}
                            handleFileUpload={handleFileUpload}
                            removeAttachment={removeAttachment}
                            linkedStatements={linkedStatements}
                            schoolContracts={schoolContracts}
                            selectedContractId={selectedContractId}
                            setSelectedContractId={setSelectedContractId}
                            setSelectedProgramId={setSelectedProgramId}
                            setSingleRubricId={setSingleRubricId}
                            setTotalValue={setTotalValue}
                            setMainDescription={setMainDescription}
                            entryDate={paymentDate || invoiceDate || date}
                            entryValue={parseFloat(totalValue) || 0}
                            editingId={props.editingId}
                            paymentVoucherError={fieldErrors.paymentVoucher}
                            requirePaymentVoucher={!isSimplified && type === 'Saída' && isEntryStatusPaidLike(status)}
                        />

                        {/* Audit Info Display */}
                        {auditInfo && (
                            <div className="mt-8 pt-6 border-t border-white/5 flex flex-wrap gap-x-8 gap-y-3 opacity-60">
                                {auditInfo.created_by && (
                                    <div className="flex items-center gap-2">
                                        <span className="material-symbols-outlined text-sm text-slate-500">add_circle</span>
                                        <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">
                                            Criado por: <span className="text-white ml-1">{auditInfo.created_by}</span>
                                        </p>
                                    </div>
                                )}
                                {auditInfo.updated_by && auditInfo.updated_by !== auditInfo.created_by && (
                                    <div className="flex items-center gap-2">
                                        <span className="material-symbols-outlined text-sm text-slate-500">edit</span>
                                        <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">
                                            Última edição: <span className="text-white ml-1">{auditInfo.updated_by}</span>
                                        </p>
                                    </div>
                                )}
                                {auditInfo.created_at && (
                                    <div className="flex items-center gap-2">
                                        <span className="material-symbols-outlined text-sm text-slate-500">calendar_today</span>
                                        <p className="text-[10px] uppercase font-black tracking-widest text-slate-400">
                                            Em: <span className="text-white ml-1">{new Date(auditInfo.created_at).toLocaleString('pt-BR')}</span>
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                ) : (
                    <AuditLogTab entryLogs={entryLogs} />
                )}

                {/* Footer */}
                <div className="p-6 md:p-8 border-t border-white/5 flex justify-end gap-3 bg-cyan-500/5 shrink-0">
                    <button 
                        type="button"
                        onClick={onClose}
                        disabled={isSaving}
                        className="px-6 py-3 rounded-xl text-slate-400 hover:bg-white/5 font-bold transition-all disabled:opacity-50"
                    >
                        Cancelar
                    </button>
                    <button 
                        type="button"
                        onClick={handleSave}
                        disabled={isSaving}
                        className="px-10 py-3 bg-cyan-500 hover:bg-cyan-600 text-white rounded-xl font-bold shadow-lg shadow-cyan-500/20 transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-2"
                    >
                        {isSaving && <span className="material-symbols-outlined text-base animate-spin">sync</span>}
                        {isSaving ? 'Salvando...' : 'Salvar Lançamento'}
                    </button>
                </div>
            </div>

            {duplicateAlert && duplicateAlert.matches.length > 0 && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="dup_alert_title"
                    className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
                    onClick={cancelDuplicateSave}
                >
                    <div
                        className="w-full max-w-2xl bg-[#0f172a] border border-white/15 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className={`px-6 py-5 border-b flex items-start gap-3 ${duplicateAlert.severity === 'block' ? 'bg-red-500/10 border-red-500/25' : 'bg-amber-500/10 border-amber-500/25'}`}>
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${duplicateAlert.severity === 'block' ? 'bg-red-500/20 text-red-400' : 'bg-amber-500/20 text-amber-400'}`}>
                                <span className="material-symbols-outlined text-2xl">
                                    {duplicateAlert.severity === 'block' ? 'block' : 'warning'}
                                </span>
                            </div>
                            <div className="min-w-0 flex-1">
                                <h4 id="dup_alert_title" className="text-base font-black text-white">
                                    {duplicateAlert.severity === 'block'
                                        ? 'Lançamento Duplicado Bloqueado'
                                        : 'Possível Duplicidade Encontrada'}
                                </h4>
                                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                                    {duplicateAlert.severity === 'block'
                                        ? 'Já existe um lançamento idêntico registrado nesta escola. Revise o registro existente antes de prosseguir.'
                                        : 'Encontramos lançamento(s) com referências iguais ou muito semelhantes nesta escola. Confira os dados abaixo e decida se deseja continuar ou cancelar.'}
                                </p>
                            </div>
                        </div>

                        <div className="p-5 overflow-y-auto space-y-3 custom-scrollbar">
                            {duplicateAlert.matches.map((match, idx) => {
                                const ex = match.existing;
                                const cleanAuth = stripPaymentLabelPrefix(ex.auth_number);
                                return (
                                    <div
                                        key={`${ex.id}-${idx}`}
                                        className={`rounded-xl p-4 border space-y-3 ${match.severity === 'block' ? 'bg-red-500/5 border-red-500/25' : 'bg-[#111a22] border-amber-500/25'}`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded ${match.severity === 'block' ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'}`}>
                                                {match.severity === 'block' ? 'Duplicidade Exata' : 'Atenção — Conferir'}
                                            </span>
                                            <span className="text-xs font-black text-white whitespace-nowrap">
                                                {formatCurrencyBR(ex.value)}
                                            </span>
                                        </div>

                                        <p className="text-xs text-slate-300 leading-snug">{match.reasonLabel}</p>

                                        <div className="bg-black/30 rounded-lg p-3 border border-white/5 space-y-2 text-xs">
                                            <div className="font-bold text-white uppercase break-words">{ex.description || 'Sem descrição'}</div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
                                                {ex.supplier_name && (
                                                    <div><span className="text-slate-500 font-bold">Fornecedor:</span> <span className="text-slate-200">{ex.supplier_name}</span></div>
                                                )}
                                                {ex.program_name && (
                                                    <div><span className="text-slate-500 font-bold">Programa:</span> <span className="text-slate-200">{ex.program_name}</span></div>
                                                )}
                                                <div><span className="text-slate-500 font-bold">Nº Documento (NF):</span> <span className="text-slate-200 font-mono">{ex.document_number || '—'}</span></div>
                                                <div><span className="text-slate-500 font-bold">Nº Pagamento:</span> <span className="text-slate-200 font-mono">{cleanAuth || '—'}</span></div>
                                                <div><span className="text-slate-500 font-bold">Data da Nota:</span> <span className="text-slate-200">{formatDateBR(ex.invoice_date)}</span></div>
                                                <div><span className="text-slate-500 font-bold">Data Pagto / Lanç.:</span> <span className="text-slate-200">{formatDateBR(ex.payment_date || ex.date)}</span></div>
                                                <div><span className="text-slate-500 font-bold">Status:</span> <span className="text-slate-200">{ex.status}</span></div>
                                                {ex.batch_id && (
                                                    <div><span className="text-cyan-400 font-bold">Lançamento em Rateio</span></div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="px-6 py-4 border-t border-white/10 bg-black/30 flex flex-col-reverse sm:flex-row justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={cancelDuplicateSave}
                                disabled={isSaving}
                                className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 font-bold text-xs uppercase tracking-wider transition-all"
                            >
                                {duplicateAlert.severity === 'block' ? 'Voltar e Revisar' : 'Cancelar'}
                            </button>
                            {duplicateAlert.severity === 'warn' && (
                                <button
                                    type="button"
                                    onClick={confirmDuplicateSave}
                                    disabled={isSaving}
                                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-500/20 transition-all disabled:opacity-50"
                                >
                                    {isSaving ? 'Salvando...' : 'Continuar e Salvar Mesmo Assim'}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default EntryFormModal;
