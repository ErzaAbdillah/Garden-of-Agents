import { getGeminiApiKey, getSecretStatus } from './config'
import type { GardenAgent } from '../src/types'
import type { GeminiAgentNote, GeminiGardenState } from '../src/types'

const GEMINI_ROOT = 'https://generativelanguage.googleapis.com/v1beta'
const PREFERRED_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-helium',
  'gemini-2.5-flash-lite',
]
const GEMINI_AGENT_IDS = ['research', 'planner', 'writer', 'reviewer', 'memory', 'scout'] as const

interface GeminiModelInfo {
  name?: string
  baseModelId?: string
  supportedGenerationMethods?: string[]
}

interface GeminiListResponse {
  models?: GeminiModelInfo[]
}

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>
    }
  }>
  error?: {
    message?: string
  }
}

let live = false
let error = ''
let model = ''
let notes: GeminiAgentNote[] = []
let nextAgentIndex = 0
let passing = false

function publicError(cause: unknown) {
  const apiKey = getGeminiApiKey()
  const message = cause instanceof Error ? cause.message : 'Gemini request failed.'
  return apiKey ? message.split(apiKey).join('[redacted]') : message
}

function clip(value: string, max = 220) {
  const next = value.replace(/\s+/g, ' ').trim()
  return next.length > max ? `${next.slice(0, max - 1)}…` : next
}

function noteFor(agentId: string) {
  return notes.find((item) => item.agentId === agentId)
}

function upsertNote(next: GeminiAgentNote) {
  notes = [next, ...notes.filter((item) => item.agentId !== next.agentId)]
}

async function geminiFetch(path: string, init?: RequestInit) {
  const apiKey = getGeminiApiKey()
  const response = await fetch(`${GEMINI_ROOT}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
      ...(init?.headers ?? {}),
    },
  })
  const body = (await response.json()) as GeminiGenerateResponse & GeminiListResponse
  if (!response.ok) {
    throw new Error(body.error?.message || `Gemini request failed with status ${response.status}.`)
  }
  return body
}

function modelId(info: GeminiModelInfo) {
  if (info.baseModelId) {
    return info.baseModelId
  }
  return info.name?.replace(/^models\//, '') ?? ''
}

function pickModel(models: GeminiModelInfo[]) {
  const usable = models
    .filter((item) => item.supportedGenerationMethods?.includes('generateContent'))
    .map(modelId)
    .filter(Boolean)

  for (const preferred of PREFERRED_MODELS) {
    if (usable.includes(preferred)) {
      return preferred
    }
  }

  return (
    usable.find((id) => id.includes('flash-lite')) ||
    usable.find((id) => id.includes('flash') && !id.includes('live') && !id.includes('tts')) ||
    usable[0] ||
    ''
  )
}

function parseAgentReply(raw: string, agent: GardenAgent) {
  try {
    const parsed = JSON.parse(raw) as { thought?: string; task?: string; note?: string }
    return {
      thought: clip(parsed.thought || raw),
      task: clip(parsed.task || agent.task, 120),
      note: clip(parsed.note || parsed.thought || raw),
    }
  } catch {
    return {
      thought: clip(raw),
      task: agent.task,
      note: clip(raw),
    }
  }
}

function buildPrompt(agent: GardenAgent, gardenSummary: string) {
  return [
    'You are a calm experiment agent inside Garden of Agents.',
    `Role: ${agent.name}. ${agent.role}.`,
    `Current task: ${agent.task}.`,
    `Garden state: ${gardenSummary}`,
    'Reply with JSON only, using keys thought, task, and note.',
    'Keep each value under 180 characters. Do not mention API keys or secrets.',
  ].join(' ')
}

export function getGeminiGardenState(): GeminiGardenState {
  return {
    live,
    error,
    model,
    notes: notes.map((item) => ({ ...item })),
    researchNote: noteFor('research')?.note ?? '',
    reviewNote: noteFor('reviewer')?.note ?? '',
    writerDraft: noteFor('writer')?.note ?? '',
    memoryNote: noteFor('memory')?.note ?? '',
  }
}

export async function refreshGeminiConnection() {
  const apiKey = getGeminiApiKey()
  if (!apiKey) {
    live = false
    error = ''
    model = ''
    notes = []
    return getGeminiGardenState()
  }

  try {
    const listed = await geminiFetch('/models')
    const nextModel = pickModel(listed.models ?? [])
    if (!nextModel) {
      throw new Error('This Gemini key cannot use a generateContent model.')
    }
    model = nextModel
    live = true
    error = ''
  } catch (cause) {
    live = false
    error = publicError(cause)
  }

  return getGeminiGardenState()
}

export async function generateGeminiText(prompt: string) {
  if (!getSecretStatus().geminiConfigured) {
    throw new Error('Store a Gemini API key on the local server before asking Gemini.')
  }
  if (!live || !model) {
    await refreshGeminiConnection()
  }
  if (!live || !model) {
    throw new Error(error || 'Gemini is not connected.')
  }

  const body = await geminiFetch(`/models/${model}:generateContent`, {
    method: 'POST',
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        maxOutputTokens: 280,
        temperature: 0.3,
        responseMimeType: 'application/json',
      },
    }),
  })
  const text = body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join(' ') ?? ''
  if (!text.trim()) {
    throw new Error('Gemini returned an empty orchestrator reply.')
  }
  return text
}

export async function runGeminiPass(agents: GardenAgent[]) {
  if (!getSecretStatus().geminiConfigured) {
    throw new Error('Store a Gemini API key on the local server before running experiment agents.')
  }
  if (!live || !model) {
    await refreshGeminiConnection()
  }
  if (!live || !model) {
    throw new Error(error || 'Gemini is not connected.')
  }
  if (passing) {
    throw new Error('A Gemini pass is already running.')
  }

  const geminiAgents = GEMINI_AGENT_IDS.map((id) => agents.find((agent) => agent.id === id)).filter(
    (agent): agent is GardenAgent => Boolean(agent),
  )
  const agent = geminiAgents[nextAgentIndex % geminiAgents.length]
  if (!agent) {
    throw new Error('No Gemini experiment agent is available.')
  }

  passing = true
  try {
    const gardenSummary = agents
      .map((item) => `${item.name}: ${item.status} / ${item.task}`)
      .join('; ')
    const body = await geminiFetch(`/models/${model}:generateContent`, {
      method: 'POST',
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: buildPrompt(agent, gardenSummary) }] }],
        generationConfig: {
          maxOutputTokens: 180,
          temperature: 0.4,
          responseMimeType: 'application/json',
        },
      }),
    })
    const text =
      body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join(' ') ?? ''
    if (!text.trim()) {
      throw new Error('Gemini returned an empty experiment reply.')
    }
    const parsed = parseAgentReply(text, agent)
    upsertNote({
      agentId: agent.id,
      thought: parsed.thought,
      task: parsed.task,
      note: parsed.note,
      updatedAt: Date.now(),
    })
    nextAgentIndex = (nextAgentIndex + 1) % geminiAgents.length
    error = ''
    return getGeminiGardenState()
  } catch (cause) {
    error = publicError(cause)
    throw new Error(error)
  } finally {
    passing = false
  }
}

export function overlayGeminiAgents(agents: GardenAgent[]): GardenAgent[] {
  if (!live) {
    return agents
  }

  return agents.map((agent) => {
    const note = noteFor(agent.id)
    if (!note || agent.source !== 'gemini') {
      return agent
    }

    const status: GardenAgent['status'] =
      agent.id === 'reviewer' ? 'reviewing' : agent.id === 'research' ? 'thinking' : 'working'

    return {
      ...agent,
      status,
      thought: note.thought,
      task: note.task,
      progress: Math.min(96, Math.max(agent.progress, 24)),
    }
  })
}
