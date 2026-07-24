import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Anon key only — this file ships to the browser. The service-role key
// lives exclusively in supabase/functions/* Edge Functions, loaded from
// server-side environment secrets (Known Gotchas §5 item 13). Never add it
// here.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)
}

// Phase 2 runs entirely against local Dexie — Supabase isn't linked yet, so
// this is null until VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are set
// (see src/lib/sync.ts for the seam that will use it).
export const supabase: SupabaseClient | null = isSupabaseConfigured()
  ? createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!)
  : null
