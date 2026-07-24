import Dexie, { type EntityTable } from 'dexie'
import type {
  Profile,
  Trip,
  Chipa,
  ChipaPayer,
  ChipaParticipant,
  ChipaSponsorship,
  Settlement,
  Petition,
  TripSuggestionStatus,
  AddMemberPetition,
  PetitionVote,
  MoneyBackPetition,
  WitnessAction,
  ClanVote,
  ListCategory,
  ListBranch,
  ListItem,
  ListItemRating,
  AvatarSprite,
} from '../types/db'

// Dexie schema mirrors supabase/migrations table-for-table (Phase 1
// Checkpoint §4). Compound `&[a+b]` indexes reproduce the Postgres
// UNIQUE(a, b) constraints on petition_votes, clan_votes,
// list_item_ratings, and trip_suggestion_status.
export const db = new Dexie('mitran_da_junction') as Dexie & {
  profiles: EntityTable<Profile, 'id'>
  trips: EntityTable<Trip, 'id'>
  chipas: EntityTable<Chipa, 'id'>
  chipa_payers: EntityTable<ChipaPayer, 'id'>
  chipa_participants: EntityTable<ChipaParticipant, 'id'>
  chipa_sponsorships: EntityTable<ChipaSponsorship, 'id'>
  settlements: EntityTable<Settlement, 'id'>
  petitions: EntityTable<Petition, 'id'>
  trip_suggestion_status: EntityTable<TripSuggestionStatus, 'id'>
  add_member_petitions: EntityTable<AddMemberPetition, 'petition_id'>
  petition_votes: EntityTable<PetitionVote, 'id'>
  money_back_petitions: EntityTable<MoneyBackPetition, 'petition_id'>
  witness_actions: EntityTable<WitnessAction, 'id'>
  clan_votes: EntityTable<ClanVote, 'id'>
  list_categories: EntityTable<ListCategory, 'id'>
  list_branches: EntityTable<ListBranch, 'id'>
  list_items: EntityTable<ListItem, 'id'>
  list_item_ratings: EntityTable<ListItemRating, 'id'>
  avatars: EntityTable<AvatarSprite, 'id'>
}

db.version(1).stores({
  profiles: 'id, status',
  trips: 'id, created_by',
  chipas: 'id, trip_id, status',
  chipa_payers: 'id, chipa_id, member_id',
  chipa_participants: 'id, chipa_id, member_id',
  chipa_sponsorships: 'id, chipa_participant_id, sponsor_id',
  settlements: 'id, debtor_id, creditor_id, status, source_id, [debtor_id+creditor_id]',
  petitions: 'id, type, raised_by, status',
  trip_suggestion_status: 'id, petition_id, member_id, &[petition_id+member_id]',
  add_member_petitions: 'petition_id',
  petition_votes: 'id, petition_id, voter_id, &[petition_id+voter_id]',
  money_back_petitions: 'petition_id, debtor_id, creditor_id, resolution_status',
  witness_actions: 'id, petition_id, witness_id',
  clan_votes: 'id, petition_id, voter_id, &[petition_id+voter_id]',
  list_categories: 'id',
  list_branches: 'id, category_id',
  list_items: 'id, branch_id, trip_id',
  list_item_ratings: 'id, item_id, member_id, &[item_id+member_id]',
  avatars: 'id, claimed_by',
})

export function newId(): string {
  return crypto.randomUUID()
}

export function nowIso(): string {
  return new Date().toISOString()
}
