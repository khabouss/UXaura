import { useCallback, useEffect, useState } from 'react'
import { useUXaura } from './UXauraProvider.jsx'
import { createWatcher } from './createWatcher.js'
import { rageClickTrigger, deadClickTrigger } from './triggers.js'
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
export function UXauraWatcher({ triggers = DEFAULT_TRIGGERS, classNames = {}, components = {} }) {
  const { activeRulesForRoute, toggleRule, lastEvent, clearLastEvent } = useUXaura()
  const [trigger, setTrigger] = useState(null)
  const triggerKey = triggers.map((t) => t.id).join('\n')

  useEffect(() => {
    const watcher = createWatcher({
      triggers,
      onTrigger: (t) => setTrigger((prev) => prev ?? t),
    })
    return () => watcher.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerKey])

  const closeTrigger = useCallback(() => setTrigger(null), [])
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
