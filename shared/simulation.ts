import { INITIAL_AGENTS, INITIAL_TASKS } from '../src/data/garden'
import type { GardenAgent, GardenStats, GardenTask } from '../src/types'

const THOUGHTS: Record<string, string[]> = {
  orchestrator: [
    'Research is gathering sources. Reviewer will inspect the draft next.',
    'Planner is ready to hand implementation to a Cloud Agent.',
    'Keeping the active branches in balance.',
  ],
  research: [
    'Comparing three source clusters before writing the summary.',
    'A stronger citation just landed in the working set.',
    'Passing the cleaned notes to Writer.',
  ],
  planner: [
    'The next Cloud Agent should take the implementation branch.',
    'Review can start as soon as the draft reaches 70%.',
    'Scout reports Memory is idle and available.',
  ],
  writer: [
    'Keeping the tone calm and specific for the keeper.',
    'Folding Research notes into the second section.',
    'The draft is ready for a first review pass.',
  ],
  reviewer: [
    'Two claims still need a source from Research.',
    'The structure holds. Checking the closing recommendation.',
    'Sending one revision note back to Writer.',
  ],
  scout: [
    'Memory is idle. Cloud Coder is waiting for a launch.',
    'Writer and Reviewer are exchanging a draft.',
    'No stalled branch detected in the last cycle.',
  ],
}

export interface GardenSnapshot {
  agents: GardenAgent[]
  tasks: GardenTask[]
  stats: GardenStats
  cycle: number
}

function advanceAgent(agent: GardenAgent, cycle: number): GardenAgent {
  const thoughts = THOUGHTS[agent.id]
  const thought = thoughts ? thoughts[cycle % thoughts.length] : agent.thought

  if (agent.status === 'idle' || agent.status === 'done') {
    return { ...agent, thought }
  }

  const progress = agent.progress + 3 + (agent.id.length % 3)
  if (progress < 100) {
    return { ...agent, progress, thought }
  }

  return {
    ...agent,
    progress: 18,
    thought,
    status: agent.status === 'reviewing' ? 'working' : agent.status,
  }
}

function advanceTask(task: GardenTask): { task: GardenTask; completed: boolean } {
  if (task.status === 'idle' || task.status === 'done') {
    return { task, completed: false }
  }

  const progress = task.progress + 4
  if (progress >= 100) {
    return {
      task: { ...task, progress: 22, status: 'working' },
      completed: true,
    }
  }

  return { task: { ...task, progress }, completed: false }
}

export function createInitialSnapshot(): GardenSnapshot {
  return {
    agents: INITIAL_AGENTS.map((agent) => ({ ...agent })),
    tasks: INITIAL_TASKS.map((task) => ({ ...task })),
    stats: buildStats(INITIAL_AGENTS, 23),
    cycle: 0,
  }
}

export function buildStats(agents: GardenAgent[], tasksCompleted: number): GardenStats {
  const activeAgents = agents.filter(
    (agent) =>
      agent.status === 'working' ||
      agent.status === 'thinking' ||
      agent.status === 'reviewing',
  ).length
  const busyRatio = agents.length === 0 ? 0 : activeAgents / agents.length
  return {
    harmony: Number((96.4 + busyRatio * 2.8).toFixed(1)),
    activeAgents,
    tasksCompleted,
  }
}

export function advanceSnapshot(snapshot: GardenSnapshot): GardenSnapshot {
  const cycle = snapshot.cycle + 1
  const agents = snapshot.agents.map((agent) => advanceAgent(agent, cycle))
  let completedNow = 0
  const tasks = snapshot.tasks.map((task) => {
    const result = advanceTask(task)
    if (result.completed) {
      completedNow += 1
    }
    return result.task
  })

  return {
    agents,
    tasks,
    stats: buildStats(agents, snapshot.stats.tasksCompleted + completedNow),
    cycle,
  }
}
