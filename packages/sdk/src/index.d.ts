import type { ComponentType, ReactElement, ReactNode } from 'react'

export type RuleAction = 'hide' | 'show' | 'restyle' | 'redirect'

export interface Rule {
  id: string
  state: 'active' | 'inactive' | (string & {})
  action: RuleAction
  target?: string
  targetName?: string
  when: { route: string }
  params?: { style?: Partial<CSSStyleDeclaration>; redirectTo?: string }
}

export interface ChatResponse {
  reply: string
  rule?: Rule
  alreadyActive?: boolean
  [key: string]: unknown
}

export interface UXauraContextValue {
  rules: Rule[]
  activeRulesForRoute: Rule[]
  loading: boolean
  route: string
  map: unknown
  anchorName(route: string, anchorId: string): string
  sendMessage(message: string, clickedAnchor?: string | null): Promise<ChatResponse>
  toggleRule(ruleId: string, active: boolean): Promise<Rule>
  lastEvent: { rule: Rule } | null
  clearLastEvent(): void
}

export interface UXauraProviderProps {
  projectKey: string
  /** Nothing is fetched or sent until this is set (e.g. while auth loads). */
  userId: string | number | null | undefined
  route: string
  apiBaseUrl?: string
  children?: ReactNode
}

export function UXauraProvider(props: UXauraProviderProps): ReactElement
export function useUXaura(): UXauraContextValue

// ── Triggers ────────────────────────────────────────────────────────────

export interface FiredTrigger {
  triggerId: string
  anchorId: string | null
  x: number | null
  y: number | null
  prompt: string
  [key: string]: unknown
}

export interface TriggerContext {
  fire(detail: { prompt: string; [key: string]: unknown }): void
  now(): number
  isOwnUI(el: Element | null): boolean
}

export interface Trigger {
  id: string
  events: string[]
  handleEvent(e: Event, ctx: TriggerContext): void
}

interface BaseTriggerOptions {
  id?: string
  prompt?: string
  cooldownMs?: number
}

export function rageClickTrigger(o?: BaseTriggerOptions & { count?: number; windowMs?: number; radius?: number }): Trigger
export function deadClickTrigger(o?: BaseTriggerOptions & { checkDelayMs?: number; interactiveSelector?: string }): Trigger
export function errorClickTrigger(o?: BaseTriggerOptions & { errorSelector?: string; checkDelayMs?: number }): Trigger
export function thrashedCursorTrigger(
  o?: BaseTriggerOptions & { windowMs?: number; minPathLength?: number; ratioThreshold?: number; sampleEveryMs?: number }
): Trigger
export function exitIntentTrigger(o?: BaseTriggerOptions & { edgeThreshold?: number }): Trigger
export function rageScrollTrigger(o?: BaseTriggerOptions & { reversals?: number; windowMs?: number }): Trigger
export function uTurnTrigger(o?: BaseTriggerOptions & { withinMs?: number }): Trigger
export function formAbandonTrigger(
  o?: BaseTriggerOptions & { fieldSelector?: string; abandonMs?: number; requireInput?: boolean }
): Trigger

export interface Watcher {
  addTrigger(trigger: Trigger): void
  removeTrigger(id: string): void
  stop(): void
}
/** Clear the prompt count and quiet period, e.g. when someone signs out. */
export function resetPacing(): void

export function createWatcher(options?: { triggers?: Trigger[]; onTrigger?: (t: FiredTrigger) => void }): Watcher

// ── Components ──────────────────────────────────────────────────────────

export interface TriggerLabelProps {
  trigger: FiredTrigger
  /** Pass `{ engaged: true }` if the person replied; anything else counts as a dismissal. */
  onDone(result?: { engaged: boolean }): void
  classNames?: Partial<
    Record<
      'root' | 'closeButton' | 'prompt' | 'thread' | 'message' | 'messageUser' | 'messageAssistant' | 'form' | 'input' | 'submitButton',
      string
    >
  >
}
export interface ToastProps {
  rule: Rule
  onUndo(): void
  onDismiss(): void
  classNames?: Partial<Record<'root' | 'message' | 'undoButton' | 'closeButton', string>>
}
export interface ChangesPillProps {
  rules: Rule[]
  onRemove(ruleId: string): void
  classNames?: Partial<Record<'wrap' | 'list' | 'row' | 'removeButton' | 'pill', string>>
}

export function TriggerLabel(props: TriggerLabelProps): ReactElement
export function Toast(props: ToastProps): ReactElement
export function ChangesPill(props: ChangesPillProps): ReactElement

export interface UXauraWatcherProps {
  triggers?: Trigger[]
  /** Most prompts shown per browser-tab session. Default 3. */
  maxPromptsPerSession?: number
  /** After a prompt is closed unanswered, how long to stay silent. Default 60000. */
  quietAfterDismissMs?: number
  /** Every detected signal, including ones held back by pacing — for your own analytics. */
  onSignal?: (signal: FiredTrigger & { shown: boolean }) => void
  classNames?: {
    trigger?: TriggerLabelProps['classNames']
    toast?: ToastProps['classNames']
    pill?: ChangesPillProps['classNames']
  }
  components?: {
    TriggerLabel?: ComponentType<TriggerLabelProps>
    Toast?: ComponentType<ToastProps>
    Pill?: ComponentType<ChangesPillProps>
  }
}
export function UXauraWatcher(props: UXauraWatcherProps): ReactElement
