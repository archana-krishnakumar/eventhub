import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  createAdminEvent,
  getAdminEventById,
  getAdminEvents,
  updateAdminEvent,
} from '../lib/api.js'
import { formatDateTime, getApiErrorMessage } from '../lib/format.js'

const PAGE_SIZE = 10
const MAX_CAPACITY = 2147483647
const statusOptions = [
  { label: 'All', value: '' },
  { label: 'Draft', value: 'Draft' },
  { label: 'Published', value: 'Published' },
  { label: 'Cancelled', value: 'Cancelled' },
  { label: 'Completed', value: 'Completed' },
]
const creationStatusOptions = ['Draft', 'Published']
const initialEventDraft = {
  title: '',
  category: '',
  description: '',
  location: '',
  capacity: '',
  start_at: '',
  end_at: '',
  registration_deadline: '',
  status: 'Draft',
}

function toLocalDateTimeInput(value) {
  if (!value) return ''

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  const pad = (part) => String(part).padStart(2, '0')
  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`,
  ].join('T')
}

function eventToDraft(event) {
  return {
    title: event.title ?? '',
    category: event.category ?? '',
    description: event.description ?? '',
    location: event.location ?? '',
    capacity: String(event.capacity ?? ''),
    start_at: toLocalDateTimeInput(event.start_at),
    end_at: toLocalDateTimeInput(event.end_at),
    registration_deadline: toLocalDateTimeInput(event.registration_deadline),
    status: event.status ?? 'Draft',
  }
}

function validateEventDraft(draft, editingEvent) {
  const errors = {}
  const title = draft.title.trim()
  const category = draft.category.trim()
  const location = draft.location.trim()
  const capacity = Number(draft.capacity)
  const start = new Date(draft.start_at)
  const end = new Date(draft.end_at)
  const deadline = new Date(draft.registration_deadline)

  if (!title) {
    errors.title = 'Title is required.'
  } else if (title.length > 200) {
    errors.title = 'Title must be 200 characters or fewer.'
  }

  if (!category) {
    errors.category = 'Category is required.'
  } else if (category.length > 100) {
    errors.category = 'Category must be 100 characters or fewer.'
  }

  if (location.length > 255) {
    errors.location = 'Location must be 255 characters or fewer.'
  }

  if (!draft.capacity.trim()) {
    errors.capacity = 'Capacity is required.'
  } else if (
    !Number.isSafeInteger(capacity)
    || capacity <= 0
    || capacity > MAX_CAPACITY
  ) {
    errors.capacity = `Enter a positive whole number up to ${MAX_CAPACITY.toLocaleString()}.`
  } else if (
    Number.isFinite(editingEvent?.enrollmentCount)
    && capacity < editingEvent.enrollmentCount
  ) {
    errors.capacity =
      `Capacity cannot be below the ${editingEvent.enrollmentCount} current enrolled students.`
  }

  if (!draft.start_at || Number.isNaN(start.getTime())) {
    errors.start_at = 'Start date and time are required.'
  }
  if (!draft.end_at || Number.isNaN(end.getTime())) {
    errors.end_at = 'End date and time are required.'
  } else if (!Number.isNaN(start.getTime()) && end <= start) {
    errors.end_at = 'End time must be after the start time.'
  }
  if (!draft.registration_deadline || Number.isNaN(deadline.getTime())) {
    errors.registration_deadline = 'Registration deadline is required.'
  } else if (
    !Number.isNaN(start.getTime())
    && deadline > start
  ) {
    errors.registration_deadline =
      'Registration deadline must be at or before the event start time.'
  }

  if (!editingEvent && !creationStatusOptions.includes(draft.status)) {
    errors.status = 'Choose Draft or Published.'
  }

  return errors
}

function FormField({ id, label, error, children, className = '' }) {
  return (
    <label
      className={`admin-event-form-field${className ? ` ${className}` : ''}`}
      htmlFor={id}
    >
      <span>{label}</span>
      {children}
      {error && (
        <small className="admin-event-field-error" id={`${id}-error`}>
          {error}
        </small>
      )}
    </label>
  )
}

function EventDate({ value }) {
  if (!value) return <span>Not provided</span>

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return <span>Date unavailable</span>

  return <time dateTime={value}>{formatDateTime(value)}</time>
}

function EventStatus({ status }) {
  const normalizedStatus =
    typeof status === 'string' ? status.trim().toLowerCase() : ''
  const label = status || 'Unknown'
  const statusClass = ['draft', 'published', 'cancelled', 'completed'].includes(
    normalizedStatus,
  )
    ? normalizedStatus
    : 'unknown'

  return (
    <span className={`admin-event-status admin-event-status--${statusClass}`}>
      <span aria-hidden="true" />
      {label}
    </span>
  )
}

function displayCount(value) {
  return Number.isFinite(value) ? value.toLocaleString() : '—'
}

export default function AdminEventsPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [searchInput, setSearchInput] = useState('')
  const [categoryInput, setCategoryInput] = useState('')
  const [statusInput, setStatusInput] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState(null)
  const [eventDraft, setEventDraft] = useState(initialEventDraft)
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [loadingEditId, setLoadingEditId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState(() => {
    const message = location.state?.eventDeletionMessage
    return typeof message === 'string' ? message : ''
  })
  const dialogRef = useRef(null)
  const submitInFlightRef = useRef(false)
  const editLoadInFlightRef = useRef(false)

  useEffect(() => {
    let active = true

    async function loadEvents() {
      setLoading(true)
      setError('')

      try {
        const response = await getAdminEvents({
          search,
          category,
          status,
          page,
          limit: PAGE_SIZE,
        })
        if (active) setResult(response)
      } catch (requestError) {
        if (active) setError(getApiErrorMessage(requestError))
      } finally {
        if (active) setLoading(false)
      }
    }

    loadEvents()
    return () => {
      active = false
    }
  }, [search, category, status, page, reload])

  useEffect(() => {
    const dialog = dialogRef.current
    if (formOpen && dialog && !dialog.open) {
      dialog.showModal()
    } else if (!formOpen && dialog?.open) {
      dialog.close()
    }
  }, [formOpen])

  function openCreateForm() {
    setEditingEvent(null)
    setEventDraft(initialEventDraft)
    setFieldErrors({})
    setFormError('')
    setActionError('')
    setActionSuccess('')
    setFormOpen(true)
  }

  const openEditForm = useCallback(async (event) => {
    if (editLoadInFlightRef.current || submitInFlightRef.current) return

    editLoadInFlightRef.current = true
    try {
      const fullEvent = await getAdminEventById(event.id)
      setActionError('')
      setActionSuccess('')
      setEditingEvent(fullEvent)
      setEventDraft(eventToDraft(fullEvent))
      setFieldErrors({})
      setFormError('')
      setFormOpen(true)
    } catch (requestError) {
      setActionError(`Unable to load event for editing: ${getApiErrorMessage(requestError)}`)
    } finally {
      editLoadInFlightRef.current = false
      setLoadingEditId(null)
    }
  }, [])

  useEffect(() => {
    const eventId = location.state?.editEventId
    if (typeof eventId !== 'string' || !eventId) return

    let active = true

    async function loadRequestedEdit() {
      try {
        const fullEvent = await getAdminEventById(eventId)
        if (active) {
          setActionError('')
          setActionSuccess('')
          setEditingEvent(fullEvent)
          setEventDraft(eventToDraft(fullEvent))
          setFieldErrors({})
          setFormError('')
          setFormOpen(true)
        }
      } catch (requestError) {
        if (active) {
          setActionError(
            `Unable to load event for editing: ${getApiErrorMessage(requestError)}`,
          )
        }
      } finally {
        if (active) {
          navigate(location.pathname, { replace: true, state: null })
        }
      }
    }

    loadRequestedEdit()
    return () => {
      active = false
    }
  }, [location.key, location.pathname, location.state, navigate])

  useEffect(() => {
    const message = location.state?.eventDeletionMessage
    if (typeof message !== 'string' || !message) return

    navigate(location.pathname, { replace: true, state: null })
  }, [location.key, location.pathname, location.state, navigate])

  function closeEventForm() {
    if (submitInFlightRef.current) return
    setFormOpen(false)
    setFormError('')
  }

  function updateEventField(event) {
    const { name, value } = event.target
    setEventDraft((current) => ({ ...current, [name]: value }))
    setFieldErrors((current) => {
      const next = { ...current }
      delete next[name]
      return next
    })
    setFormError('')
  }

  function focusEventInList(event) {
    const nextSearch = event.title ?? ''
    const nextCategory = event.category ?? ''
    const nextStatus = event.status ?? ''
    setSearchInput(nextSearch)
    setCategoryInput(nextCategory)
    setStatusInput(nextStatus)
    setSearch(nextSearch)
    setCategory(nextCategory)
    setStatus(nextStatus)
    setPage(1)
    setReload((value) => value + 1)
  }

  async function saveEvent(event) {
    event.preventDefault()
    if (submitInFlightRef.current) return

    const errors = validateEventDraft(eventDraft, editingEvent)
    setFieldErrors(errors)
    setFormError('')
    if (Object.keys(errors).length > 0) return

    const payload = {
      title: eventDraft.title.trim(),
      category: eventDraft.category.trim(),
      description: eventDraft.description.trim() || null,
      location: eventDraft.location.trim() || null,
      capacity: Number(eventDraft.capacity),
      start_at: new Date(eventDraft.start_at).toISOString(),
      end_at: new Date(eventDraft.end_at).toISOString(),
      registration_deadline: new Date(eventDraft.registration_deadline).toISOString(),
    }
    if (!editingEvent) payload.status = eventDraft.status

    submitInFlightRef.current = true
    setSubmitting(true)
    setActionError('')
    setActionSuccess('')
    try {
      const savedEvent = editingEvent
        ? await updateAdminEvent(editingEvent.id, payload)
        : await createAdminEvent(payload)
      const eventTitle = savedEvent.title || payload.title
      setActionSuccess(
        editingEvent
          ? `"${eventTitle}" was updated.`
          : `"${eventTitle}" was created.`,
      )
      setFormOpen(false)
      focusEventInList({
        ...savedEvent,
        title: eventTitle,
        category: savedEvent.category || payload.category,
        status: savedEvent.status || payload.status || editingEvent?.status,
      })
    } catch (requestError) {
      setFormError(getApiErrorMessage(requestError))
    } finally {
      submitInFlightRef.current = false
      setSubmitting(false)
    }
  }

  function applyFilters(event) {
    event.preventDefault()
    setSearch(searchInput.trim())
    setCategory(categoryInput.trim())
    setStatus(statusInput)
    setPage(1)
  }

  function clearFilters() {
    setSearchInput('')
    setCategoryInput('')
    setStatusInput('')
    setSearch('')
    setCategory('')
    setStatus('')
    setPage(1)
  }

  const hasFilters = Boolean(
    searchInput.trim() || categoryInput.trim() || statusInput,
  )
  const events = result?.events ?? []

  return (
    <main className="admin-events-page">
      <div className="admin-events-content">
        <header className="admin-events-heading">
          <div>
            <p className="admin-dashboard-eyebrow">CAMPUS PROGRAMMING</p>
            <h2>Events</h2>
            <p>Search events and review their schedules and enrollment capacity.</p>
          </div>
          <div className="admin-events-heading-actions">
            {result && !loading && !error && (
              <div className="admin-events-total" aria-live="polite">
                <strong>{result.total.toLocaleString()}</strong>
                <span>events found</span>
              </div>
            )}
            <button
              className="button button--primary admin-event-create-button"
              disabled={Boolean(location.state?.editEventId)}
              onClick={openCreateForm}
              type="button"
            >
              <span aria-hidden="true">+</span> Create Event
            </button>
          </div>
        </header>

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

        <form className="admin-event-filters" onSubmit={applyFilters}>
          <label className="admin-event-search">
            <span aria-hidden="true">⌕</span>
            <span className="visually-hidden">Search events</span>
            <input
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search event title or description"
              type="search"
              value={searchInput}
            />
          </label>
          <label className="admin-event-filter-field">
            <span>Status</span>
            <select
              onChange={(event) => setStatusInput(event.target.value)}
              value={statusInput}
            >
              {statusOptions.map((option) => (
                <option key={option.value || 'all'} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-event-filter-field">
            <span>Category</span>
            <input
              onChange={(event) => setCategoryInput(event.target.value)}
              placeholder="Any category"
              type="text"
              value={categoryInput}
            />
          </label>
          <div className="admin-event-filter-actions">
            <button className="button button--primary" type="submit">
              Apply filters
            </button>
            {hasFilters && (
              <button
                className="admin-student-clear-button"
                onClick={clearFilters}
                type="button"
              >
                Clear
              </button>
            )}
          </div>
        </form>

        <section aria-label="Event results" className="admin-event-results">
          {loading ? (
            <div className="admin-event-state" role="status">
              <span className="loading-spinner" />
              Loading events...
            </div>
          ) : error ? (
            <div className="admin-event-state admin-event-state--error" role="alert">
              <h3>Events couldn't be loaded</h3>
              <p>{error}</p>
              <button
                className="button button--primary"
                onClick={() => setReload((value) => value + 1)}
                type="button"
              >
                Try again
              </button>
            </div>
          ) : events.length === 0 ? (
            <div className="admin-event-state admin-event-state--empty">
              <span aria-hidden="true" className="admin-event-empty-mark">EV</span>
              <h3>{hasFilters ? 'No matching events' : 'No events yet'}</h3>
              <p>
                {hasFilters
                  ? 'Try adjusting your search or filters to find an event.'
                  : 'Events will appear here when they are available.'}
              </p>
              {hasFilters && (
                <button
                  className="admin-student-clear-button"
                  onClick={clearFilters}
                  type="button"
                >
                  Clear search and filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="admin-event-table-scroll" tabIndex={0}>
                <table className="admin-event-table">
                  <caption className="visually-hidden">
                    Events, schedule, registration deadline and enrollment capacity
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Event</th>
                      <th scope="col">Status</th>
                      <th scope="col">Starts</th>
                      <th scope="col">Registration deadline</th>
                      <th scope="col">Enrolled</th>
                      <th scope="col">Available capacity</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.map((event) => (
                      <tr key={event.id}>
                        <td>
                          <div className="admin-event-name">
                            <strong>{event.title || 'Untitled event'}</strong>
                            <span>{event.category || 'Category not provided'}</span>
                          </div>
                        </td>
                        <td><EventStatus status={event.status} /></td>
                        <td><EventDate value={event.start_at} /></td>
                        <td><EventDate value={event.registration_deadline} /></td>
                        <td className="admin-event-number">
                          {displayCount(event.enrollmentCount)}
                        </td>
                        <td className="admin-event-number">
                          {displayCount(event.availableCapacity)}
                        </td>
                        <td>
                          <div className="admin-event-row-actions">
                            <Link
                              aria-label={`View ${event.title || 'event'} details`}
                              className="admin-event-details-link"
                              to={`/admin/events/${encodeURIComponent(event.id)}`}
                            >
                              Details
                            </Link>
                            <button
                              aria-label={`Edit ${event.title || 'event'}`}
                              className="admin-event-edit-button"
                              disabled={
                                loadingEditId !== null
                                || Boolean(location.state?.editEventId)
                              }
                              onClick={() => {
                                if (editLoadInFlightRef.current || submitInFlightRef.current) {
                                  return
                                }
                                setLoadingEditId(event.id)
                                void openEditForm(event)
                              }}
                              type="button"
                            >
                              {loadingEditId === event.id ? 'Loading...' : 'Edit'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <nav aria-label="Event pagination" className="admin-event-pagination">
                <p>
                  Showing {result.count} of {result.total} events
                </p>
                <div>
                  <button
                    className="button button--outline"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((value) => value - 1)}
                    type="button"
                  >
                    Previous
                  </button>
                  <span>
                    Page {result.page} of {result.totalPages}
                  </span>
                  <button
                    className="button button--outline"
                    disabled={page >= result.totalPages || loading}
                    onClick={() => setPage((value) => value + 1)}
                    type="button"
                  >
                    Next
                  </button>
                </div>
              </nav>
            </>
          )}
        </section>
      </div>

      <dialog
        aria-describedby="admin-event-form-description"
        aria-labelledby="admin-event-form-title"
        className="admin-event-dialog"
        onCancel={(event) => {
          event.preventDefault()
          closeEventForm()
        }}
        onClose={() => setFormOpen(false)}
        ref={dialogRef}
      >
        <div className="admin-event-dialog-content">
          <header className="admin-event-dialog-heading">
            <div>
              <p className="admin-dashboard-eyebrow">CAMPUS PROGRAMMING</p>
              <h2 id="admin-event-form-title">
                {editingEvent ? 'Edit event' : 'Create event'}
              </h2>
              <p id="admin-event-form-description">
                {editingEvent
                  ? 'Update the event details. Status changes are not available here.'
                  : 'Add the event details and choose whether it starts as a draft or published.'}
              </p>
            </div>
            <button
              aria-label="Close event form"
              className="admin-invite-close-button"
              disabled={submitting}
              onClick={closeEventForm}
              type="button"
            >
              ×
            </button>
          </header>

          <form className="admin-event-form" noValidate onSubmit={saveEvent}>
            {Object.keys(fieldErrors).length > 0 && (
              <p className="admin-event-feedback admin-event-feedback--error" role="alert">
                Please correct the highlighted fields.
              </p>
            )}
            {formError && (
              <p className="admin-event-feedback admin-event-feedback--error" role="alert">
                {formError}
              </p>
            )}

            <div className="admin-event-form-fields">
              <FormField
                error={fieldErrors.title}
                id="admin-event-title"
                label="Title *"
              >
                <input
                  aria-describedby={fieldErrors.title ? 'admin-event-title-error' : undefined}
                  aria-invalid={Boolean(fieldErrors.title)}
                  autoFocus
                  disabled={submitting}
                  id="admin-event-title"
                  maxLength={200}
                  name="title"
                  onChange={updateEventField}
                  required
                  type="text"
                  value={eventDraft.title}
                />
              </FormField>
              <FormField
                error={fieldErrors.category}
                id="admin-event-category"
                label="Category *"
              >
                <input
                  aria-describedby={fieldErrors.category ? 'admin-event-category-error' : undefined}
                  aria-invalid={Boolean(fieldErrors.category)}
                  disabled={submitting}
                  id="admin-event-category"
                  maxLength={100}
                  name="category"
                  onChange={updateEventField}
                  required
                  type="text"
                  value={eventDraft.category}
                />
              </FormField>
              <FormField
                className="admin-event-form-field--full"
                error={fieldErrors.description}
                id="admin-event-description"
                label="Description (optional)"
              >
                <textarea
                  aria-describedby={
                    fieldErrors.description ? 'admin-event-description-error' : undefined
                  }
                  aria-invalid={Boolean(fieldErrors.description)}
                  disabled={submitting}
                  id="admin-event-description"
                  name="description"
                  onChange={updateEventField}
                  rows={4}
                  value={eventDraft.description}
                />
              </FormField>
              <FormField
                error={fieldErrors.location}
                id="admin-event-location"
                label="Location (optional)"
              >
                <input
                  aria-describedby={
                    fieldErrors.location ? 'admin-event-location-error' : undefined
                  }
                  aria-invalid={Boolean(fieldErrors.location)}
                  disabled={submitting}
                  id="admin-event-location"
                  maxLength={255}
                  name="location"
                  onChange={updateEventField}
                  type="text"
                  value={eventDraft.location}
                />
              </FormField>
              <FormField
                error={fieldErrors.capacity}
                id="admin-event-capacity"
                label="Capacity *"
              >
                <input
                  aria-describedby={
                    fieldErrors.capacity ? 'admin-event-capacity-error' : undefined
                  }
                  aria-invalid={Boolean(fieldErrors.capacity)}
                  disabled={submitting}
                  id="admin-event-capacity"
                  max={MAX_CAPACITY}
                  min="1"
                  name="capacity"
                  onChange={updateEventField}
                  required
                  step="1"
                  type="number"
                  value={eventDraft.capacity}
                />
              </FormField>
              <FormField
                error={fieldErrors.start_at}
                id="admin-event-start"
                label="Start date and time *"
              >
                <input
                  aria-describedby={
                    fieldErrors.start_at ? 'admin-event-start-error' : undefined
                  }
                  aria-invalid={Boolean(fieldErrors.start_at)}
                  disabled={submitting}
                  id="admin-event-start"
                  name="start_at"
                  onChange={updateEventField}
                  required
                  step="1"
                  type="datetime-local"
                  value={eventDraft.start_at}
                />
              </FormField>
              <FormField
                error={fieldErrors.end_at}
                id="admin-event-end"
                label="End date and time *"
              >
                <input
                  aria-describedby={fieldErrors.end_at ? 'admin-event-end-error' : undefined}
                  aria-invalid={Boolean(fieldErrors.end_at)}
                  disabled={submitting}
                  id="admin-event-end"
                  name="end_at"
                  onChange={updateEventField}
                  required
                  step="1"
                  type="datetime-local"
                  value={eventDraft.end_at}
                />
              </FormField>
              <FormField
                error={fieldErrors.registration_deadline}
                id="admin-event-deadline"
                label="Registration deadline *"
              >
                <input
                  aria-describedby={
                    fieldErrors.registration_deadline
                      ? 'admin-event-deadline-error'
                      : undefined
                  }
                  aria-invalid={Boolean(fieldErrors.registration_deadline)}
                  disabled={submitting}
                  id="admin-event-deadline"
                  name="registration_deadline"
                  onChange={updateEventField}
                  required
                  step="1"
                  type="datetime-local"
                  value={eventDraft.registration_deadline}
                />
              </FormField>
              <FormField
                error={fieldErrors.status}
                id="admin-event-status-field"
                label="Status *"
              >
                <select
                  aria-describedby={editingEvent
                    ? 'admin-event-status-help'
                    : fieldErrors.status
                      ? 'admin-event-status-field-error'
                      : undefined}
                  aria-invalid={Boolean(fieldErrors.status)}
                  disabled={Boolean(editingEvent) || submitting}
                  id="admin-event-status-field"
                  name="status"
                  onChange={updateEventField}
                  required
                  value={eventDraft.status}
                >
                  {(editingEvent
                    ? [editingEvent.status]
                    : creationStatusOptions
                  ).map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
                {editingEvent && (
                  <small className="admin-event-field-hint" id="admin-event-status-help">
                    Status is preserved while editing event details.
                  </small>
                )}
              </FormField>
            </div>

            <div className="admin-event-form-actions">
              <button
                className="button button--outline"
                disabled={submitting}
                onClick={closeEventForm}
                type="button"
              >
                Cancel
              </button>
              <button
                className="button button--primary"
                disabled={submitting}
                type="submit"
              >
                {submitting
                  ? editingEvent ? 'Saving changes...' : 'Creating event...'
                  : editingEvent ? 'Save changes' : 'Create event'}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </main>
  )
}
