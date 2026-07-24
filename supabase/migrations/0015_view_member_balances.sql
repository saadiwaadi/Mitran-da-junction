-- 0015_view_member_balances.sql
-- View that aggregates accepted settlements into net balances per member pair.
-- This is the single source of truth for "who owes whom" — the frontend
-- queries this view rather than summing Chipas or settlements itself.

CREATE OR REPLACE VIEW public.member_balances AS
SELECT
    debtor_id,
    creditor_id,
    SUM(amount) AS net_owed
FROM public.settlements
WHERE status IN ('accepted', 'auto_accepted')
GROUP BY debtor_id, creditor_id;
