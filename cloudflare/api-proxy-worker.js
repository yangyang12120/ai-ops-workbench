/**
 * Cloudflare Worker API proxy for the Pages-hosted frontend.
 *
 * Routes to bind in Cloudflare:
 * - xiaoyingying.top/*
 * - mp.xiaoyingying.top/*
 * - www.xiaoyingying.top/api/*
 * - www.xiaoyingying.top/files/*
 * - www.xiaoyingying.top/storage/*
 * - www.xiaoyingying.top/logs/*
 *
 * Environment variable:
 * - BACKEND_ORIGIN=https://api.xiaoyingying.top
 * - BACKEND_HOST_HEADER=YOUR_SERVER_IP:3088 (optional, only for DNSPod-blocked origins)
 * - BACKEND_TCP_HOST=YOUR_SERVER_IP (optional emergency origin bypass)
 * - BACKEND_TCP_PORT=3088 (optional emergency origin bypass)
 */

import { connect } from 'cloudflare:sockets'

const CANONICAL_HOST = 'www.xiaoyingying.top'
const REDIRECT_HOSTS = new Set(['xiaoyingying.top', 'mp.xiaoyingying.top'])
const PROXY_PREFIXES = ['/api/', '/files/', '/storage/', '/logs/']
const REQUEST_BODY_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const TCP_ERROR_HEADER = 'X-Api-Proxy-Tcp-Error'
const NO_STORE_PATHS = new Set([
  '/api/state',
  '/api/auth/login',
  '/api/auth/logout',
  '/api/login',
  '/api/wechat-login',
  '/api/v1/ui-preferences',
  '/api/v1/ai/extract',
  '/api/ai/chat',
  '/api/feishu/sse',
])
const FETCH_ONLY_PATHS = new Set([
  '/api/compose',
  '/api/compose-article',
  '/api/gpt-image',
  '/api/gemini-image',
  // TCP fallback buffers socket responses, so streaming/SSE endpoints must stay on fetch().
  '/api/v1/ai/extract',
  '/api/ai/chat',
  '/api/feishu/sse',
])

function isProxyPath(pathname) {
  return PROXY_PREFIXES.some(prefix => pathname === prefix.slice(0, -1) || pathname.startsWith(prefix))
}

function redirectCanonicalHost(request) {
  const incomingUrl = new URL(request.url)
  if (!REDIRECT_HOSTS.has(incomingUrl.hostname.toLowerCase())) {
    return null
  }

  incomingUrl.protocol = 'https:'
  incomingUrl.hostname = CANONICAL_HOST
  return Response.redirect(incomingUrl.toString(), 308)
}

function appendForwardedHeaders(headers, request, backendHostHeader = '') {
  const next = new Headers(headers)
  const url = new URL(request.url)

  next.delete('Host')
  next.delete('host')
  if (backendHostHeader) {
    next.set('Host', backendHostHeader)
  }

  next.set('X-Forwarded-Host', url.host)
  next.set('X-Forwarded-Proto', url.protocol.replace(':', ''))
  next.set('X-Forwarded-For', request.headers.get('CF-Connecting-IP') || '')

  return next
}

function shouldBypassCache(pathname) {
  return NO_STORE_PATHS.has(pathname)
}

function shouldUseStandardFetch(pathname) {
  return FETCH_ONLY_PATHS.has(pathname)
}

function buildProxiedRequest(request, incomingUrl, origin, backendHostHeader = '') {
  const targetUrl = new URL(origin)
  targetUrl.pathname = incomingUrl.pathname
  targetUrl.search = incomingUrl.search

  return new Request(targetUrl.toString(), {
    method: request.method,
    headers: appendForwardedHeaders(request.headers, request, backendHostHeader),
    body: request.body,
    redirect: 'manual',
    cf: shouldBypassCache(incomingUrl.pathname) ? { cacheTtl: 0, cacheEverything: false } : undefined,
  })
}

function getTcpHttpOrigin(env) {
  const tcpHost = env.BACKEND_TCP_HOST
  const tcpPort = Number(env.BACKEND_TCP_PORT || 80)
  if (!tcpHost || !Number.isFinite(tcpPort)) {
    return ''
  }
  return `http://${tcpHost}:${tcpPort}`
}

function withNoStoreHeaders(response) {
  const next = new Response(response.body, response)
  next.headers.set('Cache-Control', 'no-store, no-cache, max-age=0, must-revalidate, proxy-revalidate')
  next.headers.set('Pragma', 'no-cache')
  next.headers.set('Expires', '0')
  next.headers.set('Surrogate-Control', 'no-store')
  next.headers.set('Vary', 'Cookie, Authorization, Origin, Accept-Encoding')
  next.headers.delete('ETag')
  return next
}

function encodeHttpRequest(request, incomingUrl, hostHeader, body) {
  const headerLines = []
  const headers = new Headers()
  const contentType = request.headers.get('Content-Type')
  const cookie = request.headers.get('Cookie')
  const authorization = request.headers.get('Authorization')
  const userAgent = request.headers.get('User-Agent')

  headers.set('Host', hostHeader)
  headers.set('Connection', 'close')
  headers.set('Accept', request.headers.get('Accept') || '*/*')
  if (contentType) headers.set('Content-Type', contentType)
  if (cookie) headers.set('Cookie', cookie)
  if (authorization) headers.set('Authorization', authorization)
  if (userAgent) headers.set('User-Agent', userAgent)

  if (body.byteLength > 0 || REQUEST_BODY_METHODS.has(request.method.toUpperCase())) {
    headers.set('Content-Length', String(body.byteLength))
  }

  const url = new URL(request.url)
  headers.set('X-Forwarded-Host', url.host)
  headers.set('X-Forwarded-Proto', url.protocol.replace(':', ''))
  headers.set('X-Forwarded-For', request.headers.get('CF-Connecting-IP') || '')

  for (const [key, value] of headers.entries()) {
    headerLines.push(`${key}: ${value}`)
  }

  const requestLine = `${request.method} ${incomingUrl.pathname}${incomingUrl.search} HTTP/1.1`
  const head = `${requestLine}\r\n${headerLines.join('\r\n')}\r\n\r\n`
  const headBytes = new TextEncoder().encode(head)
  const output = new Uint8Array(headBytes.byteLength + body.byteLength)
  output.set(headBytes, 0)
  output.set(body, headBytes.byteLength)
  return output
}

function indexOfHeaderEnd(bytes) {
  for (let i = 0; i < bytes.byteLength - 3; i += 1) {
    if (bytes[i] === 13 && bytes[i + 1] === 10 && bytes[i + 2] === 13 && bytes[i + 3] === 10) {
      return i
    }
  }
  return -1
}

function decodeChunkedBody(bytes) {
  const chunks = []
  let offset = 0
  while (offset < bytes.byteLength) {
    let lineEnd = -1
    for (let i = offset; i < bytes.byteLength - 1; i += 1) {
      if (bytes[i] === 13 && bytes[i + 1] === 10) {
        lineEnd = i
        break
      }
    }
    if (lineEnd === -1) break

    const line = new TextDecoder().decode(bytes.slice(offset, lineEnd)).split(';')[0].trim()
    const length = Number.parseInt(line, 16)
    if (!Number.isFinite(length) || length < 0) break
    offset = lineEnd + 2
    if (length === 0) break

    chunks.push(bytes.slice(offset, offset + length))
    offset += length + 2
  }

  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0)
  const output = new Uint8Array(totalLength)
  let cursor = 0
  for (const chunk of chunks) {
    output.set(chunk, cursor)
    cursor += chunk.byteLength
  }
  return output
}

async function fetchViaTcp(request, incomingUrl, env) {
  const tcpHost = env.BACKEND_TCP_HOST
  const tcpPort = Number(env.BACKEND_TCP_PORT || 80)
  if (!tcpHost || !Number.isFinite(tcpPort)) {
    return null
  }

  const hostHeader = env.BACKEND_TCP_HOST_HEADER || `${tcpHost}:${tcpPort}`
  const body = new Uint8Array(await request.arrayBuffer())
  const socket = connect({ hostname: tcpHost, port: tcpPort }, { secureTransport: 'off', allowHalfOpen: true })
  await socket.opened
  const writer = socket.writable.getWriter()
  try {
    await writer.write(encodeHttpRequest(request, incomingUrl, hostHeader, body))
    await writer.close()
  } finally {
    writer.releaseLock()
  }

  const raw = new Uint8Array(await new Response(socket.readable).arrayBuffer())
  const headerEnd = indexOfHeaderEnd(raw)
  if (headerEnd < 0) {
    const preview = new TextDecoder().decode(raw.slice(0, 256))
    return new Response(`Invalid upstream response (${raw.byteLength} bytes)\n${preview}`, {
      status: 502,
      headers: { [TCP_ERROR_HEADER]: 'invalid-upstream' },
    })
  }

  const headerText = new TextDecoder().decode(raw.slice(0, headerEnd))
  const [statusLine, ...headerLines] = headerText.split('\r\n')
  const status = Number.parseInt(statusLine.split(' ')[1] || '502', 10)
  const headers = new Headers()
  for (const line of headerLines) {
    const separator = line.indexOf(':')
    if (separator <= 0) continue
    const key = line.slice(0, separator).trim()
    const lowerKey = key.toLowerCase()
    if (['connection', 'keep-alive', 'transfer-encoding', 'content-length'].includes(lowerKey)) continue
    headers.append(key, line.slice(separator + 1).trim())
  }

  const isChunked = headerLines.some(line => line.toLowerCase().startsWith('transfer-encoding:') && line.toLowerCase().includes('chunked'))
  const bodyBytes = raw.slice(headerEnd + 4)
  const responseBody = isChunked ? decodeChunkedBody(bodyBytes) : bodyBytes
  headers.set('Content-Length', String(responseBody.byteLength))
  return new Response(responseBody, {
    status: Number.isFinite(status) ? status : 502,
    headers,
  })
}

async function fetchViaTcpHttpFallback(request, incomingUrl, env) {
  const fallbackOrigin = (env.BACKEND_HTTP_ORIGIN || getTcpHttpOrigin(env)).replace(/\/+$/, '')
  if (!fallbackOrigin) {
    return null
  }

  return fetch(buildProxiedRequest(
    request,
    incomingUrl,
    fallbackOrigin,
    env.BACKEND_TCP_HOST_HEADER || env.BACKEND_HOST_HEADER || '',
  ))
}

export default {
  async fetch(request, env) {
    const canonicalRedirect = redirectCanonicalHost(request)
    if (canonicalRedirect) {
      return canonicalRedirect
    }

    const backendOrigin = (env.BACKEND_ORIGIN || '').replace(/\/+$/, '')
    if (!backendOrigin) {
      return new Response('BACKEND_ORIGIN is not configured', { status: 500 })
    }

    const incomingUrl = new URL(request.url)
    if (!isProxyPath(incomingUrl.pathname)) {
      return fetch(request)
    }

    const noStore = shouldBypassCache(incomingUrl.pathname)
    const tcpResponse = shouldUseStandardFetch(incomingUrl.pathname)
      ? null
      : await fetchViaTcp(request.clone(), incomingUrl, env)
    if (tcpResponse) {
      if (tcpResponse.headers.get(TCP_ERROR_HEADER)) {
        const fallbackResponse = await fetchViaTcpHttpFallback(request, incomingUrl, env)
        if (fallbackResponse) {
          return noStore ? withNoStoreHeaders(fallbackResponse) : fallbackResponse
        }
      }

      return noStore ? withNoStoreHeaders(tcpResponse) : tcpResponse
    }

    const response = await fetch(buildProxiedRequest(request, incomingUrl, backendOrigin, env.BACKEND_HOST_HEADER || ''))
    return noStore ? withNoStoreHeaders(response) : response
  },
}
