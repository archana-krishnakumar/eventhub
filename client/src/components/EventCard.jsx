import { Link } from 'react-router-dom'
import { formatDateTime } from '../lib/format.js'

export default function EventCard({ event }) {
  return (
    <article className="event-card">
      <div className="event-card-accent">
        <span className="category-pill">{event.category}</span>
        <span className="event-card-date">{formatDateTime(event.start_at)}</span>
      </div>
      <div className="event-card-body">
        <h3>{event.title}</h3>
        <p className="event-card-description">
          {event.description || 'Join your campus community for this upcoming event.'}
        </p>
        <div className="event-card-meta">
          <span>{event.location || 'Location to be announced'}</span>
          <span>{event.capacity} total seats</span>
        </div>
        <Link className="event-card-link" to={`/dashboard/events/${event.id}`}>
          View event <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  )
}
