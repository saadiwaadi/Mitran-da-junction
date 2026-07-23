-- 0001_profiles.sql
-- Create profiles table extending auth.users
CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id),
    display_name text,
    is_admin boolean NOT NULL DEFAULT false,
    status text NOT NULL DEFAULT 'active',
    must_change_password boolean NOT NULL DEFAULT true,
    theme_preference text NOT NULL DEFAULT 'dark',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_status ON public.profiles(status);

-- Helper function to check admin
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER AS $$
    SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true);
$$;
