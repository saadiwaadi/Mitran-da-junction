-- 0008_add_member_petitions.sql
CREATE TABLE IF NOT EXISTS public.add_member_petitions (
    petition_id uuid PRIMARY KEY REFERENCES public.petitions(id) ON DELETE CASCADE,
    nominee_name text NOT NULL,
    nominee_contact text,
    votes_required int NOT NULL,
    admin_override_decision text CHECK (admin_override_decision IN ('approved', 'rejected'))
);
