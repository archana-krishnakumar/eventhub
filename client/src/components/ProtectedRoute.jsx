import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider.jsx'

function RouteMessage({ title, message, retry = false }) {
  return (
    <main className="page-status">
      <section className="state-panel state-panel--error" role="alert">
        <h2>{title}</h2>
        <p>{message}</p>
        {retry && (
          <button
            className="button button--primary"
            onClick={() => window.location.reload()}
            type="button"
          >
            Retry
          </button>
        )}
      </section>
    </main>
  )
}

export default function ProtectedRoute({
  children,
  requiredRole,
  redirectToRoleHome = false,
}) {
  const { session, loading, profile, profileLoading, profileError } = useAuth()
  const location = useLocation()

  if (loading) {
    return <main className="page-status">Restoring your session...</main>
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (profileLoading) {
    return <main className="page-status">Loading your account...</main>
  }

  if (profileError || !profile) {
    return (
      <RouteMessage
        message="We couldn't verify your account. Please try again."
        retry
        title="Account verification unavailable"
      />
    )
  }

  if (profile.is_active !== true) {
    return (
      <RouteMessage
        message="This account is inactive and cannot access the EventHub portal. Please contact support."
        title="Account inactive"
      />
    )
  }

  const roleHome = {
    admin: '/admin',
    student: '/dashboard',
  }[profile.role]

  if (redirectToRoleHome) {
    if (roleHome) {
      return <Navigate replace to={roleHome} />
    }

    return (
      <RouteMessage
        message="Your account doesn't have a supported EventHub role."
        title="Account access unavailable"
      />
    )
  }

  if (requiredRole && profile.role !== requiredRole) {
    if (roleHome) {
      return <Navigate replace to={roleHome} />
    }

    return (
      <RouteMessage
        message="Your account doesn't have permission to access this page."
        title="Access unavailable"
      />
    )
  }

  return children
}
