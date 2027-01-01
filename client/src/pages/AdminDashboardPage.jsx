import { useEffect, useState } from 'react'
import { getDashboardStats } from '../lib/api.js'
import { formatDate, getApiErrorMessage } from '../lib/format.js'

let dashboardStatsRequest = null

function getDashboardStatsOnce() {
  if (!dashboardStatsRequest) {
    dashboardStatsRequest = getDashboardStats().finally(() => {
      dashboardStatsRequest = null
    })
  }

  return dashboardStatsRequest
}

function formatEventTime(value) {
  if (!value) return 'Time not provided'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Time unavailable'

  return new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(date)
}

function StatCard({ label, value, detail, mark, tone }) {
  return (
    <article className={`admin-stat-card admin-stat-card--${tone}`}>
      <span aria-hidden="true" className="admin-stat-card__mark">{mark}</span>
      <p className="admin-stat-card__label">{label}</p>
      <strong className="admin-stat-card__value">
        {new Intl.NumberFormat().format(value)}
      </strong>
      <small className="admin-stat-card__detail">{detail}</small>
    </article>
  )
}

export default function AdminDashboardPage() {
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true

    async function loadDashboard() {
      setLoading(true)
      setError('')

      try {
        const result = await getDashboardStatsOnce()
        if (active) setDashboard(result)
      } catch (requestError) {
        if (active) setError(getApiErrorMessage(requestError))
      } finally {
        if (active) setLoading(false)
      }
    }

    loadDashboard()
    return () => {
      active = false
    }
  }, [reload])

  if (loading) {
    return (
      <main className="admin-dashboard-page">
        <div className="admin-dashboard-state" role="status">
          <span className="loading-spinner" />
          Loading dashboard statistics...
        </div>
      </main>
    )
  }

  if (error) {
    return (
      <main className="admin-dashboard-page">
        <div className="admin-dashboard-state admin-dashboard-state--error" role="alert">
          <h2>Dashboard data is unavailable</h2>
          <p>{error}</p>
          <button
            className="button button--primary"
            onClick={() => setReload((value) => value + 1)}
            type="button"
          >
            Try again
          </button>
        </div>
      </main>
    )
  }

  const { stats, upcomingEventsList } = dashboard
  const statisticCards = [
    {
      label: 'Total Students',
      value: stats.totalStudents,
      detail: 'Student accounts',
      mark: 'ST',
      tone: 'violet',
    },
    {
      label: 'Total Events',
      value: stats.totalEvents,
      detail: 'All event records',
      mark: 'EV',
      tone: 'blue',
    },
    {
      label: 'Upcoming Events',
      value: stats.upcomingEvents,
      detail: 'Published events ahead',
      mark: 'UP',
      tone: 'teal',
    },
    {
      label: 'Enrollments This Week',
      value: stats.enrollmentsThisWeek,
      detail: 'Records created this UTC week',
      mark: 'WK',
      tone: 'amber',
    },
  ]
  const upcomingEvents = upcomingEventsList.slice(0, 5)

  return (
    <main className="admin-dashboard-page">
      <div className="admin-dashboard-content">
        <header className="admin-dashboard-header">
          <div>
            <p className="admin-dashboard-eyebrow">EVENTHUB ADMINISTRATION</p>
            <h1>Dashboard overview</h1>
            <p className="admin-dashboard-subtitle">
              A clear view of campus activity and the events coming up next.
            </p>
          </div>
          <span className="admin-dashboard-header-mark" aria-hidden="true">EH</span>
        </header>

        <section aria-label="EventHub statistics" className="admin-stats-grid">
          {statisticCards.map((card) => (
            <StatCard key={card.label} {...card} />
          ))}
        </section>

        <section aria-labelledby="admin-upcoming-title" className="admin-upcoming-panel">
          <div className="admin-upcoming-heading">
            <div>
              <p className="admin-dashboard-eyebrow">WHAT'S NEXT</p>
              <h2 id="admin-upcoming-title">Upcoming events</h2>
            </div>
            <span className="admin-upcoming-caption">Next five on the calendar</span>
          </div>

          {upcomingEvents.length > 0 ? (
            <ul className="admin-upcoming-list">
              {upcomingEvents.map((event, index) => {
                const location =
                  typeof event.location === 'string' ? event.location.trim() : ''
                const status =
                  typeof event.status === 'string' ? event.status.trim() : ''

                return (
                  <li
                    className="admin-upcoming-event"
                    key={event.id ?? `${event.start_at ?? 'event'}-${index}`}
                  >
                    <div className="admin-event-schedule">
                      {event.start_at ? (
                        <time dateTime={event.start_at}>
                          <span>{formatDate(event.start_at)}</span>
                          <span>{formatEventTime(event.start_at)}</span>
                        </time>
                      ) : (
                        <span className="admin-event-muted">Schedule not provided</span>
                      )}
                    </div>
                    <div className="admin-event-details">
                      <h3>{event.title || 'Untitled event'}</h3>
                      {event.category && (
                        <p className="admin-event-category">{event.category}</p>
                      )}
                    </div>
                    <p className="admin-event-location">
                      <span aria-hidden="true">Location</span>
                      {location || 'To be announced'}
                    </p>
                    {status && (
                      <span className="admin-event-status">{status}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="admin-upcoming-empty">
              <span aria-hidden="true" className="admin-upcoming-empty-mark">—</span>
              <h3>No upcoming events</h3>
              <p>Published events will appear here when they are scheduled.</p>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
