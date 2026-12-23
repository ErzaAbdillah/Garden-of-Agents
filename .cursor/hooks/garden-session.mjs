const chunks = []

for await (const chunk of process.stdin) {
  chunks.push(chunk)
}

let payload = {}
try {
  payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
} catch {
  payload = {}
}

const body = {
  hookEventName: payload.hook_event_name ?? '',
  sessionId: payload.session_id ?? payload.conversation_id ?? '',
  conversationId: payload.conversation_id ?? '',
  composerMode: payload.composer_mode ?? '',
  model: payload.model ?? '',
}

try {
  await fetch('http://127.0.0.1:8787/api/hooks/cursor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(1500),
  })
} catch {
  // Fail open so a stopped garden server never blocks the IDE.
}

process.stdout.write('{}\n')
