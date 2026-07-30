import Dexie, { type Table, type EntityTable } from 'dexie'
import type {
  Profile,
  Trip,
  Kharcha,
  KharchaPayer,
  KharchaParticipant,
  KharchaSponsorship,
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
  Group,
  GroupMember,
  TripMember,
  ListCategoryMember,
  MemberAddPetition,
  GovernanceChangePetition,
} from '../types/db'

// Dexie schema mirrors supabase/migrations table-for-table (Phase 1
// Checkpoint §4). Compound `&[a+b]` indexes reproduce the Postgres
// UNIQUE(a, b) constraints on petition_votes, clan_votes,
// list_item_ratings, and trip_suggestion_status.
export const db = new Dexie('mitran_da_junction') as Dexie & {
  profiles: EntityTable<Profile, 'id'>
  trips: EntityTable<Trip, 'id'>
  kharchas: EntityTable<Kharcha, 'id'>
  kharcha_payers: EntityTable<KharchaPayer, 'id'>
  kharcha_participants: EntityTable<KharchaParticipant, 'id'>
  kharcha_sponsorships: EntityTable<KharchaSponsorship, 'id'>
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
  groups: EntityTable<Group, 'id'>
  group_members: Table<GroupMember, [string, string]>
  trip_members: Table<TripMember, [string, string]>
  list_category_members: Table<ListCategoryMember, [string, string]>
  member_add_petitions: EntityTable<MemberAddPetition, 'petition_id'>
  governance_change_petitions: EntityTable<GovernanceChangePetition, 'petition_id'>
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

db.version(2).stores({
  profiles: 'id, status',
  trips: 'id, created_by',
  kharchas: 'id, trip_id, status',
  kharcha_payers: 'id, kharcha_id, member_id',
  kharcha_participants: 'id, kharcha_id, member_id',
  kharcha_sponsorships: 'id, kharcha_participant_id, sponsor_id',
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
}).upgrade(async (tx) => {
  let oldChipas: any[] = []
  let oldPayers: any[] = []
  let oldParticipants: any[] = []
  let oldSponsorships: any[] = []

  try {
    oldChipas = await tx.table('chipas').toArray()
  } catch (e) {}
  try {
    oldPayers = await tx.table('chipa_payers').toArray()
  } catch (e) {}
  try {
    oldParticipants = await tx.table('chipa_participants').toArray()
  } catch (e) {}
  try {
    oldSponsorships = await tx.table('chipa_sponsorships').toArray()
  } catch (e) {}

  if (oldChipas.length > 0) {
    await tx.table('kharchas').bulkAdd(oldChipas)
  }
  if (oldPayers.length > 0) {
    const newPayers = oldPayers.map(p => ({
      id: p.id,
      kharcha_id: p.chipa_id,
      member_id: p.member_id
    }))
    await tx.table('kharcha_payers').bulkAdd(newPayers)
  }
  if (oldParticipants.length > 0) {
    const newParticipants = oldParticipants.map(p => ({
      id: p.id,
      kharcha_id: p.chipa_id,
      member_id: p.member_id,
      override_type: p.override_type,
      override_value: p.override_value,
      final_amount_owed: p.final_amount_owed
    }))
    await tx.table('kharcha_participants').bulkAdd(newParticipants)
  }
  if (oldSponsorships.length > 0) {
    const newSponsorships = oldSponsorships.map(s => ({
      id: s.id,
      kharcha_participant_id: s.chipa_participant_id,
      sponsor_id: s.sponsor_id,
      sponsor_amount: s.sponsor_amount
    }))
    await tx.table('kharcha_sponsorships').bulkAdd(newSponsorships)
  }

  try {
    await tx.table('settlements').toCollection().modify((s: any) => {
      if (s.source_type === 'chipa') {
        s.source_type = 'kharcha'
      }
    })
  } catch (e) {}
})

db.version(3).stores({
  profiles: 'id, status, friend_code',
  trips: 'id, created_by, group_id',
  kharchas: 'id, trip_id, status, group_id',
  kharcha_payers: 'id, kharcha_id, member_id',
  kharcha_participants: 'id, kharcha_id, member_id',
  kharcha_sponsorships: 'id, kharcha_participant_id, sponsor_id',
  settlements: 'id, debtor_id, creditor_id, status, source_id, [debtor_id+creditor_id]',
  petitions: 'id, type, raised_by, status, group_id',
  trip_suggestion_status: 'id, petition_id, member_id, &[petition_id+member_id]',
  add_member_petitions: 'petition_id',
  petition_votes: 'id, petition_id, voter_id, &[petition_id+voter_id]',
  money_back_petitions: 'petition_id, debtor_id, creditor_id, resolution_status',
  witness_actions: 'id, petition_id, witness_id',
  clan_votes: 'id, petition_id, voter_id, &[petition_id+voter_id]',
  list_categories: 'id, group_id',
  list_branches: 'id, category_id',
  list_items: 'id, branch_id, trip_id',
  list_item_ratings: 'id, item_id, member_id, &[item_id+member_id]',
  avatars: 'id, claimed_by',
  groups: 'id, founder_id, governance_type',
  group_members: '[group_id+user_id], group_id, user_id, role',
  trip_members: '[trip_id+user_id], trip_id, user_id',
  list_category_members: '[category_id+user_id], category_id, user_id',
  member_add_petitions: 'petition_id',
  governance_change_petitions: 'petition_id',
}).upgrade(async (tx) => {
  // 1. Backfill profiles: friend_code (lowercased display_name)
  const profiles = await tx.table('profiles').toArray()
  for (const p of profiles) {
    if (!p.friend_code) {
      let code = p.display_name.toLowerCase().replace(/\s+/g, '')
      const count = profiles.filter(other => other.id !== p.id && other.display_name.toLowerCase().replace(/\s+/g, '') === code).length
      if (count > 0) {
        code = `${code}-${p.id.substring(0, 4)}`
      }
      await tx.table('profiles').update(p.id, { friend_code: code })
    }
  }

  // 2. Create the default group
  const defaultGroupId = 'd0000000-0000-0000-0000-000000000001'
  const groupsTable = tx.table('groups')
  const groupMembersTable = tx.table('group_members')

  const existingDefault = await groupsTable.get(defaultGroupId)
  if (!existingDefault && profiles.length > 0) {
    const founder = profiles.find(p => p.is_admin) || profiles[0]
    await groupsTable.add({
      id: defaultGroupId,
      name: 'Default Clan',
      governance_type: 'dictatorship',
      founder_id: founder.id,
      created_at: new Date().toISOString()
    })

    // Add all existing profiles to the default group
    for (const p of profiles) {
      await groupMembersTable.add({
        group_id: defaultGroupId,
        user_id: p.id,
        role: p.id === founder.id ? 'founder' : (p.is_admin ? 'admin' : 'member'),
        joined_at: new Date().toISOString()
      })
    }
  }

  // 3. Scopes existing trips, kharchas, list categories, and petitions to default group
  const tripsTable = tx.table('trips')
  const trips = await tripsTable.toArray()
  for (const t of trips) {
    if (!t.group_id) {
      await tripsTable.update(t.id, { group_id: defaultGroupId })
    }
    // Also populate trip_members
    for (const p of profiles) {
      await tx.table('trip_members').add({
        trip_id: t.id,
        user_id: p.id,
        created_at: new Date().toISOString()
      }).catch(() => {})
    }
  }

  const kharchasTable = tx.table('kharchas')
  const kharchas = await kharchasTable.toArray()
  for (const k of kharchas) {
    if (!k.group_id) {
      await kharchasTable.update(k.id, { group_id: defaultGroupId })
    }
  }

  const listCategoriesTable = tx.table('list_categories')
  const listCategories = await listCategoriesTable.toArray()
  for (const lc of listCategories) {
    if (!lc.group_id) {
      await listCategoriesTable.update(lc.id, { group_id: defaultGroupId })
    }
    // Also populate list_category_members
    for (const p of profiles) {
      await tx.table('list_category_members').add({
        category_id: lc.id,
        user_id: p.id,
        created_at: new Date().toISOString()
      }).catch(() => {})
    }
  }

  const petitionsTable = tx.table('petitions')
  const petitions = await petitionsTable.toArray()
  for (const pet of petitions) {
    if (!pet.group_id) {
      await petitionsTable.update(pet.id, { group_id: defaultGroupId })
    }
  }
})

db.version(4).stores({
  profiles: 'id, status, friend_code',
  trips: 'id, created_by, group_id',
  kharchas: 'id, trip_id, status, group_id',
  kharcha_payers: 'id, kharcha_id, member_id',
  kharcha_participants: 'id, kharcha_id, member_id',
  kharcha_sponsorships: 'id, kharcha_participant_id, sponsor_id',
  settlements: 'id, debtor_id, creditor_id, status, source_id, [debtor_id+creditor_id]',
  petitions: 'id, type, raised_by, status, group_id',
  trip_suggestion_status: 'id, petition_id, member_id, &[petition_id+member_id]',
  add_member_petitions: 'petition_id',
  petition_votes: 'id, petition_id, voter_id, &[petition_id+voter_id]',
  money_back_petitions: 'petition_id, debtor_id, creditor_id, resolution_status',
  witness_actions: 'id, petition_id, witness_id',
  clan_votes: 'id, petition_id, voter_id, &[petition_id+voter_id]',
  list_categories: 'id, group_id',
  list_branches: 'id, category_id',
  list_items: 'id, branch_id, trip_id, created_by',
  list_item_ratings: 'id, item_id, member_id, &[item_id+member_id]',
  avatars: 'id, claimed_by',
  groups: 'id, founder_id, governance_type',
  group_members: '[group_id+user_id], group_id, user_id, role',
  trip_members: '[trip_id+user_id], trip_id, user_id',
  list_category_members: '[category_id+user_id], category_id, user_id',
  member_add_petitions: 'petition_id',
  governance_change_petitions: 'petition_id',
})

export function newId(): string {
  return crypto.randomUUID()
}

export function nowIso(): string {
  return new Date().toISOString()
}
