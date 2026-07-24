import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { createChipa } from '../services/chipas'
import { useAuth } from '../lib/authContext'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { inputStyle, labelStyle } from '../styles/formStyles'

export function ChipaCreateScreen() {
  const { tripId } = useParams<{ tripId: string }>()
  const { currentUser } = useAuth()
  const navigate = useNavigate()
  const trip = useLiveQuery(() => (tripId ? db.trips.get(tripId) : undefined), [tripId])
  const members = useLiveQuery(() => db.profiles.where('status').equals('active').toArray(), [])

  const [description, setDescription] = useState('')
  const [totalAmount, setTotalAmount] = useState('')
  const [currency, setCurrency] = useState('PKR')
  const [payerIds, setPayerIds] = useState<string[]>([])
  const [error, setError] = useState('')

  function togglePayer(id: string) {
    setPayerIds((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]))
  }

  async function handleSave() {
    const amount = Number(totalAmount)
    if (!tripId || !currentUser) return
    if (!amount || amount <= 0) {
      setError('Enter an amount greater than 0.')
      return
    }
    if (payerIds.length === 0) {
      setError('Pick at least one payer.')
      return
    }
    const chipa = await createChipa({
      trip_id: tripId,
      description: description.trim() || undefined,
      total_amount: amount,
      currency,
      created_by: currentUser.id,
      payer_ids: payerIds,
    })
    navigate(`/trips/${tripId}/chipas/${chipa.id}`)
  }

  return (
    <div className="app-content">
      <ScreenHeader title={`New Chipa${trip ? ` — ${trip.name}` : ''}`} back />

      <div className="pixel-panel pixel-panel--raised">
        <label style={labelStyle} htmlFor="chipa-desc">
          What was it for?
        </label>
        <input
          id="chipa-desc"
          placeholder="e.g. Dinner at Butt Karahi"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          style={inputStyle}
        />

        <label style={labelStyle} htmlFor="chipa-amount">
          Total amount
        </label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            id="chipa-amount"
            type="number"
            inputMode="decimal"
            placeholder="0.00"
            value={totalAmount}
            onChange={(e) => setTotalAmount(e.target.value)}
            style={{ ...inputStyle, flex: 1 }}
          />
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} style={{ ...inputStyle, width: 90 }}>
            <option value="PKR">PKR</option>
            <option value="USD">USD</option>
          </select>
        </div>

        <label style={labelStyle}>Who paid?</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
          {(members ?? []).map((m) => (
            <label key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 18 }}>
              <input type="checkbox" checked={payerIds.includes(m.id)} onChange={() => togglePayer(m.id)} />
              {m.display_name}
            </label>
          ))}
        </div>
        <p style={{ fontSize: 14, color: 'var(--color-text-dim)' }}>
          Multiple payers pool into one total — no per-payer contribution tracking.
        </p>

        {error && <p style={{ color: 'var(--color-red)', fontSize: 15 }}>{error}</p>}

        <PixelButton block onClick={handleSave}>
          Log Chipa (unsplit)
        </PixelButton>
        <p style={{ fontSize: 14, color: 'var(--color-text-dim)', marginTop: 8 }}>
          You can assign participants and split it later.
        </p>
      </div>
    </div>
  )
}
