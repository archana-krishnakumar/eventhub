import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider.jsx'

const navigation = [
  { label: 'Dashboard', to: '/admin', mark: 'D', end: true },
  { label: 'Students', to: '/admin/students', mark: 'S' },
  { label: 'Events', to: '/admin/events', mark: 'E' },
]

function pageTitle(pathname) {
  if (pathname.startsWith('/admin/events')) return 'Event management'
  return pathname.startsWith('/admin/students') ? 'Student management' : 'Dashboard'
}

export default function AdminLayout() {
  const { profile, user, signOut } = useAuth()
  const location = useLocation()
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const name = profile?.full_name || user?.email || 'Administrator'
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  async function handleSignOut() {
    setSignOutError('')
    setSigningOut(true)

    try {
      await signOut()
    } catch (error) {
      setSignOutError(error.message || 'Unable to log out. Please try again.')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link className="admin-brand" to="/admin">
          <span aria-hidden="true" className="admin-brand-mark">E</span>
          <span>
            <strong>EventHub</strong>
            <small>ADMIN PORTAL</small>
          </span>
        </Link>

        <p className="admin-sidebar-label">WORKSPACE</p>
        <nav aria-label="Administrator navigation" className="admin-navigation">
          {navigation.map((item) => (
            <NavLink
              className={({ isActive }) =>
                `admin-navigation-link${isActive ? ' is-active' : ''}`
              }
              end={item.end}
              key={item.to}
              to={item.to}
            >
              <span aria-hidden="true" className="admin-navigation-mark">{item.mark}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <span className="admin-sidebar-status" />
          Campus operations
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar-heading">
            <p>EVENTHUB ADMINISTRATION</p>
            <h1>{pageTitle(location.pathname)}</h1>
          </div>
          <div className="admin-account">
            <span aria-hidden="true" className="admin-account-avatar">
              {initials || 'A'}
            </span>
            <span className="admin-account-name">
              <strong>{name}</strong>
              <small>{user?.email}</small>
            </span>
            <button
              className="admin-logout-button"
              disabled={signingOut}
              onClick={handleSignOut}
              type="button"
            >
              {signingOut ? 'Logging out...' : 'Log out'}
            </button>
          </div>
        </header>

        {signOutError && (
          <p className="admin-inline-error" role="alert">{signOutError}</p>
        )}

        <div className="admin-route-content">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
