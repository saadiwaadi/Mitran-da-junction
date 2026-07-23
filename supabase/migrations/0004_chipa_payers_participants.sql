-- 0004_chipa_payers_participants.sql
CREATE TABLE IF NOT EXISTS public.chipa_payers (
    id uuid PRIMARY KEY,
    chipa_id uuid NOT NULL REFERENCES public.chipas(id) ON DELETE CASCADE,
    member_id uuid NOT NULL REFERENCES public.profiles(id)
);

CREATE TABLE IF NOT EXISTS public.chipa_participants (
    id uuid PRIMARY KEY,
    chipa_id uuid NOT NULL REFERENCES public.chipas(id) ON DELETE CASCADE,
    member_id uuid NOT NULL REFERENCES public.profiles(id),
    override_type text NOT NULL DEFAULT 'none' CHECK (override_type IN ('none', 'let_off', 'partial', 'treat')),
    override_value numeric(12,2),
    final_amount_owed numeric(12,2) NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_chipa_payers_chipa ON public.chipa_payers(chipa_id);
CREATE INDEX IF NOT EXISTS idx_chipa_participants_chipa ON public.chipa_participants(chipa_id);
CREATE INDEX IF NOT EXISTS idx_chipa_participants_member ON public.chipa_participants(member_id);
