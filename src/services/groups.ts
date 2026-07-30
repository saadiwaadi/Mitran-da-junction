import { db, newId } from '../lib/db'
import type { Group, GroupMember, Profile } from '../types/db'

/** Create a new group and add the creator as the founder */
export async function createGroup(
  name: string,
  governanceType: 'dictatorship' | 'democracy',
  founderId: string,
  voteThreshold?: number
): Promise<string> {
  const groupId = newId()
  const now = new Date().toISOString()

  await db.transaction('rw', [db.groups, db.group_members], async () => {
    await db.groups.add({
      id: groupId,
      name,
      governance_type: governanceType,
      founder_id: founderId,
      vote_threshold: voteThreshold,
      created_at: now,
    })

    await db.group_members.add({
      group_id: groupId,
      user_id: founderId,
      role: 'founder',
      joined_at: now,
    })
  })

  return groupId
}

/** List all groups that a user belongs to */
export async function listGroupsForUser(userId: string): Promise<Group[]> {
  const memberRelations = await db.group_members.where('user_id').equals(userId).toArray()
  const groupIds = memberRelations.map((mr) => mr.group_id)
  if (groupIds.length === 0) return []
  return db.groups.where('id').anyOf(groupIds).toArray()
}

/** Get list of members in a group with their profile details */
export async function listGroupMembers(groupId: string): Promise<(GroupMember & { profile: Profile })[]> {
  const members = await db.group_members.where('group_id').equals(groupId).toArray()
  const userIds = members.map((m) => m.user_id)
  if (userIds.length === 0) return []
  const profiles = await db.profiles.where('id').anyOf(userIds).toArray()

  return members.map((m) => {
    const profile = profiles.find((p) => p.id === m.user_id)!
    return {
      ...m,
      profile,
    }
  })
}

/** Direct member add (Dictatorship mode only) */
export async function addGroupMemberDirectly(groupId: string, friendCode: string): Promise<void> {
  const cleanCode = friendCode.trim().toLowerCase()
  const profile = await db.profiles.where('friend_code').equals(cleanCode).first()
  if (!profile) {
    throw new Error('Friend code not found')
  }

  const existing = await db.group_members.get([groupId, profile.id])
  if (existing) {
    throw new Error('User is already a member of this group')
  }

  await db.group_members.add({
    group_id: groupId,
    user_id: profile.id,
    role: 'member',
    joined_at: new Date().toISOString(),
  })
}

/** Create a petition to add a member (Democracy mode) */
export async function createMemberAddPetition(groupId: string, raisedBy: string, friendCode: string): Promise<string> {
  const cleanCode = friendCode.trim().toLowerCase()
  const profile = await db.profiles.where('friend_code').equals(cleanCode).first()
  if (!profile) {
    throw new Error('Friend code not found')
  }

  const existing = await db.group_members.get([groupId, profile.id])
  if (existing) {
    throw new Error('User is already a member of this group')
  }

  // Check if a pending petition for this user already exists in this group
  const pendingPetitions = await db.petitions.where('group_id').equals(groupId).and(p => p.type === 'member_add' && p.status === 'pending').toArray()
  for (const pet of pendingPetitions) {
    const details = await db.member_add_petitions.get(pet.id)
    if (details && details.nominee_id === profile.id) {
      throw new Error('A nomination for this user is already pending')
    }
  }

  const petitionId = newId()
  const now = new Date().toISOString()

  // Get current member count for threshold
  const memberCount = await db.group_members.where('group_id').equals(groupId).count()
  const group = await db.groups.get(groupId)
  const threshold = group?.vote_threshold ?? 0.5
  const votesRequired = Math.max(1, Math.ceil(memberCount * threshold))

  await db.transaction('rw', [db.petitions, db.member_add_petitions], async () => {
    await db.petitions.add({
      id: petitionId,
      group_id: groupId,
      type: 'member_add',
      raised_by: raisedBy,
      title: `Nomination: ${profile.display_name}`,
      description: `Nominated to join the group by ${raisedBy}`,
      status: 'pending',
      created_at: now,
    })

    await db.member_add_petitions.add({
      petition_id: petitionId,
      nominee_id: profile.id,
      votes_required: votesRequired,
    })
  })

  return petitionId
}

/** Create a petition to change governance (Democracy mode) */
export async function createGovernanceChangePetition(
  groupId: string,
  raisedBy: string,
  newType: 'dictatorship' | 'democracy',
  newThreshold?: number
): Promise<string> {
  // Check if a pending governance change already exists
  const existingPending = await db.petitions
    .where('group_id')
    .equals(groupId)
    .and((p) => p.type === 'governance_change' && p.status === 'pending')
    .first()

  if (existingPending) {
    throw new Error('A governance change petition is already pending')
  }

  const petitionId = newId()
  const now = new Date().toISOString()

  // Simple majority of current members (> 50%)
  const memberCount = await db.group_members.where('group_id').equals(groupId).count()
  const votesRequired = Math.floor(memberCount / 2) + 1

  await db.transaction('rw', [db.petitions, db.governance_change_petitions], async () => {
    await db.petitions.add({
      id: petitionId,
      group_id: groupId,
      type: 'governance_change',
      raised_by: raisedBy,
      title: `Governance Change: to ${newType.toUpperCase()}`,
      description: `Change governance mode to ${newType}${newThreshold ? ` with threshold ${newThreshold}` : ''}`,
      status: 'pending',
      created_at: now,
    })

    await db.governance_change_petitions.add({
      petition_id: petitionId,
      new_governance_type: newType,
      new_vote_threshold: newThreshold,
      votes_required: votesRequired,
    })
  })

  return petitionId
}

/** Direct governance change (Dictatorship mode - allowed for founder/admin) */
export async function changeGovernanceDirectly(
  groupId: string,
  newType: 'dictatorship' | 'democracy',
  newThreshold?: number
): Promise<void> {
  await db.groups.update(groupId, {
    governance_type: newType,
    vote_threshold: newThreshold,
  })
}

/** Cast a vote on a member_add or governance_change petition */
export async function castGroupVote(petitionId: string, voterId: string, vote: boolean): Promise<void> {
  const petition = await db.petitions.get(petitionId)
  if (!petition || petition.status !== 'pending') {
    throw new Error('Petition is not open for voting')
  }

  const groupId = petition.group_id
  const isMember = await db.group_members.get([groupId, voterId])
  if (!isMember) {
    throw new Error('Only group members can vote')
  }

  await db.transaction('rw', [
    db.petition_votes,
    db.petitions,
    db.group_members,
    db.groups,
    db.member_add_petitions,
    db.governance_change_petitions,
  ], async () => {
    // 1. Cast or update vote
    const existingVote = await db.petition_votes
      .where('petition_id')
      .equals(petitionId)
      .and((v) => v.voter_id === voterId)
      .first()

    if (existingVote) {
      await db.petition_votes.update(existingVote.id, { vote, voted_at: new Date().toISOString() })
    } else {
      await db.petition_votes.add({
        id: newId(),
        petition_id: petitionId,
        voter_id: voterId,
        vote,
        voted_at: new Date().toISOString(),
      })
    }

    // 2. Count votes
    const allVotes = await db.petition_votes.where('petition_id').equals(petitionId).toArray()
    const yesCount = allVotes.filter((v) => v.vote).length
    const noCount = allVotes.filter((v) => !v.vote).length

    const memberCount = await db.group_members.where('group_id').equals(groupId).count()

    if (petition.type === 'member_add') {
      const details = await db.member_add_petitions.get(petitionId)
      if (!details) return

      if (yesCount >= details.votes_required) {
        // Approved! Add member to group
        await db.petitions.update(petitionId, {
          status: 'approved',
          resolved_at: new Date().toISOString(),
          resolved_by: 'system',
        })
        await db.group_members.add({
          group_id: groupId,
          user_id: details.nominee_id,
          role: 'member',
          joined_at: new Date().toISOString(),
        })
      } else if (noCount > memberCount - details.votes_required) {
        // Mathematically impossible to pass
        await db.petitions.update(petitionId, {
          status: 'rejected',
          resolved_at: new Date().toISOString(),
          resolved_by: 'system',
        })
      }
    } else if (petition.type === 'governance_change') {
      const details = await db.governance_change_petitions.get(petitionId)
      if (!details) return

      if (yesCount >= details.votes_required) {
        // Approved! Update group settings
        await db.petitions.update(petitionId, {
          status: 'approved',
          resolved_at: new Date().toISOString(),
          resolved_by: 'system',
        })
        await db.groups.update(groupId, {
          governance_type: details.new_governance_type,
          vote_threshold: details.new_vote_threshold,
        })
      } else if (noCount > memberCount - details.votes_required) {
        // Mathematically impossible to pass
        await db.petitions.update(petitionId, {
          status: 'rejected',
          resolved_at: new Date().toISOString(),
          resolved_by: 'system',
        })
      }
    }
  })
}
