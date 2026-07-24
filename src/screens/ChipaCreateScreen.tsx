import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { createChipa } from '../services/chipas'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import { playActionBlip } from '../lib/sound'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { PixelTextField } from '../components/PixelTextField'
import { PixelNumberField } from '../components/PixelNumberField'
import { FieldError } from '../components/FieldError'
import { inputStyle, labelStyle } from '../styles/formStyles'
import type { Chipa } from '../types/db'

const DESCRIPTION_MAX_LENGTH = 80
const MAX_AMOUNT = 10_000_000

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
  const [amountError, setAmountError] = useState<string | undefined>()
  const [payerError, setPayerError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)

  function togglePayer(id: string) {
    setPayerIds((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]))
  }

  async function handleSave() {
    const amount = Number(totalAmount)
    setAmountError(undefined)
    setPayerError(undefined)

    if (!tripId) {
      setAmountError('No trip selected — go back and pick a trip.')
      return
    }
    if (!currentUser) {
      setAmountError('No logged-in user — try logging in again.')
      return
    }
    if (!totalAmount.trim() || Number.isNaN(amount) || amount <= 0) {
      setAmountError('Enter an amount greater than 0.')
      return
    }
    if (amount > MAX_AMOUNT) {
      setAmountError(`That's a big Chipa — keep it under ${MAX_AMOUNT.toLocaleString()}.`)
      return
    }
    if (payerIds.length === 0) {
      setPayerError('Pick at least one payer.')
      return
    }

    setSaving(true)
    let chipa: Chipa
    try {
      chipa = await runAction(
        () =>
          createChipa({
            trip_id: tripId,
            description: description.trim() || undefined,
            total_amount: amount,
            currency,
            created_by: currentUser.id,
            payer_ids: payerIds,
          }),
        { errorMessage: "Couldn't save the Chipa. Try again." },
      )
      playActionBlip()
    } catch {
      return
    } finally {
      setSaving(false)
    }
    navigate(`/trips/${tripId}/chipas/${chipa.id}`)
  }

  return (
    <div className="app-content">
      <ScreenHeader title={`New Chipa${trip ? ` — ${trip.name}` : ''}`} back />

      <div className="pixel-panel pixel-panel--raised">
        <label style={labelStyle} htmlFor="chipa-desc">
          What was it for?
        </label>
        <PixelTextField
          id="chipa-desc"
          placeholder="e.g. Dinner at Butt Karahi"
          value={description}
          onChange={setDescription}
          maxLength={DESCRIPTION_MAX_LENGTH}
        />

        <label style={labelStyle} htmlFor="chipa-amount">
          Total amount
        </label>
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ flex: 1 }}>
            <PixelNumberField id="chipa-amount" placeholder="0.00" value={totalAmount} onChange={setTotalAmount} />
          </div>
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} style={{ ...inputStyle, width: 90 }}>
            <option value="PKR">PKR</option>
            <option value="USD">USD</option>
          </select>
        </div>
        <FieldError message={amountError} />

        <label style={labelStyle}>Who paid?</label>
        {(members ?? []).length === 0 && (
          <p style={{ fontSize: 14, color: 'var(--color-text-dim)' }}>No clan members found.</p>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
          {(members ?? []).map((m) => (
            <label key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 18 }}>
              <input type="checkbox" checked={payerIds.includes(m.id)} onChange={() => togglePayer(m.id)} />
              {m.display_name}
            </label>
          ))}
        </div>
        <FieldError message={payerError} />
        <p style={{ fontSize: 14, color: 'var(--color-text-dim)' }}>
          Multiple payers pool into one total — no per-payer contribution tracking.
        </p>

        <PixelButton block onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Log Chipa (unsplit)'}
        </PixelButton>
        <p style={{ fontSize: 14, color: 'var(--color-text-dim)', marginTop: 8 }}>
          You can assign participants and split it later.
        </p>
      </div>
    </div>
  )
}
