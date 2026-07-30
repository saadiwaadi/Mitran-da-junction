import { db, newId, nowIso } from '../lib/db'
import { notify } from '../lib/notify'
import { listPayers } from './kharchas'
import type { Kharcha, KharchaParticipant, Settlement } from '../types/db'

const SETTLEMENT_DEADLINE_HOURS = 48

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export async function createSettlement(input: {
  source_type: Settlement['source_type']
  source_id: string
  debtor_id: string
  creditor_id: string
  amount: number
}): Promise<Settlement> {
  const now = new Date()
  const deadline = new Date(now.getTime() + SETTLEMENT_DEADLINE_HOURS * 60 * 60 * 1000)
  const settlement: Settlement = {
    id: newId(),
    source_type: input.source_type,
    source_id: input.source_id,
    debtor_id: input.debtor_id,
    creditor_id: input.creditor_id,
    amount: input.amount,
    status: 'pending',
    created_at: now.toISOString(),
    deadline_at: deadline.toISOString(),
  }
  await db.settlements.add(settlement)
  notify.saving()
  return settlement
}

/**
 * Settles a participant's final_amount_owed on a Kharcha. Per the checkpoint:
 * "When debtors repay, each debtor's payment splits evenly across all
 * payers of that Kharcha" — so this creates one pending settlement per payer,
 * not one lump settlement, since settlements.source_id must trace back to
 * this specific Kharcha.
 */
export async function settleKharchaShare(kharcha: Kharcha, participant: KharchaParticipant): Promise<Settlement[]> {
  const payers = await listPayers(kharcha.id)
  if (payers.length === 0 || participant.final_amount_owed <= 0) return []
  const perPayer = round2(participant.final_amount_owed / payers.length)
  const settlements: Settlement[] = []
  for (const payer of payers) {
    // A payer who is also a participant already covered their own share by
    // paying out of pocket — no settlement needed against themselves.
    if (payer.member_id === participant.member_id) continue
    settlements.push(
      await createSettlement({
        source_type: 'kharcha',
        source_id: kharcha.id,
        debtor_id: participant.member_id,
        creditor_id: payer.member_id,
        amount: perPayer,
      }),
    )
  }
  return settlements
}

export async function listSettlementsForSource(sourceId: string): Promise<Settlement[]> {
  return db.settlements.where('source_id').equals(sourceId).toArray()
}

export async function listSettlementsForUser(userId: string): Promise<Settlement[]> {
  const [asDebtor, asCreditor] = await Promise.all([
    db.settlements.where('debtor_id').equals(userId).toArray(),
    db.settlements.where('creditor_id').equals(userId).toArray(),
  ])
  const byId = new Map<string, Settlement>()
  for (const s of [...asDebtor, ...asCreditor]) byId.set(s.id, s)
  return [...byId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function acceptSettlement(id: string): Promise<void> {
  const updated = await db.settlements.update(id, { status: 'accepted', resolved_at: nowIso() })
  if (updated === 0) throw new Error('That settlement no longer exists — the list may be out of date.')
  notify.saving()
}

/**
 * True once nothing is left `pending` between this debtor and creditor —
 * the "debt cleared" moment the sound-FX level-up chime celebrates. Call
 * after accepting a settlement between the two.
 */
export async function hasNoPendingSettlementsBetween(debtorId: string, creditorId: string): Promise<boolean> {
  const pending = await db.settlements.where('status').equals('pending').toArray()
  return !pending.some((s) => s.debtor_id === debtorId && s.creditor_id === creditorId)
}

export async function rejectSettlement(id: string, reason?: string): Promise<void> {
  const updated = await db.settlements.update(id, { status: 'rejected', resolved_at: nowIso(), reject_reason: reason })
  if (updated === 0) throw new Error('That settlement no longer exists — the list may be out of date.')
  notify.saving()
}

/**
 * Mirrors the sweep-settlement-deadlines Edge Function locally: pending
 * settlements past their deadline auto-accept. Update-only (no insert), so
 * a StrictMode double-invoke re-applies the same status idempotently
 * rather than duplicating data — lower risk than sweepMoneyBackDeadlines —
 * but still transaction-wrapped for consistency and to keep the
 * read-then-write from ever observing a half-applied sweep.
 */
export async function sweepExpiredSettlements(): Promise<number> {
  const now = new Date().toISOString()
  return db.transaction('rw', db.settlements, async () => {
    const pending = await db.settlements.where('status').equals('pending').toArray()
    const expired = pending.filter((s) => s.deadline_at && s.deadline_at < now)
    await Promise.all(expired.map((s) => db.settlements.update(s.id, { status: 'auto_accepted', resolved_at: nowIso() })))
    return expired.length
  })
}
