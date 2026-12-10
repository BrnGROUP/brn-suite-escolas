import { formatCEP } from './formatUtils';

export interface CepLookupResult {
  cep: string;
  uf: string;
  city: string;
  address: string;
}

export const normalizeCityName = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

export const findMatchingCity = (targetCity: string, cities: string[]): string => {
  if (!targetCity) return '';
  const targetNorm = normalizeCityName(targetCity);
  const matched = cities.find((c) => normalizeCityName(c) === targetNorm);
  return matched || targetCity;
};

const fetchWithTimeout = async (url: string, timeoutMs = 5000): Promise<Response> => {
  if (typeof AbortController === 'undefined') {
    return fetch(url);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

export const fetchAddressByCEP = async (rawCep: string): Promise<CepLookupResult | null> => {
  const clean = rawCep.replace(/\D/g, '');
  if (clean.length !== 8) return null;

  try {
    const res = await fetchWithTimeout(`https://viacep.com.br/ws/${clean}/json/`);
    if (res.ok) {
      const data = await res.json();
      if (data && !data.erro && data.uf && data.localidade) {
        const address = [data.logradouro, data.bairro].filter(Boolean).join(', ');
        return {
          cep: formatCEP(data.cep || clean),
          uf: String(data.uf).toUpperCase(),
          city: String(data.localidade),
          address,
        };
      }
    }
  } catch {
    // Fall through to BrasilAPI
  }

  try {
    const res = await fetchWithTimeout(`https://brasilapi.com.br/api/cep/v1/${clean}`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.state && data.city) {
        const address = [data.street, data.neighborhood].filter(Boolean).join(', ');
        return {
          cep: formatCEP(data.cep || clean),
          uf: String(data.state).toUpperCase(),
          city: String(data.city),
          address,
        };
      }
    }
  } catch {
    // Ignore network failures
  }

  return null;
};

export const fetchCEPByCity = async (uf: string, city: string): Promise<string | null> => {
  if (!uf || !city) return null;

  const queries = ['Centro', 'Rua'];
  for (const term of queries) {
    try {
      const url = `https://viacep.com.br/ws/${encodeURIComponent(uf)}/${encodeURIComponent(city)}/${term}/json/`;
      const res = await fetchWithTimeout(url);
      if (!res.ok) continue;
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) continue;

      // Prefer general city CEP (ends with 000) when available
      const general = data.find((item: any) => typeof item?.cep === 'string' && item.cep.replace(/\D/g, '').endsWith('000'));
      const chosen = general || data.find((item: any) => typeof item?.cep === 'string' && item.cep.replace(/\D/g, '').length === 8);
      if (chosen?.cep) {
        return formatCEP(chosen.cep);
      }
    } catch {
      // Try next fallback term
    }
  }

  return null;
};
