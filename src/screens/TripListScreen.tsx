import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db } from '../lib/db'
import { createTrip } from '../services/trips'
import { useAuth } from '../lib/authContext'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { inputStyle } from '../styles/formStyles'

export function TripListScreen() {
  const { currentUser } = useAuth()
  const trips = useLiveQuery(() => db.trips.toArray(), [])
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [tripDate, setTripDate] = useState('')

  const sorted = [...(trips ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))

  async function handleCreate() {
    if (!name.trim() || !currentUser) return
    await createTrip({
      name: name.trim(),
      description: description.trim() || undefined,
      trip_date: tripDate || undefined,
      created_by: currentUser.id,
    })
    setName('')
    setDescription('')
    setTripDate('')
    setShowForm(false)
  }

  return (
    <div className="app-content">
      <ScreenHeader
        title="Trips"
        action={
          <PixelButton small onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Cancel' : '+ New'}
          </PixelButton>
        }
      />

      {showForm && (
        <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
          <h3>New Trip</h3>
          <input
            placeholder="Trip name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={inputStyle}
          />
          <input
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            style={inputStyle}
          />
          <input
            type="date"
            value={tripDate}
            onChange={(e) => setTripDate(e.target.value)}
            style={inputStyle}
          />
          <PixelButton block onClick={handleCreate} disabled={!name.trim()}>
            Save Trip
          </PixelButton>
        </div>
      )}

      {sorted.length === 0 && !showForm && (
        <p style={{ color: 'var(--color-text-dim)' }}>No trips yet. Start one with "+ New".</p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {sorted.map((trip) => (
          <Link key={trip.id} to={`/trips/${trip.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="pixel-panel">
              <h2 style={{ marginBottom: 6 }}>{trip.name}</h2>
              {trip.description && (
                <p style={{ margin: 0, color: 'var(--color-text-dim)', fontSize: 18 }}>{trip.description}</p>
              )}
              {trip.trip_date && (
                <p style={{ margin: '4px 0 0', color: 'var(--color-teal)', fontSize: 15 }}>{trip.trip_date}</p>
              )}
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
