import { db, nowIso } from '../lib/db'
import { notify } from '../lib/notify'
import type { AvatarSprite } from '../types/db'

// Catalog of original pixel creatures plus the new Cosmos avatars.
// Each avatar maps to a 2-frame idle spritesheet PNG in public/avatars/.
// First-come-first-served, one per member.
export const AVATAR_CATALOG: Array<Pick<AvatarSprite, 'id' | 'name'>> = [
  { id: 'dottapup', name: 'Dottapup' },
  { id: 'snowl', name: 'Snowl' },
  { id: 'duskfang', name: 'Duskfang' },
  { id: 'drowsigo', name: 'Drowsigo' },
  { id: 'emberfox', name: 'Emberfox' },
  { id: 'shadowkick', name: 'Shadowkick' },
  { id: 'puffmew', name: 'Puffmew' },
  { id: 'belletia', name: 'Belletia' },
  { id: 'ironhorn', name: 'Ironhorn' },
  { id: 'cosmos_1043649690', name: 'Cosmos 1043649690' },
  { id: 'cosmos_1236018736', name: 'Cosmos 1236018736' },
  { id: 'cosmos_1298805756', name: 'Cosmos 1298805756' },
  { id: 'cosmos_1415254444', name: 'Cosmos 1415254444' },
  { id: 'cosmos_1540717696', name: 'Cosmos 1540717696' },
  { id: 'cosmos_17446555', name: 'Cosmos 17446555' },
  { id: 'cosmos_1982018314', name: 'Cosmos 1982018314' },
  { id: 'cosmos_2126083087', name: 'Cosmos 2126083087' },
  { id: 'cosmos_2147331627', name: 'Cosmos 2147331627' },
  { id: 'cosmos_574996873', name: 'Cosmos 574996873' },
  { id: 'cosmos_719941360', name: 'Cosmos 719941360' },
]

/**
 * Seeding helper to ensure all avatars in the catalog exist in the local database.
 * Wrapped in a single Dexie write transaction to avoid concurrent write races.
 */
export async function ensureAvatarsSeeded(): Promise<void> {
  await db.transaction('rw', db.avatars, async () => {
    const existing = await db.avatars.toArray()
    const existingIds = new Set(existing.map((a) => a.id))
    const missing = AVATAR_CATALOG.filter((a) => !existingIds.has(a.id))
    if (missing.length > 0) {
      await db.avatars.bulkAdd(missing.map((a) => ({ id: a.id, name: a.name, is_locked: false })))
    }
  })
}

export async function listAvatars(): Promise<AvatarSprite[]> {
  await ensureAvatarsSeeded()
  const rows = await db.avatars.toArray()
  return AVATAR_CATALOG.map((a) => rows.find((r) => r.id === a.id) ?? { ...a, is_locked: false })
}

export async function getMemberAvatar(memberId: string): Promise<AvatarSprite | undefined> {
  await ensureAvatarsSeeded()
  return db.avatars.where('claimed_by').equals(memberId).first()
}

/**
 * First-come-first-served claim, re-checked inside a transaction.
 */
export async function claimAvatar(avatarId: string, memberId: string): Promise<void> {
  await ensureAvatarsSeeded()
  await db.transaction('rw', db.avatars, async () => {
    const existingClaim = await db.avatars.where('claimed_by').equals(memberId).first()
    if (existingClaim && existingClaim.id !== avatarId) {
      throw new Error(`You already claimed ${existingClaim.name} — one avatar per member.`)
    }

    const avatar = await db.avatars.get(avatarId)
    if (!avatar) throw new Error('That avatar no longer exists.')
    if (avatar.is_locked && avatar.claimed_by !== memberId) {
      throw new Error('Someone just claimed that one — pick another.')
    }

    await db.avatars.update(avatarId, { claimed_by: memberId, is_locked: true, claimed_at: nowIso() })
  })
  notify.saving()
}

/** Admin-override capability. */
export async function releaseAvatar(avatarId: string): Promise<void> {
  const updated = await db.avatars.update(avatarId, { claimed_by: undefined, is_locked: false, claimed_at: undefined })
  if (updated === 0) throw new Error('That avatar no longer exists.')
  notify.saving()
}
