// Minimal pub/sub so any service function can trigger the "SAVING..."
// flourish after a Dexie write without needing React context plumbing.
type Listener = () => void

const listeners = new Set<Listener>()

export function triggerSaving(): void {
  for (const l of listeners) l()
}

export function subscribeSaving(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
