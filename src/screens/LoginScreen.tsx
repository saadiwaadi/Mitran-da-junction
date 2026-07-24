import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/authContext'
import { notify } from '../lib/notify'
import { PixelButton } from '../components/PixelButton'

export function LoginScreen() {
  const { currentUser, members, switchUser } = useAuth()
  const navigate = useNavigate()
  const [selected, setSelected] = useState(currentUser?.id ?? '')
  const [forgotMessage, setForgotMessage] = useState(false)
  const [loggingIn, setLoggingIn] = useState(false)

  const effectiveSelected = selected || currentUser?.id || ''

  async function handleLogin() {
    if (!effectiveSelected) {
      notify.error('No clan members available — try reloading.')
      return
    }
    setLoggingIn(true)
    await switchUser(effectiveSelected)
    setLoggingIn(false)
    navigate('/trips')
  }

  return (
    <div className="app-content" style={{ paddingTop: 40 }}>
      <div className="pixel-panel" style={{ textAlign: 'center' }}>
        <div
          style={{
            fontFamily: 'var(--font-pixel)',
            fontSize: 10,
            color: 'var(--color-teal)',
            marginBottom: 8,
          }}
        >
          ★ CLAN ACCESS ONLY ★
        </div>
        <h1 style={{ fontSize: 16, marginBottom: 24 }}>
          Mitran da
          <br />
          Junction
        </h1>

        <label
          htmlFor="member-select"
          style={{ display: 'block', textAlign: 'left', fontSize: 16, color: 'var(--color-text-dim)', marginBottom: 6 }}
        >
          Logged in as
        </label>
        <select
          id="member-select"
          value={effectiveSelected}
          onChange={(e) => setSelected(e.target.value)}
          style={{
            width: '100%',
            padding: 10,
            marginBottom: 20,
            background: 'var(--color-bg-inset)',
            color: 'var(--color-text)',
            border: '2px solid var(--color-border-soft)',
          }}
        >
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.display_name}
              {m.is_admin ? ' (admin)' : ''}
            </option>
          ))}
        </select>

        <PixelButton block onClick={handleLogin} disabled={loggingIn || members.length === 0}>
          {loggingIn ? 'Logging in...' : 'Login'}
        </PixelButton>
        {members.length === 0 && (
          <p style={{ fontSize: 14, color: 'var(--color-red)', marginTop: 10 }}>⚠ No clan members found — try reloading.</p>
        )}

        <button
          type="button"
          onClick={() => setForgotMessage(true)}
          style={{
            marginTop: 18,
            background: 'none',
            border: 'none',
            color: 'var(--color-teal)',
            textDecoration: 'underline',
            cursor: 'pointer',
            fontSize: 16,
          }}
        >
          Forgot Password?
        </button>
        {forgotMessage && (
          <p style={{ fontSize: 14, color: 'var(--color-text-dim)', marginTop: 8 }}>
            No self-service reset — ask the clan admin. (Stubbed for Phase 2; real auth lands with the Supabase sync
            pass.)
          </p>
        )}

        <p style={{ fontSize: 13, color: 'var(--color-text-dim)', marginTop: 24 }}>
          No public sign-up. New members join by petition only.
        </p>
      </div>
    </div>
  )
}
