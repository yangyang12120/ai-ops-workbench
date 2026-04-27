const KANBAN_QUEUE_KEY = 'wechat-mp-rpa.operation-kanban.queue.v1'
const KANBAN_CARDS_KEY = 'wechat-mp-rpa.operation-kanban.cards.v1'
const OPERATION_TASK_SYNC_KEY = 'wechat-mp-rpa.operation-task-sync.v1'

export const OPERATION_TASK_SYNC_EVENT = 'operation-task-sync'

function canUseStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

function readJson(key, fallback) {
  if (!canUseStorage()) return fallback
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch (error) {
    console.warn(`[operationTaskSync] Failed to read ${key}`, error)
    return fallback
  }
}

function writeJson(key, value) {
  if (!canUseStorage()) return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    console.warn(`[operationTaskSync] Failed to write ${key}`, error)
  }
}

function dispatch(name, detail) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(name, { detail }))
}

export function queueKanbanCards(cards, meta = {}) {
  const safeCards = Array.isArray(cards)
    ? cards
      .filter((card) => card?.title)
      .map((card) => ({ ...card }))
    : []

  if (!safeCards.length) return

  const batch = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    source: meta.source || 'ai',
    cards: safeCards,
  }

  const queue = readJson(KANBAN_QUEUE_KEY, [])
  writeJson(KANBAN_QUEUE_KEY, [...queue, batch])
  dispatch('kanban-push', { cards: safeCards, meta: batch })
}

export function drainKanbanCardQueue() {
  const queue = readJson(KANBAN_QUEUE_KEY, [])
  if (!queue.length) return []

  if (canUseStorage()) window.localStorage.removeItem(KANBAN_QUEUE_KEY)

  return queue.flatMap((batch) => {
    const source = batch?.source || 'ai'
    return (Array.isArray(batch?.cards) ? batch.cards : []).map((card) => ({
      ...card,
      source: card.source || source,
    }))
  })
}

export function loadKanbanCards(fallback = []) {
  return readJson(KANBAN_CARDS_KEY, fallback)
}

export function saveKanbanCards(cards) {
  writeJson(KANBAN_CARDS_KEY, Array.isArray(cards) ? cards : [])
}

export function loadOperationTaskSync() {
  return readJson(OPERATION_TASK_SYNC_KEY, null)
}

export function saveOperationTaskSync(payload) {
  if (!payload) return
  writeJson(OPERATION_TASK_SYNC_KEY, payload)
  dispatch(OPERATION_TASK_SYNC_EVENT, payload)
}
