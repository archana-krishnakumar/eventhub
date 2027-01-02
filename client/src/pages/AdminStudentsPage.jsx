import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getAdminStudents } from '../lib/api.js'
import { getApiErrorMessage } from '../lib/format.js'

const PAGE_SIZE = 20
const enrollmentCountFields = [
  { label: 'Total', key: 'total' },
  { label: 'Enrolled', key: 'enrolled' },
  { label: 'Waitlisted', key: 'waitlisted' },
  { label: 'Cancelled', key: 'cancelled' },
  { label: 'Attended', key: 'attended' },
]

function displayProfileValue(value) {
  return typeof value === 'string' && value.trim() ? value : 'Not provided'
}

function StudentRow({ student }) {
  const enrollmentCounts = student.enrollmentCounts ?? {}
  const status =
    student.is_active === true
      ? 'Active'
      : student.is_active === false
        ? 'Inactive'
        : 'Unknown'
  const statusClass =
    student.is_active === true
      ? 'is-active'
      : student.is_active === false
        ? 'is-inactive'
        : 'is-unknown'
  const role =
    student.role === 'admin'
      ? 'Administrator'
      : student.role === 'student'
        ? 'Student'
        : 'Unknown role'

  return (
    <tr>
      <td>
        <div className="admin-student-identity">
          <span aria-hidden="true" className="admin-student-avatar">
            {(student.full_name || '?').trim().charAt(0).toUpperCase()}
          </span>
          <span className="admin-student-name-block">
            <strong>{displayProfileValue(student.full_name)}</strong>
            <span>{displayProfileValue(student.email)}</span>
            <small>{role}</small>
          </span>
        </div>
      </td>
      <td>{displayProfileValue(student.department)}</td>
      <td>{displayProfileValue(student.academic_year)}</td>
      <td>
        <span className={`admin-student-status ${statusClass}`}>
          <span aria-hidden="true" />
          {status}
        </span>
      </td>
      <td>
        <div aria-label="Enrollment counts" className="admin-enrollment-counts">
          {enrollmentCountFields.map(({ label, key }) => (
            <span className="admin-enrollment-count" key={key}>
              <small>{label}</small>
              <strong>
                {Number.isFinite(enrollmentCounts[key])
                  ? enrollmentCounts[key]
                  : '—'}
              </strong>
            </span>
          ))}
        </div>
      </td>
      <td>
        <Link
          aria-label={`View ${student.full_name || 'student'} details`}
          className="admin-student-action-link"
          to={`/admin/students/${encodeURIComponent(student.id)}`}
        >
          View details
        </Link>
      </td>
    </tr>
  )
}

export default function AdminStudentsPage() {
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [departmentInput, setDepartmentInput] = useState('')
  const [yearInput, setYearInput] = useState('')
  const [department, setDepartment] = useState('')
  const [year, setYear] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const timeout = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 350)

    return () => clearTimeout(timeout)
  }, [searchInput])

  useEffect(() => {
    let active = true

    async function loadStudents() {
      setLoading(true)
      setError('')

      try {
        const response = await getAdminStudents({
          search,
          department,
          year,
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

    loadStudents()
    return () => {
      active = false
    }
  }, [search, department, year, page, reload])

  function applyFilters(event) {
    event.preventDefault()
    setSearch(searchInput.trim())
    setDepartment(departmentInput.trim())
    setYear(yearInput.trim())
    setPage(1)
  }

  function clearFilters() {
    setSearchInput('')
    setSearch('')
    setDepartmentInput('')
    setYearInput('')
    setDepartment('')
    setYear('')
    setPage(1)
  }

  const hasFilters = Boolean(
    searchInput.trim() || departmentInput.trim() || yearInput.trim(),
  )
  const students = result?.students ?? []

  return (
    <main className="admin-students-page">
      <div className="admin-students-content">
        <header className="admin-students-heading">
          <div>
            <p className="admin-dashboard-eyebrow">PEOPLE & ACCESS</p>
            <h2>Students</h2>
            <p>Search student profiles and review their enrollment activity.</p>
          </div>
          {result && !loading && !error && (
            <div className="admin-students-total">
              <strong>{result.total.toLocaleString()}</strong>
              <span>profiles found</span>
            </div>
          )}
        </header>

        <form className="admin-student-filters" onSubmit={applyFilters}>
          <label className="admin-student-search">
            <span aria-hidden="true">⌕</span>
            <span className="visually-hidden">Search students</span>
            <input
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search name, email, department or year"
              type="search"
              value={searchInput}
            />
          </label>
          <label className="admin-student-filter-field">
            <span>Department</span>
            <input
              onChange={(event) => setDepartmentInput(event.target.value)}
              placeholder="Any department"
              type="text"
              value={departmentInput}
            />
          </label>
          <label className="admin-student-filter-field admin-student-filter-field--year">
            <span>Academic year</span>
            <input
              onChange={(event) => setYearInput(event.target.value)}
              placeholder="Any year"
              type="text"
              value={yearInput}
            />
          </label>
          <div className="admin-student-filter-actions">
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

        <section aria-label="Student results" className="admin-student-results">
          {loading ? (
            <div className="admin-student-state" role="status">
              <span className="loading-spinner" />
              Loading student profiles...
            </div>
          ) : error ? (
            <div className="admin-student-state admin-student-state--error" role="alert">
              <h3>Students couldn't be loaded</h3>
              <p>{error}</p>
              <button
                className="button button--primary"
                onClick={() => setReload((value) => value + 1)}
                type="button"
              >
                Try again
              </button>
            </div>
          ) : students.length === 0 ? (
            <div className="admin-student-state admin-student-state--empty">
              <span aria-hidden="true" className="admin-student-empty-mark">⌕</span>
              <h3>{hasFilters ? 'No matching students' : 'No student profiles yet'}</h3>
              <p>
                {hasFilters
                  ? 'Try adjusting your search or filters to find a student.'
                  : 'Student profiles will appear here when they are available.'}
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
              <div className="admin-student-table-scroll" tabIndex={0}>
                <table className="admin-student-table">
                  <caption className="visually-hidden">Student profiles and enrollment counts</caption>
                  <thead>
                    <tr>
                      <th scope="col">Student</th>
                      <th scope="col">Department</th>
                      <th scope="col">Academic year</th>
                      <th scope="col">Status</th>
                      <th scope="col">Enrollment counts</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student) => (
                      <StudentRow key={student.id} student={student} />
                    ))}
                  </tbody>
                </table>
              </div>

              <div aria-label="Student pagination" className="admin-student-pagination">
                <p>
                  Showing {result.count} of {result.total} profiles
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
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  )
}
