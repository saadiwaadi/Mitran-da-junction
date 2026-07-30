import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { useAuth } from '../lib/authContext'
import { AvatarSprite } from './AvatarSprite'
import '../styles/persistent-header.css'

export function PersistentHeader() {
  const { currentUser, activeGroupId, userGroups, switchGroup } = useAuth()
  const navigate = useNavigate()

  const myAvatar = useLiveQuery(
    () => (currentUser ? db.avatars.where('claimed_by').equals(currentUser.id).first() : undefined),
    [currentUser],
  )

  return (
    <header className="persistent-header">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
        <h1 className="persistent-header__title" style={{ margin: 0 }}>
          <span className="title-full">MITRAN DA JUNCTION</span>
          <span className="title-short">MDJ</span>
        </h1>
        {activeGroupId && userGroups.length > 0 && (
          <select
            className="group-switcher-select"
            value={activeGroupId}
            onChange={(e) => {
              if (e.target.value === '__manage__') {
                navigate('/groups')
              } else {
                switchGroup(e.target.value)
              }
            }}
            style={{
              background: 'var(--color-bg-inset)',
              color: 'var(--color-text)',
              border: '2px solid var(--color-border)',
              fontFamily: 'var(--font-pixel)',
              fontSize: '10px',
              padding: '4px',
              cursor: 'pointer',
              maxWidth: '120px',
              textOverflow: 'ellipsis',
            }}
          >
            {userGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name.toUpperCase()}
              </option>
            ))}
            <option value="__manage__">⚙️ MANAGE</option>
          </select>
        )}
      </div>
      <div className="persistent-header__actions">
        {currentUser && (
          <Link to="/profile" className="header-avatar-link" aria-label="Profile">
            <div className="header-avatar-container">
              {myAvatar ? <AvatarSprite avatarId={myAvatar.id} size={32} /> : '?'}
            </div>
          </Link>
        )}
      </div>
    </header>
  )
}
