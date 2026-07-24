import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../lib/db'
import { ensureSeeded } from './seed'

// Confirms the actual mechanism, not just the intent behind it: the
// count()-then-bulkAdd race under React StrictMode's double-invoked
// effects is closed by IndexedDB's own transaction scheduling, not by
// anything ensureSeeded() does explicitly beyond wrapping both operations
// in one db.transaction('rw', ...) call. IndexedDB serializes 'readwrite'
// transactions that touch the same object store — a second transaction's
// requests cannot begin executing until the first one has committed, so
// the second call's count() read is guaranteed to observe the first
// call's writes. This is the actual guarantee (per the IndexedDB spec's
// transaction scheduling algorithm), not merely "atomicity against
// partial writes" — there is nothing else in ensureSeeded() providing
// idempotency beyond this.
describe('ensureSeeded', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('does not double-seed when called twice concurrently (simulating StrictMode)', async () => {
    await Promise.all([ensureSeeded(), ensureSeeded()])
    const count = await db.profiles.count()
    expect(count).toBe(5)
  })

  it('does not double-seed under five concurrent callers', async () => {
    await Promise.all([ensureSeeded(), ensureSeeded(), ensureSeeded(), ensureSeeded(), ensureSeeded()])
    const count = await db.profiles.count()
    expect(count).toBe(5)
  })

  it('is a no-op once already seeded', async () => {
    await ensureSeeded()
    const firstIds = (await db.profiles.toArray()).map((p) => p.id).sort()
    await ensureSeeded()
    const secondIds = (await db.profiles.toArray()).map((p) => p.id).sort()
    expect(secondIds).toEqual(firstIds)
  })
})
