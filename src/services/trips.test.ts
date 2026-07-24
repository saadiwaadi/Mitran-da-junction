import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../lib/db'
import { isTripFullySettled } from './trips'
import type { Chipa, Settlement, Trip } from '../types/db'

function trip(id: string): Trip {
  return { id, name: 'Test Trip', created_by: 'A', created_at: new Date().toISOString() }
}

function chipa(id: string, tripId: string): Chipa {
  return {
    id,
    trip_id: tripId,
    total_amount: 100,
    currency: 'PKR',
    status: 'split',
    created_by: 'A',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
}

function settlement(id: string, sourceId: string, status: Settlement['status']): Settlement {
  return {
    id,
    source_type: 'chipa',
    source_id: sourceId,
    debtor_id: 'B',
    creditor_id: 'A',
    amount: 50,
    status,
    created_at: new Date().toISOString(),
    deadline_at: new Date().toISOString(),
  }
}

describe('isTripFullySettled', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('is NOT cleared for a trip with zero Chipas logged (edge case: nothing to have settled yet)', async () => {
    await db.trips.add(trip('trip-empty'))
    expect(await isTripFullySettled('trip-empty')).toBe(false)
  })

  it('is cleared when every Chipa on the trip has no pending settlements', async () => {
    await db.trips.add(trip('trip-1'))
    await db.chipas.add(chipa('chipa-1', 'trip-1'))
    await db.settlements.add(settlement('s-1', 'chipa-1', 'accepted'))
    expect(await isTripFullySettled('trip-1')).toBe(true)
  })

  it('is NOT cleared while any Chipa on the trip has a pending settlement', async () => {
    await db.trips.add(trip('trip-2'))
    await db.chipas.add(chipa('chipa-2', 'trip-2'))
    await db.settlements.add(settlement('s-2', 'chipa-2', 'pending'))
    expect(await isTripFullySettled('trip-2')).toBe(false)
  })

  it('ignores pending settlements belonging to a different trip entirely', async () => {
    await db.trips.add(trip('trip-3'))
    await db.chipas.add(chipa('chipa-3', 'trip-3'))
    await db.settlements.add(settlement('s-3', 'chipa-3', 'accepted'))
    // A pending settlement for an unrelated Chipa/trip must not leak in.
    await db.settlements.add(settlement('s-4', 'chipa-other-trip', 'pending'))
    expect(await isTripFullySettled('trip-3')).toBe(true)
  })
})
