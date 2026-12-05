/**
 * Thin API client. Every failure surfaces as an ApiError carrying the server's
 * machine code, so views can show a specific message instead of "something went
 * wrong".
 */

const BASE = '/api/v2'

export class ApiError extends Error {
  constructor(message, { code = 'network_error', status = 0 } = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(`${BASE}${path}`, {
      headers: options.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
      ...options,
    })
  } catch (cause) {
    throw new ApiError('The server could not be reached.', { code: 'offline' })
  }

  const isJson = (response.headers.get('content-type') || '').includes('application/json')
  const payload = isJson ? await response.json() : await response.text()

  if (!response.ok) {
    const error = isJson && payload.error ? payload.error : {}
    throw new ApiError(error.message || `Request failed (${response.status}).`, {
      code: error.code || 'http_error',
      status: response.status,
    })
  }
  return payload
}

export const api = {
  health: () => request('/health'),
  capabilities: () => request('/capabilities'),
  shapes: () => request('/shapes'),
  consent: () => request('/consent'),

  recognizeBlob(blob) {
    const body = new FormData()
    body.append('file', blob, 'frame.jpg')
    return request('/recognize', { method: 'POST', body })
  },

  sessions: () => request('/sessions'),
  createSession: (title) =>
    request('/sessions', { method: 'POST', body: JSON.stringify({ title }) }),
  session: (id) => request(`/sessions/${id}`),
  deleteSession: (id) => request(`/sessions/${id}`, { method: 'DELETE' }),
  exportSession: (id) => request(`/sessions/${id}/export`),
  addEntry: (id, entry) =>
    request(`/sessions/${id}/entries`, { method: 'POST', body: JSON.stringify(entry) }),
}
