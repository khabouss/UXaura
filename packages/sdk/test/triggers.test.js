import { describe, it, expect, vi, afterEach } from 'vitest'
import { createWatcher } from '../src/createWatcher.js'
import { deadClickTrigger, formAbandonTrigger, errorClickTrigger } from '../src/triggers.js'

afterEach(() => vi.useRealTimers())

function watch(trigger) {
  const onTrigger = vi.fn()
  const w = createWatcher({ triggers: [trigger], onTrigger })
  return { onTrigger, stop: w.stop }
}

describe('deadClickTrigger', () => {
  it('fires on a click that does nothing', () => {
    vi.useFakeTimers()
    document.body.innerHTML = '<p id="p">text</p>'
    const { onTrigger, stop } = watch(deadClickTrigger())
    document.getElementById('p').click()
    vi.advanceTimersByTime(400)
    stop()
    expect(onTrigger).toHaveBeenCalledTimes(1)
  })

  it('treats a cursor:pointer element as interactive', () => {
    vi.useFakeTimers()
    document.body.innerHTML = '<div id="card" style="cursor: pointer"><span id="s">card</span></div>'
    const { onTrigger, stop } = watch(deadClickTrigger())
    document.getElementById('s').click()
    vi.advanceTimersByTime(400)
    stop()
    expect(onTrigger).not.toHaveBeenCalled()
  })
})

describe('formAbandonTrigger', () => {
  it('does not fire when the form was removed (submitted via JS)', () => {
    vi.useFakeTimers()
    document.body.innerHTML = '<form id="f"><input id="i"></form><button id="o">x</button>'
    const { onTrigger, stop } = watch(formAbandonTrigger({ abandonMs: 100 }))
    const input = document.getElementById('i')
    input.focus()
    input.value = 'a'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    document.getElementById('o').focus()
    document.getElementById('f').remove()
    vi.advanceTimersByTime(200)
    stop()
    expect(onTrigger).not.toHaveBeenCalled()
  })

  it('fires when a started form is left', () => {
    vi.useFakeTimers()
    document.body.innerHTML = '<form id="f"><input id="i"></form><button id="o">x</button>'
    const { onTrigger, stop } = watch(formAbandonTrigger({ abandonMs: 100 }))
    const input = document.getElementById('i')
    input.focus()
    input.value = 'a'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    document.getElementById('o').focus()
    vi.advanceTimersByTime(200)
    stop()
    expect(onTrigger).toHaveBeenCalledTimes(1)
  })
})

describe('errorClickTrigger', () => {
  it('ignores error-looking elements inside UXaura UI on both sides of the count', () => {
    vi.useFakeTimers()
    document.body.innerHTML = '<div data-uxa-ui="true"><div class="error"></div></div><button id="b">go</button>'
    const { onTrigger, stop } = watch(errorClickTrigger())
    document.getElementById('b').click()
    document.body.insertAdjacentHTML('beforeend', '<div class="error">bad</div>')
    // and our own error went away at the same time
    document.querySelector('[data-uxa-ui]').remove()
    vi.advanceTimersByTime(500)
    stop()
    expect(onTrigger).toHaveBeenCalledTimes(1)
  })
})
