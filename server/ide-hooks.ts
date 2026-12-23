import type { IdeSessionEvent } from '../src/types'

const MAX_EVENTS = 24
const events: IdeSessionEvent[] = []

function asString(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function clip(value: string, max = 140) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}

export function recordIdeHook(payload: Record<string, unknown>) {
  const event = asString(payload.hookEventName) || asString(payload.hook_event_name) || 'unknown'
  const sessionId =
    asString(payload.sessionId) ||
    asString(payload.session_id) ||
    asString(payload.conversationId) ||
    asString(payload.conversation_id) ||
    'unknown'
  const model = asString(payload.model)
  const mode = asString(payload.composerMode) || asString(payload.composer_mode)
  const detailParts = [mode, model].filter(Boolean)

  const next: IdeSessionEvent = {
    id: `${Date.now()}-${events.length}`,
    at: Date.now(),
    event: clip(event, 40),
    sessionId: clip(sessionId, 64),
    detail: clip(detailParts.join(' · ') || 'IDE session event'),
  }

  events.unshift(next)
  if (events.length > MAX_EVENTS) {
    events.length = MAX_EVENTS
  }

  return next
}

export function listIdeSessions() {
  return events.map((event) => ({ ...event }))
}
