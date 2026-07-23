-- 0020_resolve_clan_vote_deadline.sql
-- Checks the ESCALATION deadline on an already-escalated dispute — never
-- auto-favors a side on timeout, only flags for admin manual resolution.
CREATE OR REPLACE FUNCTION public.resolve_clan_vote_deadline(p_petition_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    UPDATE public.money_back_petitions
    SET resolution_status = 'needs_admin_review'
    WHERE petition_id = p_petition_id
      AND resolution_status = 'escalated'
      AND escalation_deadline_at IS NOT NULL
      AND escalation_deadline_at < now();
END;
$$;
