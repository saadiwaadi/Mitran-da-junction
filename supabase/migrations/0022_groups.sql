-- 0022_groups.sql
-- Add Groups container layer and update existing tables to scope by group_id.

-- 1. Add friend_code to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS friend_code text;

UPDATE public.profiles SET friend_code = LOWER(display_name);

-- Handle name duplicates by appending a suffix
UPDATE public.profiles p1 
SET friend_code = LOWER(display_name) || '-' || SUBSTRING(id::text, 1, 4)
WHERE EXISTS (
    SELECT 1 FROM public.profiles p2 
    WHERE p2.id <> p1.id AND LOWER(p2.display_name) = LOWER(p1.display_name)
);

UPDATE public.profiles SET friend_code = LOWER(display_name) WHERE friend_code IS NULL;
ALTER TABLE public.profiles ALTER COLUMN friend_code SET NOT NULL;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_friend_code_key UNIQUE (friend_code);

-- 2. Create groups table
CREATE TABLE IF NOT EXISTS public.groups (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    governance_type text NOT NULL CHECK (governance_type IN ('dictatorship', 'democracy')),
    founder_id uuid NOT NULL REFERENCES public.profiles(id),
    vote_threshold numeric(3,2) CHECK (vote_threshold >= 0.0 AND vote_threshold <= 1.0),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Create group_members table
CREATE TABLE IF NOT EXISTS public.group_members (
    group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('founder', 'admin', 'member')),
    joined_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (group_id, user_id)
);

-- 4. Create trip_members table
CREATE TABLE IF NOT EXISTS public.trip_members (
    trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (trip_id, user_id)
);

-- 5. Create list_category_members table
CREATE TABLE IF NOT EXISTS public.list_category_members (
    category_id uuid NOT NULL REFERENCES public.list_categories(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (category_id, user_id)
);

-- 6. Create sub-petition tables
CREATE TABLE IF NOT EXISTS public.member_add_petitions (
    petition_id uuid PRIMARY KEY REFERENCES public.petitions(id) ON DELETE CASCADE,
    nominee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    votes_required int NOT NULL
);

CREATE TABLE IF NOT EXISTS public.governance_change_petitions (
    petition_id uuid PRIMARY KEY REFERENCES public.petitions(id) ON DELETE CASCADE,
    new_governance_type text NOT NULL CHECK (new_governance_type IN ('dictatorship', 'democracy')),
    new_vote_threshold numeric(3,2) CHECK (new_vote_threshold >= 0.0 AND new_vote_threshold <= 1.0),
    votes_required int NOT NULL
);

-- 7. Extend petitions type check constraint
ALTER TABLE public.petitions DROP CONSTRAINT IF EXISTS petitions_type_check;
ALTER TABLE public.petitions ADD CONSTRAINT petitions_type_check CHECK (type IN ('trip_suggestion', 'add_member', 'money_back', 'member_add', 'governance_change'));

-- 8. Create default group and backfill existing data
DO $$
DECLARE
    v_founder_id uuid;
    v_group_id uuid := 'd0000000-0000-0000-0000-000000000001';
BEGIN
    SELECT id INTO v_founder_id FROM public.profiles ORDER BY is_admin DESC, created_at LIMIT 1;
    
    IF v_founder_id IS NOT NULL THEN
        -- Insert default group
        INSERT INTO public.groups (id, name, governance_type, founder_id, vote_threshold, created_at)
        VALUES (v_group_id, 'Default Clan', 'dictatorship', v_founder_id, NULL, now())
        ON CONFLICT (id) DO NOTHING;

        -- Insert all existing profiles into group_members
        INSERT INTO public.group_members (group_id, user_id, role, joined_at)
        SELECT v_group_id, id, 
               CASE 
                   WHEN id = v_founder_id THEN 'founder'::text
                   WHEN is_admin THEN 'admin'::text
                   ELSE 'member'::text
               END,
               created_at
        FROM public.profiles
        ON CONFLICT (group_id, user_id) DO NOTHING;
    END IF;
END $$;

-- 9. Add group_id to existing tables and backfill
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS group_id uuid REFERENCES public.groups(id) ON DELETE CASCADE;
UPDATE public.trips SET group_id = 'd0000000-0000-0000-0000-000000000001' WHERE group_id IS NULL;
ALTER TABLE public.trips ALTER COLUMN group_id SET NOT NULL;

ALTER TABLE public.list_categories ADD COLUMN IF NOT EXISTS group_id uuid REFERENCES public.groups(id) ON DELETE CASCADE;
UPDATE public.list_categories SET group_id = 'd0000000-0000-0000-0000-000000000001' WHERE group_id IS NULL;
ALTER TABLE public.list_categories ALTER COLUMN group_id SET NOT NULL;

ALTER TABLE public.kharchas ADD COLUMN IF NOT EXISTS group_id uuid REFERENCES public.groups(id) ON DELETE CASCADE;
UPDATE public.kharchas SET group_id = 'd0000000-0000-0000-0000-000000000001' WHERE group_id IS NULL;
ALTER TABLE public.kharchas ALTER COLUMN group_id SET NOT NULL;

ALTER TABLE public.petitions ADD COLUMN IF NOT EXISTS group_id uuid REFERENCES public.groups(id) ON DELETE CASCADE;
UPDATE public.petitions SET group_id = 'd0000000-0000-0000-0000-000000000001' WHERE group_id IS NULL;
ALTER TABLE public.petitions ALTER COLUMN group_id SET NOT NULL;

-- 10. Backfill trip and list category membership relationships
INSERT INTO public.trip_members (trip_id, user_id)
SELECT t.id, p.id FROM public.trips t CROSS JOIN public.profiles p
ON CONFLICT (trip_id, user_id) DO NOTHING;

INSERT INTO public.list_category_members (category_id, user_id)
SELECT c.id, p.id FROM public.list_categories c CROSS JOIN public.profiles p
ON CONFLICT (category_id, user_id) DO NOTHING;

-- 11. Enable Row-Level Security
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.list_category_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_add_petitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.governance_change_petitions ENABLE ROW LEVEL SECURITY;

-- 12. Create RLS Policies

-- Groups Policies
CREATE POLICY select_group_members ON public.groups
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.group_members WHERE group_id = id AND user_id = auth.uid()));

CREATE POLICY insert_group ON public.groups
    FOR INSERT WITH CHECK (founder_id = auth.uid());

CREATE POLICY update_group ON public.groups
    FOR UPDATE USING (EXISTS (SELECT 1 FROM public.group_members WHERE group_id = id AND user_id = auth.uid() AND role IN ('founder', 'admin')));

CREATE POLICY delete_group ON public.groups
    FOR DELETE USING (founder_id = auth.uid());

-- Group Members Policies
CREATE POLICY select_members ON public.group_members
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.group_members WHERE group_id = group_members.group_id AND user_id = auth.uid()));

CREATE POLICY insert_members ON public.group_members
    FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.group_members WHERE group_id = group_members.group_id AND user_id = auth.uid() AND role IN ('founder', 'admin')));

CREATE POLICY update_members ON public.group_members
    FOR UPDATE USING (EXISTS (SELECT 1 FROM public.group_members WHERE group_id = group_members.group_id AND user_id = auth.uid() AND role IN ('founder', 'admin')));

CREATE POLICY delete_members ON public.group_members
    FOR DELETE USING (
        user_id = auth.uid() OR 
        EXISTS (SELECT 1 FROM public.group_members WHERE group_id = group_members.group_id AND user_id = auth.uid() AND role IN ('founder', 'admin'))
    );

-- Trip Members & List Category Members Policies
CREATE POLICY select_trip_members ON public.trip_members
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.group_members gm JOIN public.trips t ON t.group_id = gm.group_id WHERE t.id = trip_id AND gm.user_id = auth.uid()));

CREATE POLICY manage_trip_members ON public.trip_members
    FOR ALL USING (EXISTS (SELECT 1 FROM public.group_members gm JOIN public.trips t ON t.group_id = gm.group_id WHERE t.id = trip_id AND gm.user_id = auth.uid()));

CREATE POLICY select_list_category_members ON public.list_category_members
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.group_members gm JOIN public.list_categories lc ON lc.group_id = gm.group_id WHERE lc.id = category_id AND gm.user_id = auth.uid()));

CREATE POLICY manage_list_category_members ON public.list_category_members
    FOR ALL USING (EXISTS (SELECT 1 FROM public.group_members gm JOIN public.list_categories lc ON lc.group_id = gm.group_id WHERE lc.id = category_id AND gm.user_id = auth.uid()));

-- Update policies on existing tables to enforce group membership scoping
DROP POLICY IF EXISTS select_all_active ON public.trips;
CREATE POLICY select_group_members ON public.trips
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.group_members WHERE group_id = trips.group_id AND user_id = auth.uid()));

DROP POLICY IF EXISTS select_all_active ON public.kharchas;
CREATE POLICY select_group_members ON public.kharchas
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.group_members WHERE group_id = kharchas.group_id AND user_id = auth.uid()));

DROP POLICY IF EXISTS select_all_active ON public.list_categories;
CREATE POLICY select_group_members ON public.list_categories
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.group_members WHERE group_id = list_categories.group_id AND user_id = auth.uid()));

DROP POLICY IF EXISTS select_own ON public.petitions;
CREATE POLICY select_group_members ON public.petitions
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.group_members WHERE group_id = petitions.group_id AND user_id = auth.uid()));
