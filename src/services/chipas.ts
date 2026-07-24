import { db, newId, nowIso } from '../lib/db'
import { recalculateChipaShares } from '../lib/recalcChipaShares'
import { notify } from '../lib/notify'
import type { Chipa, ChipaParticipant, ChipaPayer, ChipaSponsorship, OverrideType } from '../types/db'

export async function listChipasForTrip(tripId: string): Promise<Chipa[]> {
  const chipas = await db.chipas.where('trip_id').equals(tripId).toArray()
  return chipas.sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function getChipa(id: string): Promise<Chipa | undefined> {
  return db.chipas.get(id)
}

export async function createChipa(input: {
  trip_id: string
  description?: string
  total_amount: number
  currency?: string
  created_by: string
  payer_ids: string[]
}): Promise<Chipa> {
  const now = nowIso()
  const chipa: Chipa = {
    id: newId(),
    trip_id: input.trip_id,
    description: input.description,
    total_amount: input.total_amount,
    currency: input.currency ?? 'PKR',
    status: 'unsplit',
    created_by: input.created_by,
    created_at: now,
    updated_at: now,
  }
  await db.chipas.add(chipa)

  const payers: ChipaPayer[] = input.payer_ids.map((member_id) => ({
    id: newId(),
    chipa_id: chipa.id,
    member_id,
  }))
  if (payers.length > 0) await db.chipa_payers.bulkAdd(payers)

  notify.saving()
  return chipa
}

export async function listPayers(chipaId: string): Promise<ChipaPayer[]> {
  return db.chipa_payers.where('chipa_id').equals(chipaId).toArray()
}

export async function listParticipants(chipaId: string): Promise<ChipaParticipant[]> {
  return db.chipa_participants.where('chipa_id').equals(chipaId).toArray()
}

export async function listSponsorshipsForParticipant(participantId: string): Promise<ChipaSponsorship[]> {
  return db.chipa_sponsorships.where('chipa_participant_id').equals(participantId).toArray()
}

/** Adds a participant with an override, recalculates shares, and flips the Chipa to 'split'. */
export async function addParticipant(
  chipaId: string,
  memberId: string,
  overrideType: OverrideType = 'none',
  overrideValue?: number,
): Promise<ChipaParticipant> {
  const participant: ChipaParticipant = {
    id: newId(),
    chipa_id: chipaId,
    member_id: memberId,
    override_type: overrideType,
    override_value: overrideValue,
    final_amount_owed: 0,
  }
  await db.chipa_participants.add(participant)
  await markSplit(chipaId)
  await recalculateChipaShares(chipaId)
  notify.saving()
  return participant
}

export async function updateParticipantOverride(
  participantId: string,
  overrideType: OverrideType,
  overrideValue?: number,
): Promise<true> {
  const participant = await db.chipa_participants.get(participantId)
  if (!participant) throw new Error('That participant no longer exists — the list may be out of date.')
  await db.chipa_participants.update(participantId, {
    override_type: overrideType,
    override_value: overrideType === 'partial' ? overrideValue : undefined,
  })
  await recalculateChipaShares(participant.chipa_id)
  notify.saving()
  return true
}

export async function removeParticipant(participantId: string): Promise<void> {
  const participant = await db.chipa_participants.get(participantId)
  if (!participant) return
  const sponsorships = await listSponsorshipsForParticipant(participantId)
  await db.chipa_sponsorships.bulkDelete(sponsorships.map((s) => s.id))
  await db.chipa_participants.delete(participantId)
  await recalculateChipaShares(participant.chipa_id)
  notify.saving()
}

/** Adds a sponsor covering a forgiven participant's share. Sponsor must already be a chipa_participant on this Chipa (deliberate scope limit — see Known Gotchas §5 item 9). */
export async function addSponsorship(
  chipaParticipantId: string,
  sponsorId: string,
  sponsorAmount?: number,
): Promise<ChipaSponsorship> {
  const participant = await db.chipa_participants.get(chipaParticipantId)
  if (!participant) throw new Error('That participant no longer exists — the list may be out of date.')

  const sponsorship: ChipaSponsorship = {
    id: newId(),
    chipa_participant_id: chipaParticipantId,
    sponsor_id: sponsorId,
    sponsor_amount: sponsorAmount,
  }
  await db.chipa_sponsorships.add(sponsorship)
  await recalculateChipaShares(participant.chipa_id)
  notify.saving()
  return sponsorship
}

export async function removeSponsorship(sponsorshipId: string): Promise<void> {
  const sponsorship = await db.chipa_sponsorships.get(sponsorshipId)
  if (!sponsorship) return
  const participant = await db.chipa_participants.get(sponsorship.chipa_participant_id)
  await db.chipa_sponsorships.delete(sponsorshipId)
  if (participant) await recalculateChipaShares(participant.chipa_id)
  notify.saving()
}

export async function markSplit(chipaId: string): Promise<void> {
  const chipa = await db.chipas.get(chipaId)
  if (!chipa || chipa.status === 'split') return
  await db.chipas.update(chipaId, { status: 'split', updated_at: nowIso() })
}
