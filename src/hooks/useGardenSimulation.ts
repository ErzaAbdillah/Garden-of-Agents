import { useEffect, useMemo, useState } from 'react'
import { INITIAL_AGENTS, INITIAL_TASKS } from '../data/garden'
import type { GardenAgent, GardenStats, GardenTask } from '../types'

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

export function useGardenSimulation() {
  const [agents, setAgents] = useState<GardenAgent[]>(INITIAL_AGENTS)
  const [tasks, setTasks] = useState<GardenTask[]>(INITIAL_TASKS)
  const [tasksCompleted, setTasksCompleted] = useState(23)

  useEffect(() => {
    let cycle = 0
    const timer = window.setInterval(() => {
      cycle += 1
      setAgents((current) => current.map((agent) => advanceAgent(agent, cycle)))
      setTasks((current) => {
        let completedNow = 0
        const next = current.map((task) => {
          const result = advanceTask(task)
          if (result.completed) {
            completedNow += 1
          }
          return result.task
        })
        if (completedNow > 0) {
          setTasksCompleted((count) => count + completedNow)
        }
        return next
      })
    }, 2400)

    return () => window.clearInterval(timer)
  }, [])

  const stats = useMemo<GardenStats>(() => {
    const activeAgents = agents.filter(
      (agent) =>
        agent.status === 'working' ||
        agent.status === 'thinking' ||
        agent.status === 'reviewing',
    ).length
    const busyRatio = activeAgents / agents.length
    return {
      harmony: Number((96.4 + busyRatio * 2.8).toFixed(1)),
      activeAgents,
      tasksCompleted,
    }
  }, [agents, tasksCompleted])

  return { agents, tasks, stats }
}
