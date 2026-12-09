-- Add is_chamada_publica flag to accountability_processes
ALTER TABLE public.accountability_processes
ADD COLUMN IF NOT EXISTS is_chamada_publica BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.accountability_processes.is_chamada_publica IS
'Indica que o processo de prestação de contas refere-se a aquisição via Chamada Pública (Agricultura Familiar), dispensando cotações de concorrentes.';
