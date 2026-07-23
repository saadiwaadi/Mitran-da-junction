-- 0019_resolve_clan_vote_threshold.sql
CREATE OR REPLACE FUNCTION public.resolve_clan_vote_threshold(p_petition_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    mb_record public.money_back_petitions%ROWTYPE;
    votes_poster int;
    votes_debtor int;
BEGIN
    SELECT * INTO mb_record FROM public.money_back_petitions WHERE petition_id = p_petition_id;
    IF mb_record IS NULL THEN
        RAISE EXCEPTION 'Money-back petition % not found', p_petition_id;
    END IF;
    IF mb_record.resolution_status <> 'escalated' THEN
        RETURN;
    END IF;

    SELECT COUNT(*) INTO votes_poster FROM public.clan_votes WHERE petition_id = p_petition_id AND vote_favor = 'poster';
    SELECT COUNT(*) INTO votes_debtor FROM public.clan_votes WHERE petition_id = p_petition_id AND vote_favor = 'debtor';

    IF votes_poster >= mb_record.escalation_votes_required THEN
        UPDATE public.money_back_petitions SET resolution_status = 'resolved_favor_poster' WHERE petition_id = p_petition_id;
        INSERT INTO public.settlements (id, debtor_id, creditor_id, amount, status, source_type, source_id)
        VALUES (gen_random_uuid(), mb_record.debtor_id, mb_record.creditor_id, mb_record.amount,
                'accepted', 'money_back_petition', mb_record.petition_id);
    ELSIF votes_debtor >= mb_record.escalation_votes_required THEN
        UPDATE public.money_back_petitions SET resolution_status = 'resolved_favor_debtor' WHERE petition_id = p_petition_id;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.trigger_resolve_clan_vote()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM public.resolve_clan_vote_threshold(NEW.petition_id);
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_clan_vote_insert ON public.clan_votes;
CREATE TRIGGER trg_clan_vote_insert
AFTER INSERT ON public.clan_votes
FOR EACH ROW EXECUTE FUNCTION public.trigger_resolve_clan_vote();
