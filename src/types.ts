export type AgentStatus = 'working' | 'thinking' | 'reviewing' | 'idle' | 'done'

export type AgentSource = 'orchestrator' | 'gemini' | 'cursor-cloud'

export type GardenView =
  | 'overview'
  | 'agents'
  | 'tasks'
  | 'knowledge'
  | 'connections'
  | 'settings'

export interface GardenAgent {
  id: string
  name: string
  role: string
  source: AgentSource
  status: AgentStatus
  task: string
  thought: string
  progress: number
  collaborators: string[]
  x: number
  y: number
}

export interface GardenTask {
  id: string
  title: string
  ownerId: string
  status: AgentStatus
  progress: number
}

export interface GardenStats {
  harmony: number
  activeAgents: number
  tasksCompleted: number
}

export interface CursorCloudAgentSummary {
  id: string
  name: string
  summary: string
  status: string
  repos: string[]
}

export interface CursorRunTrace {
  agentId: string
  runId: string
  status: string
  lines: string[]
}

export interface IdeSessionEvent {
  id: string
  at: number
  event: string
  sessionId: string
  detail: string
}

export interface CursorGardenState {
  live: boolean
  error: string
  agents: CursorCloudAgentSummary[]
  run: CursorRunTrace | null
  ideSessions: IdeSessionEvent[]
}

export interface GeminiAgentNote {
  agentId: string
  thought: string
  task: string
  note: string
  updatedAt: number
}

export interface GeminiGardenState {
  live: boolean
  error: string
  model: string
  notes: GeminiAgentNote[]
  researchNote: string
  reviewNote: string
  writerDraft: string
  memoryNote: string
}

export type OrchestratorPhase =
  | 'idle'
  | 'planning'
  | 'delegating'
  | 'waiting'
  | 'running'
  | 'done'
  | 'cancelled'
  | 'error'

export interface OrchestratorStep {
  id: string
  label: string
  detail: string
}

export interface OrchestratorGardenState {
  phase: OrchestratorPhase
  mission: string
  repository: string
  summary: string
  thought: string
  error: string
  launchedAgentId: string
  steps: OrchestratorStep[]
}
