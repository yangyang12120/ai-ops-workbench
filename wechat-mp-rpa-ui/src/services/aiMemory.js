const MEMORY_ENDPOINT = '/api/v1/ai/memory'

function normalizeMessage(message) {
  const source = message && typeof message === 'object' ? message : {}
  const role = source.role === 'user' ? 'user' : 'assistant'
  const content = String(source.content || '').trim()
  if (!content) return null

  return {
    role,
    content,
    strategyId: source.strategyId || null,
    kanbanCards: Array.isArray(source.kanbanCards) ? source.kanbanCards : null,
    pushed: Boolean(source.pushed),
    createdAt: source.createdAt || new Date().toISOString(),
  }
}

export function normalizeAiMessages(messages, limit = 100) {
  return (Array.isArray(messages) ? messages : [])
    .map(normalizeMessage)
    .filter(Boolean)
    .slice(-limit)
}

export async function loadAiMemory(scope = 'copilot') {
  const res = await fetch(`${MEMORY_ENDPOINT}?scope=${encodeURIComponent(scope)}`, {
    credentials: 'include',
  })
  if (!res.ok) return []
  const json = await res.json().catch(() => ({}))
  return normalizeAiMessages(json?.data?.messages)
}

export async function saveAiMemory(scope = 'copilot', messages = []) {
  const normalized = normalizeAiMessages(messages)
  await fetch(MEMORY_ENDPOINT, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope, messages: normalized }),
  }).catch(() => {})
  return normalized
}

export async function clearAiMemory(scope = 'copilot') {
  await fetch(`${MEMORY_ENDPOINT}?scope=${encodeURIComponent(scope)}`, {
    method: 'DELETE',
    credentials: 'include',
  }).catch(() => {})
}
