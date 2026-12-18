// The local Brain. Runs a small model inside this process via builtin-ai —
// no API key, no per-request cost, and the user's message never leaves the
// server. Opt in with UXAURA_BRAIN=local (and `npm install builtin-ai`).
//
// A 1.5B CPU model is nowhere near as capable as the OpenAI brain, so it
// gets a much narrower job: pick one of four actions and one anchor. Its output is
// grammar-constrained to exactly that shape — `target` can only ever be an
// id from this page's Map — so it can be wrong, but it can't make anything
// up. The Rulebook still checks every proposal (locks, conflicts) as usual.

const ACTIONS = ['none', 'hide', 'show', 'bigger', 'smaller']

// Same restyles the keyword brain uses, so both brains produce identical
// rules for the same request.
const RESTYLE = {
  bigger: { fontSize: '1.4em' },
  smaller: { fontSize: '0.85em' },
}

const ASK_REPLY = 'I can hide, show, or resize parts of this page. Which part would you like changed? You can also point at it.'

let shared = null
async function getAI() {
  if (!shared) {
    let BuiltinAI
    try {
      ;({ BuiltinAI } = await import('builtin-ai'))
    } catch {
      throw new Error('UXAURA_BRAIN=local needs builtin-ai: run `npm install builtin-ai -w @uxaura/server`')
    }
    shared = new BuiltinAI({ quiet: true, performance: process.env.UXAURA_LOCAL_MODEL || 'quality' })
  }
  return shared
}

// Fetch the model (~1.1 GB, once) at startup instead of on the first
// visitor's message.
export async function warmUpLocalBrain() {
  const ai = await getAI()
  await ai.prepare()
}

function buildSystemPrompt({ route, anchors, clickedAnchor, existingRules }) {
  const anchorList = anchors.map((a) => `- ${a.key}: ${a.name}${a.description ? ` — ${a.description}` : ''}`).join('\n')
  const existing = existingRules.length
    ? existingRules.map((r) => `- ${r.action} on ${r.targetName || r.target}`).join('\n')
    : '(none)'

  return [
    "You turn a website visitor's request into one change to the page they are on.",
    'Actions: "hide" removes a part they find annoying or useless, "show" brings back a part that was hidden, "bigger" and "smaller" change its text size.',
    'Use "none" for questions, greetings, and requests that are not one of those four actions (colors, dark mode, orders, accounts).',
    '',
    `Page: ${route}`,
    clickedAnchor ? `The visitor pointed at: ${clickedAnchor}` : null,
    'Parts of this page:',
    anchorList,
    '',
    'Changes already made for this visitor:',
    existing,
  ]
    .filter((line) => line !== null)
    .join('\n')
}

export async function planWithLocalBrain({ message, route, clickedAnchor, anchors, existingRules = [], history = [] }, { ai } = {}) {
  if (anchors.length === 0) {
    return { reply: "This page hasn't been mapped yet, so there's nothing I can change here." }
  }

  // Pointing at something is the strongest signal there is — don't let the
  // model second-guess it.
  const pointed = clickedAnchor && anchors.some((a) => a.key === clickedAnchor) ? [clickedAnchor] : null

  // One word ("ugh", "hi", "hide") can't name both a change and a part.
  // Left to it, a small model still picks something — ask instead.
  if (!pointed && message.trim().split(/\s+/).length < 2) return { reply: ASK_REPLY }
  const schema = {
    type: 'object',
    properties: {
      action: { enum: ACTIONS },
      target: { enum: pointed || anchors.map((a) => a.key) },
    },
    required: ['action', 'target'],
    additionalProperties: false,
  }

  // The system prompt goes inside the history, not in `system`: builtin-ai
  // 1.1.x drops `system` whenever a `history` is passed alongside it.
  const system = buildSystemPrompt({ route, anchors, clickedAnchor, existingRules })
  const engine = ai || (await getAI())
  const result = await engine.extract(message, schema, {
    history: [
      { type: 'system', text: system },
      ...history.map((m) => (m.role === 'assistant' ? { type: 'model', response: [m.content] } : { type: 'user', text: m.content })),
    ],
    temperature: 0,
    maxTokens: 48,
  })

  // The model never writes the reply: a small model's free text is where it
  // makes things up ("your order is in the promo banner"). It only picks.
  if (result.action === 'none') return { reply: ASK_REPLY }

  if (RESTYLE[result.action]) {
    return { proposal: { action: 'restyle', target: result.target, style: RESTYLE[result.action] } }
  }
  return { proposal: { action: result.action, target: result.target } }
}
