import { Agent, Cursor, type Run, type SDKAgent, type SDKMessage } from '@cursor/sdk'
import { getCursorApiKey } from './config'
import { listIdeSessions } from './ide-hooks'
import type { CursorCloudAgentSummary, CursorGardenState, CursorRunTrace } from '../src/types'

const MAX_LINES = 40

let live = false
let error = ''
let agents: CursorCloudAgentSummary[] = []
let runTrace: CursorRunTrace | null = null
let watching = false
let activeAgent: SDKAgent | null = null
let activeRun: Run | null = null

function publicError(cause: unknown) {
  const apiKey = getCursorApiKey()
  const message = cause instanceof Error ? cause.message : 'Cursor request failed.'
  return apiKey ? message.split(apiKey).join('[redacted]') : message
}

function pushLine(line: string) {
  if (!runTrace) {
    return
  }
  const next = line.replace(/\s+/g, ' ').trim()
  if (!next) {
    return
  }
  runTrace = {
    ...runTrace,
    lines: [...runTrace.lines, next].slice(-MAX_LINES),
  }
}

function describeEvent(event: SDKMessage) {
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

function toSummary(agent: {
  agentId: string
  name: string
  summary: string
  status?: string
  repos?: string[]
}): CursorCloudAgentSummary {
  return {
    id: agent.agentId,
    name: agent.name || 'Cloud Agent',
    summary: agent.summary || 'No summary yet',
    status: agent.status ?? 'unknown',
    repos: agent.repos ?? [],
  }
}

async function disposeActiveAgent() {
  if (!activeAgent) {
    return
  }
  const agent = activeAgent
  activeAgent = null
  await agent[Symbol.asyncDispose]()
}

async function followRun(run: Run) {
  activeRun = run
  runTrace = {
    agentId: run.agentId,
    runId: run.id,
    status: run.status,
    lines: runTrace?.runId === run.id ? runTrace.lines : [],
  }
  pushLine(`Watching run ${run.id}`)

  if (run.supports('stream')) {
    for await (const event of run.stream()) {
      if (event.type === 'status') {
        runTrace = runTrace ? { ...runTrace, status: event.status.toLowerCase() } : runTrace
      }
      pushLine(describeEvent(event))
    }
  }

  const result = await run.wait()
  runTrace = runTrace
    ? {
        ...runTrace,
        status: result.status,
      }
    : runTrace
  if (result.result) {
    pushLine(result.result)
  } else if (result.error?.message) {
    pushLine(result.error.message)
  } else if (result.status === 'cancelled') {
    pushLine('Cloud Agent run cancelled.')
  }
  if (activeRun?.id === run.id) {
    activeRun = null
  }
}

export function getCursorGardenState(): CursorGardenState {
  return {
    live,
    error,
    agents: agents.map((agent) => ({ ...agent, repos: [...agent.repos] })),
    run: runTrace
      ? {
          ...runTrace,
          lines: [...runTrace.lines],
        }
      : null,
    ideSessions: listIdeSessions(),
  }
}

export async function refreshCursorConnection() {
  const apiKey = getCursorApiKey()
  if (!apiKey) {
    live = false
    error = ''
    agents = []
    return getCursorGardenState()
  }

  try {
    await Cursor.me({ apiKey })
    const listed = await Agent.list({
      runtime: 'cloud',
      apiKey,
      limit: 20,
      includeArchived: false,
    })
    const listedAgents = listed.items.map((item) =>
      toSummary({
        agentId: item.agentId,
        name: item.name,
        summary: item.summary,
        status: item.status ?? (item.runtime === 'cloud' ? item.lifecycleStatus : undefined),
        repos: item.runtime === 'cloud' ? item.repos : [],
      }),
    )
    const knownIds = new Set(listedAgents.map((item) => item.id))
    agents = [...agents.filter((item) => !knownIds.has(item.id)), ...listedAgents]
    live = true
    error = ''
  } catch (cause) {
    live = false
    error = publicError(cause)
  }

  return getCursorGardenState()
}

export async function launchCloudAgent(mission: string, repository: string) {
  const apiKey = getCursorApiKey()
  if (!apiKey) {
    throw new Error('Store a Cursor API key on the local server before launching.')
  }
  if (watching) {
    throw new Error('A Cloud Agent run is already streaming.')
  }

  watching = true
  error = ''

  try {
    const agent = await Agent.create({
      apiKey,
      name: 'Garden Cloud Coder',
      model: { id: 'composer-2.5' },
      cloud: {
        repos: [{ url: repository }],
        autoCreatePR: false,
        skipReviewerRequest: true,
      },
    })
    activeAgent = agent
    const run = await agent.send(mission)
    agents = [
      {
        id: agent.agentId,
        name: 'Garden Cloud Coder',
        summary: mission,
        status: 'running',
        repos: [repository],
      },
      ...agents.filter((item) => item.id !== agent.agentId),
    ]
    void followRun(run)
      .catch((cause) => {
        error = publicError(cause)
        if (runTrace) {
          runTrace = { ...runTrace, status: 'error' }
        }
      })
      .finally(() => {
        watching = false
        void disposeActiveAgent()
        void refreshCursorConnection()
      })

    return {
      agentId: agent.agentId,
      runId: run.id,
    }
  } catch (cause) {
    watching = false
    await disposeActiveAgent()
    const message = publicError(cause)
    error = message
    throw new Error(message)
  }
}

export async function watchCloudAgent(agentId: string) {
  const apiKey = getCursorApiKey()
  if (!apiKey) {
    throw new Error('Store a Cursor API key on the local server before streaming a run.')
  }
  if (watching) {
    throw new Error('A Cloud Agent run is already streaming.')
  }

  watching = true
  error = ''

  try {
    const runs = await Agent.listRuns(agentId, {
      runtime: 'cloud',
      apiKey,
      limit: 1,
    })
    const latest = runs.items[0]
    if (!latest) {
      throw new Error('This Cloud Agent has no run to stream yet.')
    }

    const run = latest.supports('stream')
      ? latest
      : await Agent.getRun(latest.id, {
          runtime: 'cloud',
          agentId,
          apiKey,
        })

    void followRun(run)
      .catch((cause) => {
        error = publicError(cause)
        if (runTrace) {
          runTrace = { ...runTrace, status: 'error' }
        }
      })
      .finally(() => {
        watching = false
        void refreshCursorConnection()
      })

    return {
      agentId,
      runId: run.id,
    }
  } catch (cause) {
    watching = false
    const message = publicError(cause)
    error = message
    throw new Error(message)
  }
}

export async function cancelCloudRun() {
  const apiKey = getCursorApiKey()
  if (!apiKey) {
    throw new Error('Store a Cursor API key on the local server before cancelling a run.')
  }
  if (!runTrace) {
    throw new Error('There is no Cloud Agent run to cancel.')
  }

  try {
    const run =
      activeRun ??
      (await Agent.getRun(runTrace.runId, {
        runtime: 'cloud',
        agentId: runTrace.agentId,
        apiKey,
      }))

    if (run.supports('cancel')) {
      await run.cancel()
    } else {
      await Agent.cancelRun(run.id, {
        runtime: 'cloud',
        agentId: run.agentId,
        apiKey,
      })
    }

    runTrace = {
      ...runTrace,
      status: 'cancelled',
    }
    pushLine('Cancel requested for the active Cloud Agent run.')
    return {
      agentId: runTrace.agentId,
      runId: runTrace.runId,
    }
  } catch (cause) {
    const message = publicError(cause)
    error = message
    throw new Error(message)
  }
}

export async function followUpCloudAgent(agentId: string, message: string) {
  const apiKey = getCursorApiKey()
  if (!apiKey) {
    throw new Error('Store a Cursor API key on the local server before sending a follow-up.')
  }
  if (watching) {
    throw new Error('Wait for the current Cloud Agent run to finish or cancel it first.')
  }
  if (!agentId.startsWith('bc-')) {
    throw new Error('Choose a Cloud Agent id that starts with bc-.')
  }
  if (message.trim().length < 4) {
    throw new Error('Write a follow-up of at least 4 characters.')
  }

  watching = true
  error = ''

  try {
    const agent = await Agent.resume(agentId, { apiKey })
    activeAgent = agent
    const run = await agent.send(message.trim())
    void followRun(run)
      .catch((cause) => {
        error = publicError(cause)
        if (runTrace) {
          runTrace = { ...runTrace, status: 'error' }
        }
      })
      .finally(() => {
        watching = false
        void disposeActiveAgent()
        void refreshCursorConnection()
      })

    return {
      agentId,
      runId: run.id,
    }
  } catch (cause) {
    watching = false
    await disposeActiveAgent()
    const messageText = publicError(cause)
    error = messageText
    throw new Error(messageText)
  }
}