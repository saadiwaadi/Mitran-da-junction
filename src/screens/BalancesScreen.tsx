import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { getBalancesForUser, type MemberBalanceRow } from '../services/balances'
import { useAuth } from '../lib/authContext'
import { notify } from '../lib/notify'
import { ScreenHeader } from '../components/ScreenHeader'

export function BalancesScreen() {
  const { currentUser } = useAuth()
  // Settlements table drives the balances — subscribe so the view updates
  // live as accept/reject/settle actions happen elsewhere in the app.
  const settlementsVersion = useLiveQuery(() => db.settlements.toArray(), [])
  const [rows, setRows] = useState<MemberBalanceRow[]>([])

  useEffect(() => {
    if (!currentUser) return
    getBalancesForUser(currentUser.id)
      .then(setRows)
      .catch((err) => {
        console.error('Failed to load balances:', err)
        notify.error("Couldn't load balances. Try reloading.")
      })
  }, [currentUser, settlementsVersion])

  const members = useLiveQuery(() => db.profiles.toArray(), []) ?? []
  const nameOf = (id: string) => members.find((m) => m.id === id)?.display_name ?? 'Unknown member'

  if (!currentUser) return null

  const youOwe = rows.filter((r) => r.debtor_id === currentUser.id)
  const owedToYou = rows.filter((r) => r.creditor_id === currentUser.id)

  return (
    <div className="app-content">
      <ScreenHeader title="Balances" />
      <p style={{ fontSize: 14, color: 'var(--color-text-dim)', marginTop: -8, marginBottom: 20 }}>
        Reads straight from settled settlements — same numbers member_balances will show once synced.
      </p>

      <h2>You owe</h2>
      {youOwe.length === 0 && <p style={{ color: 'var(--color-text-dim)' }}>Nothing outstanding. 🎉</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
        {youOwe.map((r) => (
          <div key={`${r.debtor_id}:${r.creditor_id}`} className="pixel-panel" style={{ borderColor: 'var(--color-red)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{nameOf(r.creditor_id)}</span>
              <strong style={{ color: 'var(--color-red)' }}>{r.net_owed.toFixed(2)}</strong>
            </div>
          </div>
        ))}
      </div>

      <h2>Owed to you</h2>
      {owedToYou.length === 0 && <p style={{ color: 'var(--color-text-dim)' }}>Nobody owes you right now.</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {owedToYou.map((r) => (
          <div key={`${r.debtor_id}:${r.creditor_id}`} className="pixel-panel" style={{ borderColor: 'var(--color-green)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{nameOf(r.debtor_id)}</span>
              <strong style={{ color: 'var(--color-green)' }}>{r.net_owed.toFixed(2)}</strong>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
