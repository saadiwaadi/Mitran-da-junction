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
import type { Trip } from '../types/db'

const NAME_MAX_LENGTH = 60
const DESCRIPTION_MAX_LENGTH = 140

export function TripListScreen() {
  const { currentUser, activeGroupId } = useAuth()
  const trips = useLiveQuery(
    () => (activeGroupId ? db.trips.where('group_id').equals(activeGroupId).toArray() : Promise.resolve([] as Trip[])),
    [activeGroupId],
  )
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [tripDate, setTripDate] = useState('')
  const [duration, setDuration] = useState('3')
  const [nameError, setNameError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)

  // Participant checklist state
  const [selectedMembers, setSelectedMembers] = useState<string[]>([])

  const groupMembers = useLiveQuery(async () => {
    if (!activeGroupId) return []
    const relations = await db.group_members.where('group_id').equals(activeGroupId).toArray()
    const userIds = relations.map((r: any) => r.user_id)
    if (userIds.length === 0) return []
    return db.profiles.where('id').anyOf(userIds).toArray()
  }, [activeGroupId]) ?? []

  useEffect(() => {
    if (currentUser && showForm) {
      setSelectedMembers([currentUser.id])
    }
  }, [showForm, currentUser])

  if (!activeGroupId) {
    return (
      <div className="app-content">
        <ScreenHeader title="Trips" />
        <div className="pixel-panel" style={{ textAlign: 'center' }}>
          <p style={{ color: 'var(--color-text-dim)' }}>Please select or create a group to view and create trips.</p>
        </div>
      </div>
    )
  }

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
    if (selectedMembers.length === 0) {
      setNameError('Please select at least one participant.')
      return
    }
    setNameError(undefined)
    setSaving(true)
    try {
      await runAction(
        () =>
          createTrip({
            group_id: activeGroupId!,
            name: trimmed,
            description: description.trim() || undefined,
            trip_date: tripDate || undefined,
            duration: parseInt(duration) || 3,
            created_by: currentUser.id,
            member_ids: selectedMembers,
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
    setDuration('3')
    setSelectedMembers([currentUser.id])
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

          <label style={labelStyle} htmlFor="trip-duration">
            Duration (days)
          </label>
          <input id="trip-duration" type="number" min="1" max="99" value={duration} onChange={(e) => setDuration(e.target.value)} style={inputStyle} />

          <label style={labelStyle}>Involved Members</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
            {groupMembers.map((m: any) => (
              <label key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16 }}>
                <input
                  type="checkbox"
                  checked={selectedMembers.includes(m.id)}
                  disabled={m.id === currentUser?.id}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedMembers([...selectedMembers, m.id])
                    } else {
                      setSelectedMembers(selectedMembers.filter((id) => id !== m.id))
                    }
                  }}
                />
                {m.display_name} {m.id === currentUser?.id ? '(Creator)' : ''}
              </label>
            ))}
          </div>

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
          <TripCard key={trip.id} id={trip.id} name={trip.name} description={trip.description} tripDate={trip.trip_date} duration={trip.duration} />
        ))}
      </div>
    </div>
  )
}

// "Cleared" trips read like a beaten level in a level-select screen — a
// checkmark badge distinct from the unmarked/in-progress look of a trip
// that's still being sorted out.
function TripCard({ id, name, description, tripDate, duration }: { id: string; name: string; description?: string; tripDate?: string; duration?: number }) {
  // Re-derives on every settlements/kharchas change so the badge flips live
  // the instant the last pending settlement on a trip clears.
  useLiveQuery(() => db.kharchas.where('trip_id').equals(id).toArray(), [id])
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
        {tripDate && (
          <p style={{ margin: '4px 0 0', color: 'var(--color-teal)', fontSize: 15 }}>
            {tripDate} {duration ? `(${duration} days)` : ''}
          </p>
        )}
      </div>
    </Link>
  )
}
