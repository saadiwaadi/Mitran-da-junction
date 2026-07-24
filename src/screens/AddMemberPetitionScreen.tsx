import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import { playActionBlip } from '../lib/sound'
import { confirmAction } from '../lib/confirm'
import { adminOverrideAddMember, castAddMemberVote, getAddMemberVoteSummary, listAddMemberVotes } from '../services/petitions'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { StatusBadge } from './PetitionsHomeScreen'

export function AddMemberPetitionScreen() {
  const { petitionId } = useParams<{ petitionId: string }>()
  const { currentUser, members } = useAuth()
  const petition = useLiveQuery(() => (petitionId ? db.petitions.get(petitionId) : undefined), [petitionId])
  const details = useLiveQuery(() => (petitionId ? db.add_member_petitions.get(petitionId) : undefined), [petitionId])
  const votes = useLiveQuery(() => (petitionId ? listAddMemberVotes(petitionId) : []), [petitionId]) ?? []
  const [summary, setSummary] = useState({ yes: 0, no: 0, required: 0 })
  const [voting, setVoting] = useState(false)
  const [overriding, setOverriding] = useState(false)

  const nameOf = (id: string) => members.find((m) => m.id === id)?.display_name ?? 'Unknown member'
  const myVote = votes.find((v) => v.voter_id === currentUser?.id)

  useEffect(() => {
    if (!petitionId) return
    getAddMemberVoteSummary(petitionId)
      .then(setSummary)
      .catch((err) => console.error('Failed to load vote summary:', err))
  }, [petitionId, votes])

  async function handleVote(vote: boolean) {
    if (!petitionId || !currentUser) return
    setVoting(true)
    try {
      await runAction(() => castAddMemberVote(petitionId, currentUser.id, vote), {
        successMessage: 'Vote recorded.',
        errorMessage: "Couldn't cast your vote. Try again.",
      })
      playActionBlip()
    } catch {
      // handled by runAction's toast
    } finally {
      setVoting(false)
    }
  }

  async function handleOverride(decision: 'approved' | 'rejected') {
    if (!petitionId || !currentUser) return
    const ok = await confirmAction(`${decision === 'approved' ? 'Force-approve' : 'Force-reject'} this nomination, regardless of vote count?`, {
      confirmLabel: decision === 'approved' ? 'Force Approve' : 'Force Reject',
      danger: decision === 'rejected',
    })
    if (!ok) return
    setOverriding(true)
    try {
      await runAction(() => adminOverrideAddMember(petitionId, currentUser.id, decision), {
        successMessage: `Petition ${decision}.`,
        errorMessage: "Couldn't apply the override. Try again.",
      })
    } catch {
      // handled by runAction's toast
    } finally {
      setOverriding(false)
    }
  }

  if (petition === undefined || details === undefined) return null
  if (petition === null || !details) return <div className="app-content">Nomination not found.</div>

  const isOpen = petition.status === 'pending'

  return (
    <div className="app-content">
      <ScreenHeader title={petition.title} back />

      <div className="pixel-panel" style={{ marginBottom: 16 }}>
        <p style={{ margin: 0, fontSize: 22 }}>{details.nominee_name}</p>
        {details.nominee_contact && (
          <p style={{ margin: '4px 0 0', color: 'var(--color-text-dim)', fontSize: 15 }}>{details.nominee_contact}</p>
        )}
        <div style={{ marginTop: 8 }}>
          <StatusBadge status={petition.status} />
        </div>
        {details.admin_override_decision && (
          <p style={{ fontSize: 14, color: 'var(--color-teal)', marginTop: 6 }}>
            Admin override: {details.admin_override_decision}
          </p>
        )}
      </div>

      <div className="pixel-panel pixel-panel--raised" style={{ marginBottom: 16 }}>
        <h3>Votes</h3>
        <p style={{ fontSize: 22, margin: '0 0 10px' }}>
          <span style={{ color: 'var(--color-green)' }}>{summary.yes} yes</span>
          {' · '}
          <span style={{ color: 'var(--color-red)' }}>{summary.no} no</span>
          {' · '}
          <span style={{ color: 'var(--color-text-dim)' }}>{summary.required} needed (1/3 majority)</span>
        </p>

        {isOpen ? (
          <>
            {myVote && (
              <p style={{ fontSize: 14, color: 'var(--color-text-dim)', marginBottom: 8 }}>
                You voted {myVote.vote ? 'yes' : 'no'} — voting again changes it.
              </p>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              <PixelButton variant="green" onClick={() => handleVote(true)} disabled={voting}>
                Yes
              </PixelButton>
              <PixelButton variant="red" onClick={() => handleVote(false)} disabled={voting}>
                No
              </PixelButton>
            </div>
          </>
        ) : (
          <p style={{ color: 'var(--color-text-dim)' }}>Voting is closed.</p>
        )}

        <div style={{ marginTop: 10 }}>
          {votes.map((v) => (
            <p key={v.id} style={{ fontSize: 14, margin: '2px 0', color: v.vote ? 'var(--color-green)' : 'var(--color-red)' }}>
              {nameOf(v.voter_id)}: {v.vote ? 'yes' : 'no'}
            </p>
          ))}
        </div>
      </div>

      {currentUser?.is_admin && isOpen && (
        <div className="pixel-panel" style={{ borderColor: 'var(--color-yellow)' }}>
          <h3 style={{ color: 'var(--color-yellow)' }}>Admin Override</h3>
          <p style={{ fontSize: 14, color: 'var(--color-text-dim)' }}>Force a decision regardless of vote count.</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <PixelButton small variant="green" onClick={() => handleOverride('approved')} disabled={overriding}>
              Force Approve
            </PixelButton>
            <PixelButton small variant="red" onClick={() => handleOverride('rejected')} disabled={overriding}>
              Force Reject
            </PixelButton>
          </div>
        </div>
      )}
    </div>
  )
}
