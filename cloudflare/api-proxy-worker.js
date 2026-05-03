/**
 * Cloudflare Worker API proxy for the Pages-hosted frontend.
 *
 * Routes to bind in Cloudflare:
 * - www.xiaoyingying.top/api/*
 * - www.xiaoyingying.top/files/*
 * - www.xiaoyingying.top/storage/*
 * - www.xiaoyingying.top/logs/*
 *
 * Environment variable:
 * - BACKEND_ORIGIN=https://api.xiaoyingying.top
 */

const PROXY_PREFIXES = ['/api/', '/files/', '/storage/', '/logs/']

function isProxyPath(pathname) {
  return PROXY_PREFIXES.some(prefix => pathname === prefix.slice(0, -1) || pathname.startsWith(prefix))
}

function appendForwardedHeaders(headers, request) {
  const next = new Headers(headers)
  const url = new URL(request.url)

  next.set('X-Forwarded-Host', url.host)
  next.set('X-Forwarded-Proto', url.protocol.replace(':', ''))
  next.set('X-Forwarded-For', request.headers.get('CF-Connecting-IP') || '')

  return next
}

export default {
  async fetch(request, env) {
    const backendOrigin = (env.BACKEND_ORIGIN || '').replace(/\/+$/, '')
    if (!backendOrigin) {
      return new Response('BACKEND_ORIGIN is not configured', { status: 500 })
    }

    const incomingUrl = new URL(request.url)
    if (!isProxyPath(incomingUrl.pathname)) {
      return fetch(request)
    }

    const targetUrl = new URL(backendOrigin)
    targetUrl.pathname = incomingUrl.pathname
    targetUrl.search = incomingUrl.search

    const proxiedRequest = new Request(targetUrl.toString(), {
      method: request.method,
      headers: appendForwardedHeaders(request.headers, request),
      body: request.body,
      redirect: 'manual',
    })

    return fetch(proxiedRequest)
  },
}
