-- 0008_add_member_petitions.sql
-- Table for Add‑Member petitions (child of petitions)
CREATE TABLE IF NOT EXISTS public.add_member_petitions (
    petition_id uuid PRIMARY KEY REFERENCES public.petitions(id) ON DELETE CASCADE,
    nominee_name text NOT NULL,
    nominee_contact text NOT NULL,
    votes_required int NOT NULL,
    admin_override_decision text CHECK (admin_override_decision IN ('approved','rejected'))
);

CREATE INDEX IF NOT EXISTS idx_add_member_petitions_votes_req ON public.add_member_petitions(votes_required);
