import { db, newId, nowIso } from '../lib/db'
import { notify } from '../lib/notify'
import { computeVotesRequired, isPastEscalationDeadline, resolveClanVoteWinner } from '../lib/voteThreshold'
import { listMembers } from './seed'
import type { ClanVote, MoneyBackPetition, Petition, WitnessAction } from '../types/db'

const MONEY_BACK_DEADLINE_HOURS = 24

export async function createMoneyBackPetition(input: {
  group_id?: string
  raised_by: string // the creditor / poster
  debtor_id: string
  amount: number
  visibility: 'private' | 'witnessed'
  witness_id?: string
}): Promise<Petition> {
  if (input.debtor_id === input.raised_by) throw new Error("You can't file a money-back claim against yourself.")
  if (!(input.amount > 0)) throw new Error('Enter an amount greater than 0.')

  const petition: Petition = {
    id: newId(),
    group_id: input.group_id || 'd0000000-0000-0000-0000-000000000001',
    type: 'money_back',
    raised_by: input.raised_by,
    title: `Money-back claim — ${input.amount.toFixed(2)}`,
    status: 'pending',
    created_at: nowIso(),
  }
  await db.petitions.add(petition)

  const deadline = new Date(Date.now() + MONEY_BACK_DEADLINE_HOURS * 60 * 60 * 1000)
  const details: MoneyBackPetition = {
    petition_id: petition.id,
    amount: input.amount,
    debtor_id: input.debtor_id,
    creditor_id: input.raised_by,
    visibility: input.visibility,
    witness_id: input.visibility === 'witnessed' ? input.witness_id : undefined,
    deadline_at: deadline.toISOString(),
    resolution_status: 'pending',
  }
  await db.money_back_petitions.add(details)
  notify.saving()
  return petition
}

export interface MoneyBackEntry {
  petition: Petition
  details: MoneyBackPetition
}

/** Petitions relevant to a user: they're the debtor, the poster, or (for witnessed ones) anyone — witnesses opt in by acting, visibility isn't restricted to a named witness only. */
export async function listMoneyBackPetitionsForUser(userId: string): Promise<MoneyBackEntry[]> {
  const all = await db.money_back_petitions.toArray()
  const relevant = all.filter((d) => d.debtor_id === userId || d.creditor_id === userId || d.visibility === 'witnessed')
  const entries = await Promise.all(
    relevant.map(async (details): Promise<MoneyBackEntry | null> => {
      const petition = await db.petitions.get(details.petition_id)
      return petition ? { petition, details } : null
    }),
  )
  return entries
    .filter((e): e is MoneyBackEntry => e !== null)
    .sort((a, b) => b.petition.created_at.localeCompare(a.petition.created_at))
}

export async function getMoneyBackDetails(petitionId: string): Promise<MoneyBackPetition | undefined> {
  return db.money_back_petitions.get(petitionId)
}

/** Debtor accepts within the 24h window — settles immediately, same shape as the auto-accept/admin-resolve settlement inserts. */
export async function acceptMoneyBackPetition(petitionId: string): Promise<void> {
  const details = await db.money_back_petitions.get(petitionId)
  if (!details) throw new Error('That petition no longer exists.')
  if (details.resolution_status !== 'pending') throw new Error('This claim has already been resolved.')

  await db.money_back_petitions.update(petitionId, { resolution_status: 'accepted' })
  await db.settlements.add({
    id: newId(),
    source_type: 'money_back_petition',
    source_id: petitionId,
    debtor_id: details.debtor_id,
    creditor_id: details.creditor_id,
    amount: details.amount,
    status: 'accepted',
    created_at: nowIso(),
    resolved_at: nowIso(),
  })
  notify.saving()
}

export async function rejectMoneyBackPetition(petitionId: string, reason: string): Promise<void> {
  const details = await db.money_back_petitions.get(petitionId)
  if (!details) throw new Error('That petition no longer exists.')
  if (details.resolution_status !== 'pending') throw new Error('This claim has already been resolved.')
  await db.money_back_petitions.update(petitionId, { resolution_status: 'rejected', reject_reason: reason })
  notify.saving()
}

/**
 * Poster escalates a rejected claim to a clan-wide vote. The deadline is
 * whatever the poster enters here — deliberately not a computed/fixed
 * system value (per the checkpoint).
 */
export async function escalateMoneyBackPetition(petitionId: string, escalationDeadlineAt: string): Promise<void> {
  const details = await db.money_back_petitions.get(petitionId)
  if (!details) throw new Error('That petition no longer exists.')
  if (details.resolution_status !== 'rejected') throw new Error('Only a rejected claim can be escalated.')
  if (new Date(escalationDeadlineAt).getTime() <= Date.now()) throw new Error('Pick a deadline in the future.')

  const eligible = await listMembers()
  const eligibleCount = eligible.filter((m) => m.id !== details.creditor_id && m.id !== details.debtor_id).length
  const votesRequired = computeVotesRequired(eligibleCount)

  await db.money_back_petitions.update(petitionId, {
    resolution_status: 'escalated',
    escalation_votes_required: votesRequired,
    escalation_deadline_at: escalationDeadlineAt,
  })
  notify.saving()
}

export async function listClanVotes(petitionId: string): Promise<ClanVote[]> {
  return db.clan_votes.where('petition_id').equals(petitionId).toArray()
}

/** Poster and debtor are excluded — they can't vote in their own dispute (per the checkpoint's "eligible voters" definition). */
export async function castClanVote(petitionId: string, voterId: string, favor: 'poster' | 'debtor'): Promise<void> {
  const details = await db.money_back_petitions.get(petitionId)
  if (!details) throw new Error('That petition no longer exists.')
  if (details.resolution_status !== 'escalated') throw new Error('Voting is closed on this petition.')
  if (voterId === details.creditor_id || voterId === details.debtor_id) {
    throw new Error('The poster and debtor cannot vote in their own dispute.')
  }

  const existing = await db.clan_votes.where('[petition_id+voter_id]').equals([petitionId, voterId]).first()
  if (existing) {
    await db.clan_votes.update(existing.id, { vote_favor: favor, voted_at: nowIso() })
  } else {
    await db.clan_votes.add({ id: newId(), petition_id: petitionId, voter_id: voterId, vote_favor: favor, voted_at: nowIso() })
  }
  notify.saving()
  await resolveClanVoteIfThresholdMet(petitionId)
}

/** Mirrors trg_clan_vote_insert + resolve_clan_vote_threshold: fires after every vote, resolves the instant either side hits the threshold. */
async function resolveClanVoteIfThresholdMet(petitionId: string): Promise<void> {
  const details = await db.money_back_petitions.get(petitionId)
  if (!details || details.resolution_status !== 'escalated' || !details.escalation_votes_required) return

  const votes = await db.clan_votes.where('petition_id').equals(petitionId).toArray()
  const votesForPoster = votes.filter((v) => v.vote_favor === 'poster').length
  const votesForDebtor = votes.filter((v) => v.vote_favor === 'debtor').length
  const winner = resolveClanVoteWinner(votesForPoster, votesForDebtor, details.escalation_votes_required)
  if (winner) await resolveMoneyBackInFavorOf(petitionId, winner)
}

async function resolveMoneyBackInFavorOf(petitionId: string, favor: 'poster' | 'debtor'): Promise<void> {
  const details = await db.money_back_petitions.get(petitionId)
  if (!details) return
  if (favor === 'poster') {
    await db.money_back_petitions.update(petitionId, { resolution_status: 'resolved_favor_poster' })
    await db.settlements.add({
      id: newId(),
      source_type: 'money_back_petition',
      source_id: petitionId,
      debtor_id: details.debtor_id,
      creditor_id: details.creditor_id,
      amount: details.amount,
      status: 'accepted',
      created_at: nowIso(),
      resolved_at: nowIso(),
    })
  } else {
    await db.money_back_petitions.update(petitionId, { resolution_status: 'resolved_favor_debtor' })
  }
}

/**
 * Admin manual resolution. Only valid on an escalated or needs-review
 * petition — the recovered admin_resolve_clan_vote_tx.sql had no such
 * guard (a gap flagged during the backend review); adding it here since
 * this is new Phase 2 code, not a change to supabase/.
 */
export async function adminResolveMoneyBack(petitionId: string, favor: 'poster' | 'debtor'): Promise<void> {
  const details = await db.money_back_petitions.get(petitionId)
  if (!details) throw new Error('That petition no longer exists.')
  if (details.resolution_status !== 'escalated' && details.resolution_status !== 'needs_admin_review') {
    throw new Error('Only an escalated or needs-review claim can be admin-resolved.')
  }
  await resolveMoneyBackInFavorOf(petitionId, favor)
  notify.saving()
}

// ---------- Witness actions: nudge + co-confirm, not just visibility ----------

export async function addWitnessAction(petitionId: string, witnessId: string, action: 'nudge' | 'co_confirm'): Promise<void> {
  await db.witness_actions.add({ id: newId(), petition_id: petitionId, witness_id: witnessId, action, acted_at: nowIso() })
  notify.saving()
}

export async function listWitnessActions(petitionId: string): Promise<WitnessAction[]> {
  return db.witness_actions.where('petition_id').equals(petitionId).toArray()
}

// ---------- Deadline sweeps (mirror the Edge Functions locally) ----------

/** Mirrors sweep-money-back-deadlines + auto_accept_money_back.sql. */
/**
 * Wrapped in a single transaction spanning both tables — this is called
 * from a useEffect on two different screens, and under React StrictMode
 * every effect double-fires on mount. Without the transaction, two
 * concurrent calls could both read the same overdue petition as still
 * 'pending' before either write commits, and both would insert a
 * duplicate settlement (double-crediting the same claim). Same class of
 * bug, same fix, as ensureSeeded()/claimAvatar().
 */
export async function sweepMoneyBackDeadlines(): Promise<number> {
  const now = nowIso()
  return db.transaction('rw', db.money_back_petitions, db.settlements, async () => {
    const pending = await db.money_back_petitions.where('resolution_status').equals('pending').toArray()
    const expired = pending.filter((d) => d.deadline_at < now)
    for (const d of expired) {
      await db.money_back_petitions.update(d.petition_id, { resolution_status: 'auto_accepted' })
      await db.settlements.add({
        id: newId(),
        source_type: 'money_back_petition',
        source_id: d.petition_id,
        debtor_id: d.debtor_id,
        creditor_id: d.creditor_id,
        amount: d.amount,
        status: 'auto_accepted',
        created_at: nowIso(),
        resolved_at: nowIso(),
      })
    }
    return expired.length
  })
}

/**
 * Mirrors sweep-clan-vote-deadlines + resolve_clan_vote_deadline.sql
 * exactly: on timeout this NEVER declares a winner, only flags
 * needs_admin_review. Deliberately does not call resolveClanVoteWinner.
 */
export async function sweepClanVoteDeadlines(): Promise<number> {
  return db.transaction('rw', db.money_back_petitions, async () => {
    const escalated = await db.money_back_petitions.where('resolution_status').equals('escalated').toArray()
    const overdue = escalated.filter((d) => isPastEscalationDeadline(d.escalation_deadline_at))
    for (const d of overdue) {
      await db.money_back_petitions.update(d.petition_id, { resolution_status: 'needs_admin_review' })
    }
    return overdue.length
  })
}
