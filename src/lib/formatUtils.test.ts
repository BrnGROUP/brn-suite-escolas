import { describe, it, expect } from 'vitest';
import { formatCNPJ, formatPhone, formatCPF, formatCPFCNPJ, formatCEP, formatRG } from './formatUtils';
import { findMatchingCity, normalizeCityName } from './cepService';

describe('formatUtils', () => {
  describe('formatCNPJ', () => {
    it('should format CNPJ raw input correctly', () => {
      expect(formatCNPJ('12345678000199')).toBe('12.345.678/0001-99');
    });

    it('should handle partial CNPJ formatting', () => {
      expect(formatCNPJ('12')).toBe('12');
      expect(formatCNPJ('123')).toBe('12.3');
      expect(formatCNPJ('123456')).toBe('12.345.6');
      expect(formatCNPJ('123456780001')).toBe('12.345.678/0001');
    });
  });

  describe('formatPhone', () => {
    it('should format landline number correctly', () => {
      expect(formatPhone('1134567890')).toBe('(11) 3456-7890');
    });

    it('should format mobile phone number correctly', () => {
      expect(formatPhone('11987654321')).toBe('(11) 9 8765-4321');
    });

    it('should handle pasted numbers with punctuation, spaces or +55', () => {
      expect(formatPhone(' (82) 99145-0475 ')).toBe('(82) 9 9145-0475');
      expect(formatPhone('+55 (82) 99145-0475')).toBe('(82) 9 9145-0475');
      expect(formatPhone('+55 82 3315-1450')).toBe('(82) 3315-1450');
    });

    it('should handle partial phone formatting', () => {
      expect(formatPhone('11')).toBe('11');
      expect(formatPhone('119')).toBe('(11) 9');
    });
  });

  describe('formatCPF', () => {
    it('should format CPF with or without punctuation and spaces', () => {
      expect(formatCPF('58016686400')).toBe('580.166.864-00');
      expect(formatCPF(' 580.166.864-00 ')).toBe('580.166.864-00');
      expect(formatCPF('58016686400999')).toBe('580.166.864-00');
    });
  });

  describe('formatCPFCNPJ', () => {
    it('should format CPF correctly', () => {
      expect(formatCPFCNPJ('12345678909')).toBe('123.456.789-09');
    });

    it('should format CNPJ correctly even when pasted with spaces', () => {
      expect(formatCPFCNPJ('12345678000199')).toBe('12.345.678/0001-99');
      expect(formatCPFCNPJ(' 59.247.851/0001-86 ')).toBe('59.247.851/0001-86');
    });

    it('should handle partial inputs', () => {
      expect(formatCPFCNPJ('123')).toBe('123');
      expect(formatCPFCNPJ('12345678')).toBe('123.456.78');
    });
  });

  describe('formatCEP', () => {
    it('should format CEP with dot and dash whether pasted raw or punctuated', () => {
      expect(formatCEP('57860000')).toBe('57.860-000');
      expect(formatCEP('57860-000')).toBe('57.860-000');
      expect(formatCEP('57.860-000')).toBe('57.860-000');
      expect(formatCEP(' 57.860-000 ')).toBe('57.860-000');
    });

    it('should handle partial CEP typing', () => {
      expect(formatCEP('57')).toBe('57');
      expect(formatCEP('578')).toBe('57.8');
      expect(formatCEP('57860')).toBe('57.860');
      expect(formatCEP('578600')).toBe('57.860-0');
    });
  });

  describe('formatRG', () => {
    it('should format numeric RGs of 6, 7, 8, 9 and 13 digits', () => {
      expect(formatRG('785703')).toBe('785.703');
      expect(formatRG('2088352')).toBe('2.088.352');
      expect(formatRG('32879482')).toBe('3.287.948-2');
      expect(formatRG('123456789')).toBe('12.345.678-9');
      expect(formatRG('12345678X')).toBe('12.345.678-X');
      expect(formatRG('2001001250978')).toBe('200.100.125.097-8');
    });

    it('should preserve and normalize optional issuing agency', () => {
      expect(formatRG('73667 SSP/AL')).toBe('73.667 - SSP/AL');
      expect(formatRG('3023905-2')).toBe('3.023.905-2');
      expect(formatRG('785703 ssp/al')).toBe('785.703 - SSP/AL');
      expect(formatRG('2.088.352 - SSP/AL')).toBe('2.088.352 - SSP/AL');
      expect(formatRG('3287948-2 SSP/AL')).toBe('3.287.948-2 - SSP/AL');
      expect(formatRG('2088352 ')).toBe('2.088.352 ');
    });
  });

  describe('cepService city matching', () => {
    it('should match city names ignoring accents and case', () => {
      expect(normalizeCityName('São José da Laje')).toBe('sao jose da laje');
      expect(findMatchingCity('SAO JOSE DA LAJE', ['Maceió', 'São José da Laje'])).toBe('São José da Laje');
    });
  });
});
