-- 0009_petition_votes.sql
-- Table to store votes on petitions (currently only add_member petitions)
CREATE TABLE IF NOT EXISTS public.petition_votes (
    id uuid PRIMARY KEY,
    petition_id uuid NOT NULL REFERENCES public.petitions(id) ON DELETE CASCADE,
    voter_id uuid NOT NULL REFERENCES public.profiles(id),
    vote boolean NOT NULL,
    voted_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(petition_id, voter_id)
);

CREATE INDEX IF NOT EXISTS idx_petition_votes_petition ON public.petition_votes(petition_id);
CREATE INDEX IF NOT EXISTS idx_petition_votes_voter ON public.petition_votes(voter_id);
