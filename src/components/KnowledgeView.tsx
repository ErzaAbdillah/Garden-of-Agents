import type { CursorGardenState, GeminiGardenState, OrchestratorGardenState } from '../types'

interface KnowledgeViewProps {
  cursor: CursorGardenState
  gemini: GeminiGardenState
  orchestrator: OrchestratorGardenState
}

export function KnowledgeView({ cursor, gemini, orchestrator }: KnowledgeViewProps) {
  return (
    <section className="panel-view">
      <header>
        <p className="eyebrow">Knowledge</p>
        <h2>Garden memory</h2>
      </header>
      <div className="card-grid">
        <article className="info-card">
          <strong>Orchestrator log</strong>
          {orchestrator.steps[0] ? (
            <p>
              {orchestrator.phase}: {orchestrator.steps[0].detail}
            </p>
          ) : (
            <p>Mission steps appear here after the orchestrator starts a garden mission.</p>
          )}
        </article>
        <article className="info-card">
          <strong>Orchard brief</strong>
          <p>{gemini.researchNote || 'Research notes stay here after a Gemini agent finishes a pass.'}</p>
        </article>
        <article className="info-card">
          <strong>Writer draft</strong>
          <p>{gemini.writerDraft || 'Writer drafts appear here after a live Gemini pass.'}</p>
        </article>
        <article className="info-card">
          <strong>Review findings</strong>
          <p>{gemini.reviewNote || 'Reviewer comments will be stored as reusable garden knowledge.'}</p>
        </article>
        <article className="info-card">
          <strong>Memory store</strong>
          <p>{gemini.memoryNote || 'Memory keeps the last completed Gemini notes for the grove.'}</p>
        </article>
        <article className="info-card">
          <strong>Cloud Agent traces</strong>
          {cursor.run ? (
            <p>
              Last run {cursor.run.runId} ended as {cursor.run.status}. {cursor.run.lines.at(-1) ?? 'No transcript line yet.'}
            </p>
          ) : (
            <p>Cursor run summaries appear here after a launch or a streamed run.</p>
          )}
        </article>
        <article className="info-card">
          <strong>IDE session log</strong>
          {cursor.ideSessions[0] ? (
            <p>
              Latest hook: {cursor.ideSessions[0].event} from {cursor.ideSessions[0].sessionId}.
            </p>
          ) : (
            <p>Session hooks record IDE starts, stops, and replies when the local server is running.</p>
          )}
        </article>
      </div>
    </section>
  )
}
