import { db } from '../lib/db'

export interface MemberBalanceRow {
  debtor_id: string
  creditor_id: string
  net_owed: number
}

/**
 * Local mirror of the `member_balances` Postgres view
 * (supabase/migrations/0015_view_member_balances.sql): sums 'accepted' and
 * 'auto_accepted' settlements per directed (debtor, creditor) pair. This is
 * the single source of truth for "who owes whom" — screens must read
 * through this, never sum Kharchas or settlements themselves.
 */
export async function getMemberBalances(): Promise<MemberBalanceRow[]> {
  const settlements = await db.settlements
    .where('status')
    .anyOf('accepted', 'auto_accepted')
    .toArray()

  const totals = new Map<string, MemberBalanceRow>()
  for (const s of settlements) {
    const key = `${s.debtor_id}:${s.creditor_id}`
    const existing = totals.get(key)
    if (existing) {
      existing.net_owed = Math.round((existing.net_owed + s.amount) * 100) / 100
    } else {
      totals.set(key, { debtor_id: s.debtor_id, creditor_id: s.creditor_id, net_owed: s.amount })
    }
  }
  return [...totals.values()]
}

export async function getBalancesForUser(userId: string): Promise<MemberBalanceRow[]> {
  const all = await getMemberBalances()
  return all.filter((row) => row.debtor_id === userId || row.creditor_id === userId)
}
