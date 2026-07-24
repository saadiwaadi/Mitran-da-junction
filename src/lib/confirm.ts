// Promise-based confirm dialog, same pub/sub shape as notify.ts. Lets any
// destructive action do `if (!(await confirmAction('Remove Zain?'))) return`
// without each call site owning its own modal state.

export interface ConfirmRequest {
  id: string
  message: string
  confirmLabel: string
  cancelLabel: string
  danger: boolean
}

type Listener = (request: ConfirmRequest | null) => void

let current: ConfirmRequest | null = null
let resolver: ((value: boolean) => void) | null = null
const listeners = new Set<Listener>()

function emit() {
  for (const l of listeners) l(current)
}

export function confirmAction(
  message: string,
  options?: { confirmLabel?: string; cancelLabel?: string; danger?: boolean },
): Promise<boolean> {
  return new Promise((resolve) => {
    current = {
      id: crypto.randomUUID(),
      message,
      confirmLabel: options?.confirmLabel ?? 'Confirm',
      cancelLabel: options?.cancelLabel ?? 'Cancel',
      danger: options?.danger ?? true,
    }
    resolver = resolve
    emit()
  })
}

export function subscribeConfirm(listener: Listener): () => void {
  listeners.add(listener)
  listener(current)
  return () => listeners.delete(listener)
}

export function resolveConfirm(value: boolean): void {
  if (!resolver) return
  const r = resolver
  current = null
  resolver = null
  emit()
  r(value)
}
