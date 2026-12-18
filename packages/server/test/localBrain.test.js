import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planWithLocalBrain } from '../src/localBrain.js'

const anchors = [
  { key: 'promo-banner', name: 'Promo Banner', description: 'Summer sale strip' },
  { key: 'product-grid', name: 'Product Grid', description: '' },
]

// Stands in for builtin-ai: records what it was asked, answers with a fixed pick.
function fakeAI(answer) {
  const calls = []
  return {
    calls,
    async extract(text, schema, options) {
      calls.push({ text, schema, options })
      return answer
    },
  }
}

const plan = (input, ai) => planWithLocalBrain({ route: '/', anchors, existingRules: [], history: [], ...input }, { ai })

test('maps a pick to a proposal the Rulebook understands', async () => {
  assert.deepEqual(await plan({ message: 'hide the sale strip' }, fakeAI({ action: 'hide', target: 'promo-banner' })), {
    proposal: { action: 'hide', target: 'promo-banner' },
  })
  assert.deepEqual(await plan({ message: 'make products bigger' }, fakeAI({ action: 'bigger', target: 'product-grid' })), {
    proposal: { action: 'restyle', target: 'product-grid', style: { fontSize: '1.4em' } },
  })
})

test('constrains the target to the ids on this page, or to what was pointed at', async () => {
  const ai = fakeAI({ action: 'hide', target: 'promo-banner' })
  await plan({ message: 'hide the banner' }, ai)
  assert.deepEqual(ai.calls[0].schema.properties.target.enum, ['promo-banner', 'product-grid'])

  await plan({ message: 'hide this', clickedAnchor: 'product-grid' }, ai)
  assert.deepEqual(ai.calls[1].schema.properties.target.enum, ['product-grid'])
})

test('never lets the model write the reply', async () => {
  const { reply } = await plan({ message: 'where is my order?' }, fakeAI({ action: 'none', target: 'promo-banner' }))
  assert.match(reply, /hide, show, or resize/)
})

test('asks instead of guessing on a one-word message', async () => {
  const ai = fakeAI({ action: 'hide', target: 'promo-banner' })
  const result = await plan({ message: 'ugh' }, ai)
  assert.ok(result.reply)
  assert.equal(ai.calls.length, 0)
})

test('passes the system prompt inside the history, with the conversation after it', async () => {
  const ai = fakeAI({ action: 'none', target: 'promo-banner' })
  await plan(
    {
      message: 'the banner',
      history: [
        { role: 'user', content: 'hide something' },
        { role: 'assistant', content: 'Which part?' },
      ],
    },
    ai
  )
  const { history, system } = ai.calls[0].options
  assert.equal(system, undefined)
  assert.equal(history[0].type, 'system')
  assert.match(history[0].text, /promo-banner: Promo Banner/)
  assert.deepEqual(history.slice(1), [
    { type: 'user', text: 'hide something' },
    { type: 'model', response: ['Which part?'] },
  ])
})

test('does not call the model for a page with no anchors', async () => {
  const ai = fakeAI({ action: 'hide', target: 'x' })
  const result = await planWithLocalBrain({ message: 'hide the banner', route: '/', anchors: [] }, { ai })
  assert.ok(result.reply)
  assert.equal(ai.calls.length, 0)
})
