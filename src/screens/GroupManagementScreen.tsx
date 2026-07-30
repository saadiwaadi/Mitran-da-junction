import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../lib/authContext'
import { runAction } from '../lib/runAction'
import { playActionBlip } from '../lib/sound'
import { confirmAction } from '../lib/confirm'
import { ScreenHeader } from '../components/ScreenHeader'
import { PixelButton } from '../components/PixelButton'
import { PixelTextField } from '../components/PixelTextField'
import {
  createGroup,
  listGroupMembers,
  addGroupMemberDirectly,
  createMemberAddPetition,
  createGovernanceChangePetition,
  changeGovernanceDirectly,
} from '../services/groups'

export function GroupManagementScreen() {
  const { currentUser, activeGroupId, activeGroup, switchGroup, refreshGroups } = useAuth()
  const navigate = useNavigate()

  // Group creation state
  const [newGroupName, setNewGroupName] = useState('')
  const [governanceType, setGovernanceType] = useState<'dictatorship' | 'democracy'>('dictatorship')
  const [voteThreshold, setVoteThreshold] = useState('0.5')
  const [creating, setCreating] = useState(false)

  // Add member state
  const [friendCode, setFriendCode] = useState('')
  const [addingMember, setAddingMember] = useState(false)

  // Change governance state
  const [targetType, setTargetType] = useState<'dictatorship' | 'democracy'>('democracy')
  const [targetThreshold, setTargetThreshold] = useState('0.5')
  const [changingGov, setChangingGov] = useState(false)

  // Load members of the active group
  const groupMembers = useLiveQuery(
    () => (activeGroupId ? listGroupMembers(activeGroupId) : Promise.resolve([])),
    [activeGroupId],
  ) ?? []

  const isFounder = activeGroup?.founder_id === currentUser?.id
  const myRole = groupMembers.find((gm) => gm.user_id === currentUser?.id)?.role
  const isAdminOrFounder = myRole === 'founder' || myRole === 'admin'

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault()
    if (!currentUser || !newGroupName.trim()) return

    setCreating(true)
    try {
      await runAction(
        async () => {
          const id = await createGroup(
            newGroupName.trim(),
            governanceType,
            currentUser.id,
            governanceType === 'democracy' ? parseFloat(voteThreshold) : undefined,
          )
          await refreshGroups()
          await switchGroup(id)
          setNewGroupName('')
          playActionBlip()
        },
        {
          successMessage: 'Group created successfully!',
          errorMessage: 'Failed to create group. Try again.',
        },
      )
    } finally {
      setCreating(false)
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault()
    if (!activeGroupId || !currentUser || !friendCode.trim()) return

    setAddingMember(true)
    const code = friendCode.trim()

    try {
      if (activeGroup?.governance_type === 'dictatorship') {
        if (!isAdminOrFounder) {
          throw new Error('Only group admins/founder can add members in dictatorship mode.')
        }
        await runAction(
          async () => {
            await addGroupMemberDirectly(activeGroupId, code)
            setFriendCode('')
            playActionBlip()
          },
          {
            successMessage: 'Member added directly!',
            errorMessage: 'Could not add member. Verify friend code.',
          },
        )
      } else {
        // Democracy mode: creates a member_add petition
        await runAction(
          async () => {
            const petitionId = await createMemberAddPetition(activeGroupId, currentUser.display_name, code)
            setFriendCode('')
            playActionBlip()
            navigate(`/petitions/member-add/${petitionId}`)
          },
          {
            successMessage: 'Nomination petition raised!',
            errorMessage: 'Could not nominate member. Verify friend code.',
          },
        )
      }
    } catch (err: any) {
      console.error(err)
    } finally {
      setAddingMember(false)
    }
  }

  async function handleChangeGovernance(e: React.FormEvent) {
    e.preventDefault()
    if (!activeGroupId || !currentUser) return

    const threshold = targetType === 'democracy' ? parseFloat(targetThreshold) : undefined

    setChangingGov(true)
    try {
      if (activeGroup?.governance_type === 'dictatorship') {
        if (!isFounder) {
          throw new Error('Only the group founder can change governance.')
        }
        const confirm = await confirmAction('Directly change this group to Democracy mode?', {
          confirmLabel: 'Change Mode',
          danger: false,
        })
        if (!confirm) return

        await runAction(
          async () => {
            await changeGovernanceDirectly(activeGroupId, targetType, threshold)
            await refreshGroups()
            playActionBlip()
          },
          {
            successMessage: 'Governance changed to Democracy!',
            errorMessage: 'Failed to update governance.',
          },
        )
      } else {
        // Democracy mode: changing governance type requires a majority vote petition
        await runAction(
          async () => {
            const petitionId = await createGovernanceChangePetition(
              activeGroupId,
              currentUser.display_name,
              targetType,
              threshold,
            )
            playActionBlip()
            navigate(`/petitions/governance-change/${petitionId}`)
          },
          {
            successMessage: 'Governance change petition raised!',
            errorMessage: 'Failed to raise governance petition.',
          },
        )
      }
    } catch (err: any) {
      console.error(err)
    } finally {
      setChangingGov(false)
    }
  }

  return (
    <div className="app-content">
      <ScreenHeader title="GROUPS" back />

      {activeGroup ? (
        <div className="pixel-panel" style={{ marginBottom: 20 }}>
          <h2>🌐 ACTIVE: {activeGroup.name.toUpperCase()}</h2>
          <p style={{ margin: '4px 0', fontSize: 16 }}>
            GOVERNANCE: <strong style={{ color: 'var(--color-teal)' }}>{activeGroup.governance_type.toUpperCase()}</strong>
            {activeGroup.governance_type === 'democracy' && ` (threshold: ${Math.round((activeGroup.vote_threshold ?? 0.5) * 100)}%)`}
          </p>
          <p style={{ margin: '4px 0', fontSize: 16, color: 'var(--color-text-dim)' }}>
            Your Role: <strong style={{ color: 'var(--color-yellow)' }}>{myRole?.toUpperCase()}</strong>
          </p>

          <h3 style={{ marginTop: 16 }}>Members list</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {groupMembers.map((gm) => (
              <div
                key={gm.user_id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  background: 'var(--color-bg-panel-raised)',
                  padding: '6px 10px',
                  border: '2px solid var(--color-border-soft)',
                }}
              >
                <span>{gm.profile.display_name}</span>
                <span style={{ fontSize: 14, color: 'var(--color-yellow)' }}>{gm.role.toUpperCase()}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="pixel-panel" style={{ marginBottom: 20, textAlign: 'center' }}>
          <p style={{ color: 'var(--color-text-dim)' }}>No active group selected. Please switch or create a group below.</p>
        </div>
      )}

      {/* Invite Member Section (Active Group Context) */}
      {activeGroup && (
        <div className="pixel-panel" style={{ marginBottom: 20 }}>
          <h2>➕ INVITE MEMBER</h2>
          <form onSubmit={handleAddMember} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <label style={{ display: 'block', fontSize: 14, marginBottom: 4 }}>Friend Code (lower-case name)</label>
              <PixelTextField
                value={friendCode}
                onChange={setFriendCode}
                placeholder="e.g. ali"
              />
            </div>
            <PixelButton type="submit" variant="teal" disabled={addingMember || !friendCode.trim()}>
              {activeGroup.governance_type === 'dictatorship' ? 'Add Member Directly' : 'Nominate Member (Vote)'}
            </PixelButton>
          </form>
        </div>
      )}

      {/* Change Governance Section */}
      {activeGroup && (isFounder || activeGroup.governance_type === 'democracy') && (
        <div className="pixel-panel" style={{ marginBottom: 20 }}>
          <h2>⚙️ GOVERNANCE SETTINGS</h2>
          <form onSubmit={handleChangeGovernance} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 10 }}>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: 14, marginBottom: 4 }}>Target Mode</label>
                <select
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value as 'dictatorship' | 'democracy')}
                  style={{
                    width: '100%',
                    background: 'var(--color-bg-inset)',
                    color: 'var(--color-text)',
                    border: '4px solid var(--color-border)',
                    padding: '8px',
                    fontFamily: 'var(--font-body)',
                  }}
                >
                  <option value="dictatorship">Dictatorship</option>
                  <option value="democracy">Democracy</option>
                </select>
              </div>

              {targetType === 'democracy' && (
                <div style={{ width: 120 }}>
                  <label style={{ display: 'block', fontSize: 14, marginBottom: 4 }}>Threshold</label>
                  <select
                    value={targetThreshold}
                    onChange={(e) => setTargetThreshold(e.target.value)}
                    style={{
                      width: '100%',
                      background: 'var(--color-bg-inset)',
                      color: 'var(--color-text)',
                      border: '4px solid var(--color-border)',
                      padding: '8px',
                      fontFamily: 'var(--font-body)',
                    }}
                  >
                    <option value="0.33">33%</option>
                    <option value="0.5">50%</option>
                    <option value="0.6">60%</option>
                    <option value="0.66">66%</option>
                    <option value="0.75">75%</option>
                  </select>
                </div>
              )}
            </div>

            <PixelButton type="submit" variant="yellow" disabled={changingGov}>
              {activeGroup.governance_type === 'dictatorship' ? 'Update Governance Directly' : 'Propose Gov Change (Vote)'}
            </PixelButton>
          </form>
        </div>
      )}

      {/* Create New Group Section */}
      <div className="pixel-panel">
        <h2>🏗️ CREATE NEW GROUP</h2>
        <form onSubmit={handleCreateGroup} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <label style={{ display: 'block', fontSize: 14, marginBottom: 4 }}>Group Name</label>
            <PixelTextField
              value={newGroupName}
              onChange={setNewGroupName}
              placeholder="e.g. Lahore Backbenchers"
            />
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 14, marginBottom: 4 }}>Governance</label>
              <select
                value={governanceType}
                onChange={(e) => setGovernanceType(e.target.value as 'dictatorship' | 'democracy')}
                style={{
                  width: '100%',
                  background: 'var(--color-bg-inset)',
                  color: 'var(--color-text)',
                  border: '4px solid var(--color-border)',
                  padding: '8px',
                  fontFamily: 'var(--font-body)',
                }}
              >
                <option value="dictatorship">Dictatorship</option>
                <option value="democracy">Democracy</option>
              </select>
            </div>

            {governanceType === 'democracy' && (
              <div style={{ width: 120 }}>
                <label style={{ display: 'block', fontSize: 14, marginBottom: 4 }}>Threshold</label>
                <select
                  value={voteThreshold}
                  onChange={(e) => setVoteThreshold(e.target.value)}
                  style={{
                    width: '100%',
                    background: 'var(--color-bg-inset)',
                    color: 'var(--color-text)',
                    border: '4px solid var(--color-border)',
                    padding: '8px',
                    fontFamily: 'var(--font-body)',
                  }}
                >
                  <option value="0.33">33%</option>
                  <option value="0.5">50%</option>
                  <option value="0.6">60%</option>
                  <option value="0.66">66%</option>
                  <option value="0.75">75%</option>
                </select>
              </div>
            )}
          </div>

          <PixelButton type="submit" variant="green" disabled={creating || !newGroupName.trim()}>
            Create Group
          </PixelButton>
        </form>
      </div>
    </div>
  )
}
