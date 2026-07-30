// Small 8-bit-style sound effects, synthesized via Web Audio (no audio
// asset files to keep small/unobtrusive). Mute preference is a pure
// client-side UI preference, not app data — stored in localStorage, same
// treatment as the boot-sequence gate, not synced through Dexie/Supabase.

const SOUND_ENABLED_KEY = 'mdj_sound_enabled'

type Listener = (enabled: boolean) => void
const listeners = new Set<Listener>()

export function getSoundEnabled(): boolean {
  return localStorage.getItem(SOUND_ENABLED_KEY) !== 'false'
}

export function setSoundEnabled(enabled: boolean): void {
  localStorage.setItem(SOUND_ENABLED_KEY, String(enabled))
  for (const l of listeners) l(enabled)
}

export function subscribeSoundEnabled(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

let ctx: AudioContext | null = null
function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtor) return null
  if (!ctx) ctx = new AudioCtor()
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

function tone(freq: number, startAt: number, duration: number, type: OscillatorType = 'square', peakGain = 0.05): void {
  const audioCtx = getContext()
  if (!audioCtx) return
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, startAt)
  gain.gain.setValueAtTime(0, startAt)
  gain.gain.linearRampToValueAtTime(peakGain, startAt + 0.005)
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration)
  osc.connect(gain)
  gain.connect(audioCtx.destination)
  osc.start(startAt)
  osc.stop(startAt + duration)
}

/** Soft blip for a routine confirmed action (Kharcha created, vote cast, avatar claimed, settlement accepted). */
export function playActionBlip(): void {
  if (!getSoundEnabled()) return
  const audioCtx = getContext()
  if (!audioCtx) return
  tone(880, audioCtx.currentTime, 0.08)
}

/** Distinct rising chime for a debt hitting exactly zero — the "level cleared" moment. */
export function playLevelUpChime(): void {
  if (!getSoundEnabled()) return
  const audioCtx = getContext()
  if (!audioCtx) return
  const now = audioCtx.currentTime
  tone(523, now, 0.09, 'square', 0.06) // C5
  tone(659, now + 0.09, 0.09, 'square', 0.06) // E5
  tone(784, now + 0.18, 0.16, 'square', 0.06) // G5
}

/** Short jingle for the once-per-day boot sequence. */
export function playBootChime(): void {
  if (!getSoundEnabled()) return
  const audioCtx = getContext()
  if (!audioCtx) return
  const now = audioCtx.currentTime
  tone(392, now, 0.1, 'square', 0.05) // G4
  tone(523, now + 0.1, 0.1, 'square', 0.05) // C5
  tone(659, now + 0.2, 0.18, 'square', 0.05) // E5
}
