// @vitest-environment node
import { it, expect } from 'vitest'
import * as triggers from '../src/triggers.js'

it('every built-in trigger can be created without a DOM (SSR)', () => {
  for (const [name, make] of Object.entries(triggers)) {
    expect(() => make(), name).not.toThrow()
  }
})
