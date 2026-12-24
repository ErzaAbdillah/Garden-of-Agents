const GEMINI_KEY_STORAGE = 'garden.session.geminiKey'
const CURSOR_KEY_STORAGE = 'garden.session.cursorKey'

function readStorage(key: string) {
  try {
    return window.sessionStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

function writeStorage(key: string, value: string) {
  try {
    if (value.trim()) {
      window.sessionStorage.setItem(key, value.trim())
    } else {
      window.sessionStorage.removeItem(key)
    }
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function getSessionKeys() {
  return {
    geminiApiKey: readStorage(GEMINI_KEY_STORAGE),
    cursorApiKey: readStorage(CURSOR_KEY_STORAGE),
  }
}

export function hasSessionKeys() {
  const { geminiApiKey, cursorApiKey } = getSessionKeys()
  return {
    gemini: geminiApiKey.length > 0,
    cursor: cursorApiKey.length > 0,
  }
}

export function saveSessionKeys(next: { geminiApiKey?: string; cursorApiKey?: string }) {
  if (typeof next.geminiApiKey === 'string') {
    writeStorage(GEMINI_KEY_STORAGE, next.geminiApiKey)
  }
  if (typeof next.cursorApiKey === 'string') {
    writeStorage(CURSOR_KEY_STORAGE, next.cursorApiKey)
  }
}

export function clearSessionKeys() {
  writeStorage(GEMINI_KEY_STORAGE, '')
  writeStorage(CURSOR_KEY_STORAGE, '')
}

export function apiHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra)
  const { geminiApiKey, cursorApiKey } = getSessionKeys()
  if (geminiApiKey && !headers.has('x-gemini-api-key')) {
    headers.set('x-gemini-api-key', geminiApiKey)
  }
  if (cursorApiKey && !headers.has('x-cursor-api-key')) {
    headers.set('x-cursor-api-key', cursorApiKey)
  }
  return headers
}

export function apiFetch(input: string, init?: RequestInit) {
  return fetch(input, {
    ...init,
    headers: apiHeaders(init?.headers),
  })
}
