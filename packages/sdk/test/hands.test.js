import { describe, it, expect, beforeEach, vi } from 'vitest'
import { applyRules, findAnchorElement } from '../src/hands.js'

const rule = (over) => ({ id: 'r1', state: 'active', when: { route: '/' }, action: 'hide', target: 'hero', params: {}, ...over })

beforeEach(() => {
  document.body.innerHTML = ''
  applyRules([], '/')
})

describe('hands', () => {
  it('hides and restores an element', () => {
    document.body.innerHTML = '<div id="hero" style="color: red"></div>'
    const el = document.getElementById('hero')
    applyRules([rule()], '/')
    expect(el.style.display).toBe('none')
    applyRules([], '/')
    expect(el.style.display).toBe('')
    expect(el.style.color).toBe('red')
  })

  it('does not clobber inline styles the app changed after the rule was applied', () => {
    document.body.innerHTML = '<div id="hero" style="color: red"></div>'
    const el = document.getElementById('hero')
    applyRules([rule()], '/')
    el.style.color = 'blue' // e.g. React re-rendered with a new style prop
    applyRules([], '/')
    expect(el.style.color).toBe('blue')
    expect(el.style.display).toBe('')
  })

  it('does not throw on a key containing quotes', () => {
    expect(() => findAnchorElement('a"b')).not.toThrow()
  })

  it('ignores a malformed rule instead of crashing', () => {
    expect(() => applyRules([{ id: 'x', state: 'active', action: 'hide' }], '/')).not.toThrow()
  })

  it('refuses a javascript: redirect', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const before = window.location.href
    applyRules([rule({ action: 'redirect', params: { redirectTo: 'javascript:alert(1)' } })], '/')
    expect(window.location.href).toBe(before)
    warn.mockRestore()
  })
})
