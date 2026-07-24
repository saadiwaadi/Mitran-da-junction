-- 0016_rls_policies.sql
-- SELECT policies use "any active member can read" for shared data — NOT
-- created_by = auth.uid(), which would make shared data invisible to
-- everyone except its creator (a bug caught and fixed earlier).

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN (
    SELECT tablename FROM pg_tables WHERE schemaname='public'
  ) LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', r.tablename);
  END LOOP;
END $$;

-- ===== SELECT =====
CREATE POLICY select_own ON public.profiles
    FOR SELECT USING (id = auth.uid() AND status = 'active');

CREATE POLICY select_all_active ON public.trips
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_all_active ON public.chipas
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_all_active ON public.chipa_payers
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_all_active ON public.chipa_participants
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_all_active ON public.chipa_sponsorships
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_own ON public.settlements
    FOR SELECT USING (debtor_id = auth.uid() OR creditor_id = auth.uid() OR is_admin());

CREATE POLICY select_own ON public.petitions
    FOR SELECT USING (
        raised_by = auth.uid() OR is_admin()
        OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active')
    );

CREATE POLICY select_own ON public.trip_suggestion_status
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_own ON public.add_member_petitions
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_own ON public.petition_votes
    FOR SELECT USING (voter_id = auth.uid() OR is_admin());

CREATE POLICY select_own ON public.money_back_petitions
    FOR SELECT USING (
        (visibility = 'private' AND (debtor_id = auth.uid() OR creditor_id = auth.uid()))
        OR visibility = 'witnessed'
        OR is_admin()
    );

CREATE POLICY select_own ON public.witness_actions
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_own ON public.clan_votes
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_all_active ON public.list_categories
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_all_active ON public.list_branches
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_all_active ON public.list_items
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

CREATE POLICY select_all_active ON public.list_item_ratings
    FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'));

-- ===== INSERT =====
CREATE POLICY insert_own ON public.profiles FOR INSERT WITH CHECK (id = auth.uid());
CREATE POLICY insert_own ON public.trips FOR INSERT WITH CHECK (created_by = auth.uid());
CREATE POLICY insert_own ON public.chipas FOR INSERT WITH CHECK (created_by = auth.uid());
CREATE POLICY insert_own ON public.chipa_payers FOR INSERT WITH CHECK (member_id = auth.uid() OR EXISTS (SELECT 1 FROM public.chipas c WHERE c.id = chipa_id AND c.created_by = auth.uid()));
CREATE POLICY insert_own ON public.chipa_participants FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.chipas c WHERE c.id = chipa_id AND c.created_by = auth.uid()) OR member_id = auth.uid());
CREATE POLICY insert_own ON public.chipa_sponsorships FOR INSERT WITH CHECK (sponsor_id = auth.uid());
CREATE POLICY insert_own ON public.settlements FOR INSERT WITH CHECK (debtor_id = auth.uid() AND status = 'pending');
CREATE POLICY insert_own ON public.petitions FOR INSERT WITH CHECK (raised_by = auth.uid());
CREATE POLICY insert_own ON public.trip_suggestion_status FOR INSERT WITH CHECK (member_id = auth.uid());
CREATE POLICY insert_own ON public.add_member_petitions FOR INSERT WITH CHECK (is_admin() OR EXISTS (SELECT 1 FROM public.petitions p WHERE p.id = petition_id AND p.raised_by = auth.uid()));
CREATE POLICY insert_own ON public.petition_votes FOR INSERT WITH CHECK (voter_id = auth.uid());
CREATE POLICY insert_own ON public.money_back_petitions FOR INSERT WITH CHECK (creditor_id = auth.uid());
CREATE POLICY insert_own ON public.witness_actions FOR INSERT WITH CHECK (witness_id = auth.uid());
CREATE POLICY insert_own ON public.clan_votes FOR INSERT WITH CHECK (voter_id = auth.uid());
CREATE POLICY insert_own ON public.list_categories FOR INSERT WITH CHECK (created_by = auth.uid());
CREATE POLICY insert_own ON public.list_branches FOR INSERT WITH CHECK (created_by = auth.uid());
CREATE POLICY insert_own ON public.list_items FOR INSERT WITH CHECK (created_by = auth.uid());
CREATE POLICY insert_own ON public.list_item_ratings FOR INSERT WITH CHECK (member_id = auth.uid());

-- ===== UPDATE =====
CREATE POLICY update_owner ON public.profiles FOR UPDATE USING (id = auth.uid());
CREATE POLICY update_owner ON public.trips FOR UPDATE USING (created_by = auth.uid() OR is_admin());
CREATE POLICY update_owner ON public.chipas FOR UPDATE USING (created_by = auth.uid() OR is_admin());
CREATE POLICY update_owner ON public.chipa_payers FOR UPDATE USING (member_id = auth.uid() OR is_admin());
CREATE POLICY update_owner ON public.chipa_participants FOR UPDATE USING (member_id = auth.uid() OR EXISTS (SELECT 1 FROM public.chipas c WHERE c.id = chipa_id AND c.created_by = auth.uid()) OR is_admin());
CREATE POLICY update_owner ON public.chipa_sponsorships FOR UPDATE USING (sponsor_id = auth.uid());
CREATE POLICY update_owner ON public.settlements FOR UPDATE USING ((debtor_id = auth.uid() AND status = 'pending') OR is_admin());
CREATE POLICY update_owner ON public.petitions FOR UPDATE USING (raised_by = auth.uid() OR is_admin());
CREATE POLICY update_owner ON public.trip_suggestion_status FOR UPDATE USING (member_id = auth.uid());
CREATE POLICY admin_override ON public.add_member_petitions FOR UPDATE USING (is_admin());
CREATE POLICY update_owner ON public.petition_votes FOR UPDATE USING (voter_id = auth.uid());
CREATE POLICY admin_override ON public.money_back_petitions FOR UPDATE USING (is_admin() OR debtor_id = auth.uid() OR creditor_id = auth.uid());
CREATE POLICY update_owner ON public.witness_actions FOR UPDATE USING (witness_id = auth.uid());
CREATE POLICY update_owner ON public.clan_votes FOR UPDATE USING (voter_id = auth.uid());
CREATE POLICY update_owner ON public.list_categories FOR UPDATE USING (created_by = auth.uid());
CREATE POLICY update_owner ON public.list_branches FOR UPDATE USING (created_by = auth.uid());
CREATE POLICY update_owner ON public.list_items FOR UPDATE USING (created_by = auth.uid());
CREATE POLICY update_owner ON public.list_item_ratings FOR UPDATE USING (member_id = auth.uid());

-- ===== DELETE =====
CREATE POLICY delete_owner ON public.profiles FOR DELETE USING (id = auth.uid());
CREATE POLICY delete_owner ON public.trips FOR DELETE USING (created_by = auth.uid() OR is_admin());
CREATE POLICY delete_owner ON public.chipas FOR DELETE USING (created_by = auth.uid() OR is_admin());
CREATE POLICY delete_owner ON public.chipa_payers FOR DELETE USING (member_id = auth.uid() OR is_admin());
CREATE POLICY delete_owner ON public.chipa_participants FOR DELETE USING (member_id = auth.uid() OR is_admin());
CREATE POLICY delete_owner ON public.chipa_sponsorships FOR DELETE USING (sponsor_id = auth.uid());
CREATE POLICY delete_owner ON public.settlements FOR DELETE USING (is_admin());
CREATE POLICY delete_owner ON public.petitions FOR DELETE USING (raised_by = auth.uid() OR is_admin());
CREATE POLICY delete_owner ON public.trip_suggestion_status FOR DELETE USING (member_id = auth.uid());
CREATE POLICY delete_owner ON public.add_member_petitions FOR DELETE USING (is_admin());
CREATE POLICY delete_owner ON public.petition_votes FOR DELETE USING (voter_id = auth.uid());
CREATE POLICY delete_owner ON public.money_back_petitions FOR DELETE USING (is_admin());
CREATE POLICY delete_owner ON public.witness_actions FOR DELETE USING (witness_id = auth.uid());
CREATE POLICY delete_owner ON public.clan_votes FOR DELETE USING (voter_id = auth.uid());
CREATE POLICY delete_owner ON public.list_categories FOR DELETE USING (created_by = auth.uid());
CREATE POLICY delete_owner ON public.list_branches FOR DELETE USING (created_by = auth.uid());
CREATE POLICY delete_owner ON public.list_items FOR DELETE USING (created_by = auth.uid());
CREATE POLICY delete_owner ON public.list_item_ratings FOR DELETE USING (member_id = auth.uid());
