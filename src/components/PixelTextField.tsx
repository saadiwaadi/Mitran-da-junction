import { useRef, useState, type CSSProperties } from 'react'
import { PixelKeyboard } from './PixelKeyboard'
import { inputStyle } from '../styles/formStyles'

interface PixelTextFieldProps {
  id?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  maxLength?: number
  style?: CSSProperties
}

/**
 * Free-text input backed by the custom pixel on-screen keyboard.
 * `inputMode="none"` suppresses the native mobile keyboard so our
 * GBC-styled one is what actually appears, while physical/desktop keyboard
 * input keeps working normally (inputMode only hints the OS's virtual
 * keyboard, it doesn't block real keypresses).
 */
export function PixelTextField({ id, value, onChange, placeholder, maxLength, style }: PixelTextFieldProps) {
  const [open, setOpen] = useState(false)
  const [shift, setShift] = useState(true)
  const inputRef = useRef<HTMLInputElement>(null)

  function insert(char: string) {
    if (maxLength && value.length >= maxLength) return
    onChange(value + char)
    setShift(false)
  }

  function backspace() {
    onChange(value.slice(0, -1))
  }

  function space() {
    if (maxLength && value.length >= maxLength) return
    onChange(value + ' ')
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
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        style={style ?? inputStyle}
        autoComplete="off"
      />
      {open && (
        <PixelKeyboard
          shift={shift}
          onToggleShift={() => setShift((s) => !s)}
          onKey={insert}
          onBackspace={backspace}
          onSpace={space}
          onDone={done}
        />
      )}
    </>
  )
}
