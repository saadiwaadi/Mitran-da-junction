import { describe, it, expect } from 'vitest'
import { computeKharchaShares, type KharchaShareParticipantInput } from './recalcKharchaShares'

function participant(
  id: string,
  member_id: string,
  override_type: KharchaShareParticipantInput['override_type'],
  override_value?: number,
): KharchaShareParticipantInput {
  return { id, member_id, override_type, override_value }
}

describe('computeKharchaShares', () => {
  it('splits evenly with no overrides', () => {
    const shares = computeKharchaShares({
      totalAmount: 300,
      participants: [participant('p1', 'saad', 'none'), participant('p2', 'ali', 'none'), participant('p3', 'zain', 'none')],
      sponsorships: [],
    })
    expect(shares.get('p1')).toBe(100)
    expect(shares.get('p2')).toBe(100)
    expect(shares.get('p3')).toBe(100)
  })

  it('absorbs a let_off with no sponsor into the payer — does NOT redistribute onto other participants', () => {
    // 300 total, 3 participants, one let_off with no sponsor.
    // slot_count = 3 (none x2 + forgiven x1), even_share = 300/3 = 100.
    // The two paying participants owe 100 each (not 150), the let_off
    // participant owes 0. Collected total = 200, leaving 100 short of the
    // 300 the payer laid out — that shortfall is the payer's absorption,
    // not something clawed back from the other two.
    const shares = computeKharchaShares({
      totalAmount: 300,
      participants: [
        participant('p1', 'saad', 'none'),
        participant('p2', 'ali', 'none'),
        participant('p3', 'zain', 'let_off'),
      ],
      sponsorships: [],
    })
    expect(shares.get('p1')).toBe(100)
    expect(shares.get('p2')).toBe(100)
    expect(shares.get('p3')).toBe(0)
    const collected = (shares.get('p1') ?? 0) + (shares.get('p2') ?? 0) + (shares.get('p3') ?? 0)
    expect(collected).toBe(200) // 100 short of totalAmount — absorbed by payer, not redistributed
  })

  it('applies partial overrides before computing the even share for the rest', () => {
    const shares = computeKharchaShares({
      totalAmount: 300,
      participants: [
        participant('p1', 'saad', 'none'),
        participant('p2', 'ali', 'none'),
        participant('p3', 'zain', 'partial', 60),
      ],
      sponsorships: [],
    })
    // (300 - 60) / 2 = 120 each for the two 'none' participants
    expect(shares.get('p1')).toBe(120)
    expect(shares.get('p2')).toBe(120)
    expect(shares.get('p3')).toBe(60)
  })

  it('splits a sponsored forgiveness evenly across sponsors by default', () => {
    const shares = computeKharchaShares({
      totalAmount: 300,
      participants: [
        participant('p1', 'saad', 'none'),
        participant('p2', 'ali', 'none'),
        participant('p3', 'zain', 'let_off'),
      ],
      sponsorships: [
        { kharcha_participant_id: 'p3', sponsor_id: 'saad', sponsor_amount: undefined },
        { kharcha_participant_id: 'p3', sponsor_id: 'ali', sponsor_amount: undefined },
      ],
    })
    // even_share = 100 (same denominator as the no-sponsor case). Sponsors
    // split that 100 evenly: +50 each on top of their own 100 base share.
    expect(shares.get('p1')).toBe(150)
    expect(shares.get('p2')).toBe(150)
    expect(shares.get('p3')).toBe(0)
  })

  it('honors custom uneven sponsor amounts', () => {
    const shares = computeKharchaShares({
      totalAmount: 300,
      participants: [
        participant('p1', 'saad', 'none'),
        participant('p2', 'ali', 'none'),
        participant('p3', 'zain', 'let_off'),
      ],
      sponsorships: [
        { kharcha_participant_id: 'p3', sponsor_id: 'saad', sponsor_amount: 70 },
        { kharcha_participant_id: 'p3', sponsor_id: 'ali', sponsor_amount: 30 },
      ],
    })
    expect(shares.get('p1')).toBe(170)
    expect(shares.get('p2')).toBe(130)
    expect(shares.get('p3')).toBe(0)
  })

  it('ignores a sponsorship from someone who is not a kharcha_participant (documented scope limit)', () => {
    const shares = computeKharchaShares({
      totalAmount: 300,
      participants: [
        participant('p1', 'saad', 'none'),
        participant('p2', 'ali', 'none'),
        participant('p3', 'zain', 'let_off'),
      ],
      sponsorships: [{ kharcha_participant_id: 'p3', sponsor_id: 'outsider', sponsor_amount: undefined }],
    })
    // outsider isn't in `participants`, so the sponsorship silently matches
    // nothing — same as the SQL's join on kharcha_participants.member_id.
    expect(shares.get('p1')).toBe(100)
    expect(shares.get('p2')).toBe(100)
    expect(shares.get('p3')).toBe(0)
  })

  it('treats a treat override the same as let_off', () => {
    const shares = computeKharchaShares({
      totalAmount: 90,
      participants: [participant('p1', 'saad', 'none'), participant('p2', 'ali', 'none'), participant('p3', 'zain', 'treat')],
      sponsorships: [],
    })
    expect(shares.get('p1')).toBe(30)
    expect(shares.get('p2')).toBe(30)
    expect(shares.get('p3')).toBe(0)
  })

  it('rounds the even share to 2 decimals like the numeric(12,2) Postgres column', () => {
    const shares = computeKharchaShares({
      totalAmount: 100,
      participants: [participant('p1', 'saad', 'none'), participant('p2', 'ali', 'none'), participant('p3', 'zain', 'none')],
      sponsorships: [],
    })
    // 100 / 3 = 33.333... -> rounds to 33.33
    expect(shares.get('p1')).toBe(33.33)
  })
})
