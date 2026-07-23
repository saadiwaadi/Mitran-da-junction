-- 0012_clan_votes.sql
-- Table for clan votes on escalated money‑back petitions
CREATE TABLE IF NOT EXISTS public.clan_votes (
    id uuid PRIMARY KEY,
    petition_id uuid NOT NULL REFERENCES public.money_back_petitions(petition_id) ON DELETE CASCADE,
    voter_id uuid NOT NULL REFERENCES public.profiles(id),
    vote_favor text NOT NULL CHECK (vote_favor IN ('poster','debtor')),
    voted_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(petition_id, voter_id)
);

CREATE INDEX IF NOT EXISTS idx_clan_votes_petition ON public.clan_votes(petition_id);
CREATE INDEX IF NOT EXISTS idx_clan_votes_voter ON public.clan_votes(voter_id);
