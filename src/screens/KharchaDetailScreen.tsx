import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import {
  addParticipant,
  addSponsorship,
  listPayers,
  removeParticipant,
  removeSponsorship,
  updateParticipantOverride,
} from '../services/kharchas'
import { listSettlementsForSource, settleKharchaShare } from '../services/settlements'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import { confirmAction } from '../lib/confirm'
import { notify } from '../lib/notify'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { PixelNumberField } from '../components/PixelNumberField'
import { FieldError } from '../components/FieldError'
import { inputStyle, labelStyle } from '../styles/formStyles'
import type { Kharcha, KharchaParticipant, OverrideType } from '../types/db'

const OVERRIDE_LABEL: Record<OverrideType, string> = {
  none: 'EVEN SPLIT',
  let_off: 'LET OFF',
  partial: 'PARTIAL',
  treat: 'TREAT',
}

const OVERRIDE_COLOR: Record<OverrideType, string> = {
  none: 'var(--color-text-dim)',
  let_off: 'var(--color-teal)',
  treat: 'var(--color-teal)',
  partial: 'var(--color-yellow)',
}

function parsePositiveAmount(raw: string): number | null {
  const n = Number(raw)
  if (!raw.trim() || Number.isNaN(n) || n <= 0) return null
  return n
}

export function KharchaDetailScreen() {
  const { kharchaId } = useParams<{ tripId: string; kharchaId: string }>()
  const { currentUser } = useAuth()
  const kharcha = useLiveQuery(() => (kharchaId ? db.kharchas.get(kharchaId) : undefined), [kharchaId])
  const members = useLiveQuery(async () => {
    if (!kharchaId) return []
    const k = await db.kharchas.get(kharchaId)
    if (!k) return []
    const relations = await db.trip_members.where('trip_id').equals(k.trip_id).toArray()
    const userIds = relations.map((r) => r.user_id)
    if (userIds.length === 0) return []
    return db.profiles.where('id').anyOf(userIds).toArray()
  }, [kharchaId]) ?? []
  const participants =
    useLiveQuery(() => (kharchaId ? db.kharcha_participants.where('kharcha_id').equals(kharchaId).toArray() : []), [kharchaId]) ?? []
  const payers = useLiveQuery(() => (kharchaId ? listPayers(kharchaId) : []), [kharchaId]) ?? []

  const memberName = (id: string) => members.find((m) => m.id === id)?.display_name ?? 'Unknown member'

  const [addingMemberId, setAddingMemberId] = useState('')
  const [addingOverride, setAddingOverride] = useState<OverrideType>('none')
  const [addingValue, setAddingValue] = useState('')
  const [addValueError, setAddValueError] = useState<string | undefined>()
  const [addingParticipant, setAddingParticipant] = useState(false)

  const participantMemberIds = new Set(participants.map((p) => p.member_id))
  const availableToAdd = members.filter((m) => !participantMemberIds.has(m.id))

  async function handleAddParticipant() {
    if (!kharchaId || !addingMemberId) return
    let overrideValue: number | undefined
    if (addingOverride === 'partial') {
      const parsed = parsePositiveAmount(addingValue)
      if (parsed === null) {
        setAddValueError('Enter a partial amount greater than 0.')
        return
      }
      overrideValue = parsed
    }
    setAddValueError(undefined)
    setAddingParticipant(true)
    try {
      await runAction(() => addParticipant(kharchaId, addingMemberId, addingOverride, overrideValue), {
        errorMessage: "Couldn't add that participant. Try again.",
      })
    } catch {
      return
    } finally {
      setAddingParticipant(false)
    }
    setAddingMemberId('')
    setAddingOverride('none')
    setAddingValue('')
  }

  if (kharcha === undefined) return null
  if (kharcha === null) return <div className="app-content">Kharcha not found.</div>

  const totalCollected = participants.reduce((sum, p) => sum + p.final_amount_owed, 0)
  const absorbedByPayer = Math.round((kharcha.total_amount - totalCollected) * 100) / 100

  return (
    <div className="app-content">
      <ScreenHeader title={kharcha.description || 'Kharcha'} back />

      <div className="pixel-panel" style={{ marginBottom: 16 }}>
        <p style={{ margin: 0, fontSize: 26 }}>
          {kharcha.currency} {kharcha.total_amount.toFixed(2)}
        </p>
        <p style={{ margin: '4px 0 0', fontSize: 15, color: 'var(--color-text-dim)' }}>
          Paid by {payers.map((p) => memberName(p.member_id)).join(', ') || 'nobody yet'}
        </p>
        <p
          style={{
            margin: '8px 0 0',
            fontFamily: 'var(--font-pixel)',
            fontSize: 9,
            color: kharcha.status === 'split' ? 'var(--color-green)' : 'var(--color-yellow)',
          }}
        >
          {kharcha.status.toUpperCase()}
        </p>
        {absorbedByPayer > 0 && (
          <p style={{ margin: '8px 0 0', fontSize: 14, color: 'var(--color-teal)' }}>
            {kharcha.currency} {absorbedByPayer.toFixed(2)} absorbed by the payer (forgiven, not redistributed)
          </p>
        )}
      </div>

      <h2>Participants</h2>
      {participants.length === 0 && (
        <p style={{ color: 'var(--color-text-dim)' }}>No participants yet — add the first one below.</p>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
        {participants.map((p) => (
          <ParticipantRow
            key={p.id}
            kharcha={kharcha}
            participant={p}
            memberName={memberName(p.member_id)}
            currency={kharcha.currency}
            allParticipants={participants}
            memberNameOf={memberName}
            currentUserId={currentUser?.id}
          />
        ))}
      </div>

      {availableToAdd.length > 0 ? (
        <div className="pixel-panel pixel-panel--raised">
          <h3>Add participant</h3>
          <label style={labelStyle}>Member</label>
          <select value={addingMemberId} onChange={(e) => setAddingMemberId(e.target.value)} style={inputStyle}>
            <option value="">Choose...</option>
            {availableToAdd.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}
              </option>
            ))}
          </select>

          <label style={labelStyle}>Override</label>
          <select
            value={addingOverride}
            onChange={(e) => {
              setAddingOverride(e.target.value as OverrideType)
              setAddValueError(undefined)
            }}
            style={inputStyle}
          >
            <option value="none">Even split (default)</option>
            <option value="partial">Partial — custom amount</option>
            <option value="let_off">Let off — pays nothing</option>
            <option value="treat">Treat — pays nothing</option>
          </select>

          {addingOverride === 'partial' && (
            <>
              <label style={labelStyle}>Amount</label>
              <PixelNumberField value={addingValue} onChange={setAddingValue} placeholder="0.00" />
              <FieldError message={addValueError} />
            </>
          )}

          <PixelButton block disabled={!addingMemberId || addingParticipant} onClick={handleAddParticipant}>
            {addingParticipant ? 'Adding...' : 'Add'}
          </PixelButton>
        </div>
      ) : (
        members.length > 0 && (
          <p style={{ color: 'var(--color-text-dim)', fontSize: 14 }}>Every clan member is already a participant.</p>
        )
      )}
    </div>
  )
}

function ParticipantRow({
  kharcha,
  participant,
  memberName,
  currency,
  allParticipants,
  memberNameOf,
  currentUserId,
}: {
  kharcha: Kharcha
  participant: KharchaParticipant
  memberName: string
  currency: string
  allParticipants: { id: string; member_id: string }[]
  memberNameOf: (id: string) => string
  currentUserId?: string
}) {
  const sponsorships =
    useLiveQuery(() => db.kharcha_sponsorships.where('kharcha_participant_id').equals(participant.id).toArray(), [participant.id]) ?? []
  const existingSettlements = useLiveQuery(() => listSettlementsForSource(kharcha.id), [kharcha.id]) ?? []
  const alreadySettled = existingSettlements.some((s) => s.debtor_id === participant.member_id && s.status !== 'rejected')

  const [editingOverride, setEditingOverride] = useState(false)
  const [overrideType, setOverrideType] = useState<OverrideType>(participant.override_type)
  const [overrideValue, setOverrideValue] = useState(String(participant.override_value ?? ''))
  const [overrideError, setOverrideError] = useState<string | undefined>()
  const [savingOverride, setSavingOverride] = useState(false)

  const [addingSponsorId, setAddingSponsorId] = useState('')
  const [addingSponsorAmount, setAddingSponsorAmount] = useState('')
  const [sponsorError, setSponsorError] = useState<string | undefined>()
  const [addingSponsor, setAddingSponsor] = useState(false)
  const [settling, setSettling] = useState(false)

  const isForgiven = participant.override_type === 'let_off' || participant.override_type === 'treat'
  const sponsoredIds = new Set(sponsorships.map((s) => s.sponsor_id))
  const availableSponsors = allParticipants.filter((p) => p.id !== participant.id && !sponsoredIds.has(p.member_id))

  async function saveOverride() {
    let value: number | undefined
    if (overrideType === 'partial') {
      const parsed = parsePositiveAmount(overrideValue)
      if (parsed === null) {
        setOverrideError('Enter a partial amount greater than 0.')
        return
      }
      value = parsed
    }
    setOverrideError(undefined)
    setSavingOverride(true)
    try {
      await runAction(() => updateParticipantOverride(participant.id, overrideType, value), {
        errorMessage: "Couldn't update this override. Try again.",
      })
    } catch {
      return
    } finally {
      setSavingOverride(false)
    }
    setEditingOverride(false)
  }

  async function handleRemoveParticipant() {
    const ok = await confirmAction(`Remove ${memberName} from this Kharcha? Their shares will be recalculated.`, {
      confirmLabel: 'Remove',
    })
    if (!ok) return
    await runAction(() => removeParticipant(participant.id), {
      successMessage: `${memberName} removed.`,
      errorMessage: "Couldn't remove this participant.",
    }).catch(() => {})
  }

  async function handleSettleShare() {
    setSettling(true)
    try {
      const created = await runAction(() => settleKharchaShare(kharcha, participant), {
        errorMessage: "Couldn't start the settlement. Try again.",
      })
      if (created.length === 0) {
        notify.info("You're the only payer on this Kharcha — nothing to settle.")
        return
      }
      notify.success('Settlement started — waiting on confirmation.')
    } catch {
      // handled by runAction's toast
    } finally {
      setSettling(false)
    }
  }

  async function handleAddSponsor() {
    if (!addingSponsorId) {
      setSponsorError('Pick who is sponsoring.')
      return
    }
    let amount: number | undefined
    if (addingSponsorAmount.trim()) {
      const parsed = parsePositiveAmount(addingSponsorAmount)
      if (parsed === null) {
        setSponsorError('Custom amount must be greater than 0, or leave it blank for an even split.')
        return
      }
      amount = parsed
    }
    setSponsorError(undefined)
    setAddingSponsor(true)
    try {
      await runAction(() => addSponsorship(participant.id, addingSponsorId, amount), {
        errorMessage: "Couldn't add that sponsor. Try again.",
      })
    } catch {
      return
    } finally {
      setAddingSponsor(false)
    }
    setAddingSponsorId('')
    setAddingSponsorAmount('')
  }

  async function handleRemoveSponsorship(sponsorshipId: string, sponsorName: string) {
    const ok = await confirmAction(`Remove ${sponsorName} as a sponsor?`, { confirmLabel: 'Remove' })
    if (!ok) return
    await runAction(() => removeSponsorship(sponsorshipId), {
      successMessage: `${sponsorName} is no longer sponsoring.`,
      errorMessage: "Couldn't remove that sponsor.",
    }).catch(() => {})
  }

  return (
    <div className="pixel-panel pixel-panel--raised">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <strong>{memberName}</strong>
        <span style={{ fontSize: 20 }}>
          {currency} {participant.final_amount_owed.toFixed(2)}
        </span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
        <span
          style={{
            fontFamily: 'var(--font-pixel)',
            fontSize: 8,
            color: OVERRIDE_COLOR[participant.override_type],
          }}
        >
          {OVERRIDE_LABEL[participant.override_type]}
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={() => {
              setEditingOverride((v) => !v)
              setOverrideError(undefined)
            }}
            style={{ background: 'none', border: 'none', color: 'var(--color-teal)', cursor: 'pointer', fontSize: 14 }}
          >
            edit
          </button>
          <button
            onClick={handleRemoveParticipant}
            style={{ background: 'none', border: 'none', color: 'var(--color-red)', cursor: 'pointer', fontSize: 14 }}
          >
            remove
          </button>
        </div>
      </div>

      {currentUserId === participant.member_id && participant.final_amount_owed > 0 && (
        <div style={{ marginTop: 8 }}>
          {alreadySettled ? (
            <p style={{ fontSize: 13, color: 'var(--color-green)', margin: 0 }}>Settlement started ✓</p>
          ) : (
            <PixelButton small variant="green" onClick={handleSettleShare} disabled={settling}>
              {settling ? 'Starting...' : 'I paid my share'}
            </PixelButton>
          )}
        </div>
      )}

      {editingOverride && (
        <div style={{ marginTop: 10 }}>
          <select
            value={overrideType}
            onChange={(e) => {
              setOverrideType(e.target.value as OverrideType)
              setOverrideError(undefined)
            }}
            style={inputStyle}
          >
            <option value="none">Even split</option>
            <option value="partial">Partial — custom amount</option>
            <option value="let_off">Let off</option>
            <option value="treat">Treat</option>
          </select>
          {overrideType === 'partial' && <PixelNumberField value={overrideValue} onChange={setOverrideValue} placeholder="0.00" />}
          <FieldError message={overrideError} />
          <PixelButton small onClick={saveOverride} disabled={savingOverride}>
            {savingOverride ? 'Saving...' : 'Save'}
          </PixelButton>
        </div>
      )}

      {isForgiven && (
        <div style={{ marginTop: 10, borderTop: '1px dashed var(--color-border-soft)', paddingTop: 10 }}>
          <p style={{ fontSize: 14, color: 'var(--color-text-dim)', margin: '0 0 6px' }}>Sponsors (optional)</p>
          {sponsorships.length === 0 && (
            <p style={{ fontSize: 13, color: 'var(--color-text-dim)' }}>
              Nobody sponsoring — forgiven amount absorbed by the payer.
            </p>
          )}
          {sponsorships.map((s) => (
            <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15, marginBottom: 4 }}>
              <span>
                {memberNameOf(s.sponsor_id)}{' '}
                {s.sponsor_amount != null ? `— ${currency} ${s.sponsor_amount.toFixed(2)}` : '(even split)'}
              </span>
              <button
                onClick={() => handleRemoveSponsorship(s.id, memberNameOf(s.sponsor_id))}
                style={{ background: 'none', border: 'none', color: 'var(--color-red)', cursor: 'pointer', fontSize: 13 }}
              >
                remove
              </button>
            </div>
          ))}

          {availableSponsors.length > 0 ? (
            <>
              <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                <select
                  value={addingSponsorId}
                  onChange={(e) => {
                    setAddingSponsorId(e.target.value)
                    setSponsorError(undefined)
                  }}
                  style={{ ...inputStyle, marginBottom: 0, flex: 1, minWidth: 120 }}
                >
                  <option value="">Add sponsor...</option>
                  {availableSponsors.map((p) => (
                    <option key={p.id} value={p.member_id}>
                      {memberNameOf(p.member_id)}
                    </option>
                  ))}
                </select>
                <div style={{ width: 100 }}>
                  <PixelNumberField
                    value={addingSponsorAmount}
                    onChange={(v) => {
                      setAddingSponsorAmount(v)
                      setSponsorError(undefined)
                    }}
                    placeholder="custom"
                    style={{ ...inputStyle, marginBottom: 0 }}
                  />
                </div>
                <PixelButton small onClick={handleAddSponsor} disabled={!addingSponsorId || addingSponsor}>
                  {addingSponsor ? '...' : 'Add'}
                </PixelButton>
              </div>
              <FieldError message={sponsorError} />
            </>
          ) : (
            allParticipants.length <= 1 && (
              <p style={{ fontSize: 13, color: 'var(--color-text-dim)', marginTop: 6 }}>
                Add more participants to this Kharcha before assigning a sponsor — sponsors must already be participants.
              </p>
            )
          )}
        </div>
      )}
    </div>
  )
}
