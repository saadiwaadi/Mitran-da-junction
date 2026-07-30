import { db, newId, nowIso } from '../lib/db'
import { recalculateKharchaShares } from '../lib/recalcKharchaShares'
import { notify } from '../lib/notify'
import type { Kharcha, KharchaParticipant, KharchaPayer, KharchaSponsorship, OverrideType } from '../types/db'

export async function listKharchasForTrip(tripId: string): Promise<Kharcha[]> {
  const kharchas = await db.kharchas.where('trip_id').equals(tripId).toArray()
  return kharchas.sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function getKharcha(id: string): Promise<Kharcha | undefined> {
  return db.kharchas.get(id)
}

export async function createKharcha(input: {
  trip_id: string
  description?: string
  total_amount: number
  currency?: string
  created_by: string
  payer_ids: string[]
}): Promise<Kharcha> {
  const now = nowIso()
  const trip = await db.trips.get(input.trip_id)
  const groupId = trip?.group_id ?? 'd0000000-0000-0000-0000-000000000001'

  const kharcha: Kharcha = {
    id: newId(),
    group_id: groupId,
    trip_id: input.trip_id,
    description: input.description,
    total_amount: input.total_amount,
    currency: input.currency ?? 'PKR',
    status: 'unsplit',
    created_by: input.created_by,
    created_at: now,
    updated_at: now,
  }
  await db.kharchas.add(kharcha)

  const payers: KharchaPayer[] = input.payer_ids.map((member_id) => ({
    id: newId(),
    kharcha_id: kharcha.id,
    member_id,
  }))
  if (payers.length > 0) await db.kharcha_payers.bulkAdd(payers)

  notify.saving()
  return kharcha
}

export async function listPayers(kharchaId: string): Promise<KharchaPayer[]> {
  return db.kharcha_payers.where('kharcha_id').equals(kharchaId).toArray()
}

export async function listParticipants(kharchaId: string): Promise<KharchaParticipant[]> {
  return db.kharcha_participants.where('kharcha_id').equals(kharchaId).toArray()
}

export async function listSponsorshipsForParticipant(participantId: string): Promise<KharchaSponsorship[]> {
  return db.kharcha_sponsorships.where('kharcha_participant_id').equals(participantId).toArray()
}

/** Adds a participant with an override, recalculates shares, and flips the Kharcha to 'split'. */
export async function addParticipant(
  kharchaId: string,
  memberId: string,
  overrideType: OverrideType = 'none',
  overrideValue?: number,
): Promise<KharchaParticipant> {
  const participant: KharchaParticipant = {
    id: newId(),
    kharcha_id: kharchaId,
    member_id: memberId,
    override_type: overrideType,
    override_value: overrideValue,
    final_amount_owed: 0,
  }
  await db.kharcha_participants.add(participant)
  await markSplit(kharchaId)
  await recalculateKharchaShares(kharchaId)
  notify.saving()
  return participant
}

export async function updateParticipantOverride(
  participantId: string,
  overrideType: OverrideType,
  overrideValue?: number,
): Promise<void> {
  const participant = await db.kharcha_participants.get(participantId)
  if (!participant) throw new Error('That participant no longer exists — the list may be out of date.')
  await db.kharcha_participants.update(participantId, {
    override_type: overrideType,
    override_value: overrideType === 'partial' ? overrideValue : undefined,
  })
  await recalculateKharchaShares(participant.kharcha_id)
  notify.saving()
}

export async function removeParticipant(participantId: string): Promise<void> {
  const participant = await db.kharcha_participants.get(participantId)
  if (!participant) return
  const sponsorships = await listSponsorshipsForParticipant(participantId)
  await db.kharcha_sponsorships.bulkDelete(sponsorships.map((s) => s.id))
  await db.kharcha_participants.delete(participantId)
  await recalculateKharchaShares(participant.kharcha_id)
  notify.saving()
}

/** Adds a sponsor covering a forgiven participant's share. Sponsor must already be a kharcha_participant on this Kharcha (deliberate scope limit — see Known Gotchas §5 item 9). */
export async function addSponsorship(
  kharchaParticipantId: string,
  sponsorId: string,
  sponsorAmount?: number,
): Promise<KharchaSponsorship> {
  const participant = await db.kharcha_participants.get(kharchaParticipantId)
  if (!participant) throw new Error('That participant no longer exists — the list may be out of date.')

  const sponsorship: KharchaSponsorship = {
    id: newId(),
    kharcha_participant_id: kharchaParticipantId,
    sponsor_id: sponsorId,
    sponsor_amount: sponsorAmount,
  }
  await db.kharcha_sponsorships.add(sponsorship)
  await recalculateKharchaShares(participant.kharcha_id)
  notify.saving()
  return sponsorship
}

export async function removeSponsorship(sponsorshipId: string): Promise<void> {
  const sponsorship = await db.kharcha_sponsorships.get(sponsorshipId)
  if (!sponsorship) return
  const participant = await db.kharcha_participants.get(sponsorship.kharcha_participant_id)
  await db.kharcha_sponsorships.delete(sponsorshipId)
  if (participant) await recalculateKharchaShares(participant.kharcha_id)
  notify.saving()
}

export async function markSplit(kharchaId: string): Promise<void> {
  const kharcha = await db.kharchas.get(kharchaId)
  if (!kharcha || kharcha.status === 'split') return
  await db.kharchas.update(kharchaId, { status: 'split', updated_at: nowIso() })
}
