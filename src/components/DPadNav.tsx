import { NavLink } from 'react-router-dom'
import '../styles/dpad-nav.css'

// A literal D-pad cross layout: 3 live destinations on the up/left/right
// arms (there are exactly three built screens to reach — Trips, Balances,
// Settlements) and a 'down' arm reserved and disabled for future sections
// (Lists, Petitions) rather than faked. Center cell is decorative, matching
// a real D-pad's pivot.
export function DPadNav() {
  return (
    <nav className="dpad-nav-bar" aria-label="Main navigation">
      <div className="dpad-grid">
        <NavLink
          to="/trips"
          className={({ isActive }) => `dpad-arm dpad-arm--up${isActive ? ' is-active' : ''}`}
        >
          <span className="dpad-glyph" aria-hidden="true">▲</span>
          <span>TRIPS</span>
        </NavLink>
        <NavLink
          to="/balances"
          className={({ isActive }) => `dpad-arm dpad-arm--left${isActive ? ' is-active' : ''}`}
        >
          <span className="dpad-glyph" aria-hidden="true">◀</span>
          <span>BAL</span>
        </NavLink>
        <div className="dpad-center" aria-hidden="true">
          M
        </div>
        <NavLink
          to="/settlements"
          className={({ isActive }) => `dpad-arm dpad-arm--right${isActive ? ' is-active' : ''}`}
        >
          <span className="dpad-glyph" aria-hidden="true">▶</span>
          <span>SETL</span>
        </NavLink>
        <span className="dpad-arm dpad-arm--down" aria-disabled="true" title="Coming soon">
          <span className="dpad-glyph" aria-hidden="true">▼</span>
          <span>SOON</span>
        </span>
      </div>
    </nav>
  )
}
