import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { INITIAL_AGENTS, INITIAL_TASKS } from '../data/garden'
import { buildStats } from '../../shared/simulation'
import { apiFetch, clearSessionKeys } from '../lib/gardenClient'
import type {
  CursorCloudAgentSummary,
  CursorGardenState,
  CursorRunTrace,
  GardenAgent,
  GardenStats,
  GardenTask,
  GeminiAgentNote,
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

export type GardenServerKind = 'local' | 'vercel' | 'offline'

export type GardenKeySource = 'env' | 'session' | 'local' | 'none'

export interface GardenRuntimeStatus {
  mode: GardenRuntimeMode
  serverKind: GardenServerKind
  serverOnline: boolean
  liveEvents: boolean
  geminiConfigured: boolean
  cursorConfigured: boolean
  geminiSource: GardenKeySource
  cursorSource: GardenKeySource
  geminiLive: boolean
  cursorLive: boolean
  geminiError: string
  cursorError: string
  geminiModel: string
}

interface HealthResponse {
  ok?: boolean
  mode?: GardenRuntimeMode
  server?: 'local' | 'vercel'
  liveEvents?: boolean
  geminiConfigured?: boolean
  cursorConfigured?: boolean
  geminiSource?: GardenKeySource
  cursorSource?: GardenKeySource
  geminiLive?: boolean
  cursorLive?: boolean
  geminiError?: string
  cursorError?: string
  geminiModel?: string
}

interface GardenEventPayload {
  agents: GardenAgent[]
  tasks: GardenTask[]
  stats: GardenStats
  cursor?: CursorGardenState
  gemini?: GeminiGardenState
  orchestrator?: OrchestratorGardenState
  status?: HealthResponse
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
  serverKind: 'offline',
  serverOnline: false,
  liveEvents: false,
  geminiConfigured: false,
  cursorConfigured: false,
  geminiSource: 'none',
  cursorSource: 'none',
  geminiLive: false,
  cursorLive: false,
  geminiError: '',
  cursorError: '',
  geminiModel: '',
}

function buildGeminiDerived(prev: GeminiGardenState, nextNotes: GeminiAgentNote[]): GeminiGardenState {
  const byId = (id: string) => nextNotes.find((item) => item.agentId === id)?.note ?? ''
  return {
    ...prev,
    notes: nextNotes,
    researchNote: byId('research'),
    reviewNote: byId('reviewer'),
    writerDraft: byId('writer'),
    memoryNote: byId('memory'),
  }
}

function upsertGeminiNotes(existing: GeminiAgentNote[], incoming: GeminiAgentNote[]) {
  let next = [...existing]
  for (const note of incoming) {
    next = [note, ...next.filter((item) => item.agentId !== note.agentId)]
  }
  return next
}

function computeMode(geminiLive: boolean, cursorLive: boolean, serverOnline: boolean): GardenRuntimeMode {
  if (!serverOnline) {
    return 'offline-simulation'
  }
  if (geminiLive && cursorLive) {
    return 'live'
  }
  if (geminiLive) {
    return 'gemini-connected'
  }
  if (cursorLive) {
    return 'cursor-connected'
  }
  return 'simulation'
}

export function useGardenRuntime() {
  const fallback = useGardenSimulation()
  const [live, setLive] = useState<GardenEventPayload | null>(null)
  const [status, setStatus] = useState<GardenRuntimeStatus>(OFFLINE_STATUS)
  const [localGemini, setLocalGemini] = useState<GeminiGardenState>(EMPTY_GEMINI)
  const [localCursor, setLocalCursor] = useState<CursorGardenState>(EMPTY_CURSOR)
  const [localOrchestrator, setLocalOrchestrator] = useState<OrchestratorGardenState>(EMPTY_ORCHESTRATOR)
  const [geminiNextIndex, setGeminiNextIndex] = useState(0)
  const eventSourceRef = useRef<EventSource | null>(null)

  const applyHealthPayload = useCallback((payload: HealthResponse) => {
    const serverKind: GardenServerKind = payload.server === 'vercel' ? 'vercel' : 'local'
    const geminiLive = Boolean(payload.geminiLive)
    const cursorLive = Boolean(payload.cursorLive)
    const geminiSource: GardenKeySource =
      payload.geminiSource ?? (serverKind === 'local' && payload.geminiConfigured ? 'local' : 'none')
    const cursorSource: GardenKeySource =
      payload.cursorSource ?? (serverKind === 'local' && payload.cursorConfigured ? 'local' : 'none')

    setStatus({
      mode: payload.mode ?? computeMode(geminiLive, cursorLive, true),
      serverKind,
      serverOnline: true,
      liveEvents: payload.liveEvents ?? serverKind === 'local',
      geminiConfigured: Boolean(payload.geminiConfigured),
      cursorConfigured: Boolean(payload.cursorConfigured),
      geminiSource,
      cursorSource,
      geminiLive,
      cursorLive,
      geminiError: payload.geminiError ?? '',
      cursorError: payload.cursorError ?? '',
      geminiModel: payload.geminiModel ?? '',
    })

    if (serverKind === 'vercel') {
      setLocalGemini((prev) => ({
        ...prev,
        live: geminiLive,
        error: payload.geminiError ?? '',
        model: payload.geminiModel ?? prev.model,
      }))
      setLocalCursor((prev) => ({
        ...prev,
        live: cursorLive,
        error: payload.cursorError ?? '',
      }))
    }

    return serverKind
  }, [])

  const fetchCursorAgentsIfReady = useCallback(async () => {
    try {
      const response = await apiFetch('/api/cursor/agents')
      if (!response.ok) {
        return
      }
      const body = (await response.json()) as {
        live?: boolean
        error?: string
        agents?: CursorCloudAgentSummary[]
      }
      setLocalCursor((prev) => ({
        ...prev,
        live: Boolean(body.live),
        error: body.error ?? '',
        agents: Array.isArray(body.agents) ? body.agents : prev.agents,
      }))
    } catch {
      // Ignore transient network errors.
    }
  }, [])

  const refreshHealth = useCallback(async () => {
    try {
      const response = await apiFetch('/api/health')
      if (!response.ok) {
        throw new Error('Health check failed')
      }
      const payload = (await response.json()) as HealthResponse
      const serverKind = applyHealthPayload(payload)
      if (serverKind === 'vercel' && payload.cursorLive) {
        void fetchCursorAgentsIfReady()
      }
      return payload
    } catch {
      setLive(null)
      setStatus(OFFLINE_STATUS)
      return null
    }
  }, [applyHealthPayload, fetchCursorAgentsIfReady])

  useEffect(() => {
    let stopped = false
    let reconnectTimer = 0

    const connectSse = () => {
      eventSourceRef.current?.close()
      const source = new EventSource('/api/events')
      eventSourceRef.current = source

      source.addEventListener('garden', (event) => {
        if (stopped) {
          return
        }
        const payload = JSON.parse((event as MessageEvent<string>).data) as GardenEventPayload
        setLive(payload)
        if (payload.status) {
          applyHealthPayload({ ...payload.status, server: 'local', liveEvents: true })
        }
      })

      source.onerror = () => {
        if (stopped) {
          return
        }
        if (source.readyState === EventSource.CLOSED) {
          setLive(null)
          setStatus(OFFLINE_STATUS)
          reconnectTimer = window.setTimeout(connectSse, 2000)
        }
      }
    }

    const bootstrap = async () => {
      const health = await refreshHealth()
      if (stopped || !health) {
        return
      }
      if (health.server !== 'vercel' && health.liveEvents !== false) {
        connectSse()
      }
    }

    void bootstrap()

    return () => {
      stopped = true
      window.clearTimeout(reconnectTimer)
      eventSourceRef.current?.close()
      eventSourceRef.current = null
    }
  }, [applyHealthPayload, refreshHealth])

  const recordGeminiNotes = useCallback(
    (incoming: GeminiAgentNote[], model?: string, nextIndex?: number) => {
      if (incoming.length > 0) {
        setLocalGemini((prev) =>
          buildGeminiDerived(
            { ...prev, live: true, error: '', model: model || prev.model },
            upsertGeminiNotes(prev.notes, incoming),
          ),
        )
      } else if (model) {
        setLocalGemini((prev) => ({ ...prev, live: true, error: '', model }))
      }
      if (typeof nextIndex === 'number') {
        setGeminiNextIndex(nextIndex)
      }
    },
    [],
  )

  const recordCursorAgents = useCallback((agentsList: CursorCloudAgentSummary[]) => {
    setLocalCursor((prev) => ({
      ...prev,
      live: true,
      error: '',
      agents: agentsList,
    }))
  }, [])

  const recordCursorRun = useCallback((run: CursorRunTrace | null) => {
    setLocalCursor((prev) => ({
      ...prev,
      run,
    }))
  }, [])

  const recordOrchestrator = useCallback((next: OrchestratorGardenState) => {
    setLocalOrchestrator(next)
  }, [])

  const resetSessionKeys = useCallback(async () => {
    clearSessionKeys()
    setLocalGemini(EMPTY_GEMINI)
    setLocalCursor(EMPTY_CURSOR)
    setLocalOrchestrator(EMPTY_ORCHESTRATOR)
    setGeminiNextIndex(0)
    await refreshHealth()
  }, [refreshHealth])

  const isLocalSse = status.serverKind === 'local' && live !== null

  const overlaid = useMemo(() => {
    if (isLocalSse && live) {
      return {
        agents: live.agents.length > 0 ? live.agents : INITIAL_AGENTS,
        tasks: live.tasks.length > 0 ? live.tasks : INITIAL_TASKS,
        stats: live.stats,
        cursor: live.cursor ?? EMPTY_CURSOR,
        gemini: live.gemini ?? EMPTY_GEMINI,
        orchestrator: live.orchestrator ?? EMPTY_ORCHESTRATOR,
      }
    }

    const agents = fallback.agents.map((agent) => {
      let next = agent

      if (localGemini.live && agent.source === 'gemini') {
        const note = localGemini.notes.find((item) => item.agentId === agent.id)
        if (note) {
          const agentStatus: GardenAgent['status'] =
            agent.id === 'reviewer' ? 'reviewing' : agent.id === 'research' ? 'thinking' : 'working'
          next = {
            ...next,
            status: agentStatus,
            thought: note.thought,
            task: note.task,
            progress: Math.min(96, Math.max(next.progress, 24)),
          }
        }
      }

      if (agent.id === 'coder' && localCursor.run) {
        const runStatus = localCursor.run.status.toLowerCase()
        const latestLine = localCursor.run.lines.at(-1) ?? 'Tracking Cloud Agent run.'
        if (runStatus === 'running' || runStatus === 'creating') {
          next = {
            ...next,
            status: 'working',
            progress: Math.min(92, 18 + localCursor.run.lines.length * 4),
            task: latestLine,
            thought: latestLine,
          }
        } else if (runStatus === 'finished') {
          next = {
            ...next,
            status: 'done',
            progress: 100,
            task: 'Cloud Agent run finished',
            thought: latestLine,
          }
        } else if (runStatus === 'cancelled') {
          next = {
            ...next,
            status: 'idle',
            task: 'Cloud Agent run cancelled',
            thought: 'The active Cloud Agent run was cancelled.',
          }
        }
      } else if (agent.id === 'coder' && localCursor.live) {
        next = {
          ...next,
          thought: localCursor.agents.length
            ? `${localCursor.agents.length} Cloud Agents are visible from this account.`
            : 'Cursor is connected. No Cloud Agents are listed yet.',
        }
      }

      if (agent.id === 'orchestrator' && localOrchestrator.phase !== 'idle') {
        const orchStatus: GardenAgent['status'] =
          localOrchestrator.phase === 'error' || localOrchestrator.phase === 'cancelled'
            ? 'idle'
            : localOrchestrator.phase === 'done'
              ? 'done'
              : localOrchestrator.phase === 'planning'
                ? 'thinking'
                : 'working'
        next = {
          ...next,
          status: orchStatus,
          task: localOrchestrator.mission || next.task,
          thought: localOrchestrator.thought,
          progress:
            localOrchestrator.phase === 'done'
              ? 100
              : localOrchestrator.phase === 'running'
                ? 78
                : localOrchestrator.phase === 'delegating'
                  ? 62
                  : localOrchestrator.phase === 'planning'
                    ? 36
                    : next.progress,
        }
      }

      return next
    })

    const tasks = fallback.tasks.map((task) => {
      const owner = agents.find((agent) => agent.id === task.ownerId)
      if (!owner || owner.source !== 'gemini' || !localGemini.live) {
        return task
      }
      const note = localGemini.notes.find((item) => item.agentId === owner.id)
      if (!note) {
        return task
      }
      return {
        ...task,
        title: owner.task,
        status: owner.status,
        progress: owner.progress,
      }
    })

    return {
      agents,
      tasks,
      stats: buildStats(agents, fallback.stats.tasksCompleted),
      cursor: localCursor,
      gemini: localGemini,
      orchestrator: localOrchestrator,
    }
  }, [fallback.agents, fallback.stats.tasksCompleted, fallback.tasks, isLocalSse, live, localCursor, localGemini, localOrchestrator])

  return useMemo(
    () => ({
      ...overlaid,
      status,
      geminiNextIndex,
      refreshHealth,
      applyHealthPayload,
      recordGeminiNotes,
      recordCursorAgents,
      recordCursorRun,
      recordOrchestrator,
      resetSessionKeys,
    }),
    [
      applyHealthPayload,
      geminiNextIndex,
      overlaid,
      recordCursorAgents,
      recordCursorRun,
      recordGeminiNotes,
      recordOrchestrator,
      refreshHealth,
      resetSessionKeys,
      status,
    ],
  )
}
