-- 0009_petition_votes.sql
CREATE TABLE IF NOT EXISTS public.petition_votes (
    id uuid PRIMARY KEY,
    petition_id uuid NOT NULL REFERENCES public.petitions(id) ON DELETE CASCADE,
    voter_id uuid NOT NULL REFERENCES public.profiles(id),
    vote boolean NOT NULL,
    voted_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (petition_id, voter_id)
);
