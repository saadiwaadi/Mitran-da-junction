import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { db } from '../lib/db'
import { createTrip, isTripFullySettled } from '../services/trips'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { PixelTextField } from '../components/PixelTextField'
import { FieldError } from '../components/FieldError'
import { inputStyle, labelStyle } from '../styles/formStyles'

const NAME_MAX_LENGTH = 60
const DESCRIPTION_MAX_LENGTH = 140

export function TripListScreen() {
  const { currentUser } = useAuth()
  const trips = useLiveQuery(() => db.trips.toArray(), [])
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [tripDate, setTripDate] = useState('')
  const [nameError, setNameError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)

  const sorted = [...(trips ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))

  async function handleCreate() {
    const trimmed = name.trim()
    if (!trimmed) {
      setNameError('Give the trip a name.')
      return
    }
    if (trimmed.length > NAME_MAX_LENGTH) {
      setNameError(`Keep it under ${NAME_MAX_LENGTH} characters.`)
      return
    }
    if (!currentUser) {
      setNameError('No logged-in user — try logging in again.')
      return
    }
    setNameError(undefined)
    setSaving(true)
    try {
      await runAction(
        () =>
          createTrip({
            name: trimmed,
            description: description.trim() || undefined,
            trip_date: tripDate || undefined,
            created_by: currentUser.id,
          }),
        { errorMessage: "Couldn't save the trip. Try again." },
      )
    } catch {
      return
    } finally {
      setSaving(false)
    }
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
          <label style={labelStyle} htmlFor="trip-name">
            Name
          </label>
          <PixelTextField
            id="trip-name"
            placeholder="Trip name"
            value={name}
            onChange={setName}
            maxLength={NAME_MAX_LENGTH}
          />
          <FieldError message={nameError} />

          <label style={labelStyle} htmlFor="trip-description">
            Description
          </label>
          <PixelTextField
            id="trip-description"
            placeholder="Description (optional)"
            value={description}
            onChange={setDescription}
            maxLength={DESCRIPTION_MAX_LENGTH}
          />

          <label style={labelStyle} htmlFor="trip-date">
            Date
          </label>
          <input id="trip-date" type="date" value={tripDate} onChange={(e) => setTripDate(e.target.value)} style={inputStyle} />

          <PixelButton block onClick={handleCreate} disabled={saving}>
            {saving ? 'Saving...' : 'Save Trip'}
          </PixelButton>
        </div>
      )}

      {sorted.length === 0 && !showForm && (
        <p style={{ color: 'var(--color-text-dim)' }}>No trips yet. Start one with "+ New".</p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {sorted.map((trip) => (
          <TripCard key={trip.id} id={trip.id} name={trip.name} description={trip.description} tripDate={trip.trip_date} />
        ))}
      </div>
    </div>
  )
}

// "Cleared" trips read like a beaten level in a level-select screen — a
// checkmark badge distinct from the unmarked/in-progress look of a trip
// that's still being sorted out.
function TripCard({ id, name, description, tripDate }: { id: string; name: string; description?: string; tripDate?: string }) {
  // Re-derives on every settlements/chipas change so the badge flips live
  // the instant the last pending settlement on a trip clears.
  useLiveQuery(() => db.chipas.where('trip_id').equals(id).toArray(), [id])
  const settlementsTick = useLiveQuery(() => db.settlements.toArray(), [])
  const [cleared, setCleared] = useState(false)

  useEffect(() => {
    isTripFullySettled(id)
      .then(setCleared)
      .catch((err) => console.error('Failed to check trip settled status:', err))
  }, [id, settlementsTick])

  return (
    <Link to={`/trips/${id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
      <div className={`pixel-panel trip-card${cleared ? ' trip-card--cleared' : ''}`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <h2 style={{ marginBottom: 6 }}>{name}</h2>
          {cleared && (
            <span className="trip-card-badge" title="Fully settled — no pending settlements">
              ✓ CLEARED
            </span>
          )}
        </div>
        {description && <p style={{ margin: 0, color: 'var(--color-text-dim)', fontSize: 18 }}>{description}</p>}
        {tripDate && <p style={{ margin: '4px 0 0', color: 'var(--color-teal)', fontSize: 15 }}>{tripDate}</p>}
      </div>
    </Link>
  )
}
