export function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p style={{ color: 'var(--color-red)', fontSize: 14, margin: '-4px 0 10px', fontFamily: 'var(--font-body)' }}>
      ⚠ {message}
    </p>
  )
}
