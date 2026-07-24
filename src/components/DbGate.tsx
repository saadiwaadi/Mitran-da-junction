import { useEffect, useState, type ReactNode } from 'react'
import { db } from '../lib/db'
import { PixelButton } from './PixelButton'
import '../styles/error-boundary.css'

type Status = 'checking' | 'ready' | 'blocked'

// Dexie/IndexedDB can fail to open — private/incognito mode on iOS Safari,
// storage quota policies, or a browser with IndexedDB disabled outright.
// Every screen in this app assumes Dexie works, so we check once at
// startup rather than letting each screen's first query fail confusingly.
export function DbGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('checking')

  useEffect(() => {
    let cancelled = false
    db.open()
      .then(() => {
        if (!cancelled) setStatus('ready')
      })
      .catch((err) => {
        console.error('Failed to open local database:', err)
        if (!cancelled) setStatus('blocked')
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (status === 'checking') {
    return (
      <div className="app-content" style={{ paddingTop: 60, textAlign: 'center' }}>
        <p style={{ fontFamily: 'var(--font-pixel)', fontSize: 12 }}>LOADING...</p>
      </div>
    )
  }

  if (status === 'blocked') {
    return (
      <div className="crash-screen">
        <div className="pixel-panel crash-panel">
          <h1 className="crash-title" style={{ color: 'var(--color-yellow)' }}>
            NO SAVE FILE
          </h1>
          <p className="crash-message">
            Mitran da Junction couldn't open local storage. This usually happens in private/incognito browsing, or if
            your browser blocks site storage.
          </p>
          <p className="crash-detail">
            Try leaving private browsing mode, or check your browser's site-data settings for this page, then reload.
          </p>
          <PixelButton block onClick={() => window.location.reload()}>
            Retry
          </PixelButton>
        </div>
      </div>
    )
  }

  return children
}
