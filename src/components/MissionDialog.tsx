import { useEffect, useState } from 'react'

interface MissionDialogProps {
  open: boolean
  onClose: () => void
}

export function MissionDialog({ open, onClose }: MissionDialogProps) {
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
          The local orchestrator plans the work, updates the Gemini grove, and creates a Cursor Cloud
          Agent itself when the mission needs implementation.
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
              void fetch('/api/orchestrator/mission', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mission, repository }),
              })
                .then(async (response) => {
                  const body = (await response.json()) as { message?: string }
                  setMessage(body.message ?? 'Mission request finished.')
                })
                .catch(() => {
                  setMessage('Could not reach the local server. The mission was not started.')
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
