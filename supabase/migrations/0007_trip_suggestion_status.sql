-- 0007_trip_suggestion_status.sql
-- Table for live status of trip suggestions
CREATE TABLE IF NOT EXISTS public.trip_suggestion_status (
    id uuid PRIMARY KEY,
    petition_id uuid NOT NULL REFERENCES public.petitions(id) ON DELETE CASCADE,
    member_id uuid NOT NULL REFERENCES public.profiles(id),
    status text NOT NULL CHECK (status IN ('on_scene','miss','soch_raha_houn')),
    contribution_note text,
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(petition_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_trip_suggestion_status_petition ON public.trip_suggestion_status(petition_id);
CREATE INDEX IF NOT EXISTS idx_trip_suggestion_status_member ON public.trip_suggestion_status(member_id);
