import { describe, it, expect } from 'vitest'
import {
  computeVotesRequired,
  isAddMemberThresholdMet,
  resolveClanVoteWinner,
  isPastEscalationDeadline,
} from './voteThreshold'

describe('computeVotesRequired', () => {
  it('rounds up to a 1/3 majority', () => {
    expect(computeVotesRequired(9)).toBe(3)
    expect(computeVotesRequired(10)).toBe(4) // 3.33 rounds up
    expect(computeVotesRequired(3)).toBe(1)
  })

  it('never returns less than 1, even for a tiny clan', () => {
    expect(computeVotesRequired(1)).toBe(1)
    expect(computeVotesRequired(0)).toBe(1)
  })
})

describe('isAddMemberThresholdMet', () => {
  it('is met once yes-votes reach the required count', () => {
    expect(isAddMemberThresholdMet(2, 3)).toBe(false)
    expect(isAddMemberThresholdMet(3, 3)).toBe(true)
    expect(isAddMemberThresholdMet(4, 3)).toBe(true)
  })
})

describe('resolveClanVoteWinner', () => {
  it('returns null while under threshold on both sides', () => {
    expect(resolveClanVoteWinner(1, 1, 3)).toBeNull()
  })

  it('resolves in favor of the poster once their count hits the threshold', () => {
    expect(resolveClanVoteWinner(3, 0, 3)).toBe('poster')
  })

  it('resolves in favor of the debtor once their count hits the threshold', () => {
    expect(resolveClanVoteWinner(0, 3, 3)).toBe('debtor')
  })

  it('never returns a winner just because the deadline exists — this function does not take a deadline at all', () => {
    // Type-level guarantee as much as a runtime one: there is no deadline
    // parameter to accidentally wire in here.
    expect(resolveClanVoteWinner.length).toBe(3)
  })
})

describe('isPastEscalationDeadline', () => {
  it('is false when there is no deadline set', () => {
    expect(isPastEscalationDeadline(undefined)).toBe(false)
    expect(isPastEscalationDeadline(null)).toBe(false)
  })

  it('is false before the deadline and true after it', () => {
    const now = new Date('2026-01-01T12:00:00Z').getTime()
    const deadline = '2026-01-01T18:00:00Z'
    expect(isPastEscalationDeadline(deadline, now)).toBe(false)
    const later = new Date('2026-01-02T00:00:00Z').getTime()
    expect(isPastEscalationDeadline(deadline, later)).toBe(true)
  })

  it('never resolves a winner by itself — the timeout-to-needs_admin_review path', () => {
    // This is the critical invariant from the checkpoint: on timeout, the
    // caller must flag needs_admin_review, not consult resolveClanVoteWinner
    // and pick whichever side is ahead. We assert the deadline check's
    // return type is a plain boolean with no winner information at all.
    const result = isPastEscalationDeadline('2020-01-01T00:00:00Z')
    expect(typeof result).toBe('boolean')
  })
})
