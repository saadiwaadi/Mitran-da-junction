import { db, newId, nowIso } from '../lib/db'
import { notify } from '../lib/notify'
import type { Trip } from '../types/db'

/**
 * "Cleared" for the trips-as-levels indicator: every Kharcha logged on this
 * trip has no settlement still `pending` against it. A trip with zero
 * Kharchas is deliberately NOT cleared — nothing has been logged yet, so
 * there's nothing to have settled (avoids a false "cleared" flag on a
 * brand-new trip).
 */
export async function isTripFullySettled(tripId: string): Promise<boolean> {
  const kharchas = await db.kharchas.where('trip_id').equals(tripId).toArray()
  if (kharchas.length === 0) return false
  const kharchaIds = new Set(kharchas.map((c) => c.id))
  const pending = await db.settlements.where('status').equals('pending').toArray()
  return !pending.some((s) => s.source_type === 'kharcha' && kharchaIds.has(s.source_id))
}

export async function listTrips(groupId: string): Promise<Trip[]> {
  const trips = await db.trips.where('group_id').equals(groupId).toArray()
  return trips.sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function getTrip(id: string): Promise<Trip | undefined> {
  return db.trips.get(id)
}

export async function createTrip(input: {
  group_id: string
  name: string
  description?: string
  trip_date?: string
  duration?: number
  created_by: string
  member_ids: string[]
}): Promise<Trip> {
  const trip: Trip = {
    id: newId(),
    group_id: input.group_id,
    name: input.name,
    description: input.description,
    trip_date: input.trip_date,
    duration: input.duration ?? 3,
    created_by: input.created_by,
    created_at: nowIso(),
  }

  await db.transaction('rw', [db.trips, db.trip_members], async () => {
    await db.trips.add(trip)
    for (const memberId of input.member_ids) {
      await db.trip_members.add({
        trip_id: trip.id,
        user_id: memberId,
        created_at: nowIso(),
      })
    }
  })

  notify.saving()
  return trip
}

export async function listTripMembers(tripId: string): Promise<string[]> {
  const relations = await db.trip_members.where('trip_id').equals(tripId).toArray()
  return relations.map((r) => r.user_id)
}

export function getTripActiveStatus(trip: Trip, now: Date = new Date()): { isActive: boolean; daysLeft: number } {
  if (!trip.trip_date) return { isActive: false, daysLeft: 0 }
  const [year, month, day] = trip.trip_date.split('-').map(Number)
  const start = new Date(year, month - 1, day, 0, 0, 0, 0)
  const durationDays = trip.duration ?? 3
  const end = new Date(start)
  end.setDate(start.getDate() + durationDays)

  const isActive = now >= start && now < end
  const msDiff = end.getTime() - now.getTime()
  const daysLeft = Math.max(0, Math.ceil(msDiff / (1000 * 60 * 60 * 24)))

  return { isActive, daysLeft }
}
