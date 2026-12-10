import React, { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SuppliersSection from './SuppliersSection';
import * as cepService from '../../lib/cepService';

const SuppliersHarness: React.FC<{ initialAddress?: string }> = ({ initialAddress = '' }) => {
  const [newSupplier, setNewSupplier] = useState({
    name: '',
    cnpj: '',
    email: '',
    phone: '',
    cep: '',
    address: initialAddress,
    city: '',
    uf: '',
    stamp_url: '',
    rep_name: '',
    rep_cpf: '',
    rep_rg: '',
    rep_address: '',
  });
  const [cities, setCities] = useState<string[]>([]);

  const fetchCities = async (uf: string) => {
    const list = uf === 'AL' ? ['Arapiraca', 'Ibateguara', 'Maceió'] : [];
    setCities(list);
    return list;
  };

  return (
    <SuppliersSection
      suppliers={[]}
      newSupplier={newSupplier}
      setNewSupplier={setNewSupplier}
      editingSupplierId={null}
      setEditingSupplierId={vi.fn()}
      onSave={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
      onStampUpload={vi.fn()}
      isUploadingStamp={false}
      cities={cities}
      loadingCities={false}
      fetchCities={fetchCities}
    />
  );
};

describe('SuppliersSection — preenchimento automático de UF e Cidade pelo CEP', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('preenche UF e Cidade automaticamente ao digitar o CEP 57.890-000 mantendo o endereço já informado', async () => {
    vi.spyOn(cepService, 'fetchAddressByCEP').mockResolvedValue({
      cep: '57.890-000',
      uf: 'AL',
      city: 'IBATEGUARA',
      address: '',
    });

    render(<SuppliersHarness initialAddress="RUA DO CAMPO, S/N" />);

    const cepInput = screen.getByLabelText(/CEP/i) as HTMLInputElement;
    fireEvent.change(cepInput, { target: { value: '57890000' } });

    await waitFor(() => {
      const ufSelect = screen.getByLabelText(/Selecione o Estado/i) as HTMLSelectElement;
      const citySelect = screen.getByLabelText(/Selecione a Cidade/i) as HTMLSelectElement;
      expect(ufSelect.value).toBe('AL');
      expect(citySelect.value).toBe('Ibateguara');
    });

    const addressInput = screen.getByLabelText(/^Endereço$/i) as HTMLInputElement;
    expect(addressInput.value).toBe('RUA DO CAMPO, S/N');
  });

  it('exibe aviso discreto quando o CEP não é encontrado', async () => {
    vi.spyOn(cepService, 'fetchAddressByCEP').mockResolvedValue(null);

    render(<SuppliersHarness />);

    const cepInput = screen.getByLabelText(/CEP/i) as HTMLInputElement;
    fireEvent.change(cepInput, { target: { value: '99999999' } });

    await waitFor(() => {
      expect(screen.getByText(/CEP não encontrado/i)).toBeTruthy();
    });
  });
});
