import { SOURCE_LABEL, STATUS_LABEL } from '../data/garden'
import type { GardenAgent } from '../types'

interface AgentInspectorProps {
  agent: GardenAgent
  agents: GardenAgent[]
  onSelect: (id: string) => void
}

export function AgentInspector({ agent, agents, onSelect }: AgentInspectorProps) {
  const collaborators = agent.collaborators
    .map((id) => agents.find((item) => item.id === id))
    .filter((item): item is GardenAgent => Boolean(item))

  return (
    <aside className="inspector">
      <p className="eyebrow">Agent details</p>
      <div className="inspector-head">
        <span className="agent-avatar" aria-hidden="true" />
        <div>
          <h2>{agent.name}</h2>
          <p>{agent.role}</p>
          <span className={`status-pill ${agent.status}`}>{STATUS_LABEL[agent.status]}</span>
        </div>
      </div>

      <dl className="agent-meta">
        <div>
          <dt>ID</dt>
          <dd>{agent.id.toUpperCase()}</dd>
        </div>
        <div>
          <dt>Source</dt>
          <dd>{SOURCE_LABEL[agent.source]}</dd>
        </div>
      </dl>

      <section className="inspector-history">
        <h3>History</h3>
        <p>{agent.thought}</p>
      </section>

      <section className="task-card">
        <h3>Current task</h3>
        <p>{agent.task}</p>
        <div className="progress-row">
          <div className="progress" aria-hidden="true">
            <span style={{ width: `${agent.progress}%` }} />
          </div>
          <small>{agent.progress}%</small>
        </div>
      </section>

      <section>
        <h3>Collaborating agents</h3>
        <div className="collab-list">
          {collaborators.map((item) => (
            <button key={item.id} type="button" onClick={() => onSelect(item.id)}>
              <span className="collab-avatar">{item.name.slice(0, 1)}</span>
              {item.name}
            </button>
          ))}
        </div>
      </section>

      <section className="growth-card">
        <p className="eyebrow">Garden growth</p>
        <strong>Abundance of knowledge</strong>
        <small>Growing well in the grove</small>
      </section>
    </aside>
  )
}
