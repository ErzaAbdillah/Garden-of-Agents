import { useEffect, useMemo, useState } from 'react'
import { INITIAL_AGENTS, INITIAL_TASKS } from '../data/garden'
import type {
  CursorGardenState,
  GardenAgent,
  GardenStats,
  GardenTask,
  GeminiGardenState,
  OrchestratorGardenState,
} from '../types'
import { useGardenSimulation } from './useGardenSimulation'

export type GardenRuntimeMode =
  | 'simulation'
  | 'gemini-connected'
  | 'cursor-connected'
  | 'live'
  | 'offline-simulation'

export interface GardenRuntimeStatus {
  mode: GardenRuntimeMode
  serverOnline: boolean
  geminiConfigured: boolean
  cursorConfigured: boolean
  geminiLive: boolean
  cursorLive: boolean
  geminiError: string
  cursorError: string
  geminiModel: string
}

interface GardenEventPayload {
  agents: GardenAgent[]
  tasks: GardenTask[]
  stats: GardenStats
  cursor?: CursorGardenState
  gemini?: GeminiGardenState
  orchestrator?: OrchestratorGardenState
  status?: {
    mode?: GardenRuntimeMode
    geminiConfigured?: boolean
    cursorConfigured?: boolean
    geminiLive?: boolean
    cursorLive?: boolean
    geminiError?: string
    cursorError?: string
    geminiModel?: string
  }
}

const EMPTY_CURSOR: CursorGardenState = {
  live: false,
  error: '',
  agents: [],
  run: null,
  ideSessions: [],
}

const EMPTY_GEMINI: GeminiGardenState = {
  live: false,
  error: '',
  model: '',
  notes: [],
  researchNote: '',
  reviewNote: '',
  writerDraft: '',
  memoryNote: '',
}

const EMPTY_ORCHESTRATOR: OrchestratorGardenState = {
  phase: 'idle',
  mission: '',
  repository: '',
  summary: '',
  thought: 'The orchestrator is waiting for the next garden mission.',
  error: '',
  launchedAgentId: '',
  steps: [],
}

const OFFLINE_STATUS: GardenRuntimeStatus = {
  mode: 'offline-simulation',
  serverOnline: false,
  geminiConfigured: false,
  cursorConfigured: false,
  geminiLive: false,
  cursorLive: false,
  geminiError: '',
  cursorError: '',
  geminiModel: '',
}

export function useGardenRuntime() {
  const fallback = useGardenSimulation()
  const [live, setLive] = useState<GardenEventPayload | null>(null)
  const [status, setStatus] = useState<GardenRuntimeStatus>(OFFLINE_STATUS)

  useEffect(() => {
    let source: EventSource | null = null
    let reconnectTimer = 0
    let stopped = false

    const connect = () => {
      source = new EventSource('/api/events')

      source.addEventListener('garden', (event) => {
        const payload = JSON.parse((event as MessageEvent<string>).data) as GardenEventPayload
        setLive(payload)
        setStatus({
          mode: payload.status?.mode ?? (payload.status?.cursorLive ? 'cursor-connected' : 'simulation'),
          serverOnline: true,
          geminiConfigured: Boolean(payload.status?.geminiConfigured),
          cursorConfigured: Boolean(payload.status?.cursorConfigured),
          geminiLive: Boolean(payload.status?.geminiLive),
          cursorLive: Boolean(payload.status?.cursorLive),
          geminiError: payload.status?.geminiError ?? '',
          cursorError: payload.status?.cursorError ?? '',
          geminiModel: payload.status?.geminiModel ?? '',
        })
      })

      source.onerror = () => {
        if (stopped || !source) {
          return
        }
        if (source.readyState === EventSource.CLOSED) {
          setLive(null)
          setStatus(OFFLINE_STATUS)
          reconnectTimer = window.setTimeout(connect, 1500)
        }
      }
    }

    connect()

    const healthTimer = window.setInterval(() => {
      void fetch('/api/health')
        .then((response) => {
          if (!response.ok) {
            throw new Error('Health check failed')
          }
          setStatus((current) => (current.serverOnline ? current : { ...current, serverOnline: true }))
        })
        .catch(() => {
          setStatus(OFFLINE_STATUS)
        })
    }, 4000)

    return () => {
      stopped = true
      window.clearTimeout(reconnectTimer)
      window.clearInterval(healthTimer)
      source?.close()
    }
  }, [])

  const agents = live?.agents ?? fallback.agents
  const tasks = live?.tasks ?? fallback.tasks
  const stats = live?.stats ?? fallback.stats
  const cursor = live?.cursor ?? EMPTY_CURSOR
  const gemini = live?.gemini ?? EMPTY_GEMINI
  const orchestrator = live?.orchestrator ?? EMPTY_ORCHESTRATOR

  return useMemo(
    () => ({
      agents: agents.length > 0 ? agents : INITIAL_AGENTS,
      tasks: tasks.length > 0 ? tasks : INITIAL_TASKS,
      stats,
      status,
      cursor,
      gemini,
      orchestrator,
    }),
    [agents, tasks, stats, status, cursor, gemini, orchestrator],
  )
}
