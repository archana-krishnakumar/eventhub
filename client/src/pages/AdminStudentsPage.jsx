import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider.jsx'
import {
  createAdminStudent,
  deactivateAdminStudent,
  getAdminStudents,
} from '../lib/api.js'
import { getApiErrorMessage } from '../lib/format.js'

const PAGE_SIZE = 20
const enrollmentCountFields = [
  { label: 'Total', key: 'total' },
  { label: 'Enrolled', key: 'enrolled' },
  { label: 'Waitlisted', key: 'waitlisted' },
  { label: 'Cancelled', key: 'cancelled' },
  { label: 'Attended', key: 'attended' },
]
const initialInviteDraft = {
  full_name: '',
  email: '',
  phone: '',
  department: '',
  academic_year: '',
}
const inviteFieldLimits = {
  full_name: 150,
  email: 255,
  phone: 50,
  department: 100,
  academic_year: 50,
}
const inviteFields = [
  { label: 'Full name', name: 'full_name', required: true, type: 'text' },
  { label: 'Email', name: 'email', required: true, type: 'email' },
  { label: 'Phone', name: 'phone', type: 'tel' },
  { label: 'Department', name: 'department', type: 'text' },
  { label: 'Academic year', name: 'academic_year', type: 'text' },
]

function displayProfileValue(value) {
  return typeof value === 'string' && value.trim() ? value : 'Not provided'
}

function validateInviteDraft(draft) {
  const errors = {}
  const fullName = draft.full_name.trim()
  const email = draft.email.trim()

  if (!fullName) {
    errors.full_name = 'Full name is required.'
  } else if (fullName.length > inviteFieldLimits.full_name) {
    errors.full_name = `Full name must be ${inviteFieldLimits.full_name} characters or fewer.`
  }

  if (!email) {
    errors.email = 'Email is required.'
  } else if (email.length > inviteFieldLimits.email) {
    errors.email = `Email must be ${inviteFieldLimits.email} characters or fewer.`
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address.'
  }

  for (const field of ['phone', 'department', 'academic_year']) {
    if (draft[field].trim().length > inviteFieldLimits[field]) {
      const label = inviteFields.find((item) => item.name === field).label
      errors[field] = `${label} must be ${inviteFieldLimits[field]} characters or fewer.`
    }
  }

  return errors
}

function StudentRow({
  student,
  currentUserId,
  deactivatingId,
  onDeactivate,
}) {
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
        <div className="admin-student-row-actions">
          <Link
            aria-label={`View ${student.full_name || 'student'} details`}
            className="admin-student-action-link"
            to={`/admin/students/${encodeURIComponent(student.id)}`}
          >
            View details
          </Link>
          <button
            aria-label={`Deactivate ${student.full_name || 'student'}`}
            className="admin-student-deactivate-button"
            disabled={
              deactivatingId !== null
              || student.is_active !== true
              || student.role !== 'student'
              || student.id === currentUserId
            }
            onClick={() => onDeactivate(student)}
            title={
              student.id === currentUserId
                ? 'You cannot deactivate your own account.'
                : student.role !== 'student'
                  ? 'Only student accounts can be deactivated.'
                  : student.is_active !== true
                    ? 'This account is already inactive.'
                    : undefined
            }
            type="button"
          >
            {deactivatingId === student.id
              ? 'Deactivating...'
              : student.is_active !== true
                ? 'Inactive'
                : 'Deactivate'}
          </button>
        </div>
      </td>
    </tr>
  )
}

export default function AdminStudentsPage() {
  const { user } = useAuth()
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
  const [showInviteDialog, setShowInviteDialog] = useState(false)
  const [inviteDraft, setInviteDraft] = useState(initialInviteDraft)
  const [inviteFieldErrors, setInviteFieldErrors] = useState({})
  const [inviteError, setInviteError] = useState('')
  const [inviting, setInviting] = useState(false)
  const [inviteSuccess, setInviteSuccess] = useState('')
  const [deactivatingId, setDeactivatingId] = useState(null)
  const [deactivationError, setDeactivationError] = useState('')
  const [deactivationSuccess, setDeactivationSuccess] = useState('')
  const inviteDialogRef = useRef(null)
  const inviteInFlightRef = useRef(false)
  const deactivationInFlightRef = useRef(false)

  useEffect(() => {
    const dialog = inviteDialogRef.current
    if (showInviteDialog && dialog && !dialog.open) {
      dialog.showModal()
    } else if (!showInviteDialog && dialog?.open) {
      dialog.close()
    }
  }, [showInviteDialog])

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

  function openInviteDialog() {
    setInviteDraft(initialInviteDraft)
    setInviteFieldErrors({})
    setInviteError('')
    setInviteSuccess('')
    setShowInviteDialog(true)
  }

  function closeInviteDialog() {
    if (inviting) return
    setShowInviteDialog(false)
    setInviteDraft(initialInviteDraft)
    setInviteFieldErrors({})
    setInviteError('')
  }

  function updateInviteField(event) {
    const { name, value } = event.target
    setInviteDraft((current) => ({ ...current, [name]: value }))
    setInviteFieldErrors((current) => ({ ...current, [name]: '' }))
    setInviteError('')
  }

  async function handleInviteStudent(event) {
    event.preventDefault()
    if (inviteInFlightRef.current) return

    const validationErrors = validateInviteDraft(inviteDraft)
    setInviteFieldErrors(validationErrors)
    setInviteError('')
    setInviteSuccess('')
    if (Object.keys(validationErrors).length > 0) return

    inviteInFlightRef.current = true
    setInviting(true)
    try {
      await createAdminStudent({
        full_name: inviteDraft.full_name.trim(),
        email: inviteDraft.email.trim(),
        phone: inviteDraft.phone.trim() || null,
        department: inviteDraft.department.trim() || null,
        academic_year: inviteDraft.academic_year.trim() || null,
      })
      setInviteSuccess(`Invitation sent to ${inviteDraft.email.trim()}.`)
      setShowInviteDialog(false)
      setInviteDraft(initialInviteDraft)
      setInviteFieldErrors({})
      setReload((value) => value + 1)
    } catch (requestError) {
      setInviteError(getApiErrorMessage(requestError))
    } finally {
      inviteInFlightRef.current = false
      setInviting(false)
    }
  }

  async function handleDeactivateStudent(student) {
    if (
      deactivationInFlightRef.current
      || student.id === user?.id
      || student.role !== 'student'
      || student.is_active !== true
    ) {
      return
    }

    const studentName = student.full_name || 'this student'
    const confirmed = window.confirm(
      `Deactivate ${studentName}? This disables their account but preserves their enrollment history. This does not permanently delete the account.`,
    )
    if (!confirmed) return

    setDeactivationError('')
    setDeactivationSuccess('')
    deactivationInFlightRef.current = true
    setDeactivatingId(student.id)
    try {
      await deactivateAdminStudent(student.id)
      setDeactivationSuccess(`${studentName} was deactivated. Their enrollment history is preserved.`)
      setReload((value) => value + 1)
    } catch (requestError) {
      setDeactivationError(getApiErrorMessage(requestError))
    } finally {
      deactivationInFlightRef.current = false
      setDeactivatingId(null)
    }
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
          <div className="admin-students-heading-actions">
            {result && !loading && !error && (
              <div className="admin-students-total">
                <strong>{result.total.toLocaleString()}</strong>
                <span>profiles found</span>
              </div>
            )}
            <button
              className="button button--primary admin-add-student-button"
              onClick={openInviteDialog}
              type="button"
            >
              <span aria-hidden="true">+</span> Add Student
            </button>
          </div>
        </header>

        {inviteSuccess && (
          <p className="admin-student-feedback admin-student-feedback--success" role="status">
            {inviteSuccess}
          </p>
        )}
        {deactivationSuccess && (
          <p className="admin-student-feedback admin-student-feedback--success" role="status">
            {deactivationSuccess}
          </p>
        )}
        {deactivationError && (
          <p className="admin-student-feedback admin-student-feedback--error" role="alert">
            {deactivationError}
          </p>
        )}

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
                      <StudentRow
                        currentUserId={user?.id}
                        deactivatingId={deactivatingId}
                        key={student.id}
                        onDeactivate={handleDeactivateStudent}
                        student={student}
                      />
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

      <dialog
        aria-labelledby="admin-invite-title"
        className="admin-invite-dialog"
        onCancel={(event) => {
          event.preventDefault()
          closeInviteDialog()
        }}
        onClose={() => setShowInviteDialog(false)}
        ref={inviteDialogRef}
      >
        <div className="admin-invite-dialog-content">
          <header className="admin-invite-dialog-heading">
            <div>
              <p className="admin-dashboard-eyebrow">PEOPLE & ACCESS</p>
              <h2 id="admin-invite-title">Add Student</h2>
              <p>An invitation email will be sent so the student can set up account access.</p>
            </div>
            <button
              aria-label="Close invitation form"
              className="admin-invite-close-button"
              disabled={inviting}
              onClick={closeInviteDialog}
              type="button"
            >
              ×
            </button>
          </header>

          <form className="admin-invite-form" noValidate onSubmit={handleInviteStudent}>
            <div className="admin-invite-fields">
              {inviteFields.map(({ label, name, required, type }) => (
                <label className="admin-invite-field" htmlFor={`invite-${name}`} key={name}>
                  <span>{label}{required ? ' *' : ' (optional)'}</span>
                  <input
                    aria-describedby={inviteFieldErrors[name]
                      ? `invite-${name}-error`
                      : undefined}
                    aria-invalid={Boolean(inviteFieldErrors[name])}
                    autoComplete={
                      name === 'full_name'
                        ? 'name'
                        : name === 'email'
                          ? 'email'
                          : name === 'phone'
                            ? 'tel'
                            : undefined
                    }
                    autoFocus={name === 'full_name'}
                    disabled={inviting}
                    id={`invite-${name}`}
                    maxLength={inviteFieldLimits[name]}
                    name={name}
                    onChange={updateInviteField}
                    required={required}
                    type={type}
                    value={inviteDraft[name]}
                  />
                  {inviteFieldErrors[name] && (
                    <small
                      className="admin-invite-field-error"
                      id={`invite-${name}-error`}
                    >
                      {inviteFieldErrors[name]}
                    </small>
                  )}
                </label>
              ))}
            </div>

            {inviteError && (
              <p className="admin-student-feedback admin-student-feedback--error" role="alert">
                {inviteError}
              </p>
            )}

            <div className="admin-invite-actions">
              <button
                className="button button--outline"
                disabled={inviting}
                onClick={closeInviteDialog}
                type="button"
              >
                Cancel
              </button>
              <button className="button button--primary" disabled={inviting} type="submit">
                {inviting ? 'Sending invitation...' : 'Send invitation'}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </main>
  )
}
