const SOP_LIBRARY_KEY = 'wechat-mp-rpa.sop-library.v1'
export const SOP_LIBRARY_EVENT = 'sop-library-updated'

function canUseStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

function readJson(key, fallback) {
  if (!canUseStorage()) return fallback
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  if (!canUseStorage()) return
  window.localStorage.setItem(key, JSON.stringify(value))
}

function dispatchLibraryUpdate(sops) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(SOP_LIBRARY_EVENT, { detail: { sops } }))
}

function cleanText(value, fallback = '') {
  const text = String(value ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return text || fallback
}

export function normalizeSopDraft(draft = {}) {
  const steps = Array.isArray(draft.stepsList)
    ? draft.stepsList
    : Array.isArray(draft.steps)
      ? draft.steps
      : []

  return {
    id: cleanText(draft.id, `sop-${Date.now()}`),
    name: cleanText(draft.name || draft.title, '自动生成 SOP'),
    status: cleanText(draft.status, 'draft'),
    updated: cleanText(draft.updated, '刚刚'),
    area: cleanText(draft.area, 'operations'),
    tag: cleanText(draft.tag, '自动生成'),
    summary: cleanText(draft.summary, '根据资料自动整理的 SOP 草案。'),
    sourceFiles: Array.isArray(draft.sourceFiles) ? draft.sourceFiles.map((item) => cleanText(item)).filter(Boolean) : [],
    analysisMode: cleanText(draft.analysisMode, 'structured'),
    flowchart: cleanText(draft.flowchart, ''),
    stepsList: steps
      .map((step, index) => ({
        n: Number(step?.n) || index + 1,
        text: cleanText(step?.text || step?.action || step?.title, `步骤 ${index + 1}`),
        owner: cleanText(step?.owner, '待分配'),
        check: cleanText(step?.check || step?.standard, ''),
        risk: cleanText(step?.risk || step?.fallback, ''),
      }))
      .filter((step) => step.text),
  }
}

export function loadSopDrafts() {
  const list = readJson(SOP_LIBRARY_KEY, [])
  return Array.isArray(list) ? list.map(normalizeSopDraft).filter((item) => item.stepsList.length) : []
}

export function saveSopDrafts(sops) {
  const normalized = Array.isArray(sops)
    ? sops.map(normalizeSopDraft).filter((item) => item.stepsList.length)
    : []
  writeJson(SOP_LIBRARY_KEY, normalized)
  dispatchLibraryUpdate(normalized)
  return normalized
}

export function upsertSopDraft(draft) {
  const normalized = normalizeSopDraft(draft)
  if (!normalized.stepsList.length) return null
  const existing = loadSopDrafts().filter((item) => item.id !== normalized.id)
  const next = [normalized, ...existing].slice(0, 60)
  saveSopDrafts(next)
  return normalized
}
