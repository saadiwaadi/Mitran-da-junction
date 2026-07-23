-- 0020_resolve_clan_vote_deadline.sql (corrected)
-- Called per-petition by sweep-clan-vote-deadlines with { petition_id }.
-- Checks the ESCALATION deadline on an already‑escalated dispute — this is
-- a distinct stage from the original 24h accept/reject window, which is
-- handled separately by auto_accept_money_back. Mixing these two up means
-- two cron jobs race over the same rows, so the condition below must stay
-- scoped to resolution_status = 'escalated' only.

CREATE OR REPLACE FUNCTION public.resolve_clan_vote_deadline(p_petition_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    UPDATE public.money_back_petitions
    SET resolution_status = 'needs_admin_review'
    WHERE petition_id = p_petition_id
      AND resolution_status = 'escalated'
      AND escalation_deadline_at IS NOT NULL
      AND escalation_deadline_at < now();
    -- No side is favored on timeout. Admin resolves manually via
    -- admin_resolve_clan_vote_tx(), which mirrors resolve_clan_vote_threshold's
    -- settlement‑creation logic for the favor_poster case.
END;
$$;
