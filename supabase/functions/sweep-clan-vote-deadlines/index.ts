// supabase/functions/sweep-clan-vote-deadlines/index.ts
// Finds escalated Money-back Petitions past their escalation deadline and
// flags each for admin review. Queries money_back_petitions, NOT clan_votes —
// clan_votes has no resolution_status or deadline_at columns.

import { serve } from "https://deno.land/x/sift@0.5.0/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

serve(async () => {
  const { data: overdue, error: fetchErr } = await supabase
    .from("money_back_petitions")
    .select("petition_id")
    .eq("resolution_status", "escalated")
    .lt("escalation_deadline_at", new Date().toISOString());

  if (fetchErr) {
    return new Response(JSON.stringify({ error: fetchErr.message }), { status: 500 });
  }

  for (const p of overdue) {
    const { error: rpcErr } = await supabase.rpc("resolve_clan_vote_deadline", {
      p_petition_id: p.petition_id,
    });
    if (rpcErr) {
      console.error("RPC error for", p.petition_id, rpcErr);
    }
  }

  return new Response(JSON.stringify({ success: true, processed: overdue.length }));
});
