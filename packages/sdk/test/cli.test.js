// @vitest-environment node
import { it, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../cli/cli.js', import.meta.url))

function project(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'uxa-cli-'))
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
    writeFileSync(path.join(dir, name), content)
  }
  return dir
}

function run(cwd) {
  const env = { ...process.env, UXAURA_API_URL: '', UXAURA_PROJECT_KEY: '' }
  try {
    return { code: 0, out: execFileSync(process.execPath, [cli, 'scan'], { cwd, env, encoding: 'utf8', stdio: 'pipe' }) }
  } catch (err) {
    return { code: err.status, out: `${err.stdout}${err.stderr}` }
  }
}

it('scans a TSX file with an ESM config inside a CommonJS package', () => {
  const dir = project({
    'package.json': '{ "type": "commonjs" }',
    'uxaura.config.js': 'export default { routes: { "src/Home.tsx": "/" } }',
    'src/Home.tsx': 'export const Home = (): JSX.Element => <section id="hero" aria-label="Hero">hi</section>',
  })
  const { code, out } = run(dir)
  expect(code).toBe(0)
  expect(out).toMatch(/\/\s+hero\s+— Hero/)
  expect(out).not.toMatch(/Warning/)
})

it('reports a broken config instead of claiming it is missing', () => {
  const dir = project({ 'uxaura.config.mjs': 'export default { routes: ' })
  const { code, out } = run(dir)
  expect(code).toBe(1)
  expect(out).toMatch(/Couldn't load uxaura\.config\.mjs/)
})

it('says so when there is no config at all', () => {
  const { code, out } = run(project({}))
  expect(code).toBe(1)
  expect(out).toMatch(/No uxaura\.config\.js found/)
})
