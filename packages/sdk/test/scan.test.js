// @vitest-environment node
import { it, expect } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { scanFile } from '../cli/scan.js'

const dir = mkdtempSync(path.join(tmpdir(), 'uxa-scan-'))
function file(name, code) {
  const p = path.join(dir, name)
  writeFileSync(p, code)
  return p
}

it('scans TypeScript/TSX files', () => {
  const p = file('Home.tsx', 'export function A(){ const x: number = 1; return <div id="hero">{x}</div> }')
  const { anchors, warnings } = scanFile(p, '/')
  expect(warnings).toEqual([])
  expect(anchors.map((a) => a.anchorKey)).toEqual(['hero'])
})

it('reads string literals inside {} and lets data-uxa-name win over aria-label', () => {
  const p = file('B.jsx', 'export const B = () => <div id={"cart"} aria-label="Aria" data-uxa-name="Shopping cart" title={`Your items`} />')
  const [a] = scanFile(p, '/').anchors
  expect(a.anchorKey).toBe('cart')
  expect(a.name).toBe('Shopping cart')
  expect(a.description).toBe('Your items')
})
