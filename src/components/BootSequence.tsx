import { useEffect, useState } from 'react'
import { shouldShowBootSequence, markBootSequenceShown } from '../lib/bootSequence'
import { playBootChime } from '../lib/sound'
import '../styles/bootSequence.css'

const VISIBLE_MS = 1800

/** Once-per-calendar-day pixel-logo reveal + 8-bit jingle. Pure flourish — never blocks the app underneath. */
export function BootSequence() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!shouldShowBootSequence()) return
    setVisible(true)
    markBootSequenceShown()
    playBootChime()
    const timer = window.setTimeout(() => setVisible(false), VISIBLE_MS)
    return () => window.clearTimeout(timer)
  }, [])

  if (!visible) return null

  return (
    <div className="boot-sequence" role="presentation" aria-hidden="true">
      <img src="/icons/icon-192.png" alt="" className="boot-sequence-logo" />
      <div className="boot-sequence-title">MITRAN DA JUNCTION</div>
    </div>
  )
}
