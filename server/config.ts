export interface ServerSecrets {
  geminiApiKey: string
  cursorApiKey: string
}

const secrets: ServerSecrets = {
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  cursorApiKey: process.env.CURSOR_API_KEY ?? '',
}

export function getSecretStatus() {
  return {
    geminiConfigured: secrets.geminiApiKey.length > 0,
    cursorConfigured: secrets.cursorApiKey.length > 0,
  }
}

export function getCursorApiKey() {
  return secrets.cursorApiKey
}

export function getGeminiApiKey() {
  return secrets.geminiApiKey
}

export function saveSecrets(next: Partial<ServerSecrets>) {
  if (typeof next.geminiApiKey === 'string' && next.geminiApiKey.trim()) {
    secrets.geminiApiKey = next.geminiApiKey.trim()
  }
  if (typeof next.cursorApiKey === 'string' && next.cursorApiKey.trim()) {
    secrets.cursorApiKey = next.cursorApiKey.trim()
  }
  return getSecretStatus()
}
