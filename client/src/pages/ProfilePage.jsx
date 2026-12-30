import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthProvider.jsx'
import { getMyProfile } from '../lib/api.js'
import { formatDate, getApiErrorMessage } from '../lib/format.js'

export default function ProfilePage() {
  const { user } = useAuth()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true

    async function loadProfile() {
      setLoading(true)
      setError('')
      try {
        const data = await getMyProfile()
        if (active) setProfile(data)
      } catch (requestError) {
        if (active) setError(getApiErrorMessage(requestError))
      } finally {
        if (active) setLoading(false)
      }
    }

    loadProfile()
    return () => {
      active = false
    }
  }, [reload])

  if (loading) {
    return <div className="state-panel" role="status"><span className="loading-spinner" />Loading your profile...</div>
  }

  if (error) {
    return (
      <div className="state-panel state-panel--error" role="alert">
        <h2>Profile couldn't be loaded</h2>
        <p>{error}</p>
        <button className="button button--primary" onClick={() => setReload((value) => value + 1)} type="button">
          Try again
        </button>
      </div>
    )
  }

  return (
    <div className="page-stack">
      <section className="page-intro">
        <p className="eyebrow">YOUR ACCOUNT</p>
        <h2>Your student profile.</h2>
        <p>Account details associated with your EventHub student account.</p>
      </section>

      <section className="profile-card">
        <div className="profile-hero">
          <span aria-hidden="true" className="profile-avatar">
            {(profile.full_name || user?.email || 'S').trim().charAt(0).toUpperCase()}
          </span>
          <div>
            <p className="eyebrow">STUDENT ACCOUNT</p>
            <h3>{profile.full_name}</h3>
            <p>{profile.email || user?.email}</p>
          </div>
        </div>
        <dl className="profile-details">
          <div><dt>Account type</dt><dd>{profile.role || 'Student'}</dd></div>
          <div><dt>Account status</dt><dd>{profile.is_active ? 'Active' : 'Inactive'}</dd></div>
          <div><dt>Member since</dt><dd>{formatDate(profile.created_at)}</dd></div>
          <div><dt>Account ID</dt><dd className="profile-id">{profile.id}</dd></div>
        </dl>
      </section>
    </div>
  )
}
