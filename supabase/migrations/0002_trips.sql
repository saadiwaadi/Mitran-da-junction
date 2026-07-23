-- 0002_trips.sql
-- Create trips table
CREATE TABLE IF NOT EXISTS public.trips (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    description text,
    trip_date date,
    created_by uuid NOT NULL REFERENCES public.profiles(id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trips_created_by ON public.trips(created_by);
