import { describe, it, expect } from 'vitest';
import { TransactionNature, TransactionStatus } from '../types';
import {
  EntryValidationInput,
  GENERAL_RUBRIC_SENTINEL,
  getMissingPaidRequirements,
  hasFullAccountabilityPacketAttachment,
  hasPaymentVoucherAttachment,
  normalizeRubricIdForDb,
  shouldAutoConcludeAccountability,
  validateEntryForm,
} from './entryValidation';

const makeValidExpense = (overrides: Partial<EntryValidationInput> = {}): EntryValidationInput => ({
  type: 'Saída',
  category: 'Compra de Produtos',
  isSimplified: false,
  isPnae: false,
  isClassificationHidden: false,
  availableBankAccountsCount: 1,
  filteredRubricsCount: 2,
  totalValue: '5495',
  date: '2026-12-18',
  selectedSchoolId: 'sch-1',
  selectedProgramId: 'prog-1',
  selectedSupplierId: 'sup-1',
  mainDescription: 'FARDAMENTO DOS ALUNOS',
  selectedBankAccountId: 'ba-1',
  selectedPaymentMethodId: 'pm-1',
  status: TransactionStatus.PENDENTE,
  documentNumber: '1234',
  authNumber: '',
  invoiceDate: '2026-12-18',
  paymentDate: '',
  attachments: [],
  isSplitMode: false,
  singleRubricId: 'rub-1',
  singleNature: TransactionNature.CUSTEIO,
  splitItems: [],
  ...overrides,
});

describe('validateEntryForm', () => {
  it('aprova despesa pendente com todos os campos obrigatorios preenchidos', () => {
    const res = validateEntryForm(makeValidExpense());
    expect(res.isValid).toBe(true);
    expect(res.errors).toEqual({});
  });

  it('bloqueia quando faltam valor, escola, programa, fornecedor, descricao, numero da nota, data da nota ou rubrica', () => {
    const res = validateEntryForm(
      makeValidExpense({
        totalValue: '0',
        selectedSchoolId: '',
        selectedProgramId: '',
        selectedSupplierId: '',
        mainDescription: '   ',
        documentNumber: '',
        invoiceDate: '',
        singleRubricId: '',
      })
    );

    expect(res.isValid).toBe(false);
    expect(res.errors.totalValue).toBeTruthy();
    expect(res.errors.selectedSchoolId).toBeTruthy();
    expect(res.errors.selectedProgramId).toBeTruthy();
    expect(res.errors.selectedSupplierId).toBeTruthy();
    expect(res.errors.mainDescription).toBeTruthy();
    expect(res.errors.documentNumber).toBeTruthy();
    expect(res.errors.invoiceDate).toBeTruthy();
    expect(res.errors.singleRubricId).toBeTruthy();
    expect(res.firstErrorField).toBe('totalValue');
  });

  it('dispensa fornecedor, NF, data da nota e rubrica em lancamentos simplificados e permite rendimento negativo', () => {
    const tarifa = validateEntryForm(
      makeValidExpense({
        category: 'Tarifa Bancária',
        isSimplified: true,
        selectedSupplierId: '',
        documentNumber: '',
        invoiceDate: '',
        singleRubricId: '',
        date: '2026-12-18',
        totalValue: '15.90',
      })
    );
    expect(tarifa.isValid).toBe(true);

    const rendimentoNegativo = validateEntryForm(
      makeValidExpense({
        type: 'Entrada',
        category: 'Rendimento de Aplicação',
        isSimplified: true,
        selectedSupplierId: '',
        documentNumber: '',
        invoiceDate: '',
        singleRubricId: '',
        date: '2026-12-18',
        totalValue: '-2.41',
      })
    );
    expect(rendimentoNegativo.isValid).toBe(true);
  });

  it('exige dados de pagamento (conta, forma, numero e data) e comprovante quando status for Pago ou Conciliado', () => {
    const paidMissing = validateEntryForm(
      makeValidExpense({
        status: TransactionStatus.PAGO,
        paymentDate: '',
        authNumber: '',
        selectedPaymentMethodId: '',
        selectedBankAccountId: '',
        attachments: [],
      })
    );
    expect(paidMissing.isValid).toBe(false);
    expect(paidMissing.errors.paymentDate).toBeTruthy();
    expect(paidMissing.errors.authNumber).toBeTruthy();
    expect(paidMissing.errors.selectedPaymentMethodId).toBeTruthy();
    expect(paidMissing.errors.selectedBankAccountId).toBeTruthy();
    expect(paidMissing.errors.paymentVoucher).toBeTruthy();

    // Conciliado sem comprovante também bloqueia
    const conciliatedNoVoucher = validateEntryForm(
      makeValidExpense({
        status: TransactionStatus.CONCILIADO,
        paymentDate: '2026-12-20',
        authNumber: 'PIX-9988',
        attachments: [{ category: 'Nota Fiscal', name: 'nf.pdf' }],
      })
    );
    expect(conciliatedNoVoucher.isValid).toBe(false);
    expect(conciliatedNoVoucher.errors.paymentVoucher).toBeTruthy();

    // Comprovante libera o status Pago
    const paidWithVoucher = validateEntryForm(
      makeValidExpense({
        status: TransactionStatus.PAGO,
        paymentDate: '2026-12-20',
        authNumber: 'PIX-9988',
        attachments: [{ category: 'Comprovante', name: 'comp.pdf' }],
      })
    );
    expect(paidWithVoucher.isValid).toBe(true);

    // Prestação Completa também satisfaz o comprovante
    const paidWithFullDossier = validateEntryForm(
      makeValidExpense({
        status: TransactionStatus.CONCILIADO,
        paymentDate: '2026-12-20',
        authNumber: 'PIX-9988',
        attachments: [{ category: 'Prestação Completa', name: 'dossie.pdf' }],
      })
    );
    expect(paidWithFullDossier.isValid).toBe(true);

    // PNAE dispensa conta bancária, mas ainda exige nº, data, forma de pagamento e comprovante
    const pnaePaid = validateEntryForm(
      makeValidExpense({
        isPnae: true,
        status: TransactionStatus.PAGO,
        paymentDate: '2026-12-20',
        authNumber: 'DEB-100',
        selectedPaymentMethodId: 'pm-1',
        selectedBankAccountId: '',
        attachments: [{ category: 'Comprovante', name: 'recibo_cartao.pdf' }],
      })
    );
    expect(pnaePaid.isValid).toBe(true);
  });

  it('calcula corretamente os requisitos pendentes para liberar Pago/Conciliado', () => {
    const missing = getMissingPaidRequirements({
      type: 'Saída',
      isSimplified: false,
      isPnae: false,
      availableBankAccountsCount: 1,
      selectedBankAccountId: '',
      selectedPaymentMethodId: 'pm-1',
      authNumber: '',
      paymentDate: '',
      attachments: [],
    });
    expect(missing).toEqual(['Conta Bancária', 'Nº Pagamento', 'Data do Pagamento', 'Comprovante']);

    // Lançamento simplificado ou Entrada não tem trava de comprovante
    expect(
      getMissingPaidRequirements({
        type: 'Saída',
        isSimplified: true,
        isPnae: false,
        availableBankAccountsCount: 1,
        selectedBankAccountId: '',
        selectedPaymentMethodId: '',
        authNumber: '',
        paymentDate: '',
        attachments: [],
      })
    ).toEqual([]);

    expect(hasPaymentVoucherAttachment([{ category: 'Prestação Completa', name: 'pasta.pdf' }])).toBe(true);
    expect(hasPaymentVoucherAttachment([{ category: 'Nota Fiscal', name: 'nf_123.pdf' }])).toBe(false);
  });

  it('bloqueia quando a Data do Pagamento for anterior a Data da Nota', () => {
    const res = validateEntryForm(
      makeValidExpense({
        status: TransactionStatus.PAGO,
        invoiceDate: '2026-12-20',
        paymentDate: '2026-12-18',
      })
    );
    expect(res.isValid).toBe(false);
    expect(res.errors.paymentDate).toContain('anterior à Data da Nota');
  });

  it('valida rubrica e soma dos itens em modo rateio', () => {
    const missingSplitRubric = validateEntryForm(
      makeValidExpense({
        isSplitMode: true,
        totalValue: '1000',
        splitItems: [
          { rubricId: 'r1', nature: TransactionNature.CUSTEIO, value: 600 },
          { rubricId: '', nature: TransactionNature.CAPITAL, value: 400 },
        ],
      })
    );
    expect(missingSplitRubric.isValid).toBe(false);
    expect(missingSplitRubric.errors.splitItems).toContain('rubrica');

    const validSplit = validateEntryForm(
      makeValidExpense({
        isSplitMode: true,
        totalValue: '1000',
        splitItems: [
          { rubricId: 'r1', nature: TransactionNature.CUSTEIO, value: 600 },
          { rubricId: GENERAL_RUBRIC_SENTINEL, nature: TransactionNature.CAPITAL, value: 400 },
        ],
      })
    );
    expect(validSplit.isValid).toBe(true);
  });

  it('aceita escolha explicita Geral (Somente Natureza) e normaliza sentinela para null no banco', () => {
    const generalSingle = validateEntryForm(
      makeValidExpense({
        filteredRubricsCount: 3,
        singleRubricId: GENERAL_RUBRIC_SENTINEL,
        singleNature: TransactionNature.CAPITAL,
      })
    );
    expect(generalSingle.isValid).toBe(true);

    expect(normalizeRubricIdForDb(GENERAL_RUBRIC_SENTINEL)).toBeNull();
    expect(normalizeRubricIdForDb('')).toBeNull();
    expect(normalizeRubricIdForDb(null)).toBeNull();
    expect(normalizeRubricIdForDb('rub-123')).toBe('rub-123');
  });

  it('conclui prestacao automaticamente apenas quando o lancamento esta pago e possui Prestacao Completa anexada', () => {
    const fullPacket = [{ category: 'Prestação Completa', name: 'dossie_assinado.pdf' }];
    const onlyVoucher = [{ category: 'Comprovante', name: 'pix.pdf' }];

    expect(hasFullAccountabilityPacketAttachment(fullPacket)).toBe(true);
    expect(hasFullAccountabilityPacketAttachment(onlyVoucher)).toBe(false);

    expect(shouldAutoConcludeAccountability(TransactionStatus.PAGO, fullPacket)).toBe(true);
    expect(shouldAutoConcludeAccountability(TransactionStatus.CONCILIADO, fullPacket)).toBe(true);
    expect(shouldAutoConcludeAccountability(TransactionStatus.PENDENTE, fullPacket)).toBe(false);
    expect(shouldAutoConcludeAccountability(TransactionStatus.PAGO, onlyVoucher)).toBe(false);
    expect(shouldAutoConcludeAccountability(TransactionStatus.ESTORNADO, fullPacket)).toBe(false);
  });
});
