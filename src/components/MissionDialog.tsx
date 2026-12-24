import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/gardenClient'
import type {
  CursorCloudAgentSummary,
  CursorRunTrace,
  GeminiAgentNote,
  OrchestratorGardenState,
} from '../types'

interface MissionDialogProps {
  open: boolean
  onClose: () => void
  onMissionResult: (payload: {
    orchestrator?: OrchestratorGardenState
    geminiNotes?: GeminiAgentNote[]
    geminiModel?: string
    cursorAgents?: CursorCloudAgentSummary[]
    cursorRun?: CursorRunTrace | null
  }) => void
}

interface MissionApiResponse extends Partial<OrchestratorGardenState> {
  ok?: boolean
  message?: string
  geminiNotes?: GeminiAgentNote[]
  geminiModel?: string
  cursorAgents?: CursorCloudAgentSummary[]
  cursorRun?: CursorRunTrace
}

export function MissionDialog({ open, onClose, onMissionResult }: MissionDialogProps) {
  const [mission, setMission] = useState(
    'Implement the next garden task and report progress back to the orchestrator.',
  )
  const [repository, setRepository] = useState('https://github.com/your-org/your-repo')
  const [message, setMessage] = useState(
    'The orchestrator plans with Gemini, then launches a Cloud Agent when Cursor is ready.',
  )
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) {
      return
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) {
    return null
  }

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mission-title"
        onClick={(event) => event.stopPropagation()}
      >
        <p className="eyebrow">Orchestrator</p>
        <h2 id="mission-title">Start a garden mission</h2>
        <p>
          The orchestrator plans the work with Gemini, updates the grove, and creates a Cursor Cloud
          Agent when a real repository URL and Cursor key are ready.
        </p>
        <label>
          Mission
          <textarea rows={4} value={mission} onChange={(event) => setMission(event.target.value)} />
        </label>
        <label>
          Repository
          <input value={repository} onChange={(event) => setRepository(event.target.value)} />
        </label>
        <div className="dialog-actions">
          <button type="button" className="ghost-btn" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="primary-btn"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              setMessage('Starting the garden mission…')
              void apiFetch('/api/orchestrator/mission', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mission, repository }),
              })
                .then(async (response) => {
                  const body = (await response.json()) as MissionApiResponse
                  if (body.phase && body.steps) {
                    onMissionResult({
                      orchestrator: {
                        phase: body.phase,
                        mission: body.mission ?? mission,
                        repository: body.repository ?? repository,
                        summary: body.summary ?? '',
                        thought: body.thought ?? body.message ?? '',
                        error: body.error ?? '',
                        launchedAgentId: body.launchedAgentId ?? '',
                        steps: body.steps,
                      },
                      geminiNotes: body.geminiNotes,
                      geminiModel: body.geminiModel,
                      cursorAgents: body.cursorAgents,
                      cursorRun: body.cursorRun,
                    })
                  }
                  setMessage(body.message ?? 'Mission request finished.')
                })
                .catch(() => {
                  setMessage('Could not reach the API backend. The mission was not started.')
                })
                .finally(() => {
                  setBusy(false)
                })
            }}
          >
            {busy ? 'Starting mission…' : 'Start mission'}
          </button>
        </div>
        <p className="form-note">{message}</p>
      </div>
    </div>
  )
}
