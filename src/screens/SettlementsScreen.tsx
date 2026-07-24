import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import {
  acceptSettlement,
  hasNoPendingSettlementsBetween,
  listSettlementsForUser,
  rejectSettlement,
  sweepExpiredSettlements,
} from '../services/settlements'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import { playActionBlip, playLevelUpChime } from '../lib/sound'
import { confirmAction } from '../lib/confirm'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { PixelTextField } from '../components/PixelTextField'
import { hoursUntil } from '../lib/time'
import type { Settlement } from '../types/db'

const STATUS_COLOR: Record<Settlement['status'], string> = {
  pending: 'var(--color-yellow)',
  accepted: 'var(--color-green)',
  auto_accepted: 'var(--color-green)',
  rejected: 'var(--color-red)',
}

const REASON_MAX_LENGTH = 100

export function SettlementsScreen() {
  const { currentUser } = useAuth()
  const settlementsTick = useLiveQuery(() => db.settlements.toArray(), [])
  const [settlements, setSettlements] = useState<Settlement[]>([])
  const members = useLiveQuery(() => db.profiles.toArray(), []) ?? []
  const nameOf = (id: string) => members.find((m) => m.id === id)?.display_name ?? 'Unknown member'

  useEffect(() => {
    runAction(() => sweepExpiredSettlements(), { errorMessage: "Couldn't check for expired settlements." }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!currentUser) return
    listSettlementsForUser(currentUser.id)
      .then(setSettlements)
      .catch((err) => console.error('Failed to load settlements:', err))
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
          <AwaitingSettlementCard key={s.id} settlement={s} debtorName={nameOf(s.debtor_id)} />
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
            <p style={{ fontSize: 13, color: 'var(--color-text-dim)', margin: '4px 0 0' }}>{hoursUntil(s.deadline_at)}</p>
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
            {s.status === 'rejected' && s.reject_reason && (
              <p style={{ fontSize: 14, color: 'var(--color-text-dim)', margin: '4px 0 0' }}>"{s.reject_reason}"</p>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function AwaitingSettlementCard({ settlement, debtorName }: { settlement: Settlement; debtorName: string }) {
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleAccept() {
    const ok = await confirmAction(`Confirm you received ${settlement.amount.toFixed(2)} from ${debtorName}?`, {
      confirmLabel: 'Yes, received',
      danger: false,
    })
    if (!ok) return
    setBusy(true)
    try {
      await runAction(() => acceptSettlement(settlement.id), {
        successMessage: 'Settlement accepted.',
        errorMessage: "Couldn't accept this settlement. Try again.",
      })
      const cleared = await hasNoPendingSettlementsBetween(settlement.debtor_id, settlement.creditor_id)
      if (cleared) playLevelUpChime()
      else playActionBlip()
    } catch {
      // handled by runAction's toast
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmReject() {
    setBusy(true)
    try {
      await runAction(() => rejectSettlement(settlement.id, reason.trim() || undefined), {
        successMessage: 'Settlement rejected.',
        errorMessage: "Couldn't reject this settlement. Try again.",
      })
    } catch {
      return
    } finally {
      setBusy(false)
    }
    setRejecting(false)
    setReason('')
  }

  return (
    <div className="pixel-panel pixel-panel--raised">
      <p style={{ margin: 0 }}>
        <strong>{debtorName}</strong> says they paid you{' '}
        <strong style={{ color: 'var(--color-green)' }}>{settlement.amount.toFixed(2)}</strong>
      </p>
      <p style={{ fontSize: 13, color: 'var(--color-text-dim)', margin: '4px 0 10px' }}>
        {hoursUntil(settlement.deadline_at)} before this auto-accepts
      </p>

      {!rejecting ? (
        <div style={{ display: 'flex', gap: 8 }}>
          <PixelButton small variant="green" onClick={handleAccept} disabled={busy}>
            Accept
          </PixelButton>
          <PixelButton small variant="red" onClick={() => setRejecting(true)} disabled={busy}>
            Reject
          </PixelButton>
        </div>
      ) : (
        <div>
          <PixelTextField
            value={reason}
            onChange={setReason}
            placeholder="Why? (optional)"
            maxLength={REASON_MAX_LENGTH}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <PixelButton small variant="ghost" onClick={() => setRejecting(false)} disabled={busy}>
              Cancel
            </PixelButton>
            <PixelButton small variant="red" onClick={handleConfirmReject} disabled={busy}>
              {busy ? 'Rejecting...' : 'Confirm Reject'}
            </PixelButton>
          </div>
        </div>
      )}
    </div>
  )
}
