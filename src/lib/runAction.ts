import { notify } from './notify'

function friendlyMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  if (typeof err === 'string') return err
  return 'Something went wrong. Please try again.'
}

/**
 * Central async error-handling wrapper. Every screen's write action should
 * go through this instead of calling a service function directly — it
 * guarantees a failure never fails silently (console.error + a themed
 * notify.error toast) and optionally confirms success.
 *
 * Failure is signaled by rethrowing, never by the return value — a
 * void-returning service function's successful `undefined` must never be
 * confusable with failure. Callers detect failure with try/catch.
 */
export async function runAction<T>(
  fn: () => Promise<T>,
  options?: { successMessage?: string; errorMessage?: string },
): Promise<T> {
  try {
    const result = await fn()
    if (options?.successMessage) notify.success(options.successMessage)
    return result
  } catch (err) {
    console.error(err)
    notify.error(options?.errorMessage ?? friendlyMessage(err))
    throw err
  }
}
