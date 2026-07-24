import { useRef, useState, type CSSProperties } from 'react'
import { PixelKeyboard } from './PixelKeyboard'
import { inputStyle } from '../styles/formStyles'

interface PixelNumberFieldProps {
  id?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  style?: CSSProperties
}

/** Same idea as PixelTextField but with a themed numeric keypad (digits + one decimal point). */
export function PixelNumberField({ id, value, onChange, placeholder, style }: PixelNumberFieldProps) {
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function insert(char: string) {
    if (char === '.' && value.includes('.')) return
    onChange(value + char)
  }

  function backspace() {
    onChange(value.slice(0, -1))
  }

  function done() {
    setOpen(false)
    inputRef.current?.blur()
  }

  return (
    <>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="none"
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          const next = e.target.value
          if (/^\d*\.?\d*$/.test(next)) onChange(next)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        style={style ?? inputStyle}
        autoComplete="off"
      />
      {open && <PixelKeyboard mode="numeric" onKey={insert} onBackspace={backspace} onDone={done} />}
    </>
  )
}
