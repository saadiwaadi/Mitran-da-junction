import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../lib/db'
import { hasNoPendingSettlementsBetween } from './settlements'
import type { Settlement } from '../types/db'

function settlement(id: string, debtor: string, creditor: string, status: Settlement['status']): Settlement {
  return {
    id,
    source_type: 'kharcha',
    source_id: 'kharcha-x',
    debtor_id: debtor,
    creditor_id: creditor,
    amount: 50,
    status,
    created_at: new Date().toISOString(),
    deadline_at: new Date().toISOString(),
  }
}

describe('hasNoPendingSettlementsBetween (sound-FX level-up trigger)', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('is true once the only settlement between the pair is accepted', async () => {
    await db.settlements.add(settlement('s-1', 'B', 'A', 'accepted'))
    expect(await hasNoPendingSettlementsBetween('B', 'A')).toBe(true)
  })

  it('is false while another settlement between the same pair is still pending', async () => {
    await db.settlements.add(settlement('s-1', 'B', 'A', 'accepted'))
    await db.settlements.add(settlement('s-2', 'B', 'A', 'pending'))
    expect(await hasNoPendingSettlementsBetween('B', 'A')).toBe(false)
  })

  it('ignores a pending settlement between an unrelated pair', async () => {
    await db.settlements.add(settlement('s-1', 'B', 'A', 'accepted'))
    await db.settlements.add(settlement('s-2', 'C', 'A', 'pending'))
    expect(await hasNoPendingSettlementsBetween('B', 'A')).toBe(true)
  })
})
