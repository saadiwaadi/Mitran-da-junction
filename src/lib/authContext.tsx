import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { ensureSeeded, getCurrentUserId, listMembers, setCurrentUserId } from '../services/seed'
import { db } from './db'
import type { Profile } from '../types/db'

// Stubbed auth for Phase 2 — no real login, just a "logged in as <member>"
// local state backed by Dexie. Per the checkpoint: universal login screen,
// no public signup, first login normally forces a password change — none of
// that applies yet since there's no live Supabase Auth to check against.
interface AuthContextValue {
  currentUser: Profile | null
  members: Profile[]
  loading: boolean
  switchUser: (id: string) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null)
  const [members, setMembers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function init() {
      await ensureSeeded()
      const [id, roster] = await Promise.all([getCurrentUserId(), listMembers()])
      const user = await db.profiles.get(id)
      if (cancelled) return
      setCurrentUser(user ?? null)
      setMembers(roster)
      setLoading(false)
    }
    init()
    return () => {
      cancelled = true
    }
  }, [])

  async function switchUser(id: string) {
    setCurrentUserId(id)
    const user = await db.profiles.get(id)
    setCurrentUser(user ?? null)
  }

  return (
    <AuthContext.Provider value={{ currentUser, members, loading, switchUser }}>{children}</AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
