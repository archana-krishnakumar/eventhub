import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  cancelAdminEvent,
  deleteAdminEvent,
  getAdminEventById,
  publishAdminEvent,
} from '../lib/api.js'
import { formatDateTime, getApiErrorMessage } from '../lib/format.js'

const knownStatuses = ['draft', 'published', 'cancelled', 'completed']

function displayValue(value) {
  return typeof value === 'string' && value.trim() ? value : 'Not provided'
}

function displayCount(value) {
  return Number.isFinite(value) ? value.toLocaleString() : '—'
}

function normalizeStatus(status) {
  return typeof status === 'string' ? status.trim().toLowerCase() : ''
}

function EventValue({ label, value, className = '' }) {
  return (
    <div className={`admin-student-detail-value${className ? ` ${className}` : ''}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function EventDate({ value }) {
  if (!value) return 'Not provided'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'

  return <time dateTime={value}>{formatDateTime(value)}</time>
}

function EventStatus({ status }) {
  const normalizedStatus = normalizeStatus(status)
  const statusClass = knownStatuses.includes(normalizedStatus)
    ? normalizedStatus
    : 'unknown'

  return (
    <span className={`admin-event-status admin-event-status--${statusClass}`}>
      <span aria-hidden="true" />
      {displayValue(status)}
    </span>
  )
}

export default function AdminEventDetailsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [event, setEvent] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notFound, setNotFound] = useState(false)
  const [reload, setReload] = useState(0)
  const [actionInProgress, setActionInProgress] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')
  const actionInFlightRef = useRef(false)

  useEffect(() => {
    let active = true

    async function loadEvent() {
      setLoading(true)
      setLoadError('')
      setNotFound(false)
      setEvent(null)

      try {
        const result = await getAdminEventById(id)
        if (!result || typeof result !== 'object') {
          throw new Error('The server returned an invalid event.')
        }
        if (active) setEvent(result)
      } catch (requestError) {
        if (active) {
          setLoadError(getApiErrorMessage(requestError))
          setNotFound(requestError?.response?.status === 404)
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadEvent()
    return () => {
      active = false
    }
  }, [id, reload])

  async function updateEventStatus(action, nextStatus, request) {
    if (!event || actionInFlightRef.current) return

    actionInFlightRef.current = true
    setActionInProgress(action)
    setActionError('')
    setActionSuccess('')

    try {
      const updatedEvent = await request(event.id)
      if (
        !updatedEvent ||
        typeof updatedEvent !== 'object' ||
        normalizeStatus(updatedEvent.status) !== nextStatus.toLowerCase()
      ) {
        throw new Error('The server did not confirm the event status change.')
      }

      setEvent((currentEvent) =>
        currentEvent ? { ...currentEvent, ...updatedEvent } : updatedEvent,
      )
      setActionSuccess(`Event ${action === 'publish' ? 'published' : 'cancelled'} successfully.`)
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
      setReload((value) => value + 1)
    } finally {
      actionInFlightRef.current = false
      setActionInProgress('')
    }
  }

  function handlePublish() {
    return updateEventStatus('publish', 'Published', publishAdminEvent)
  }

  function handleCancel() {
    if (!event || actionInFlightRef.current) return
    if (!window.confirm(`Cancel "${event.title}"? This will stop registration for the event.`)) {
      return
    }

    return updateEventStatus('cancel', 'Cancelled', cancelAdminEvent)
  }

  async function handleDelete() {
    if (!event || actionInFlightRef.current) return
    if (
      !window.confirm(
        `Delete "${event.title}"? If it has enrollment history, the event will be cancelled or preserved instead, and that history will remain.`,
      )
    ) {
      return
    }

    actionInFlightRef.current = true
    setActionInProgress('delete')
    setActionError('')
    setActionSuccess('')

    try {
      const result = await deleteAdminEvent(event.id)
      if (result.action === 'deleted') {
        navigate('/admin/events', {
          replace: true,
          state: { eventDeletionMessage: result.message },
        })
        return
      }

      setActionSuccess(
        result.action === 'cancelled'
          ? 'The event was not deleted. It was cancelled because enrollment history exists, and that history was preserved.'
          : 'The event was not deleted. The completed event and its enrollment history were preserved.',
      )
      setReload((value) => value + 1)
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError))
      setReload((value) => value + 1)
    } finally {
      actionInFlightRef.current = false
      setActionInProgress('')
    }
  }

  return (
    <main className="admin-event-details-page">
      <div className="admin-event-details-content">
        <Link className="admin-student-back-link" to="/admin/events">
          <span aria-hidden="true">←</span> Back to Events
        </Link>

        {loading ? (
          <div className="admin-event-state" role="status">
            <span className="loading-spinner" />
            Loading event details...
          </div>
        ) : loadError ? (
          <section className="admin-event-state admin-event-state--error" role="alert">
            <h2>{notFound ? 'Event not found' : "Event details couldn't be loaded"}</h2>
            <p>{loadError}</p>
            {!notFound && (
              <button
                className="button button--primary"
                onClick={() => setReload((value) => value + 1)}
                type="button"
              >
                Try again
              </button>
            )}
          </section>
        ) : event ? (
          <>
            <header className="admin-students-heading admin-student-detail-heading admin-event-detail-heading">
              <div>
                <p className="admin-dashboard-eyebrow">EVENT DETAILS</p>
                <h2>{displayValue(event.title)}</h2>
                <p>{displayValue(event.category)}</p>
              </div>
              <div className="admin-event-detail-actions">
                {normalizeStatus(event.status) === 'draft' && (
                  <button
                    className="button button--primary"
                    disabled={Boolean(actionInProgress)}
                    onClick={handlePublish}
                    type="button"
                  >
                    {actionInProgress === 'publish' ? 'Publishing...' : 'Publish'}
                  </button>
                )}
                {['draft', 'published'].includes(normalizeStatus(event.status)) && (
                  <button
                    className="button button--secondary"
                    disabled={Boolean(actionInProgress)}
                    onClick={handleCancel}
                    type="button"
                  >
                    {actionInProgress === 'cancel' ? 'Cancelling...' : 'Cancel'}
                  </button>
                )}
                <button
                  className="button button--danger"
                  disabled={Boolean(actionInProgress)}
                  onClick={handleDelete}
                  type="button"
                >
                  {actionInProgress === 'delete' ? 'Processing...' : 'Delete'}
                </button>
                <button
                  className="button button--secondary"
                  disabled={Boolean(actionInProgress)}
                  onClick={() => navigate('/admin/events', {
                    state: { editEventId: event.id },
                  })}
                  type="button"
                >
                  Edit Event
                </button>
              </div>
            </header>

            {actionInProgress && (
              <p className="admin-event-action-loading" role="status">
                {actionInProgress === 'publish'
                  ? 'Publishing event...'
                  : actionInProgress === 'cancel'
                    ? 'Cancelling event...'
                    : 'Processing safe delete...'}
              </p>
            )}
            {actionSuccess && (
              <p className="admin-event-feedback admin-event-feedback--success" role="status">
                {actionSuccess}
              </p>
            )}
            {actionError && (
              <p className="admin-event-feedback admin-event-feedback--error" role="alert">
                {actionError}
              </p>
            )}

            <section aria-labelledby="admin-event-information-title" className="admin-detail-card">
              <div className="admin-detail-section-heading">
                <div>
                  <h3 id="admin-event-information-title">Event information</h3>
                  <p>Schedule, registration and capacity details.</p>
                </div>
              </div>
              <dl className="admin-detail-values">
                <EventValue label="Title" value={displayValue(event.title)} />
                <EventValue label="Category" value={displayValue(event.category)} />
                <EventValue
                  className="admin-event-detail-description"
                  label="Description"
                  value={displayValue(event.description)}
                />
                <EventValue label="Location" value={displayValue(event.location)} />
                <EventValue label="Status" value={<EventStatus status={event.status} />} />
                <EventValue label="Capacity" value={displayCount(event.capacity)} />
                <EventValue label="Starts" value={<EventDate value={event.start_at} />} />
                <EventValue label="Ends" value={<EventDate value={event.end_at} />} />
                <EventValue
                  label="Registration deadline"
                  value={<EventDate value={event.registration_deadline} />}
                />
                <EventValue
                  label="Enrollment count"
                  value={displayCount(event.enrollmentCount)}
                />
                <EventValue
                  label="Available capacity"
                  value={displayCount(event.availableCapacity)}
                />
              </dl>
            </section>
          </>
        ) : null}
      </div>
    </main>
  )
}
