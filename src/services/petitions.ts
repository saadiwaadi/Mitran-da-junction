import { db, newId, nowIso } from '../lib/db'
import { notify } from '../lib/notify'
import { computeVotesRequired, isAddMemberThresholdMet } from '../lib/voteThreshold'
import { listMembers } from './seed'
import type { AddMemberPetition, Petition, PetitionVote, TripSuggestionMemberStatus, TripSuggestionStatus } from '../types/db'

// ---------- Trip Suggestion: ungated live RSVP board ----------

export async function createTripSuggestion(input: { group_id: string; title: string; description?: string; raised_by: string }): Promise<Petition> {
  const petition: Petition = {
    id: newId(),
    group_id: input.group_id,
    type: 'trip_suggestion',
    raised_by: input.raised_by,
    title: input.title,
    description: input.description,
    status: 'open',
    created_at: nowIso(),
  }
  await db.petitions.add(petition)
  notify.saving()
  return petition
}

export async function listTripSuggestions(groupId: string): Promise<Petition[]> {
  const rows = await db.petitions.where('group_id').equals(groupId).and((p) => p.type === 'trip_suggestion').toArray()
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function listPetitionsForGroup(groupId: string): Promise<Petition[]> {
  const rows = await db.petitions.where('group_id').equals(groupId).toArray()
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function listTripSuggestionStatuses(petitionId: string): Promise<TripSuggestionStatus[]> {
  return db.trip_suggestion_status.where('petition_id').equals(petitionId).toArray()
}

/** No gating, no approval — any member can set/update their own status+note anytime. Upserts on the (petition_id, member_id) unique pair. */
export async function setTripSuggestionStatus(
  petitionId: string,
  memberId: string,
  status: TripSuggestionMemberStatus,
  note?: string,
): Promise<void> {
  const existing = await db.trip_suggestion_status.where('[petition_id+member_id]').equals([petitionId, memberId]).first()
  if (existing) {
    await db.trip_suggestion_status.update(existing.id, { status, contribution_note: note, updated_at: nowIso() })
  } else {
    await db.trip_suggestion_status.add({
      id: newId(),
      petition_id: petitionId,
      member_id: memberId,
      status,
      contribution_note: note,
      updated_at: nowIso(),
    })
  }
  notify.saving()
}

// ---------- Add-Member Petition ----------

export async function createAddMemberPetition(input: {
  raised_by: string
  nominee_name: string
  nominee_contact?: string
}): Promise<Petition> {
  const name = input.nominee_name.trim()
  if (!name) throw new Error('The nominee needs a name.')

  const eligible = await listMembers()
  const votesRequired = computeVotesRequired(eligible.length)

  const petition: Petition = {
    id: newId(),
    group_id: 'd0000000-0000-0000-0000-000000000001',
    type: 'add_member',
    raised_by: input.raised_by,
    title: `Nominate ${name}`,
    status: 'pending',
    created_at: nowIso(),
  }
  await db.petitions.add(petition)

  const details: AddMemberPetition = {
    petition_id: petition.id,
    nominee_name: name,
    nominee_contact: input.nominee_contact?.trim() || undefined,
    votes_required: votesRequired,
  }
  await db.add_member_petitions.add(details)
  notify.saving()
  return petition
}

export async function listAddMemberPetitions(): Promise<Petition[]> {
  const rows = await db.petitions.where('type').equals('add_member').toArray()
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function getAddMemberDetails(petitionId: string): Promise<AddMemberPetition | undefined> {
  return db.add_member_petitions.get(petitionId)
}

export async function listAddMemberVotes(petitionId: string): Promise<PetitionVote[]> {
  return db.petition_votes.where('petition_id').equals(petitionId).toArray()
}

export async function castAddMemberVote(petitionId: string, voterId: string, vote: boolean): Promise<void> {
  const petition = await db.petitions.get(petitionId)
  if (!petition) throw new Error('That petition no longer exists.')
  if (petition.status !== 'pending') throw new Error('Voting is closed on this petition.')

  const existing = await db.petition_votes.where('[petition_id+voter_id]').equals([petitionId, voterId]).first()
  if (existing) {
    await db.petition_votes.update(existing.id, { vote, voted_at: nowIso() })
  } else {
    await db.petition_votes.add({ id: newId(), petition_id: petitionId, voter_id: voterId, vote, voted_at: nowIso() })
  }
  notify.saving()
  await checkAddMemberThreshold(petitionId)
}

/** Mirrors check-add-member-votes: resolves the moment yes-votes hit the threshold. Never auto-rejects on no-votes — rejection is admin-only, matching the recovered Edge Function's behavior. */
async function checkAddMemberThreshold(petitionId: string): Promise<void> {
  const [details, votes, petition] = await Promise.all([
    db.add_member_petitions.get(petitionId),
    db.petition_votes.where('petition_id').equals(petitionId).toArray(),
    db.petitions.get(petitionId),
  ])
  if (!details || !petition || petition.status !== 'pending' || details.admin_override_decision) return

  const yesVotes = votes.filter((v) => v.vote).length
  if (isAddMemberThresholdMet(yesVotes, details.votes_required)) {
    await db.petitions.update(petitionId, { status: 'accepted', resolved_at: nowIso() })
  }
}

export async function adminOverrideAddMember(petitionId: string, adminId: string, decision: 'approved' | 'rejected'): Promise<void> {
  const details = await db.add_member_petitions.get(petitionId)
  if (!details) throw new Error('That petition no longer exists.')
  await db.add_member_petitions.update(petitionId, { admin_override_decision: decision })
  await db.petitions.update(petitionId, {
    status: decision === 'approved' ? 'accepted' : 'rejected',
    resolved_at: nowIso(),
    resolved_by: adminId,
  })
  notify.saving()
}

export async function getAddMemberVoteSummary(
  petitionId: string,
): Promise<{ yes: number; no: number; required: number }> {
  const [details, votes] = await Promise.all([
    db.add_member_petitions.get(petitionId),
    db.petition_votes.where('petition_id').equals(petitionId).toArray(),
  ])
  return {
    yes: votes.filter((v) => v.vote).length,
    no: votes.filter((v) => !v.vote).length,
    required: details?.votes_required ?? 0,
  }
}
