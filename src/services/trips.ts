import { db, newId, nowIso } from '../lib/db'
import { triggerSaving } from '../lib/saveFlourish'
import type { Trip } from '../types/db'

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
  triggerSaving()
  return trip
}
