-- Prevent unambiguous duplicate financial entries (Level 1) while preserving
-- split batches (batch_id), partial reconciliation balances ([SALDO]),
-- reversed entries (Estornado), and existing historical records.

CREATE INDEX IF NOT EXISTS idx_entries_school_supplier_dup
  ON public.financial_entries (school_id, supplier_id);

CREATE OR REPLACE FUNCTION public.normalize_financial_ref(raw_text TEXT, is_auth BOOLEAN DEFAULT FALSE)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v TEXT;
BEGIN
  IF raw_text IS NULL THEN
    RETURN '';
  END IF;

  v := raw_text;
  IF is_auth AND POSITION('|||' IN v) > 0 THEN
    v := SUBSTRING(v FROM POSITION('|||' IN v) + 3);
  END IF;

  v := UPPER(TRIM(v));
  v := REGEXP_REPLACE(v, '[^A-Z0-9]', '', 'g');

  IF NOT is_auth THEN
    v := REGEXP_REPLACE(v, '^NFE?([0-9])', '\1');
  END IF;

  v := LTRIM(v, '0');

  IF v IN ('', 'SN', 'NA', 'SEMNUMERO', 'SEMDOCUMENTO', 'NENHUM') THEN
    RETURN '';
  END IF;

  RETURN v;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_duplicate_financial_entries()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_doc TEXT;
  v_auth TEXT;
  v_has_dup BOOLEAN := FALSE;
BEGIN
  -- Never block reversed entries
  IF LOWER(COALESCE(NEW.status::text, '')) LIKE '%estornado%' THEN
    RETURN NEW;
  END IF;

  -- On UPDATE, skip check if none of the duplicate-defining columns changed
  IF TG_OP = 'UPDATE' THEN
    IF NOT (
      NEW.school_id IS DISTINCT FROM OLD.school_id OR
      NEW.supplier_id IS DISTINCT FROM OLD.supplier_id OR
      NEW.document_number IS DISTINCT FROM OLD.document_number OR
      NEW.auth_number IS DISTINCT FROM OLD.auth_number OR
      NEW.invoice_date IS DISTINCT FROM OLD.invoice_date OR
      NEW.payment_date IS DISTINCT FROM OLD.payment_date OR
      NEW.value IS DISTINCT FROM OLD.value OR
      NEW.status IS DISTINCT FROM OLD.status
    ) THEN
      RETURN NEW;
    END IF;
  END IF;

  v_doc := public.normalize_financial_ref(NEW.document_number, FALSE);
  v_auth := public.normalize_financial_ref(NEW.auth_number, TRUE);

  -- Level 1A: Exact NF duplicate (same school, supplier, normalized NF, invoice date, value, and equal/empty payment ref)
  IF NEW.school_id IS NOT NULL
     AND NEW.supplier_id IS NOT NULL
     AND v_doc <> ''
     AND COALESCE(NEW.description, '') NOT LIKE '[SALDO]%' THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.financial_entries fe
      WHERE fe.id IS DISTINCT FROM NEW.id
        AND (NEW.batch_id IS NULL OR fe.batch_id IS DISTINCT FROM NEW.batch_id)
        AND LOWER(COALESCE(fe.status::text, '')) NOT LIKE '%estornado%'
        AND COALESCE(fe.description, '') NOT LIKE '[SALDO]%'
        AND fe.school_id = NEW.school_id
        AND fe.supplier_id = NEW.supplier_id
        AND public.normalize_financial_ref(fe.document_number, FALSE) = v_doc
        AND ABS(ABS(COALESCE(fe.value, 0)) - ABS(COALESCE(NEW.value, 0))) <= 0.01
        AND (
          (NEW.invoice_date IS NOT NULL AND fe.invoice_date = NEW.invoice_date)
          OR (NEW.invoice_date IS NULL AND fe.invoice_date IS NULL AND fe.date = NEW.date)
        )
        AND (
          (v_auth = '' AND public.normalize_financial_ref(fe.auth_number, TRUE) = '')
          OR (v_auth <> '' AND public.normalize_financial_ref(fe.auth_number, TRUE) = v_auth)
        )
    ) INTO v_has_dup;

    IF v_has_dup THEN
      RAISE EXCEPTION 'Lançamento duplicado bloqueado: já existe registro na mesma escola para este fornecedor com a mesma Nota Fiscal (%), data da nota e valor.', NEW.document_number
        USING ERRCODE = '23505';
    END IF;
  END IF;

  -- Level 1B: Exact Payment duplicate (same school, supplier, normalized auth_number, value, and same payment date or NF)
  IF NEW.school_id IS NOT NULL
     AND NEW.supplier_id IS NOT NULL
     AND v_auth <> '' THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.financial_entries fe
      WHERE fe.id IS DISTINCT FROM NEW.id
        AND (NEW.batch_id IS NULL OR fe.batch_id IS DISTINCT FROM NEW.batch_id)
        AND LOWER(COALESCE(fe.status::text, '')) NOT LIKE '%estornado%'
        AND fe.school_id = NEW.school_id
        AND fe.supplier_id = NEW.supplier_id
        AND public.normalize_financial_ref(fe.auth_number, TRUE) = v_auth
        AND ABS(ABS(COALESCE(fe.value, 0)) - ABS(COALESCE(NEW.value, 0))) <= 0.01
        AND (
          (NEW.payment_date IS NOT NULL AND fe.payment_date = NEW.payment_date)
          OR (v_doc <> '' AND public.normalize_financial_ref(fe.document_number, FALSE) = v_doc)
        )
    ) INTO v_has_dup;

    IF v_has_dup THEN
      RAISE EXCEPTION 'Lançamento duplicado bloqueado: já existe registro na mesma escola para este fornecedor com o mesmo Nº de Pagamento (%) e valor.', NEW.auth_number
        USING ERRCODE = '23505';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_duplicate_financial_entries ON public.financial_entries;
CREATE TRIGGER trg_guard_duplicate_financial_entries
  BEFORE INSERT OR UPDATE ON public.financial_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_duplicate_financial_entries();
