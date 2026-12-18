// The Map, extracted from real source — no attribute you have to add just
// for this. An anchor's key comes from whichever of these it already has:
// an explicit data-uxa-id (if you want a dedicated hook), a plain id (the
// common case — most elements worth pointing at already have one for other
// reasons), or data-testid (also usually already there). If an element has
// none of the three, it has no stable name to point at — that's not a
// scanner limitation, it's the same "names, not positions" rule Hands
// itself won't bend on.
//
// Route can't be inferred from an element's own markup without guessing —
// it comes from the small file → route map in uxaura.config.js instead, so
// nothing about the component's own code has to change at all.

import { readFileSync } from 'node:fs'
import { parse } from '@babel/parser'

function humanize(key) {
  return key
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

// A plain string, written either way: id="x", id={"x"}, or id={`x`} with
// nothing interpolated. Anything else is a runtime value.
function staticString(node) {
  if (!node) return null
  if (node.type === 'StringLiteral') return node.value
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0].value.cooked
  if (node.type === 'JSXExpressionContainer') return staticString(node.expression)
  return null
}

function getAttrValue(attributes, name) {
  const attr = attributes.find((a) => a.type === 'JSXAttribute' && a.name?.name === name)
  if (!attr || !attr.value) return null
  return staticString(attr.value) // dynamic values ({expr}) aren't something a static scan can read
}

function parserPluginsFor(filePath) {
  if (/\.tsx$/.test(filePath)) return ['typescript', 'jsx']
  if (/\.[cm]?ts$/.test(filePath)) return ['typescript']
  return ['jsx']
}

// Every AST node, in source order. All we ever look for is one node type,
// so this stands in for @babel/traverse (and its dependency tree).
function walk(node, visit) {
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit)
    return
  }
  if (!node || typeof node.type !== 'string') return
  visit(node)
  for (const key in node) {
    const value = node[key]
    if (value && typeof value === 'object') walk(value, visit)
  }
}

export function scanFile(filePath, route) {
  const anchors = []
  const warnings = []

  let code
  try {
    code = readFileSync(filePath, 'utf8')
  } catch (err) {
    warnings.push(`${filePath}: couldn't read — ${err.code === 'ENOENT' ? 'file not found' : err.message}`)
    return { anchors, warnings }
  }

  let ast
  try {
    ast = parse(code, { sourceType: 'module', plugins: parserPluginsFor(filePath) })
  } catch (err) {
    warnings.push(`${filePath}: couldn't parse — ${err.message}`)
    return { anchors, warnings }
  }

  walk(ast.program, (node) => {
    if (node.type !== 'JSXOpeningElement') return
    const attributes = node.attributes
    const anchorKey =
      getAttrValue(attributes, 'data-uxa-id') ||
      getAttrValue(attributes, 'id') ||
      getAttrValue(attributes, 'data-testid')
    if (!anchorKey) return

    const name = getAttrValue(attributes, 'data-uxa-name') || getAttrValue(attributes, 'aria-label') || humanize(anchorKey)
    const description = getAttrValue(attributes, 'data-uxa-description') || getAttrValue(attributes, 'title') || ''

    anchors.push({ route, anchorKey, name, description, file: filePath })
  })

  return { anchors, warnings }
}

// routeMap: { [absoluteFilePath]: route }
export function scan(routeMap) {
  const anchors = []
  const warnings = []
  const seen = new Map() // `${route}:${anchorKey}` -> file, to catch collisions

  for (const [filePath, route] of Object.entries(routeMap)) {
    const result = scanFile(filePath, route)
    for (const anchor of result.anchors) {
      const dupeKey = `${anchor.route}:${anchor.anchorKey}`
      if (seen.has(dupeKey)) {
        warnings.push(
          `Duplicate: "${anchor.anchorKey}" on route ${anchor.route} appears in both ${seen.get(dupeKey)} and ${anchor.file} — kept the first one`
        )
        continue
      }
      seen.set(dupeKey, anchor.file)
      anchors.push(anchor)
    }
    warnings.push(...result.warnings)
  }

  return { anchors, warnings }
}
