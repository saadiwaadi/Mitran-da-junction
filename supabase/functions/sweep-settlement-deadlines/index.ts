// supabase/functions/sweep-settlement-deadlines/index.ts
// Auto-accepts pending Chipa-sourced settlements whose 48h deadline has passed.

import { serve } from "https://deno.land/x/sift@0.5.0/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

serve(async () => {
  const { error } = await supabase
    .from("settlements")
    .update({
      status: "auto_accepted",
      resolved_at: new Date().toISOString(),
    })
    .eq("status", "pending")
    .lt("deadline_at", new Date().toISOString());

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  return new Response(JSON.stringify({ success: true }));
});
