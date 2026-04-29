const DOCUMENT_INTEL_ENDPOINT = '/api/v1/ai/document-intel'

function normalizeRecord(record) {
  const source = record && typeof record === 'object' ? record : {}
  const content = String(source.content || source.answer || '').trim()
  if (!content) return null

  return {
    key: source.key || '',
    title: source.title || '',
    itemTitle: source.itemTitle || '',
    fileName: source.fileName || '',
    model: source.model || '',
    content,
    sop: Array.isArray(source.sop) ? source.sop : [],
    flowchart: source.flowchart || '',
    status: source.status || 'completed',
    createdAt: source.createdAt || '',
    updatedAt: source.updatedAt || '',
  }
}

export async function loadDocumentIntel(key) {
  const normalizedKey = String(key || '').trim()
  if (!normalizedKey) return null

  const res = await fetch(`${DOCUMENT_INTEL_ENDPOINT}?key=${encodeURIComponent(normalizedKey)}`, {
    credentials: 'include',
  })
  if (!res.ok) return null
  const json = await res.json().catch(() => ({}))
  return normalizeRecord(json?.data)
}

export async function saveDocumentIntel(record) {
  const normalizedKey = String(record?.key || '').trim()
  const content = String(record?.content || '').trim()
  if (!normalizedKey || !content) return null

  const res = await fetch(DOCUMENT_INTEL_ENDPOINT, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...record,
      key: normalizedKey,
      content,
    }),
  })
  if (!res.ok) return null
  const json = await res.json().catch(() => ({}))
  return normalizeRecord(json?.data)
}
