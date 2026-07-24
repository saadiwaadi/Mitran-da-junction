import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import { createListItem, getListBranch, listItemsForBranch, listRatingsForItem, rateListItem } from '../services/lists'
import { computeAverageRating } from '../lib/listRatings'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { PixelTextField } from '../components/PixelTextField'
import { FieldError } from '../components/FieldError'
import { inputStyle, labelStyle } from '../styles/formStyles'

export function ListBranchScreen() {
  const { branchId } = useParams<{ categoryId: string; branchId: string }>()
  const { currentUser } = useAuth()
  const branch = useLiveQuery(() => (branchId ? getListBranch(branchId) : undefined), [branchId])
  const items = useLiveQuery(() => (branchId ? listItemsForBranch(branchId) : []), [branchId]) ?? []
  const trips = useLiveQuery(() => db.trips.toArray(), []) ?? []

  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  const [tripId, setTripId] = useState('')
  const [nameError, setNameError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)

  async function handleCreate() {
    if (!name.trim()) {
      setNameError('Give the item a name.')
      return
    }
    if (!branchId || !currentUser) return
    setNameError(undefined)
    setSaving(true)
    try {
      await runAction(
        () =>
          createListItem({
            branch_id: branchId,
            name: name.trim(),
            notes: notes.trim() || undefined,
            trip_id: tripId || undefined,
            created_by: currentUser.id,
          }),
        { errorMessage: "Couldn't add that item. Try again." },
      )
    } catch {
      return
    } finally {
      setSaving(false)
    }
    setName('')
    setNotes('')
    setTripId('')
    setShowForm(false)
  }

  if (branch === undefined) return null
  if (branch === null) return <div className="app-content">Branch not found.</div>

  const tripName = (id?: string) => (id ? trips.find((t) => t.id === id)?.name : undefined)

  return (
    <div className="app-content">
      <ScreenHeader
        title={branch.name}
        back
        action={
          <PixelButton small onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Cancel' : '+ Item'}
          </PixelButton>
        }
      />
      <p style={{ fontSize: 14, color: 'var(--color-text-dim)', marginTop: -8, marginBottom: 16 }}>
        {branch.mode === 'archive' ? 'Archive — rated 1-8 with reviews' : 'Wishlist — notes only'}
      </p>

      {showForm && (
        <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
          <h3>New Item</h3>
          <label style={labelStyle}>Name</label>
          <PixelTextField value={name} onChange={setName} placeholder="e.g. Do Darya, Interstellar..." maxLength={60} />
          <FieldError message={nameError} />

          <label style={labelStyle}>Notes (optional)</label>
          <PixelTextField value={notes} onChange={setNotes} placeholder="Notes" maxLength={140} />

          <label style={labelStyle}>Tag a trip (optional)</label>
          <select value={tripId} onChange={(e) => setTripId(e.target.value)} style={inputStyle}>
            <option value="">None</option>
            {trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <PixelButton block onClick={handleCreate} disabled={saving}>
            {saving ? 'Saving...' : 'Add Item'}
          </PixelButton>
        </div>
      )}

      {items.length === 0 && !showForm && <p style={{ color: 'var(--color-text-dim)' }}>Nothing here yet.</p>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {items.map((item) =>
          branch.mode === 'archive' ? (
            <ArchiveItemCard key={item.id} itemId={item.id} name={item.name} tripName={tripName(item.trip_id)} />
          ) : (
            <div key={item.id} className="pixel-panel">
              <h2 style={{ marginBottom: 4 }}>{item.name}</h2>
              {item.notes && <p style={{ margin: 0, fontSize: 16, color: 'var(--color-text-dim)' }}>{item.notes}</p>}
              {tripName(item.trip_id) && (
                <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-teal)' }}>🧳 {tripName(item.trip_id)}</p>
              )}
            </div>
          ),
        )}
      </div>
    </div>
  )
}

function ArchiveItemCard({ itemId, name, tripName }: { itemId: string; name: string; tripName?: string }) {
  const { currentUser, members } = useAuth()
  const ratings = useLiveQuery(() => listRatingsForItem(itemId), [itemId]) ?? []
  const summary = computeAverageRating(ratings.map((r) => r.rating))
  const myRating = ratings.find((r) => r.member_id === currentUser?.id)

  const [rating, setRatingValue] = useState(myRating?.rating ?? 5)
  const [review, setReview] = useState(myRating?.review_text ?? '')
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)

  const nameOf = (id: string) => members.find((m) => m.id === id)?.display_name ?? 'Unknown member'

  async function handleRate() {
    if (!currentUser) return
    setSaving(true)
    try {
      await runAction(() => rateListItem(itemId, currentUser.id, rating, review.trim() || undefined), {
        errorMessage: "Couldn't save your rating. Try again.",
      })
    } catch {
      return
    } finally {
      setSaving(false)
    }
    setEditing(false)
  }

  return (
    <div className="pixel-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h2 style={{ marginBottom: 4 }}>{name}</h2>
        <span style={{ fontSize: 20, color: 'var(--color-yellow)' }}>
          {summary.averageRating !== null ? `★ ${summary.averageRating}` : 'unrated'}
        </span>
      </div>
      <p style={{ margin: 0, fontSize: 14, color: 'var(--color-text-dim)' }}>
        {summary.ratingCount} rating{summary.ratingCount === 1 ? '' : 's'}
        {tripName ? ` · 🧳 ${tripName}` : ''}
      </p>

      {ratings.length > 0 && (
        <div style={{ marginTop: 8 }}>
          {ratings.map((r) => (
            <p key={r.id} style={{ fontSize: 14, margin: '2px 0', color: 'var(--color-text-dim)' }}>
              {nameOf(r.member_id)}: {r.rating}/8{r.review_text ? ` — "${r.review_text}"` : ''}
            </p>
          ))}
        </div>
      )}

      {!editing ? (
        <PixelButton small variant="ghost" onClick={() => setEditing(true)} style={{ marginTop: 8 }}>
          {myRating ? 'Update Your Rating' : 'Rate It'}
        </PixelButton>
      ) : (
        <div style={{ marginTop: 8 }}>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <PixelButton key={n} small variant={rating === n ? 'yellow' : 'ghost'} onClick={() => setRatingValue(n)}>
                {n}
              </PixelButton>
            ))}
          </div>
          <PixelTextField value={review} onChange={setReview} placeholder="Review (optional)" maxLength={100} />
          <div style={{ display: 'flex', gap: 8 }}>
            <PixelButton small variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
              Cancel
            </PixelButton>
            <PixelButton small onClick={handleRate} disabled={saving}>
              {saving ? 'Saving...' : 'Save Rating'}
            </PixelButton>
          </div>
        </div>
      )}
    </div>
  )
}
