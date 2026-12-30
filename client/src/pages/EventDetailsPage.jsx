import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { cancelEnrollment, enrollInEvent, getEvent, getMyEnrollments } from '../lib/api.js'
import { formatDate, formatDateTime, getApiErrorMessage } from '../lib/format.js'

export default function EventDetailsPage() {
  const { eventId } = useParams()
  const [event, setEvent] = useState(null)
  const [enrollment, setEnrollment] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [asOf, setAsOf] = useState(0)

  useEffect(() => {
    let active = true

    async function loadDetails() {
      setLoading(true)
      setError('')
      try {
        const [eventDetails, enrollments] = await Promise.all([
          getEvent(eventId),
          getMyEnrollments(),
        ])

        if (!eventDetails || typeof eventDetails !== 'object' || !eventDetails.id) {
          throw new Error('The server returned invalid event details.')
        }
        if (eventDetails.status !== 'Published') {
          throw new Error('This event is not currently available to students.')
        }

        if (active) {
          setEvent(eventDetails)
          setEnrollment(
            enrollments.find((item) => item.event_id === eventId && item.status === 'Enrolled') ?? null,
          )
          setAsOf(Date.now())
        }
      } catch (requestError) {
        if (active) setError(getApiErrorMessage(requestError))
      } finally {
        if (active) setLoading(false)
      }
    }

    loadDetails()
    return () => {
      active = false
    }
  }, [eventId])

  async function handleEnroll() {
    setActionError('')
    setNotice('')
    setSaving(true)
    try {
      await enrollInEvent(event.id)
      setEnrollment({ event_id: event.id, status: 'Enrolled' })
      setNotice('You are enrolled. See you there!')
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  async function handleCancel() {
    if (!window.confirm(`Cancel your enrollment for "${event.title}"?`)) return

    setActionError('')
    setNotice('')
    setSaving(true)
    try {
      await cancelEnrollment(event.id)
      setEnrollment(null)
      setNotice('Your enrollment has been cancelled.')
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="state-panel" role="status"><span className="loading-spinner" />Loading event details...</div>
  }

  if (error) {
    return (
      <div className="page-stack">
        <Link className="quiet-link" to="/dashboard/events">← Back to events</Link>
        <div className="state-panel state-panel--error" role="alert">
          <h2>Event unavailable</h2>
          <p>{error}</p>
        </div>
      </div>
    )
  }

  const registrationOpen = event.status === 'Published'
    && new Date(event.registration_deadline).getTime() >= asOf
    && new Date(event.start_at).getTime() > asOf

  return (
    <div className="page-stack">
      <Link className="quiet-link" to="/dashboard/events">← Back to events</Link>

      <article className="event-detail">
        <div className="event-detail-banner">
          <span className="category-pill">{event.category}</span>
          <span aria-hidden="true" className="detail-decoration">EVENTHUB / CAMPUS LIFE</span>
          <h2>{event.title}</h2>
          <p>{event.location || 'Location to be announced'}</p>
        </div>

        <div className="event-detail-content">
          <section className="event-description">
            <p className="eyebrow">ABOUT THIS EVENT</p>
            <h3>Be part of it.</h3>
            <p>{event.description || 'More details about this event will be shared soon.'}</p>
          </section>

          <aside className="event-facts">
            <h3>Event details</h3>
            <dl>
              <div><dt>Category</dt><dd>{event.category}</dd></div>
              <div><dt>Location</dt><dd>{event.location || 'To be announced'}</dd></div>
              <div><dt>Starts</dt><dd>{formatDateTime(event.start_at)}</dd></div>
              <div><dt>Ends</dt><dd>{formatDateTime(event.end_at)}</dd></div>
              <div><dt>Registration deadline</dt><dd>{formatDateTime(event.registration_deadline)}</dd></div>
              <div><dt>Total capacity</dt><dd>{event.capacity} seats</dd></div>
              <div><dt>Available seats</dt><dd>Verified when you enroll</dd></div>
            </dl>
            <p className="availability-note">
              Remaining seats are confirmed by EventHub when you enroll. Capacity is {event.capacity} total seats.
            </p>

            {notice && <p className="inline-alert inline-alert--success" role="status">{notice}</p>}
            {actionError && <p className="inline-alert inline-alert--error" role="alert">{actionError}</p>}

            {enrollment ? (
              <button className="button button--danger button--full" disabled={saving} onClick={handleCancel} type="button">
                {saving ? 'Please wait...' : 'Cancel enrollment'}
              </button>
            ) : (
              <button
                className="button button--primary button--full"
                disabled={saving || !registrationOpen}
                onClick={handleEnroll}
                type="button"
              >
                {saving ? 'Please wait...' : registrationOpen ? 'Enroll in this event' : 'Registration closed'}
              </button>
            )}
            <Link className="details-secondary-link" to="/dashboard/enrollments">View my enrollments</Link>
          </aside>
        </div>
      </article>
      <p className="muted-caption">Event date: {formatDate(event.start_at)}</p>
    </div>
  )
}
