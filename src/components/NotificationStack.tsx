import { useEffect, useState } from 'react'
import { dismissNotification, subscribeNotifications, type AppNotification } from '../lib/notify'
import '../styles/notifications.css'

const ICON: Record<AppNotification['type'], string> = {
  saving: '',
  success: '✓',
  error: '!',
  info: 'i',
}

export function NotificationStack() {
  const [items, setItems] = useState<AppNotification[]>([])

  useEffect(() => subscribeNotifications(setItems), [])

  if (items.length === 0) return null

  return (
    <div className="notification-stack" aria-live="polite" aria-atomic="false">
      {items.map((n) => (
        <div key={n.id} className={`pixel-toast pixel-toast--${n.type}`} role={n.type === 'error' ? 'alert' : 'status'}>
          {ICON[n.type] && <span className="pixel-toast-icon">{ICON[n.type]}</span>}
          <span className={n.type === 'saving' ? undefined : 'pixel-toast-message'}>{n.message}</span>
          {n.type !== 'saving' && (
            <button className="pixel-toast-close" onClick={() => dismissNotification(n.id)} aria-label="Dismiss">
              ✕
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
