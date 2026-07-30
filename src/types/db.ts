// Types mirror the Postgres schema in supabase/migrations exactly (see
// Phase 1 Checkpoint §4). Keep in sync with those migrations — this is the
// contract the eventual Supabase sync layer will rely on.

export type MemberStatus = 'active' | 'inactive'
export type ThemePreference = 'light' | 'dark'

export interface Profile {
  id: string
  display_name: string
  is_admin: boolean
  status: MemberStatus
  must_change_password: boolean
  theme_preference: ThemePreference
  friend_code: string
  created_at: string
}

export interface Trip {
  id: string
  group_id: string
  name: string
  description?: string
  trip_date?: string
  duration?: number
  created_by: string
  created_at: string
}

export type KharchaStatus = 'unsplit' | 'split'

export interface Kharcha {
  id: string
  group_id: string
  trip_id: string
  description?: string
  total_amount: number
  currency: string
  status: KharchaStatus
  created_by: string
  created_at: string
  updated_at: string
}

export interface KharchaPayer {
  id: string
  kharcha_id: string
  member_id: string
}

export type OverrideType = 'none' | 'let_off' | 'partial' | 'treat'

export interface KharchaParticipant {
  id: string
  kharcha_id: string
  member_id: string
  override_type: OverrideType
  override_value?: number
  final_amount_owed: number
}

export interface KharchaSponsorship {
  id: string
  kharcha_participant_id: string
  sponsor_id: string
  sponsor_amount?: number
}

export type SettlementSourceType = 'kharcha' | 'money_back_petition'
export type SettlementStatus = 'pending' | 'accepted' | 'rejected' | 'auto_accepted'

export interface Settlement {
  id: string
  source_type: SettlementSourceType
  source_id: string
  debtor_id: string
  creditor_id: string
  amount: number
  status: SettlementStatus
  reject_reason?: string
  created_at: string
  deadline_at?: string
  resolved_at?: string
}

export type PetitionType = 'trip_suggestion' | 'add_member' | 'money_back' | 'member_add' | 'governance_change'

export interface Petition {
  id: string
  group_id: string
  type: PetitionType
  raised_by: string
  title: string
  description?: string
  status: string
  created_at: string
  resolved_at?: string
  resolved_by?: string
}

export type TripSuggestionMemberStatus = 'on_scene' | 'miss' | 'soch_raha_houn'

export interface TripSuggestionStatus {
  id: string
  petition_id: string
  member_id: string
  status: TripSuggestionMemberStatus
  contribution_note?: string
  updated_at: string
}

export interface AddMemberPetition {
  petition_id: string
  nominee_name: string
  nominee_contact?: string
  votes_required: number
  admin_override_decision?: 'approved' | 'rejected'
}

export interface PetitionVote {
  id: string
  petition_id: string
  voter_id: string
  vote: boolean
  voted_at: string
}

export type MoneyBackVisibility = 'private' | 'witnessed'
export type MoneyBackResolutionStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'auto_accepted'
  | 'escalated'
  | 'resolved_favor_poster'
  | 'resolved_favor_debtor'
  | 'needs_admin_review'

export interface MoneyBackPetition {
  petition_id: string
  amount: number
  debtor_id: string
  creditor_id: string
  visibility: MoneyBackVisibility
  witness_id?: string
  deadline_at: string
  resolution_status: MoneyBackResolutionStatus
  reject_reason?: string
  escalation_votes_required?: number
  escalation_deadline_at?: string
}

export interface WitnessAction {
  id: string
  petition_id: string
  witness_id: string
  action: 'nudge' | 'co_confirm'
  acted_at: string
}

export type ClanVoteFavor = 'poster' | 'debtor'

export interface ClanVote {
  id: string
  petition_id: string
  voter_id: string
  vote_favor: ClanVoteFavor
  voted_at: string
}

export interface ListCategory {
  id: string
  group_id: string
  name: string
  created_by: string
  created_at: string
}

export type ListBranchMode = 'archive' | 'wishlist'

export interface ListBranch {
  id: string
  category_id: string
  name: string
  mode: ListBranchMode
  created_by: string
}

export interface ListItem {
  id: string
  branch_id: string
  name: string
  notes?: string
  trip_id?: string
  created_by: string
  created_at: string
}

export interface ListItemRating {
  id: string
  item_id: string
  member_id: string
  rating: number
  review_text?: string
  created_at: string
}

// Phase 3: fixed catalog of 9 pixel avatars, first-come-first-served.
// Not part of the Phase 1 backend migrations — this is new Phase 3 client
// state. is_locked/claimed_by are separate fields (rather than inferring
// "locked" from claimed_by being set) so an eventual admin-override screen
// can lock/unlock independently of who last claimed it.
export interface AvatarSprite {
  id: string
  name: string
  claimed_by?: string
  is_locked: boolean
  claimed_at?: string
}

// Groups and Governance types
export interface Group {
  id: string
  name: string
  governance_type: 'dictatorship' | 'democracy'
  founder_id: string
  vote_threshold?: number
  created_at: string
}

export interface GroupMember {
  group_id: string
  user_id: string
  role: 'founder' | 'admin' | 'member'
  joined_at: string
}

export interface TripMember {
  trip_id: string
  user_id: string
  created_at: string
}

export interface ListCategoryMember {
  category_id: string
  user_id: string
  created_at: string
}

export interface MemberAddPetition {
  petition_id: string
  nominee_id: string
  votes_required: number
}

export interface GovernanceChangePetition {
  petition_id: string
  new_governance_type: 'dictatorship' | 'democracy'
  new_vote_threshold?: number
  votes_required: number
}
