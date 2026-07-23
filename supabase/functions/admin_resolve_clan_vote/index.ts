// supabase/functions/admin_resolve_clan_vote/index.ts
import { serve } from "https://deno.land/x/sift@0.5.0/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace("Bearer ", "");

  const { data: userInfo, error: userErr } = await supabase.auth.getUser(token);
  if (userErr) {
    return new Response(JSON.stringify({ error: "Invalid token" }), { status: 401 });
  }

  const { data: adminRow, error: adminErr } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", userInfo?.user?.id)
    .single();
  if (adminErr || !adminRow?.is_admin) {
    return new Response(JSON.stringify({ error: "Admin rights required" }), { status: 403 });
  }

  const body = await req.json();
  const { petition_id, favor } = body; // favor: "poster" or "debtor"

  if (favor !== "poster" && favor !== "debtor") {
    return new Response(JSON.stringify({ error: "favor must be 'poster' or 'debtor'" }), { status: 400 });
  }

  const { error: rpcErr } = await supabase.rpc("admin_resolve_clan_vote_tx", {
    p_petition_id: petition_id,
    p_favor: favor,
  });

  if (rpcErr) {
    return new Response(JSON.stringify({ error: rpcErr.message }), { status: 500 });
  }

  return new Response(JSON.stringify({ success: true, new_status: favor === "poster" ? "resolved_favor_poster" : "resolved_favor_debtor" }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
