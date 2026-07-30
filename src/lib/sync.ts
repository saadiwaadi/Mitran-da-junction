// Seam for the future Supabase sync pass (Phase 3+). Not implemented yet —
// Phase 2 treats Dexie as the working data source, not an offline cache, per
// the checkpoint's explicit instruction. This file exists so wiring up real
// push/pull sync later is a contained change to these functions rather than
// a rewrite of the services/screens that call them.
//
// Intended shape, once live:
//   - pushLocalChanges(): walk an outbox of local writes since last sync,
//     upsert them via `supabase`, per-table, in dependency order (profiles
//     -> trips -> kharchas -> kharcha_payers/participants -> ... ).
//   - pullRemoteChanges(): subscribe to Supabase Realtime per table, apply
//     incoming rows to Dexie with last-write-wins (no merge logic, per the
//     checkpoint's deliberately-simple conflict policy).
//   - A sync status hook (idle/syncing/error) for the UI's "SAVING..."
//     flourish to key off of once writes actually leave the device.

import { isSupabaseConfigured } from './supabaseClient'

export type SyncStatus = 'disabled' | 'idle' | 'syncing' | 'error'

export function getSyncStatus(): SyncStatus {
  return isSupabaseConfigured() ? 'idle' : 'disabled'
}

export async function pushLocalChanges(): Promise<void> {
  if (!isSupabaseConfigured()) return
  // Not implemented — Phase 2 is Dexie-only.
}

export async function pullRemoteChanges(): Promise<void> {
  if (!isSupabaseConfigured()) return
  // Not implemented — Phase 2 is Dexie-only.
}
