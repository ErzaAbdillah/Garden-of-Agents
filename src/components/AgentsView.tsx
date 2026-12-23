import { SOURCE_LABEL, STATUS_LABEL } from '../data/garden'
import type { GardenAgent } from '../types'

interface AgentsViewProps {
  agents: GardenAgent[]
  selectedId: string
  onSelect: (id: string) => void
}

export function AgentsView({ agents, selectedId, onSelect }: AgentsViewProps) {
  return (
    <section className="panel-view">
      <header>
        <p className="eyebrow">Agents</p>
        <h2>Working nodes in the grove</h2>
      </header>
      <div className="card-grid">
        {agents.map((agent) => (
          <button
            key={agent.id}
            type="button"
            className={selectedId === agent.id ? 'info-card selected' : 'info-card'}
            onClick={() => onSelect(agent.id)}
          >
            <span className={`source-pill ${agent.source}`}>{SOURCE_LABEL[agent.source]}</span>
            <strong>{agent.name}</strong>
            <p>{agent.task}</p>
            <small>
              {STATUS_LABEL[agent.status]} · {agent.progress}%
            </small>
          </button>
        ))}
      </div>
    </section>
  )
}
