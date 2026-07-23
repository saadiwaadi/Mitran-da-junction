-- 0006_petitions_core.sql
-- Core petitions table shared by all petition types
CREATE TABLE IF NOT EXISTS public.petitions (
    id uuid PRIMARY KEY,
    type text NOT NULL CHECK (type IN ('trip_suggestion','add_member','money_back')),
    raised_by uuid NOT NULL REFERENCES public.profiles(id),
    title text NOT NULL,
    description text,
    status text NOT NULL DEFAULT 'pending',
    created_at timestamptz NOT NULL DEFAULT now(),
    resolved_at timestamptz,
    resolved_by uuid REFERENCES public.profiles(id)
);

CREATE INDEX IF NOT EXISTS idx_petitions_raised_by ON public.petitions(raised_by);
CREATE INDEX IF NOT EXISTS idx_petitions_type ON public.petitions(type);
