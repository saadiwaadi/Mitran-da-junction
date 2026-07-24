import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { ensureSeeded, getCurrentUserId, listMembers, setCurrentUserId } from '../services/seed'
import { db } from './db'
import { notify } from './notify'
import type { Profile, ThemePreference } from '../types/db'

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
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null)
  const [members, setMembers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)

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

  // Applies the current user's theme to the document root so CSS's
  // :root[data-theme='light'] override picks it up. Runs whenever the
  // logged-in user (or their preference) changes.
  useEffect(() => {
    document.documentElement.dataset.theme = currentUser?.theme_preference ?? 'dark'
  }, [currentUser?.theme_preference])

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
    <AuthContext.Provider value={{ currentUser, members, loading, switchUser, setThemePreference }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
