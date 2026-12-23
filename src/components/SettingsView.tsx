import { useState } from 'react'
import type { GardenRuntimeStatus } from '../hooks/useGardenRuntime'

interface SettingsViewProps {
  status: GardenRuntimeStatus
}

function defaultMessage(status: GardenRuntimeStatus) {
  if (!status.serverOnline) {
    return 'Local server is offline. The dashboard is using browser simulation.'
  }
  if (status.geminiLive && status.cursorLive) {
    return 'Gemini and Cursor are connected through the local server.'
  }
  if (status.geminiLive) {
    return 'Gemini is connected through the local server. Store a Gemini key to run experiment agents.'
  }
  if (status.cursorLive) {
    return 'Cursor Cloud is connected through the local server. Store a Gemini key to run experiment agents.'
  }
  return 'Demo simulation is active. Store a Gemini key to run experiment agents, or a Cursor key to list Cloud Agents.'
}

export function SettingsView({ status }: SettingsViewProps) {
  const [geminiApiKey, setGeminiApiKey] = useState('')
  const [cursorApiKey, setCursorApiKey] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const note = message || defaultMessage(status)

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
          if (!geminiApiKey.trim() && !cursorApiKey.trim()) {
            setMessage('Paste a Gemini or Cursor API key first, then save.')
            return
          }

          setSaving(true)
          setMessage('Saving keys on the local server…')
          void fetch('/api/keys', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ geminiApiKey, cursorApiKey }),
          })
            .then(async (response) => {
              const body = (await response.json()) as {
                message?: string
                geminiConfigured?: boolean
                cursorConfigured?: boolean
                geminiLive?: boolean
                cursorLive?: boolean
              }
              setGeminiApiKey('')
              setCursorApiKey('')
              const liveBits = [
                body.geminiLive ? 'Gemini live' : body.geminiConfigured ? 'Gemini key stored' : null,
                body.cursorLive ? 'Cursor live' : body.cursorConfigured ? 'Cursor key stored' : null,
              ].filter(Boolean)
              setMessage(
                liveBits.length > 0
                  ? `Saved on the local server. ${liveBits.join(' · ')}.`
                  : (body.message ?? 'Keys saved on the local server.'),
              )
            })
            .catch(() => {
              setMessage('Could not reach the local server. Keys were not stored in the browser.')
            })
            .finally(() => {
              setSaving(false)
            })
        }}
      >
        <label>
          Runtime mode
          <input
            value={
              status.geminiLive && status.cursorLive
                ? 'Gemini and Cursor live'
                : status.geminiLive
                  ? 'Gemini connected'
                  : status.cursorLive
                    ? 'Cursor Cloud connected'
                    : status.mode === 'simulation'
                      ? 'Local server simulation'
                      : 'Browser fallback simulation'
            }
            readOnly
          />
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
            placeholder={status.geminiConfigured ? 'Configured on the local server' : 'Stored on the local server only'}
            onChange={(event) => setGeminiApiKey(event.target.value)}
          />
        </label>
        <label>
          Cursor API key
          <input
            type="password"
            value={cursorApiKey}
            placeholder={status.cursorConfigured ? 'Configured on the local server' : 'Stored on the local server only'}
            onChange={(event) => setCursorApiKey(event.target.value)}
          />
        </label>
        <label>
          Cloud Agent launch
          <input value="Orchestrator creates Cloud Agents directly" readOnly />
        </label>
        <button type="submit" className="primary-btn" disabled={saving}>
          {saving ? 'Saving keys…' : 'Save keys on local server'}
        </button>
        <p className="form-note">{note}</p>
      </form>
    </section>
  )
}
