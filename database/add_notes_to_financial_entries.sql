-- Add optional observations / warnings field to financial_entries
ALTER TABLE public.financial_entries
ADD COLUMN IF NOT EXISTS notes TEXT;

COMMENT ON COLUMN public.financial_entries.notes IS 'Observações e avisos sobre o lançamento financeiro';
