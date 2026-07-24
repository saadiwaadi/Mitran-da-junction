import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import { listTripSuggestionStatuses, setTripSuggestionStatus } from '../services/petitions'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { PixelTextField } from '../components/PixelTextField'
import type { TripSuggestionMemberStatus } from '../types/db'

const STATUS_LABEL: Record<TripSuggestionMemberStatus, string> = {
  on_scene: "I'm on scene",
  miss: "I'll miss it",
  soch_raha_houn: 'Soch raha houn...',
}

const STATUS_COLOR: Record<TripSuggestionMemberStatus, string> = {
  on_scene: 'var(--color-green)',
  miss: 'var(--color-red)',
  soch_raha_houn: 'var(--color-yellow)',
}

/** No gating, no approval — a live RSVP board any member can update anytime. */
export function TripSuggestionBoardScreen() {
  const { petitionId } = useParams<{ petitionId: string }>()
  const { currentUser, members } = useAuth()
  const petition = useLiveQuery(() => (petitionId ? db.petitions.get(petitionId) : undefined), [petitionId])
  const statuses = useLiveQuery(() => (petitionId ? listTripSuggestionStatuses(petitionId) : []), [petitionId]) ?? []

  const myStatus = statuses.find((s) => s.member_id === currentUser?.id)
  const [selectedStatus, setSelectedStatus] = useState<TripSuggestionMemberStatus>(myStatus?.status ?? 'soch_raha_houn')
  const [note, setNote] = useState(myStatus?.contribution_note ?? '')
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(!myStatus)

  const nameOf = (id: string) => members.find((m) => m.id === id)?.display_name ?? 'Unknown member'

  async function handleSave() {
    if (!petitionId || !currentUser) return
    setSaving(true)
    try {
      await runAction(() => setTripSuggestionStatus(petitionId, currentUser.id, selectedStatus, note.trim() || undefined), {
        errorMessage: "Couldn't update your status. Try again.",
      })
    } catch {
      return
    } finally {
      setSaving(false)
    }
    setEditing(false)
  }

  if (petition === undefined) return null
  if (petition === null) return <div className="app-content">Trip idea not found.</div>

  const grouped: Record<TripSuggestionMemberStatus, typeof statuses> = {
    on_scene: statuses.filter((s) => s.status === 'on_scene'),
    soch_raha_houn: statuses.filter((s) => s.status === 'soch_raha_houn'),
    miss: statuses.filter((s) => s.status === 'miss'),
  }

  return (
    <div className="app-content">
      <ScreenHeader title={petition.title} back />
      {petition.description && <p style={{ color: 'var(--color-text-dim)' }}>{petition.description}</p>}

      <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
        <h3>Your status</h3>
        {!editing && myStatus ? (
          <div>
            <p style={{ color: STATUS_COLOR[myStatus.status], fontFamily: 'var(--font-pixel)', fontSize: 10 }}>
              {STATUS_LABEL[myStatus.status]}
            </p>
            {myStatus.contribution_note && <p style={{ fontSize: 16 }}>{myStatus.contribution_note}</p>}
            <PixelButton small variant="ghost" onClick={() => setEditing(true)}>
              Change
            </PixelButton>
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
              {(Object.keys(STATUS_LABEL) as TripSuggestionMemberStatus[]).map((s) => (
                <PixelButton
                  key={s}
                  small
                  variant={selectedStatus === s ? 'teal' : 'ghost'}
                  onClick={() => setSelectedStatus(s)}
                >
                  {STATUS_LABEL[s]}
                </PixelButton>
              ))}
            </div>
            <PixelTextField value={note} onChange={setNote} placeholder="Contribution note (optional)" maxLength={100} />
            <PixelButton block onClick={handleSave} disabled={saving}>
              {saving ? 'Saving...' : 'Update Status'}
            </PixelButton>
          </div>
        )}
      </div>

      <h2>The board</h2>
      {(Object.keys(grouped) as TripSuggestionMemberStatus[]).map((s) => (
        <div key={s} style={{ marginBottom: 16 }}>
          <p style={{ fontFamily: 'var(--font-pixel)', fontSize: 9, color: STATUS_COLOR[s], marginBottom: 6 }}>
            {STATUS_LABEL[s]} ({grouped[s].length})
          </p>
          {grouped[s].length === 0 ? (
            <p style={{ fontSize: 14, color: 'var(--color-text-dim)' }}>Nobody yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {grouped[s].map((entry) => (
                <div key={entry.id} className="pixel-panel" style={{ padding: 10 }}>
                  <strong>{nameOf(entry.member_id)}</strong>
                  {entry.contribution_note && (
                    <p style={{ margin: '4px 0 0', fontSize: 15, color: 'var(--color-text-dim)' }}>{entry.contribution_note}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
