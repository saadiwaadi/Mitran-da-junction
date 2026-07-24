import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../lib/db'
import { settleChipaShare } from './settlements'
import type { Chipa, ChipaParticipant } from '../types/db'

// The self-settlement skip (`if (payer.member_id === participant.member_id)
// continue`) lives inside the per-payer loop, so it's evaluated once per
// payer — it should only suppress the ONE pairing where the payer IS the
// settling participant, not the whole function. This test covers exactly
// the scenario asked about: a participant who is one of several payers.
describe('settleChipaShare', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('skips only the self-pairing when the participant is one of multiple payers, not settlements to the other payers', async () => {
    const chipa: Chipa = {
      id: 'chipa-1',
      trip_id: 'trip-1',
      total_amount: 300,
      currency: 'PKR',
      status: 'split',
      created_by: 'A',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
    await db.chipas.add(chipa)
    await db.chipa_payers.bulkAdd([
      { id: 'payer-A', chipa_id: chipa.id, member_id: 'A' },
      { id: 'payer-B', chipa_id: chipa.id, member_id: 'B' },
      { id: 'payer-C', chipa_id: chipa.id, member_id: 'C' },
    ])

    const participant: ChipaParticipant = {
      id: 'participant-A',
      chipa_id: chipa.id,
      member_id: 'A', // A is both a participant AND one of the three payers
      override_type: 'none',
      final_amount_owed: 300,
    }
    await db.chipa_participants.add(participant)

    const created = await settleChipaShare(chipa, participant)

    // Exactly 2 settlements — to B and C, not to A (self) and not 0 (which
    // would mean the self-skip wrongly ate the whole function).
    expect(created).toHaveLength(2)
    expect(created.every((s) => s.debtor_id !== s.creditor_id)).toBe(true)
    expect(created.every((s) => s.debtor_id === 'A')).toBe(true)

    const creditors = created.map((s) => s.creditor_id).sort()
    expect(creditors).toEqual(['B', 'C'])

    // 300 / 3 payers = 100 per payer, split evenly regardless of the skip.
    expect(created.every((s) => s.amount === 100)).toBe(true)

    // Confirm what actually landed in Dexie matches, not just the return value.
    const stored = await db.settlements.where('source_id').equals(chipa.id).toArray()
    expect(stored).toHaveLength(2)
    expect(stored.some((s) => s.debtor_id === 'A' && s.creditor_id === 'A')).toBe(false)
  })

  it('creates a settlement to every payer when the participant is not a payer at all', async () => {
    const chipa: Chipa = {
      id: 'chipa-2',
      trip_id: 'trip-1',
      total_amount: 200,
      currency: 'PKR',
      status: 'split',
      created_by: 'A',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
    await db.chipas.add(chipa)
    await db.chipa_payers.bulkAdd([
      { id: 'payer-A', chipa_id: chipa.id, member_id: 'A' },
      { id: 'payer-B', chipa_id: chipa.id, member_id: 'B' },
    ])

    const participant: ChipaParticipant = {
      id: 'participant-Z',
      chipa_id: chipa.id,
      member_id: 'Z',
      override_type: 'none',
      final_amount_owed: 200,
    }
    await db.chipa_participants.add(participant)

    const created = await settleChipaShare(chipa, participant)
    expect(created).toHaveLength(2)
    expect(created.map((s) => s.creditor_id).sort()).toEqual(['A', 'B'])
  })

  it('returns an empty array (no false-positive settlements) when the participant is the sole payer', async () => {
    const chipa: Chipa = {
      id: 'chipa-3',
      trip_id: 'trip-1',
      total_amount: 150,
      currency: 'PKR',
      status: 'split',
      created_by: 'A',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
    await db.chipas.add(chipa)
    await db.chipa_payers.bulkAdd([{ id: 'payer-A', chipa_id: chipa.id, member_id: 'A' }])

    const participant: ChipaParticipant = {
      id: 'participant-A',
      chipa_id: chipa.id,
      member_id: 'A',
      override_type: 'none',
      final_amount_owed: 150,
    }
    await db.chipa_participants.add(participant)

    const created = await settleChipaShare(chipa, participant)
    expect(created).toHaveLength(0)
  })
})
