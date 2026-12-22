import * as React from 'react';
import { TransactionStatus, User, UserRole } from '../../types';
import { ENTRY_CATEGORIES, EXIT_CATEGORIES } from '../../lib/constants';
import { getSchoolStatus } from '../../lib/schoolStatus';
import CurrencyInput from '../common/CurrencyInput';
import { ExistingEntrySnapshot } from '../../lib/entryDuplicateCheck';
import { EntryFieldErrors, isEntryStatusPaidLike } from '../../lib/entryValidation';

const formatShortDate = (raw?: string | null): string => {
    if (!raw) return '—';
    const match = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return raw;
    return `${match[3]}/${match[2]}/${match[1]}`;
};

const formatBRL = (value: number): string =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Math.abs(Number(value) || 0));

interface EntryFormFieldsProps {
    user: User;
    type: 'Entrada' | 'Saída';
    setType: (val: 'Entrada' | 'Saída') => void;
    totalValue: string;
    setTotalValue: (val: string) => void;
    date: string;
    setDate: (val: string) => void;
    selectedSchoolId: string;
    setSelectedSchoolId: (val: string) => void;
    schoolSearch: string;
    setSchoolSearch: (val: string) => void;
    filteredSchools: any[];
    category: string;
    setCategory: (val: string) => void;
    selectedProgramId: string;
    setSelectedProgramId: (val: string) => void;
    programSearch: string;
    setProgramSearch: (val: string) => void;
    filteredPrograms: any[];
    isSimplified: boolean;
    selectedSupplierId: string;
    setSelectedSupplierId: (val: string) => void;
    supplierSearch: string;
    setSupplierSearch: (val: string) => void;
    filteredSuppliers: any[];
    mainDescription: string;
    setMainDescription: (val: string) => void;
    notes: string;
    setNotes: (val: string) => void;
    isBankOp: boolean;
    selectedBankAccountId: string;
    setSelectedBankAccountId: (val: string) => void;
    selectedPaymentMethodId: string;
    setSelectedPaymentMethodId: (val: string) => void;
    status: TransactionStatus;
    setStatus: (val: TransactionStatus) => void;
    skipAccountability: boolean;
    setSkipAccountability: (val: boolean) => void;
    documentNumber: string;
    setDocumentNumber: (val: string) => void;
    authNumber: string;
    setAuthNumber: (val: string) => void;
    customPaymentLabel: string;
    setCustomPaymentLabel: (val: string) => void;
    invoiceDate: string;
    setInvoiceDate: (val: string) => void;
    paymentDate: string;
    setPaymentDate: (val: string) => void;
    inlineDocWarning?: ExistingEntrySnapshot | null;
    inlineAuthWarning?: ExistingEntrySnapshot | null;
    onDocumentNumberBlur?: () => void;
    onAuthNumberBlur?: () => void;
    fieldErrors?: EntryFieldErrors;
    missingPaidRequirements?: string[];
    canMarkAsPaid?: boolean;
    auxData: {
        bankAccounts: any[];
        paymentMethods: any[];
    };
}

export const EntryFormFields: React.FC<EntryFormFieldsProps> = ({
    user,
    type,
    setType,
    totalValue,
    setTotalValue,
    date,
    setDate,
    selectedSchoolId,
    setSelectedSchoolId,
    schoolSearch,
    setSchoolSearch,
    filteredSchools,
    category,
    setCategory,
    selectedProgramId,
    setSelectedProgramId,
    programSearch,
    setProgramSearch,
    filteredPrograms,
    isSimplified,
    selectedSupplierId,
    setSelectedSupplierId,
    supplierSearch,
    setSupplierSearch,
    filteredSuppliers,
    mainDescription,
    setMainDescription,
    notes,
    setNotes,
    isBankOp,
    selectedBankAccountId,
    setSelectedBankAccountId,
    selectedPaymentMethodId,
    setSelectedPaymentMethodId,
    status,
    setStatus,
    skipAccountability,
    setSkipAccountability,
    documentNumber,
    setDocumentNumber,
    authNumber,
    setAuthNumber,
    customPaymentLabel,
    setCustomPaymentLabel,
    invoiceDate,
    setInvoiceDate,
    paymentDate,
    setPaymentDate,
    inlineDocWarning,
    inlineAuthWarning,
    onDocumentNumberBlur,
    onAuthNumberBlur,
    fieldErrors = {},
    missingPaidRequirements = [],
    canMarkAsPaid = true,
    auxData
}) => {
    const { bankAccounts, paymentMethods } = auxData;
    const requirePaymentDetails = !isSimplified && type === 'Saída' && isEntryStatusPaidLike(status);

    const fieldBorder = (hasError?: string) =>
        hasError
            ? 'border-rose-500/80 ring-1 ring-rose-500/30 focus:border-rose-400'
            : 'border-white/5 focus:border-cyan-500';

    const RequiredStar = () => (
        <span className="text-rose-400 ml-0.5" aria-hidden="true">*</span>
    );

    const FieldError = ({ message }: { message?: string }) =>
        message ? (
            <p role="alert" className="text-[11px] font-semibold text-rose-400 flex items-center gap-1 pl-1">
                <span className="material-symbols-outlined text-[14px] shrink-0">error</span>
                <span>{message}</span>
            </p>
        ) : null;

    const isPnae = React.useMemo(() => {
        if (!selectedProgramId || !filteredPrograms) return false;
        const prog = filteredPrograms.find((p: any) => p.id === selectedProgramId);
        if (!prog) return false;
        return (prog.name || '').toUpperCase().includes('PNAE');
    }, [selectedProgramId, filteredPrograms]);

    const schoolOptions = React.useMemo(() => 
        filteredSchools.map(s => {
            const st = getSchoolStatus(s);
            const suffix = st === 'isolada' ? ' [Isolada]' : st === 'inativa' ? ' [Inativa]' : '';
            return <option key={s.id} value={s.id}>{String(s.name || '').trim()}{suffix}</option>;
        }), 
        [filteredSchools]
    );

    const programOptions = React.useMemo(() => 
        filteredPrograms.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>), 
        [filteredPrograms]
    );

    const supplierOptions = React.useMemo(() => 
        filteredSuppliers.map((s: any) => (
            <option key={s.id} value={s.id}>
                {s.name}{s.cnpj ? ` (${s.cnpj})` : ''}
            </option>
        )), 
        [filteredSuppliers]
    );

    const bankAccountOptions = React.useMemo(() => 
        bankAccounts
            .filter((b: any) => b.school_id === selectedSchoolId && b.program_id === selectedProgramId)
            .map((b: any) => (
                <option key={b.id} value={b.id}>
                    {b.name} ({b.account_number})
                </option>
            )), 
        [bankAccounts, selectedSchoolId, selectedProgramId]
    );

    const paymentMethodOptions = React.useMemo(() => 
        paymentMethods.map((pm: any) => <option key={pm.id} value={pm.id}>{pm.name}</option>), 
        [paymentMethods]
    );

    return (
        <div className="flex flex-col gap-6">
            <div className="flex gap-4">
                <button
                    type="button"
                    onClick={() => setType('Saída')}
                    className={`flex-1 py-3 font-bold rounded-xl transition-all ${type === 'Saída' ? 'bg-orange-600 text-white shadow-lg shadow-orange-600/20' : 'bg-[#1e293b] text-slate-400'}`}
                >
                    Saída
                </button>
                <button
                    type="button"
                    onClick={() => setType('Entrada')}
                    className={`flex-1 py-3 font-bold rounded-xl transition-all ${type === 'Entrada' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20' : 'bg-[#1e293b] text-slate-400'}`}
                >
                    Entrada
                </button>
            </div>
            
            <div className={`grid ${isSimplified ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'} gap-4`}>
                <div id="entry_total_value_wrapper" className="flex flex-col gap-2">
                    <label htmlFor="totalValue" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                        Valor R$<RequiredStar />
                    </label>
                    <CurrencyInput 
                        value={parseFloat(totalValue) || 0} 
                        onChange={v => setTotalValue(v.toString())} 
                        className={`bg-[#1e293b] rounded-xl h-12 px-4 text-white text-lg font-mono outline-none border w-full transition-colors ${fieldBorder(fieldErrors.totalValue)}`} 
                    />
                    <FieldError message={fieldErrors.totalValue} />
                </div>
                {isSimplified && (
                    <div className="flex flex-col gap-2">
                        <label htmlFor="entry_date" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                            Data<RequiredStar />
                        </label>
                        <input 
                            id="entry_date" 
                            type="date" 
                            value={date} 
                            onChange={e => setDate(e.target.value)} 
                            className={`bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border transition-colors ${fieldBorder(fieldErrors.date)}`} 
                        />
                        <FieldError message={fieldErrors.date} />
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                    <div className="flex justify-between items-end px-1">
                        <label htmlFor="entry_school_id" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                            Escola<RequiredStar />
                        </label>
                        <div className="relative w-40">
                            <input 
                                type="text" 
                                placeholder="Buscar..." 
                                value={schoolSearch}
                                onChange={e => setSchoolSearch(e.target.value)}
                                className="w-full bg-[#1e293b]/50 border border-white/5 rounded-lg h-6 px-2 pl-6 text-[10px] text-white outline-none focus:border-cyan-500 transition-colors placeholder:text-slate-600"
                            />
                            <span className="material-symbols-outlined absolute left-1.5 top-1 text-[12px] text-slate-500">search</span>
                        </div>
                    </div>
                    <select
                        title="Selecione a Escola"
                        id="entry_school_id"
                        aria-label="Selecione a Escola"
                        value={selectedSchoolId}
                        onChange={e => setSelectedSchoolId(e.target.value)}
                        className={`bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border transition-colors ${fieldBorder(fieldErrors.selectedSchoolId)}`}
                        disabled={user.role === UserRole.DIRETOR}
                    >
                        <option value="">Selecione...</option>
                        {schoolOptions}
                    </select>
                    <FieldError message={fieldErrors.selectedSchoolId} />
                </div>
                <div className="flex flex-col gap-2">
                    <label htmlFor="entry_category" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Categoria</label>
                    <select
                        title="Selecione a Categoria"
                        aria-label="Selecione a Categoria"
                        id="entry_category"
                        value={category}
                        onChange={e => setCategory(e.target.value)}
                        className="bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border border-white/5 focus:border-cyan-500"
                    >
                        {(type === 'Saída' ? EXIT_CATEGORIES : ENTRY_CATEGORIES).map(cat => (
                            <option key={cat} value={cat}>{cat}</option>
                        ))}
                    </select>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                    <div className="flex justify-between items-end px-1">
                        <label htmlFor="entry_program_id" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                            Programa<RequiredStar />
                        </label>
                        <div className="relative w-40">
                            <input 
                                type="text" 
                                placeholder="Buscar..." 
                                value={programSearch}
                                onChange={e => setProgramSearch(e.target.value)}
                                className="w-full bg-[#1e293b]/50 border border-white/5 rounded-lg h-6 px-2 pl-6 text-[10px] text-white outline-none focus:border-cyan-500 transition-colors placeholder:text-slate-600"
                            />
                            <span className="material-symbols-outlined absolute left-1.5 top-1 text-[12px] text-slate-500">search</span>
                        </div>
                    </div>
                    <select
                        title="Selecione o Programa"
                        aria-label="Selecione o Programa"
                        id="entry_program_id"
                        value={selectedProgramId}
                        onChange={e => setSelectedProgramId(e.target.value)}
                        className={`bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border transition-colors ${fieldBorder(fieldErrors.selectedProgramId)}`}
                    >
                        <option value="">Selecione...</option>
                        {programOptions}
                    </select>
                    <FieldError message={fieldErrors.selectedProgramId} />
                </div>
                {!isSimplified && (
                    <div className="flex flex-col gap-2">
                        <div className="flex justify-between items-end px-1">
                            <label htmlFor="entry_supplier_id" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                                Fornecedor<RequiredStar />
                            </label>
                            <div className="relative w-40">
                                <input 
                                    type="text" 
                                    placeholder="Buscar..." 
                                    value={supplierSearch}
                                    onChange={e => setSupplierSearch(e.target.value)}
                                    className="w-full bg-[#1e293b]/50 border border-white/5 rounded-lg h-6 px-2 pl-6 text-[10px] text-white outline-none focus:border-cyan-500 transition-colors placeholder:text-slate-600"
                                />
                                <span className="material-symbols-outlined absolute left-1.5 top-1 text-[12px] text-slate-500">search</span>
                            </div>
                        </div>
                        <select
                            title="Selecione o Fornecedor"
                            aria-label="Selecione o Fornecedor"
                            id="entry_supplier_id"
                            value={selectedSupplierId}
                            onChange={e => setSelectedSupplierId(e.target.value)}
                            className={`bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border transition-colors ${fieldBorder(fieldErrors.selectedSupplierId)}`}
                        >
                            <option value="">Selecione...</option>
                            {supplierOptions}
                        </select>
                        <FieldError message={fieldErrors.selectedSupplierId} />
                    </div>
                )}
            </div>

            <div className="flex flex-col gap-2">
                <label htmlFor="main_description" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                    Descrição<RequiredStar />
                </label>
                <input
                    id="main_description"
                    type="text"
                    value={mainDescription}
                    onChange={e => setMainDescription(e.target.value.toUpperCase())}
                    className={`bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border transition-colors ${fieldBorder(fieldErrors.mainDescription)}`}
                    placeholder={isBankOp ? "EX: TARIFA BANCÁRIA MENSAL" : "EX: COMPRA DE MATERIAIS"}
                />
                <FieldError message={fieldErrors.mainDescription} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {!isPnae && (
                    <div className="flex flex-col gap-2">
                        <label htmlFor="entry_bank_account_id" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                            Conta Bancária{requirePaymentDetails && bankAccountOptions.length > 0 && <RequiredStar />}
                        </label>
                        <select
                            title="Selecione a Conta Bancária"
                            aria-label="Selecione a Conta Bancária"
                            id="entry_bank_account_id"
                            value={selectedBankAccountId}
                            onChange={e => setSelectedBankAccountId(e.target.value)}
                            className={`bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border transition-colors ${fieldBorder(fieldErrors.selectedBankAccountId)}`}
                        >
                            <option value="">Selecione...</option>
                            {bankAccountOptions}
                        </select>
                        <FieldError message={fieldErrors.selectedBankAccountId} />
                    </div>
                )}
                <div className={`flex flex-col gap-2 ${isPnae ? 'md:col-span-2' : ''}`}>
                    <label htmlFor="entry_payment_method_id" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                        Forma de Pagamento{requirePaymentDetails && <RequiredStar />}
                    </label>
                    <select
                        title="Selecione a Forma de Pagamento"
                        aria-label="Selecione a Forma de Pagamento"
                        id="entry_payment_method_id"
                        value={selectedPaymentMethodId}
                        onChange={e => setSelectedPaymentMethodId(e.target.value)}
                        className={`bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border transition-colors ${fieldBorder(fieldErrors.selectedPaymentMethodId)}`}
                    >
                        <option value="">Selecione...</option>
                        {paymentMethodOptions}
                    </select>
                    <FieldError message={fieldErrors.selectedPaymentMethodId} />
                </div>
            </div>

            <div className="flex flex-col gap-2">
                <label htmlFor="entry_status" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Status</label>
                <select
                    title="Selecione o Status"
                    aria-label="Selecione o Status"
                    id="entry_status"
                    value={status}
                    onChange={e => {
                        const nextStatus = e.target.value as TransactionStatus;
                        if (!canMarkAsPaid && isEntryStatusPaidLike(nextStatus)) return;
                        setStatus(nextStatus);
                    }}
                    className={`bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border transition-colors ${!canMarkAsPaid && isEntryStatusPaidLike(status) ? 'border-rose-500/80 ring-1 ring-rose-500/30 focus:border-rose-400' : 'border-white/5 focus:border-cyan-500'}`}
                >
                    <option value={TransactionStatus.PENDENTE}>Pendente</option>
                    <option value={TransactionStatus.PAGO} disabled={!canMarkAsPaid}>
                        {canMarkAsPaid ? 'Pago / Recebido' : 'Pago / Recebido (preencha dados de pgto e anexe comprovante)'}
                    </option>
                    <option value={TransactionStatus.CONCILIADO} disabled={!canMarkAsPaid}>
                        {canMarkAsPaid ? 'Conciliado' : 'Conciliado (preencha dados de pgto e anexe comprovante)'}
                    </option>
                    <option value={TransactionStatus.ESTORNADO}>Estornado / Cancelado</option>
                </select>

                {type === 'Saída' && !isSimplified && !canMarkAsPaid && (
                    <div
                        role={isEntryStatusPaidLike(status) ? 'alert' : 'status'}
                        className={`flex items-start gap-2 rounded-xl px-3 py-2.5 border text-[11px] leading-snug ${
                            isEntryStatusPaidLike(status)
                                ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                                : 'bg-amber-500/10 border-amber-500/25 text-amber-200'
                        }`}
                    >
                        <span className={`material-symbols-outlined text-[16px] shrink-0 mt-0.5 ${isEntryStatusPaidLike(status) ? 'text-rose-400' : 'text-amber-400'}`}>
                            {isEntryStatusPaidLike(status) ? 'error' : 'lock'}
                        </span>
                        <div className="flex flex-col gap-1 min-w-0">
                            <span className="font-bold">
                                {isEntryStatusPaidLike(status)
                                    ? 'Para salvar como Pago / Conciliado, complete os itens pendentes:'
                                    : 'Para liberar Pago / Conciliado, preencha e anexe:'}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                                {missingPaidRequirements.map((item) => (
                                    <span
                                        key={item}
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wide ${
                                            isEntryStatusPaidLike(status)
                                                ? 'bg-rose-500/20 text-rose-200 border border-rose-500/30'
                                                : 'bg-amber-500/15 text-amber-200 border border-amber-500/30'
                                        }`}
                                    >
                                        {item}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {type === 'Saída' && !isSimplified && canMarkAsPaid && status === TransactionStatus.PENDENTE && (
                    <div className="flex items-center gap-1.5 rounded-xl px-3 py-2 bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300 font-semibold">
                        <span className="material-symbols-outlined text-[15px] text-emerald-400 shrink-0">lock_open</span>
                        <span>Dados de pagamento e comprovante prontos — você já pode alterar o status para Pago / Recebido.</span>
                    </div>
                )}

                {type === 'Saída' && status === TransactionStatus.ESTORNADO && (
                    <label
                        htmlFor="entry_skip_accountability"
                        className={`mt-1 flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                            skipAccountability
                                ? 'bg-amber-500/10 border-amber-500/40'
                                : 'bg-white/[0.03] border-white/10 hover:border-amber-500/30'
                        }`}
                    >
                        <input
                            id="entry_skip_accountability"
                            type="checkbox"
                            checked={skipAccountability}
                            onChange={e => setSkipAccountability(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-white/20 bg-black/40 accent-amber-500 shrink-0 cursor-pointer"
                        />
                        <div className="flex flex-col gap-0.5 min-w-0">
                            <span className="text-xs font-bold text-white flex items-center gap-1.5">
                                <span className="material-symbols-outlined text-amber-400" style={{ fontSize: '16px' }}>event_busy</span>
                                Não fazer prestação de contas
                            </span>
                            <span className="text-[11px] text-slate-400 leading-snug">
                                Lançamentos estornados ou cancelados têm prestação de contas opcional. Marque esta opção para dispensar a prestação e remover este lançamento da lista disponível.
                            </span>
                        </div>
                    </label>
                )}
            </div>

            {!isSimplified && (
                <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="flex flex-col gap-2">
                            <label htmlFor="document_number" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                                Nº Documento / Nota<RequiredStar />
                            </label>
                            <input 
                                id="document_number" 
                                type="text" 
                                value={documentNumber} 
                                onChange={e => setDocumentNumber(e.target.value)}
                                onBlur={onDocumentNumberBlur}
                                className={`bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border transition-colors ${fieldErrors.documentNumber ? fieldBorder(fieldErrors.documentNumber) : inlineDocWarning ? 'border-amber-500/70 focus:border-amber-400' : 'border-white/5 focus:border-cyan-500'}`} 
                            />
                            <FieldError message={fieldErrors.documentNumber} />
                            {inlineDocWarning && (
                                <div role="status" className="flex items-start gap-1.5 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5 leading-snug">
                                    <span className="material-symbols-outlined text-[15px] text-amber-400 shrink-0 mt-0.5">warning</span>
                                    <span>
                                        NF já lançada nesta escola em <strong>{formatShortDate(inlineDocWarning.invoice_date || inlineDocWarning.date)}</strong> ({formatBRL(inlineDocWarning.value)} • {inlineDocWarning.status}).
                                    </span>
                                </div>
                            )}
                        </div>
                        <div className="flex flex-col gap-2">
                            <label htmlFor="custom_payment_label" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">Rótulo do Nº (Opcional)</label>
                            <input 
                                id="custom_payment_label" 
                                type="text" 
                                placeholder="EX: AUTENTICAÇÃO, OPERAÇÃO"
                                value={customPaymentLabel} 
                                onChange={e => setCustomPaymentLabel(e.target.value.toUpperCase())} 
                                className="bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border border-white/5 focus:border-cyan-500" 
                            />
                        </div>
                        <div className="flex flex-col gap-2">
                            <label htmlFor="auth_number" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                                Nº Pagamento{requirePaymentDetails && <RequiredStar />}
                            </label>
                            <input 
                                id="auth_number" 
                                type="text" 
                                value={authNumber} 
                                onChange={e => setAuthNumber(e.target.value)}
                                onBlur={onAuthNumberBlur}
                                className={`bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border transition-colors ${fieldErrors.authNumber ? fieldBorder(fieldErrors.authNumber) : inlineAuthWarning ? 'border-amber-500/70 focus:border-amber-400' : 'border-white/5 focus:border-cyan-500'}`} 
                            />
                            <FieldError message={fieldErrors.authNumber} />
                            {inlineAuthWarning && (
                                <div role="status" className="flex items-start gap-1.5 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5 leading-snug">
                                    <span className="material-symbols-outlined text-[15px] text-amber-400 shrink-0 mt-0.5">warning</span>
                                    <span>
                                        Nº de pagamento já usado nesta escola em <strong>{formatShortDate(inlineAuthWarning.payment_date || inlineAuthWarning.date)}</strong> ({formatBRL(inlineAuthWarning.value)}{inlineAuthWarning.supplier_name ? ` • ${inlineAuthWarning.supplier_name}` : ''}).
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-2">
                            <label htmlFor="invoice_date" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                                Data da Nota<RequiredStar />
                            </label>
                            <input 
                                id="invoice_date" 
                                type="date" 
                                value={invoiceDate} 
                                onChange={e => setInvoiceDate(e.target.value)} 
                                className={`bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border transition-colors ${fieldBorder(fieldErrors.invoiceDate)}`} 
                            />
                            <FieldError message={fieldErrors.invoiceDate} />
                        </div>
                        <div className="flex flex-col gap-2">
                            <label htmlFor="payment_date" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                                Data do Pagamento{requirePaymentDetails && <RequiredStar />}
                            </label>
                            <input 
                                id="payment_date" 
                                type="date" 
                                value={paymentDate} 
                                onChange={e => setPaymentDate(e.target.value)} 
                                className={`bg-[#1e293b] rounded-xl h-12 px-4 text-white outline-none border transition-colors ${fieldBorder(fieldErrors.paymentDate)}`} 
                            />
                            <FieldError message={fieldErrors.paymentDate} />
                        </div>
                    </div>
                </>
            )}

            <div className="flex flex-col gap-2">
                <label htmlFor="entry_notes" className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1 flex items-center gap-1.5">
                    <span className={`material-symbols-outlined text-[14px] ${notes.trim() ? 'text-amber-400' : 'text-slate-500'}`}>notification_important</span>
                    Observações / Avisos (Opcional)
                </label>
                <textarea
                    id="entry_notes"
                    rows={3}
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    placeholder="Ex: Aguardando retificação da nota fiscal, pendência de certidão ou aviso importante sobre este lançamento..."
                    className={`bg-[#1e293b] rounded-xl px-4 py-3 text-sm text-white outline-none border transition-colors resize-y leading-relaxed placeholder:text-slate-500 ${notes.trim() ? 'border-amber-500/40 focus:border-amber-400' : 'border-white/5 focus:border-cyan-500'}`}
                />
            </div>
        </div>
    );
};
