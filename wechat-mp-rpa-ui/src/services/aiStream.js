function compactErrorDetail(value) {
  if (!value) return ''
  return String(value)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260)
}

async function readErrorResponse(res) {
  const contentType = res.headers.get('content-type') || ''
  try {
    if (contentType.includes('application/json')) {
      const json = await res.json()
      return compactErrorDetail(json?.error || json?.message || JSON.stringify(json))
    }
    return compactErrorDetail(await res.text())
  } catch {
    return ''
  }
}

async function formatHttpError(res, endpoint) {
  const detail = await readErrorResponse(res)
  if (res.status === 401) {
    return `${endpoint} 未授权（HTTP 401）：登录态可能失效，刷新页面后重新登录再试。`
  }
  if (res.status === 404) {
    return `${endpoint} 不存在（HTTP 404）：后端补丁可能还没同步或服务未重启。`
  }
  if (res.status === 502 || res.status === 503 || res.status === 504) {
    return `${endpoint} 网关异常（HTTP ${res.status}）：后端服务或上游 AI 服务暂时不可用。${detail ? `详情：${detail}` : ''}`
  }
  return `${endpoint} 请求失败（HTTP ${res.status}）：${detail || res.statusText || '未知错误'}`
}

function normalizeFile(file) {
  return {
    id: file?.id,
    name: file?.name,
    url: file?.url,
    type: file?.type,
  }
}

export async function openAiExtractStream({ prompt, files = [], context = {}, model = '', signal } = {}) {
  const instruction = String(prompt || '').trim()
  if (!instruction) {
    throw new Error('请输入要分析的问题。')
  }

  const filePayload = files.map(normalizeFile).filter((file) => file.id || file.url || file.name)
  const v1Endpoint = '/api/v1/ai/extract'
  const fallbackEndpoint = '/api/ai/chat'

  const v1Res = await fetch(v1Endpoint, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: instruction,
      file_ids: filePayload.map((file) => file.id).filter(Boolean),
      files: filePayload,
      context,
      model,
    }),
    signal,
  })

  if (v1Res.ok) {
    return v1Res
  }

  const v1Error = await formatHttpError(v1Res, v1Endpoint)
  if (![404, 405, 501].includes(v1Res.status)) {
    throw new Error(v1Error)
  }

  const fallbackRes = await fetch(fallbackEndpoint, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      instruction,
      files: filePayload,
      context,
      strategy: context?.strategy || null,
      model,
    }),
    signal,
  })

  if (fallbackRes.ok) {
    return fallbackRes
  }

  const fallbackError = await formatHttpError(fallbackRes, fallbackEndpoint)
  throw new Error(`${v1Error}\n备用接口也失败：${fallbackError}`)
}
