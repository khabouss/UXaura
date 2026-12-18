import { useCallback, useEffect, useRef, useState } from 'react'
import { useUXaura } from './UXauraProvider.jsx'
import { createWatcher } from './createWatcher.js'
import { rageClickTrigger, deadClickTrigger } from './triggers.js'
import { canPrompt, recordPrompt, quietFor } from './pacing.js'
import { TriggerLabel as DefaultTriggerLabel } from './TriggerLabel.jsx'
import { Toast as DefaultToast } from './Toast.jsx'
import { ChangesPill as DefaultChangesPill } from './ChangesPill.jsx'

// A stable default — defined once at module load, not per render, so
// passing no `triggers` prop doesn't restart the watcher on every render.
const DEFAULT_TRIGGERS = [rageClickTrigger(), deadClickTrigger()]

// Replaces the chat bubble. Nothing is visible until a trigger fires, a
// change was just made, or there's something active on this page — silent
// otherwise. Every piece is replaceable:
//
//   <UXauraWatcher
//     triggers={[rageClickTrigger(), myCustomTrigger]}   // add/remove freely
//     classNames={{ trigger: {...}, toast: {...}, pill: {...} }}
//     components={{ TriggerLabel: Mine, Toast: Mine, Pill: Mine }}
//   />
//
// `triggers` defaults to rage-click + dead-click if omitted. An inline array
// is fine: the watcher only restarts when the set of trigger ids changes, so
// re-renders don't throw away a trigger's in-progress state (e.g. the first
// two clicks of a rage click).
//
// Pacing: at most `maxPromptsPerSession` prompts per browser tab session,
// and after someone closes one without replying, nothing for
// `quietAfterDismissMs`. `onSignal` hears about every signal a trigger
// detects — shown or held back — for the host's own analytics.
export function UXauraWatcher({
  triggers = DEFAULT_TRIGGERS,
  classNames = {},
  components = {},
  maxPromptsPerSession = 3,
  quietAfterDismissMs = 60000,
  onSignal,
}) {
  const { activeRulesForRoute, toggleRule, lastEvent, clearLastEvent } = useUXaura()
  const [trigger, setTrigger] = useState(null)
  const triggerKey = triggers.map((t) => t.id).join('\n')

  // Read through refs so changing these never restarts the watcher.
  const showingRef = useRef(null)
  const optionsRef = useRef()
  optionsRef.current = { maxPromptsPerSession, quietAfterDismissMs, onSignal }

  useEffect(() => {
    const watcher = createWatcher({
      triggers,
      onTrigger: (t) => {
        const { maxPromptsPerSession, onSignal } = optionsRef.current
        const shown = !showingRef.current && canPrompt({ maxPromptsPerSession })
        if (onSignal) {
          try {
            onSignal({ ...t, shown })
          } catch (err) {
            console.error('[uxaura] onSignal threw', err)
          }
        }
        if (!shown) return
        recordPrompt()
        showingRef.current = t
        setTrigger(t)
      },
    })
    return () => watcher.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerKey])

  // A replacement TriggerLabel may call onDone() with no argument; that
  // counts as a dismissal, the same as closing the default one unanswered.
  const closeTrigger = useCallback((result) => {
    if (!result || !result.engaged) quietFor(optionsRef.current.quietAfterDismissMs)
    showingRef.current = null
    setTrigger(null)
  }, [])
  const turnOff = useCallback(
    (ruleId) => toggleRule(ruleId, false).catch((err) => console.error('[uxaura] failed to turn off rule', err)),
    [toggleRule]
  )

  const TriggerComponent = components.TriggerLabel || DefaultTriggerLabel
  const ToastComponent = components.Toast || DefaultToast
  const PillComponent = components.Pill || DefaultChangesPill

  return (
    <>
      {trigger && (
        <TriggerComponent trigger={trigger} onDone={closeTrigger} classNames={classNames.trigger} />
      )}

      <div className="uxa-corner" data-uxa-ui="true">
        {lastEvent && (
          <ToastComponent
            rule={lastEvent.rule}
            onUndo={() => {
              turnOff(lastEvent.rule.id)
              clearLastEvent()
            }}
            onDismiss={clearLastEvent}
            classNames={classNames.toast}
          />
        )}

        {activeRulesForRoute.length > 0 && (
          <PillComponent
            rules={activeRulesForRoute}
            onRemove={turnOff}
            classNames={classNames.pill}
          />
        )}
      </div>
    </>
  )
}
