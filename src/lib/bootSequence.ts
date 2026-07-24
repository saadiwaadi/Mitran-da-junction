// Once-per-calendar-day boot flourish gate. Pure UI preference — persisted
// in localStorage, not app data, same treatment as the sound mute toggle.

const LAST_BOOT_SHOWN_KEY = 'mdj_lastBootShownDate'

function todayKey(now: Date): string {
  return now.toISOString().slice(0, 10) // YYYY-MM-DD, calendar-day granularity
}

/** True the first time this is called on a given calendar day. */
export function shouldShowBootSequence(now: Date = new Date()): boolean {
  return localStorage.getItem(LAST_BOOT_SHOWN_KEY) !== todayKey(now)
}

export function markBootSequenceShown(now: Date = new Date()): void {
  localStorage.setItem(LAST_BOOT_SHOWN_KEY, todayKey(now))
}
