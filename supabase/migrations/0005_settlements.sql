-- 0005_settlements.sql
-- Create settlements table
CREATE TABLE IF NOT EXISTS public.settlements (
    id uuid PRIMARY KEY,
    source_type text NOT NULL CHECK (source_type IN ('chipa','money_back_petition')),
    source_id uuid NOT NULL,
    debtor_id uuid NOT NULL REFERENCES public.profiles(id),
    creditor_id uuid NOT NULL REFERENCES public.profiles(id),
    amount numeric(12,2) NOT NULL,
    status text NOT NULL CHECK (status IN ('pending','accepted','rejected','auto_accepted')) DEFAULT 'pending',
    reject_reason text,
    created_at timestamptz NOT NULL DEFAULT now(),
    deadline_at timestamptz DEFAULT (now() + interval '48 hours'),
    resolved_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_settlements_debtor_id ON public.settlements(debtor_id);
CREATE INDEX IF NOT EXISTS idx_settlements_creditor_id ON public.settlements(creditor_id);
CREATE INDEX IF NOT EXISTS idx_settlements_source ON public.settlements(source_type, source_id);
