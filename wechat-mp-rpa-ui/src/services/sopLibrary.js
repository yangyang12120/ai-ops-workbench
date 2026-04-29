const SOP_LIBRARY_KEY = 'wechat-mp-rpa.sop-library.v1'
export const SOP_LIBRARY_EVENT = 'sop-library-updated'

function canUseStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

function cleanText(value, fallback = '') {
  const normalized = String(value ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return normalized || fallback
}

function dispatchLibraryUpdate(sops) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(SOP_LIBRARY_EVENT, { detail: { sops } }))
}

function readJson(key, fallback) {
  if (!canUseStorage()) return fallback
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  if (!canUseStorage()) return false
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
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
    sourceFiles: Array.isArray(draft.sourceFiles)
      ? draft.sourceFiles.map((item) => cleanText(item)).filter(Boolean)
      : [],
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
  const raw = readJson(SOP_LIBRARY_KEY, [])
  if (!Array.isArray(raw)) return []
  return raw.map((draft) => normalizeSopDraft(draft))
}

export function saveSopDrafts(sops = []) {
  const normalized = Array.isArray(sops) ? sops.map((draft) => normalizeSopDraft(draft)) : []
  const ok = writeJson(SOP_LIBRARY_KEY, normalized)
  if (ok) dispatchLibraryUpdate(normalized)
  return ok ? normalized : []
}

export function upsertSopDraft(draft) {
  const normalized = normalizeSopDraft(draft)
  const current = loadSopDrafts()
  const next = [normalized, ...current.filter((item) => item.id !== normalized.id)]
  return saveSopDrafts(next)[0] || normalized
}
