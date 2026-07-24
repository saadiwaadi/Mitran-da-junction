import { NavLink } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { useAuth } from '../lib/authContext'
import { AvatarSprite } from './AvatarSprite'
import '../styles/profile-chip.css'

/** Persistent corner shortcut to /profile (avatar picker + theme) — the D-pad's 4 arms and center are already spoken for. */
export function ProfileChip() {
  const { currentUser } = useAuth()
  const myAvatar = useLiveQuery(
    () => (currentUser ? db.avatars.where('claimed_by').equals(currentUser.id).first() : undefined),
    [currentUser],
  )

  if (!currentUser) return null

  return (
    <NavLink to="/profile" className={({ isActive }) => `profile-chip${isActive ? ' is-active' : ''}`} aria-label="Profile">
      {myAvatar ? <AvatarSprite avatarId={myAvatar.id} size={28} /> : '?'}
    </NavLink>
  )
}
