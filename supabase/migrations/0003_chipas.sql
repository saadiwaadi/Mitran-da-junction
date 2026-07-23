-- 0003_chipas.sql
-- Create chipas table
CREATE TABLE IF NOT EXISTS public.chipas (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    description text NOT NULL,
    total_amount numeric(12,2) NOT NULL,
    currency text NOT NULL DEFAULT 'PKR',
    status text NOT NULL CHECK (status IN ('unsplit','split')) DEFAULT 'unsplit',
    created_by uuid NOT NULL REFERENCES public.profiles(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chipas_trip_id ON public.chipas(trip_id);
CREATE INDEX IF NOT EXISTS idx_chipas_created_by ON public.chipas(created_by);
