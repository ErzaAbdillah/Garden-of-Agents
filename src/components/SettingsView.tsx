import { useState } from 'react'
import type { GardenRuntimeStatus } from '../hooks/useGardenRuntime'
import { apiFetch, hasSessionKeys, saveSessionKeys } from '../lib/gardenClient'
import type { CursorCloudAgentSummary, GeminiAgentNote } from '../types'

interface SettingsViewProps {
  status: GardenRuntimeStatus
  onKeysUpdated: (payload: {
    server?: 'local' | 'vercel'
    liveEvents?: boolean
    mode?: GardenRuntimeStatus['mode']
    geminiConfigured?: boolean
    cursorConfigured?: boolean
    geminiSource?: GardenRuntimeStatus['geminiSource']
    cursorSource?: GardenRuntimeStatus['cursorSource']
    geminiLive?: boolean
    cursorLive?: boolean
    geminiError?: string
    cursorError?: string
    geminiModel?: string
    cursorAgents?: CursorCloudAgentSummary[]
    geminiNote?: GeminiAgentNote | null
    nextIndex?: number
  }) => void
  onClearSessionKeys: () => Promise<void>
}

interface SaveKeysResponse {
  ok?: boolean
  server?: 'local' | 'vercel'
  liveEvents?: boolean
  mode?: GardenRuntimeStatus['mode']
  message?: string
  geminiConfigured?: boolean
  cursorConfigured?: boolean
  geminiSource?: GardenRuntimeStatus['geminiSource']
  cursorSource?: GardenRuntimeStatus['cursorSource']
  geminiLive?: boolean
  cursorLive?: boolean
  geminiError?: string
  cursorError?: string
  geminiModel?: string
  cursorAgents?: CursorCloudAgentSummary[]
  geminiNote?: GeminiAgentNote | null
  nextIndex?: number
}

function defaultMessage(status: GardenRuntimeStatus) {
  if (!status.serverOnline) {
    return 'API backend is offline. The dashboard is using browser simulation.'
  }
  const hostLabel = status.serverKind === 'vercel' ? 'Vercel serverless API' : 'local server'
  if (status.geminiLive && status.cursorLive) {
    return `Gemini and Cursor are live via the ${hostLabel}.`
  }
  if (status.geminiLive) {
    return `Gemini is live (${status.geminiModel || 'connected'}) via the ${hostLabel}.`
  }
  if (status.cursorLive) {
    return `Cursor Cloud is live via the ${hostLabel}. Add a Gemini key to wake experiment agents.`
  }
  if (status.geminiError) {
    return `Gemini error: ${status.geminiError}`
  }
  if (status.cursorError) {
    return `Cursor error: ${status.cursorError}`
  }
  return status.serverKind === 'vercel'
    ? 'Paste a Gemini or Cursor API key below to verify and use it via Vercel serverless functions (or set GEMINI_API_KEY / CURSOR_API_KEY in Vercel env).'
    : 'Demo simulation is active. Store a Gemini key to run experiment agents, or a Cursor key to list Cloud Agents.'
}

function keyPlaceholder(configured: boolean, source: GardenRuntimeStatus['geminiSource'], serverKind: GardenRuntimeStatus['serverKind']) {
  if (configured) {
    if (source === 'env') {
      return 'Configured via Vercel environment variable'
    }
    if (source === 'session') {
      return 'Active for this browser session (proxied via /api)'
    }
    return 'Configured on the local server'
  }
  return serverKind === 'vercel'
    ? 'Paste key (verified via /api, kept for this tab)'
    : 'Stored on the local server only'
}

export function SettingsView({ status, onKeysUpdated, onClearSessionKeys }: SettingsViewProps) {
  const [geminiApiKey, setGeminiApiKey] = useState('')
  const [cursorApiKey, setCursorApiKey] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const note = message || defaultMessage(status)
  const sessionFlags = hasSessionKeys()
  const isVercel = status.serverKind === 'vercel'

  const runtimeLabel =
    status.geminiLive && status.cursorLive
      ? 'Gemini and Cursor live'
      : status.geminiLive
        ? `Gemini connected${status.geminiModel ? ` (${status.geminiModel})` : ''}`
        : status.cursorLive
          ? 'Cursor Cloud connected'
          : status.serverKind === 'vercel'
            ? 'Vercel serverless simulation'
            : status.mode === 'simulation'
              ? 'Local server simulation'
              : 'Browser fallback simulation'

  return (
    <section className="panel-view">
      <header>
        <p className="eyebrow">Settings</p>
        <h2>Runtime for the first experiment</h2>
      </header>
      <form
        className="settings-form"
        onSubmit={(event) => {
          event.preventDefault()
          const trimmedGemini = geminiApiKey.trim()
          const trimmedCursor = cursorApiKey.trim()
          if (!trimmedGemini && !trimmedCursor) {
            setMessage('Paste a Gemini or Cursor API key first, then save.')
            return
          }

          setSaving(true)
          setMessage(isVercel ? 'Verifying keys via Vercel serverless API…' : 'Saving keys on the local server…')
          void apiFetch('/api/keys', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ geminiApiKey: trimmedGemini, cursorApiKey: trimmedCursor }),
          })
            .then(async (response) => {
              const body = (await response.json()) as SaveKeysResponse
              const usedVercel = body.server === 'vercel' || isVercel

              if (usedVercel) {
                if (trimmedGemini && body.geminiLive) {
                  saveSessionKeys({ geminiApiKey: trimmedGemini })
                  setGeminiApiKey('')
                }
                if (trimmedCursor && body.cursorLive) {
                  saveSessionKeys({ cursorApiKey: trimmedCursor })
                  setCursorApiKey('')
                }
              } else if (response.ok) {
                setGeminiApiKey('')
                setCursorApiKey('')
              }

              onKeysUpdated(body)

              if (body.message) {
                setMessage(body.message)
                return
              }

              const liveBits = [
                body.geminiLive
                  ? `Gemini live${body.geminiModel ? ` (${body.geminiModel})` : ''}`
                  : body.geminiError
                    ? `Gemini error: ${body.geminiError}`
                    : body.geminiConfigured
                      ? 'Gemini key stored'
                      : null,
                body.cursorLive
                  ? 'Cursor live'
                  : body.cursorError
                    ? `Cursor error: ${body.cursorError}`
                    : body.cursorConfigured
                      ? 'Cursor key stored'
                      : null,
              ].filter(Boolean)

              setMessage(
                liveBits.length > 0
                  ? liveBits.join(' · ')
                  : usedVercel
                    ? 'Keys verified through Vercel serverless API.'
                    : 'Keys saved on the local server.',
              )
            })
            .catch(() => {
              setMessage('Could not reach the API backend. Please check your connection and try again.')
            })
            .finally(() => {
              setSaving(false)
            })
        }}
      >
        <label>
          Runtime mode
          <input value={runtimeLabel} readOnly />
        </label>
        <label>
          Experiment provider
          <input value="Gemini" readOnly />
        </label>
        <label>
          Gemini API key
          <input
            type="password"
            value={geminiApiKey}
            placeholder={keyPlaceholder(status.geminiConfigured, status.geminiSource, status.serverKind)}
            onChange={(event) => setGeminiApiKey(event.target.value)}
          />
        </label>
        <label>
          Cursor API key
          <input
            type="password"
            value={cursorApiKey}
            placeholder={keyPlaceholder(status.cursorConfigured, status.cursorSource, status.serverKind)}
            onChange={(event) => setCursorApiKey(event.target.value)}
          />
        </label>
        <label>
          Cloud Agent launch
          <input value="Orchestrator creates Cloud Agents directly" readOnly />
        </label>
        <div className="dialog-actions">
          <button type="submit" className="primary-btn" disabled={saving}>
            {saving
              ? isVercel
                ? 'Verifying keys…'
                : 'Saving keys…'
              : isVercel
                ? 'Verify & save keys for session'
                : 'Save keys on local server'}
          </button>
          {isVercel && (sessionFlags.gemini || sessionFlags.cursor) ? (
            <button
              type="button"
              className="ghost-btn"
              disabled={saving}
              onClick={() => {
                void onClearSessionKeys().then(() => {
                  setGeminiApiKey('')
                  setCursorApiKey('')
                  setMessage('Cleared session keys from this browser tab.')
                })
              }}
            >
              Clear session keys
            </button>
          ) : null}
        </div>
        <p className="form-note">{note}</p>
      </form>
    </section>
  )
}
