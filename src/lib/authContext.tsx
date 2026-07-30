import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { ensureSeeded, getCurrentUserId, listMembers, setCurrentUserId } from '../services/seed'
import { db } from './db'
import { notify } from './notify'
import type { Profile, ThemePreference, Group } from '../types/db'

// Stubbed auth for Phase 2 — no real login, just a "logged in as <member>"
// local state backed by Dexie. Per the checkpoint: universal login screen,
// no public signup, first login normally forces a password change — none of
// that applies yet since there's no live Supabase Auth to check against.
interface AuthContextValue {
  currentUser: Profile | null
  members: Profile[]
  loading: boolean
  switchUser: (id: string) => Promise<void>
  setThemePreference: (pref: ThemePreference) => Promise<void>
  activeGroupId: string | null
  activeGroup: Group | null
  userGroups: Group[]
  switchGroup: (id: string) => Promise<void>
  refreshGroups: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null)
  const [members, setMembers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)

  const [activeGroupId, setActiveGroupIdState] = useState<string | null>(null)
  const [activeGroup, setActiveGroup] = useState<Group | null>(null)
  const [userGroups, setUserGroups] = useState<Group[]>([])

  useEffect(() => {
    let cancelled = false
    async function init() {
      try {
        await ensureSeeded()
        const [id, roster] = await Promise.all([getCurrentUserId(), listMembers()])
        const user = await db.profiles.get(id)
        if (cancelled) return
        setCurrentUser(user ?? null)
        setMembers(roster)
      } catch (err) {
        console.error('Failed to initialize clan roster:', err)
        if (!cancelled) notify.error("Couldn't load the clan roster. Try reloading.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [])

  // Load user groups when currentUser changes
  useEffect(() => {
    if (!currentUser) {
      setUserGroups([])
      setActiveGroupIdState(null)
      setActiveGroup(null)
      return
    }

    const currentUserId = currentUser.id
    let cancelled = false
    async function loadGroups() {
      try {
        const memberRelations = await db.group_members.where('user_id').equals(currentUserId).toArray()
        const groupIds = memberRelations.map((mr) => mr.group_id)
        if (groupIds.length === 0) {
          if (!cancelled) {
            setUserGroups([])
            setActiveGroupIdState(null)
            setActiveGroup(null)
          }
          return
        }
        const groups = await db.groups.where('id').anyOf(groupIds).toArray()
        if (cancelled) return

        setUserGroups(groups)

        const savedId = localStorage.getItem('mitran_active_group_id')
        const validActiveId = savedId && groupIds.includes(savedId) ? savedId : (groups[0]?.id || null)

        setActiveGroupIdState(validActiveId)
        if (validActiveId) {
          const active = groups.find((g) => g.id === validActiveId) || null
          setActiveGroup(active)
          localStorage.setItem('mitran_active_group_id', validActiveId)
        } else {
          setActiveGroup(null)
        }
      } catch (err) {
        console.error('Failed to load user groups:', err)
      }
    }
    loadGroups()
    return () => {
      cancelled = true
    }
  }, [currentUser])

  // Applies the current user's theme to the document root so CSS's
  // :root[data-theme='light'] override picks it up. Runs whenever the
  // logged-in user (or their preference) changes.
  useEffect(() => {
    document.documentElement.dataset.theme = currentUser?.theme_preference ?? 'dark'
  }, [currentUser?.theme_preference])

  async function refreshGroups() {
    if (!currentUser) return
    try {
      const memberRelations = await db.group_members.where('user_id').equals(currentUser.id).toArray()
      const groupIds = memberRelations.map((mr) => mr.group_id)
      if (groupIds.length === 0) {
        setUserGroups([])
        setActiveGroupIdState(null)
        setActiveGroup(null)
        return
      }
      const groups = await db.groups.where('id').anyOf(groupIds).toArray()
      setUserGroups(groups)

      const currentActiveId = activeGroupId || localStorage.getItem('mitran_active_group_id')
      const validActiveId = currentActiveId && groupIds.includes(currentActiveId) ? currentActiveId : (groups[0]?.id || null)

      setActiveGroupIdState(validActiveId)
      if (validActiveId) {
        const active = groups.find((g) => g.id === validActiveId) || null
        setActiveGroup(active)
        localStorage.setItem('mitran_active_group_id', validActiveId)
      } else {
        setActiveGroup(null)
      }
    } catch (err) {
      console.error('Failed to refresh groups:', err)
    }
  }

  async function switchUser(id: string) {
    try {
      setCurrentUserId(id)
      const user = await db.profiles.get(id)
      if (!user) {
        notify.error("Couldn't find that member — try reloading.")
        return
      }
      setCurrentUser(user)
    } catch (err) {
      console.error('Failed to switch user:', err)
      notify.error("Couldn't switch users. Try again.")
    }
  }

  async function switchGroup(id: string) {
    if (!currentUser) return
    try {
      const member = await db.group_members.get([id, currentUser.id])
      if (!member) {
        notify.error('You are not a member of that group.')
        return
      }
      setActiveGroupIdState(id)
      const group = await db.groups.get(id)
      setActiveGroup(group ?? null)
      localStorage.setItem('mitran_active_group_id', id)
      notify.success(`Switched to ${group?.name}`)
    } catch (err) {
      console.error('Failed to switch group:', err)
      notify.error("Couldn't switch groups. Try again.")
    }
  }

  async function setThemePreference(pref: ThemePreference) {
    if (!currentUser) return
    try {
      await db.profiles.update(currentUser.id, { theme_preference: pref })
      setCurrentUser({ ...currentUser, theme_preference: pref })
    } catch (err) {
      console.error('Failed to update theme preference:', err)
      notify.error("Couldn't save your theme preference. Try again.")
    }
  }

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        members,
        loading,
        switchUser,
        setThemePreference,
        activeGroupId,
        activeGroup,
        userGroups,
        switchGroup,
        refreshGroups,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
