import { getCursorGardenState, launchCloudAgent } from './cursor'
import { generateGeminiText, getGeminiGardenState } from './gemini'
import { getSecretStatus } from './config'
import type { GardenAgent, OrchestratorGardenState, OrchestratorStep } from '../src/types'

interface OrchestratorPlan {
  summary: string
  researchNote: string
  writerBrief: string
  reviewNote: string
  needsCloudAgent: boolean
  cloudPrompt: string
}

let state: OrchestratorGardenState = emptyState()
let running = false

function emptyState(): OrchestratorGardenState {
  return {
    phase: 'idle',
    mission: '',
    repository: '',
    summary: '',
    thought: 'The orchestrator is waiting for the next garden mission.',
    error: '',
    launchedAgentId: '',
    steps: [],
  }
}

function clip(value: string, max = 220) {
  const next = value.replace(/\s+/g, ' ').trim()
  return next.length > max ? `${next.slice(0, max - 1)}…` : next
}

function addStep(label: string, detail: string) {
  const step: OrchestratorStep = {
    id: `${Date.now()}-${state.steps.length}`,
    label,
    detail: clip(detail),
  }
  state = {
    ...state,
    steps: [step, ...state.steps].slice(0, 12),
    thought: clip(detail),
  }
}

function isHttpsRepo(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !value.includes('your-org/your-repo')
  } catch {
    return false
  }
}

function localPlan(mission: string): OrchestratorPlan {
  return {
    summary: `Local plan for: ${mission}`,
    researchNote: 'Simulation gathered a short garden brief from the mission text.',
    writerBrief: 'Simulation drafted a keeper update from the mission.',
    reviewNote: 'Simulation checked that the mission has a clear implementation branch.',
    needsCloudAgent: true,
    cloudPrompt: mission,
  }
}

function parsePlan(raw: string, mission: string): OrchestratorPlan {
  try {
    const parsed = JSON.parse(raw) as Partial<OrchestratorPlan>
    return {
      summary: clip(parsed.summary || `Plan for: ${mission}`),
      researchNote: clip(parsed.researchNote || 'Research notes are ready for the grove.'),
      writerBrief: clip(parsed.writerBrief || 'Writer brief is ready.'),
      reviewNote: clip(parsed.reviewNote || 'Review notes are ready.'),
      needsCloudAgent: parsed.needsCloudAgent !== false,
      cloudPrompt: clip(parsed.cloudPrompt || mission, 400),
    }
  } catch {
    return localPlan(mission)
  }
}

export function getOrchestratorState(): OrchestratorGardenState {
  return {
    ...state,
    steps: state.steps.map((step) => ({ ...step })),
  }
}

export function overlayOrchestrator(agents: GardenAgent[]): GardenAgent[] {
  if (state.phase === 'idle') {
    return agents
  }

  return agents.map((agent) => {
    if (agent.id !== 'orchestrator') {
      return agent
    }

    const status: GardenAgent['status'] =
      state.phase === 'error' || state.phase === 'cancelled'
        ? 'idle'
        : state.phase === 'done'
          ? 'done'
          : state.phase === 'planning'
            ? 'thinking'
            : 'working'

    return {
      ...agent,
      status,
      task: state.mission || agent.task,
      thought: state.thought,
      progress:
        state.phase === 'done'
          ? 100
          : state.phase === 'running'
            ? 78
            : state.phase === 'delegating'
              ? 62
              : state.phase === 'planning'
                ? 36
                : state.phase === 'waiting' || state.phase === 'cancelled'
                  ? 62
                  : agent.progress,
    }
  })
}

export async function startGardenMission(mission: string, repository: string) {
  if (running) {
    throw new Error('The orchestrator is already running a mission.')
  }
  if (mission.trim().length < 8) {
    throw new Error('Write a mission of at least 8 characters.')
  }

  running = true
  const secrets = getSecretStatus()
  const gemini = getGeminiGardenState()
  const cursor = getCursorGardenState()

  state = {
    ...emptyState(),
    phase: 'planning',
    mission: mission.trim(),
    repository: repository.trim(),
    thought: 'The orchestrator is reading the mission and choosing the next branch.',
  }
  addStep('Mission received', mission.trim())

  try {
    let plan = localPlan(mission.trim())
    if (gemini.live) {
      const raw = await generateGeminiText(
        [
          'You are the Garden Orchestrator.',
          `Mission: ${mission.trim()}`,
          `Repository: ${repository.trim() || 'none'}`,
          'Reply with JSON only using keys summary, researchNote, writerBrief, reviewNote, needsCloudAgent, cloudPrompt.',
          'If a repository URL is provided, set needsCloudAgent to true so a Cursor Cloud Agent can implement the mission.',
          'needsCloudAgent must be a boolean. Keep each text value under 180 characters.',
          'Do not mention API keys or secrets.',
        ].join(' '),
      )
      plan = parsePlan(raw, mission.trim())
      if (isHttpsRepo(repository.trim())) {
        plan = { ...plan, needsCloudAgent: true }
      }
      addStep('Gemini plan', plan.summary)
    } else {
      addStep('Local plan', 'Gemini is offline, so the orchestrator used a local simulation plan.')
    }

    state = {
      ...state,
      phase: 'delegating',
      summary: plan.summary,
    }
    addStep('Research', plan.researchNote)
    addStep('Writer', plan.writerBrief)
    addStep('Review', plan.reviewNote)

    if (!plan.needsCloudAgent) {
      state = {
        ...state,
        phase: 'done',
        thought: 'The plan stayed inside the Gemini grove. No Cloud Agent was needed.',
      }
      addStep('Complete', state.thought)
      return getOrchestratorState()
    }

    if (!isHttpsRepo(repository.trim())) {
      state = {
        ...state,
        phase: 'waiting',
        thought: 'A Cloud Agent is needed, but the repository URL is not ready yet.',
      }
      addStep('Waiting', state.thought)
      return getOrchestratorState()
    }

    if (!secrets.cursorConfigured || !cursor.live) {
      state = {
        ...state,
        phase: 'waiting',
        thought: secrets.cursorConfigured
          ? 'Cursor is configured but not live yet. The Cloud Agent launch is waiting.'
          : 'A Cloud Agent is needed. Store a Cursor key on the local server to launch it.',
      }
      addStep('Waiting', state.thought)
      return getOrchestratorState()
    }

    const launched = await launchCloudAgent(plan.cloudPrompt, repository.trim())
    state = {
      ...state,
      phase: 'running',
      launchedAgentId: launched.agentId,
      thought: 'The orchestrator launched a Cursor Cloud Agent and is watching the run.',
    }
    addStep('Cloud Agent launched', launched.agentId)
    return getOrchestratorState()
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'The orchestrator could not finish the mission.'
    state = {
      ...state,
      phase: 'error',
      error: message,
      thought: message,
    }
    addStep('Error', message)
    throw new Error(message)
  } finally {
    running = false
  }
}

export function syncOrchestratorWithCursor() {
  const cursor = getCursorGardenState()
  if (state.phase !== 'running' || !state.launchedAgentId) {
    return getOrchestratorState()
  }
  if (cursor.run?.agentId === state.launchedAgentId && cursor.run.status === 'finished') {
    state = {
      ...state,
      phase: 'done',
      thought: cursor.run.lines.at(-1) || 'The Cloud Agent finished the implementation branch.',
    }
    addStep('Complete', state.thought)
  }
  if (cursor.run?.agentId === state.launchedAgentId && cursor.run.status === 'error') {
    state = {
      ...state,
      phase: 'error',
      error: cursor.run.lines.at(-1) || 'The Cloud Agent run failed.',
      thought: cursor.run.lines.at(-1) || 'The Cloud Agent run failed.',
    }
    addStep('Error', state.thought)
  }
  if (cursor.run?.agentId === state.launchedAgentId && cursor.run.status === 'cancelled') {
    state = {
      ...state,
      phase: 'cancelled',
      thought: 'The Cloud Agent run was cancelled.',
    }
    addStep('Cancelled', state.thought)
  }
  return getOrchestratorState()
}

export function markOrchestratorCancelled() {
  if (state.phase !== 'running') {
    return getOrchestratorState()
  }
  state = {
    ...state,
    phase: 'cancelled',
    thought: 'The Cloud Agent run was cancelled.',
  }
  addStep('Cancelled', state.thought)
  return getOrchestratorState()
}
