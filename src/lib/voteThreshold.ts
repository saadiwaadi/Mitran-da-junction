// Client-side mirror of the vote-threshold logic in
// 0019_resolve_clan_vote_threshold.sql (and the analogous check in the
// check-add-member-votes Edge Function), plus the deadline check in
// 0020_resolve_clan_vote_deadline.sql. Kept as pure functions so they can
// be tested the same way computeKharchaShares is — no Dexie/I-O here.
//
// Deliberately split "who won" from "did the deadline pass" into two
// separate functions that never call each other. This mirrors the
// checkpoint's explicit decision: a timeout NEVER auto-favors a side, it
// only flags needs_admin_review. Keeping them separate makes that
// impossible to accidentally wire together wrong.

/** 1/3 majority of eligible voters, rounded up, minimum 1 (a clan of 1-2 still needs someone to vote). */
export function computeVotesRequired(eligibleVoterCount: number): number {
  return Math.max(1, Math.ceil(eligibleVoterCount / 3))
}

export function isAddMemberThresholdMet(yesVotes: number, votesRequired: number): boolean {
  return yesVotes >= votesRequired
}

export type ClanVoteWinner = 'poster' | 'debtor' | null

/**
 * Mirrors resolve_clan_vote_threshold: resolves the moment either side
 * hits the required count. Ties (both somehow at/above threshold in the
 * same evaluation) resolve in favor of whichever count is passed first —
 * poster is checked first, matching the SQL's IF/ELSIF ordering.
 */
export function resolveClanVoteWinner(votesForPoster: number, votesForDebtor: number, votesRequired: number): ClanVoteWinner {
  if (votesForPoster >= votesRequired) return 'poster'
  if (votesForDebtor >= votesRequired) return 'debtor'
  return null
}

/**
 * Mirrors resolve_clan_vote_deadline: purely a "has the clock run out"
 * check. Does NOT declare a winner — the caller is expected to flag
 * needs_admin_review when this returns true, never to pick a side.
 */
export function isPastEscalationDeadline(escalationDeadlineAt: string | null | undefined, now: number = Date.now()): boolean {
  if (!escalationDeadlineAt) return false
  return new Date(escalationDeadlineAt).getTime() < now
}
