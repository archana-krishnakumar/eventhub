import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import EventCard from '../components/EventCard.jsx'
import { getEvents, getMyEnrollments } from '../lib/api.js'
import { getEnrollmentEvent, getApiErrorMessage } from '../lib/format.js'

function StatCard({ label, value, detail, mark }) {
  return (
    <article className="stat-card">
      <span aria-hidden="true" className="stat-mark">{mark}</span>
      <p>{label}</p>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  )
}

export default function DashboardPage() {
  const [events, setEvents] = useState([])
  const [enrollments, setEnrollments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [asOf, setAsOf] = useState(0)

  useEffect(() => {
    let active = true

    async function loadOverview() {
      setLoading(true)
      setError('')

      try {
        const [nextEvents, myEnrollments] = await Promise.all([
          getEvents(),
          getMyEnrollments(),
        ])

        if (active) {
          setEvents(nextEvents)
          setEnrollments(myEnrollments)
          setAsOf(Date.now())
        }
      } catch (requestError) {
        if (active) setError(getApiErrorMessage(requestError))
      } finally {
        if (active) setLoading(false)
      }
    }

    loadOverview()
    return () => {
      active = false
    }
  }, [reload])

  const activeEnrollments = enrollments.filter((item) => item.status === 'Enrolled')
  const upcomingEnrollments = activeEnrollments.filter((item) => {
    const event = getEnrollmentEvent(item)
    return event?.start_at && new Date(event.start_at).getTime() > asOf
  })
  const attendedCount = enrollments.filter((item) => item.attended).length
  const upcomingEvents = events
    .filter((event) => new Date(event.start_at).getTime() > asOf)
    .slice(0, 3)

  if (loading) {
    return <div className="state-panel" role="status"><span className="loading-spinner" />Loading your dashboard...</div>
  }

  if (error) {
    return (
      <div className="state-panel state-panel--error" role="alert">
        <h2>We couldn't load your dashboard</h2>
        <p>{error}</p>
        <button className="button button--primary" onClick={() => setReload((value) => value + 1)} type="button">
          Try again
        </button>
      </div>
    )
  }

  return (
    <div className="page-stack">
      <section className="welcome-banner">
        <div>
          <p className="eyebrow">YOUR CAMPUS CONNECTION</p>
          <h2>Make room for something memorable.</h2>
          <p>Find the events, people and experiences that make campus life yours.</p>
          <Link className="button button--light" to="/dashboard/events">Explore events <span aria-hidden="true">→</span></Link>
        </div>
        <div aria-hidden="true" className="welcome-orbit">
          <span className="orbit orbit--outer" />
          <span className="orbit orbit--inner" />
          <span className="orbit-core">EH</span>
        </div>
      </section>

      <section aria-label="Your activity overview" className="stats-grid">
        <StatCard detail="Published right now" label="Events to explore" mark="01" value={events.length} />
        <StatCard detail="Across your history" label="Total enrollments" mark="02" value={enrollments.length} />
        <StatCard detail="Coming up next" label="Upcoming for you" mark="03" value={upcomingEnrollments.length} />
        <StatCard detail="Marked as attended" label="Events attended" mark="04" value={attendedCount} />
      </section>

      <section className="section-heading">
        <div>
          <p className="eyebrow">FIND YOUR NEXT MOMENT</p>
          <h2>Coming up on campus</h2>
        </div>
        <Link className="quiet-link" to="/dashboard/events">See all events <span aria-hidden="true">→</span></Link>
      </section>

      {upcomingEvents.length > 0 ? (
        <div className="event-grid">
          {upcomingEvents.map((event) => <EventCard event={event} key={event.id} />)}
        </div>
      ) : (
        <div className="empty-panel">
          <span aria-hidden="true" className="empty-mark">✦</span>
          <h3>No upcoming events yet</h3>
          <p>Check back soon or browse all published events.</p>
          <Link className="quiet-link" to="/dashboard/events">Browse events <span aria-hidden="true">→</span></Link>
        </div>
      )}
    </div>
  )
}
