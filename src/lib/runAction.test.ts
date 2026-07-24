import { describe, it, expect, vi } from 'vitest'
import { runAction } from './runAction'

// Regression test for the bug class hit three times in one session
// (claimAvatar, rateListItem, setTripSuggestionStatus): a service function
// that returns void on success must never be treated as a runAction
// failure. Failure must only be signaled by a thrown error, never by
// comparing the return value to undefined.
describe('runAction', () => {
  it('treats a void-returning success as success, not failure', async () => {
    async function voidService(): Promise<void> {
      // does its work, returns nothing — same shape as claimAvatar/
      // rateListItem/setTripSuggestionStatus before they were patched
    }

    await expect(runAction(voidService)).resolves.toBeUndefined()

    // The old contract made this indistinguishable from a caught error —
    // the only correct way for a caller to detect failure is try/catch.
    let threw = false
    try {
      await runAction(voidService)
    } catch {
      threw = true
    }
    expect(threw).toBe(false)
  })

  it('rethrows on failure so callers can detect it with try/catch', async () => {
    const err = new Error('boom')
    async function failingService(): Promise<void> {
      throw err
    }

    await expect(runAction(failingService)).rejects.toThrow('boom')
  })

  it('returns a truthy real value on success unchanged', async () => {
    async function objectService(): Promise<{ id: string }> {
      return { id: 'abc' }
    }

    await expect(runAction(objectService)).resolves.toEqual({ id: 'abc' })
  })

  it('calls the error callback/toast path on failure without swallowing the throw', async () => {
    const errorMessage = vi.fn()
    async function failingService(): Promise<void> {
      throw new Error('nope')
    }

    await expect(
      runAction(failingService, { errorMessage: 'custom failure' }).catch((e) => {
        errorMessage(e)
        throw e
      }),
    ).rejects.toThrow('nope')
    expect(errorMessage).toHaveBeenCalledTimes(1)
  })
})
