import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import { playActionBlip } from '../lib/sound'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { castGroupVote } from '../services/groups'
import { StatusBadge } from './PetitionsHomeScreen'

export function GroupGovernanceChangePetitionScreen() {
  const { petitionId } = useParams<{ petitionId: string }>()
  const { currentUser } = useAuth()
  const [voting, setVoting] = useState(false)

  // Load petition details
  const petition = useLiveQuery(() => (petitionId ? db.petitions.get(petitionId) : undefined), [petitionId])
  const details = useLiveQuery(() => (petitionId ? db.governance_change_petitions.get(petitionId) : undefined), [petitionId])
  const votes = useLiveQuery(
    () => (petitionId ? db.petition_votes.where('petition_id').equals(petitionId).toArray() : []),
    [petitionId],
  ) ?? []

  const myVote = votes.find((v) => v.voter_id === currentUser?.id)?.vote

  async function handleVote(val: boolean) {
    if (!petitionId || !currentUser) return
    setVoting(true)
    try {
      await runAction(
        async () => {
          await castGroupVote(petitionId, currentUser.id, val)
          playActionBlip()
        },
        {
          successMessage: 'Vote recorded!',
          errorMessage: 'Failed to record vote. Try again.',
        },
      )
    } finally {
      setVoting(false)
    }
  }

  if (petition === undefined || details === undefined) return null
  if (!petition || !details) {
    return <div className="app-content">Petition not found.</div>
  }

  const yesCount = votes.filter((v) => v.vote).length
  const noCount = votes.filter((v) => !v.vote).length

  return (
    <div className="app-content">
      <ScreenHeader title="Governance Vote" back />

      <div className="pixel-panel" style={{ marginBottom: 16 }}>
        <h2>⚙️ GOVERNANCE PROPOSAL</h2>
        <p style={{ margin: '4px 0', fontSize: 16 }}>
          Target Mode: <strong style={{ color: 'var(--color-teal)' }}>{details.new_governance_type.toUpperCase()}</strong>
          {details.new_governance_type === 'democracy' && details.new_vote_threshold != null && ` (threshold: ${Math.round(details.new_vote_threshold * 100)}%)`}
        </p>
        <p style={{ margin: '4px 0', fontSize: 14, color: 'var(--color-text-dim)' }}>
          Proposed by: <strong style={{ color: 'var(--color-teal)' }}>{petition.raised_by}</strong>
        </p>
        <div style={{ marginTop: 10 }}>
          STATUS: <StatusBadge status={petition.status} />
        </div>
      </div>

      <div className="pixel-panel" style={{ marginBottom: 16 }}>
        <h3>TALLY</h3>
        <p style={{ margin: '4px 0', fontSize: 18 }}>
          👍 YES: <strong style={{ color: 'var(--color-green)' }}>{yesCount}</strong>
        </p>
        <p style={{ margin: '4px 0', fontSize: 18 }}>
          👎 NO: <strong style={{ color: 'var(--color-red)' }}>{noCount}</strong>
        </p>
        <p style={{ margin: '8px 0 0', fontSize: 15, color: 'var(--color-text-dim)' }}>
          Votes Required to Pass: <strong style={{ color: 'var(--color-yellow)' }}>{details.votes_required}</strong>
        </p>
      </div>

      {petition.status === 'pending' && (
        <div className="pixel-panel pixel-panel--raised">
          <h3>CAST YOUR VOTE</h3>
          <div style={{ display: 'flex', gap: 10 }}>
            <PixelButton
              block
              variant={myVote === true ? 'green' : 'ghost'}
              disabled={voting}
              onClick={() => handleVote(true)}
            >
              👍 YES
            </PixelButton>
            <PixelButton
              block
              variant={myVote === false ? 'red' : 'ghost'}
              disabled={voting}
              onClick={() => handleVote(false)}
            >
              👎 NO
            </PixelButton>
          </div>
          {myVote !== undefined && (
            <p style={{ margin: '8px 0 0', textAlign: 'center', fontSize: 14, color: 'var(--color-text-dim)' }}>
              You voted {myVote ? 'YES' : 'NO'}. You can change your vote anytime.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
