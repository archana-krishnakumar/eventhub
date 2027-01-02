import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  getAdminStudentById,
  updateAdminStudent,
} from '../lib/api.js'
import { formatDateTime, getApiErrorMessage } from '../lib/format.js'

const editableFields = [
  { label: 'Full name', name: 'full_name', maxLength: 150, required: true },
  { label: 'Phone', name: 'phone', maxLength: 50 },
  { label: 'Department', name: 'department', maxLength: 100 },
  { label: 'Academic year', name: 'academic_year', maxLength: 50 },
]

const enrollmentCountFields = [
  { label: 'Total', key: 'total' },
  { label: 'Enrolled', key: 'enrolled' },
  { label: 'Waitlisted', key: 'waitlisted' },
  { label: 'Cancelled', key: 'cancelled' },
  { label: 'Attended', key: 'attended' },
]

function createDraft(student) {
  return {
    full_name: student.full_name ?? '',
    phone: student.phone ?? '',
    department: student.department ?? '',
    academic_year: student.academic_year ?? '',
  }
}

function displayValue(value) {
  return typeof value === 'string' && value.trim() ? value : 'Not provided'
}

function getRoleLabel(role) {
  if (role === 'admin') return 'Administrator'
  if (role === 'student') return 'Student'
  return 'Unknown role'
}

function validateDraft(draft) {
  const errors = {}
  for (const { label, name, maxLength, required } of editableFields) {
    const value = draft[name].trim()
    if (required && !value) {
      errors[name] = `${label} is required.`
    } else if (value.length > maxLength) {
      errors[name] = `${label} must be ${maxLength} characters or fewer.`
    }
  }

  return errors
}

function ProfileValue({ label, value }) {
  return (
    <div className="admin-student-detail-value">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

export default function AdminStudentDetailsPage() {
  const { id } = useParams()
  const [student, setStudent] = useState(null)
  const [draft, setDraft] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notFound, setNotFound] = useState(false)
  const [reload, setReload] = useState(0)
  const [isEditing, setIsEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    let active = true

    async function loadStudent() {
      setLoading(true)
      setLoadError('')
      setNotFound(false)
      setStudent(null)
      setDraft(null)
      setIsEditing(false)
      setSuccessMessage('')

      try {
        const result = await getAdminStudentById(id)
        if (!result || typeof result !== 'object') {
          throw new Error('The server returned an invalid student profile.')
        }
        if (active) {
          setStudent(result)
          setDraft(createDraft(result))
        }
      } catch (error) {
        if (active) {
          setLoadError(getApiErrorMessage(error))
          setNotFound(error?.response?.status === 404)
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadStudent()
    return () => {
      active = false
    }
  }, [id, reload])

  function cancelEditing() {
    setDraft(createDraft(student))
    setFieldErrors({})
    setSaveError('')
    setIsEditing(false)
  }

  function updateDraftField(event) {
    const { name, value } = event.target
    setDraft((current) => ({ ...current, [name]: value }))
    setFieldErrors((current) => ({ ...current, [name]: '' }))
    setSaveError('')
  }

  async function handleSave(event) {
    event.preventDefault()
    const validationErrors = validateDraft(draft)
    setFieldErrors(validationErrors)
    setSaveError('')
    setSuccessMessage('')

    if (Object.keys(validationErrors).length > 0) return

    setSaving(true)
    try {
      const updatedStudent = await updateAdminStudent(id, {
        full_name: draft.full_name.trim(),
        phone: draft.phone.trim() || null,
        department: draft.department.trim() || null,
        academic_year: draft.academic_year.trim() || null,
      })

      setStudent((current) => ({
        ...current,
        ...updatedStudent,
        enrollmentCounts: current.enrollmentCounts,
      }))
      setDraft(createDraft(updatedStudent))
      setIsEditing(false)
      setSuccessMessage('Student profile updated successfully.')
    } catch (error) {
      setSaveError(getApiErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="admin-students-page">
      <div className="admin-students-content">
        <Link className="admin-student-back-link" to="/admin/students">
          <span aria-hidden="true">←</span> Back to students
        </Link>

        {loading ? (
          <div className="admin-student-state" role="status">
            <span className="loading-spinner" />
            Loading student profile...
          </div>
        ) : loadError ? (
          <section className="admin-student-state admin-student-state--error" role="alert">
            <h2>{notFound ? 'Student not found' : "Student profile couldn't be loaded"}</h2>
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
        ) : student && draft ? (
          <>
            <header className="admin-students-heading admin-student-detail-heading">
              <div>
                <p className="admin-dashboard-eyebrow">STUDENT PROFILE</p>
                <h2>{displayValue(student.full_name)}</h2>
                <p>{displayValue(student.email)}</p>
              </div>
              {!isEditing && (
                <button
                  className="button button--primary"
                  onClick={() => {
                    setDraft(createDraft(student))
                    setSaveError('')
                    setFieldErrors({})
                    setSuccessMessage('')
                    setIsEditing(true)
                  }}
                  type="button"
                >
                  Edit profile
                </button>
              )}
            </header>

            {successMessage && (
              <p className="admin-detail-message admin-detail-message--success" role="status">
                {successMessage}
              </p>
            )}

            {isEditing ? (
              <form className="admin-detail-card" onSubmit={handleSave} noValidate>
                <div className="admin-detail-section-heading">
                  <div>
                    <h3>Edit profile</h3>
                    <p>Update the student’s contact and academic information.</p>
                  </div>
                </div>

                <div className="admin-detail-form-grid">
                  {editableFields.map(({ label, name, required }) => (
                    <label className="admin-detail-field" key={name}>
                      <span>{label}{required ? ' *' : ''}</span>
                      <input
                        aria-describedby={fieldErrors[name] ? `${name}-error` : undefined}
                        aria-invalid={Boolean(fieldErrors[name])}
                        name={name}
                        onChange={updateDraftField}
                        required={required}
                        type="text"
                        value={draft[name]}
                      />
                      {fieldErrors[name] && (
                        <small className="admin-detail-field-error" id={`${name}-error`}>
                          {fieldErrors[name]}
                        </small>
                      )}
                    </label>
                  ))}
                </div>

                <section aria-label="Read-only account information" className="admin-detail-readonly">
                  <h3>Account information (read-only)</h3>
                  <dl className="admin-detail-values">
                    <ProfileValue label="Email" value={displayValue(student.email)} />
                    <ProfileValue label="Role" value={getRoleLabel(student.role)} />
                    <ProfileValue
                      label="Account status"
                      value={student.is_active === true
                        ? 'Active'
                        : student.is_active === false
                          ? 'Inactive'
                          : 'Unknown'}
                    />
                  </dl>
                </section>

                {saveError && (
                  <p className="admin-detail-message admin-detail-message--error" role="alert">
                    {saveError}
                  </p>
                )}

                <div className="admin-detail-actions">
                  <button
                    className="button button--outline"
                    disabled={saving}
                    onClick={cancelEditing}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button className="button button--primary" disabled={saving} type="submit">
                    {saving ? 'Saving...' : 'Save changes'}
                  </button>
                </div>
              </form>
            ) : (
              <section className="admin-detail-card">
                <div className="admin-detail-section-heading">
                  <div>
                    <h3>Profile information</h3>
                    <p>Contact, academic and account details.</p>
                  </div>
                </div>
                <dl className="admin-detail-values">
                  <ProfileValue label="Full name" value={displayValue(student.full_name)} />
                  <ProfileValue label="Email" value={displayValue(student.email)} />
                  <ProfileValue label="Phone" value={displayValue(student.phone)} />
                  <ProfileValue label="Department" value={displayValue(student.department)} />
                  <ProfileValue label="Academic year" value={displayValue(student.academic_year)} />
                  <ProfileValue label="Role" value={getRoleLabel(student.role)} />
                  <ProfileValue
                    label="Account status"
                    value={student.is_active === true
                      ? 'Active'
                      : student.is_active === false
                        ? 'Inactive'
                        : 'Unknown'}
                  />
                  <ProfileValue label="Profile ID" value={displayValue(student.id)} />
                  <ProfileValue label="Created" value={formatDateTime(student.created_at)} />
                  <ProfileValue label="Last updated" value={formatDateTime(student.updated_at)} />
                </dl>
              </section>
            )}

            <section aria-labelledby="admin-detail-enrollments-title" className="admin-detail-card">
              <div className="admin-detail-section-heading">
                <div>
                  <h3 id="admin-detail-enrollments-title">Enrollment activity</h3>
                  <p>Enrollment statuses and attendance are shown separately.</p>
                </div>
              </div>
              <div className="admin-detail-counts">
                {enrollmentCountFields.map(({ label, key }) => (
                  <div className="admin-detail-count" key={key}>
                    <span>{label}</span>
                    <strong>
                      {Number.isFinite(student.enrollmentCounts?.[key])
                        ? student.enrollmentCounts[key]
                        : '—'}
                    </strong>
                  </div>
                ))}
              </div>
            </section>
          </>
        ) : null}
      </div>
    </main>
  )
}
