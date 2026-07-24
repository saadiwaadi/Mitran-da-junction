import { NavLink } from 'react-router-dom'
import '../styles/dpad-nav.css'

// A literal D-pad cross layout: 4 live destinations on the up/left/right/
// down arms (Trips, Balances, Settlements, Petitions). The center pivot —
// where a real D-pad's Select/Start cluster would sit — is the secondary
// access point for Lists, since all four arms are now spoken for and Lists
// doesn't need the same one-tap prominence as the other four.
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
        <NavLink to="/lists" className={({ isActive }) => `dpad-center${isActive ? ' is-active' : ''}`} title="Lists" aria-label="Lists">
          M
        </NavLink>
        <NavLink
          to="/settlements"
          className={({ isActive }) => `dpad-arm dpad-arm--right${isActive ? ' is-active' : ''}`}
        >
          <span className="dpad-glyph" aria-hidden="true">▶</span>
          <span>SETL</span>
        </NavLink>
        <NavLink
          to="/petitions"
          className={({ isActive }) => `dpad-arm dpad-arm--down${isActive ? ' is-active' : ''}`}
        >
          <span className="dpad-glyph" aria-hidden="true">▼</span>
          <span>PETN</span>
        </NavLink>
      </div>
    </nav>
  )
}
