import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../lib/db'
import { settleKharchaShare } from './settlements'
import type { Kharcha, KharchaParticipant } from '../types/db'

// The self-settlement skip (`if (payer.member_id === participant.member_id)
// continue`) lives inside the per-payer loop, so it's evaluated once per
// payer — it should only suppress the ONE pairing where the payer IS the
// settling participant, not the whole function. This test covers exactly
// the scenario asked about: a participant who is one of several payers.
describe('settleKharchaShare', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('skips only the self-pairing when the participant is one of multiple payers, not settlements to the other payers', async () => {
    const kharcha: Kharcha = {
      id: 'kharcha-1',
      group_id: 'g1',
      trip_id: 'trip-1',
      total_amount: 300,
      currency: 'PKR',
      status: 'split',
      created_by: 'A',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
    await db.kharchas.add(kharcha)
    await db.kharcha_payers.bulkAdd([
      { id: 'payer-A', kharcha_id: kharcha.id, member_id: 'A' },
      { id: 'payer-B', kharcha_id: kharcha.id, member_id: 'B' },
      { id: 'payer-C', kharcha_id: kharcha.id, member_id: 'C' },
    ])

    const participant: KharchaParticipant = {
      id: 'participant-A',
      kharcha_id: kharcha.id,
      member_id: 'A', // A is both a participant AND one of the three payers
      override_type: 'none',
      final_amount_owed: 300,
    }
    await db.kharcha_participants.add(participant)

    const created = await settleKharchaShare(kharcha, participant)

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
    const stored = await db.settlements.where('source_id').equals(kharcha.id).toArray()
    expect(stored).toHaveLength(2)
    expect(stored.some((s) => s.debtor_id === 'A' && s.creditor_id === 'A')).toBe(false)
  })

  it('creates a settlement to every payer when the participant is not a payer at all', async () => {
    const kharcha: Kharcha = {
      id: 'kharcha-2',
      group_id: 'g1',
      trip_id: 'trip-1',
      total_amount: 200,
      currency: 'PKR',
      status: 'split',
      created_by: 'A',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
    await db.kharchas.add(kharcha)
    await db.kharcha_payers.bulkAdd([
      { id: 'payer-A', kharcha_id: kharcha.id, member_id: 'A' },
      { id: 'payer-B', kharcha_id: kharcha.id, member_id: 'B' },
    ])

    const participant: KharchaParticipant = {
      id: 'participant-Z',
      kharcha_id: kharcha.id,
      member_id: 'Z',
      override_type: 'none',
      final_amount_owed: 200,
    }
    await db.kharcha_participants.add(participant)

    const created = await settleKharchaShare(kharcha, participant)
    expect(created).toHaveLength(2)
    expect(created.map((s) => s.creditor_id).sort()).toEqual(['A', 'B'])
  })

  it('returns an empty array (no false-positive settlements) when the participant is the sole payer', async () => {
    const kharcha: Kharcha = {
      id: 'kharcha-3',
      group_id: 'g1',
      trip_id: 'trip-1',
      total_amount: 150,
      currency: 'PKR',
      status: 'split',
      created_by: 'A',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
    await db.kharchas.add(kharcha)
    await db.kharcha_payers.bulkAdd([{ id: 'payer-A', kharcha_id: kharcha.id, member_id: 'A' }])

    const participant: KharchaParticipant = {
      id: 'participant-A',
      kharcha_id: kharcha.id,
      member_id: 'A',
      override_type: 'none',
      final_amount_owed: 150,
    }
    await db.kharcha_participants.add(participant)

    const created = await settleKharchaShare(kharcha, participant)
    expect(created).toHaveLength(0)
  })
})
