-- 0013_lists.sql
-- Tables for dynamic list system

CREATE TABLE IF NOT EXISTS public.list_categories (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    created_by uuid NOT NULL REFERENCES public.profiles(id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.list_branches (
    id uuid PRIMARY KEY,
    category_id uuid NOT NULL REFERENCES public.list_categories(id) ON DELETE CASCADE,
    name text NOT NULL,
    mode text NOT NULL CHECK (mode IN ('archive','wishlist')),
    created_by uuid NOT NULL REFERENCES public.profiles(id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.list_items (
    id uuid PRIMARY KEY,
    branch_id uuid NOT NULL REFERENCES public.list_branches(id) ON DELETE CASCADE,
    name text NOT NULL,
    notes text,
    trip_id uuid REFERENCES public.trips(id),
    created_by uuid NOT NULL REFERENCES public.profiles(id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.list_item_ratings (
    id uuid PRIMARY KEY,
    item_id uuid NOT NULL REFERENCES public.list_items(id) ON DELETE CASCADE,
    member_id uuid NOT NULL REFERENCES public.profiles(id),
    rating smallint NOT NULL CHECK (rating >= 1 AND rating <= 8),
    review_text text,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(item_id, member_id)
);

-- View for average ratings per item
CREATE OR REPLACE VIEW public.list_item_average_ratings AS
SELECT
    item_id,
    AVG(rating)::numeric(3,2) AS average_rating,
    COUNT(*) AS rating_count
FROM public.list_item_ratings
GROUP BY item_id;
