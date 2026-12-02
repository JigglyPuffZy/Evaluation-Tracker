import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { roleLabel } from '../../lib/permissions'
import { BrandLogo } from '../ui/BrandLogo'

const navItems = [
  { to: '/', label: 'Dashboard', end: true, icon: DashboardIcon },
  { to: '/forms', label: 'Forms', end: false, icon: FormsIcon },
  { to: '/programs', label: 'Trainings', end: false, icon: TrainingsIcon },
  { to: '/csf', label: 'Satisfaction', end: false, icon: SatisfactionIcon },
  { to: '/responses/iso9001', label: 'ISO 9001', end: false, icon: OfficeIcon },
  { to: '/responses/iso17025', label: 'ISO 17025', end: false, icon: LaboratoryIcon },
] as const

function OfficeIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M3 17h14M5 17V3h10v14M8 17v-4h4v4M8 6h1m2 0h1M8 9h1m2 0h1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function LaboratoryIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M7 3h6M8 3v5l-4 7a1.4 1.4 0 0 0 1.2 2h9.6a1.4 1.4 0 0 0 1.2-2l-4-7V3M6 12h8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function SatisfactionIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="7.25" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7 11.5c.8 1.1 1.7 1.6 3 1.6s2.2-.5 3-1.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="7.5" cy="8" r=".9" fill="currentColor" />
      <circle cx="12.5" cy="8" r=".9" fill="currentColor" />
    </svg>
  )
}

function DashboardIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="2.5" y="2.5" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
      <rect x="11" y="2.5" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
      <rect x="2.5" y="11" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
      <rect x="11" y="11" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function FormsIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M5 4.5h10a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 16V6A1.5 1.5 0 0 1 5 4.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path d="M7 8h6M7 11h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function TrainingsIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M3.5 5.5h13M3.5 10h13M3.5 14.5h8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="15.5" cy="14.5" r="2" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function SignOutIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M7.5 17H4.5a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 4.5 3H7.5M12.5 13.5 16 10l-3.5-3.5M16 10H7.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function userInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) {
    return '?'
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

export function Navbar() {
  const navigate = useNavigate()
  const { logout, user, isReadOnly } = useAuth()

  function handleSignOut() {
    void logout().then(() => {
      navigate('/login', { replace: true })
    })
  }

  return (
    <header className="glass-navbar sticky top-0 z-30 text-white">
      <div className="navbar-shine" aria-hidden="true" />
      <div className="navbar-layout">
        <Link to="/" className="navbar-brand group flex min-w-0 shrink items-center gap-3">
          <span className="navbar-logo-wrap">
            <BrandLogo size="md" withBackground={false} className="h-9 w-9" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-base font-semibold tracking-tight sm:text-lg">
              DOST RO2
            </span>
            <span className="navbar-brand-subtitle hidden truncate sm:block">
              Customer Satisfaction Measurement
            </span>
          </span>
        </Link>

        <div className="navbar-user-zone">
          {user ? (
            <div className="navbar-user-pill" aria-label={`Signed in as ${user.displayName}, ${roleLabel(user.role)}`}>
              <span className="navbar-avatar" aria-hidden="true">
                {userInitials(user.displayName)}
              </span>
              <span className="hidden min-w-0 leading-tight sm:block">
                <span className="navbar-user-name" title={user.displayName}>
                  {user.displayName}
                </span>
                <span
                  className={[
                    'navbar-role-badge',
                    isReadOnly ? 'navbar-role-badge-staff' : 'navbar-role-badge-admin',
                  ].join(' ')}
                >
                  {roleLabel(user.role)}
                </span>
              </span>
            </div>
          ) : null}
          <button type="button" onClick={handleSignOut} className="navbar-signout" aria-label="Sign out" title="Sign out">
            <SignOutIcon />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
      <div className="navbar-navigation-surface">
        <nav className="navbar-navigation" aria-label="Main">
          {[
            { label: 'Workspace', items: navItems.slice(0, 4) },
            { label: 'Survey responses', items: navItems.slice(4) },
          ].map((group) => (
            <div key={group.label} className="navbar-nav-group">
              <span className="navbar-group-label">{group.label}</span>
              <div className="navbar-group-links">
                {group.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    aria-label={item.label}
                    end={item.end}
                    className={({ isActive }) =>
                      ['navbar-nav-link', isActive ? 'navbar-nav-link-active' : ''].filter(Boolean).join(' ')
                    }
                  >
                    <item.icon />
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </div>
    </header>
  )
}
