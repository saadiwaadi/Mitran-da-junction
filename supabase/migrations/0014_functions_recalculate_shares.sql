-- 0014_functions_recalculate_shares.sql
-- Table for optional sponsorships (who covers a forgiven share)
CREATE TABLE IF NOT EXISTS public.chipa_sponsorships (
    id uuid PRIMARY KEY,
    chipa_participant_id uuid NOT NULL REFERENCES public.chipa_participants(id) ON DELETE CASCADE,
    sponsor_id uuid NOT NULL REFERENCES public.profiles(id),
    sponsor_amount numeric(12,2) -- NULL means even split among sponsors for this participant
);

CREATE INDEX IF NOT EXISTS idx_chipa_sponsorships_participant ON public.chipa_sponsorships(chipa_participant_id);
CREATE INDEX IF NOT EXISTS idx_chipa_sponsorships_sponsor ON public.chipa_sponsorships(sponsor_id);

-- Function to recalculate final_amount_owed for a given chipa
CREATE OR REPLACE FUNCTION public.recalculate_chipa_shares(p_chipa_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    v_total_amount numeric(12,2);
    v_partial_sum numeric(12,2) := 0;
    v_none_count int := 0;
    v_even_share numeric(12,2);
    rec RECORD;
    v_forgiven_amount numeric(12,2);
    v_sponsor_count int;
    v_share_per_sponsor numeric(12,2);
    sponsor_rec RECORD;
BEGIN
    -- Get total amount for the chipa
    SELECT total_amount INTO v_total_amount FROM public.chipas WHERE id = p_chipa_id;

    -- Sum partial overrides and count participants with no overrides (none, treat, let_off)
    FOR rec IN SELECT * FROM public.chipa_participants WHERE chipa_id = p_chipa_id LOOP
        IF rec.override_type = 'partial' THEN
            v_partial_sum := v_partial_sum + rec.override_value;
        ELSIF rec.override_type IN ('none', 'treat', 'let_off') THEN
            v_none_count := v_none_count + 1;
        END IF;
    END LOOP;

    -- Compute even share for 'none', 'treat', 'let_off' participants after accounting for partials
    IF v_none_count > 0 THEN
        v_even_share := (v_total_amount - v_partial_sum) / v_none_count;
    ELSE
        v_even_share := 0;
    END IF;

    -- Update participants basic shares (treat and let_off are set to 0 initially)
    UPDATE public.chipa_participants SET final_amount_owed =
        CASE
            WHEN override_type = 'partial' THEN override_value
            WHEN override_type IN ('treat','let_off') THEN 0
            WHEN override_type = 'none' THEN v_even_share
            ELSE 0
        END
        WHERE chipa_id = p_chipa_id;

    -- Handle sponsorships for forgiven participants (treat/let_off)
    FOR rec IN SELECT * FROM public.chipa_participants WHERE chipa_id = p_chipa_id AND override_type IN ('treat','let_off') LOOP
        v_forgiven_amount := v_even_share; -- they would have owed the even split share
        -- Find sponsors for this participant
        SELECT COUNT(*) INTO v_sponsor_count FROM public.chipa_sponsorships WHERE chipa_participant_id = rec.id;
        IF v_sponsor_count > 0 THEN
            -- Distribute forgiven amount to sponsors
            FOR sponsor_rec IN SELECT * FROM public.chipa_sponsorships WHERE chipa_participant_id = rec.id LOOP
                IF sponsor_rec.sponsor_amount IS NOT NULL THEN
                    v_share_per_sponsor := sponsor_rec.sponsor_amount;
                ELSE
                    v_share_per_sponsor := v_forgiven_amount / v_sponsor_count;
                END IF;
                -- Update sponsor's participant row if they are also a participant in this chipa
                UPDATE public.chipa_participants SET final_amount_owed = final_amount_owed + v_share_per_sponsor
                WHERE chipa_id = p_chipa_id AND member_id = sponsor_rec.sponsor_id;
            END LOOP;
        END IF;
    END LOOP;
END;
$$;

-- Trigger to recalculate shares after changes to participants or sponsorships
CREATE OR REPLACE FUNCTION public.trigger_recalc_chipa_shares()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    -- Prevent trigger recursion
    IF pg_trigger_depth() > 1 THEN
        RETURN NULL;
    END IF;

    IF TG_OP = 'DELETE' THEN
        PERFORM public.recalculate_chipa_shares(OLD.chipa_id);
        RETURN OLD;
    ELSE
        PERFORM public.recalculate_chipa_shares(NEW.chipa_id);
        RETURN NEW;
    END IF;
END;
$$;

-- Triggers on participants
DROP TRIGGER IF EXISTS trg_chipa_participants_change ON public.chipa_participants;
CREATE TRIGGER trg_chipa_participants_change
AFTER INSERT OR UPDATE OR DELETE ON public.chipa_participants
FOR EACH ROW EXECUTE FUNCTION public.trigger_recalc_chipa_shares();

-- Triggers on sponsorships
DROP TRIGGER IF EXISTS trg_chipa_sponsorships_change ON public.chipa_sponsorships;
CREATE TRIGGER trg_chipa_sponsorships_change
AFTER INSERT OR UPDATE OR DELETE ON public.chipa_sponsorships
FOR EACH ROW EXECUTE FUNCTION public.trigger_recalc_chipa_shares();
