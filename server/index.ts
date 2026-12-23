import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { getSecretStatus, saveSecrets } from './config'
import {
  cancelCloudRun,
  followUpCloudAgent,
  getCursorGardenState,
  launchCloudAgent,
  refreshCursorConnection,
  watchCloudAgent,
} from './cursor'
import {
  getGeminiGardenState,
  overlayGeminiAgents,
  refreshGeminiConnection,
  runGeminiPass,
} from './gemini'
import { recordIdeHook } from './ide-hooks'
import {
  getOrchestratorState,
  markOrchestratorCancelled,
  overlayOrchestrator,
  startGardenMission,
  syncOrchestratorWithCursor,
} from './orchestrator'
import {
  advanceSnapshot,
  buildStats,
  createInitialSnapshot,
  type GardenSnapshot,
} from '../shared/simulation'

const HOST = '127.0.0.1'
const PORT = 8787
const clients = new Set<ServerResponse>()

let snapshot: GardenSnapshot = createInitialSnapshot()

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  response.end(JSON.stringify(body))
}

function readBody(request: IncomingMessage) {
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => {
      chunks.push(chunk)
    })
    request.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'))
    })
    request.on('error', reject)
  })
}

function isHttpsRepo(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !value.includes('your-org/your-repo')
  } catch {
    return false
  }
}

function overlayCursor(current: GardenSnapshot): GardenSnapshot {
  const cursor = getCursorGardenState()
  const gemini = getGeminiGardenState()
  const latestIde = cursor.ideSessions[0]
  const runActive =
    cursor.run?.status === 'running' ||
    cursor.run?.status === 'creating' ||
    cursor.run?.status === 'CREATING' ||
    cursor.run?.status === 'RUNNING'

  const agents = current.agents.map((agent) => {
    if (agent.id === 'coder') {
      if (cursor.run && runActive) {
        const latestLine = cursor.run.lines.at(-1) ?? 'Streaming a Cursor Cloud Agent run.'
        return {
          ...agent,
          status: 'working' as const,
          progress: Math.min(92, 18 + cursor.run.lines.length * 4),
          task: latestLine,
          thought: latestLine,
        }
      }
      if (cursor.run?.status === 'finished') {
        const latestLine = cursor.run.lines.at(-1) ?? 'Cloud Agent run finished.'
        return {
          ...agent,
          status: 'done' as const,
          progress: 100,
          task: 'Cloud Agent run finished',
          thought: latestLine,
        }
      }
      if (cursor.run?.status === 'cancelled') {
        return {
          ...agent,
          status: 'idle' as const,
          progress: agent.progress,
          task: 'Cloud Agent run cancelled',
          thought: 'The active Cloud Agent run was cancelled.',
        }
      }
      if (cursor.live) {
        return {
          ...agent,
          thought: cursor.agents.length
            ? `${cursor.agents.length} Cloud Agents are visible from this account.`
            : 'Cursor is connected. No Cloud Agents are listed yet.',
        }
      }
    }

    if (agent.id === 'scout' && latestIde && !gemini.live) {
      return {
        ...agent,
        thought: `IDE ${latestIde.event} from session ${latestIde.sessionId.slice(0, 8)}.`,
      }
    }

    return agent
  })

  return {
    ...current,
    agents,
    stats: buildStats(agents, current.stats.tasksCompleted),
  }
}

function currentStatus() {
  const secrets = getSecretStatus()
  const cursor = getCursorGardenState()
  const gemini = getGeminiGardenState()
  const mode =
    gemini.live && cursor.live
      ? ('live' as const)
      : gemini.live
        ? ('gemini-connected' as const)
        : cursor.live
          ? ('cursor-connected' as const)
          : ('simulation' as const)
  return {
    ok: true,
    mode,
    server: 'local',
    liveEvents: true,
    geminiConfigured: secrets.geminiConfigured,
    cursorConfigured: secrets.cursorConfigured,
    geminiLive: gemini.live,
    cursorLive: cursor.live,
    geminiError: gemini.error,
    geminiModel: gemini.model,
    cursorError: cursor.error,
    cursorAgentCount: cursor.agents.length,
    ideSessionCount: cursor.ideSessions.length,
  }
}

function overlayGemini(current: GardenSnapshot): GardenSnapshot {
  const gemini = getGeminiGardenState()
  if (!gemini.live) {
    return current
  }

  const agents = overlayGeminiAgents(current.agents)
  const tasks = current.tasks.map((task) => {
    const owner = agents.find((agent) => agent.id === task.ownerId)
    if (!owner || owner.source !== 'gemini') {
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
    ...current,
    agents,
    tasks,
    stats: buildStats(agents, current.stats.tasksCompleted),
  }
}

function overlayMission(current: GardenSnapshot): GardenSnapshot {
  syncOrchestratorWithCursor()
  const agents = overlayOrchestrator(current.agents)
  return {
    ...current,
    agents,
    stats: buildStats(agents, current.stats.tasksCompleted),
  }
}

function gardenPayload() {
  const view = overlayMission(overlayCursor(overlayGemini(snapshot)))
  return {
    type: 'snapshot',
    mode: currentStatus().mode,
    ...view,
    cursor: getCursorGardenState(),
    gemini: getGeminiGardenState(),
    orchestrator: getOrchestratorState(),
    status: currentStatus(),
  }
}

function broadcast() {
  const payload = `event: garden\ndata: ${JSON.stringify(gardenPayload())}\n\n`

  for (const client of clients) {
    client.write(payload)
  }
}

async function handleRequest(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? '/', `http://${HOST}:${PORT}`)

  if (request.method === 'GET' && url.pathname === '/api/health') {
    sendJson(response, 200, currentStatus())
    return
  }

  if (request.method === 'GET' && url.pathname === '/api/verify') {
    const status = currentStatus()
    sendJson(response, 200, {
      ok: true,
      mode: status.mode,
      demo: {
        serverOnline: true,
        simulationEvents: true,
        keysStayOnServer: true,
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
    return
  }

  if (request.method === 'GET' && url.pathname === '/api/garden') {
    sendJson(response, 200, gardenPayload())
    return
  }

  if (request.method === 'GET' && url.pathname === '/api/orchestrator/status') {
    sendJson(response, 200, {
      ok: true,
      ...getOrchestratorState(),
    })
    return
  }

  if (request.method === 'GET' && url.pathname === '/api/gemini/status') {
    sendJson(response, 200, {
      ok: true,
      ...getGeminiGardenState(),
    })
    return
  }

  if (request.method === 'GET' && url.pathname === '/api/cursor/agents') {
    const cursor = getCursorGardenState()
    sendJson(response, 200, {
      ok: true,
      live: cursor.live,
      error: cursor.error,
      agents: cursor.agents,
    })
    return
  }

  if (request.method === 'GET' && url.pathname === '/api/events') {
    response.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
    })
    response.write(`event: garden\ndata: ${JSON.stringify(gardenPayload())}\n\n`)
    clients.add(response)
    request.on('close', () => {
      clients.delete(response)
    })
    return
  }

  if (request.method === 'POST' && url.pathname === '/api/keys') {
    try {
      const raw = await readBody(request)
      const body = raw ? (JSON.parse(raw) as { geminiApiKey?: string; cursorApiKey?: string }) : {}
      const status = saveSecrets(body)
      await Promise.all([refreshCursorConnection(), refreshGeminiConnection()])
      if (getGeminiGardenState().live) {
        try {
          await runGeminiPass(snapshot.agents)
        } catch {
          // Connection can succeed even if the first experiment pass is rate-limited.
        }
      }
      broadcast()
      sendJson(response, 200, {
        ok: true,
        ...status,
        geminiLive: getGeminiGardenState().live,
        cursorLive: getCursorGardenState().live,
        message: 'Keys stay on the local server and are not returned to the browser.',
      })
    } catch {
      sendJson(response, 400, { ok: false, message: 'Invalid key payload.' })
    }
    return
  }

  if (request.method === 'POST' && url.pathname === '/api/orchestrator/mission') {
    try {
      const raw = await readBody(request)
      const body = raw ? (JSON.parse(raw) as { mission?: string; repository?: string }) : {}
      const mission = body.mission?.trim() ?? ''
      const repository = body.repository?.trim() ?? ''
      const result = await startGardenMission(mission, repository)
      broadcast()
      sendJson(response, 200, {
        ok: true,
        ...result,
        message:
          result.phase === 'running'
            ? 'The orchestrator launched a Cloud Agent for this mission.'
            : result.phase === 'waiting'
              ? result.thought
              : result.thought || 'The orchestrator finished planning this mission.',
      })
    } catch (cause) {
      sendJson(response, 409, {
        ok: false,
        message: cause instanceof Error ? cause.message : 'Could not start the garden mission.',
      })
    }
    return
  }

  if (request.method === 'POST' && url.pathname === '/api/gemini/pass') {
    try {
      await runGeminiPass(snapshot.agents)
      broadcast()
      sendJson(response, 200, {
        ok: true,
        ...getGeminiGardenState(),
        message: 'Gemini finished the next experiment pass.',
      })
    } catch (cause) {
      sendJson(response, 409, {
        ok: false,
        message: cause instanceof Error ? cause.message : 'Could not run a Gemini pass.',
      })
    }
    return
  }

  if (request.method === 'POST' && url.pathname === '/api/cursor/launch') {
    try {
      const raw = await readBody(request)
      const body = raw ? (JSON.parse(raw) as { mission?: string; repository?: string }) : {}
      const mission = body.mission?.trim() ?? ''
      const repository = body.repository?.trim() ?? ''
      if (mission.length < 8) {
        sendJson(response, 400, { ok: false, message: 'Write a mission of at least 8 characters.' })
        return
      }
      if (!isHttpsRepo(repository)) {
        sendJson(response, 400, {
          ok: false,
          message: 'Use a real https repository URL before launching a Cloud Agent.',
        })
        return
      }
      const launched = await launchCloudAgent(mission, repository)
      broadcast()
      sendJson(response, 200, {
        ok: true,
        ...launched,
        message: 'Cloud Agent launched. The garden is streaming the run.',
      })
    } catch (cause) {
      sendJson(response, 409, {
        ok: false,
        message: cause instanceof Error ? cause.message : 'Could not launch a Cloud Agent.',
      })
    }
    return
  }

  if (request.method === 'POST' && url.pathname === '/api/cursor/cancel') {
    try {
      const cancelled = await cancelCloudRun()
      markOrchestratorCancelled()
      broadcast()
      sendJson(response, 200, {
        ok: true,
        ...cancelled,
        message: 'Cloud Agent run cancelled.',
      })
    } catch (cause) {
      sendJson(response, 409, {
        ok: false,
        message: cause instanceof Error ? cause.message : 'Could not cancel the Cloud Agent run.',
      })
    }
    return
  }

  if (request.method === 'POST' && url.pathname === '/api/cursor/follow-up') {
    try {
      const raw = await readBody(request)
      const body = raw ? (JSON.parse(raw) as { agentId?: string; message?: string }) : {}
      const agentId = body.agentId?.trim() || getCursorGardenState().run?.agentId || ''
      const message = body.message?.trim() ?? ''
      const followed = await followUpCloudAgent(agentId, message)
      broadcast()
      sendJson(response, 200, {
        ok: true,
        ...followed,
        message: 'Follow-up sent. The garden is streaming the new run.',
      })
    } catch (cause) {
      sendJson(response, 409, {
        ok: false,
        message: cause instanceof Error ? cause.message : 'Could not send the follow-up.',
      })
    }
    return
  }

  if (request.method === 'POST' && url.pathname === '/api/cursor/watch') {
    try {
      const raw = await readBody(request)
      const body = raw ? (JSON.parse(raw) as { agentId?: string }) : {}
      const agentId = body.agentId?.trim() ?? ''
      if (!agentId.startsWith('bc-')) {
        sendJson(response, 400, { ok: false, message: 'Choose a Cloud Agent id that starts with bc-.' })
        return
      }
      const watched = await watchCloudAgent(agentId)
      broadcast()
      sendJson(response, 200, {
        ok: true,
        ...watched,
        message: 'Streaming the latest Cloud Agent run.',
      })
    } catch (cause) {
      sendJson(response, 409, {
        ok: false,
        message: cause instanceof Error ? cause.message : 'Could not stream that Cloud Agent run.',
      })
    }
    return
  }

  if (request.method === 'POST' && url.pathname === '/api/hooks/cursor') {
    try {
      const raw = await readBody(request)
      const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
      const event = recordIdeHook(body)
      broadcast()
      sendJson(response, 200, { ok: true, event: event.event, sessionId: event.sessionId })
    } catch {
      sendJson(response, 400, { ok: false, message: 'Invalid IDE hook payload.' })
    }
    return
  }

  sendJson(response, 404, { ok: false, message: 'Not found' })
}

const server = createServer((request, response) => {
  void handleRequest(request, response)
})

server.listen(PORT, HOST, () => {
  console.log(`Garden local server listening on http://${HOST}:${PORT}`)
  void refreshCursorConnection()
  void refreshGeminiConnection()
})

setInterval(() => {
  snapshot = advanceSnapshot(snapshot)
  broadcast()
}, 2400)

setInterval(() => {
  void Promise.all([refreshCursorConnection(), refreshGeminiConnection()]).then(() => {
    broadcast()
  })
}, 12000)

setInterval(() => {
  if (!getGeminiGardenState().live) {
    return
  }
  void runGeminiPass(snapshot.agents)
    .then(() => {
      broadcast()
    })
    .catch(() => {
      broadcast()
    })
}, 20000)
