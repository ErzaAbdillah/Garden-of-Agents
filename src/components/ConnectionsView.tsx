import { useState } from 'react'
import type { GardenRuntimeStatus } from '../hooks/useGardenRuntime'
import type { CursorGardenState, GeminiGardenState, OrchestratorGardenState } from '../types'

interface ConnectionsViewProps {
  status: GardenRuntimeStatus
  cursor: CursorGardenState
  gemini: GeminiGardenState
  orchestrator: OrchestratorGardenState
}

export function ConnectionsView({ status, cursor, gemini, orchestrator }: ConnectionsViewProps) {
  const [message, setMessage] = useState('Select a Cloud Agent to stream its latest run.')
  const [geminiMessage, setGeminiMessage] = useState('Run a Gemini pass to wake the next experiment agent.')
  const [followUp, setFollowUp] = useState('Continue the garden mission and report the next change.')
  const [controlMessage, setControlMessage] = useState('Follow-up and cancel stay on the local server.')
  const [selectedAgentId, setSelectedAgentId] = useState('')
  const runActive =
    cursor.run?.status === 'running' ||
    cursor.run?.status === 'creating' ||
    cursor.run?.status === 'CREATING' ||
    cursor.run?.status === 'RUNNING'
  const followUpAgentId =
    selectedAgentId || cursor.run?.agentId || orchestrator.launchedAgentId || cursor.agents[0]?.id || ''

  return (
    <section className="panel-view">
      <header>
        <p className="eyebrow">Connections</p>
        <h2>Providers for the first live grove</h2>
      </header>
      <div className="card-grid">
        <article className="info-card">
          <span className="source-pill orchestrator">Demo vs live</span>
          <strong>
            {status.geminiLive && status.cursorLive
              ? 'Live grove'
              : status.geminiLive || status.cursorLive
                ? 'Partial live mode'
                : 'Demo simulation'}
          </strong>
          <p>
            Demo mode keeps the garden moving without provider keys. Live mode starts only after the
            local server confirms Gemini or Cursor.
          </p>
          <small>
            Server {status.serverOnline ? 'online' : 'offline'} · Gemini{' '}
            {status.geminiLive ? 'live' : 'demo'} · Cursor {status.cursorLive ? 'live' : 'demo'}
          </small>
        </article>
        <article className="info-card">
          <span className="source-pill orchestrator">Local server</span>
          <strong>{status.serverOnline ? 'Online' : 'Offline'}</strong>
          <p>Live garden events come from the local server. If it is offline, the browser keeps a simulation running.</p>
          <small>{status.mode === 'offline-simulation' ? 'Browser fallback simulation' : 'Streaming garden events'}</small>
        </article>
        <article className="info-card">
          <span className="source-pill gemini">Gemini</span>
          <strong>{status.geminiLive ? 'Connected' : status.geminiConfigured ? 'Key stored, not live yet' : 'Waiting for a server key'}</strong>
          <p>The local server runs planning, research, writing, and review agents through Gemini without exposing the API key.</p>
          <small>
            {status.geminiLive
              ? `Using ${status.geminiModel || gemini.model}`
              : status.geminiError || 'Key not configured yet'}
          </small>
        </article>
        <article className="info-card">
          <span className="source-pill cursor-cloud">Cursor Cloud</span>
          <strong>{status.cursorLive ? 'Connected' : status.cursorConfigured ? 'Key stored, not live yet' : 'Waiting for a server key'}</strong>
          <p>The local server lists Cloud Agents, launches new ones, and streams runs without exposing the API key.</p>
          <small>
            {status.cursorLive
              ? `${cursor.agents.length} Cloud Agents listed`
              : status.cursorError || 'Scheduled connection is ready once a key is stored'}
          </small>
        </article>
      </div>

      <div className="cursor-board">
        <article className="info-card">
          <strong>Orchestrator</strong>
          <p>{orchestrator.thought}</p>
          <small>
            {orchestrator.phase}
            {orchestrator.launchedAgentId ? ` · ${orchestrator.launchedAgentId}` : ''}
          </small>
        </article>
        <article className="info-card">
          <strong>Gemini experiment pass</strong>
          <p>
            {gemini.notes[0]
              ? `${gemini.notes[0].agentId}: ${gemini.notes[0].thought}`
              : 'Each pass asks one Gemini agent for a short thought, task, and knowledge note.'}
          </p>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              setGeminiMessage('Running a Gemini pass…')
              void fetch('/api/gemini/pass', { method: 'POST' })
                .then(async (response) => {
                  const body = (await response.json()) as { message?: string }
                  setGeminiMessage(body.message ?? 'Gemini pass finished.')
                })
                .catch(() => {
                  setGeminiMessage('Could not reach the local server to run a Gemini pass.')
                })
            }}
          >
            Run Gemini pass
          </button>
          <small>{geminiMessage}</small>
        </article>
        <article className="info-card">
          <strong>Cloud Agents</strong>
          {cursor.agents.length === 0 ? (
            <p>No Cloud Agents are listed yet. Store a Cursor key, then refresh happens on the local server.</p>
          ) : (
            <div className="cursor-agent-list">
              {cursor.agents.map((agent) => (
                <button
                  key={agent.id}
                  type="button"
                  className={selectedAgentId === agent.id ? 'ghost-btn selected' : 'ghost-btn'}
                  onClick={() => {
                    setSelectedAgentId(agent.id)
                    void fetch('/api/cursor/watch', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ agentId: agent.id }),
                    })
                      .then(async (response) => {
                        const body = (await response.json()) as { message?: string }
                        setMessage(body.message ?? 'Watch request finished.')
                      })
                      .catch(() => {
                        setMessage('Could not reach the local server to stream that run.')
                      })
                  }}
                >
                  {agent.name} · {agent.status}
                </button>
              ))}
            </div>
          )}
          <small>{message}</small>
        </article>
        <article className="info-card">
          <strong>Run stream</strong>
          {cursor.run ? (
            <>
              <p>
                {cursor.run.agentId} · {cursor.run.status}
              </p>
              <pre className="stream-log">{cursor.run.lines.join('\n') || 'Waiting for run events…'}</pre>
            </>
          ) : (
            <p>Launch a Cloud Agent or stream an existing run to see live events here.</p>
          )}
          <label className="control-stack">
            Follow-up
            <textarea
              rows={3}
              value={followUp}
              onChange={(event) => setFollowUp(event.target.value)}
            />
          </label>
          <div className="dialog-actions">
            <button
              type="button"
              className="ghost-btn"
              disabled={!runActive}
              title={runActive ? 'Cancel the active Cloud Agent run' : 'Cancel is available while a run is active'}
              onClick={() => {
                void fetch('/api/cursor/cancel', { method: 'POST' })
                  .then(async (response) => {
                    const body = (await response.json()) as { message?: string }
                    setControlMessage(body.message ?? 'Cancel request finished.')
                  })
                  .catch(() => {
                    setControlMessage('Could not reach the local server to cancel the run.')
                  })
              }}
            >
              Cancel run
            </button>
            <button
              type="button"
              className="primary-btn"
              disabled={runActive || !followUpAgentId}
              title={
                followUpAgentId
                  ? 'Send a follow-up to the selected Cloud Agent'
                  : 'Select a Cloud Agent before sending a follow-up'
              }
              onClick={() => {
                void fetch('/api/cursor/follow-up', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    agentId: followUpAgentId,
                    message: followUp,
                  }),
                })
                  .then(async (response) => {
                    const body = (await response.json()) as { message?: string }
                    setControlMessage(body.message ?? 'Follow-up request finished.')
                  })
                  .catch(() => {
                    setControlMessage('Could not reach the local server to send the follow-up.')
                  })
              }}
            >
              Send follow-up
            </button>
          </div>
          <small>
            {runActive
              ? controlMessage
              : followUpAgentId
                ? `${controlMessage} Target: ${followUpAgentId}`
                : 'Select a Cloud Agent first. Cancel stays off until a run is active.'}
          </small>
        </article>
        <article className="info-card">
          <strong>IDE session hooks</strong>
          {cursor.ideSessions.length === 0 ? (
            <p>Project hooks post session events to the local server when Cursor starts or finishes a session.</p>
          ) : (
            <ul className="hook-list">
              {cursor.ideSessions.slice(0, 6).map((event) => (
                <li key={event.id}>
                  {event.event} · {event.sessionId}
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
    </section>
  )
}
