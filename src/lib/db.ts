// src/lib/db.ts
/**
 * Dexie IndexedDB schema for offline support.
 * Mirrors the Supabase tables used by the app.
 * Compound unique keys are defined using the '&[col1+col2]' syntax.
 */
import Dexie from "dexie";

export const db = new Dexie("MitranDaJunctionDB");

db.version(1).stores({
  // Primary key is the id column (uuid)
  profiles: "id, full_name, status, is_admin",
  trips: "id, created_by, start_date, end_date",
  chipas: "id, created_by, description",
  chipa_payers: "id, member_id, chipa_id",
  chipa_participants: "id, member_id, chipa_id",
  chipa_sponsorships: "id, sponsor_id, chipa_id",
  settlements: "id, debtor_id, creditor_id, status",
  petitions: "id, raised_by, type, visibility, debtor_id, creditor_id",
  trip_suggestion_status: "id, petition_id, member_id",
  add_member_petitions: "id, raised_by, votes_required, admin_override_decision",
  petition_votes: "id, petition_id, voter_id, vote",
  money_back_petitions: "id, raised_by, debtor_id, creditor_id, visibility, deadline_at, resolution_status",
  witness_actions: "id, petition_id, witness_id",
  clan_votes: "id, petition_id, voter_id, vote, deadline_at, resolution_status",
  // List tables with compound unique keys
  list_categories: "++id, created_by, name, &[created_by+name]",
  list_branches: "++id, created_by, category_id, name, &[category_id+name]",
  list_items: "++id, created_by, branch_id, name, &[branch_id+name]",
  list_item_ratings: "++id, member_id, item_id, rating, &[member_id+item_id]"
});

export default db;
