import { useState } from 'react'
import {
  Link,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { useAuth } from './auth/AuthProvider.jsx'
import AdminLayout from './components/AdminLayout.jsx'
import StudentLayout from './components/StudentLayout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import AdminDashboardPage from './pages/AdminDashboardPage.jsx'
import AdminEventDetailsPage from './pages/AdminEventDetailsPage.jsx'
import AdminEventsPage from './pages/AdminEventsPage.jsx'
import AdminStudentDetailsPage from './pages/AdminStudentDetailsPage.jsx'
import AdminStudentsPage from './pages/AdminStudentsPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import EnrollmentsPage from './pages/EnrollmentsPage.jsx'
import EventDetailsPage from './pages/EventDetailsPage.jsx'
import ExploreEventsPage from './pages/ExploreEventsPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import './App.css'

function getAuthErrorMessage(error) {
  const message = error?.message ?? 'Authentication failed. Please try again.'
  const normalizedMessage = message.toLowerCase()

  if (normalizedMessage.includes('email not confirmed')) {
    return 'Please confirm your email before logging in.'
  }

  if (normalizedMessage.includes('invalid login credentials')) {
    return 'The email or password is incorrect.'
  }

  if (normalizedMessage.includes('user already registered')) {
    return 'An account with this email already exists. Try logging in.'
  }

  return message
}

function AuthPage({ mode }) {
  const isSignup = mode === 'signup'
  const { signIn, signUp, authError } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const destination = location.state?.from?.pathname ?? '/dashboard'

  async function handleSubmit(event) {
    event.preventDefault()
    setErrorMessage('')
    setNotice('')
    setSubmitting(true)

    try {
      if (isSignup) {
        const { data, error } = await signUp({ email, password, fullName })
        if (error) throw error

        if (data.session) {
          navigate('/dashboard', { replace: true })
        } else {
          setNotice('Account created. Check your email to confirm your address, then log in.')
        }
      } else {
        const { error } = await signIn({ email, password })
        if (error) throw error
        navigate(destination, { replace: true })
      }
    } catch (error) {
      setErrorMessage(getAuthErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <Link className="brand" to="/">
          EventHub
        </Link>
        <p className="eyebrow">{isSignup ? 'Join your campus community' : 'Welcome back'}</p>
        <h1 id="auth-title">{isSignup ? 'Create your account' : 'Log in'}</h1>
        <p className="auth-description">
          {isSignup
            ? 'Sign up as a student to discover and join campus events.'
            : 'Log in to continue to EventHub.'}
        </p>

        {authError && <p className="form-message form-message--error" role="alert">{authError}</p>}
        {errorMessage && (
          <p className="form-message form-message--error" role="alert">
            {errorMessage}
          </p>
        )}
        {notice && (
          <p className="form-message form-message--success" role="status">
            {notice}
          </p>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          {isSignup && (
            <label>
              Full name
              <input
                autoComplete="name"
                maxLength={150}
                onChange={(event) => setFullName(event.target.value)}
                required
                value={fullName}
              />
            </label>
          )}
          <label>
            Email
            <input
              autoComplete="email"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <label>
            Password
            <input
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              minLength={6}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          <button className="primary-button" disabled={submitting} type="submit">
            {submitting
              ? 'Please wait...'
              : isSignup
                ? 'Create student account'
                : 'Log in'}
          </button>
        </form>

        <p className="auth-switch">
          {isSignup ? 'Already have an account?' : 'New to EventHub?'}{' '}
          <Link to={isSignup ? '/login' : '/signup'}>
            {isSignup ? 'Log in' : 'Create an account'}
          </Link>
        </p>
      </section>
    </main>
  )
}

export default function App() {
  const { loading, session } = useAuth()

  if (loading) {
    return <main className="page-status">Restoring your session...</main>
  }

  return (
    <Routes>
      <Route
        path="/"
        element={<ProtectedRoute redirectToRoleHome />}
      />
      <Route
        path="/login"
        element={
          session
            ? <ProtectedRoute redirectToRoleHome />
            : <AuthPage mode="login" />
        }
      />
      <Route
        path="/signup"
        element={
          session
            ? <ProtectedRoute redirectToRoleHome />
            : <AuthPage mode="signup" />
        }
      />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute requiredRole="student">
            <StudentLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="events" element={<ExploreEventsPage />} />
        <Route path="events/:eventId" element={<EventDetailsPage />} />
        <Route path="enrollments" element={<EnrollmentsPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>
      <Route
        path="/admin"
        element={
          <ProtectedRoute requiredRole="admin">
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboardPage />} />
        <Route path="events" element={<AdminEventsPage />} />
        <Route path="events/:id" element={<AdminEventDetailsPage />} />
        <Route path="students" element={<AdminStudentsPage />} />
        <Route path="students/:id" element={<AdminStudentDetailsPage />} />
      </Route>
      <Route
        path="*"
        element={<ProtectedRoute redirectToRoleHome />}
      />
    </Routes>
  )
}
