import { useEffect, useRef, useState } from 'react'
import { subscribeSaving } from '../lib/saveFlourish'
import '../styles/saving-flourish.css'

const VISIBLE_MS = 900

export function SavingFlourish() {
  const [visible, setVisible] = useState(false)
  const timeoutRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    return subscribeSaving(() => {
      setVisible(true)
      window.clearTimeout(timeoutRef.current)
      timeoutRef.current = window.setTimeout(() => setVisible(false), VISIBLE_MS)
    })
  }, [])

  return (
    <div className={`saving-flourish${visible ? ' is-visible' : ''}`} aria-live="polite">
      SAVING
    </div>
  )
}
