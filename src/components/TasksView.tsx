import { STATUS_LABEL } from '../data/garden'
import type { GardenAgent, GardenTask } from '../types'

interface TasksViewProps {
  tasks: GardenTask[]
  agents: GardenAgent[]
}

export function TasksView({ tasks, agents }: TasksViewProps) {
  return (
    <section className="panel-view">
      <header>
        <p className="eyebrow">Tasks</p>
        <h2>Mission flow across the branches</h2>
      </header>
      <div className="task-list">
        {tasks.map((task) => {
          const owner = agents.find((agent) => agent.id === task.ownerId)
          return (
            <article key={task.id} className="task-row">
              <div>
                <strong>{task.title}</strong>
                <small>{owner?.name ?? 'Unassigned'}</small>
              </div>
              <span className={`status-pill ${task.status}`}>{STATUS_LABEL[task.status]}</span>
              <div className="progress">
                <span style={{ width: `${task.progress}%` }} />
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
