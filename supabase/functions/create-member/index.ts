// supabase/functions/create-member/index.ts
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

  // Verify caller is an admin via profiles table (service role client)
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
  const { email, password, display_name } = body;

  // Create the auth user (service role)
  const { data: created, error: createErr } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (createErr) {
    return new Response(JSON.stringify({ error: createErr.message }), { status: 400 });
  }

  // Insert profile row linked to the new auth user
  const { error: profileErr } = await supabase.from("profiles").insert([{
    id: created.user.id,
    display_name,
    is_admin: false,
    status: "active",
    must_change_password: true,
    theme_preference: "dark",
  }]);

  if (profileErr) {
    // Roll back the auth user if profile insert fails
    await supabase.auth.admin.deleteUser(created.user.id);
    return new Response(JSON.stringify({ error: profileErr.message }), { status: 500 });
  }

  return new Response(JSON.stringify({ success: true, user_id: created.user.id }), {
    status: 201,
    headers: { "Content-Type": "application/json" },
  });
});
