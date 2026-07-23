-- 0001_profiles.sql
CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name text NOT NULL,
    is_admin boolean NOT NULL DEFAULT false,
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    must_change_password boolean NOT NULL DEFAULT true,
    theme_preference text NOT NULL DEFAULT 'dark' CHECK (theme_preference IN ('light', 'dark')),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Helper used throughout RLS policies to check the calling user's admin flag.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT COALESCE((SELECT is_admin FROM public.profiles WHERE id = auth.uid()), false);
$$;

CREATE INDEX IF NOT EXISTS idx_profiles_status ON public.profiles(status);
