import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { acceptSettlement, listSettlementsForUser, rejectSettlement, sweepExpiredSettlements } from '../services/settlements'
import { useAuth } from '../lib/authContext'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import type { Settlement } from '../types/db'

const STATUS_COLOR: Record<Settlement['status'], string> = {
  pending: 'var(--color-yellow)',
  accepted: 'var(--color-green)',
  auto_accepted: 'var(--color-green)',
  rejected: 'var(--color-red)',
}

function hoursUntil(iso?: string): string {
  if (!iso) return ''
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return 'past deadline'
  const hrs = Math.round(ms / (1000 * 60 * 60))
  return `${hrs}h left`
}

export function SettlementsScreen() {
  const { currentUser } = useAuth()
  const settlementsTick = useLiveQuery(() => db.settlements.toArray(), [])
  const [settlements, setSettlements] = useState<Settlement[]>([])
  const members = useLiveQuery(() => db.profiles.toArray(), []) ?? []
  const nameOf = (id: string) => members.find((m) => m.id === id)?.display_name ?? '?'

  useEffect(() => {
    sweepExpiredSettlements()
  }, [])

  useEffect(() => {
    if (!currentUser) return
    listSettlementsForUser(currentUser.id).then(setSettlements)
  }, [currentUser, settlementsTick])

  if (!currentUser) return null

  const awaitingYou = settlements.filter((s) => s.status === 'pending' && s.creditor_id === currentUser.id)
  const waitingOnOthers = settlements.filter((s) => s.status === 'pending' && s.debtor_id === currentUser.id)
  const history = settlements.filter((s) => s.status !== 'pending')

  return (
    <div className="app-content">
      <ScreenHeader title="Settlements" />

      <h2>Awaiting your confirmation</h2>
      {awaitingYou.length === 0 && <p style={{ color: 'var(--color-text-dim)' }}>Nothing to confirm.</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
        {awaitingYou.map((s) => (
          <div key={s.id} className="pixel-panel pixel-panel--raised">
            <p style={{ margin: 0 }}>
              <strong>{nameOf(s.debtor_id)}</strong> says they paid you{' '}
              <strong style={{ color: 'var(--color-green)' }}>{s.amount.toFixed(2)}</strong>
            </p>
            <p style={{ fontSize: 13, color: 'var(--color-text-dim)', margin: '4px 0 10px' }}>
              {hoursUntil(s.deadline_at)} before this auto-accepts
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <PixelButton small variant="green" onClick={() => acceptSettlement(s.id)}>
                Accept
              </PixelButton>
              <PixelButton small variant="red" onClick={() => rejectSettlement(s.id, 'Not received')}>
                Reject
              </PixelButton>
            </div>
          </div>
        ))}
      </div>

      <h2>Waiting on others</h2>
      {waitingOnOthers.length === 0 && <p style={{ color: 'var(--color-text-dim)' }}>Nothing pending.</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
        {waitingOnOthers.map((s) => (
          <div key={s.id} className="pixel-panel">
            <p style={{ margin: 0 }}>
              Waiting on <strong>{nameOf(s.creditor_id)}</strong> to confirm{' '}
              <strong style={{ color: 'var(--color-yellow)' }}>{s.amount.toFixed(2)}</strong>
            </p>
            <p style={{ fontSize: 13, color: 'var(--color-text-dim)', margin: '4px 0 0' }}>
              {hoursUntil(s.deadline_at)}
            </p>
          </div>
        ))}
      </div>

      <h2>History</h2>
      {history.length === 0 && <p style={{ color: 'var(--color-text-dim)' }}>No resolved settlements yet.</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {history.map((s) => (
          <div key={s.id} className="pixel-panel" style={{ padding: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
              <span>
                {nameOf(s.debtor_id)} → {nameOf(s.creditor_id)}: {s.amount.toFixed(2)}
              </span>
              <span style={{ color: STATUS_COLOR[s.status], fontFamily: 'var(--font-pixel)', fontSize: 8 }}>
                {s.status.toUpperCase()}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
