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

export function GroupMemberAddPetitionScreen() {
  const { petitionId } = useParams<{ petitionId: string }>()
  const { currentUser } = useAuth()
  const [voting, setVoting] = useState(false)

  // Load petition details
  const petition = useLiveQuery(() => (petitionId ? db.petitions.get(petitionId) : undefined), [petitionId])
  const details = useLiveQuery(() => (petitionId ? db.member_add_petitions.get(petitionId) : undefined), [petitionId])
  const votes = useLiveQuery(
    () => (petitionId ? db.petition_votes.where('petition_id').equals(petitionId).toArray() : []),
    [petitionId],
  ) ?? []

  // Load nominee profile
  const nominee = useLiveQuery(
    () => (details?.nominee_id ? db.profiles.get(details.nominee_id) : undefined),
    [details?.nominee_id],
  )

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
      <ScreenHeader title="Nomination Vote" back />

      <div className="pixel-panel" style={{ marginBottom: 16 }}>
        <h2>👤 NOMINEE: {nominee?.display_name ?? 'Unknown'}</h2>
        <p style={{ margin: '4px 0', fontSize: 16, color: 'var(--color-text-dim)' }}>
          Nominated by: <strong style={{ color: 'var(--color-teal)' }}>{petition.raised_by}</strong>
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
