import { db } from './db'
import type { KharchaParticipant, KharchaSponsorship, OverrideType } from '../types/db'

// Client-side mirror of supabase/migrations/0021_rename_chipa_to_kharcha.sql
// (public.recalculate_kharcha_shares). This is the interim source of truth for
// final_amount_owed until Supabase sync is live — it MUST match the SQL
// logic exactly, including the numeric(12,2) rounding the Postgres function
// gets for free from its variable typmods.
//
// The single most important invariant (see Phase 1 Checkpoint, Known
// Gotchas §5 item 6): a `let_off`/`treat` participant's forgiven share is
// ABSORBED by the payer(s), never redistributed onto the remaining
// participants. This is achieved the same way the SQL does it — the even
// split's denominator (v_slot_count) includes forgiven participants as
// slots, so the total collected from paying participants is smaller by
// exactly the forgiven amount, rather than the same total being spread
// over fewer paying people.

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export interface KharchaShareParticipantInput {
  id: string
  member_id: string
  override_type: OverrideType
  override_value?: number
}

export interface KharchaShareSponsorshipInput {
  kharcha_participant_id: string
  sponsor_id: string
  sponsor_amount?: number
}

export interface KharchaShareInput {
  totalAmount: number
  participants: KharchaShareParticipantInput[]
  sponsorships: KharchaShareSponsorshipInput[]
}

/** Pure function: participant.id -> final_amount_owed. No I/O, fully testable. */
export function computeKharchaShares(input: KharchaShareInput): Map<string, number> {
  const { totalAmount, participants, sponsorships } = input

  let partialSum = 0
  let noneCount = 0
  let forgivenCount = 0

  for (const p of participants) {
    if (p.override_type === 'partial') {
      partialSum += p.override_value ?? 0
    } else if (p.override_type === 'none') {
      noneCount += 1
    } else if (p.override_type === 'treat' || p.override_type === 'let_off') {
      forgivenCount += 1
    }
  }

  const slotCount = noneCount + forgivenCount
  const evenShare = slotCount > 0 ? round2((totalAmount - partialSum) / slotCount) : 0

  const result = new Map<string, number>()
  for (const p of participants) {
    let amount: number
    if (p.override_type === 'partial') {
      amount = p.override_value ?? 0
    } else if (p.override_type === 'treat' || p.override_type === 'let_off') {
      amount = 0
    } else if (p.override_type === 'none') {
      amount = evenShare
    } else {
      amount = 0
    }
    result.set(p.id, amount)
  }

  const forgiven = participants.filter((p) => p.override_type === 'treat' || p.override_type === 'let_off')
  for (const rec of forgiven) {
    const sponsorsForRec = sponsorships.filter((s) => s.kharcha_participant_id === rec.id)
    const sponsorCount = sponsorsForRec.length
    if (sponsorCount === 0) continue

    for (const sponsorRec of sponsorsForRec) {
      const sharePerSponsor = round2(
        sponsorRec.sponsor_amount != null ? sponsorRec.sponsor_amount : evenShare / sponsorCount,
      )
      // Mirrors the SQL join on kharcha_participants.member_id = sponsor_id
      // (Known Gotchas §5 item 7) — NOT kharcha_participants.id.
      const sponsorParticipant = participants.find((p) => p.member_id === sponsorRec.sponsor_id)
      if (!sponsorParticipant) continue
      const current = result.get(sponsorParticipant.id) ?? 0
      result.set(sponsorParticipant.id, round2(current + sharePerSponsor))
    }
  }

  return result
}

/** I/O wrapper: reads the Kharcha's participants/sponsorships from Dexie, recomputes, writes back. */
export async function recalculateKharchaShares(kharchaId: string): Promise<void> {
  const kharcha = await db.kharchas.get(kharchaId)
  if (!kharcha) return

  const participants: KharchaParticipant[] = await db.kharcha_participants.where('kharcha_id').equals(kharchaId).toArray()
  if (participants.length === 0) return

  const participantIds = participants.map((p) => p.id)
  const sponsorships: KharchaSponsorship[] = await db.kharcha_sponsorships
    .where('kharcha_participant_id')
    .anyOf(participantIds)
    .toArray()

  const shares = computeKharchaShares({
    totalAmount: kharcha.total_amount,
    participants,
    sponsorships,
  })

  await db.transaction('rw', db.kharcha_participants, async () => {
    for (const p of participants) {
      const finalAmount = shares.get(p.id) ?? 0
      if (finalAmount !== p.final_amount_owed) {
        await db.kharcha_participants.update(p.id, { final_amount_owed: finalAmount })
      }
    }
  })
}
