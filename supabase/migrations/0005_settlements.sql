-- 0005_settlements.sql
-- deadline_at is nullable: only meaningful for still-pending settlements.
-- Already-resolved settlements (from auto-accept or vote resolution) have
-- nothing to have a deadline for.
CREATE TABLE IF NOT EXISTS public.settlements (
    id uuid PRIMARY KEY,
    source_type text NOT NULL CHECK (source_type IN ('chipa', 'money_back_petition')),
    source_id uuid NOT NULL,
    debtor_id uuid NOT NULL REFERENCES public.profiles(id),
    creditor_id uuid NOT NULL REFERENCES public.profiles(id),
    amount numeric(12,2) NOT NULL,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'auto_accepted')),
    reject_reason text,
    created_at timestamptz NOT NULL DEFAULT now(),
    deadline_at timestamptz DEFAULT (now() + interval '48 hours'),
    resolved_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_settlements_debtor ON public.settlements(debtor_id);
CREATE INDEX IF NOT EXISTS idx_settlements_creditor ON public.settlements(creditor_id);
CREATE INDEX IF NOT EXISTS idx_settlements_status ON public.settlements(status);
