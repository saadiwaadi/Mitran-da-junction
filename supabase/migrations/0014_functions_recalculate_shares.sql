-- 0014_functions_recalculate_shares.sql
--
-- Fixes baked in (see Phase 1 Checkpoint, Known Gotchas §5, items 5-9, 11):
--   - Even-share calc includes treat/let_off in the denominator, so
--     forgiven amounts are ABSORBED by the payer(s), never redistributed
--     onto other participants.
--   - Trigger on chipa_participants only fires on INSERT/DELETE and on
--     changes to override_type/override_value — not a bare UPDATE — so the
--     function's own write to final_amount_owed never re-triggers itself.
--   - chipa_sponsorships has no chipa_id column (only chipa_participant_id)
--     — its trigger resolves chipa_id via a join, and uses OLD on DELETE.
--   - Sponsor updates join on chipa_participants.member_id, not .id.
--   - sponsor_rec is properly declared.
--
-- ASSUMPTION: a sponsor must already be a chipa_participant on this Chipa
-- for their sponsorship to register. If not, the sponsor UPDATE matches
-- zero rows. Auto-creating a participant row for a non-participant sponsor
-- would need its own recursion-safe handling — deliberately out of scope
-- unless explicitly requested.

CREATE OR REPLACE FUNCTION public.recalculate_chipa_shares(p_chipa_id uuid)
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
    SELECT total_amount INTO v_total_amount FROM public.chipas WHERE id = p_chipa_id;

    FOR rec IN SELECT * FROM public.chipa_participants WHERE chipa_id = p_chipa_id LOOP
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

    UPDATE public.chipa_participants SET final_amount_owed =
        CASE
            WHEN override_type = 'partial' THEN override_value
            WHEN override_type IN ('treat', 'let_off') THEN 0
            WHEN override_type = 'none' THEN v_even_share
            ELSE 0
        END
        WHERE chipa_id = p_chipa_id;

    FOR rec IN
        SELECT * FROM public.chipa_participants
        WHERE chipa_id = p_chipa_id AND override_type IN ('treat', 'let_off')
    LOOP
        SELECT COUNT(*) INTO v_sponsor_count
        FROM public.chipa_sponsorships
        WHERE chipa_participant_id = rec.id;

        IF v_sponsor_count > 0 THEN
            FOR sponsor_rec IN
                SELECT * FROM public.chipa_sponsorships
                WHERE chipa_participant_id = rec.id
            LOOP
                IF sponsor_rec.sponsor_amount IS NOT NULL THEN
                    v_share_per_sponsor := sponsor_rec.sponsor_amount;
                ELSE
                    v_share_per_sponsor := v_even_share / v_sponsor_count;
                END IF;

                UPDATE public.chipa_participants
                SET final_amount_owed = final_amount_owed + v_share_per_sponsor
                WHERE chipa_id = p_chipa_id
                  AND member_id = sponsor_rec.sponsor_id;
            END LOOP;
        END IF;
    END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.trigger_recalc_chipa_shares()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        PERFORM public.recalculate_chipa_shares(OLD.chipa_id);
        RETURN OLD;
    ELSE
        PERFORM public.recalculate_chipa_shares(NEW.chipa_id);
        RETURN NEW;
    END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_chipa_participants_change ON public.chipa_participants;
CREATE TRIGGER trg_chipa_participants_change
AFTER INSERT OR DELETE OR UPDATE OF override_type, override_value
ON public.chipa_participants
FOR EACH ROW EXECUTE FUNCTION public.trigger_recalc_chipa_shares();

CREATE OR REPLACE FUNCTION public.trigger_recalc_chipa_shares_from_sponsorship()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_chipa_id uuid;
    v_participant_id uuid;
BEGIN
    v_participant_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.chipa_participant_id ELSE NEW.chipa_participant_id END;

    SELECT chipa_id INTO v_chipa_id
    FROM public.chipa_participants
    WHERE id = v_participant_id;

    IF v_chipa_id IS NOT NULL THEN
        PERFORM public.recalculate_chipa_shares(v_chipa_id);
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_chipa_sponsorships_change ON public.chipa_sponsorships;
CREATE TRIGGER trg_chipa_sponsorships_change
AFTER INSERT OR UPDATE OR DELETE ON public.chipa_sponsorships
FOR EACH ROW EXECUTE FUNCTION public.trigger_recalc_chipa_shares_from_sponsorship();
