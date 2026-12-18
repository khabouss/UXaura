import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { UXauraProvider, UXauraWatcher, rageClickTrigger, useUXaura } from '../src/index.jsx'

let rules
beforeEach(() => {
  rules = []
  globalThis.fetch = vi.fn(async (url) => ({
    ok: true,
    json: async () => (String(url).includes('/api/rules') ? { rules } : { routes: {} }),
  }))
})
globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root
function render(ui) {
  const container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
  act(() => root.render(ui))
}
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ''
})

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

describe('UXauraProvider', () => {
  it('hides an element that only appears after rules were applied', async () => {
    rules = [{ id: 'r1', state: 'active', when: { route: '/' }, action: 'hide', target: 'late', params: {} }]
    let show
    function App() {
      const [visible, setVisible] = useState(false)
      show = () => setVisible(true)
      return visible ? <div id="late">late</div> : null
    }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(<UXauraProvider projectKey="k" userId="u" route="/"><App /></UXauraProvider>)
    await flush()
    await act(async () => show())
    await flush()
    expect(document.getElementById('late').style.display).toBe('none')
    warn.mockRestore()
  })

  it('survives a rules response without a rules array', async () => {
    rules = undefined
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<UXauraProvider projectKey="k" userId="u" route="/"><UXauraWatcher /></UXauraProvider>)
    await flush()
    expect(err).not.toHaveBeenCalledWith(expect.stringContaining('The above error'))
    err.mockRestore()
  })
})

describe('UXauraWatcher', () => {
  it('keeps trigger state across re-renders when triggers are passed inline', async () => {
    let bump
    function App() {
      const [n, setN] = useState(0)
      bump = () => setN((v) => v + 1)
      return (
        <>
          <p id="p">{n}</p>
          <UXauraWatcher triggers={[rageClickTrigger()]} />
        </>
      )
    }
    render(<UXauraProvider projectKey="k" userId="u" route="/"><App /></UXauraProvider>)
    await flush()
    const p = document.getElementById('p')
    const click = () => p.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: 10, clientY: 10 }))
    await act(async () => { click(); bump() })
    await act(async () => { click(); bump() })
    await act(async () => { click() })
    expect(document.querySelector('.uxa-trigger')).not.toBeNull()
  })
})

describe('userId', () => {
  it('does not fetch or send anything until there is a userId', async () => {
    let ctx
    function Grab() {
      ctx = useUXaura()
      return null
    }
    render(<UXauraProvider projectKey="k" userId={undefined} route="/"><Grab /></UXauraProvider>)
    await flush()
    expect(globalThis.fetch.mock.calls.some(([url]) => String(url).includes('/api/rules'))).toBe(false)
    await expect(ctx.sendMessage('hi')).rejects.toThrow(/userId/)
  })

  it('refetches rules when the tab becomes visible again', async () => {
    render(<UXauraProvider projectKey="k" userId="u" route="/"><div /></UXauraProvider>)
    await flush()
    const count = () => globalThis.fetch.mock.calls.filter(([url]) => String(url).includes('/api/rules')).length
    const before = count()
    await act(async () => document.dispatchEvent(new Event('visibilitychange')))
    await flush()
    expect(count()).toBe(before + 1)
  })
})
