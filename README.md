# UXaura

**Let your users fix the parts of your app that annoy them, by asking.**

A silent watcher spots friction in your React app (a rage click, a dead
click, an abandoned form) and asks the person, right where it happened, what's
wrong. They answer in plain words, "hide this" or "make the text bigger", and
the page changes for them alone. You decide, from a dashboard, what is never
allowed to change.

This repo is everything needed to run it yourself: the npm package
([`uxaura`](https://www.npmjs.com/package/uxaura)), the server that turns
requests into rules, the owner dashboard, and a demo shop to try it on.

**Status: early and self-hosted.** It works end to end and the SDK is
published, but there's no hosted service. You run the server (Node + Postgres
via Supabase) yourself. Changes are presentation-only (hide, show, restyle,
redirect), and the SDK is React-only. See the
[package README](packages/sdk/README.md) for an honest list of trade-offs.

## What's here

- `packages/server` — Express API, multi-tenant, Postgres-backed (Supabase).
  Every project gets its own Map, Boundaries, and Rules, isolated by a
  project API key for SDK requests and a Supabase-verified owner session for
  dashboard requests. Conversation memory stays in-memory (deliberately —
  it's short-lived by design). Three interchangeable planners turn a
  message into a proposed rule, picked with `UXAURA_BRAIN`:

  | Planner | Setup | Quality |
  |---|---|---|
  | `openai` | `OPENAI_API_KEY` | Handles free-form requests, and can call owner-registered backend tools |
  | `local` | `npm install builtin-ai -w @uxaura/server`, Node 22.18+, ~1.1 GB model download | 18 of 20 on our test set, ~1.2 s per request on a CPU; no API key, nothing leaves your server |
  | `keywords` | none (the default without a key) | Simple phrasing only, like "hide the banner" |

  Whichever planner runs, it only *proposes*. The deterministic Rulebook
  checks every proposal against the live Map and the owner's locks before
  anything is saved. A lock also overrides rules made before it.
- `packages/sdk/cli` — the scanner, shipped inside `uxaura` as the
  `uxaura scan` CLI. Reads a real app's own source (JSX or TSX) for elements
  that already have an `id`, `data-testid`, or `data-uxa-id` and uploads
  them as the project's Map. Never deletes an anchor and never touches an
  owner's lock on re-scan. Run via `npx uxaura scan` from the app's root
  once `uxaura.config.js` exists (see `apps/demo/uxaura.config.js` for a
  real example).
- `packages/sdk` — the npm-shaped library. `UXauraProvider` is the Hands: it
  fetches rules and applies them to the page. `UXauraWatcher` is invisible by
  default and only shows something when a trigger fires, a change was just
  made, or there's something active on the page to review. Published to npm
  as [`uxaura`](https://www.npmjs.com/package/uxaura) — the demo app still
  imports it via a Vite alias to source rather than the published build, so
  local changes show up immediately without a publish round-trip.

  **Triggers are plain JS, never AI.** `createWatcher.js` is a generic event
  multiplexer with no opinion on what counts as "something happened" — it
  just calls whichever trigger's `handleEvent` matches the DOM event. Eight
  built-ins ship in `triggers.js`, each one a signal marketing/UX analytics
  tools already surface from session recordings (FullStory's frustration
  signals, Hotjar's U-turns), built the exact same way a host app would
  build its own:

  | Trigger | Signal |
  |---|---|
  | `rageClickTrigger` | several clicks, same spot, fast |
  | `deadClickTrigger` | clicked something non-interactive, nothing happened |
  | `errorClickTrigger` | a click followed by a new error appearing on the page |
  | `thrashedCursorTrigger` | erratic/circular mouse movement (confusion, waiting) |
  | `exitIntentTrigger` | cursor makes a fast move off the top of the window |
  | `rageScrollTrigger` | scroll direction reversing repeatedly — searching |
  | `uTurnTrigger` | navigate away and straight back, quickly |
  | `formAbandonTrigger` | a field gets focused, then the form is left, unsubmitted |

  ```js
  <UXauraWatcher
    triggers={[rageClickTrigger(), deadClickTrigger(), myOwnTrigger]}
  />
  ```

  A trigger is `{ id, events: ['click', ...], handleEvent(e, { fire, now, isOwnUI }) }`
  — call `fire({ prompt })` when your own logic decides to. Events aren't
  limited to clicks: `wheel` for scroll signals, `mousemove`/`mouseout` for
  cursor and exit-intent signals, `focusin`/`focusout`/`submit` for forms,
  and `popstate`/`hashchange`/`uxaura:navigation` (a synthetic event this
  file dispatches by patching `pushState`/`replaceState` once, so ordinary
  SPA router navigation is covered too) for U-turns. The demo also defines
  one entirely on its own (`apps/demo/src/longHoverTrigger.js`, a hover-and-
  hold check) to prove that's a supported thing to do alongside the
  built-ins, not just a fixed set.

  **Every rendered piece is stylable or replaceable.** `TriggerLabel`,
  `Toast`, and `ChangesPill` each take a `classNames` prop that merges over
  sensible defaults — restyle any part without forking anything. For total
  control, swap the component outright:

  ```js
  <UXauraWatcher components={{ TriggerLabel: MyLabel, Toast: MyToast, Pill: MyPill }} />
  ```

  A full replacement gets a small, documented prop contract (see the JSDoc
  comment at the top of each default component) and can call the exported
  `useUXaura()` hook itself for `sendMessage` / `toggleRule` — nothing about
  the defaults is required to build your own.
- `apps/dashboard` — the owner's view: lock or unlock any named part of the
  app, with a reason shown to users who ask for it. Talks to the same
  server, live, no redeploy.
- `apps/demo` — a small React site (home page + product page) with a hero
  carousel, a filters sidebar, a promo banner, a newsletter signup form, and
  a locked price tag, all tagged with `data-uxa-id` the way the real build
  plugin would tag them. The newsletter form is a real `<form>` on purpose —
  it's what makes `errorClickTrigger` (submit an invalid email) and
  `formAbandonTrigger` (focus the field, then click away and wait) provable.

## Run it

```bash
npm install
npm run dev:server      # http://localhost:4000
npm run dev:demo        # http://localhost:5173
npm run dev:dashboard   # http://localhost:5174
```

No `OPENAI_API_KEY` needed to try it. On the demo site, click the same spot
three times fast on something non-interactive (a product thumbnail, for
example) to trigger a rage-click label, or click plain text once and wait
half a second for a dead-click label — both ask a short question right where
you clicked. Type into it like you would a chat. Try "hide the price" on the
product page to see a refusal (it's a locked anchor) — or lock something
else yourself first, from the dashboard. Reload the page to see rules
persist and re-apply on load.

To use a real planner instead of the keyword fallback, copy
`packages/server/.env.example` to `packages/server/.env` and either set
`OPENAI_API_KEY`, or set `UXAURA_BRAIN=local` and install
[builtin-ai](https://www.npmjs.com/package/builtin-ai) to run a model on
your own machine, with no API key. The demo talks to `http://localhost:4000`
unless `VITE_API_BASE_URL` says otherwise.

## What this does and doesn't prove

Proves: the loop works end to end — silent by default, ask (by trigger or
by click), plan, check against live boundaries, apply, undo, drift-safe
lookup by name not position, and an owner can change what's allowed without
a redeploy.

Doesn't attempt yet: server-pushed sync across tabs, screen-size conditions,
rate limiting on the chat endpoint, or a hosted service. The SDK-facing
routes are deliberately open to any origin (the project key is the auth); the
dashboard routes only accept `DASHBOARD_ORIGIN`.
