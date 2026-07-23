-- 0004_chipa_payers_participants.sql
-- Create chipa_payers and chipa_participants tables

CREATE TABLE IF NOT EXISTS public.chipa_payers (
    id uuid PRIMARY KEY,
    chipa_id uuid NOT NULL REFERENCES public.chipas(id) ON DELETE CASCADE,
    member_id uuid NOT NULL REFERENCES public.profiles(id)
);

CREATE INDEX IF NOT EXISTS idx_chipa_payers_chipa_id ON public.chipa_payers(chipa_id);
CREATE INDEX IF NOT EXISTS idx_chipa_payers_member_id ON public.chipa_payers(member_id);

CREATE TABLE IF NOT EXISTS public.chipa_participants (
    id uuid PRIMARY KEY,
    chipa_id uuid NOT NULL REFERENCES public.chipas(id) ON DELETE CASCADE,
    member_id uuid NOT NULL REFERENCES public.profiles(id),
    override_type text NOT NULL CHECK (override_type IN ('none','let_off','partial','treat')) DEFAULT 'none',
    override_value numeric(12,2),
    final_amount_owed numeric(12,2) NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_chipa_participants_chipa_id ON public.chipa_participants(chipa_id);
CREATE INDEX IF NOT EXISTS idx_chipa_participants_member_id ON public.chipa_participants(member_id);
