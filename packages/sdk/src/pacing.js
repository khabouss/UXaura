// How often the watcher is allowed to speak up. A prompt someone closed
// without answering is a "not now" — respect it for a while instead of
// popping the next one a few seconds later. Kept in sessionStorage so a
// reload doesn't reset it, and in memory when storage isn't available
// (private mode, sandboxed iframes).

const KEY = 'uxaura:pacing'
let memory = { shown: 0, quietUntil: 0 }

function read() {
  try {
    const raw = window.sessionStorage.getItem(KEY)
    if (raw) memory = { ...memory, ...JSON.parse(raw) }
  } catch {
    // storage unavailable — the in-memory copy is all we have
  }
  return memory
}

function write(next) {
  memory = next
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
}

export function canPrompt({ maxPromptsPerSession }) {
  const state = read()
  return Date.now() >= state.quietUntil && state.shown < maxPromptsPerSession
}

export function recordPrompt() {
  const state = read()
  write({ ...state, shown: state.shown + 1 })
}

export function quietFor(ms) {
  const state = read()
  write({ ...state, quietUntil: Date.now() + ms })
}

// For tests, and for hosts that want to start fresh (e.g. on sign-out).
export function resetPacing() {
  write({ shown: 0, quietUntil: 0 })
}
