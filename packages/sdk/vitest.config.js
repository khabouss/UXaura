import { defineConfig } from 'vitest/config'
import { createRequire } from 'node:module'
import path from 'node:path'

// The monorepo hoists the demo app's React; pin tests to this package's own
// copy so tests never see two Reacts.
const require = createRequire(import.meta.url)
const local = (name) => path.dirname(require.resolve(`${name}/package.json`))

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic' } },
  resolve: {
    alias: [
      { find: /^react(\/.*)?$/, replacement: `${local('react')}$1` },
      { find: /^react-dom(\/.*)?$/, replacement: `${local('react-dom')}$1` },
    ],
  },
  test: { environment: 'jsdom' },
})
