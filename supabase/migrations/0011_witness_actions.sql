-- 0011_witness_actions.sql
CREATE TABLE IF NOT EXISTS public.witness_actions (
    id uuid PRIMARY KEY,
    petition_id uuid NOT NULL REFERENCES public.money_back_petitions(petition_id) ON DELETE CASCADE,
    witness_id uuid NOT NULL REFERENCES public.profiles(id),
    action text NOT NULL CHECK (action IN ('nudge', 'co_confirm')),
    acted_at timestamptz NOT NULL DEFAULT now()
);
