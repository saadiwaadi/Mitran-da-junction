import { db, newId, nowIso } from '../lib/db'
import type { Profile } from '../types/db'

// Fake clan roster so the app has someone to log in as and someone to split
// Kharchas with, until real auth/members exist. Seeded once, on first run.
const FAKE_CLAN: Array<Pick<Profile, 'display_name' | 'is_admin'>> = [
  { display_name: 'Saad', is_admin: true },
  { display_name: 'Ali', is_admin: false },
  { display_name: 'Zain', is_admin: false },
  { display_name: 'Hooria', is_admin: false },
  { display_name: 'Bilal', is_admin: false },
]

export const CURRENT_USER_STORAGE_KEY = 'mitran_current_user_id'

export async function ensureSeeded(): Promise<void> {
  // Wrapped in a single transaction so the count-then-insert is atomic
  // against concurrent callers (e.g. React StrictMode's double-invoked
  // effects in dev) — otherwise two callers can both see count === 0 and
  // both insert, doubling the roster.
  await db.transaction('rw', db.profiles, async () => {
    const count = await db.profiles.count()
    if (count > 0) return

    const profiles: Profile[] = FAKE_CLAN.map((m) => ({
      id: newId(),
      display_name: m.display_name,
      is_admin: m.is_admin,
      status: 'active',
      must_change_password: false,
      theme_preference: 'dark',
      friend_code: m.display_name.toLowerCase(),
      created_at: nowIso(),
    }))
    await db.profiles.bulkAdd(profiles)

    const saad = profiles.find((p) => p.display_name === 'Saad')!
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, saad.id)
  })
}

export async function getCurrentUserId(): Promise<string> {
  await ensureSeeded()
  const stored = localStorage.getItem(CURRENT_USER_STORAGE_KEY)
  if (stored) {
    const exists = await db.profiles.get(stored)
    if (exists) return stored
  }
  const first = await db.profiles.toCollection().first()
  if (!first) throw new Error('No profiles seeded')
  localStorage.setItem(CURRENT_USER_STORAGE_KEY, first.id)
  return first.id
}

export function setCurrentUserId(id: string): void {
  localStorage.setItem(CURRENT_USER_STORAGE_KEY, id)
}

export async function listMembers(): Promise<Profile[]> {
  await ensureSeeded()
  return db.profiles.where('status').equals('active').toArray()
}
