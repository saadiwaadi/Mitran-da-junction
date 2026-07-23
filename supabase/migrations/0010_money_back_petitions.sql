-- 0010_money_back_petitions.sql
-- Table for Money‑Back petitions (child of petitions)
CREATE TABLE IF NOT EXISTS public.money_back_petitions (
    petition_id uuid PRIMARY KEY REFERENCES public.petitions(id) ON DELETE CASCADE,
    amount numeric(12,2) NOT NULL,
    debtor_id uuid NOT NULL REFERENCES public.profiles(id),
    creditor_id uuid NOT NULL REFERENCES public.profiles(id),
    visibility text NOT NULL CHECK (visibility IN ('private','witnessed')),
    witness_id uuid REFERENCES public.profiles(id),
    deadline_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
    resolution_status text NOT NULL CHECK (resolution_status IN ('pending','accepted','rejected','auto_accepted','escalated','resolved_favor_poster','resolved_favor_debtor','needs_admin_review')) DEFAULT 'pending',
    reject_reason text,
    escalation_votes_required int,
    escalation_deadline_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_money_back_petitions_debtor ON public.money_back_petitions(debtor_id);
CREATE INDEX IF NOT EXISTS idx_money_back_petitions_creditor ON public.money_back_petitions(creditor_id);
