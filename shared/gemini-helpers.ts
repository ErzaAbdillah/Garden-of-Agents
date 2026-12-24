import type { GardenAgent } from '../src/types'

export const GEMINI_ROOT = 'https://generativelanguage.googleapis.com/v1beta'

export const PREFERRED_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-helium',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
]

export const GEMINI_AGENT_IDS = [
  'research',
  'planner',
  'writer',
  'reviewer',
  'memory',
  'scout',
] as const

export interface GeminiModelInfo {
  name?: string
  baseModelId?: string
  supportedGenerationMethods?: string[]
}

export interface OrchestratorPlan {
  summary: string
  researchNote: string
  writerBrief: string
  reviewNote: string
  needsCloudAgent: boolean
  cloudPrompt: string
}

export function clipText(value: string, max = 220) {
  const next = value.replace(/\s+/g, ' ').trim()
  return next.length > max ? `${next.slice(0, max - 1)}…` : next
}

export function redactSecret(message: string, secret?: string) {
  if (!secret) {
    return message
  }
  return message.split(secret).join('[redacted]')
}

export function isHttpsRepo(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !value.includes('your-org/your-repo')
  } catch {
    return false
  }
}

export function geminiModelId(info: GeminiModelInfo) {
  if (info.baseModelId) {
    return info.baseModelId
  }
  return info.name?.replace(/^models\//, '') ?? ''
}

export function pickGeminiModel(models: GeminiModelInfo[]) {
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

export function parseGeminiAgentReply(raw: string, agent: GardenAgent) {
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

export function buildGeminiAgentPrompt(agent: GardenAgent, gardenSummary: string) {
  return [
    'You are a calm experiment agent inside Garden of Agents.',
    `Role: ${agent.name}. ${agent.role}.`,
    `Current task: ${agent.task}.`,
    `Garden state: ${gardenSummary}`,
    'Reply with JSON only, using keys thought, task, and note.',
    'Keep each value under 180 characters. Do not mention API keys or secrets.',
  ].join(' ')
}

export function localOrchestratorPlan(mission: string): OrchestratorPlan {
  return {
    summary: `Local plan for: ${mission}`,
    researchNote: 'Simulation gathered a short garden brief from the mission text.',
    writerBrief: 'Simulation drafted a keeper update from the mission.',
    reviewNote: 'Simulation checked that the mission has a clear implementation branch.',
    needsCloudAgent: true,
    cloudPrompt: mission,
  }
}

export function parseOrchestratorPlan(raw: string, mission: string): OrchestratorPlan {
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
