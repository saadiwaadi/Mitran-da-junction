// scripts/bootstrap-admin.ts
// One‑off script to create the initial admin user after a DB reset.
// Run manually with `deno run -A scripts/bootstrap-admin.ts`.
// It uses the Supabase service‑role key, so **do NOT** commit real credentials.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ----- configuration -------------------------------------------------------
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Admin credentials – must be provided via environment variables.
const ADMIN_EMAIL = Deno.env.get("ADMIN_EMAIL");
const ADMIN_PASSWORD = Deno.env.get("ADMIN_PASSWORD");
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD env vars before running this script.");
  Deno.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function main() {
  // 1️⃣ Create the auth user via the admin endpoint.
  const { data: created, error: createErr } = await supabase.auth.admin.createUser({
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    email_confirm: true,
  });

  if (createErr) {
    console.error("Failed to create admin auth user:", createErr.message);
    Deno.exit(1);
  }

  // 2️⃣ Insert a matching profile row.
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
    // Roll back the auth user so we don't leave an orphan.
    await supabase.auth.admin.deleteUser(created.user.id);
    Deno.exit(1);
  }

  console.log("✅ Admin user created successfully.");
}

await main();
