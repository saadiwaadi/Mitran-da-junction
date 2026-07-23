-- 0014_5_chipa_sponsorships.sql
-- Table for optional sponsorships (who covers a forgiven share)

CREATE TABLE IF NOT EXISTS public.chipa_sponsorships (
    id uuid PRIMARY KEY,
    chipa_participant_id uuid NOT NULL REFERENCES public.chipa_participants(id) ON DELETE CASCADE,
    sponsor_id uuid NOT NULL REFERENCES public.profiles(id),
    sponsor_amount numeric(12,2) -- NULL means even split among sponsors for this participant
);

CREATE INDEX IF NOT EXISTS idx_chipa_sponsorships_participant ON public.chipa_sponsorships(chipa_participant_id);
CREATE INDEX IF NOT EXISTS idx_chipa_sponsorships_sponsor ON public.chipa_sponsorships(sponsor_id);
