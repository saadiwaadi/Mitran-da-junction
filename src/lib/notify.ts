// Reusable, theme-agnostic notification queue. UI-agnostic on purpose —
// NotificationStack.tsx is the only thing that knows how to render these.
// Any service or screen can call `notify.error(...)` etc. without importing
// React. Replaces the old single-purpose saveFlourish.ts.

export type NotificationType = 'saving' | 'success' | 'error' | 'info'

export interface AppNotification {
  id: string
  type: NotificationType
  message: string
  duration: number
}

const DEFAULT_DURATION_MS: Record<NotificationType, number> = {
  saving: 900,
  success: 2600,
  error: 5000,
  info: 3200,
}

type Listener = (notifications: AppNotification[]) => void

let notifications: AppNotification[] = []
const listeners = new Set<Listener>()

function emit() {
  const snapshot = [...notifications]
  for (const l of listeners) l(snapshot)
}

function push(type: NotificationType, message: string, duration?: number): string {
  const id = crypto.randomUUID()
  const ms = duration ?? DEFAULT_DURATION_MS[type]
  notifications = [...notifications, { id, type, message, duration: ms }]
  emit()
  window.setTimeout(() => dismissNotification(id), ms)
  return id
}

export function dismissNotification(id: string): void {
  if (!notifications.some((n) => n.id === id)) return
  notifications = notifications.filter((n) => n.id !== id)
  emit()
}

export function subscribeNotifications(listener: Listener): () => void {
  listeners.add(listener)
  listener([...notifications])
  return () => listeners.delete(listener)
}

export const notify = {
  saving: () => push('saving', 'SAVING'),
  success: (message: string) => push('success', message),
  error: (message: string) => push('error', message),
  info: (message: string) => push('info', message),
}
