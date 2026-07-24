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
} from '../services/chipas'
import { listSettlementsForSource, settleChipaShare } from '../services/settlements'
import { useAuth } from '../lib/authContext'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { inputStyle, labelStyle } from '../styles/formStyles'
import type { Chipa, ChipaParticipant, OverrideType } from '../types/db'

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

export function ChipaDetailScreen() {
  const { chipaId } = useParams<{ tripId: string; chipaId: string }>()
  const { currentUser } = useAuth()
  const chipa = useLiveQuery(() => (chipaId ? db.chipas.get(chipaId) : undefined), [chipaId])
  const members = useLiveQuery(() => db.profiles.where('status').equals('active').toArray(), []) ?? []
  const participants = useLiveQuery(
    () => (chipaId ? db.chipa_participants.where('chipa_id').equals(chipaId).toArray() : []),
    [chipaId],
  ) ?? []
  const payers = useLiveQuery(() => (chipaId ? listPayers(chipaId) : []), [chipaId]) ?? []

  const memberName = (id: string) => members.find((m) => m.id === id)?.display_name ?? '?'

  const [addingMemberId, setAddingMemberId] = useState('')
  const [addingOverride, setAddingOverride] = useState<OverrideType>('none')
  const [addingValue, setAddingValue] = useState('')

  const participantMemberIds = new Set(participants.map((p) => p.member_id))
  const availableToAdd = members.filter((m) => !participantMemberIds.has(m.id))

  async function handleAddParticipant() {
    if (!chipaId || !addingMemberId) return
    await addParticipant(
      chipaId,
      addingMemberId,
      addingOverride,
      addingOverride === 'partial' ? Number(addingValue) || 0 : undefined,
    )
    setAddingMemberId('')
    setAddingOverride('none')
    setAddingValue('')
  }

  if (chipa === undefined) return null
  if (chipa === null) return <div className="app-content">Chipa not found.</div>

  const totalCollected = participants.reduce((sum, p) => sum + p.final_amount_owed, 0)
  const absorbedByPayer = Math.round((chipa.total_amount - totalCollected) * 100) / 100

  return (
    <div className="app-content">
      <ScreenHeader title={chipa.description || 'Chipa'} back />

      <div className="pixel-panel" style={{ marginBottom: 16 }}>
        <p style={{ margin: 0, fontSize: 26 }}>
          {chipa.currency} {chipa.total_amount.toFixed(2)}
        </p>
        <p style={{ margin: '4px 0 0', fontSize: 15, color: 'var(--color-text-dim)' }}>
          Paid by {payers.map((p) => memberName(p.member_id)).join(', ') || '—'}
        </p>
        <p
          style={{
            margin: '8px 0 0',
            fontFamily: 'var(--font-pixel)',
            fontSize: 9,
            color: chipa.status === 'split' ? 'var(--color-green)' : 'var(--color-yellow)',
          }}
        >
          {chipa.status.toUpperCase()}
        </p>
        {absorbedByPayer > 0 && (
          <p style={{ margin: '8px 0 0', fontSize: 14, color: 'var(--color-teal)' }}>
            {chipa.currency} {absorbedByPayer.toFixed(2)} absorbed by the payer (forgiven, not redistributed)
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
            chipa={chipa}
            participant={p}
            memberName={memberName(p.member_id)}
            currency={chipa.currency}
            allParticipants={participants}
            memberNameOf={memberName}
            currentUserId={currentUser?.id}
          />
        ))}
      </div>

      {availableToAdd.length > 0 && (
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
            onChange={(e) => setAddingOverride(e.target.value as OverrideType)}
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
              <input
                type="number"
                inputMode="decimal"
                value={addingValue}
                onChange={(e) => setAddingValue(e.target.value)}
                style={inputStyle}
              />
            </>
          )}

          <PixelButton block disabled={!addingMemberId} onClick={handleAddParticipant}>
            Add
          </PixelButton>
        </div>
      )}
    </div>
  )
}

function ParticipantRow({
  chipa,
  participant,
  memberName,
  currency,
  allParticipants,
  memberNameOf,
  currentUserId,
}: {
  chipa: Chipa
  participant: ChipaParticipant
  memberName: string
  currency: string
  allParticipants: { id: string; member_id: string }[]
  memberNameOf: (id: string) => string
  currentUserId?: string
}) {
  const sponsorships = useLiveQuery(
    () => db.chipa_sponsorships.where('chipa_participant_id').equals(participant.id).toArray(),
    [participant.id],
  ) ?? []
  const existingSettlements = useLiveQuery(
    () => listSettlementsForSource(chipa.id),
    [chipa.id],
  ) ?? []
  const alreadySettled = existingSettlements.some(
    (s) => s.debtor_id === participant.member_id && s.status !== 'rejected',
  )

  const [editingOverride, setEditingOverride] = useState(false)
  const [overrideType, setOverrideType] = useState<OverrideType>(participant.override_type)
  const [overrideValue, setOverrideValue] = useState(String(participant.override_value ?? ''))

  const [addingSponsorId, setAddingSponsorId] = useState('')
  const [addingSponsorAmount, setAddingSponsorAmount] = useState('')

  const isForgiven = participant.override_type === 'let_off' || participant.override_type === 'treat'
  const sponsoredIds = new Set(sponsorships.map((s) => s.sponsor_id))
  const availableSponsors = allParticipants.filter(
    (p) => p.id !== participant.id && !sponsoredIds.has(p.member_id),
  )

  async function saveOverride() {
    await updateParticipantOverride(
      participant.id,
      overrideType,
      overrideType === 'partial' ? Number(overrideValue) || 0 : undefined,
    )
    setEditingOverride(false)
  }

  async function handleSettleShare() {
    await settleChipaShare(chipa, participant)
  }

  async function handleAddSponsor() {
    if (!addingSponsorId) return
    await addSponsorship(
      participant.id,
      addingSponsorId,
      addingSponsorAmount.trim() ? Number(addingSponsorAmount) : undefined,
    )
    setAddingSponsorId('')
    setAddingSponsorAmount('')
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
            onClick={() => setEditingOverride((v) => !v)}
            style={{ background: 'none', border: 'none', color: 'var(--color-teal)', cursor: 'pointer', fontSize: 14 }}
          >
            edit
          </button>
          <button
            onClick={() => removeParticipant(participant.id)}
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
            <PixelButton small variant="green" onClick={handleSettleShare}>
              I paid my share
            </PixelButton>
          )}
        </div>
      )}

      {editingOverride && (
        <div style={{ marginTop: 10 }}>
          <select
            value={overrideType}
            onChange={(e) => setOverrideType(e.target.value as OverrideType)}
            style={inputStyle}
          >
            <option value="none">Even split</option>
            <option value="partial">Partial — custom amount</option>
            <option value="let_off">Let off</option>
            <option value="treat">Treat</option>
          </select>
          {overrideType === 'partial' && (
            <input
              type="number"
              inputMode="decimal"
              value={overrideValue}
              onChange={(e) => setOverrideValue(e.target.value)}
              style={inputStyle}
            />
          )}
          <PixelButton small onClick={saveOverride}>
            Save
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
                {memberNameOf(s.sponsor_id)} {s.sponsor_amount != null ? `— ${currency} ${s.sponsor_amount.toFixed(2)}` : '(even split)'}
              </span>
              <button
                onClick={() => removeSponsorship(s.id)}
                style={{ background: 'none', border: 'none', color: 'var(--color-red)', cursor: 'pointer', fontSize: 13 }}
              >
                remove
              </button>
            </div>
          ))}

          {availableSponsors.length > 0 && (
            <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
              <select
                value={addingSponsorId}
                onChange={(e) => setAddingSponsorId(e.target.value)}
                style={{ ...inputStyle, marginBottom: 0, flex: 1, minWidth: 120 }}
              >
                <option value="">Add sponsor...</option>
                {availableSponsors.map((p) => (
                  <option key={p.id} value={p.member_id}>
                    {memberNameOf(p.member_id)}
                  </option>
                ))}
              </select>
              <input
                placeholder="custom amt"
                type="number"
                inputMode="decimal"
                value={addingSponsorAmount}
                onChange={(e) => setAddingSponsorAmount(e.target.value)}
                style={{ ...inputStyle, marginBottom: 0, width: 90 }}
              />
              <PixelButton small onClick={handleAddSponsor} disabled={!addingSponsorId}>
                Add
              </PixelButton>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
