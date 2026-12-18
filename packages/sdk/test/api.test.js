import { it, expect, vi, afterEach } from 'vitest'
import { createApi } from '../src/api.js'

afterEach(() => vi.useRealTimers())

it('times out a request that never answers', async () => {
  vi.useFakeTimers()
  globalThis.fetch = vi.fn((_url, { signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
  }))
  const p = createApi('http://x', 'k', { timeoutMs: 1000 }).getMap()
  vi.advanceTimersByTime(1001)
  await expect(p).rejects.toThrow(/timed out/)
})

it('tolerates a trailing slash on the base URL and an empty 204', async () => {
  globalThis.fetch = vi.fn(async () => ({ ok: true, status: 204, json: async () => { throw new Error('no body') } }))
  await expect(createApi('http://x/', 'k').getMap()).resolves.toEqual({})
  expect(globalThis.fetch.mock.calls[0][0]).toBe('http://x/api/map')
})
