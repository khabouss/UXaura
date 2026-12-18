import { describe, it, expect, vi } from 'vitest'
import { createWatcher } from '../src/createWatcher.js'

describe('createWatcher', () => {
  it('still sees clicks the app stops propagating', () => {
    document.body.innerHTML = '<button id="b">x</button>'
    const b = document.getElementById('b')
    b.addEventListener('click', (e) => e.stopPropagation())
    const seen = vi.fn()
    const w = createWatcher({ triggers: [{ id: 't', events: ['click'], handleEvent: seen }], onTrigger() {} })
    b.click()
    w.stop()
    expect(seen).toHaveBeenCalledTimes(1)
  })

  it('keeps running other triggers when one throws', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const seen = vi.fn()
    const w = createWatcher({
      triggers: [
        { id: 'bad', events: ['click'], handleEvent() { throw new Error('boom') } },
        { id: 'good', events: ['click'], handleEvent: seen },
      ],
      onTrigger() {},
    })
    document.body.click()
    w.stop()
    expect(seen).toHaveBeenCalledTimes(1)
    err.mockRestore()
  })
})
