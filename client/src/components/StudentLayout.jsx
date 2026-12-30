import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider.jsx'

const navigation = [
  { label: 'Dashboard', to: '/dashboard', mark: 'D', end: true },
  { label: 'Explore Events', to: '/dashboard/events', mark: 'E' },
  { label: 'My Enrollments', to: '/dashboard/enrollments', mark: 'M' },
  { label: 'Profile', to: '/dashboard/profile', mark: 'P' },
]

function pageTitle(pathname) {
  if (pathname.startsWith('/dashboard/events/')) return 'Event details'
  return navigation.find((item) => item.to === pathname)?.label ?? 'Dashboard'
}

export default function StudentLayout() {
  const { user, signOut } = useAuth()
  const location = useLocation()
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const name = user?.user_metadata?.full_name || 'Student'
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
    <div className="student-shell">
      <aside className="student-sidebar">
        <Link className="student-brand" to="/dashboard">
          <span className="student-brand-mark">E</span>
          <span>
            <strong>EventHub</strong>
            <small>STUDENT PORTAL</small>
          </span>
        </Link>

        <p className="sidebar-caption">WORKSPACE</p>
        <nav aria-label="Student navigation" className="student-nav">
          {navigation.map((item) => (
            <NavLink
              className={({ isActive }) => `student-nav-link${isActive ? ' is-active' : ''}`}
              end={item.end}
              key={item.to}
              to={item.to}
            >
              <span aria-hidden="true" className="nav-mark">{item.mark}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="sidebar-status-dot" />
          Your campus, in one place
        </div>
      </aside>

      <div className="student-main">
        <header className="student-topbar">
          <div className="topbar-heading">
            <p className="topbar-kicker">STUDENT WORKSPACE</p>
            <h1>{pageTitle(location.pathname)}</h1>
          </div>
          <div className="topbar-account">
            <span aria-hidden="true" className="user-avatar">{initials || 'S'}</span>
            <span className="topbar-user">
              <strong>{name}</strong>
              <small>{user?.email}</small>
            </span>
            <button
              className="logout-button"
              disabled={signingOut}
              onClick={handleSignOut}
              type="button"
            >
              {signingOut ? 'Logging out...' : 'Log out'}
            </button>
          </div>
        </header>

        {signOutError && (
          <p className="inline-alert inline-alert--error" role="alert">{signOutError}</p>
        )}

        <main className="student-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
