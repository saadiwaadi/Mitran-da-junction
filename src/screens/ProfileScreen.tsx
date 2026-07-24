import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import { ensureAvatarsSeeded, AVATAR_CATALOG, claimAvatar } from '../services/avatars'
import { getSoundEnabled, playActionBlip, setSoundEnabled } from '../lib/sound'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { AvatarSprite } from '../components/AvatarSprite'
import '../styles/profile.css'

export function ProfileScreen() {
  const { currentUser, setThemePreference } = useAuth()
  const [claimingId, setClaimingId] = useState<string | null>(null)
  const [soundOn, setSoundOn] = useState(() => getSoundEnabled())

  // The one-time write-seed lives in an effect, NOT inside the live query
  // below — Dexie's useLiveQuery forbids readwrite transactions in its
  // querier (it throws "Readwrite transaction in liveQuery context").
  // ensureAvatarsSeeded() is itself idempotent (transaction-guarded, same
  // pattern as ensureSeeded()), so firing it here on every mount is safe.
  useEffect(() => {
    runAction(() => ensureAvatarsSeeded(), { errorMessage: "Couldn't load the avatar catalog." }).catch(() => {})
  }, [])

  // Live-queried (pure read), not a one-time fetch — a claim made
  // elsewhere shows up immediately rather than requiring a manual
  // refresh, closing the stale-state gap a plain useState+reload() would
  // have.
  const avatars = useLiveQuery(() => db.avatars.toArray(), [])
  const loading = avatars === undefined

  const myAvatar = (avatars ?? []).find((a) => a.claimed_by === currentUser?.id)

  async function handleClaim(avatarId: string) {
    if (!currentUser) return
    setClaimingId(avatarId)
    try {
      await runAction(() => claimAvatar(avatarId, currentUser.id), {
        successMessage: 'Claimed!',
        errorMessage: "Couldn't claim that avatar.",
      })
      playActionBlip()
    } catch {
      // handled by runAction's toast
    } finally {
      setClaimingId(null)
    }
  }

  if (!currentUser) return null

  return (
    <div className="app-content">
      <ScreenHeader title="Profile" back />

      <div className="pixel-panel" style={{ marginBottom: 16 }}>
        <h2 style={{ marginBottom: 4 }}>{currentUser.display_name}</h2>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--color-text-dim)' }}>
          {currentUser.is_admin ? 'Admin' : 'Member'}
        </p>
      </div>

      <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
        <h3>Theme</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <PixelButton
            small
            variant={currentUser.theme_preference === 'dark' ? 'teal' : 'ghost'}
            onClick={() => setThemePreference('dark')}
          >
            GBC Dark
          </PixelButton>
          <PixelButton
            small
            variant={currentUser.theme_preference === 'light' ? 'teal' : 'ghost'}
            onClick={() => setThemePreference('light')}
          >
            DMG Green
          </PixelButton>
        </div>
      </div>

      <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
        <h3>Sound</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <PixelButton
            small
            variant={soundOn ? 'teal' : 'ghost'}
            onClick={() => {
              setSoundEnabled(true)
              setSoundOn(true)
              playActionBlip()
            }}
          >
            On
          </PixelButton>
          <PixelButton
            small
            variant={!soundOn ? 'teal' : 'ghost'}
            onClick={() => {
              setSoundEnabled(false)
              setSoundOn(false)
            }}
          >
            Off
          </PixelButton>
        </div>
      </div>

      <h2>Your Avatar</h2>
      {myAvatar && (
        <p style={{ fontSize: 15, color: 'var(--color-green)', marginTop: -8, marginBottom: 12 }}>
          You claimed {myAvatar.name} — locked in until an admin clears it.
        </p>
      )}
      {!myAvatar && !loading && (
        <p style={{ fontSize: 15, color: 'var(--color-text-dim)', marginTop: -8, marginBottom: 12 }}>
          First come, first served — pick one below. Once claimed it's yours (and only yours) until an admin releases
          it.
        </p>
      )}

      <div className="avatar-grid">
        {AVATAR_CATALOG.map((catalogEntry) => {
          const avatar = (avatars ?? []).find((a) => a.id === catalogEntry.id)
          const isMine = avatar?.claimed_by === currentUser.id
          const isLocked = !!avatar?.is_locked && !isMine
          return (
            <button
              key={catalogEntry.id}
              className={`avatar-tile${isLocked ? ' is-locked' : ''}${isMine ? ' is-mine' : ''}`}
              disabled={isLocked || claimingId !== null || loading}
              onClick={() => handleClaim(catalogEntry.id)}
              title={isLocked ? `${catalogEntry.name} — claimed` : catalogEntry.name}
            >
              <AvatarSprite avatarId={catalogEntry.id} size={48} />
              <span className="avatar-tile-name">{catalogEntry.name}</span>
              {isLocked && <span className="avatar-tile-lock">LOCKED</span>}
              {isMine && <span className="avatar-tile-mine">YOURS</span>}
              {claimingId === catalogEntry.id && <span className="avatar-tile-lock">...</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
