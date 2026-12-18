# uxaura

A silent, trigger-driven watcher for React apps. It stays invisible until it
detects real friction — a rage click, a dead click, a form abandoned — then
drops a small prompt right where it happened, instead of a chat bubble
nobody opens.

No AI runs in the browser. Detection is plain JS reading DOM events; the
only network call happens if the user actually replies.

## Install

```bash
npm install uxaura
```

Works with React 18 and 19, ships TypeScript types, and is marked
`"use client"` so it can be imported straight from a Next.js App Router
layout. No runtime dependencies.

## Quick start

```jsx
import { UXauraProvider, UXauraWatcher } from 'uxaura'
import 'uxaura/styles.css'

function App() {
  return (
    <UXauraProvider
      projectKey="your-project-key"
      userId={currentUser.id}
      route={pathname}
      apiBaseUrl="https://your-server.example.com"
    >
      <YourApp />
      <UXauraWatcher />
    </UXauraProvider>
  )
}
```

`projectKey` identifies which tenant's Map/Rules/Boundaries this app talks
to — generate one from the dashboard's project screen. `UXauraProvider`
fetches and applies rules to elements by name — an `id`, a `data-testid`,
or a `data-uxa-id` if you want a dedicated hook; whichever you already have.
`UXauraWatcher` is invisible until a trigger fires, a change was just made,
or there's something active on the page to review.

`userId` should be the id your app already uses for this person. Until it's
set (say, while your auth is still loading) nothing is fetched or sent, so
anonymous visitors never end up sharing one set of rules. Rules re-sync
whenever the tab comes back into view.

`UXauraProvider` and `UXauraWatcher` are the client half of a larger system —
they expect a multi-tenant server implementing `/api/map`, `/api/rules`,
`/api/chat`, and the `/api/admin/*` dashboard endpoints, authenticated via
the `x-uxaura-project-key` header this SDK sends on every request. See the
[full project](https://github.com/khabouss/UXaura) for the reference server
and the owner dashboard.

## Finding what's on your page

`uxaura` installs a CLI too — no second package. It reads your app's own
JSX for elements that already have an `id`, `data-testid`, or `data-uxa-id`,
and uploads them as your project's Map. Nothing to add to your components.

Add a `uxaura.config.js` (or `.mjs`/`.cjs`) next to your `package.json`,
mapping each file you want scanned to the route it's rendered on — `.jsx`,
`.tsx`, `.js` and `.ts` files all work:

```js
export default {
  routes: {
    'src/pages/Home.jsx': '/',
    'src/pages/Product.jsx': '/product',
  },
}
```

Then run:

```bash
UXAURA_API_URL=https://your-server.example.com \
UXAURA_PROJECT_KEY=your-project-key \
npx uxaura scan
```

Without the env vars it just prints what it found — safe to run locally to
check first. A re-scan only adds or refreshes names; it never deletes an
anchor and never touches a lock an owner has already set in the dashboard.

## Built-in triggers

Eight ready to use, matching the frustration-signal taxonomy FullStory and
Hotjar already track in session recordings — no AI in any of them:

```jsx
import {
  rageClickTrigger,
  deadClickTrigger,
  errorClickTrigger,
  thrashedCursorTrigger,
  exitIntentTrigger,
  rageScrollTrigger,
  uTurnTrigger,
  formAbandonTrigger,
} from 'uxaura'

<UXauraWatcher triggers={[rageClickTrigger(), deadClickTrigger(), exitIntentTrigger()]} />
```

Omit `triggers` and you get `rageClickTrigger()` + `deadClickTrigger()` by
default. Passing the array inline is fine — the watcher only restarts when
the set of trigger `id`s changes, so re-renders don't reset a trigger
halfway through detecting something.

`formAbandonTrigger` only counts a form the person actually typed into;
pass `formAbandonTrigger({ requireInput: false })` to count a bare focus too.

## Pacing

The watcher is meant to be rare. By default it shows at most 3 prompts per
browser-tab session, and once someone closes a prompt without replying it
stays silent for a minute. Both are adjustable, and `onSignal` hears about
every detected signal — including the ones held back — so you can send them
to your own analytics:

```jsx
<UXauraWatcher
  maxPromptsPerSession={5}
  quietAfterDismissMs={120000}
  onSignal={({ triggerId, anchorId, shown }) => analytics.track('ux_signal', { triggerId, anchorId, shown })}
/>
```

Call `resetPacing()` (exported) to start fresh, e.g. when someone signs out.

## Writing your own trigger

A trigger is a plain object — no special API, nothing to register beyond
passing it in the array:

```js
function myTrigger({ id = 'my-trigger', prompt = 'Need help?' } = {}) {
  return {
    id,
    events: ['click'], // any DOM event name
    handleEvent(e, { fire, now, isOwnUI }) {
      // your own logic, using ordinary closures for state
      if (/* condition */ false) fire({ prompt })
    },
  }
}
```

## Styling

Every default component takes a `classNames` prop that merges over its
internal defaults:

```jsx
<UXauraWatcher
  classNames={{
    trigger: { root: 'my-trigger-card', input: 'my-input' },
    toast: { root: 'my-toast' },
    pill: { pill: 'my-pill' },
  }}
/>
```

For full control, replace a component outright:

```jsx
<UXauraWatcher components={{ TriggerLabel: MyTriggerLabel }} />
```

A replacement receives `{ trigger, onDone }` — call `onDone({ engaged: true })`
if the person replied, plain `onDone()` if they dismissed it — and can call the exported
`useUXaura()` hook itself for `sendMessage` / `toggleRule` — nothing about
the defaults is required to build your own.

## License

MIT
