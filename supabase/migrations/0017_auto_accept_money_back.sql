-- 0017_auto_accept_money_back.sql
-- RPC that auto-accepts an overdue money-back petition in a single transaction:
-- inserts the resulting settlement (already-resolved, so deadline_at is left
-- NULL — see the 0005_settlements.sql fix making that column nullable) and
-- updates the petition status atomically.

CREATE OR REPLACE FUNCTION public.auto_accept_money_back(p_petition_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    mb_record public.money_back_petitions%ROWTYPE;
BEGIN
    SELECT * INTO mb_record
    FROM public.money_back_petitions
    WHERE petition_id = p_petition_id;

    IF mb_record IS NULL THEN
        RAISE EXCEPTION 'Money-back petition % not found', p_petition_id;
    END IF;

    INSERT INTO public.settlements (
        id, debtor_id, creditor_id, amount, status,
        source_type, source_id
    ) VALUES (
        gen_random_uuid(),
        mb_record.debtor_id,
        mb_record.creditor_id,
        mb_record.amount,
        'auto_accepted',
        'money_back_petition',
        mb_record.petition_id
    );

    UPDATE public.money_back_petitions
    SET resolution_status = 'auto_accepted'
    WHERE petition_id = p_petition_id;
END;
$$;
