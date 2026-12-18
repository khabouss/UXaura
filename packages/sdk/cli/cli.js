#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { scan } from './scan.js'

const CONFIG_NAMES = ['uxaura.config.js', 'uxaura.config.mjs', 'uxaura.config.cjs']

const USAGE = `Usage: uxaura scan

Reads uxaura.config.js (or .mjs/.cjs) in the current directory, finds every
element with an id, data-testid, or data-uxa-id in the listed files, and
uploads them as your project's Map.

  UXAURA_API_URL       your UXaura server, e.g. https://uxaura.example.com
  UXAURA_PROJECT_KEY   the project key from the dashboard

Without both env vars it only prints what it found.`

const [, , subcommand] = process.argv

if (subcommand === 'help' || subcommand === '--help' || subcommand === '-h') {
  console.log(USAGE)
} else if (subcommand !== 'scan') {
  console.error(USAGE)
  process.exitCode = 1
} else {
  await runScan()
}

// `export default` in a .js file fails to load when the nearest package.json
// says "type": "commonjs" (what `npm init` writes). Rather than make people
// rename their config, a self-contained ESM config (no imports of its own)
// is evaluated as a module directly, whatever the package type.
async function loadConfig(configPath) {
  const source = readFileSync(configPath, 'utf8')
  const selfContainedEsm = configPath.endsWith('.js') && /\bexport\s+default\b/.test(source) && !/^\s*import\s/m.test(source)
  const href = selfContainedEsm
    ? `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
    : pathToFileURL(configPath).href
  return (await import(href)).default
}

async function runScan() {
  const cwd = process.cwd()
  const configPath = CONFIG_NAMES.map((name) => path.join(cwd, name)).find((p) => existsSync(p))

  if (!configPath) {
    console.error(`[uxaura] No uxaura.config.js found in ${cwd}`)
    console.error('[uxaura] Expected: export default { routes: { "src/pages/Home.jsx": "/" } }')
    process.exitCode = 1
    return
  }

  let config
  try {
    config = await loadConfig(configPath)
  } catch (err) {
    console.error(`[uxaura] Couldn't load ${path.basename(configPath)}: ${err.message}`)
    process.exitCode = 1
    return
  }

  const routes = config?.routes ?? {}
  const routeMap = Object.fromEntries(Object.entries(routes).map(([file, route]) => [path.join(cwd, file), route]))

  if (Object.keys(routeMap).length === 0) {
    console.error(`[uxaura] ${path.basename(configPath)} has no routes configured.`)
    process.exitCode = 1
    return
  }

  console.log(`[uxaura] Scanning ${Object.keys(routeMap).length} file(s)…`)
  const { anchors, warnings } = scan(routeMap)

  for (const w of warnings) console.warn(`[uxaura] ⚠ ${w}`)

  if (anchors.length === 0) {
    console.log('[uxaura] No named elements found (id, data-testid, or data-uxa-id) — nothing to upload.')
    return
  }

  const apiUrl = process.env.UXAURA_API_URL?.replace(/\/+$/, '')
  const projectKey = process.env.UXAURA_PROJECT_KEY

  if (!apiUrl || !projectKey) {
    console.log(`[uxaura] Found ${anchors.length} anchor(s). Set UXAURA_API_URL and UXAURA_PROJECT_KEY to upload:`)
    for (const a of anchors) console.log(`  ${a.route}  ${a.anchorKey}  — ${a.name}`)
    return
  }

  let res
  try {
    res = await fetch(`${apiUrl}/api/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-uxaura-project-key': projectKey },
      body: JSON.stringify({
        anchors: anchors.map(({ route, anchorKey, name, description }) => ({ route, anchorKey, name, description })),
      }),
    })
  } catch (err) {
    console.error(`[uxaura] Couldn't reach ${apiUrl}: ${err.cause?.message || err.message}`)
    process.exitCode = 1
    return
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    console.error(`[uxaura] Upload failed: ${body.error || res.status}`)
    process.exitCode = 1
    return
  }

  const { created = [], updated = [] } = await res.json()
  console.log(`[uxaura] Done — ${created.length} new, ${updated.length} refreshed.`)
  if (created.length) console.log(`  new: ${created.join(', ')}`)
  if (updated.length) console.log(`  refreshed: ${updated.join(', ')}`)
}
