import { db, newId, nowIso } from '../lib/db'
import { notify } from '../lib/notify'
import type { Trip } from '../types/db'

/**
 * "Cleared" for the trips-as-levels indicator: every Chipa logged on this
 * trip has no settlement still `pending` against it. A trip with zero
 * Chipas is deliberately NOT cleared — nothing has been logged yet, so
 * there's nothing to have settled (avoids a false "cleared" flag on a
 * brand-new trip).
 */
export async function isTripFullySettled(tripId: string): Promise<boolean> {
  const chipas = await db.chipas.where('trip_id').equals(tripId).toArray()
  if (chipas.length === 0) return false
  const chipaIds = new Set(chipas.map((c) => c.id))
  const pending = await db.settlements.where('status').equals('pending').toArray()
  return !pending.some((s) => s.source_type === 'chipa' && chipaIds.has(s.source_id))
}

export async function listTrips(): Promise<Trip[]> {
  const trips = await db.trips.toArray()
  return trips.sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function getTrip(id: string): Promise<Trip | undefined> {
  return db.trips.get(id)
}

export async function createTrip(input: {
  name: string
  description?: string
  trip_date?: string
  created_by: string
}): Promise<Trip> {
  const trip: Trip = {
    id: newId(),
    name: input.name,
    description: input.description,
    trip_date: input.trip_date,
    created_by: input.created_by,
    created_at: nowIso(),
  }
  await db.trips.add(trip)
  notify.saving()
  return trip
}
