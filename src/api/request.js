export function createApiRequest({ getAccessToken, onUnauthorized }) {
  return async function apiRequest(path, options = {}) {
    const headers = new Headers(options.headers || {})
    if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
    const accessToken = getAccessToken()
    if (accessToken) headers.set('Authorization', 'Bearer ' + accessToken)

    const response = await fetch(path, { ...options, headers })
    if (response.status === 204) return null
    const contentType = response.headers.get('content-type') || ''
    const isJsonResponse = contentType.includes('application/json') || contentType.includes('application/problem+json')
    const payload = isJsonResponse ? await response.json() : null
    if (response.status === 401 && getAccessToken()) {
      onUnauthorized()
      throw new Error('登录已过期，请重新登录')
    }
    if (!response.ok) throw new Error(payload?.detail || payload?.message || '请求失败（HTTP ' + response.status + '）')
    return payload
  }
}
