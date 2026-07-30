import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../lib/db'
import { ensureSeeded } from './seed'
import {
  acceptMoneyBackPetition,
  adminResolveMoneyBack,
  castClanVote,
  createMoneyBackPetition,
  escalateMoneyBackPetition,
  rejectMoneyBackPetition,
  sweepClanVoteDeadlines,
  sweepMoneyBackDeadlines,
} from './moneyBack'

async function getMemberIds(): Promise<string[]> {
  await ensureSeeded()
  const members = await db.profiles.toArray()
  return members.map((m) => m.id)
}

describe('moneyBack service', () => {
  let members: string[]

  beforeEach(async () => {
    await db.delete()
    await db.open()
    members = await getMemberIds()
  })

  it('debtor accepting settles immediately with an accepted settlement', async () => {
    const [creditor, debtor] = members
    const petition = await createMoneyBackPetition({ raised_by: creditor, debtor_id: debtor, amount: 500, visibility: 'private' })
    await acceptMoneyBackPetition(petition.id)

    const details = await db.money_back_petitions.get(petition.id)
    expect(details?.resolution_status).toBe('accepted')

    const settlements = await db.settlements.where('source_id').equals(petition.id).toArray()
    expect(settlements).toHaveLength(1)
    expect(settlements[0]).toMatchObject({ debtor_id: debtor, creditor_id: creditor, amount: 500, status: 'accepted' })
  })

  it('CRITICAL: two concurrent sweeps of the same overdue claim create exactly one settlement, not two', async () => {
    // Same race class the self-check pass found: sweepMoneyBackDeadlines()
    // is called from a useEffect on two different screens, and React
    // StrictMode double-invokes effects on mount — without the
    // transaction wrapper, both concurrent calls could read the petition
    // as still 'pending' and both insert a settlement.
    const [creditor, debtor] = members
    const petition = await createMoneyBackPetition({ raised_by: creditor, debtor_id: debtor, amount: 300, visibility: 'private' })
    await db.money_back_petitions.update(petition.id, { deadline_at: new Date(Date.now() - 1000).toISOString() })

    await Promise.all([sweepMoneyBackDeadlines(), sweepMoneyBackDeadlines(), sweepMoneyBackDeadlines()])

    const settlements = await db.settlements.where('source_id').equals(petition.id).toArray()
    expect(settlements).toHaveLength(1)
    const details = await db.money_back_petitions.get(petition.id)
    expect(details?.resolution_status).toBe('auto_accepted')
  })

  it('sweepMoneyBackDeadlines auto-accepts an expired pending claim', async () => {
    const [creditor, debtor] = members
    const petition = await createMoneyBackPetition({ raised_by: creditor, debtor_id: debtor, amount: 200, visibility: 'private' })
    // Force the deadline into the past to simulate a real 24h timeout.
    await db.money_back_petitions.update(petition.id, { deadline_at: new Date(Date.now() - 1000).toISOString() })

    const swept = await sweepMoneyBackDeadlines()
    expect(swept).toBe(1)

    const details = await db.money_back_petitions.get(petition.id)
    expect(details?.resolution_status).toBe('auto_accepted')
    const settlements = await db.settlements.where('source_id').equals(petition.id).toArray()
    expect(settlements[0]?.status).toBe('auto_accepted')
  })

  it('full escalation flow: reject -> escalate -> clan vote resolves in favor of poster', async () => {
    const [creditor, debtor, v1, v2, v3, v4] = members // 5 seeded members total
    const petition = await createMoneyBackPetition({ raised_by: creditor, debtor_id: debtor, amount: 300, visibility: 'witnessed' })
    await rejectMoneyBackPetition(petition.id, 'Never happened')
    await escalateMoneyBackPetition(petition.id, new Date(Date.now() + 60_000).toISOString())

    let details = await db.money_back_petitions.get(petition.id)
    expect(details?.resolution_status).toBe('escalated')
    // Eligible voters = 5 total - creditor - debtor = 3, so 1/3 majority required = 1.
    expect(details?.escalation_votes_required).toBe(1)

    await castClanVote(petition.id, v1, 'poster')
    details = await db.money_back_petitions.get(petition.id)
    expect(details?.resolution_status).toBe('resolved_favor_poster')

    const settlements = await db.settlements.where('source_id').equals(petition.id).toArray()
    expect(settlements).toHaveLength(1)
    expect(settlements[0]).toMatchObject({ debtor_id: debtor, creditor_id: creditor, status: 'accepted' })

    // Further votes shouldn't matter once resolved, and voting after resolution should be rejected.
    await expect(castClanVote(petition.id, v2, 'debtor')).rejects.toThrow('Voting is closed')
    void v3
    void v4
  })

  it('the poster and debtor cannot vote in their own dispute', async () => {
    const [creditor, debtor, v1] = members
    const petition = await createMoneyBackPetition({ raised_by: creditor, debtor_id: debtor, amount: 100, visibility: 'private' })
    await rejectMoneyBackPetition(petition.id, 'nope')
    await escalateMoneyBackPetition(petition.id, new Date(Date.now() + 60_000).toISOString())

    await expect(castClanVote(petition.id, creditor, 'poster')).rejects.toThrow('cannot vote')
    await expect(castClanVote(petition.id, debtor, 'debtor')).rejects.toThrow('cannot vote')
    // A real eligible voter still can.
    await castClanVote(petition.id, v1, 'poster')
    const votes = await db.clan_votes.where('petition_id').equals(petition.id).toArray()
    expect(votes).toHaveLength(1)
  })

  it('CRITICAL: a timed-out clan vote flags needs_admin_review — it never auto-picks a winner, even with votes already cast below threshold', async () => {
    const [creditor, debtor, v1, v2, v3] = members
    const petition = await createMoneyBackPetition({ raised_by: creditor, debtor_id: debtor, amount: 400, visibility: 'witnessed' })
    await rejectMoneyBackPetition(petition.id, 'disagree')
    // 5 members - poster - debtor = 3 eligible, so votes_required = 1 in
    // the earlier test — bump the clan artificially by adding more
    // profiles so the threshold requires more than the votes we'll cast,
    // proving a partial, below-threshold vote count does NOT get
    // silently promoted to a winner on timeout.
    await db.profiles.bulkAdd(
      Array.from({ length: 6 }, (_, i) => ({
        id: `extra-${i}`,
        display_name: `Extra${i}`,
        is_admin: false,
        status: 'active' as const,
        must_change_password: false,
        theme_preference: 'dark' as const,
        friend_code: `extra-${i}`,
        created_at: new Date().toISOString(),
      })),
    )
    // Already-past deadline — the escalation itself sets it, but we
    // immediately overwrite it to simulate time having passed.
    await escalateMoneyBackPetition(petition.id, new Date(Date.now() + 60_000).toISOString())
    let details = await db.money_back_petitions.get(petition.id)
    // 11 members total - poster - debtor = 9 eligible -> required = 3.
    expect(details?.escalation_votes_required).toBe(3)

    // Cast 2 votes for poster — under the threshold of 3, so no resolution yet.
    await castClanVote(petition.id, v1, 'poster')
    await castClanVote(petition.id, v2, 'poster')
    details = await db.money_back_petitions.get(petition.id)
    expect(details?.resolution_status).toBe('escalated') // still unresolved

    // Now force the deadline into the past and sweep.
    await db.money_back_petitions.update(petition.id, { escalation_deadline_at: new Date(Date.now() - 1000).toISOString() })
    const swept = await sweepClanVoteDeadlines()
    expect(swept).toBe(1)

    details = await db.money_back_petitions.get(petition.id)
    // The critical assertion: even though poster was AHEAD 2-0, timeout
    // must NOT resolve it in poster's favor. It must land on
    // needs_admin_review, full stop.
    expect(details?.resolution_status).toBe('needs_admin_review')

    // And still no settlement was created by the timeout path.
    const settlements = await db.settlements.where('source_id').equals(petition.id).toArray()
    expect(settlements).toHaveLength(0)

    void v3
  })

  it('sweepClanVoteDeadlines leaves an escalated vote alone before its deadline', async () => {
    const [creditor, debtor] = members
    const petition = await createMoneyBackPetition({ raised_by: creditor, debtor_id: debtor, amount: 50, visibility: 'private' })
    await rejectMoneyBackPetition(petition.id, 'no')
    await escalateMoneyBackPetition(petition.id, new Date(Date.now() + 60 * 60 * 1000).toISOString())

    const swept = await sweepClanVoteDeadlines()
    expect(swept).toBe(0)
    const details = await db.money_back_petitions.get(petition.id)
    expect(details?.resolution_status).toBe('escalated')
  })

  it('admin can manually resolve a needs_admin_review petition either way', async () => {
    const [creditor, debtor] = members
    const petition = await createMoneyBackPetition({ raised_by: creditor, debtor_id: debtor, amount: 250, visibility: 'private' })
    await rejectMoneyBackPetition(petition.id, 'no')
    await escalateMoneyBackPetition(petition.id, new Date(Date.now() + 60_000).toISOString())
    await db.money_back_petitions.update(petition.id, { escalation_deadline_at: new Date(Date.now() - 1000).toISOString() })
    await sweepClanVoteDeadlines()
    let details = await db.money_back_petitions.get(petition.id)
    expect(details?.resolution_status).toBe('needs_admin_review')

    await adminResolveMoneyBack(petition.id, 'debtor')
    details = await db.money_back_petitions.get(petition.id)
    expect(details?.resolution_status).toBe('resolved_favor_debtor')
    const settlements = await db.settlements.where('source_id').equals(petition.id).toArray()
    expect(settlements).toHaveLength(0) // favor_debtor never creates a settlement
  })

  it('admin cannot resolve a still-pending (non-escalated) petition', async () => {
    const [creditor, debtor] = members
    const petition = await createMoneyBackPetition({ raised_by: creditor, debtor_id: debtor, amount: 80, visibility: 'private' })
    await expect(adminResolveMoneyBack(petition.id, 'poster')).rejects.toThrow('escalated or needs-review')
  })
})
