import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../lib/db'
import { AVATAR_CATALOG, claimAvatar, ensureAvatarsSeeded, getMemberAvatar, listAvatars, releaseAvatar } from './avatars'

describe('avatars service', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('seeds exactly the catalog, unlocked', async () => {
    const avatars = await listAvatars()
    expect(avatars).toHaveLength(AVATAR_CATALOG.length)
    expect(avatars.every((a) => !a.is_locked && !a.claimed_by)).toBe(true)
    expect(avatars.map((a) => a.id).sort()).toEqual(AVATAR_CATALOG.map((a) => a.id).sort())
  })

  it('does not double-seed under concurrent callers (same race class as ensureSeeded)', async () => {
    await Promise.all([ensureAvatarsSeeded(), ensureAvatarsSeeded(), ensureAvatarsSeeded()])
    const count = await db.avatars.count()
    expect(count).toBe(AVATAR_CATALOG.length)
  })

  it('claiming locks the avatar to that member', async () => {
    await claimAvatar('dottapup', 'member-a')
    const avatar = await db.avatars.get('dottapup')
    expect(avatar?.is_locked).toBe(true)
    expect(avatar?.claimed_by).toBe('member-a')
    expect(await getMemberAvatar('member-a')).toMatchObject({ id: 'dottapup' })
  })

  it('a second member cannot claim an already-locked avatar', async () => {
    await claimAvatar('dottapup', 'member-a')
    await expect(claimAvatar('dottapup', 'member-b')).rejects.toThrow('Someone just claimed that one')
    const avatar = await db.avatars.get('dottapup')
    expect(avatar?.claimed_by).toBe('member-a') // unchanged
  })

  it('a member cannot hold two avatars at once', async () => {
    await claimAvatar('dottapup', 'member-a')
    await expect(claimAvatar('snowl', 'member-a')).rejects.toThrow('one avatar per member')
  })

  it('CRITICAL: two members racing to claim the same avatar at the same instant — exactly one wins', async () => {
    const results = await Promise.allSettled([claimAvatar('ironhorn', 'member-a'), claimAvatar('ironhorn', 'member-b')])
    const fulfilled = results.filter((r) => r.status === 'fulfilled')
    const rejected = results.filter((r) => r.status === 'rejected')
    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)

    const avatar = await db.avatars.get('ironhorn')
    expect(avatar?.is_locked).toBe(true)
    expect(['member-a', 'member-b']).toContain(avatar?.claimed_by)

    // No double-claim: exactly one member ended up actually owning it.
    const claimedByA = await getMemberAvatar('member-a')
    const claimedByB = await getMemberAvatar('member-b')
    const winners = [claimedByA, claimedByB].filter(Boolean)
    expect(winners).toHaveLength(1)
  })

  it('CRITICAL: five members racing for the same avatar — exactly one wins, no partial/corrupted state', async () => {
    const results = await Promise.allSettled(
      ['m1', 'm2', 'm3', 'm4', 'm5'].map((m) => claimAvatar('puffmew', m)),
    )
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(4)
  })

  it('admin release frees the avatar up for reclaiming', async () => {
    await claimAvatar('belletia', 'member-a')
    await releaseAvatar('belletia')
    const avatar = await db.avatars.get('belletia')
    expect(avatar?.is_locked).toBe(false)
    expect(avatar?.claimed_by).toBeUndefined()

    await claimAvatar('belletia', 'member-b')
    expect((await db.avatars.get('belletia'))?.claimed_by).toBe('member-b')
  })

  it('claiming a nonexistent avatar throws', async () => {
    await expect(claimAvatar('not-a-real-avatar', 'member-a')).rejects.toThrow('no longer exists')
  })
})
