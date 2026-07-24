import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

export function ScreenHeader({
  title,
  back,
  action,
}: {
  title: string
  back?: boolean
  action?: ReactNode
}) {
  const navigate = useNavigate()
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        {back && (
          <button
            onClick={() => navigate(-1)}
            aria-label="Back"
            style={{
              background: 'var(--color-bg-panel-raised)',
              border: '2px solid var(--color-border-soft)',
              color: 'var(--color-text)',
              fontFamily: 'var(--font-pixel)',
              fontSize: 12,
              padding: '6px 10px',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            ◀
          </button>
        )}
        <h1 style={{ margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</h1>
      </div>
      {action}
    </div>
  )
}
