import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BRAZIL_STATES } from '../../hooks/useSettings';
import { formatCEP, formatCPF, formatCPFCNPJ, formatPhone, formatRG } from '../../lib/formatUtils';
import { fetchAddressByCEP, fetchCEPByCity, findMatchingCity } from '../../lib/cepService';

interface SuppliersSectionProps {
    suppliers: any[];
    newSupplier: any;
    setNewSupplier: React.Dispatch<React.SetStateAction<any>>;
    editingSupplierId: string | null;
    setEditingSupplierId: (id: string | null) => void;
    onSave: () => void;
    onEdit: (s: any) => void;
    onDelete: (id: string) => void;
    onStampUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    isUploadingStamp: boolean;
    cities: string[];
    loadingCities: boolean;
    fetchCities: (uf: string) => Promise<string[]> | void;
}

const SuppliersSection: React.FC<SuppliersSectionProps> = ({
    suppliers, newSupplier, setNewSupplier, editingSupplierId, setEditingSupplierId,
    onSave, onEdit, onDelete, onStampUpload, isUploadingStamp,
    cities, loadingCities, fetchCities
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [isFetchingCep, setIsFetchingCep] = useState(false);
    const [cepError, setCepError] = useState<string | null>(null);
    const lookupRequestIdRef = useRef(0);

    useEffect(() => {
        if (newSupplier.uf) {
            fetchCities(newSupplier.uf);
        }
    }, [newSupplier.uf]);

    const cityOptions = useMemo(() => {
        if (!newSupplier.city) return cities;
        const matched = findMatchingCity(newSupplier.city, cities);
        if (cities.includes(matched)) return cities;
        return [newSupplier.city, ...cities];
    }, [cities, newSupplier.city]);

    const selectedCityValue = useMemo(() => {
        if (!newSupplier.city) return '';
        return findMatchingCity(newSupplier.city, cityOptions);
    }, [cityOptions, newSupplier.city]);

    const lookupCep = async (cleanCep: string) => {
        if (cleanCep.length !== 8) return;

        const reqId = ++lookupRequestIdRef.current;
        setIsFetchingCep(true);
        setCepError(null);
        try {
            const result = await fetchAddressByCEP(cleanCep);
            if (lookupRequestIdRef.current !== reqId) return;
            if (!result) {
                setCepError('CEP não encontrado');
                return;
            }

            setNewSupplier((prev: any) => ({
                ...prev,
                cep: result.cep,
                uf: result.uf,
                city: result.city,
                address: prev.address?.trim() ? prev.address : result.address,
            }));

            const loadedCities = await fetchCities(result.uf);
            if (Array.isArray(loadedCities) && loadedCities.length > 0 && lookupRequestIdRef.current === reqId) {
                const matchedCity = findMatchingCity(result.city, loadedCities);
                setNewSupplier((prev: any) =>
                    prev.uf === result.uf ? { ...prev, city: matchedCity } : prev
                );
            }
        } finally {
            if (lookupRequestIdRef.current === reqId) {
                setIsFetchingCep(false);
            }
        }
    };

    const handleCepChange = async (rawValue: string) => {
        const formatted = formatCEP(rawValue);
        const cleanCep = formatted.replace(/\D/g, '');
        setCepError(null);
        setNewSupplier((prev: any) => ({ ...prev, cep: formatted }));

        if (cleanCep.length !== 8) return;
        await lookupCep(cleanCep);
    };

    const handleCepBlur = async () => {
        const cleanCep = (newSupplier.cep || '').replace(/\D/g, '');
        if (cleanCep.length === 8 && (!newSupplier.uf || !newSupplier.city) && !isFetchingCep) {
            await lookupCep(cleanCep);
        }
    };

    const handleUfChange = (uf: string) => {
        lookupRequestIdRef.current++;
        setIsFetchingCep(false);
        setCepError(null);
        setNewSupplier((prev: any) => ({ ...prev, uf, city: '' }));
    };

    const handleCityChange = async (city: string) => {
        const currentUf = newSupplier.uf;
        setNewSupplier((prev: any) => ({ ...prev, city }));

        if (!currentUf || !city) return;

        const reqId = ++lookupRequestIdRef.current;
        setIsFetchingCep(true);
        try {
            const foundCep = await fetchCEPByCity(currentUf, city);
            if (!foundCep || lookupRequestIdRef.current !== reqId) return;

            setNewSupplier((prev: any) =>
                prev.uf === currentUf && prev.city === city ? { ...prev, cep: foundCep } : prev
            );
        } finally {
            if (lookupRequestIdRef.current === reqId) {
                setIsFetchingCep(false);
            }
        }
    };

    const filteredSuppliers = suppliers.filter(s => {
        const term = searchTerm.toLowerCase();
        return (
            (s.name && s.name.toLowerCase().includes(term)) ||
            (s.cnpj && s.cnpj.toLowerCase().includes(term)) ||
            (s.email && s.email.toLowerCase().includes(term)) ||
            (s.city && s.city.toLowerCase().includes(term)) ||
            (s.uf && s.uf.toLowerCase().includes(term))
        );
    });

    return (
        <div className="flex flex-col gap-6 animate-in fade-in">
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between border-b border-surface-border pb-2">
                    <h3 className="text-lg font-bold text-white uppercase tracking-wider">
                        {editingSupplierId ? 'Editar Fornecedor' : 'Gestão de Fornecedores'}
                    </h3>
                    {editingSupplierId && (
                        <button
                            onClick={() => { setEditingSupplierId(null); setNewSupplier({ name: '', cnpj: '', email: '', phone: '', cep: '', address: '', city: '', uf: '', stamp_url: '', rep_name: '', rep_cpf: '', rep_rg: '', rep_address: '' }); }}
                            className="text-xs text-primary hover:underline"
                        >
                            Cancelar Edição
                        </button>
                    )}
                </div>

                <div className="bg-[#111a22] p-6 rounded-xl border border-surface-border flex flex-col gap-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="flex flex-col gap-1 lg:col-span-2">
                            <label htmlFor="sup_name" className="text-xs text-slate-400">Nome / Razão Social</label>
                            <input
                                id="sup_name"
                                type="text"
                                value={newSupplier.name}
                                onChange={e => setNewSupplier({ ...newSupplier, name: e.target.value })}
                                placeholder="Nome da empresa"
                                className="bg-surface-dark border border-surface-border rounded px-3 py-2 text-sm text-white focus:border-primary outline-none"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="sup_doc" className="text-xs text-slate-400">CPF / CNPJ</label>
                            <input
                                id="sup_doc"
                                type="text"
                                value={newSupplier.cnpj}
                                onChange={e => setNewSupplier((prev: any) => ({ ...prev, cnpj: formatCPFCNPJ(e.target.value) }))}
                                placeholder="000.000.000-00 ou 00.000.000/0000-00"
                                className="bg-surface-dark border border-surface-border rounded px-3 py-2 text-sm text-white focus:border-primary outline-none"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="sup_email" className="text-xs text-slate-400">E-mail</label>
                            <input
                                id="sup_email"
                                type="email"
                                value={newSupplier.email}
                                onChange={e => setNewSupplier({ ...newSupplier, email: e.target.value })}
                                placeholder="contato@empresa.com"
                                className="bg-surface-dark border border-surface-border rounded px-3 py-2 text-sm text-white focus:border-primary outline-none"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-center border border-surface-border p-4 rounded-lg bg-surface-dark/50">
                        <div className="flex flex-col gap-1 items-center">
                            <div className="relative group w-20 h-20">
                                {newSupplier.stamp_url ? (
                                    <img src={newSupplier.stamp_url} alt="Previsualização do carimbo" className="w-full h-full object-contain bg-white rounded border border-slate-700 p-1" />
                                ) : (
                                    <div className="w-full h-full rounded bg-slate-800 flex items-center justify-center border border-slate-700 border-dashed">
                                        <span className="material-symbols-outlined text-2xl text-slate-600">stamp</span>
                                    </div>
                                )}
                                <input type="file" onChange={onStampUpload} className="hidden" id="stamp-input" accept="image/*" />
                                <label htmlFor="stamp-input" className="absolute inset-0 cursor-pointer flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded text-white font-bold text-[8px] uppercase text-center p-1">Anexar Carimbo</label>
                                {isUploadingStamp && <div className="absolute inset-0 bg-black/60 flex items-center justify-center rounded"><span className="material-symbols-outlined animate-spin text-white text-sm">sync</span></div>}
                            </div>
                            <span className="text-[9px] text-slate-500 font-bold uppercase">Carimbo da Empresa</span>
                        </div>
                        <div className="lg:col-span-3 text-xs text-slate-400">
                            <p className="font-bold text-slate-300 mb-1 flex items-center gap-1">
                                <span className="material-symbols-outlined text-sm">info</span>
                                Dica de Uso
                            </p>
                            <p>O carimbo da empresa será inserido automaticamente em recibos e planilhas de cotação. Para melhores resultados, utilize uma imagem com fundo transparente (PNG) ou fundo branco limpo.</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="flex flex-col gap-1">
                            <label htmlFor="sup_cep" className="text-xs text-slate-400">
                                CEP{' '}
                                {isFetchingCep && <span className="text-[10px] text-primary animate-pulse font-bold">(Buscando...)</span>}
                                {!isFetchingCep && cepError && <span className="text-[10px] text-amber-400 font-bold">({cepError})</span>}
                            </label>
                            <input
                                id="sup_cep"
                                type="text"
                                value={newSupplier.cep}
                                onChange={e => handleCepChange(e.target.value)}
                                onBlur={handleCepBlur}
                                placeholder="00.000-000"
                                className="bg-surface-dark border border-surface-border rounded px-3 py-2 text-sm text-white focus:border-primary outline-none"
                            />
                        </div>
                        <div className="flex flex-col gap-1 lg:col-span-2">
                            <label htmlFor="sup_addr" className="text-xs text-slate-400">Endereço</label>
                            <input
                                id="sup_addr"
                                type="text"
                                value={newSupplier.address}
                                onChange={e => setNewSupplier((prev: any) => ({ ...prev, address: e.target.value }))}
                                placeholder="Rua, número, bairro..."
                                className="bg-surface-dark border border-surface-border rounded px-3 py-2 text-sm text-white focus:border-primary outline-none"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label htmlFor="sup_tel" className="text-xs text-slate-400">Telefone</label>
                            <input
                                id="sup_tel"
                                type="text"
                                value={newSupplier.phone}
                                onChange={e => setNewSupplier((prev: any) => ({ ...prev, phone: formatPhone(e.target.value) }))}
                                placeholder="(00) 0 0000-0000"
                                className="bg-surface-dark border border-surface-border rounded px-3 py-2 text-sm text-white focus:border-primary outline-none"
                            />
                        </div>
                    </div>

                    {/* Legal Representative Section */}
                    <div className="border border-primary/20 bg-primary/5 p-4 rounded-lg flex flex-col gap-3">
                        <p className="text-[10px] font-black text-primary uppercase tracking-widest flex items-center gap-1">
                            <span className="material-symbols-outlined text-sm">assignment_ind</span>
                            Representante Legal (para Contratos)
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className="flex flex-col gap-1 lg:col-span-2">
                                <label htmlFor="rep_name" className="text-[10px] text-slate-500 font-bold uppercase">Nome Completo</label>
                                <input id="rep_name" type="text" value={newSupplier.rep_name || ''} onChange={e => setNewSupplier((prev: any) => ({ ...prev, rep_name: e.target.value.toUpperCase() }))} className="bg-surface-dark border border-surface-border rounded px-3 py-2 text-sm text-white focus:border-primary outline-none" placeholder="REPRESENTANTE LEGAL" />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label htmlFor="rep_cpf" className="text-[10px] text-slate-500 font-bold uppercase">CPF</label>
                                <input id="rep_cpf" type="text" value={newSupplier.rep_cpf || ''} onChange={e => setNewSupplier((prev: any) => ({ ...prev, rep_cpf: formatCPF(e.target.value) }))} className="bg-surface-dark border border-surface-border rounded px-3 py-2 text-sm text-white focus:border-primary outline-none" placeholder="000.000.000-00" />
                            </div>
                            <div className="flex flex-col gap-1">
                                <label htmlFor="rep_rg" className="text-[10px] text-slate-500 font-bold uppercase">RG</label>
                                <input id="rep_rg" type="text" value={newSupplier.rep_rg || ''} onChange={e => setNewSupplier((prev: any) => ({ ...prev, rep_rg: formatRG(e.target.value) }))} className="bg-surface-dark border border-surface-border rounded px-3 py-2 text-sm text-white focus:border-primary outline-none" placeholder="0.000.000 - SSP/AL" />
                            </div>
                            <div className="flex flex-col gap-1 lg:col-span-4">
                                <label htmlFor="rep_addr" className="text-[10px] text-slate-500 font-bold uppercase">Endereço do Representante</label>
                                <input id="rep_addr" type="text" value={newSupplier.rep_address || ''} onChange={e => setNewSupplier((prev: any) => ({ ...prev, rep_address: e.target.value.toUpperCase() }))} className="bg-surface-dark border border-surface-border rounded px-3 py-2 text-sm text-white focus:border-primary outline-none" placeholder="ENDEREÇO COMPLETO" />
                            </div>
                        </div>
                    </div>


                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="flex flex-col gap-1">
                            <label htmlFor="sup_uf" className="text-xs text-slate-400">UF</label>
                            <select
                                title="Selecione o Estado"
                                aria-label="Selecione o Estado"
                                id="sup_uf"
                                value={newSupplier.uf}
                                onChange={e => handleUfChange(e.target.value)}
                                className="bg-surface-dark border border-surface-border rounded px-3 py-2 text-sm text-white focus:border-primary outline-none"
                            >
                                <option value="">Selecione o Estado...</option>
                                {BRAZIL_STATES.map(state => (
                                    <option key={state.uf} value={state.uf}>{state.name} ({state.uf})</option>
                                ))}
                            </select>
                        </div>
                        <div className="flex flex-col gap-1 md:col-span-2">
                            <label htmlFor="sup_city" className="text-xs text-slate-400">Cidade {loadingCities && <span className="text-[10px] text-primary animate-pulse font-bold">(Carregando...)</span>}</label>
                            <select
                                title="Selecione a Cidade"
                                aria-label="Selecione a Cidade"
                                id="sup_city"
                                value={selectedCityValue}
                                onChange={e => handleCityChange(e.target.value)}
                                className="bg-surface-dark border border-surface-border rounded px-3 py-2 text-sm text-white focus:border-primary outline-none"
                                disabled={!newSupplier.uf || loadingCities}
                            >
                                <option value="">{newSupplier.uf ? 'Selecione a Cidade...' : 'Selecione primeiro o UF'}</option>
                                {cityOptions.map(city => (
                                    <option key={city} value={city}>{city}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="flex justify-end gap-3">
                        {editingSupplierId && (
                            <button onClick={() => { setEditingSupplierId(null); setNewSupplier({ name: '', cnpj: '', email: '', phone: '', cep: '', address: '', city: '', uf: '', stamp_url: '', rep_name: '', rep_cpf: '', rep_rg: '', rep_address: '' }); }} className="bg-surface-dark border border-surface-border text-white px-6 py-2 rounded font-bold text-sm shadow-lg transition-all">
                                Cancelar
                            </button>
                        )}
                        <button onClick={onSave} className="bg-primary hover:bg-primary-hover text-white px-6 py-2 rounded font-bold text-sm shadow-lg transition-all">
                            {editingSupplierId ? 'Salvar Alterações' : 'Adicionar Fornecedor'}
                        </button>
                    </div>
                </div>

                <div className="flex flex-col gap-4 mt-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-surface-border pb-3 gap-3">
                        <h4 className="text-sm font-bold text-slate-300 uppercase tracking-wider">Fornecedores Cadastrados</h4>
                        <div className="relative w-full sm:w-80">
                            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-[18px]">search</span>
                            <input
                                type="text"
                                placeholder="Buscar por nome, documento, e-mail ou cidade..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full bg-surface-dark border border-surface-border rounded-lg pl-10 pr-4 py-2 text-xs text-white focus:border-primary outline-none transition-colors"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3">
                        {filteredSuppliers.map(s => (
                        <div key={s.id} className="flex flex-col md:flex-row md:items-center p-4 bg-surface-dark border border-surface-border rounded-xl hover:border-slate-500 transition-colors group">
                            <div className="w-10 h-10 rounded bg-white/5 border border-white/10 flex items-center justify-center mr-4 overflow-hidden">
                                {s.stamp_url ? (
                                    <img src={s.stamp_url} alt="Stamp" className="w-full h-full object-contain p-1" />
                                ) : (
                                    <span className="material-symbols-outlined text-slate-700 text-xl">stamp</span>
                                )}
                            </div>
                            <div className="flex-1 flex flex-col">
                                <span className="font-bold text-white text-sm">{s.name}</span>
                                <span className="text-[10px] text-slate-500 font-mono tracking-wider">{s.cnpj || 'Documento não informado'}</span>
                            </div>
                            <div className="flex items-center gap-6 mt-3 md:mt-0">
                                <div className="flex flex-col text-right">
                                    <span className="text-[10px] text-slate-500 uppercase font-bold">Localização</span>
                                    <span className="text-xs text-white">{s.city ? `${s.city} - ${s.uf}` : '-'}</span>
                                </div>
                                <div className="flex gap-2">
                                    <button onClick={() => onEdit(s)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-primary/10 text-slate-500 hover:text-primary transition-colors" title="Editar">
                                        <span className="material-symbols-outlined text-[18px]">edit</span>
                                    </button>
                                    <button onClick={() => onDelete(s.id)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-red-500/10 text-slate-500 hover:text-red-500 transition-colors" title="Excluir">
                                        <span className="material-symbols-outlined text-[18px]">delete</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                    {suppliers.length === 0 ? (
                        <div className="text-center py-10 text-slate-600 bg-[#111a22]/50 border border-dashed border-slate-800 rounded-xl">
                            Nenhum fornecedor cadastrado.
                        </div>
                    ) : filteredSuppliers.length === 0 ? (
                        <div className="text-center py-10 text-slate-500 bg-[#111a22]/50 border border-dashed border-slate-800 rounded-xl">
                            Nenhum fornecedor encontrado para a busca "{searchTerm}".
                        </div>
                    ) : null}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SuppliersSection;
