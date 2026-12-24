import type { SDKMessage } from '@cursor/sdk'

export const maxDuration = 60

const GEMINI_ROOT = 'https://generativelanguage.googleapis.com/v1beta'

const PREFERRED_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-helium',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
]

const GEMINI_AGENT_IDS = [
  'research',
  'planner',
  'writer',
  'reviewer',
  'memory',
  'scout',
] as const

type AgentStatus = 'working' | 'thinking' | 'reviewing' | 'idle' | 'done'
type AgentSource = 'orchestrator' | 'gemini' | 'cursor-cloud'
type KeySource = 'env' | 'session' | 'none'

interface GardenAgent {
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

interface GardenTask {
  id: string
  title: string
  ownerId: string
  status: AgentStatus
  progress: number
}

interface CursorCloudAgentSummary {
  id: string
  name: string
  summary: string
  status: string
  repos: string[]
}

interface CursorRunTrace {
  agentId: string
  runId: string
  status: string
  lines: string[]
}

interface GeminiAgentNote {
  agentId: string
  thought: string
  task: string
  note: string
  updatedAt: number
}

interface OrchestratorStep {
  id: string
  label: string
  detail: string
}

interface OrchestratorGardenState {
  phase: 'idle' | 'planning' | 'delegating' | 'waiting' | 'running' | 'done' | 'cancelled' | 'error'
  mission: string
  repository: string
  summary: string
  thought: string
  error: string
  launchedAgentId: string
  steps: OrchestratorStep[]
}

interface GeminiModelInfo {
  name?: string
  baseModelId?: string
  supportedGenerationMethods?: string[]
}

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>
    }
  }>
  models?: GeminiModelInfo[]
  error?: {
    message?: string
  }
}

interface OrchestratorPlan {
  summary: string
  researchNote: string
  writerBrief: string
  reviewNote: string
  needsCloudAgent: boolean
  cloudPrompt: string
}

interface ResolvedKeys {
  geminiKey: string
  cursorKey: string
  geminiSource: KeySource
  cursorSource: KeySource
}

const DEFAULT_AGENTS: GardenAgent[] = [
  {
    id: 'orchestrator',
    name: 'Garden Orchestrator',
    role: 'Mission coordinator',
    source: 'orchestrator',
    status: 'working',
    task: 'Routing the next mission across the grove',
    thought: 'Research is gathering sources. Reviewer will inspect the draft next.',
    progress: 64,
    collaborators: ['research', 'planner', 'writer', 'reviewer'],
    x: 50,
    y: 44,
  },
  {
    id: 'research',
    name: 'Research Agent',
    role: 'Gemini experiment agent',
    source: 'gemini',
    status: 'thinking',
    task: 'Collecting references for the garden brief',
    thought: 'Comparing three source clusters before writing the summary.',
    progress: 38,
    collaborators: ['orchestrator', 'writer'],
    x: 37,
    y: 31,
  },
  {
    id: 'planner',
    name: 'Planner Agent',
    role: 'Gemini experiment agent',
    source: 'gemini',
    status: 'working',
    task: 'Turning goals into small tasks',
    thought: 'The next Cloud Agent should take the implementation branch.',
    progress: 52,
    collaborators: ['orchestrator', 'coder', 'scout'],
    x: 52,
    y: 26,
  },
  {
    id: 'writer',
    name: 'Writer Agent',
    role: 'Gemini experiment agent',
    source: 'gemini',
    status: 'working',
    task: 'Drafting a calm status update',
    thought: 'Keeping the summary short and specific for the keeper.',
    progress: 45,
    collaborators: ['research', 'reviewer'],
    x: 31,
    y: 52,
  },
  {
    id: 'reviewer',
    name: 'Reviewer Agent',
    role: 'Gemini experiment agent',
    source: 'gemini',
    status: 'reviewing',
    task: 'Checking claims and edge cases',
    thought: 'Two points need a clearer source before this branch closes.',
    progress: 71,
    collaborators: ['writer', 'orchestrator'],
    x: 68,
    y: 37,
  },
  {
    id: 'coder',
    name: 'Cloud Coder',
    role: 'Cursor Cloud Agent',
    source: 'cursor-cloud',
    status: 'idle',
    task: 'Waiting for a Cloud Agent mission',
    thought: 'Ready to launch when a Cursor API key is stored on the server.',
    progress: 0,
    collaborators: ['planner', 'reviewer'],
    x: 70,
    y: 56,
  },
  {
    id: 'scout',
    name: 'Status Scout',
    role: 'Gemini experiment agent',
    source: 'gemini',
    status: 'working',
    task: 'Watching handoffs between agents',
    thought: 'Memory is idle. No stalled branch detected.',
    progress: 58,
    collaborators: ['orchestrator', 'memory'],
    x: 57,
    y: 58,
  },
  {
    id: 'memory',
    name: 'Memory Agent',
    role: 'Gemini experiment agent',
    source: 'gemini',
    status: 'idle',
    task: 'Keeping recent garden notes warm',
    thought: 'Last summary saved cleanly to the orchard ledger.',
    progress: 100,
    collaborators: ['scout', 'research'],
    x: 43,
    y: 64,
  },
]

const DEFAULT_TASKS: GardenTask[] = [
  { id: 't1', title: 'Collect references for the garden brief', ownerId: 'research', status: 'thinking', progress: 38 },
  { id: 't2', title: 'Split the next feature into small steps', ownerId: 'planner', status: 'working', progress: 52 },
  { id: 't3', title: 'Draft the calm status update', ownerId: 'writer', status: 'working', progress: 45 },
  { id: 't4', title: 'Review claims and edge cases', ownerId: 'reviewer', status: 'reviewing', progress: 71 },
  { id: 't5', title: 'Keep recent garden notes warm', ownerId: 'memory', status: 'done', progress: 100 },
]

function buildStats(agents: GardenAgent[], tasksCompleted: number) {
  const activeAgents = agents.filter(
    (agent) => agent.status === 'working' || agent.status === 'thinking' || agent.status === 'reviewing',
  ).length
  const busyRatio = agents.length === 0 ? 0 : activeAgents / agents.length
  return {
    harmony: Number((96.4 + busyRatio * 2.8).toFixed(1)),
    activeAgents,
    tasksCompleted,
  }
}

function clipText(value: string, max = 220) {
  const next = value.replace(/\s+/g, ' ').trim()
  return next.length > max ? `${next.slice(0, max - 1)}…` : next
}

function redactSecret(message: string, secret?: string) {
  if (!secret) {
    return message
  }
  return message.split(secret).join('[redacted]')
}

function isHttpsRepo(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !value.includes('your-org/your-repo')
  } catch {
    return false
  }
}

function geminiModelId(info: GeminiModelInfo) {
  if (info.baseModelId) {
    return info.baseModelId
  }
  return info.name?.replace(/^models\//, '') ?? ''
}

function pickGeminiModel(models: GeminiModelInfo[]) {
  const usable = models
    .filter((item) => item.supportedGenerationMethods?.includes('generateContent'))
    .map(geminiModelId)
    .filter(
      (id) =>
        Boolean(id) &&
        !id.includes('embedding') &&
        !id.includes('imagen') &&
        !id.includes('veo') &&
        !id.includes('tts') &&
        !id.includes('live') &&
        !id.includes('audio'),
    )

  for (const preferred of PREFERRED_GEMINI_MODELS) {
    if (usable.includes(preferred)) {
      return preferred
    }
  }

  return (
    usable.find((id) => id.includes('flash-lite')) ||
    usable.find((id) => id.includes('flash')) ||
    usable[0] ||
    ''
  )
}

function stripJsonFence(raw: string) {
  const trimmed = raw.trim()
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return match ? match[1] : trimmed
}

function parseGeminiAgentReply(raw: string, agent: GardenAgent) {
  const cleaned = stripJsonFence(raw)
  try {
    const parsed = JSON.parse(cleaned) as { thought?: string; task?: string; note?: string }
    return {
      thought: clipText(parsed.thought || cleaned),
      task: clipText(parsed.task || agent.task, 120),
      note: clipText(parsed.note || parsed.thought || cleaned),
    }
  } catch {
    return {
      thought: clipText(cleaned),
      task: agent.task,
      note: clipText(cleaned),
    }
  }
}

function buildGeminiAgentPrompt(agent: GardenAgent, gardenSummary: string) {
  return [
    'You are a calm experiment agent inside Garden of Agents.',
    `Role: ${agent.name}. ${agent.role}.`,
    `Current task: ${agent.task}.`,
    `Garden state: ${gardenSummary}`,
    'Reply with JSON only, using keys thought, task, and note.',
    'Keep each value under 180 characters. Do not mention API keys or secrets.',
  ].join(' ')
}

function localOrchestratorPlan(mission: string): OrchestratorPlan {
  return {
    summary: `Local plan for: ${mission}`,
    researchNote: 'Simulation gathered a short garden brief from the mission text.',
    writerBrief: 'Simulation drafted a keeper update from the mission.',
    reviewNote: 'Simulation checked that the mission has a clear implementation branch.',
    needsCloudAgent: true,
    cloudPrompt: mission,
  }
}

function parseOrchestratorPlan(raw: string, mission: string): OrchestratorPlan {
  const cleaned = stripJsonFence(raw)
  try {
    const parsed = JSON.parse(cleaned) as Partial<OrchestratorPlan>
    return {
      summary: clipText(parsed.summary || `Plan for: ${mission}`),
      researchNote: clipText(parsed.researchNote || 'Research notes are ready for the grove.'),
      writerBrief: clipText(parsed.writerBrief || 'Writer brief is ready.'),
      reviewNote: clipText(parsed.reviewNote || 'Review notes are ready.'),
      needsCloudAgent: parsed.needsCloudAgent !== false,
      cloudPrompt: clipText(parsed.cloudPrompt || mission, 400),
    }
  } catch {
    return localOrchestratorPlan(mission)
  }
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}

async function readJson<T>(request: Request): Promise<T> {
  const raw = await request.text()
  if (!raw.trim()) {
    return {} as T
  }
  return JSON.parse(raw) as T
}

function resolveKeys(
  request: Request,
  override?: { geminiApiKey?: string; cursorApiKey?: string },
): ResolvedKeys {
  const envGemini = (process.env.GEMINI_API_KEY ?? '').trim()
  const envCursor = (process.env.CURSOR_API_KEY ?? '').trim()
  const headerGemini = (request.headers.get('x-gemini-api-key') ?? '').trim()
  const headerCursor = (request.headers.get('x-cursor-api-key') ?? '').trim()
  const bodyGemini = typeof override?.geminiApiKey === 'string' ? override.geminiApiKey.trim() : ''
  const bodyCursor = typeof override?.cursorApiKey === 'string' ? override.cursorApiKey.trim() : ''

  const geminiKey = bodyGemini || headerGemini || envGemini
  const cursorKey = bodyCursor || headerCursor || envCursor

  const geminiSource: KeySource = bodyGemini || headerGemini ? 'session' : envGemini ? 'env' : 'none'
  const cursorSource: KeySource = bodyCursor || headerCursor ? 'session' : envCursor ? 'env' : 'none'

  return { geminiKey, cursorKey, geminiSource, cursorSource }
}

function publicError(cause: unknown, secret?: string, fallback = 'Request failed.') {
  const message = cause instanceof Error ? cause.message : fallback
  return redactSecret(message, secret)
}

async function geminiFetch(apiKey: string, path: string, init?: RequestInit) {
  const response = await fetch(`${GEMINI_ROOT}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
      ...(init?.headers ?? {}),
    },
  })
  const body = (await response.json()) as GeminiGenerateResponse
  if (!response.ok) {
    throw new Error(body.error?.message || `Gemini request failed with status ${response.status}.`)
  }
  return body
}

async function checkGemini(apiKey: string) {
  if (!apiKey) {
    return { live: false, model: '', error: '' }
  }
  try {
    const listed = await geminiFetch(apiKey, '/models')
    const model = pickGeminiModel(listed.models ?? [])
    if (!model) {
      throw new Error('This Gemini key cannot access a generateContent model.')
    }
    return { live: true, model, error: '' }
  } catch (cause) {
    return {
      live: false,
      model: '',
      error: publicError(cause, apiKey, 'Gemini connection failed.'),
    }
  }
}

async function generateGeminiText(apiKey: string, model: string, prompt: string, maxOutputTokens = 280) {
  const body = await geminiFetch(apiKey, `/models/${model}:generateContent`, {
    method: 'POST',
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        maxOutputTokens,
        temperature: 0.35,
        responseMimeType: 'application/json',
      },
    }),
  })
  const text = body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join(' ') ?? ''
  if (!text.trim()) {
    throw new Error('Gemini returned an empty reply.')
  }
  return text
}

async function runGeminiSinglePass(
  apiKey: string,
  model: string,
  agents: GardenAgent[],
  requestedIndex = 0,
  requestedAgentId?: string,
) {
  const geminiAgents = GEMINI_AGENT_IDS.map((id) => agents.find((agent) => agent.id === id)).filter(
    (agent): agent is GardenAgent => Boolean(agent),
  )
  const agent =
    (requestedAgentId ? geminiAgents.find((item) => item.id === requestedAgentId) : undefined) ??
    geminiAgents[Math.abs(requestedIndex) % Math.max(1, geminiAgents.length)]
  if (!agent) {
    throw new Error('No Gemini experiment agent is available.')
  }

  const gardenSummary = agents.map((item) => `${item.name}: ${item.status} / ${item.task}`).join('; ')
  const raw = await generateGeminiText(apiKey, model, buildGeminiAgentPrompt(agent, gardenSummary), 180)
  const parsed = parseGeminiAgentReply(raw, agent)
  const note: GeminiAgentNote = {
    agentId: agent.id,
    thought: parsed.thought,
    task: parsed.task,
    note: parsed.note,
    updatedAt: Date.now(),
  }
  const currentPos = geminiAgents.findIndex((item) => item.id === agent.id)
  const nextIndex = (Math.max(0, currentPos) + 1) % Math.max(1, geminiAgents.length)
  return { note, nextIndex }
}

function describeCursorEvent(event: SDKMessage) {
  switch (event.type) {
    case 'assistant':
      return event.message.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join(' ')
    case 'thinking':
      return event.text
    case 'tool_call':
      return `${event.name}: ${event.status}`
    case 'status':
      return event.message ? `${event.status}: ${event.message}` : event.status
    case 'task':
      return event.text ?? event.status ?? 'Task update'
    case 'summary':
      return `Summary ${event.status}`
    case 'system':
      return 'Cloud Agent session started'
    default:
      return ''
  }
}

async function checkCursor(apiKey: string): Promise<{
  live: boolean
  error: string
  agents: CursorCloudAgentSummary[]
}> {
  if (!apiKey) {
    return { live: false, error: '', agents: [] }
  }
  try {
    const { Agent, Cursor } = await import('@cursor/sdk')
    await Cursor.me({ apiKey })
    const listed = await Agent.list({
      runtime: 'cloud',
      apiKey,
      limit: 20,
      includeArchived: false,
    })
    const agents: CursorCloudAgentSummary[] = listed.items.map((item) => ({
      id: item.agentId,
      name: item.name || 'Cloud Agent',
      summary: item.summary || 'No summary yet',
      status: (item.status ?? (item.runtime === 'cloud' ? item.lifecycleStatus : undefined)) || 'unknown',
      repos: item.runtime === 'cloud' ? (item.repos ?? []) : [],
    }))
    return { live: true, error: '', agents }
  } catch (cause) {
    return {
      live: false,
      error: publicError(cause, apiKey, 'Cursor connection failed.'),
      agents: [],
    }
  }
}

async function inspectCursorRun(apiKey: string, agentId: string): Promise<CursorRunTrace> {
  const { Agent } = await import('@cursor/sdk')
  const runs = await Agent.listRuns(agentId, {
    runtime: 'cloud',
    apiKey,
    limit: 1,
  })
  const latest = runs.items[0]
  if (!latest) {
    throw new Error('This Cloud Agent has no run to inspect yet.')
  }

  const run = await Agent.getRun(latest.id, {
    runtime: 'cloud',
    agentId,
    apiKey,
  })

  const lines: string[] = [`Run ${run.id} · status: ${run.status}`]
  if (run.supports('stream')) {
    const deadline = Date.now() + 3500
    const iterator = run.stream()[Symbol.asyncIterator]()
    try {
      while (Date.now() < deadline && lines.length < 28) {
        const remaining = deadline - Date.now()
        if (remaining <= 0) {
          break
        }
        let timer: ReturnType<typeof setTimeout> | undefined
        const next = await Promise.race([
          iterator.next(),
          new Promise<null>((resolve) => {
            timer = setTimeout(() => resolve(null), remaining)
          }),
        ])
        if (timer) {
          clearTimeout(timer)
        }
        if (!next || next.done) {
          break
        }
        const line = describeCursorEvent(next.value).replace(/\s+/g, ' ').trim()
        if (line) {
          lines.push(line)
        }
      }
    } catch {
      // Bounded snapshot timeout is expected on serverless functions.
    } finally {
      void iterator.return?.()
    }
  }

  return {
    agentId,
    runId: run.id,
    status: run.status,
    lines: lines.slice(-40),
  }
}

function buildStatusPayload(
  keys: ResolvedKeys,
  gemini: { live: boolean; model: string; error: string },
  cursor: { live: boolean; error: string; agents: CursorCloudAgentSummary[] },
) {
  const mode =
    gemini.live && cursor.live
      ? 'live'
      : gemini.live
        ? 'gemini-connected'
        : cursor.live
          ? 'cursor-connected'
          : 'simulation'

  return {
    ok: true,
    mode,
    server: 'vercel' as const,
    liveEvents: false,
    geminiConfigured: keys.geminiKey.length > 0,
    cursorConfigured: keys.cursorKey.length > 0,
    geminiSource: keys.geminiSource,
    cursorSource: keys.cursorSource,
    geminiLive: gemini.live,
    cursorLive: cursor.live,
    geminiError: gemini.error,
    geminiModel: gemini.model,
    cursorError: cursor.error,
    cursorAgentCount: cursor.agents.length,
    ideSessionCount: 0,
  }
}

function getPathname(request: Request) {
  const url = new URL(request.url)
  const matched = url.searchParams.get('path')
  if (matched) {
    return `/api/${matched.replace(/^\/+/, '').replace(/\/+$/, '')}`
  }
  return url.pathname.replace(/\/+$/, '') || '/'
}

async function handleApi(request: Request) {
  const method = request.method.toUpperCase()
  const pathname = getPathname(request)
  const baseAgents = DEFAULT_AGENTS.map((agent) => ({ ...agent }))
  const baseTasks = DEFAULT_TASKS.map((task) => ({ ...task }))
  const baseStats = buildStats(baseAgents, 23)

  if (method === 'GET' && pathname === '/api/health') {
    const keys = resolveKeys(request)
    const [gemini, cursor] = await Promise.all([
      checkGemini(keys.geminiKey),
      checkCursor(keys.cursorKey),
    ])
    return json(200, buildStatusPayload(keys, gemini, cursor))
  }

  if (method === 'GET' && pathname === '/api/verify') {
    const keys = resolveKeys(request)
    const [gemini, cursor] = await Promise.all([
      checkGemini(keys.geminiKey),
      checkCursor(keys.cursorKey),
    ])
    const status = buildStatusPayload(keys, gemini, cursor)
    return json(200, {
      ok: true,
      mode: status.mode,
      server: 'vercel',
      demo: {
        serverOnline: true,
        simulationEvents: true,
        keysStayOnServer: keys.geminiSource === 'env' || keys.cursorSource === 'env',
        browserFallbackAvailable: true,
      },
      live: {
        geminiConfigured: status.geminiConfigured,
        geminiLive: status.geminiLive,
        cursorConfigured: status.cursorConfigured,
        cursorLive: status.cursorLive,
        orchestratorCanLaunch: status.cursorLive,
      },
    })
  }

  if (method === 'GET' && pathname === '/api/garden') {
    const keys = resolveKeys(request)
    const [gemini, cursor] = await Promise.all([
      checkGemini(keys.geminiKey),
      checkCursor(keys.cursorKey),
    ])
    const status = buildStatusPayload(keys, gemini, cursor)
    return json(200, {
      type: 'snapshot',
      mode: status.mode,
      agents: baseAgents,
      tasks: baseTasks,
      stats: baseStats,
      cycle: 0,
      cursor: {
        live: cursor.live,
        error: cursor.error,
        agents: cursor.agents,
        run: null,
        ideSessions: [],
      },
      gemini: {
        live: gemini.live,
        error: gemini.error,
        model: gemini.model,
        notes: [],
        researchNote: '',
        reviewNote: '',
        writerDraft: '',
        memoryNote: '',
      },
      status,
    })
  }

  if (method === 'GET' && pathname === '/api/events') {
    return json(200, {
      ok: true,
      server: 'vercel',
      liveEvents: false,
      message: 'SSE streams are disabled on serverless deployments; using on-demand API updates.',
    })
  }

  if (method === 'GET' && pathname === '/api/gemini/status') {
    const keys = resolveKeys(request)
    const gemini = await checkGemini(keys.geminiKey)
    return json(200, {
      ok: true,
      live: gemini.live,
      error: gemini.error,
      model: gemini.model,
      notes: [],
      researchNote: '',
      reviewNote: '',
      writerDraft: '',
      memoryNote: '',
    })
  }

  if (method === 'GET' && pathname === '/api/orchestrator/status') {
    return json(200, {
      ok: true,
      phase: 'idle',
      mission: '',
      repository: '',
      summary: '',
      thought: 'The orchestrator is ready to plan the next garden mission.',
      error: '',
      launchedAgentId: '',
      steps: [],
    })
  }

  if (method === 'GET' && pathname === '/api/cursor/agents') {
    const keys = resolveKeys(request)
    const cursor = await checkCursor(keys.cursorKey)
    return json(200, {
      ok: true,
      live: cursor.live,
      error: cursor.error,
      agents: cursor.agents,
    })
  }

  if (method === 'POST' && pathname === '/api/keys') {
    try {
      const body = await readJson<{ geminiApiKey?: string; cursorApiKey?: string }>(request)
      const keys = resolveKeys(request, body)
      const [gemini, cursor] = await Promise.all([
        checkGemini(keys.geminiKey),
        checkCursor(keys.cursorKey),
      ])

      let initialNote: GeminiAgentNote | null = null
      let nextIndex = 0
      let passWarning = ''
      if (gemini.live && gemini.model && keys.geminiKey) {
        try {
          const pass = await runGeminiSinglePass(keys.geminiKey, gemini.model, baseAgents, 0)
          initialNote = pass.note
          nextIndex = pass.nextIndex
        } catch (cause) {
          passWarning = publicError(cause, keys.geminiKey, 'First Gemini pass could not run yet.')
        }
      }

      const status = buildStatusPayload(keys, gemini, cursor)
      const ok =
        (!body.geminiApiKey?.trim() || gemini.live) &&
        (!body.cursorApiKey?.trim() || cursor.live)

      const parts: string[] = []
      if (gemini.live) {
        parts.push(`Gemini live (${gemini.model})`)
      } else if (body.geminiApiKey?.trim() || keys.geminiKey) {
        parts.push(`Gemini error: ${gemini.error || 'Could not verify key.'}`)
      }
      if (cursor.live) {
        parts.push(`Cursor live (${cursor.agents.length} agents)`)
      } else if (body.cursorApiKey?.trim() || keys.cursorKey) {
        parts.push(`Cursor error: ${cursor.error || 'Could not verify key.'}`)
      }
      if (passWarning) {
        parts.push(passWarning)
      }

      return json(ok ? 200 : 400, {
        ...status,
        ok,
        cursorAgents: cursor.agents,
        geminiNote: initialNote,
        nextIndex,
        message:
          parts.join(' · ') ||
          'Provide a Gemini or Cursor API key to verify the connection on Vercel.',
      })
    } catch {
      return json(400, { ok: false, message: 'Invalid key payload.' })
    }
  }

  if (method === 'POST' && pathname === '/api/gemini/pass') {
    const keys = resolveKeys(request)
    if (!keys.geminiKey) {
      return json(400, {
        ok: false,
        message: 'Add a Gemini API key in Settings (or GEMINI_API_KEY in Vercel env) first.',
      })
    }
    try {
      const body = await readJson<{
        agents?: GardenAgent[]
        agentId?: string
        nextIndex?: number
      }>(request)
      const check = await checkGemini(keys.geminiKey)
      if (!check.live || !check.model) {
        return json(400, {
          ok: false,
          message: check.error || 'Gemini key could not be verified.',
        })
      }
      const agents = Array.isArray(body.agents) && body.agents.length > 0 ? body.agents : baseAgents
      const pass = await runGeminiSinglePass(
        keys.geminiKey,
        check.model,
        agents,
        typeof body.nextIndex === 'number' ? body.nextIndex : 0,
        body.agentId,
      )
      return json(200, {
        ok: true,
        live: true,
        model: check.model,
        note: pass.note,
        nextIndex: pass.nextIndex,
        message: `Gemini updated ${pass.note.agentId} using ${check.model}.`,
      })
    } catch (cause) {
      return json(502, {
        ok: false,
        message: publicError(cause, keys.geminiKey, 'Could not run a Gemini pass.'),
      })
    }
  }

  if (method === 'POST' && pathname === '/api/orchestrator/mission') {
    const keys = resolveKeys(request)
    try {
      const body = await readJson<{ mission?: string; repository?: string }>(request)
      const mission = body.mission?.trim() ?? ''
      const repository = body.repository?.trim() ?? ''
      if (mission.length < 8) {
        return json(400, { ok: false, message: 'Write a mission of at least 8 characters.' })
      }

      const [gemini, cursor] = await Promise.all([
        checkGemini(keys.geminiKey),
        checkCursor(keys.cursorKey),
      ])

      const steps: OrchestratorStep[] = []
      const addStep = (label: string, detail: string) => {
        steps.unshift({
          id: `${Date.now()}-${steps.length}`,
          label,
          detail: clipText(detail),
        })
      }

      addStep('Mission received', mission)
      let plan = localOrchestratorPlan(mission)
      let geminiNote: GeminiAgentNote | null = null

      if (gemini.live && gemini.model && keys.geminiKey) {
        const raw = await generateGeminiText(
          keys.geminiKey,
          gemini.model,
          [
            'You are the Garden Orchestrator.',
            `Mission: ${mission}`,
            `Repository: ${repository || 'none'}`,
            'Reply with JSON only using keys summary, researchNote, writerBrief, reviewNote, needsCloudAgent, cloudPrompt.',
            'If a repository URL is provided, set needsCloudAgent to true so a Cursor Cloud Agent can implement the mission.',
            'needsCloudAgent must be a boolean. Keep each text value under 180 characters.',
            'Do not mention API keys or secrets.',
          ].join(' '),
          320,
        )
        plan = parseOrchestratorPlan(raw, mission)
        if (isHttpsRepo(repository)) {
          plan = { ...plan, needsCloudAgent: true }
        } else if (!repository || repository.includes('your-org/your-repo')) {
          plan = { ...plan, needsCloudAgent: false }
        }
        addStep('Gemini plan', plan.summary)
        geminiNote = {
          agentId: 'research',
          thought: plan.researchNote,
          task: clipText(mission, 120),
          note: plan.researchNote,
          updatedAt: Date.now(),
        }
      } else {
        addStep(
          'Local plan',
          gemini.error
            ? `Gemini unavailable (${gemini.error}). Used a simulation plan.`
            : 'Gemini is not configured, so the orchestrator used a simulation plan.',
        )
      }

      addStep('Research', plan.researchNote)
      addStep('Writer', plan.writerBrief)
      addStep('Review', plan.reviewNote)

      const geminiNotes: GeminiAgentNote[] = gemini.live
        ? [
            ...(geminiNote ? [geminiNote] : []),
            {
              agentId: 'writer',
              thought: plan.writerBrief,
              task: clipText(mission, 120),
              note: plan.writerBrief,
              updatedAt: Date.now(),
            },
            {
              agentId: 'reviewer',
              thought: plan.reviewNote,
              task: clipText(mission, 120),
              note: plan.reviewNote,
              updatedAt: Date.now(),
            },
          ]
        : []

      let orchestrator: OrchestratorGardenState = {
        phase: 'delegating',
        mission,
        repository,
        summary: plan.summary,
        thought: plan.summary,
        error: '',
        launchedAgentId: '',
        steps,
      }

      if (!plan.needsCloudAgent) {
        orchestrator = {
          ...orchestrator,
          phase: 'done',
          thought: gemini.live
            ? `Gemini planned the mission: ${plan.summary}`
            : 'The plan stayed inside the grove. Add a Gemini key for AI planning or a repo URL for a Cloud Agent.',
        }
        addStep('Complete', orchestrator.thought)
        return json(200, {
          ok: true,
          ...orchestrator,
          geminiNotes,
          geminiModel: gemini.model,
          message: orchestrator.thought,
        })
      }

      if (!isHttpsRepo(repository)) {
        orchestrator = {
          ...orchestrator,
          phase: 'waiting',
          thought: 'A Cloud Agent is needed, but enter a real https repository URL first.',
        }
        addStep('Waiting', orchestrator.thought)
        return json(200, {
          ok: true,
          ...orchestrator,
          geminiNotes,
          geminiModel: gemini.model,
          message: orchestrator.thought,
        })
      }

      if (!keys.cursorKey || !cursor.live) {
        orchestrator = {
          ...orchestrator,
          phase: 'waiting',
          thought: keys.cursorKey
            ? `Cursor is not live yet: ${cursor.error || 'Verify your Cursor API key.'}`
            : 'Add a Cursor API key in Settings (or CURSOR_API_KEY in Vercel env) to launch a Cloud Agent.',
        }
        addStep('Waiting', orchestrator.thought)
        return json(200, {
          ok: true,
          ...orchestrator,
          geminiNotes,
          geminiModel: gemini.model,
          message: orchestrator.thought,
        })
      }

      const { Agent } = await import('@cursor/sdk')
      const agent = await Agent.create({
        apiKey: keys.cursorKey,
        name: 'Garden Cloud Coder',
        model: { id: 'composer-2.5' },
        cloud: {
          repos: [{ url: repository }],
          autoCreatePR: false,
          skipReviewerRequest: true,
        },
      })
      const run = await agent.send(plan.cloudPrompt)
      const cursorRun: CursorRunTrace = {
        agentId: agent.agentId,
        runId: run.id,
        status: run.status,
        lines: [`Launched Cloud Agent ${agent.agentId}`, `Run ${run.id} · status: ${run.status}`],
      }
      const nextAgents: CursorCloudAgentSummary[] = [
        {
          id: agent.agentId,
          name: 'Garden Cloud Coder',
          summary: mission,
          status: run.status,
          repos: [repository],
        },
        ...cursor.agents.filter((item) => item.id !== agent.agentId),
      ]

      addStep('Cloud Agent launched', agent.agentId)
      orchestrator = {
        ...orchestrator,
        phase: 'running',
        launchedAgentId: agent.agentId,
        thought: 'The orchestrator launched a Cursor Cloud Agent. Open Connections to refresh its run log.',
      }

      return json(200, {
        ok: true,
        ...orchestrator,
        geminiNotes,
        geminiModel: gemini.model,
        cursorAgents: nextAgents,
        cursorRun,
        message: 'The orchestrator launched a Cloud Agent for this mission.',
      })
    } catch (cause) {
      return json(502, {
        ok: false,
        message: publicError(cause, keys.geminiKey || keys.cursorKey, 'Could not start the garden mission.'),
      })
    }
  }

  if (method === 'POST' && pathname === '/api/cursor/launch') {
    const keys = resolveKeys(request)
    if (!keys.cursorKey) {
      return json(400, { ok: false, message: 'Add a Cursor API key in Settings first.' })
    }
    try {
      const body = await readJson<{ mission?: string; repository?: string }>(request)
      const mission = body.mission?.trim() ?? ''
      const repository = body.repository?.trim() ?? ''
      if (mission.length < 8) {
        return json(400, { ok: false, message: 'Write a mission of at least 8 characters.' })
      }
      if (!isHttpsRepo(repository)) {
        return json(400, { ok: false, message: 'Use a real https repository URL before launching.' })
      }
      const { Agent } = await import('@cursor/sdk')
      const agent = await Agent.create({
        apiKey: keys.cursorKey,
        name: 'Garden Cloud Coder',
        model: { id: 'composer-2.5' },
        cloud: {
          repos: [{ url: repository }],
          autoCreatePR: false,
          skipReviewerRequest: true,
        },
      })
      const run = await agent.send(mission)
      const cursorRun: CursorRunTrace = {
        agentId: agent.agentId,
        runId: run.id,
        status: run.status,
        lines: [`Launched Cloud Agent ${agent.agentId}`, `Run ${run.id} · status: ${run.status}`],
      }
      return json(200, {
        ok: true,
        agentId: agent.agentId,
        runId: run.id,
        cursorRun,
        message: 'Cloud Agent launched. Refresh run log to track updates.',
      })
    } catch (cause) {
      return json(502, {
        ok: false,
        message: publicError(cause, keys.cursorKey, 'Could not launch a Cloud Agent.'),
      })
    }
  }

  if (method === 'POST' && pathname === '/api/cursor/watch') {
    const keys = resolveKeys(request)
    if (!keys.cursorKey) {
      return json(400, { ok: false, message: 'Add a Cursor API key in Settings first.' })
    }
    try {
      const body = await readJson<{ agentId?: string }>(request)
      const agentId = body.agentId?.trim() ?? ''
      if (!agentId.startsWith('bc-')) {
        return json(400, { ok: false, message: 'Choose a Cloud Agent id that starts with bc-.' })
      }
      const run = await inspectCursorRun(keys.cursorKey, agentId)
      return json(200, {
        ok: true,
        agentId: run.agentId,
        runId: run.runId,
        run,
        message: `Fetched latest run (${run.status}).`,
      })
    } catch (cause) {
      return json(502, {
        ok: false,
        message: publicError(cause, keys.cursorKey, 'Could not fetch that Cloud Agent run.'),
      })
    }
  }

  if (method === 'POST' && pathname === '/api/cursor/cancel') {
    const keys = resolveKeys(request)
    if (!keys.cursorKey) {
      return json(400, { ok: false, message: 'Add a Cursor API key in Settings first.' })
    }
    try {
      const body = await readJson<{ agentId?: string; runId?: string }>(request)
      const agentId = body.agentId?.trim() ?? ''
      const runId = body.runId?.trim() ?? ''
      if (!agentId.startsWith('bc-') || !runId) {
        return json(400, { ok: false, message: 'Active Cloud Agent id and run id are required to cancel.' })
      }
      const { Agent } = await import('@cursor/sdk')
      await Agent.cancelRun(runId, {
        runtime: 'cloud',
        agentId,
        apiKey: keys.cursorKey,
      })
      return json(200, {
        ok: true,
        agentId,
        runId,
        status: 'cancelled',
        message: 'Cloud Agent run cancelled.',
      })
    } catch (cause) {
      return json(502, {
        ok: false,
        message: publicError(cause, keys.cursorKey, 'Could not cancel the Cloud Agent run.'),
      })
    }
  }

  if (method === 'POST' && pathname === '/api/cursor/follow-up') {
    const keys = resolveKeys(request)
    if (!keys.cursorKey) {
      return json(400, { ok: false, message: 'Add a Cursor API key in Settings first.' })
    }
    try {
      const body = await readJson<{ agentId?: string; message?: string }>(request)
      const agentId = body.agentId?.trim() ?? ''
      const message = body.message?.trim() ?? ''
      if (!agentId.startsWith('bc-')) {
        return json(400, { ok: false, message: 'Choose a Cloud Agent id that starts with bc-.' })
      }
      if (message.length < 4) {
        return json(400, { ok: false, message: 'Write a follow-up of at least 4 characters.' })
      }
      const { Agent } = await import('@cursor/sdk')
      const agent = await Agent.resume(agentId, { apiKey: keys.cursorKey })
      const run = await agent.send(message)
      return json(200, {
        ok: true,
        agentId,
        runId: run.id,
        run: {
          agentId,
          runId: run.id,
          status: run.status,
          lines: [`Follow-up sent to ${agentId}`, `Run ${run.id} · status: ${run.status}`],
        } satisfies CursorRunTrace,
        message: 'Follow-up sent. Click refresh to check progress.',
      })
    } catch (cause) {
      return json(502, {
        ok: false,
        message: publicError(cause, keys.cursorKey, 'Could not send the follow-up.'),
      })
    }
  }

  if (method === 'POST' && pathname === '/api/hooks/cursor') {
    try {
      const body = await readJson<Record<string, unknown>>(request)
      const event = String(body.hookEventName ?? body.hook_event_name ?? 'unknown')
      const sessionId = String(body.sessionId ?? body.session_id ?? body.conversationId ?? 'unknown')
      return json(200, {
        ok: true,
        event,
        sessionId,
        message: 'IDE hooks are accepted; live session lists require the local server.',
      })
    } catch {
      return json(400, { ok: false, message: 'Invalid IDE hook payload.' })
    }
  }

  return json(404, { ok: false, message: `Not found: ${pathname}` })
}

export async function GET(request: Request) {
  return handleApi(request)
}

export async function POST(request: Request) {
  return handleApi(request)
}
