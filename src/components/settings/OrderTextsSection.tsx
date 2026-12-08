import React, { useMemo, useState } from 'react';
import {
    CustomOrderAuthorizationRule,
    CustomOrderCategoryKind,
    CUSTOM_ORDER_CATEGORY_OPTIONS,
    getOrdemAuthorizationText,
} from '../../lib/orderAuthorizationText';
import { useConfirm } from '../../context/ConfirmContext';
import { useToast } from '../../context/ToastContext';

interface OrderTextsSectionProps {
    rules: CustomOrderAuthorizationRule[];
    programs: { id: string; name: string }[];
    rubrics: { id: string; name: string; program_id: string }[];
    saving: boolean;
    onSaveRules: (nextRules: CustomOrderAuthorizationRule[], successMessage: string) => void;
}

interface RuleFormState {
    program_id: string;
    rubric_id: string;
    category_kind: CustomOrderCategoryKind;
    valid_from: string;
    notes: string;
    text: string;
    active: boolean;
}

const EMPTY_FORM: RuleFormState = {
    program_id: '',
    rubric_id: '',
    category_kind: 'PRODUCT_PURCHASE',
    valid_from: '',
    notes: '',
    text: '',
    active: true,
};

const CATEGORY_LABEL_MAP: Record<CustomOrderCategoryKind, string> = {
    PRODUCT_PURCHASE: 'Compra de Produtos',
    SERVICE_HIRING: 'Contratação de Serviços',
    CONTRACT_INTERNET: 'Contrato de Internet',
    CONTRACT_GAS: 'Contrato de Gás (GLP)',
};

const CATEGORY_TO_SAMPLE_ENTRY: Record<CustomOrderCategoryKind, { category: string; isContract?: boolean }> = {
    PRODUCT_PURCHASE: { category: 'Compra de Produtos' },
    SERVICE_HIRING: { category: 'Contratação de Serviços' },
    CONTRACT_INTERNET: { category: 'CONTRATO DE SERVIÇOS DE INTERNET', isContract: true },
    CONTRACT_GAS: { category: 'CONTRATO DE AQUISIÇÃO DE GÁS DE COZINHA', isContract: true },
};

const formatIsoDatePtBr = (iso?: string | null): string => {
    if (!iso) return '';
    const parts = iso.slice(0, 10).split('-');
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const OrderTextsSection: React.FC<OrderTextsSectionProps> = ({
    rules,
    programs,
    rubrics,
    saving,
    onSaveRules,
}) => {
    const { confirm } = useConfirm();
    const { addToast } = useToast();

    const [form, setForm] = useState<RuleFormState>(EMPTY_FORM);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [filterProgram, setFilterProgram] = useState('');
    const [filterCategory, setFilterCategory] = useState('');

    const availableRubrics = useMemo(() => {
        if (!form.program_id) return [];
        return rubrics.filter(r => r.program_id === form.program_id);
    }, [rubrics, form.program_id]);

    const filteredRules = useMemo(() => {
        const q = search.trim().toLowerCase();
        return rules.filter(rule => {
            if (filterProgram && rule.program_id !== filterProgram) return false;
            if (filterCategory && rule.category_kind !== filterCategory) return false;
            if (!q) return true;
            const hay = [
                rule.program_name,
                rule.rubric_name,
                rule.notes,
                rule.text,
                CATEGORY_LABEL_MAP[rule.category_kind],
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return hay.includes(q);
        });
    }, [rules, search, filterProgram, filterCategory]);

    const resetForm = () => {
        setForm(EMPTY_FORM);
        setEditingId(null);
    };

    const handleProgramChange = (programId: string) => {
        setForm(prev => ({
            ...prev,
            program_id: programId,
            rubric_id: '',
        }));
    };

    const handleLoadDefaultText = () => {
        if (!form.program_id) {
            addToast('Selecione um programa primeiro para carregar o texto padrão.', 'warning');
            return;
        }
        const selectedProgram = programs.find(p => p.id === form.program_id);
        const selectedRubric = rubrics.find(r => r.id === form.rubric_id);
        const sample = CATEGORY_TO_SAMPLE_ENTRY[form.category_kind];
        const refDate = form.valid_from || new Date().toISOString().slice(0, 10);

        const defaultText = getOrdemAuthorizationText({
            id: 'preview',
            status: 'Em Andamento',
            is_contract_based: Boolean(sample.isContract),
            financial_entries: {
                date: refDate,
                invoice_date: refDate,
                category: sample.category,
                program_id: selectedProgram?.id,
                rubric_id: selectedRubric?.id,
                programs: selectedProgram ? { id: selectedProgram.id, name: selectedProgram.name } : undefined,
                rubrics: selectedRubric ? { id: selectedRubric.id, name: selectedRubric.name } : undefined,
            },
            quotes: [{ is_winner: true, supplier_name: 'Proponente', total_value: 100 }],
        });

        setForm(prev => ({ ...prev, text: defaultText }));
        addToast('Texto padrão do sistema carregado para edição.', 'info');
    };

    const handleSave = () => {
        if (!form.program_id) {
            addToast('Selecione o programa para vincular o texto.', 'warning');
            return;
        }
        if (!form.text.trim()) {
            addToast('Informe o texto integral de autorização.', 'warning');
            return;
        }

        const selectedProgram = programs.find(p => p.id === form.program_id);
        const selectedRubric = form.rubric_id ? rubrics.find(r => r.id === form.rubric_id) : null;

        const nextRule: CustomOrderAuthorizationRule = {
            id: editingId || `ord_txt_${Date.now()}`,
            program_id: form.program_id,
            program_name: selectedProgram?.name || '',
            rubric_id: selectedRubric?.id || null,
            rubric_name: selectedRubric?.name || null,
            category_kind: form.category_kind,
            valid_from: form.valid_from || null,
            notes: form.notes.trim() || undefined,
            text: form.text.trim(),
            active: form.active,
            updated_at: new Date().toISOString(),
        };

        const nextRules = editingId
            ? rules.map(r => (r.id === editingId ? nextRule : r))
            : [nextRule, ...rules];

        onSaveRules(
            nextRules,
            editingId
                ? 'Texto de autorização atualizado com sucesso!'
                : 'Texto de autorização cadastrado com sucesso!'
        );
        resetForm();
    };

    const handleEdit = (rule: CustomOrderAuthorizationRule) => {
        setEditingId(rule.id);
        setForm({
            program_id: rule.program_id,
            rubric_id: rule.rubric_id || '',
            category_kind: rule.category_kind,
            valid_from: rule.valid_from || '',
            notes: rule.notes || '',
            text: rule.text,
            active: rule.active !== false,
        });
    };

    const handleToggleActive = (rule: CustomOrderAuthorizationRule) => {
        const nextActive = !(rule.active !== false);
        const nextRules = rules.map(r =>
            r.id === rule.id ? { ...r, active: nextActive, updated_at: new Date().toISOString() } : r
        );
        onSaveRules(
            nextRules,
            nextActive ? 'Texto ativado para emissão de ordens.' : 'Texto desativado (usará o padrão do sistema).'
        );
    };

    const handleDelete = async (rule: CustomOrderAuthorizationRule) => {
        const ok = await confirm({
            title: 'Excluir Texto Personalizado',
            message: `Deseja excluir o texto vinculado a "${rule.program_name || 'Programa'}"${rule.rubric_name ? ` / "${rule.rubric_name}"` : ''}? O sistema voltará a utilizar o texto padrão normativo.`,
            isDestructive: true,
        });
        if (!ok) return;
        const nextRules = rules.filter(r => r.id !== rule.id);
        if (editingId === rule.id) resetForm();
        onSaveRules(nextRules, 'Texto personalizado excluído.');
    };

    return (
        <div className="flex flex-col gap-8 animate-in fade-in">
            <div className="flex flex-col gap-2 border-b border-surface-border pb-4">
                <h3 className="text-xl font-bold text-white uppercase tracking-wider">
                    Textos de Autorização da Ordem de Compra / Serviço
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                    Cadastre ou atualize o parágrafo de autorização quando uma portaria ou resolução mudar, sem alterar o código.
                    <strong className="text-slate-200"> Prioridade:</strong> texto vinculado a <strong>Programa + Rubrica</strong> sobrescreve texto vinculado apenas ao <strong>Programa</strong>; caso nenhum texto ativo corresponda (ou o ato seja anterior à vigência informada), o sistema usa o texto normativo padrão.
                </p>
            </div>

            {/* Form Card */}
            <div className="bg-[#111a22] p-6 rounded-2xl border border-surface-border flex flex-col gap-5">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="flex flex-col gap-1">
                        <label htmlFor="order_text_program" className="text-xs text-slate-400 font-bold uppercase">
                            Programa *
                        </label>
                        <select
                            id="order_text_program"
                            value={form.program_id}
                            onChange={e => handleProgramChange(e.target.value)}
                            className="bg-surface-dark border border-surface-border rounded-lg px-3 py-2 text-sm text-white focus:border-primary outline-none"
                        >
                            <option value="">Selecione o programa...</option>
                            {programs.map(p => (
                                <option key={p.id} value={p.id}>
                                    {p.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex flex-col gap-1">
                        <label htmlFor="order_text_rubric" className="text-xs text-slate-400 font-bold uppercase">
                            Rubrica / Ação (Opcional)
                        </label>
                        <select
                            id="order_text_rubric"
                            value={form.rubric_id}
                            onChange={e => setForm({ ...form, rubric_id: e.target.value })}
                            disabled={!form.program_id}
                            className="bg-surface-dark border border-surface-border rounded-lg px-3 py-2 text-sm text-white focus:border-primary outline-none disabled:opacity-50"
                        >
                            <option value="">Todas as rubricas do programa</option>
                            {availableRubrics.map(r => (
                                <option key={r.id} value={r.id}>
                                    {r.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex flex-col gap-1">
                        <label htmlFor="order_text_category" className="text-xs text-slate-400 font-bold uppercase">
                            Categoria *
                        </label>
                        <select
                            id="order_text_category"
                            value={form.category_kind}
                            onChange={e =>
                                setForm({ ...form, category_kind: e.target.value as CustomOrderCategoryKind })
                            }
                            className="bg-surface-dark border border-surface-border rounded-lg px-3 py-2 text-sm text-white focus:border-primary outline-none"
                        >
                            {CUSTOM_ORDER_CATEGORY_OPTIONS.map(opt => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex flex-col gap-1">
                        <label htmlFor="order_text_valid_from" className="text-xs text-slate-400 font-bold uppercase">
                            Vigência a partir de (Opcional)
                        </label>
                        <input
                            id="order_text_valid_from"
                            type="date"
                            value={form.valid_from}
                            onChange={e => setForm({ ...form, valid_from: e.target.value })}
                            className="bg-surface-dark border border-surface-border rounded-lg px-3 py-2 text-sm text-white focus:border-primary outline-none"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                    <div className="flex flex-col gap-1 md:col-span-2">
                        <label htmlFor="order_text_notes" className="text-xs text-slate-400 font-bold uppercase">
                            Referência da Portaria / Resolução (Opcional)
                        </label>
                        <input
                            id="order_text_notes"
                            type="text"
                            value={form.notes}
                            onChange={e => setForm({ ...form, notes: e.target.value })}
                            placeholder="Ex: Portaria/SEDUC nº 7.258/2026 ou Portaria/SEDUC nº 4.976/2026"
                            className="bg-surface-dark border border-surface-border rounded-lg px-3 py-2 text-sm text-white focus:border-primary outline-none"
                        />
                    </div>

                    <button
                        type="button"
                        onClick={handleLoadDefaultText}
                        className="h-[38px] px-4 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-bold flex items-center justify-center gap-2 transition-all"
                    >
                        <span className="material-symbols-outlined text-[16px]">auto_fix_high</span>
                        Carregar texto padrão do sistema
                    </button>
                </div>

                <div className="flex flex-col gap-1">
                    <label htmlFor="order_text_body" className="text-xs text-slate-400 font-bold uppercase">
                        Texto Integral de Autorização *
                    </label>
                    <textarea
                        id="order_text_body"
                        rows={4}
                        value={form.text}
                        onChange={e => setForm({ ...form, text: e.target.value })}
                        placeholder="Autorizo o fornecimento dos bens e/ou materiais discriminados na planilha abaixo..."
                        className="bg-surface-dark border border-surface-border rounded-lg px-3 py-2.5 text-sm text-white focus:border-primary outline-none leading-relaxed resize-y"
                    />
                    <span className="text-[11px] text-slate-500">
                        Informe o parágrafo completo exatamente como deverá ser impresso na Ordem de Compra ou Ordem de Serviço (processos históricos concluídos/travados não são alterados).
                    </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-white/5 pt-4">
                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={form.active}
                            onChange={e => setForm({ ...form, active: e.target.checked })}
                            className="rounded border-surface-border bg-surface-dark text-primary focus:ring-primary"
                        />
                        <span className="text-xs font-bold text-slate-300 uppercase">
                            Texto ativo para novas emissões
                        </span>
                    </label>

                    <div className="flex justify-end gap-3">
                        {editingId && (
                            <button
                                type="button"
                                onClick={resetForm}
                                className="bg-surface-dark border border-surface-border text-white px-5 py-2 rounded-lg font-bold text-sm transition-all hover:bg-white/5"
                            >
                                Cancelar
                            </button>
                        )}
                        <button
                            type="button"
                            disabled={saving}
                            onClick={handleSave}
                            className="bg-primary hover:bg-primary-hover disabled:opacity-50 text-white px-7 py-2 rounded-lg font-bold text-sm shadow-lg transition-all active:scale-95 flex items-center gap-2"
                        >
                            <span className="material-symbols-outlined text-[18px]">save</span>
                            {saving ? 'Salvando...' : editingId ? 'Salvar Alterações' : 'Cadastrar Texto'}
                        </button>
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="flex flex-col md:flex-row gap-3">
                <input
                    aria-label="Buscar texto cadastrado"
                    type="text"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder="Buscar por programa, rubrica, portaria ou texto..."
                    className="flex-1 bg-[#111a22] border border-surface-border rounded-lg px-3 py-2 text-sm text-white focus:border-primary outline-none"
                />
                <select
                    aria-label="Filtrar textos por programa"
                    value={filterProgram}
                    onChange={e => setFilterProgram(e.target.value)}
                    className="w-full md:w-56 bg-[#111a22] border border-surface-border rounded-lg px-3 py-2 text-sm text-white focus:border-primary outline-none"
                >
                    <option value="">Todos os Programas</option>
                    {programs.map(p => (
                        <option key={p.id} value={p.id}>
                            {p.name}
                        </option>
                    ))}
                </select>
                <select
                    aria-label="Filtrar textos por categoria"
                    value={filterCategory}
                    onChange={e => setFilterCategory(e.target.value)}
                    className="w-full md:w-56 bg-[#111a22] border border-surface-border rounded-lg px-3 py-2 text-sm text-white focus:border-primary outline-none"
                >
                    <option value="">Todas as Categorias</option>
                    {CUSTOM_ORDER_CATEGORY_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>
                            {opt.label}
                        </option>
                    ))}
                </select>
            </div>

            {/* Rules List */}
            <div className="flex flex-col gap-3">
                {filteredRules.length === 0 ? (
                    <div className="bg-[#111a22] border border-dashed border-surface-border rounded-2xl p-8 text-center flex flex-col items-center gap-2">
                        <span className="material-symbols-outlined text-3xl text-slate-600">gavel</span>
                        <p className="text-sm font-bold text-slate-300">
                            {rules.length === 0
                                ? 'Nenhum texto personalizado cadastrado ainda'
                                : 'Nenhum texto encontrado com os filtros aplicados'}
                        </p>
                        <p className="text-xs text-slate-500 max-w-md">
                            Enquanto não houver texto personalizado para um programa/rubrica, o sistema aplica automaticamente os 17 textos normativos oficiais integrados ao BRN Suite.
                        </p>
                    </div>
                ) : (
                    filteredRules.map(rule => {
                        const programLabel =
                            programs.find(p => p.id === rule.program_id)?.name || rule.program_name || 'Programa';
                        const rubricLabel =
                            (rule.rubric_id && rubrics.find(r => r.id === rule.rubric_id)?.name) ||
                            rule.rubric_name ||
                            'Todas as rubricas do programa';
                        const isActive = rule.active !== false;

                        return (
                            <div
                                key={rule.id}
                                className={`bg-[#111a22] border rounded-2xl p-5 flex flex-col gap-3 transition-all ${
                                    isActive ? 'border-surface-border' : 'border-white/5 opacity-60'
                                }`}
                            >
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="px-2.5 py-1 rounded-lg bg-primary/15 text-primary border border-primary/25 text-[11px] font-black uppercase">
                                            {programLabel}
                                        </span>
                                        <span className="px-2.5 py-1 rounded-lg bg-white/5 text-slate-300 border border-white/10 text-[11px] font-bold">
                                            {rubricLabel}
                                        </span>
                                        <span className="px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20 text-[11px] font-bold">
                                            {CATEGORY_LABEL_MAP[rule.category_kind]}
                                        </span>
                                        {rule.valid_from && (
                                            <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[11px] font-bold">
                                                Vigência ≥ {formatIsoDatePtBr(rule.valid_from)}
                                            </span>
                                        )}
                                        <span
                                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                                isActive
                                                    ? 'bg-emerald-500/15 text-emerald-400'
                                                    : 'bg-slate-700/60 text-slate-400'
                                            }`}
                                        >
                                            {isActive ? 'Ativo' : 'Inativo'}
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => handleToggleActive(rule)}
                                            title={isActive ? 'Desativar texto' : 'Ativar texto'}
                                            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-all"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">
                                                {isActive ? 'toggle_on' : 'toggle_off'}
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleEdit(rule)}
                                            title="Editar texto"
                                            className="p-2 rounded-lg bg-primary/15 hover:bg-primary text-primary hover:text-white transition-all"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">edit</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(rule)}
                                            title="Excluir texto"
                                            className="p-2 rounded-lg bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white transition-all"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">delete</span>
                                        </button>
                                    </div>
                                </div>

                                {rule.notes && (
                                    <div className="text-[11px] font-bold text-amber-300/90 flex items-center gap-1.5">
                                        <span className="material-symbols-outlined text-[14px]">menu_book</span>
                                        {rule.notes}
                                    </div>
                                )}

                                <p className="text-xs text-slate-200 leading-relaxed bg-black/30 border border-white/5 rounded-xl p-3.5">
                                    {rule.text}
                                </p>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
};

export default OrderTextsSection;
