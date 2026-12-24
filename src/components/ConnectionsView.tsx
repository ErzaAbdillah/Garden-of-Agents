import { useEffect, useState } from 'react'
import type { GardenRuntimeStatus } from '../hooks/useGardenRuntime'
import { apiFetch } from '../lib/gardenClient'
import type {
  CursorGardenState,
  CursorRunTrace,
  GardenAgent,
  GeminiAgentNote,
  GeminiGardenState,
  OrchestratorGardenState,
} from '../types'

interface ConnectionsViewProps {
  agents: GardenAgent[]
  status: GardenRuntimeStatus
  cursor: CursorGardenState
  gemini: GeminiGardenState
  orchestrator: OrchestratorGardenState
  geminiNextIndex: number
  onGeminiNote: (notes: GeminiAgentNote[], model?: string, nextIndex?: number) => void
  onCursorRun: (run: CursorRunTrace | null) => void
  onRefreshAgents: () => Promise<unknown>
}

export function ConnectionsView({
  agents,
  status,
  cursor,
  gemini,
  orchestrator,
  geminiNextIndex,
  onGeminiNote,
  onCursorRun,
  onRefreshAgents,
}: ConnectionsViewProps) {
  const [message, setMessage] = useState('Select a Cloud Agent to inspect its latest run.')
  const [geminiMessage, setGeminiMessage] = useState('Run a Gemini pass to wake the next experiment agent.')
  const [followUp, setFollowUp] = useState('Continue the garden mission and report the next change.')
  const [controlMessage, setControlMessage] = useState('Follow-up and cancel run through the API backend.')
  const [selectedAgentId, setSelectedAgentId] = useState('')
  const [geminiBusy, setGeminiBusy] = useState(false)
  const [watchBusy, setWatchBusy] = useState(false)
  const runActive =
    cursor.run?.status === 'running' ||
    cursor.run?.status === 'creating' ||
    cursor.run?.status === 'CREATING' ||
    cursor.run?.status === 'RUNNING'
  const followUpAgentId =
    selectedAgentId || cursor.run?.agentId || orchestrator.launchedAgentId || cursor.agents[0]?.id || ''
  const isVercel = status.serverKind === 'vercel'

  useEffect(() => {
    if (!isVercel || !runActive || !cursor.run?.agentId) {
      return
    }
    const agentId = cursor.run.agentId
    const timer = window.setInterval(() => {
      void apiFetch('/api/cursor/watch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId }),
      })
        .then(async (response) => {
          if (!response.ok) {
            return
          }
          const body = (await response.json()) as { run?: CursorRunTrace }
          if (body.run) {
            onCursorRun(body.run)
          }
        })
        .catch(() => {
          // Ignore transient polling failures.
        })
    }, 8000)

    return () => window.clearInterval(timer)
  }, [cursor.run?.agentId, isVercel, onCursorRun, runActive])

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
            Demo mode keeps the garden moving without provider keys. Live mode starts once the API
            backend confirms Gemini or Cursor.
          </p>
          <small>
            Backend {status.serverOnline ? (isVercel ? 'vercel serverless' : 'local online') : 'offline'} ·
            Gemini {status.geminiLive ? 'live' : 'demo'} · Cursor {status.cursorLive ? 'live' : 'demo'}
          </small>
        </article>
        <article className="info-card">
          <span className="source-pill orchestrator">API backend</span>
          <strong>{status.serverOnline ? (isVercel ? 'Vercel online' : 'Local online') : 'Offline'}</strong>
          <p>
            {isVercel
              ? 'Requests are proxied through Vercel serverless functions. Live updates happen on demand without keeping idle streams open.'
              : 'Live garden events come from the local server. If it is offline, the browser keeps a simulation running.'}
          </p>
          <small>
            {status.mode === 'offline-simulation'
              ? 'Browser fallback simulation'
              : isVercel
                ? 'Serverless API mode'
                : 'Streaming garden events'}
          </small>
        </article>
        <article className="info-card">
          <span className="source-pill gemini">Gemini</span>
          <strong>
            {status.geminiLive
              ? 'Connected'
              : status.geminiConfigured
                ? 'Key stored, not live yet'
                : 'Waiting for a key'}
          </strong>
          <p>
            The API backend runs planning, research, writing, and review agents through Gemini.
          </p>
          <small>
            {status.geminiLive
              ? `Using ${status.geminiModel || gemini.model} (${status.geminiSource})`
              : status.geminiError || 'Configure in Settings or GEMINI_API_KEY env'}
          </small>
        </article>
        <article className="info-card">
          <span className="source-pill cursor-cloud">Cursor Cloud</span>
          <strong>
            {status.cursorLive
              ? 'Connected'
              : status.cursorConfigured
                ? 'Key stored, not live yet'
                : 'Waiting for a key'}
          </strong>
          <p>
            The API backend lists Cloud Agents, launches new ones, and inspects runs.
          </p>
          <small>
            {status.cursorLive
              ? `${cursor.agents.length} Cloud Agents listed (${status.cursorSource})`
              : status.cursorError || 'Configure in Settings or CURSOR_API_KEY env'}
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
            disabled={geminiBusy || !status.serverOnline}
            onClick={() => {
              setGeminiBusy(true)
              setGeminiMessage('Running a Gemini pass…')
              void apiFetch('/api/gemini/pass', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ agents, nextIndex: geminiNextIndex }),
              })
                .then(async (response) => {
                  const body = (await response.json()) as {
                    ok?: boolean
                    message?: string
                    model?: string
                    note?: GeminiAgentNote
                    nextIndex?: number
                  }
                  if (body.note) {
                    onGeminiNote([body.note], body.model, body.nextIndex)
                  }
                  setGeminiMessage(body.message ?? 'Gemini pass finished.')
                })
                .catch(() => {
                  setGeminiMessage('Could not reach the API backend to run a Gemini pass.')
                })
                .finally(() => {
                  setGeminiBusy(false)
                })
            }}
          >
            {geminiBusy ? 'Running pass…' : 'Run Gemini pass'}
          </button>
          <small>{geminiMessage}</small>
        </article>
        <article className="info-card">
          <strong>Cloud Agents</strong>
          {cursor.agents.length === 0 ? (
            <p>
              No Cloud Agents are listed yet. Add a Cursor API key in Settings or CURSOR_API_KEY in
              Vercel env.
            </p>
          ) : (
            <div className="cursor-agent-list">
              {cursor.agents.map((agent) => (
                <button
                  key={agent.id}
                  type="button"
                  className={selectedAgentId === agent.id ? 'ghost-btn selected' : 'ghost-btn'}
                  disabled={watchBusy}
                  onClick={() => {
                    setSelectedAgentId(agent.id)
                    setWatchBusy(true)
                    setMessage(`Fetching latest run for ${agent.name}…`)
                    void apiFetch('/api/cursor/watch', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ agentId: agent.id }),
                    })
                      .then(async (response) => {
                        const body = (await response.json()) as {
                          message?: string
                          run?: CursorRunTrace
                        }
                        if (body.run) {
                          onCursorRun(body.run)
                        }
                        setMessage(body.message ?? 'Watch request finished.')
                      })
                      .catch(() => {
                        setMessage('Could not reach the API backend to inspect that run.')
                      })
                      .finally(() => {
                        setWatchBusy(false)
                      })
                  }}
                >
                  {agent.name} · {agent.status}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              setMessage('Refreshing Cloud Agents…')
              void onRefreshAgents().then(() => {
                setMessage('Cloud Agent status refreshed.')
              })
            }}
          >
            Refresh list
          </button>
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
            <p>Launch a Cloud Agent or inspect an existing run to see events here.</p>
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
            {cursor.run ? (
              <button
                type="button"
                className="ghost-btn"
                disabled={watchBusy}
                onClick={() => {
                  const agentId = cursor.run?.agentId
                  if (!agentId) {
                    return
                  }
                  setWatchBusy(true)
                  void apiFetch('/api/cursor/watch', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ agentId }),
                  })
                    .then(async (response) => {
                      const body = (await response.json()) as {
                        message?: string
                        run?: CursorRunTrace
                      }
                      if (body.run) {
                        onCursorRun(body.run)
                      }
                      setControlMessage(body.message ?? 'Run refreshed.')
                    })
                    .catch(() => {
                      setControlMessage('Could not refresh the run log.')
                    })
                    .finally(() => {
                      setWatchBusy(false)
                    })
                }}
              >
                Refresh run
              </button>
            ) : null}
            <button
              type="button"
              className="ghost-btn"
              disabled={!runActive}
              title={runActive ? 'Cancel the active Cloud Agent run' : 'Cancel is available while a run is active'}
              onClick={() => {
                void apiFetch('/api/cursor/cancel', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    agentId: cursor.run?.agentId ?? '',
                    runId: cursor.run?.runId ?? '',
                  }),
                })
                  .then(async (response) => {
                    const body = (await response.json()) as { ok?: boolean; message?: string }
                    if (body.ok && cursor.run) {
                      onCursorRun({
                        ...cursor.run,
                        status: 'cancelled',
                        lines: [...cursor.run.lines, 'Cloud Agent run cancelled.'],
                      })
                    }
                    setControlMessage(body.message ?? 'Cancel request finished.')
                  })
                  .catch(() => {
                    setControlMessage('Could not reach the API backend to cancel the run.')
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
                void apiFetch('/api/cursor/follow-up', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    agentId: followUpAgentId,
                    message: followUp,
                  }),
                })
                  .then(async (response) => {
                    const body = (await response.json()) as {
                      message?: string
                      run?: CursorRunTrace
                    }
                    if (body.run) {
                      onCursorRun(body.run)
                    }
                    setControlMessage(body.message ?? 'Follow-up request finished.')
                  })
                  .catch(() => {
                    setControlMessage('Could not reach the API backend to send the follow-up.')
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
            <p>
              {isVercel
                ? 'Live IDE session hooks require the local server running on your machine.'
                : 'Project hooks post session events to the local server when Cursor starts or finishes a session.'}
            </p>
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
