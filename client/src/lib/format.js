export function formatDateTime(value) {
  if (!value) return 'Not provided'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function formatDate(value) {
  if (!value) return 'Not provided'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'

  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

export function getApiErrorMessage(error) {
  return error?.response?.data?.message || error?.message || 'Something went wrong. Please try again.'
}

export function getEnrollmentEvent(enrollment) {
  const event = enrollment?.events
  return Array.isArray(event) ? event[0] ?? null : event ?? null
}
