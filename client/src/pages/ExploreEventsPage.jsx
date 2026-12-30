import { useEffect, useMemo, useState } from 'react'
import EventCard from '../components/EventCard.jsx'
import { getEvents } from '../lib/api.js'
import { getApiErrorMessage } from '../lib/format.js'

const pageSize = 6

export default function ExploreEventsPage() {
  const [events, setEvents] = useState([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true

    async function loadEvents() {
      setLoading(true)
      setError('')
      try {
        const publishedEvents = await getEvents()
        if (active) setEvents(publishedEvents)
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
  }, [reload])

  const categories = useMemo(
    () => [...new Set(events.map((event) => event.category).filter(Boolean))].sort(),
    [events],
  )
  const filteredEvents = useMemo(() => {
    const query = search.trim().toLowerCase()
    return events.filter((event) => {
      const matchesCategory = !category || event.category === category
      const searchableText = [
        event.title,
        event.description,
        event.location,
        event.category,
      ].filter(Boolean).join(' ').toLowerCase()
      return matchesCategory && (!query || searchableText.includes(query))
    })
  }, [category, events, search])
  const pageCount = Math.ceil(filteredEvents.length / pageSize)
  const visibleEvents = filteredEvents.slice((page - 1) * pageSize, page * pageSize)

  function updateSearch(value) {
    setSearch(value)
    setPage(1)
  }

  function updateCategory(value) {
    setCategory(value)
    setPage(1)
  }

  if (loading) {
    return <div className="state-panel" role="status"><span className="loading-spinner" />Loading published events...</div>
  }

  if (error) {
    return (
      <div className="state-panel state-panel--error" role="alert">
        <h2>Events couldn't be loaded</h2>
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
        <p className="eyebrow">MAKE THE MOST OF CAMPUS</p>
        <h2>Find an event that feels like you.</h2>
        <p>Browse published events and discover what is happening in your community.</p>
      </section>

      <section aria-label="Search and filter events" className="event-filters">
        <label className="search-field">
          <span aria-hidden="true">⌕</span>
          <span className="visually-hidden">Search events</span>
          <input
            onChange={(event) => updateSearch(event.target.value)}
            placeholder="Search events, places, or topics"
            type="search"
            value={search}
          />
        </label>
        <label className="category-filter">
          <span className="visually-hidden">Filter by category</span>
          <select onChange={(event) => updateCategory(event.target.value)} value={category}>
            <option value="">All categories</option>
            {categories.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
      </section>

      <div className="results-heading">
        <p><strong>{filteredEvents.length}</strong> {filteredEvents.length === 1 ? 'event' : 'events'} found</p>
        {filteredEvents.length > 0 && <span>Page {page} of {pageCount}</span>}
      </div>

      {visibleEvents.length > 0 ? (
        <div className="event-grid">
          {visibleEvents.map((event) => <EventCard event={event} key={event.id} />)}
        </div>
      ) : (
        <div className="empty-panel">
          <span aria-hidden="true" className="empty-mark">⌕</span>
          <h3>{events.length ? 'No matching events' : 'No published events yet'}</h3>
          <p>{events.length ? 'Try a different search or category.' : 'Published campus events will appear here.'}</p>
          {events.length > 0 && (
            <button
              className="quiet-link quiet-button"
              onClick={() => {
                updateSearch('')
                updateCategory('')
              }}
              type="button"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {pageCount > 1 && (
        <nav aria-label="Event pages" className="pagination">
          <button
            className="button button--outline"
            disabled={page === 1}
            onClick={() => setPage((value) => value - 1)}
            type="button"
          >
            Previous
          </button>
          <span>{page} / {pageCount}</span>
          <button
            className="button button--outline"
            disabled={page === pageCount}
            onClick={() => setPage((value) => value + 1)}
            type="button"
          >
            Next
          </button>
        </nav>
      )}
    </div>
  )
}
