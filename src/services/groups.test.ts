import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../lib/db'
import {
  createGroup,
  listGroupsForUser,
  listGroupMembers,
  addGroupMemberDirectly,
  createMemberAddPetition,
  createGovernanceChangePetition,
  changeGovernanceDirectly,
  castGroupVote,
} from './groups'

describe('groups service', () => {
  const founderId = 'founder-u'
  const nomineeId = 'nominee-u'
  const otherMemberId = 'other-u'

  beforeEach(async () => {
    await db.delete()
    await db.open()

    // Add seed profiles
    await db.profiles.bulkAdd([
      {
        id: founderId,
        display_name: 'Founder User',
        is_admin: true,
        status: 'active',
        must_change_password: false,
        theme_preference: 'dark',
        friend_code: 'founder',
        created_at: new Date().toISOString(),
      },
      {
        id: nomineeId,
        display_name: 'Nominee User',
        is_admin: false,
        status: 'active',
        must_change_password: false,
        theme_preference: 'dark',
        friend_code: 'nominee',
        created_at: new Date().toISOString(),
      },
      {
        id: otherMemberId,
        display_name: 'Other User',
        is_admin: false,
        status: 'active',
        must_change_password: false,
        theme_preference: 'dark',
        friend_code: 'other',
        created_at: new Date().toISOString(),
      },
    ])
  })

  it('creates group and registers founder as founder member', async () => {
    const groupId = await createGroup('Alpha Clan', 'dictatorship', founderId)
    const groups = await listGroupsForUser(founderId)
    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({
      id: groupId,
      name: 'Alpha Clan',
      governance_type: 'dictatorship',
      founder_id: founderId,
    })

    const members = await listGroupMembers(groupId)
    expect(members).toHaveLength(1)
    expect(members[0]).toMatchObject({
      group_id: groupId,
      user_id: founderId,
      role: 'founder',
    })
    expect(members[0].profile.display_name).toBe('Founder User')
  })

  it('dictatorship allows direct member addition', async () => {
    const groupId = await createGroup('Dictator Group', 'dictatorship', founderId)
    await addGroupMemberDirectly(groupId, 'nominee')

    const members = await listGroupMembers(groupId)
    expect(members).toHaveLength(2)
    const nominee = members.find((m) => m.user_id === nomineeId)
    expect(nominee).toBeDefined()
    expect(nominee?.role).toBe('member')
  })

  it('democracy nomination triggers petition and resolves on threshold yes votes', async () => {
    const groupId = await createGroup('Democracy Group', 'democracy', founderId, 0.5)

    // Add another group member so we have 2 members total in group (founder + other)
    await db.group_members.add({
      group_id: groupId,
      user_id: otherMemberId,
      role: 'member',
      joined_at: new Date().toISOString(),
    })

    // Now nominee nomination needs ceil(2 * 0.5) = 1 vote
    const petitionId = await createMemberAddPetition(groupId, founderId, 'nominee')
    const petition = await db.petitions.get(petitionId)
    expect(petition).toBeDefined()
    expect(petition?.status).toBe('pending')

    const details = await db.member_add_petitions.get(petitionId)
    expect(details?.votes_required).toBe(1)

    // Cast YES vote by founder
    await castGroupVote(petitionId, founderId, true)

    // Should auto-approve and add member
    const updatedPet = await db.petitions.get(petitionId)
    expect(updatedPet?.status).toBe('approved')

    const members = await listGroupMembers(groupId)
    expect(members.map((m) => m.user_id)).toContain(nomineeId)
  })

  it('democracy nomination rejects petition on mathematically impossible threshold', async () => {
    const groupId = await createGroup('Strict Democracy Group', 'democracy', founderId, 1.0)

    // Add zinc/other member so we have 2 members total. Threshold = ceil(2 * 1.0) = 2 votes required.
    await db.group_members.add({
      group_id: groupId,
      user_id: otherMemberId,
      role: 'member',
      joined_at: new Date().toISOString(),
    })

    const petitionId = await createMemberAddPetition(groupId, founderId, 'nominee')

    // Cast NO vote by otherMemberId
    await castGroupVote(petitionId, otherMemberId, false)

    // Since 2 yes votes are required and one member voted NO, maximum possible yes votes is 1.
    // Thus it is mathematically impossible to pass. Should auto-reject!
    const updatedPet = await db.petitions.get(petitionId)
    expect(updatedPet?.status).toBe('rejected')

    const members = await listGroupMembers(groupId)
    expect(members.map((m) => m.user_id)).not.toContain(nomineeId)
  })

  it('governance change proposal transitions mode on approval', async () => {
    const groupId = await createGroup('Gov Group', 'dictatorship', founderId)

    // Add other user to group
    await db.group_members.add({
      group_id: groupId,
      user_id: otherMemberId,
      role: 'member',
      joined_at: new Date().toISOString(),
    })

    // Create governance change petition to democracy (simple majority of 2 members => 2 required)
    const petitionId = await createGovernanceChangePetition(groupId, founderId, 'democracy', 0.6)
    const details = await db.governance_change_petitions.get(petitionId)
    expect(details?.votes_required).toBe(2)

    await castGroupVote(petitionId, founderId, true)
    let group = await db.groups.get(groupId)
    expect(group?.governance_type).toBe('dictatorship') // not updated yet

    await castGroupVote(petitionId, otherMemberId, true)
    group = await db.groups.get(groupId)
    expect(group?.governance_type).toBe('democracy')
    expect(group?.vote_threshold).toBe(0.6)

    const updatedPet = await db.petitions.get(petitionId)
    expect(updatedPet?.status).toBe('approved')
  })

  it('addGroupMemberDirectly throws error on invalid friend code or duplicate member', async () => {
    const groupId = await createGroup('Dictator Group', 'dictatorship', founderId)
    
    await expect(addGroupMemberDirectly(groupId, 'nonexistent')).rejects.toThrow('Friend code not found')

    await addGroupMemberDirectly(groupId, 'nominee')

    await expect(addGroupMemberDirectly(groupId, 'nominee')).rejects.toThrow('User is already a member of this group')
  })

  it('createMemberAddPetition throws error on invalid friend code, duplicate member, or duplicate pending petition', async () => {
    const groupId = await createGroup('Democracy Group', 'democracy', founderId, 0.5)

    await expect(createMemberAddPetition(groupId, founderId, 'nonexistent')).rejects.toThrow('Friend code not found')

    await expect(createMemberAddPetition(groupId, founderId, 'founder')).rejects.toThrow('User is already a member of this group')

    const petitionId = await createMemberAddPetition(groupId, founderId, 'nominee')
    expect(petitionId).toBeDefined()

    await expect(createMemberAddPetition(groupId, founderId, 'nominee')).rejects.toThrow('A nomination for this user is already pending')
  })

  it('createGovernanceChangePetition throws error if a petition is already pending', async () => {
    const groupId = await createGroup('Gov Group', 'democracy', founderId, 0.5)

    const petitionId = await createGovernanceChangePetition(groupId, founderId, 'dictatorship')
    expect(petitionId).toBeDefined()

    await expect(createGovernanceChangePetition(groupId, founderId, 'dictatorship')).rejects.toThrow('A governance change petition is already pending')
  })

  it('changeGovernanceDirectly updates the group governance type and threshold', async () => {
    const groupId = await createGroup('Direct Gov Group', 'dictatorship', founderId)

    await changeGovernanceDirectly(groupId, 'democracy', 0.75)

    const group = await db.groups.get(groupId)
    expect(group?.governance_type).toBe('democracy')
    expect(group?.vote_threshold).toBe(0.75)
  })

  it('castGroupVote throws error if petition is not open or voter is not a member', async () => {
    const groupId = await createGroup('Vote Group', 'democracy', founderId, 1.0)
    
    await db.group_members.add({
      group_id: groupId,
      user_id: otherMemberId,
      role: 'member',
      joined_at: new Date().toISOString(),
    })

    const petitionId = await createMemberAddPetition(groupId, founderId, 'nominee')

    await expect(castGroupVote('nonexistent-petition-id', founderId, true)).rejects.toThrow('Petition is not open for voting')

    await expect(castGroupVote(petitionId, nomineeId, true)).rejects.toThrow('Only group members can vote')
  })

  it('castGroupVote allows updating votes and handles status resolution', async () => {
    const groupId = await createGroup('Vote Update Group', 'democracy', founderId, 1.0)
    
    await db.group_members.add({
      group_id: groupId,
      user_id: otherMemberId,
      role: 'member',
      joined_at: new Date().toISOString(),
    })

    const petitionId = await createMemberAddPetition(groupId, founderId, 'nominee')

    await castGroupVote(petitionId, otherMemberId, false)

    let petition = await db.petitions.get(petitionId)
    expect(petition?.status).toBe('rejected')

    await expect(castGroupVote(petitionId, founderId, true)).rejects.toThrow('Petition is not open for voting')
  })

  it('castGroupVote allows voter to change their mind before resolution', async () => {
    const groupId = await createGroup('Vote Change Group', 'democracy', founderId, 1.0)
    
    await db.group_members.add({
      group_id: groupId,
      user_id: otherMemberId,
      role: 'member',
      joined_at: new Date().toISOString(),
    })

    const petitionId = await createGovernanceChangePetition(groupId, founderId, 'dictatorship')

    await castGroupVote(petitionId, otherMemberId, true)

    let allVotes = await db.petition_votes.where('petition_id').equals(petitionId).toArray()
    expect(allVotes.find(v => v.voter_id === otherMemberId)?.vote).toBe(true)

    await castGroupVote(petitionId, otherMemberId, false)
    
    const petition = await db.petitions.get(petitionId)
    expect(petition?.status).toBe('rejected')
  })
})
