/**
 * Formats a string to CNPJ pattern: 00.000.000/0000-00
 */
export const formatCNPJ = (value: string): string => {
  const cleanValue = value.replace(/\D/g, '').slice(0, 14);
  return cleanValue
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d{1,2})/, '$1-$2')
    .replace(/(-\d{2})\d+?$/, '$1')
    .slice(0, 18);
};

/**
 * Formats a string to Brazilian Phone pattern: (00) 0000-0000 or (00) 9 0000-0000.
 * Safely strips optional +55 country code when pasting.
 */
export const formatPhone = (value: string): string => {
  let cleanValue = value.replace(/\D/g, '');
  if ((cleanValue.length === 12 || cleanValue.length === 13) && cleanValue.startsWith('55')) {
    cleanValue = cleanValue.slice(2);
  }
  cleanValue = cleanValue.slice(0, 11);

  if (cleanValue.length <= 10) {
    return cleanValue
      .replace(/(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4})(\d)/, '$1-$2')
      .slice(0, 14);
  }
  return cleanValue
    .replace(/(\d{2})(\d)/, '($1) $2')
    .replace(/(\d{1})(\d{4})(\d)/, '$1 $2-$3')
    .slice(0, 16);
};

/**
 * Formats a string strictly to CPF pattern: 000.000.000-00
 */
export const formatCPF = (value: string): string => {
  const cleanValue = value.replace(/\D/g, '').slice(0, 11);
  return cleanValue
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
    .slice(0, 14);
};

/**
 * Formats a string to CPF (000.000.000-00) or CNPJ (00.000.000/0000-00) based on clean character count.
 */
export const formatCPFCNPJ = (value: string): string => {
  const cleanValue = value.replace(/\D/g, '').slice(0, 14);
  if (cleanValue.length <= 11) {
    return formatCPF(cleanValue);
  }
  return cleanValue
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d{1,2})/, '$1-$2')
    .slice(0, 18);
};

/**
 * Formats a string to Brazilian CEP pattern with dot and dash: 00.000-000
 */
export const formatCEP = (value: string): string => {
  const clean = value.replace(/\D/g, '').slice(0, 8);
  if (clean.length <= 2) return clean;
  if (clean.length <= 5) return `${clean.slice(0, 2)}.${clean.slice(2)}`;
  return `${clean.slice(0, 2)}.${clean.slice(2, 5)}-${clean.slice(5)}`;
};

/**
 * Formats a Brazilian RG number with dots/dash while preserving an optional issuing agency (e.g. "2.088.352 - SSP/AL").
 */
export const formatRG = (value: string): string => {
  if (!value) return '';

  const formatNumericRG = (digits: string, checkDigit?: string): string => {
    const clean = digits.slice(0, 13);
    if (!clean) return '';
    if (checkDigit) {
      const grouped = clean.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      return `${grouped}-${checkDigit.toUpperCase()}`;
    }
    if (clean.length <= 7) {
      return clean.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    }
    const body = clean.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${body}-${clean.slice(-1)}`;
  };

  const firstLetterIdx = value.search(/[A-Za-zÀ-ÿ]/);

  // Pure numeric input (typing or pasting numbers/dots/dashes)
  if (firstLetterIdx === -1) {
    const digits = value.replace(/\D/g, '');
    if (!digits) return '';
    const formatted = formatNumericRG(digits);
    // Allow trailing space while typing before issuing agency (e.g. "2.088.352 ")
    if (/\s$/.test(value) && !/-\s*$/.test(value)) {
      return `${formatted} `;
    }
    return formatted;
  }

  let numberPart = value.slice(0, firstLetterIdx);
  let rest = value.slice(firstLetterIdx);

  let digits = numberPart.replace(/\D/g, '');
  let checkDigit = '';

  // Handle single check digit 'X' right after 7-8 digits (e.g. "12345678X" or "12.345.678-X SSP/SP")
  if (digits.length >= 7 && digits.length <= 8 && /^[xX](?=\s|-|$)/.test(rest)) {
    checkDigit = 'X';
    rest = rest.slice(1);
  }

  const agency = rest
    .replace(/^[\s\-]+/, '')
    .replace(/[^A-Za-zÀ-ÿ0-9/\-\s]/g, '')
    .replace(/\s+/g, ' ')
    .toUpperCase()
    .slice(0, 20);

  if (!digits) {
    return agency;
  }

  const formattedNumber = formatNumericRG(digits, checkDigit || undefined);
  if (!agency) {
    return /\s$/.test(rest) ? `${formattedNumber} ` : formattedNumber;
  }

  return `${formattedNumber} - ${agency}`;
};
