-- admin_resolve_clan_vote_tx.sql
-- Atomic RPC to resolve a clan vote petition and optionally create settlement.

CREATE OR REPLACE FUNCTION public.admin_resolve_clan_vote_tx(
    p_petition_id uuid,
    p_favor text  -- 'poster' or 'debtor'
)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    mb_record public.money_back_petitions%ROWTYPE;
BEGIN
    IF p_favor NOT IN ('poster', 'debtor') THEN
        RAISE EXCEPTION 'p_favor must be ''poster'' or ''debtor'', got %', p_favor;
    END IF;

    SELECT * INTO mb_record
    FROM public.money_back_petitions
    WHERE petition_id = p_petition_id;

    IF mb_record IS NULL THEN
        RAISE EXCEPTION 'Money-back petition % not found', p_petition_id;
    END IF;

    IF p_favor = 'poster' THEN
        UPDATE public.money_back_petitions
        SET resolution_status = 'resolved_favor_poster'
        WHERE petition_id = p_petition_id;

        INSERT INTO public.settlements (
            id, debtor_id, creditor_id, amount, status,
            source_type, source_id
        ) VALUES (
            gen_random_uuid(),
            mb_record.debtor_id,
            mb_record.creditor_id,
            mb_record.amount,
            'accepted',
            'money_back_petition',
            mb_record.petition_id
        );
    ELSE
        UPDATE public.money_back_petitions
        SET resolution_status = 'resolved_favor_debtor'
        WHERE petition_id = p_petition_id;
        -- No settlement inserted for debtor favor.
    END IF;
END;
$$;
