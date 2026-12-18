// The Hands. Applies rules to the page. Decides nothing, runs no model,
// only ever touches elements it can find by name, never by position. If it
// can't find a target, it reports drift instead of guessing.
//
// A name can come from three places, tried in order: an explicit
// data-uxa-id (if you want a dedicated hook), a plain id (the common
// case — most apps already have these for other reasons), or
// data-testid (also usually already there). No attribute is UXaura-
// specific unless you want one to be.

function escapeAttr(value) {
  return typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(value) : String(value).replace(/["\\]/g, '\\$&')
}

export function findAnchorElement(key) {
  const k = escapeAttr(key)
  return (
    document.querySelector(`[data-uxa-id="${k}"]`) ||
    document.getElementById(key) ||
    document.querySelector(`[data-testid="${k}"]`)
  )
}

// element -> Map(styleProp -> { original, applied }). Only the properties a
// rule actually set are remembered, and each is only put back if it still
// holds the value we wrote — so anything the app itself changed in the
// meantime (a React re-render with a new style prop) is left alone.
const touched = new Map()
const warnedMissing = new Set()
let redirectingTo = null

function isValidRule(rule) {
  return Boolean(rule && rule.state === 'active' && rule.when && typeof rule.when.route === 'string')
}

// Only same-origin http(s) destinations. Rules are planned server-side from
// free text, so never let one turn into a javascript: URL or an off-site hop.
function safeRedirectTarget(redirectTo) {
  if (typeof redirectTo !== 'string' || !redirectTo) return null
  try {
    const url = new URL(redirectTo, window.location.href)
    if (url.origin !== window.location.origin) return null
    return url
  } catch {
    return null
  }
}

function stylesFor(rule) {
  if (rule.action === 'hide') return { display: 'none' }
  if (rule.action === 'show') return { display: '' }
  if (rule.action === 'restyle') return (rule.params && rule.params.style) || {}
  return {}
}

// Idempotent: safe to call as often as the DOM changes. Works out what every
// targeted element should look like, undoes whatever no longer applies, and
// (re)applies the rest.
export function applyRules(rules, route) {
  const missing = []
  const desired = new Map() // element -> { prop: value }

  const active = (Array.isArray(rules) ? rules : []).filter((r) => isValidRule(r) && r.when.route === route)

  for (const rule of active) {
    if (rule.action === 'redirect') {
      const url = safeRedirectTarget(rule.params && rule.params.redirectTo)
      if (!url) {
        console.warn('[uxaura] Ignoring a redirect rule with an unsafe or invalid destination:', rule.id)
        continue
      }
      const here = window.location.pathname + window.location.search
      if (url.pathname + url.search !== here && redirectingTo !== url.href) {
        redirectingTo = url.href
        window.location.assign(url.href)
      }
      continue
    }

    const el = findAnchorElement(rule.target)
    if (!el) {
      missing.push(rule)
      continue
    }
    desired.set(el, { ...desired.get(el), ...stylesFor(rule) })
  }

  touched.forEach((props, el) => {
    const want = desired.get(el) || {}
    props.forEach((rec, prop) => {
      if (prop in want) return
      if (el.style[prop] === rec.applied) el.style[prop] = rec.original
      props.delete(prop)
    })
    if (props.size === 0 || !el.isConnected) touched.delete(el)
  })

  desired.forEach((styles, el) => {
    let props = touched.get(el)
    if (!props) touched.set(el, (props = new Map()))
    for (const [prop, value] of Object.entries(styles)) {
      const rec = props.get(prop)
      if (!rec) {
        const original = el.style[prop]
        el.style[prop] = value
        props.set(prop, { original, value, applied: el.style[prop] })
      } else if (rec.value !== value || el.style[prop] !== rec.applied) {
        el.style[prop] = value
        rec.value = value
        rec.applied = el.style[prop]
      }
    }
  })

  // Warn once per drifted rule, not on every DOM change that re-runs this.
  const newlyMissing = missing.filter((r) => !warnedMissing.has(r.id))
  newlyMissing.forEach((r) => warnedMissing.add(r.id))
  active.forEach((r) => !missing.includes(r) && warnedMissing.delete(r.id))
  if (newlyMissing.length > 0) {
    console.warn(
      '[uxaura] These rules point at parts of the page that no longer exist — drift:',
      newlyMissing.map((r) => `${r.action} ${r.target}`)
    )
  }

  return { missing }
}
