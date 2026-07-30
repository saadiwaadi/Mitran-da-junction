import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../lib/db'
import { isTripFullySettled, getTripActiveStatus } from './trips'
import type { Kharcha, Settlement, Trip } from '../types/db'

function trip(id: string): Trip {
  return { id, group_id: 'g1', name: 'Test Trip', duration: 3, created_by: 'A', created_at: new Date().toISOString() }
}

function kharcha(id: string, tripId: string): Kharcha {
  return {
    id,
    group_id: 'g1',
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
    source_type: 'kharcha',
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

  it('is NOT cleared for a trip with zero Kharchas logged (edge case: nothing to have settled yet)', async () => {
    await db.trips.add(trip('trip-empty'))
    expect(await isTripFullySettled('trip-empty')).toBe(false)
  })

  it('is cleared when every Kharcha on the trip has no pending settlements', async () => {
    await db.trips.add(trip('trip-1'))
    await db.kharchas.add(kharcha('kharcha-1', 'trip-1'))
    await db.settlements.add(settlement('s-1', 'kharcha-1', 'accepted'))
    expect(await isTripFullySettled('trip-1')).toBe(true)
  })

  it('is NOT cleared while any Kharcha on the trip has a pending settlement', async () => {
    await db.trips.add(trip('trip-2'))
    await db.kharchas.add(kharcha('kharcha-2', 'trip-2'))
    await db.settlements.add(settlement('s-2', 'kharcha-2', 'pending'))
    expect(await isTripFullySettled('trip-2')).toBe(false)
  })

  it('ignores pending settlements belonging to a different trip entirely', async () => {
    await db.trips.add(trip('trip-3'))
    await db.kharchas.add(kharcha('kharcha-3', 'trip-3'))
    await db.settlements.add(settlement('s-3', 'kharcha-3', 'accepted'))
    // A pending settlement for an unrelated Kharcha/trip must not leak in.
    await db.settlements.add(settlement('s-4', 'kharcha-other-trip', 'pending'))
    expect(await isTripFullySettled('trip-3')).toBe(true)
  })
})

describe('getTripActiveStatus', () => {
  it('returns false and 0 if trip has no date', () => {
    const t: Trip = { id: '1', group_id: 'g1', name: 'No Date', created_by: 'A', created_at: '' }
    const status = getTripActiveStatus(t, new Date('2026-07-24T12:00:00'))
    expect(status.isActive).toBe(false)
    expect(status.daysLeft).toBe(0)
  })

  it('is active within the duration window starting from trip_date', () => {
    const t: Trip = { id: '1', group_id: 'g1', name: 'Tour', trip_date: '2026-07-20', duration: 4, created_by: 'A', created_at: '' }
    // Day 1
    let status = getTripActiveStatus(t, new Date('2026-07-20T12:00:00'))
    expect(status.isActive).toBe(true)
    expect(status.daysLeft).toBe(4)

    // Day 4 (last day of duration 4)
    status = getTripActiveStatus(t, new Date('2026-07-23T23:59:59'))
    expect(status.isActive).toBe(true)
    expect(status.daysLeft).toBe(1)

    // Day 5 (after 4 days duration)
    status = getTripActiveStatus(t, new Date('2026-07-24T00:00:00'))
    expect(status.isActive).toBe(false)
    expect(status.daysLeft).toBe(0)
  })

  it('defaults to 3 days duration if duration is not set', () => {
    const t: Trip = { id: '1', group_id: 'g1', name: 'Tour', trip_date: '2026-07-20', created_by: 'A', created_at: '' }
    // Day 3
    let status = getTripActiveStatus(t, new Date('2026-07-22T12:00:00'))
    expect(status.isActive).toBe(true)
    expect(status.daysLeft).toBe(1)

    // Day 4
    status = getTripActiveStatus(t, new Date('2026-07-23T00:00:00'))
    expect(status.isActive).toBe(false)
    expect(status.daysLeft).toBe(0)
  })
})
