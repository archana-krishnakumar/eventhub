import axios from 'axios'
import supabase from './supabase.js'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL

if (!apiBaseUrl) {
  throw new Error('Set VITE_API_BASE_URL in the client environment.')
}

const api = axios.create({
  baseURL: apiBaseUrl.replace(/\/+$/, ''),
})

api.interceptors.request.use(async (config) => {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession()

  if (error) {
    throw error
  }

  if (session?.access_token) {
    config.headers.Authorization = `Bearer ${session.access_token}`
  }

  return config
})

function requirePayload(payload, property) {
  if (!payload || payload.success !== true || !(property in payload)) {
    throw new Error(payload?.message || 'The server returned an unexpected response.')
  }

  return payload[property]
}

export async function getEvents() {
  const { data } = await api.get('/events')
  const events = requirePayload(data, 'events')

  if (!Array.isArray(events)) {
    throw new Error('The server returned an invalid events list.')
  }

  return events
}

export async function getEvent(eventId) {
  const { data } = await api.get(`/events/${encodeURIComponent(eventId)}`)
  return requirePayload(data, 'event')
}

export async function getMyEnrollments() {
  const { data } = await api.get('/enrollments/my')
  const enrollments = requirePayload(data, 'enrollments')

  if (!Array.isArray(enrollments)) {
    throw new Error('The server returned an invalid enrollments list.')
  }

  return enrollments
}

export async function enrollInEvent(eventId) {
  const { data } = await api.post(`/enrollments/${encodeURIComponent(eventId)}`)
  return requirePayload(data, 'enrollment')
}

export async function cancelEnrollment(eventId) {
  const { data } = await api.delete(`/enrollments/${encodeURIComponent(eventId)}`)
  return requirePayload(data, 'enrollment')
}

export async function getMyProfile() {
  const { data } = await api.get('/students/me')
  return requirePayload(data, 'student')
}

export async function getDashboardStats() {
  const { data } = await api.get('/stats')
  const stats = requirePayload(data, 'stats')
  const statNames = [
    'totalStudents',
    'totalEvents',
    'upcomingEvents',
    'enrollmentsThisWeek',
  ]

  if (!stats || statNames.some((name) => !Number.isFinite(stats[name]))) {
    throw new Error('The server returned invalid dashboard statistics.')
  }

  if (!Array.isArray(data.upcomingEventsList)) {
    throw new Error('The server returned an invalid upcoming events list.')
  }

  return {
    stats,
    upcomingEventsList: data.upcomingEventsList,
  }
}

export async function getAdminEvents({
  status = '',
  category = '',
  search = '',
  page = 1,
  limit = 10,
} = {}) {
  const params = { page, limit }
  if (status) params.status = status
  if (category.trim()) params.category = category.trim()
  if (search.trim()) params.search = search.trim()

  const { data } = await api.get('/admin/events', { params })
  const events = requirePayload(data, 'events')
  const paginationFields = ['page', 'limit', 'total', 'totalPages']

  if (!Array.isArray(events)) {
    throw new Error('The server returned an invalid event list.')
  }

  if (
    !['count', 'total', 'page', 'limit', 'totalPages'].every((field) =>
      Number.isFinite(data[field]),
    ) ||
    !data.pagination ||
    !paginationFields.every((field) =>
      Number.isFinite(data.pagination[field]),
    )
  ) {
    throw new Error('The server returned invalid event pagination.')
  }

  return {
    count: data.count,
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
    pagination: data.pagination,
    events,
  }
}

export async function createAdminEvent(event) {
  const { data } = await api.post('/admin/events', event)
  return requirePayload(data, 'event')
}

export async function getAdminEventById(id) {
  const { data } = await api.get(`/admin/events/${encodeURIComponent(id)}`)
  return requirePayload(data, 'event')
}

export async function updateAdminEvent(id, updates) {
  const { data } = await api.put(
    `/admin/events/${encodeURIComponent(id)}`,
    updates,
  )
  return requirePayload(data, 'event')
}

export async function publishAdminEvent(id) {
  const { data } = await api.patch(
    `/admin/events/${encodeURIComponent(id)}/publish`,
  )
  return requirePayload(data, 'event')
}

export async function cancelAdminEvent(id) {
  const { data } = await api.patch(
    `/admin/events/${encodeURIComponent(id)}/cancel`,
  )
  return requirePayload(data, 'event')
}

export async function deleteAdminEvent(id) {
  const { data } = await api.delete(`/admin/events/${encodeURIComponent(id)}`)
  const actions = ['deleted', 'cancelled', 'preserved']

  if (
    !data ||
    data.success !== true ||
    !actions.includes(data.action) ||
    typeof data.message !== 'string'
  ) {
    throw new Error(
      data?.message || 'The server returned an unexpected event deletion response.',
    )
  }

  return data
}

export async function getAdminStudents({
  search = '',
  department = '',
  year = '',
  page = 1,
  limit = 20,
} = {}) {
  const params = { page, limit }
  if (search.trim()) params.search = search.trim()
  if (department.trim()) params.department = department.trim()
  if (year.trim()) params.year = year.trim()

  const { data } = await api.get('/students', { params })
  const students = requirePayload(data, 'students')
  const paginationFields = ['page', 'limit', 'total', 'totalPages']

  if (!Array.isArray(students)) {
    throw new Error('The server returned an invalid student list.')
  }

  if (
    !['count', 'total', 'page', 'limit', 'totalPages'].every((field) =>
      Number.isFinite(data[field]),
    ) ||
    !data.pagination ||
    !paginationFields.every((field) =>
      Number.isFinite(data.pagination[field]),
    )
  ) {
    throw new Error('The server returned invalid student pagination.')
  }

  return {
    count: data.count,
    total: data.total,
    page: data.page,
    limit: data.limit,
    totalPages: data.totalPages,
    pagination: data.pagination,
    students,
  }
}

export async function getAdminStudentById(id) {
  const { data } = await api.get(`/students/${encodeURIComponent(id)}`)
  return requirePayload(data, 'student')
}

export async function updateAdminStudent(id, updates) {
  const { data } = await api.put(
    `/students/${encodeURIComponent(id)}`,
    updates,
  )
  return requirePayload(data, 'student')
}

export async function createAdminStudent(student) {
  const { data } = await api.post('/students', student)
  return requirePayload(data, 'student')
}

export async function deactivateAdminStudent(id) {
  const { data } = await api.delete(`/students/${encodeURIComponent(id)}`)
  return requirePayload(data, 'student')
}
