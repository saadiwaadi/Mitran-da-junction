-- 0021_rename_chipa_to_kharcha.sql

-- 1. Drop old triggers on original tables
DROP TRIGGER IF EXISTS trg_chipa_participants_change ON public.chipa_participants;
DROP TRIGGER IF EXISTS trg_chipa_sponsorships_change ON public.chipa_sponsorships;

-- 2. Drop old functions
DROP FUNCTION IF EXISTS public.trigger_recalc_chipa_shares_from_sponsorship();
DROP FUNCTION IF EXISTS public.trigger_recalc_chipa_shares();
DROP FUNCTION IF EXISTS public.recalculate_chipa_shares(uuid);

-- 3. Drop old policies
DROP POLICY IF EXISTS select_all_active ON public.chipas;
DROP POLICY IF EXISTS select_all_active ON public.chipa_payers;
DROP POLICY IF EXISTS select_all_active ON public.chipa_participants;
DROP POLICY IF EXISTS select_all_active ON public.chipa_sponsorships;

DROP POLICY IF EXISTS insert_own ON public.chipas;
DROP POLICY IF EXISTS insert_own ON public.chipa_payers;
DROP POLICY IF EXISTS insert_own ON public.chipa_participants;
DROP POLICY IF EXISTS insert_own ON public.chipa_sponsorships;

DROP POLICY IF EXISTS update_owner ON public.chipas;
DROP POLICY IF EXISTS update_owner ON public.chipa_payers;
DROP POLICY IF EXISTS update_owner ON public.chipa_participants;
DROP POLICY IF EXISTS update_owner ON public.chipa_sponsorships;

DROP POLICY IF EXISTS delete_owner ON public.chipas;
DROP POLICY IF EXISTS delete_owner ON public.chipa_payers;
DROP POLICY IF EXISTS delete_owner ON public.chipa_participants;
DROP POLICY IF EXISTS delete_owner ON public.chipa_sponsorships;

-- 4. Rename tables
ALTER TABLE IF EXISTS public.chipas RENAME TO kharchas;
ALTER TABLE IF EXISTS public.chipa_payers RENAME TO kharcha_payers;
ALTER TABLE IF EXISTS public.chipa_participants RENAME TO kharcha_participants;
ALTER TABLE IF EXISTS public.chipa_sponsorships RENAME TO kharcha_sponsorships;

-- 5. Rename columns
ALTER TABLE IF EXISTS public.kharcha_payers RENAME COLUMN chipa_id TO kharcha_id;
ALTER TABLE IF EXISTS public.kharcha_participants RENAME COLUMN chipa_id TO kharcha_id;
ALTER TABLE IF EXISTS public.kharcha_sponsorships RENAME COLUMN chipa_participant_id TO kharcha_participant_id;

-- 6. Add duration column to trips (integer, default 3)
ALTER TABLE IF EXISTS public.trips ADD COLUMN IF NOT EXISTS duration integer NOT NULL DEFAULT 3;

-- 7. Update settlements source_type constraint and literal data
ALTER TABLE public.settlements DROP CONSTRAINT IF EXISTS settlements_source_type_check;
UPDATE public.settlements SET source_type = 'kharcha' WHERE source_type = 'chipa';
ALTER TABLE public.settlements ADD CONSTRAINT settlements_source_type_check CHECK (source_type IN ('kharcha', 'money_back_petition'));

-- 8. Enable RLS on renamed tables
ALTER TABLE public.kharchas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kharcha_payers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kharcha_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kharcha_sponsorships ENABLE ROW LEVEL SECURITY;

-- 9. Create new RLS policies
CREATE POLICY select_all_active ON public.kharchas
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_all_active ON public.kharcha_payers
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_all_active ON public.kharcha_participants
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_all_active ON public.kharcha_sponsorships
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY insert_own ON public.kharchas FOR INSERT WITH CHECK (created_by = auth.uid());
CREATE POLICY insert_own ON public.kharcha_payers FOR INSERT WITH CHECK (member_id = auth.uid() OR EXISTS (SELECT 1 FROM public.kharchas c WHERE c.id = kharcha_id AND c.created_by = auth.uid()));
CREATE POLICY insert_own ON public.kharcha_participants FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.kharchas c WHERE c.id = kharcha_id AND c.created_by = auth.uid()) OR member_id = auth.uid());
CREATE POLICY insert_own ON public.kharcha_sponsorships FOR INSERT WITH CHECK (sponsor_id = auth.uid());

CREATE POLICY update_owner ON public.kharchas FOR UPDATE USING (created_by = auth.uid() OR is_admin());
CREATE POLICY update_owner ON public.kharcha_payers FOR UPDATE USING (member_id = auth.uid() OR is_admin());
CREATE POLICY update_owner ON public.kharcha_participants FOR UPDATE USING (member_id = auth.uid() OR EXISTS (SELECT 1 FROM public.kharchas c WHERE c.id = kharcha_id AND c.created_by = auth.uid()) OR is_admin());
CREATE POLICY update_owner ON public.kharcha_sponsorships FOR UPDATE USING (sponsor_id = auth.uid());

CREATE POLICY delete_owner ON public.kharchas FOR DELETE USING (created_by = auth.uid() OR is_admin());
CREATE POLICY delete_owner ON public.kharcha_payers FOR DELETE USING (member_id = auth.uid() OR is_admin());
CREATE POLICY delete_owner ON public.kharcha_participants FOR DELETE USING (member_id = auth.uid() OR is_admin());
CREATE POLICY delete_owner ON public.kharcha_sponsorships FOR DELETE USING (sponsor_id = auth.uid());

-- 10. Define new functions and triggers
CREATE OR REPLACE FUNCTION public.recalculate_kharcha_shares(p_kharcha_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    v_total_amount   numeric(12,2);
    v_partial_sum    numeric(12,2) := 0;
    v_none_count     int := 0;
    v_forgiven_count int := 0;
    v_slot_count     int;
    v_even_share     numeric(12,2);
    rec              RECORD;
    sponsor_rec      RECORD;
    v_sponsor_count  int;
    v_share_per_sponsor numeric(12,2);
BEGIN
    SELECT total_amount INTO v_total_amount FROM public.kharchas WHERE id = p_kharcha_id;

    FOR rec IN SELECT * FROM public.kharcha_participants WHERE kharcha_id = p_kharcha_id LOOP
        IF rec.override_type = 'partial' THEN
            v_partial_sum := v_partial_sum + rec.override_value;
        ELSIF rec.override_type = 'none' THEN
            v_none_count := v_none_count + 1;
        ELSIF rec.override_type IN ('treat', 'let_off') THEN
            v_forgiven_count := v_forgiven_count + 1;
        END IF;
    END LOOP;

    v_slot_count := v_none_count + v_forgiven_count;

    IF v_slot_count > 0 THEN
        v_even_share := (v_total_amount - v_partial_sum) / v_slot_count;
    ELSE
        v_even_share := 0;
    END IF;

    UPDATE public.kharcha_participants SET final_amount_owed =
        CASE
            WHEN override_type = 'partial' THEN override_value
            WHEN override_type IN ('treat', 'let_off') THEN 0
            WHEN override_type = 'none' THEN v_even_share
            ELSE 0
        END
        WHERE kharcha_id = p_kharcha_id;

    FOR rec IN
        SELECT * FROM public.kharcha_participants
        WHERE kharcha_id = p_kharcha_id AND override_type IN ('treat', 'let_off')
    LOOP
        SELECT COUNT(*) INTO v_sponsor_count
        FROM public.kharcha_sponsorships
        WHERE kharcha_participant_id = rec.id;

        IF v_sponsor_count > 0 THEN
            FOR sponsor_rec IN
                SELECT * FROM public.kharcha_sponsorships
                WHERE kharcha_participant_id = rec.id
            LOOP
                IF sponsor_rec.sponsor_amount IS NOT NULL THEN
                    v_share_per_sponsor := sponsor_rec.sponsor_amount;
                ELSE
                    v_share_per_sponsor := v_even_share / v_sponsor_count;
                END IF;

                UPDATE public.kharcha_participants
                SET final_amount_owed = final_amount_owed + v_share_per_sponsor
                WHERE kharcha_id = p_kharcha_id
                  AND member_id = sponsor_rec.sponsor_id;
            END LOOP;
        END IF;
    END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.trigger_recalc_kharcha_shares()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        PERFORM public.recalculate_kharcha_shares(OLD.kharcha_id);
        RETURN OLD;
    ELSE
        PERFORM public.recalculate_kharcha_shares(NEW.kharcha_id);
        RETURN NEW;
    END IF;
END;
$$;

CREATE TRIGGER trg_kharcha_participants_change
AFTER INSERT OR DELETE OR UPDATE OF override_type, override_value
ON public.kharcha_participants
FOR EACH ROW EXECUTE FUNCTION public.trigger_recalc_kharcha_shares();

CREATE OR REPLACE FUNCTION public.trigger_recalc_kharcha_shares_from_sponsorship()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_kharcha_id uuid;
    v_participant_id uuid;
BEGIN
    v_participant_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.kharcha_participant_id ELSE NEW.kharcha_participant_id END;

    SELECT kharcha_id INTO v_kharcha_id
    FROM public.kharcha_participants
    WHERE id = v_participant_id;

    IF v_kharcha_id IS NOT NULL THEN
        PERFORM public.recalculate_kharcha_shares(v_kharcha_id);
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$;

CREATE TRIGGER trg_kharcha_sponsorships_change
AFTER INSERT OR UPDATE OR DELETE ON public.kharcha_sponsorships
FOR EACH ROW EXECUTE FUNCTION public.trigger_recalc_kharcha_shares_from_sponsorship();
