import '../styles/pixel-keyboard.css'

const ROW1 = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p']
const ROW2 = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l']
const ROW3 = ['z', 'x', 'c', 'v', 'b', 'n', 'm']
const NUMERIC_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫']

function Key({
  label,
  onClick,
  wide,
  numeric,
  variant,
  active,
}: {
  label: string
  onClick: () => void
  wide?: boolean
  numeric?: boolean
  variant?: 'space' | 'done'
  active?: boolean
}) {
  const classes = [
    'pixel-key',
    wide ? 'pixel-key--wide' : '',
    numeric ? 'pixel-key--numeric' : '',
    variant === 'space' ? 'pixel-key--space' : '',
    variant === 'done' ? 'pixel-key--done' : '',
    active ? 'is-active' : '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    // onMouseDown preventDefault keeps focus on the text field being typed
    // into — without it, tapping a key blurs the input and closes the
    // keyboard before the character can be inserted.
    <button
      type="button"
      className={classes}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      aria-label={label === '⌫' ? 'Backspace' : label}
    >
      {label}
    </button>
  )
}

interface TextKeyboardProps {
  mode?: 'text'
  shift: boolean
  onToggleShift: () => void
  onKey: (char: string) => void
  onBackspace: () => void
  onSpace: () => void
  onDone: () => void
}

interface NumericKeyboardProps {
  mode: 'numeric'
  onKey: (char: string) => void
  onBackspace: () => void
  onDone: () => void
}

export function PixelKeyboard(props: TextKeyboardProps | NumericKeyboardProps) {
  if (props.mode === 'numeric') {
    const { onKey, onBackspace, onDone } = props
    return (
      <div className="pixel-keyboard-overlay" role="group" aria-label="On-screen numeric keyboard">
        <div className="pixel-keyboard-numeric-grid">
          {NUMERIC_KEYS.map((k) =>
            k === '⌫' ? (
              <Key key={k} label={k} numeric onClick={onBackspace} />
            ) : (
              <Key key={k} label={k} numeric onClick={() => onKey(k)} />
            ),
          )}
        </div>
        <div className="pixel-keyboard-row">
          <Key label="DONE" variant="done" onClick={onDone} />
        </div>
      </div>
    )
  }

  const { shift, onToggleShift, onKey, onBackspace, onSpace, onDone } = props
  const cased = (c: string) => (shift ? c.toUpperCase() : c)

  return (
    <div className="pixel-keyboard-overlay" role="group" aria-label="On-screen keyboard">
      <div className="pixel-keyboard-row">
        {ROW1.map((k) => (
          <Key key={k} label={cased(k)} onClick={() => onKey(cased(k))} />
        ))}
      </div>
      <div className="pixel-keyboard-row pixel-keyboard-row--indent">
        {ROW2.map((k) => (
          <Key key={k} label={cased(k)} onClick={() => onKey(cased(k))} />
        ))}
      </div>
      <div className="pixel-keyboard-row">
        <Key label="⇧" wide active={shift} onClick={onToggleShift} />
        {ROW3.map((k) => (
          <Key key={k} label={cased(k)} onClick={() => onKey(cased(k))} />
        ))}
        <Key label="⌫" wide onClick={onBackspace} />
      </div>
      <div className="pixel-keyboard-row">
        <Key label="SPACE" variant="space" onClick={onSpace} />
        <Key label="DONE" variant="done" onClick={onDone} />
      </div>
    </div>
  )
}
