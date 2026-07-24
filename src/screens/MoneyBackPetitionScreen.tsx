import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import { playActionBlip } from '../lib/sound'
import { confirmAction } from '../lib/confirm'
import {
  acceptMoneyBackPetition,
  addWitnessAction,
  adminResolveMoneyBack,
  castClanVote,
  escalateMoneyBackPetition,
  listClanVotes,
  listWitnessActions,
  rejectMoneyBackPetition,
  sweepClanVoteDeadlines,
  sweepMoneyBackDeadlines,
} from '../services/moneyBack'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { PixelTextField } from '../components/PixelTextField'
import { FieldError } from '../components/FieldError'
import { inputStyle } from '../styles/formStyles'
import { hoursUntil } from '../lib/time'
import { StatusBadge } from './PetitionsHomeScreen'

const REASON_MAX_LENGTH = 120

export function MoneyBackPetitionScreen() {
  const { petitionId } = useParams<{ petitionId: string }>()
  const { currentUser, members } = useAuth()
  const petition = useLiveQuery(() => (petitionId ? db.petitions.get(petitionId) : undefined), [petitionId])
  const details = useLiveQuery(() => (petitionId ? db.money_back_petitions.get(petitionId) : undefined), [petitionId])
  const clanVotes = useLiveQuery(() => (petitionId ? listClanVotes(petitionId) : []), [petitionId]) ?? []
  const witnessActions = useLiveQuery(() => (petitionId ? listWitnessActions(petitionId) : []), [petitionId]) ?? []

  const nameOf = (id: string) => members.find((m) => m.id === id)?.display_name ?? 'Unknown member'

  useEffect(() => {
    runAction(() => sweepMoneyBackDeadlines(), { errorMessage: "Couldn't check for expired claims." }).catch(() => {})
    runAction(() => sweepClanVoteDeadlines(), { errorMessage: "Couldn't check escalation deadlines." }).catch(() => {})
  }, [])

  const [rejecting, setRejecting] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [escalating, setEscalating] = useState(false)
  const [escalationHours, setEscalationHours] = useState('48')
  const [busy, setBusy] = useState(false)

  if (petition === undefined || details === undefined) return null
  if (petition === null || !details) return <div className="app-content">Claim not found.</div>
  if (!currentUser) return null

  const isDebtor = currentUser.id === details.debtor_id
  const isPoster = currentUser.id === details.creditor_id
  const isEligibleVoter = !isDebtor && !isPoster
  // A named witness is exclusive to that person; an "open" witnessed claim
  // (no witness_id) lets anyone opt in to act as witness.
  const isWitness = details.visibility === 'witnessed' && (details.witness_id ? details.witness_id === currentUser.id : true)

  async function handleAccept() {
    if (!petitionId) return
    const ok = await confirmAction(`Confirm you owe ${nameOf(details!.creditor_id)} ${details!.amount.toFixed(2)}?`, {
      confirmLabel: 'Yes, I owe it',
      danger: false,
    })
    if (!ok) return
    setBusy(true)
    try {
      await runAction(() => acceptMoneyBackPetition(petitionId), {
        successMessage: 'Claim accepted — settled.',
        errorMessage: "Couldn't accept this claim. Try again.",
      })
    } catch {
      return
    } finally {
      setBusy(false)
    }
  }

  async function handleReject() {
    if (!petitionId) return
    if (!rejectReason.trim()) return
    setBusy(true)
    try {
      await runAction(() => rejectMoneyBackPetition(petitionId, rejectReason.trim()), {
        successMessage: 'Claim rejected.',
        errorMessage: "Couldn't reject this claim. Try again.",
      })
    } catch {
      return
    } finally {
      setBusy(false)
    }
    setRejecting(false)
    setRejectReason('')
  }

  async function handleEscalate() {
    if (!petitionId) return
    const hrs = Number(escalationHours)
    if (!hrs || hrs <= 0) return
    const deadline = new Date(Date.now() + hrs * 60 * 60 * 1000).toISOString()
    const ok = await confirmAction(`Escalate to a clan-wide vote, open for ${hrs} hours?`, {
      confirmLabel: 'Escalate',
      danger: false,
    })
    if (!ok) return
    setBusy(true)
    try {
      await runAction(() => escalateMoneyBackPetition(petitionId, deadline), {
        successMessage: 'Escalated to a clan vote.',
        errorMessage: "Couldn't escalate this claim. Try again.",
      })
    } catch {
      return
    } finally {
      setBusy(false)
    }
    setEscalating(false)
  }

  async function handleClanVote(favor: 'poster' | 'debtor') {
    if (!petitionId || !currentUser) return
    setBusy(true)
    try {
      await runAction(() => castClanVote(petitionId, currentUser.id, favor), {
        successMessage: 'Vote recorded.',
        errorMessage: "Couldn't cast your vote. Try again.",
      })
      playActionBlip()
    } catch {
      // handled by runAction's toast
    } finally {
      setBusy(false)
    }
  }

  async function handleWitnessAction(action: 'nudge' | 'co_confirm') {
    if (!petitionId || !currentUser) return
    setBusy(true)
    try {
      await runAction(() => addWitnessAction(petitionId, currentUser.id, action), {
        successMessage: action === 'nudge' ? `${nameOf(details!.debtor_id)} nudged.` : 'You co-confirmed this debt.',
        errorMessage: "Couldn't record that action. Try again.",
      })
    } catch {
      // handled by runAction's toast
    } finally {
      setBusy(false)
    }
  }

  async function handleAdminResolve(favor: 'poster' | 'debtor') {
    if (!petitionId) return
    const ok = await confirmAction(`Resolve this claim in favor of the ${favor === 'poster' ? 'poster' : 'debtor'}?`, {
      confirmLabel: 'Resolve',
      danger: false,
    })
    if (!ok) return
    setBusy(true)
    try {
      await runAction(() => adminResolveMoneyBack(petitionId, favor), {
        successMessage: 'Resolved.',
        errorMessage: "Couldn't resolve this claim. Try again.",
      })
    } catch {
      // handled by runAction's toast
    } finally {
      setBusy(false)
    }
  }

  const votesForPoster = clanVotes.filter((v) => v.vote_favor === 'poster').length
  const votesForDebtor = clanVotes.filter((v) => v.vote_favor === 'debtor').length
  const myClanVote = clanVotes.find((v) => v.voter_id === currentUser.id)

  return (
    <div className="app-content">
      <ScreenHeader title="Money-back Claim" back />

      <div className="pixel-panel" style={{ marginBottom: 16 }}>
        <p style={{ margin: 0, fontSize: 15, color: 'var(--color-text-dim)' }}>
          {nameOf(details.debtor_id)} owes {nameOf(details.creditor_id)}
        </p>
        <p style={{ margin: '4px 0 0', fontSize: 26 }}>{details.amount.toFixed(2)}</p>
        <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-text-dim)' }}>
          {details.visibility === 'witnessed' ? 'Witnessed' : 'Private'}
          {details.visibility === 'witnessed' &&
            (details.witness_id ? ` — witness: ${nameOf(details.witness_id)}` : ' — open to any witness')}
        </p>
        <div style={{ marginTop: 8 }}>
          <StatusBadge status={details.resolution_status} />
        </div>
        {details.reject_reason && (
          <p style={{ fontSize: 15, color: 'var(--color-text-dim)', marginTop: 6 }}>Reason: "{details.reject_reason}"</p>
        )}
      </div>

      {details.resolution_status === 'pending' && isDebtor && (
        <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
          <h3>Your response</h3>
          <p style={{ fontSize: 14, color: 'var(--color-text-dim)' }}>{hoursUntil(details.deadline_at)} to respond, or it auto-accepts.</p>
          {!rejecting ? (
            <div style={{ display: 'flex', gap: 8 }}>
              <PixelButton variant="green" onClick={handleAccept} disabled={busy}>
                Accept
              </PixelButton>
              <PixelButton variant="red" onClick={() => setRejecting(true)} disabled={busy}>
                Reject
              </PixelButton>
            </div>
          ) : (
            <div>
              <PixelTextField value={rejectReason} onChange={setRejectReason} placeholder="Why are you rejecting this?" maxLength={REASON_MAX_LENGTH} />
              <FieldError message={!rejectReason.trim() ? 'A reason is required to reject.' : undefined} />
              <div style={{ display: 'flex', gap: 8 }}>
                <PixelButton small variant="ghost" onClick={() => setRejecting(false)} disabled={busy}>
                  Cancel
                </PixelButton>
                <PixelButton small variant="red" onClick={handleReject} disabled={busy || !rejectReason.trim()}>
                  Confirm Reject
                </PixelButton>
              </div>
            </div>
          )}
        </div>
      )}

      {details.resolution_status === 'pending' && !isDebtor && (
        <p style={{ color: 'var(--color-text-dim)' }}>Waiting on {nameOf(details.debtor_id)} — {hoursUntil(details.deadline_at)}.</p>
      )}

      {details.resolution_status === 'rejected' && isPoster && (
        <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
          <h3>Escalate?</h3>
          <p style={{ fontSize: 14, color: 'var(--color-text-dim)' }}>
            {nameOf(details.debtor_id)} rejected this claim. You can take it to a clan-wide vote.
          </p>
          {!escalating ? (
            <PixelButton small onClick={() => setEscalating(true)} disabled={busy}>
              Escalate to Clan Vote
            </PixelButton>
          ) : (
            <div>
              <label style={{ display: 'block', fontSize: 15, color: 'var(--color-text-dim)', marginBottom: 4 }}>
                Voting window (hours)
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={escalationHours}
                onChange={(e) => setEscalationHours(e.target.value)}
                style={inputStyle}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <PixelButton small variant="ghost" onClick={() => setEscalating(false)} disabled={busy}>
                  Cancel
                </PixelButton>
                <PixelButton small onClick={handleEscalate} disabled={busy}>
                  Confirm Escalation
                </PixelButton>
              </div>
            </div>
          )}
        </div>
      )}

      {details.resolution_status === 'escalated' && (
        <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
          <h3>Clan Vote</h3>
          <p style={{ fontSize: 14, color: 'var(--color-text-dim)' }}>{hoursUntil(details.escalation_deadline_at)}</p>
          <p style={{ fontSize: 22, margin: '6px 0 10px' }}>
            <span style={{ color: 'var(--color-teal)' }}>{votesForPoster} for poster</span>
            {' · '}
            <span style={{ color: 'var(--color-yellow)' }}>{votesForDebtor} for debtor</span>
            {' · '}
            <span style={{ color: 'var(--color-text-dim)' }}>{details.escalation_votes_required} needed</span>
          </p>
          {isEligibleVoter ? (
            <>
              {myClanVote && (
                <p style={{ fontSize: 14, color: 'var(--color-text-dim)' }}>You voted for {myClanVote.vote_favor}.</p>
              )}
              <div style={{ display: 'flex', gap: 8 }}>
                <PixelButton small variant="teal" onClick={() => handleClanVote('poster')} disabled={busy}>
                  Favor Poster
                </PixelButton>
                <PixelButton small variant="ghost" onClick={() => handleClanVote('debtor')} disabled={busy}>
                  Favor Debtor
                </PixelButton>
              </div>
            </>
          ) : (
            <p style={{ fontSize: 14, color: 'var(--color-text-dim)' }}>The poster and debtor can't vote in their own dispute.</p>
          )}
        </div>
      )}

      {details.resolution_status === 'needs_admin_review' && (
        <div className="pixel-panel" style={{ borderColor: 'var(--color-yellow)', marginBottom: 16 }}>
          <h3 style={{ color: 'var(--color-yellow)' }}>Needs Admin Review</h3>
          <p style={{ fontSize: 14, color: 'var(--color-text-dim)' }}>
            The clan vote's deadline passed without either side reaching the threshold. It was NOT auto-decided — an admin
            has to resolve it manually.
          </p>
          {currentUser.is_admin && (
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <PixelButton small variant="teal" onClick={() => handleAdminResolve('poster')} disabled={busy}>
                Favor Poster
              </PixelButton>
              <PixelButton small variant="ghost" onClick={() => handleAdminResolve('debtor')} disabled={busy}>
                Favor Debtor
              </PixelButton>
            </div>
          )}
        </div>
      )}

      {isWitness && !isDebtor && !isPoster && details.resolution_status !== 'accepted' && details.resolution_status !== 'auto_accepted' && (
        <div className="pixel-panel">
          <h3>Witness Actions</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <PixelButton small variant="ghost" onClick={() => handleWitnessAction('nudge')} disabled={busy}>
              Nudge Debtor
            </PixelButton>
            <PixelButton small variant="teal" onClick={() => handleWitnessAction('co_confirm')} disabled={busy}>
              Co-confirm Debt
            </PixelButton>
          </div>
          {witnessActions.length > 0 && (
            <div style={{ marginTop: 10 }}>
              {witnessActions.map((a) => (
                <p key={a.id} style={{ fontSize: 14, color: 'var(--color-text-dim)', margin: '2px 0' }}>
                  {nameOf(a.witness_id)} {a.action === 'nudge' ? 'nudged the debtor' : 'co-confirmed this debt'}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
