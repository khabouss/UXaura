// Thin fetch wrapper around the server. `projectKey` is the project's own
// api_key from the dashboard — it tells the multi-tenant server which
// tenant's Map/Rules/Boundaries this request is for.

const DEFAULT_TIMEOUT_MS = 15000

export function createApi(baseUrl, projectKey, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const root = String(baseUrl).replace(/\/+$/, '')

  async function request(path, { headers, ...options } = {}) {
    // A hung request would leave the prompt stuck on "sending" forever.
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timer = controller && setTimeout(() => controller.abort(), timeoutMs)
    let res
    try {
      res = await fetch(`${root}${path}`, {
        ...options,
        headers: { 'Content-Type': 'application/json', 'x-uxaura-project-key': projectKey, ...headers },
        signal: controller?.signal,
      })
    } catch (err) {
      if (err?.name === 'AbortError') throw new Error(`Request timed out after ${timeoutMs}ms`)
      throw err
    } finally {
      if (timer) clearTimeout(timer)
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new Error(body.error || `Request failed: ${res.status}`)
    }
    if (res.status === 204) return {}
    return res.json()
  }

  return {
    getMap() {
      return request('/api/map')
    },
    getRules(userId) {
      return request(`/api/rules?userId=${encodeURIComponent(userId)}`)
    },
    chat({ userId, route, message, clickedAnchor }) {
      return request('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ userId, route, message, clickedAnchor }),
      })
    },
    toggleRule(userId, ruleId, active) {
      return request(`/api/rules/${encodeURIComponent(ruleId)}/toggle`, {
        method: 'POST',
        body: JSON.stringify({ userId, active }),
      })
    },
  }
}
