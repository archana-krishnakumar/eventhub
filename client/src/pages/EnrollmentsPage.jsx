import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { cancelEnrollment, getMyEnrollments } from '../lib/api.js'
import { formatDateTime, getApiErrorMessage, getEnrollmentEvent } from '../lib/format.js'

function statusClass(status) {
  return `enrollment-status enrollment-status--${String(status).toLowerCase()}`
}

export default function EnrollmentsPage() {
  const [enrollments, setEnrollments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState('')
  const [reload, setReload] = useState(0)
  const [asOf, setAsOf] = useState(0)

  useEffect(() => {
    let active = true

    async function loadEnrollments() {
      setLoading(true)
      setError('')
      try {
        const data = await getMyEnrollments()
        if (active) {
          setEnrollments(data)
          setAsOf(Date.now())
        }
      } catch (requestError) {
        if (active) setError(getApiErrorMessage(requestError))
      } finally {
        if (active) setLoading(false)
      }
    }

    loadEnrollments()
    return () => {
      active = false
    }
  }, [reload])

  async function handleCancel(enrollment, event) {
    if (!window.confirm(`Cancel your enrollment for "${event?.title || 'this event'}"?`)) return

    setActionError('')
    setNotice('')
    setBusyId(enrollment.event_id)
    try {
      await cancelEnrollment(enrollment.event_id)
      setEnrollments((items) => items.map((item) => (
        item.id === enrollment.id ? { ...item, status: 'Cancelled' } : item
      )))
      setNotice(`Enrollment for "${event?.title || 'the event'}" was cancelled.`)
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
    } finally {
      setBusyId('')
    }
  }

  if (loading) {
    return <div className="state-panel" role="status"><span className="loading-spinner" />Loading your enrollments...</div>
  }

  if (error) {
    return (
      <div className="state-panel state-panel--error" role="alert">
        <h2>Enrollments couldn't be loaded</h2>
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
        <p className="eyebrow">YOUR EVENT HISTORY</p>
        <h2>Keep your campus plans close.</h2>
        <p>Review upcoming events and manage your enrollments.</p>
      </section>

      {notice && <p className="inline-alert inline-alert--success" role="status">{notice}</p>}
      {actionError && <p className="inline-alert inline-alert--error" role="alert">{actionError}</p>}

      {enrollments.length > 0 ? (
        <div className="enrollment-list">
          {enrollments.map((enrollment) => {
            const event = getEnrollmentEvent(enrollment)
            const canCancel = enrollment.status === 'Enrolled'
              && event?.start_at
              && new Date(event.start_at).getTime() > asOf

            return (
              <article className="enrollment-card" key={enrollment.id}>
                <div className="enrollment-date-block">
                  <span>{event?.start_at ? new Intl.DateTimeFormat(undefined, { month: 'short' }).format(new Date(event.start_at)) : '—'}</span>
                  <strong>{event?.start_at ? new Intl.DateTimeFormat(undefined, { day: '2-digit' }).format(new Date(event.start_at)) : '—'}</strong>
                </div>
                <div className="enrollment-info">
                  <div className="enrollment-info-heading">
                    <div>
                      <p className="eyebrow">{event?.category || 'CAMPUS EVENT'}</p>
                      <h3>{event?.title || 'Event details unavailable'}</h3>
                    </div>
                    <span className={statusClass(enrollment.status)}>{enrollment.status}</span>
                  </div>
                  <p className="enrollment-meta">
                    {event?.start_at ? formatDateTime(event.start_at) : 'Date unavailable'}
                    {event?.location ? ` · ${event.location}` : ''}
                  </p>
                  <div className="enrollment-actions">
                    {event?.id && (
                      <Link className="quiet-link" to={`/dashboard/events/${event.id}`}>Event details <span aria-hidden="true">→</span></Link>
                    )}
                    {canCancel && (
                      <button
                        className="text-button text-button--danger"
                        disabled={busyId === enrollment.event_id}
                        onClick={() => handleCancel(enrollment, event)}
                        type="button"
                      >
                        {busyId === enrollment.event_id ? 'Cancelling...' : 'Cancel enrollment'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="empty-panel">
          <span aria-hidden="true" className="empty-mark">↗</span>
          <h3>Your event list is waiting</h3>
          <p>Enroll in an event and it will show up here.</p>
          <Link className="button button--primary" to="/dashboard/events">Explore events</Link>
        </div>
      )}
    </div>
  )
}
