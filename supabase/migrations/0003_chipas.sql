-- 0003_chipas.sql
CREATE TABLE IF NOT EXISTS public.chipas (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    description text,
    total_amount numeric(12,2) NOT NULL,
    currency text NOT NULL DEFAULT 'PKR',
    status text NOT NULL DEFAULT 'unsplit' CHECK (status IN ('unsplit', 'split')),
    created_by uuid NOT NULL REFERENCES public.profiles(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chipas_trip ON public.chipas(trip_id);
