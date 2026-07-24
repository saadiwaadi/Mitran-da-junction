import { describe, it, expect, beforeEach } from 'vitest'
import { shouldShowBootSequence, markBootSequenceShown } from './bootSequence'

describe('bootSequence gate', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('shows on the first load of a calendar day', () => {
    const today = new Date('2026-07-24T09:00:00Z')
    expect(shouldShowBootSequence(today)).toBe(true)
  })

  it('skips a second load on the same calendar day', () => {
    const morning = new Date('2026-07-24T09:00:00Z')
    const evening = new Date('2026-07-24T23:00:00Z')
    markBootSequenceShown(morning)
    expect(shouldShowBootSequence(evening)).toBe(false)
  })

  it('shows again on the next calendar day', () => {
    const today = new Date('2026-07-24T09:00:00Z')
    const tomorrow = new Date('2026-07-25T00:05:00Z')
    markBootSequenceShown(today)
    expect(shouldShowBootSequence(tomorrow)).toBe(true)
  })
})
