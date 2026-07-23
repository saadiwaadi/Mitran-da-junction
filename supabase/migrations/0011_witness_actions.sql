-- 0011_witness_actions.sql
-- Table for witness actions on money‑back petitions
CREATE TABLE IF NOT EXISTS public.witness_actions (
    id uuid PRIMARY KEY,
    petition_id uuid NOT NULL REFERENCES public.money_back_petitions(petition_id) ON DELETE CASCADE,
    witness_id uuid NOT NULL REFERENCES public.profiles(id),
    action text NOT NULL CHECK (action IN ('nudge','co_confirm')),
    acted_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_witness_actions_petition ON public.witness_actions(petition_id);
CREATE INDEX IF NOT EXISTS idx_witness_actions_witness ON public.witness_actions(witness_id);
