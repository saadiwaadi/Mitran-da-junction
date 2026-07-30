import { NavLink } from 'react-router-dom'
import '../styles/dpad-nav.css'

export function DPadNav() {
  return (
    <nav className="gbc-nav-console" aria-label="Console Controller Navigation">
      <div className="gbc-console-bezel">
        {/* Left side: Chunky D-pad */}
        <div className="gbc-dpad-container">
          <div className="gbc-dpad">
            <NavLink to="/trips" className={({ isActive }) => `gbc-dpad-btn gbc-dpad-up${isActive ? ' is-active' : ''}`} title="Trips">
              <span className="gbc-dpad-arrow">▲</span>
            </NavLink>
            <div className="gbc-dpad-center-hub">
              <span className="gbc-dpad-dot"></span>
            </div>
            <NavLink to="/petitions" className={({ isActive }) => `gbc-dpad-btn gbc-dpad-down${isActive ? ' is-active' : ''}`} title="Petitions">
              <span className="gbc-dpad-arrow">▼</span>
            </NavLink>
            <NavLink to="/balances" className={({ isActive }) => `gbc-dpad-btn gbc-dpad-left${isActive ? ' is-active' : ''}`} title="Balances">
              <span className="gbc-dpad-arrow">◀</span>
            </NavLink>
            <NavLink to="/settlements" className={({ isActive }) => `gbc-dpad-btn gbc-dpad-right${isActive ? ' is-active' : ''}`} title="Settlements">
              <span className="gbc-dpad-arrow">▶</span>
            </NavLink>
          </div>
          <div className="gbc-dpad-label">NAV</div>
        </div>

        {/* Center: SELECT / START buttons */}
        <div className="gbc-select-start-container">
          <div className="gbc-console-btn-group">
            <NavLink to="/profile" className={({ isActive }) => `gbc-console-pill-btn gbc-select-btn${isActive ? ' is-active' : ''}`} title="Settings" />
            <span className="gbc-pill-label">SELECT</span>
          </div>
          <div className="gbc-console-btn-group">
            <NavLink to="/dashboard" className={({ isActive }) => `gbc-console-pill-btn gbc-start-btn${isActive ? ' is-active' : ''}`} title="Dashboard" />
            <span className="gbc-pill-label">START</span>
          </div>
        </div>

        {/* Right side: Action Buttons B and A */}
        <div className="gbc-action-buttons">
          <div className="gbc-action-btn-wrapper">
            <NavLink to="/lists" className={({ isActive }) => `gbc-round-btn gbc-b-btn${isActive ? ' is-active' : ''}`} title="Lists" />
            <span className="gbc-btn-label">B</span>
          </div>
          <div className="gbc-action-btn-wrapper">
            <NavLink to="/balances" className={({ isActive }) => `gbc-round-btn gbc-a-btn${isActive ? ' is-active' : ''}`} title="Kharchas" />
            <span className="gbc-btn-label">A</span>
          </div>
        </div>
      </div>

      {/* Full Nav Labels below, sized to fit without truncation */}
      <div className="gbc-labels-row">
        <NavLink to="/dashboard" className={({ isActive }) => `gbc-nav-text-link${isActive ? ' is-active' : ''}`}>DASHBOARD</NavLink>
        <NavLink to="/trips" className={({ isActive }) => `gbc-nav-text-link${isActive ? ' is-active' : ''}`}>TRIPS</NavLink>
        <NavLink to="/balances" className={({ isActive }) => `gbc-nav-text-link${isActive ? ' is-active' : ''}`}>KHARCHAS</NavLink>
        <NavLink to="/lists" className={({ isActive }) => `gbc-nav-text-link${isActive ? ' is-active' : ''}`}>LISTS</NavLink>
        <NavLink to="/petitions" className={({ isActive }) => `gbc-nav-text-link${isActive ? ' is-active' : ''}`}>PETITIONS</NavLink>
      </div>
    </nav>
  )
}
