// scripts/bootstrap-admin.ts
// One-off script to create the initial admin user after a DB reset.
// Run manually with `deno run -A scripts/bootstrap-admin.ts`.
// NOT deployed as an Edge Function — never runs automatically.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const ADMIN_EMAIL = Deno.env.get("ADMIN_EMAIL");
const ADMIN_PASSWORD = Deno.env.get("ADMIN_PASSWORD");
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD env vars before running this script.");
  Deno.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function main() {
  const { data: created, error: createErr } = await supabase.auth.admin.createUser({
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    email_confirm: true,
  });
  if (createErr) {
    console.error("Failed to create admin auth user:", createErr.message);
    Deno.exit(1);
  }

  const { error: profileErr } = await supabase.from("profiles").insert([{
    id: created.user.id,
    display_name: "Admin",
    is_admin: true,
    status: "active",
    must_change_password: true,
    theme_preference: "dark",
  }]);

  if (profileErr) {
    console.error("Failed to insert admin profile row:", profileErr.message);
    await supabase.auth.admin.deleteUser(created.user.id);
    Deno.exit(1);
  }

  console.log("Admin user created successfully.");
}

await main();
