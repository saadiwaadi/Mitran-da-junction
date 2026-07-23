// supabase/functions/sweep-money-back-deadlines/index.ts
import { serve } from "https://deno.land/x/sift@0.5.0/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

serve(async () => {
  // Find pending money‑back petitions past deadline
  const { data: overdue, error: fetchErr } = await supabase
    .from("money_back_petitions")
    .select("petition_id")
    .eq("resolution_status", "pending")
    .lt("deadline_at", new Date().toISOString());

  if (fetchErr) {
    return new Response(JSON.stringify({ error: fetchErr.message }), { status: 500 });
  }

  for (const p of overdue) {
    // Call a server‑side function that does the insert + update atomically
    const { error: rpcErr } = await supabase.rpc("auto_accept_money_back", { petition_id: p.petition_id });
    if (rpcErr) {
      console.error("RPC error for", p.petition_id, rpcErr);
    }
  }

  return new Response(JSON.stringify({ success: true, processed: overdue.length }));
});
