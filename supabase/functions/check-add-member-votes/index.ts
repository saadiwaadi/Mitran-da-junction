// supabase/functions/check-add-member-votes/index.ts
import { serve } from "https://deno.land/x/sift@0.5.0/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

serve(async () => {
  // Get all pending add‑member petitions that have no admin override
  const { data: petitions, error } = await supabase
    .from("add_member_petitions")
    .select("petition_id, votes_required")
    .is("admin_override_decision", null);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  for (const p of petitions) {
    // Count positive votes
    const { data: votes, error: vErr } = await supabase
      .from("petition_votes")
      .select("id")
      .eq("petition_id", p.petition_id)
      .eq("vote", true);
    if (vErr) continue;

    if (votes.length >= p.votes_required) {
      // Resolve petition – set status to accepted; admin will later create the account
      await supabase
        .from("petitions")
        .update({ status: "accepted" })
        .eq("id", p.petition_id);
    }
  }

  return new Response(JSON.stringify({ success: true, processed: petitions.length }));
});
