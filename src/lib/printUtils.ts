
export const formatCurrency = (value: number) => {
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

/**
 * Rounds a monetary value to 2 decimal places using half-up precision,
 * avoiding IEEE-754 floating-point drift (e.g. 1.005 -> 1.01).
 */
export const roundCurrency = (value: number): number => {
    const num = Number(value) || 0;
    if (!Number.isFinite(num) || num === 0) return 0;
    return Math.round((num + Math.sign(num) * 1e-10) * 100) / 100;
};

/**
 * Calculates an invoice item's line total rounded to 2 decimal places,
 * matching the official SEFAZ NF-e rule (<vProd> = round2(qCom * vUnCom)).
 */
export const calcItemTotal = (quantity: number | undefined | null, unitPrice: number | undefined | null): number => {
    const qty = Number(quantity) || 0;
    const price = Number(unitPrice) || 0;
    return roundCurrency(qty * price);
};

/**
 * Sums item line totals after per-item 2-decimal rounding (SEFAZ NF-e rule).
 */
export const sumItemTotals = <T>(
    items: T[],
    getQty: (item: T) => number | undefined | null,
    getUnitPrice: (item: T) => number | undefined | null
): number => {
    const total = items.reduce((acc, item) => acc + calcItemTotal(getQty(item), getUnitPrice(item)), 0);
    return roundCurrency(total);
};

/**
 * Formats unit prices with at least 2 decimal places and up to 6 significant decimal places
 * so fractional NF-e unit prices (e.g. R$ 5,2385) remain exact without adding trailing zeros to 2-decimal prices.
 */
export const formatUnitPrice = (value: number) => {
    return (Number(value) || 0).toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        minimumFractionDigits: 2,
        maximumFractionDigits: 6,
    });
};

export const formatCNPJ = (cnpj: string) => {
    if (!cnpj) return '---';
    const cleaned = cnpj.replace(/\D/g, '');
    if (cleaned.length === 11) {
        return cleaned.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
    }
    return cleaned.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
};

export const numberToWords = (value: number) => {
    const unidades = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove"];
    const dezena_10 = ["dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
    const dezenas = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
    const centenas = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

    const formatPart = (n: number) => {
        if (n === 0) return "";
        if (n === 100) return "cem";

        let res = "";
        const c = Math.floor(n / 100);
        const d = Math.floor((n % 100) / 10);
        const u = n % 10;

        if (c > 0) res += centenas[c];
        
        if (d === 1) {
            if (res) res += " e ";
            res += dezena_10[u];
            return res;
        }

        if (d > 1) {
            if (res) res += " e ";
            res += dezenas[d];
        }

        if (u > 0) {
            if (res) res += " e ";
            res += unidades[u];
        }

        return res;
    };

    if (value === 0) return "zero reais";

    const integerPart = Math.floor(value);
    const decimalPart = Math.round((value - integerPart) * 100);

    let result = "";

    if (integerPart > 0) {
        // Handling thousands
        const getThousands = (val: number) => {
            if (val < 1000) return formatPart(val);
            const mil = Math.floor(val / 1000);
            const rest = val % 1000;
            let str = (mil === 1 ? "mil" : formatPart(mil) + " mil");
            if (rest > 0) {
                if (rest < 100 || rest % 100 === 0) str += " e ";
                else str += " ";
                str += formatPart(rest);
            }
            return str;
        };

        if (integerPart >= 1000000) {
            const milhao = Math.floor(integerPart / 1000000);
            const restM = integerPart % 1000000;
            result += (milhao === 1 ? "um milhão" : formatPart(milhao) + " milhões");
            if (restM > 0) {
                if (restM < 1000) result += " e ";
                else result += ", ";
                result += getThousands(restM);
            }
        } else {
            result = getThousands(integerPart);
        }
        result += integerPart === 1 ? " real" : " reais";
    }

    if (decimalPart > 0) {
        if (result) result += " e ";
        result += formatPart(decimalPart);
        result += decimalPart === 1 ? " centavo" : " centavos";
    }

    return result.toLowerCase();
};

export const printDocument = (html: string, title?: string) => {
    const printWindow = window.open('', '_blank');
    if (printWindow) {
        printWindow.document.write(html);
        printWindow.document.close();
        if (title) {
            printWindow.document.title = title;
        }
        setTimeout(() => {
            if (title) {
                printWindow.document.title = title;
            }
            printWindow.focus();
            printWindow.print();
        }, 500);
    }
};

const HOLIDAYS = [
    '01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '12-25'
];

export const subtractBusinessDays = (date: Date, days: number): Date => {
    const result = new Date(date);
    let count = 0;
    while (count < days) {
        result.setDate(result.getDate() - 1);
        const dayOfWeek = result.getDay();
        const month = String(result.getMonth() + 1).padStart(2, '0');
        const day = String(result.getDate()).padStart(2, '0');
        const dateString = `${month}-${day}`;

        if (dayOfWeek !== 0 && dayOfWeek !== 6 && !HOLIDAYS.includes(dateString)) {
            count++;
        }
    }
    return result;
};

export const getSchoolDayBefore = (date: Date, daysToSubtract: number = 2): Date => {
    return subtractBusinessDays(date, daysToSubtract);
};

export const getQuoteDate = (date: Date): Date => {
    const target = new Date(date);
    target.setDate(target.getDate() - 20); // 20 days before
    
    const isValidDay = (d: Date): boolean => {
        const dayOfWeek = d.getDay();
        if (dayOfWeek === 0 || dayOfWeek === 6) return false; // Sunday or Saturday
        
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const dateString = `${month}-${day}`;
        if (HOLIDAYS.includes(dateString)) return false; // Holiday
        
        return true;
    };

    if (isValidDay(target)) return target;

    // Search closest valid day: checking offsets like -1, +1, -2, +2, etc.
    let offset = 1;
    while (offset < 30) {
        // Check days before first (prioritized because quote should be before)
        const dayBefore = new Date(target);
        dayBefore.setDate(dayBefore.getDate() - offset);
        if (isValidDay(dayBefore)) return dayBefore;

        const dayAfter = new Date(target);
        dayAfter.setDate(dayAfter.getDate() + offset);
        if (isValidDay(dayAfter)) return dayAfter;

        offset++;
    }
    return target; // fallback
};


export const getSchoolInitials = (schoolName: string = '') => {
    if (!schoolName) return '';
    return schoolName
        .split(' ')
        .map(word => word.trim())
        .filter(word => {
            const clean = word.replace(/[^a-zA-Z]/g, '');
            const lower = clean.toLowerCase();
            if (lower === 'de' || lower === 'da' || lower === 'do' || lower === 'e' || lower === 'para') {
                return false;
            }
            return word.length > 0;
        })
        .map(word => word.charAt(0).toUpperCase())
        .join('');
};

const sanitizeFilenameSegment = (raw: string = '', maxLength?: number): string => {
    const cleaned = raw
        .replace(/[\/\\?%*:|"<>]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();

    if (!maxLength || cleaned.length <= maxLength) return cleaned;
    const sliced = cleaned.slice(0, maxLength).trim();
    const lastSpace = sliced.lastIndexOf(' ');
    return lastSpace > Math.floor(maxLength * 0.5) ? sliced.slice(0, lastSpace).trim() : sliced;
};

const formatPrintDate = (dateStr?: string | null): string => {
    const raw = (dateStr && String(dateStr).trim()) || new Date().toISOString().slice(0, 10);
    try {
        const cleanDate = raw.slice(0, 10);
        const parts = cleanDate.split('-');
        if (parts.length === 3) {
            return `${parts[2]}.${parts[1]}.${parts[0]}`;
        }
        const d = new Date(raw);
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const yyyy = d.getFullYear();
        return `${dd}.${mm}.${yyyy}`;
    } catch {
        return '00.00.0000';
    }
};

export const getContractPrintTitle = (process: any) => {
    let entry = process.financial_entries || process.financial_entry;
    if (Array.isArray(entry)) entry = entry[0];
    const school = entry?.schools || entry?.school || process.schools || process.contract?.schools;
    const contract = process.contract;

    if (!contract && !entry) return 'CONTRATO';

    const isAditivo = contract?.terms_json?.is_aditivo || entry?.terms_json?.is_aditivo;
    const baseType = isAditivo ? 'ADITIVO' : 'CONTRATO';

    const category = (contract?.category || entry?.category || 'SERVIÇOS').toUpperCase();

    const rawNumber = contract?.contract_number || 'SEM_NUMERO';
    const contractNum = rawNumber.replace(/[\/\\?%*:|"<>. ]/g, '_');

    const dateText = formatPrintDate(contract?.start_date || entry?.date);
    const schoolName = school?.name || '';
    const initials = getSchoolInitials(schoolName);

    return `${baseType} - ${category} - ${contractNum} - ${dateText} - ${initials}`;
};

const DOC_TYPE_LABELS: Record<string, string> = {
    ata: 'ATA',
    consolidacao: 'CONSOLIDAÇÃO',
    ordem: 'ORDEM DE COMPRA',
    recibo: 'RECIBO',
    cotacao1: 'COTAÇÃO 1',
    cotacao2: 'COTAÇÃO 2',
    cotacao3: 'COTAÇÃO 3',
    todos: 'PRESTAÇÃO COMPLETA',
};

export const getDocumentPrintTitle = (
    process: any,
    docType: string,
    options?: { isContract?: boolean }
): string => {
    if (docType === 'contrato') {
        return getContractPrintTitle(process);
    }

    let entry = process?.financial_entries || process?.financial_entry;
    if (Array.isArray(entry)) entry = entry[0];

    const contract = process?.contract || process?.supplier_contracts || entry?.supplier_contracts || null;
    const school = entry?.schools || entry?.school || process?.schools || contract?.schools;
    const initials = getSchoolInitials(school?.name || '');

    const isContractContext = Boolean(options?.isContract);

    if (isContractContext && contract) {
        const label = docType === 'todos'
            ? 'DOCUMENTAÇÃO COMPLETA'
            : (DOC_TYPE_LABELS[docType] || sanitizeFilenameSegment(docType) || 'DOCUMENTO');
        const category = sanitizeFilenameSegment(contract?.category || entry?.category || 'SERVIÇOS');
        const rawNumber = contract?.contract_number || 'SEM_NUMERO';
        const contractNum = rawNumber.replace(/[\/\\?%*:|"<>. ]/g, '_');
        const dateText = formatPrintDate(contract?.start_date || entry?.date);
        return [label, category, contractNum, dateText, initials].filter(Boolean).join(' - ');
    }

    const label = DOC_TYPE_LABELS[docType] || sanitizeFilenameSegment(docType) || 'DOCUMENTO';

    const rawProgram =
        entry?.programs?.name ||
        entry?.program ||
        process?.programs?.name ||
        contract?.programs?.name ||
        'SEM PROGRAMA';
    const program = sanitizeFilenameSegment(rawProgram, 28) || 'SEM PROGRAMA';

    const quotes = process?.accountability_quotes || process?.quotes || [];
    const winnerQuote = Array.isArray(quotes) ? quotes.find((q: any) => q.is_winner) : null;
    const rawSupplier =
        winnerQuote?.supplier_name ||
        winnerQuote?.suppliers?.name ||
        entry?.suppliers?.name ||
        entry?.supplier ||
        contract?.suppliers?.name ||
        'SEM FORNECEDOR';
    const supplier = sanitizeFilenameSegment(rawSupplier, 36) || 'SEM FORNECEDOR';

    const dateText = formatPrintDate(entry?.invoice_date || entry?.payment_date || entry?.date || contract?.start_date);

    return [label, program, supplier, dateText, initials].filter(Boolean).join(' - ');
};

export const numberToWordsPure = (value: number): string => {
    const unidades = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove"];
    const dezena_10 = ["dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
    const dezenas = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
    const centenas = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

    if (value === 0) return "zero";
    if (value === 100) return "cem";

    let res = "";
    const c = Math.floor(value / 100);
    const d = Math.floor((value % 100) / 10);
    const u = value % 10;

    if (c > 0) res += centenas[c];
    
    if (d === 1) {
        if (res) res += " e ";
        res += dezena_10[u];
        return res.toLowerCase();
    }

    if (d > 1) {
        if (res) res += " e ";
        res += dezenas[d];
    }

    if (u > 0) {
        if (res) res += " e ";
        res += unidades[u];
    }

    return res.toLowerCase();
};

export const escapeHtml = (value: any): string => {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
};

export const escapeHtmlDeep = (obj: any): any => {
    if (obj === null || obj === undefined) {
        return obj;
    }
    
    if (typeof obj === 'string') {
        return escapeHtml(obj);
    }
    
    if (Array.isArray(obj)) {
        return obj.map(item => escapeHtmlDeep(item));
    }
    
    if (typeof obj === 'object') {
        const result: any = {};
        for (const key in obj) {
            if (Object.prototype.hasOwnProperty.call(obj, key)) {
                result[key] = escapeHtmlDeep(obj[key]);
            }
        }
        return result;
    }
    
    return obj;
};

