# uxaura

**Let your users fix the parts of your app that annoy them, by asking.**

Someone rage-clicks your promo banner. Instead of leaving, they see a small
prompt right where they clicked: *"Is something wrong here?"* They type
*"hide this"*, and it's gone, for them only. Your code doesn't change, you
don't ship anything, and you stay in control of what can and can't be touched.

```bash
npm install uxaura
```

- **Silent until it matters.** No chat bubble in the corner. The prompt only
  appears when someone runs into real friction: a rage click, a dead click,
  an abandoned form. Then it gets out of the way.
- **Personal, not global.** Each change applies to that one person: hide,
  show, resize, or redirect. Everyone else sees your app exactly as you built it.
- **You set the limits.** Lock any part of the page from the dashboard
  ("the price stays visible") and people who ask get your reason instead. It
  takes effect immediately, with no redeploy.
- **Nothing to tag.** It finds elements by the `id`s and `data-testid`s you
  already have. A CLI reads your JSX/TSX to list them.
- **Small and dependency-free.** About 7 KB of JS and 1.4 KB of CSS
  (minified + gzipped), no runtime dependencies, React 18 and 19, TypeScript
  types included, works in the Next.js App Router.

## Is this for you? An honest list

**What it is good at:** letting each person remove or reshape the bits of
your UI that get in *their* way (banners, sidebars, popups, text size), and
showing you where people struggle while doing it.

**What it won't do:**

- **You need to run the server.** The SDK is the client half. It talks to the
  [UXaura server](https://github.com/khabouss/UXaura) (Node + Postgres),
  which you host yourself. There is no hosted service right now.
- **It changes presentation, not behavior.** Hide, show, restyle, redirect.
  It can't fix a bug, add a feature, or change your data.
- **Rules apply after your page renders.** A hidden element can briefly
  flash on page load before the person's rules are applied.
- **Triggers are heuristics.** A rage click on a quantity stepper is someone
  in a hurry, not someone in trouble. The built-ins are tuned to avoid
  false alarms, and pacing (below) keeps mistakes cheap, but none of them
  reads minds.
- **Understanding requests depends on the server's planner.** With an OpenAI
  key it handles free-form requests well. The fully local planner (no API key,
  via [builtin-ai](https://www.npmjs.com/package/builtin-ai)) got 18 of 20
  test requests right, at about 1.2 s each on a CPU. It sometimes reads a
  vague complaint ("this page is confusing") as "hide something", which the
  person can undo in one click. The zero-setup keyword planner only follows
  simple phrasing like "hide the banner".
- **React only**, and still 0.x: expect API changes between minor versions.

**What leaves the browser:** the person's message, the current route, your
`userId` for them, and the id of the element they pointed at. That's all, and
only when they actually reply. There's no session recording and no DOM
snapshots. Detection runs entirely in the browser, in plain JavaScript.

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
      apiBaseUrl="https://your-uxaura-server.example.com"
    >
      <YourApp />
      <UXauraWatcher />
    </UXauraProvider>
  )
}
```

- `projectKey` comes from the dashboard's project screen.
- `userId` is whatever id your app already uses for this person. Until it's
  set (while your auth is loading, say), nothing is fetched or sent, so
  anonymous visitors never share one set of rules.
- `route` is the current path. Rules are per page.

`UXauraProvider` fetches this person's rules and applies them to elements by
name: an `id`, a `data-testid`, or a `data-uxa-id` if you want a dedicated
hook. It re-applies them when content renders late, and re-syncs when the tab
comes back into view. `UXauraWatcher` shows nothing until a trigger fires, a
change was just made, or there's an active change on the page to review.

## Map your page

The `uxaura` CLI reads your components for elements that already have an
`id`, `data-testid` or `data-uxa-id`, and uploads them as your project's Map.
That's the list of parts people can ask about. Point it at your page files
with a `uxaura.config.js` (`.mjs`/`.cjs` work too):

```js
export default {
  routes: {
    'src/pages/Home.tsx': '/',
    'src/pages/Product.tsx': '/product',
  },
}
```

```bash
npx uxaura scan    # dry run: prints what it found
UXAURA_API_URL=https://your-uxaura-server.example.com UXAURA_PROJECT_KEY=your-project-key npx uxaura scan
```

It reads `.jsx`, `.tsx`, `.js` and `.ts`. A re-scan only adds or refreshes
names: it never deletes one, and never touches a lock you set in the dashboard.
Give a part a friendlier name with `data-uxa-name="Shopping cart"` or an
`aria-label`.

## Triggers

Eight built-ins, matching the frustration signals session-replay tools like
FullStory and Hotjar report:

| Trigger | Fires when |
| --- | --- |
| `rageClickTrigger` | several fast clicks on the same spot |
| `deadClickTrigger` | a click on something that isn't clickable, and nothing happens |
| `errorClickTrigger` | a click is followed by a new error message on the page |
| `thrashedCursorTrigger` | the mouse moves erratically, in circles |
| `exitIntentTrigger` | the cursor heads fast for the top of the window |
| `rageScrollTrigger` | scrolling keeps reversing direction, as if searching |
| `uTurnTrigger` | the person navigates away and straight back |
| `formAbandonTrigger` | someone types into a form, then leaves it unsubmitted |

```jsx
import { rageClickTrigger, deadClickTrigger, formAbandonTrigger } from 'uxaura'

<UXauraWatcher triggers={[rageClickTrigger(), deadClickTrigger(), formAbandonTrigger()]} />
```

The default is rage click + dead click. Every trigger takes options (`prompt`,
`cooldownMs`, thresholds); see the TypeScript types. Passing the array inline
is fine: the watcher only restarts when the set of trigger `id`s changes.

### Write your own

A trigger is a plain object, with nothing to register:

```js
function longHoverTrigger({ id = 'long-hover', prompt = 'Need help with this?' } = {}) {
  let timer
  return {
    id,
    events: ['mouseover', 'mouseout'], // any DOM event
    handleEvent(e, { fire }) {
      clearTimeout(timer)
      if (e.type === 'mouseover') timer = setTimeout(() => fire({ prompt }), 3000)
    },
  }
}
```

## Pacing

The watcher is meant to be rare. By default it shows at most **3 prompts per
browser-tab session**, and after someone closes one without replying it stays
**silent for a minute**. `onSignal` hears about every detected signal,
including the ones held back, so you can count them in your own analytics:

```jsx
<UXauraWatcher
  maxPromptsPerSession={5}
  quietAfterDismissMs={120000}
  onSignal={({ triggerId, anchorId, shown }) => analytics.track('ux_signal', { triggerId, anchorId, shown })}
/>
```

`resetPacing()` starts fresh, for example on sign-out.

## Make it look like your app

Every piece takes a `classNames` prop that merges over the defaults:

```jsx
<UXauraWatcher
  classNames={{
    trigger: { root: 'my-card', input: 'my-input' },
    toast: { root: 'my-toast' },
    pill: { pill: 'my-pill' },
  }}
/>
```

Or replace a piece entirely:

```jsx
<UXauraWatcher components={{ TriggerLabel: MyPrompt, Toast: MyToast, Pill: MyPill }} />
```

A replacement prompt receives `{ trigger, onDone }`. Call
`onDone({ engaged: true })` if the person replied, or plain `onDone()` if
they dismissed it. It can use the exported `useUXaura()` hook for
`sendMessage` and `toggleRule`.

## License

MIT
