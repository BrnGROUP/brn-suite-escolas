import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabaseClient';
import { useToast } from '../../context/ToastContext';

export interface ClosureDocGlobalConfig {
    secretary_salutation: string;
    secretary_name: string;
    secretary_title: string;
    secretary_city: string;
    seduc_address: string;
    seduc_website: string;
}

export const DEFAULT_CLOSURE_DOC_CONFIG: ClosureDocGlobalConfig = {
    secretary_salutation: 'Exma. Sra.',
    secretary_name: 'ROSEANE FERREIRA VASCONCELOS',
    secretary_title: 'Secretária de Estado da Educação de Alagoas',
    secretary_city: 'Maceió – AL.',
    seduc_address: 'Avenida Fernandes Lima, s/n, CEPA - Bairro Farol, Maceió/AL, CEP 57055-055',
    seduc_website: 'www.educacao.al.gov.br',
};

export const resolveSecretaryVocative = (config: Pick<ClosureDocGlobalConfig, 'secretary_salutation' | 'secretary_title'>): string => {
    const sal = (config.secretary_salutation || '').trim().toLowerCase();
    const title = (config.secretary_title || '').trim().toLowerCase();
    if (sal.includes('exma') || sal.includes('sra') || title.includes('secretária')) {
        return 'Senhora Secretária,';
    }
    if (sal.includes('exmo') || sal.includes('sr.') || sal === 'sr' || title.includes('secretário')) {
        return 'Senhor Secretário,';
    }
    return 'Senhor(a) Secretário(a),';
};

interface ClosureDocConfigSectionProps {
    compact?: boolean;
    onSaved?: (config: ClosureDocGlobalConfig) => void;
}

const ClosureDocConfigSection: React.FC<ClosureDocConfigSectionProps> = ({ compact = false, onSaved }) => {
    const { addToast } = useToast();
    const queryClient = useQueryClient();
    const [config, setConfig] = useState<ClosureDocGlobalConfig>(DEFAULT_CLOSURE_DOC_CONFIG);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            try {
                const { data } = await supabase
                    .from('system_settings')
                    .select('value')
                    .eq('key', 'closure_doc_config')
                    .maybeSingle();
                if (data?.value && typeof data.value === 'object') {
                    setConfig({ ...DEFAULT_CLOSURE_DOC_CONFIG, ...(data.value as any) });
                }
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    const handleSave = async () => {
        setSaving(true);
        try {
            const cleaned: ClosureDocGlobalConfig = {
                secretary_salutation: config.secretary_salutation.trim() || DEFAULT_CLOSURE_DOC_CONFIG.secretary_salutation,
                secretary_name: config.secretary_name.trim().toUpperCase(),
                secretary_title: config.secretary_title.trim() || DEFAULT_CLOSURE_DOC_CONFIG.secretary_title,
                secretary_city: config.secretary_city.trim() || DEFAULT_CLOSURE_DOC_CONFIG.secretary_city,
                seduc_address: config.seduc_address.trim() || DEFAULT_CLOSURE_DOC_CONFIG.seduc_address,
                seduc_website: config.seduc_website.trim() || DEFAULT_CLOSURE_DOC_CONFIG.seduc_website,
            };

            const { error } = await supabase
                .from('system_settings')
                .upsert(
                    {
                        key: 'closure_doc_config',
                        value: cleaned,
                        updated_at: new Date().toISOString(),
                    },
                    { onConflict: 'key' }
                );
            if (error) throw error;
            setConfig(cleaned);
            await queryClient.invalidateQueries({ queryKey: ['closure_aux'] });
            addToast('Dados do(a) Secretário(a) e SEDUC atualizados com sucesso!', 'success');
            onSaved?.(cleaned);
        } catch (err: any) {
            addToast(`Erro ao salvar configurações: ${err.message}`, 'error');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <div className="py-12 text-center text-slate-500 text-xs">Carregando configurações institucionais...</div>;
    }

    return (
        <div className="flex flex-col gap-5">
            {!compact && (
                <div>
                    <h2 className="text-xl font-black text-white tracking-tight">Dados Institucionais — Documentos do Fechamento</h2>
                    <p className="text-xs text-slate-400 mt-1">
                        Defina o destinatário oficial do Memorando (Secretário(a) de Educação) e o cabeçalho da SEDUC/AL usados na geração de documentos do Fechamento Semestral.
                    </p>
                </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Atalho de Gênero:</span>
                <button
                    type="button"
                    onClick={() =>
                        setConfig((prev) => ({
                            ...prev,
                            secretary_salutation: 'Exma. Sra.',
                            secretary_title: 'Secretária de Estado da Educação de Alagoas',
                        }))
                    }
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                        config.secretary_salutation.toLowerCase().includes('exma')
                            ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                >
                    Exma. Sra. (Secretária)
                </button>
                <button
                    type="button"
                    onClick={() =>
                        setConfig((prev) => ({
                            ...prev,
                            secretary_salutation: 'Exmo. Sr.',
                            secretary_title: 'Secretário de Estado da Educação de Alagoas',
                        }))
                    }
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                        config.secretary_salutation.toLowerCase().includes('exmo')
                            ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                >
                    Exmo. Sr. (Secretário)
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Pronome de Tratamento</label>
                    <input
                        type="text"
                        value={config.secretary_salutation}
                        onChange={(e) => setConfig((prev) => ({ ...prev, secretary_salutation: e.target.value }))}
                        placeholder="Exma. Sra."
                        className="bg-[#111a22] border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-primary"
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Nome do(a) Secretário(a) de Educação</label>
                    <input
                        type="text"
                        value={config.secretary_name}
                        onChange={(e) => setConfig((prev) => ({ ...prev, secretary_name: e.target.value.toUpperCase() }))}
                        placeholder="ROSEANE FERREIRA VASCONCELOS"
                        className="bg-[#111a22] border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-primary"
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Cargo Oficial</label>
                    <input
                        type="text"
                        value={config.secretary_title}
                        onChange={(e) => setConfig((prev) => ({ ...prev, secretary_title: e.target.value }))}
                        placeholder="Secretária de Estado da Educação de Alagoas"
                        className="bg-[#111a22] border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-primary"
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Cidade / UF (Destinatário)</label>
                    <input
                        type="text"
                        value={config.secretary_city}
                        onChange={(e) => setConfig((prev) => ({ ...prev, secretary_city: e.target.value }))}
                        placeholder="Maceió – AL."
                        className="bg-[#111a22] border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-primary"
                    />
                </div>

                <div className="md:col-span-2 flex flex-col gap-1.5">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Endereço SEDUC (Cabeçalho Demonstrativo Sintético)</label>
                    <input
                        type="text"
                        value={config.seduc_address}
                        onChange={(e) => setConfig((prev) => ({ ...prev, seduc_address: e.target.value }))}
                        className="bg-[#111a22] border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-primary"
                    />
                </div>

                <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Site Institucional</label>
                    <input
                        type="text"
                        value={config.seduc_website}
                        onChange={(e) => setConfig((prev) => ({ ...prev, seduc_website: e.target.value }))}
                        className="bg-[#111a22] border border-white/10 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-primary"
                    />
                </div>
            </div>

            {/* Live Memorando Preview */}
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">
                    Pré-visualização no Memorando
                </span>
                <div className="text-xs text-slate-200 leading-relaxed font-sans">
                    <div className="text-slate-400 mb-2">
                        Saudação inicial: <strong className="text-white">{resolveSecretaryVocative(config)}</strong>
                    </div>
                    <div>{config.secretary_salutation || '—'}</div>
                    <div className="font-bold text-white">{config.secretary_name || '—'}</div>
                    <div>{config.secretary_title || '—'}</div>
                    <div>{config.secretary_city || '—'}</div>
                </div>
            </div>

            <div className="flex justify-end pt-1">
                <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="px-6 py-3 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-black uppercase tracking-widest transition-all disabled:opacity-50 inline-flex items-center gap-2"
                >
                    <span className="material-symbols-outlined text-base">{saving ? 'sync' : 'save'}</span>
                    {saving ? 'Salvando...' : 'Salvar Dados Institucionais'}
                </button>
            </div>
        </div>
    );
};

export default ClosureDocConfigSection;
