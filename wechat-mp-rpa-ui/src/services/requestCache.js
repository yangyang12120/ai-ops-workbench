const DEFAULT_TTL_MS = 60_000

const cache = new Map()

function normalizeUrl(input) {
  if (typeof Request !== 'undefined' && input instanceof Request) return input.url
  if (typeof URL !== 'undefined' && input instanceof URL) return input.toString()
  return String(input)
}

function normalizeHeaders(headers) {
  if (!headers) return ''

  const entries = typeof Headers !== 'undefined' && headers instanceof Headers
    ? Array.from(headers.entries())
    : Array.isArray(headers)
      ? headers
      : Object.entries(headers)

  return entries
    .map(([key, value]) => [String(key).toLowerCase(), String(value)])
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}:${value}`)
    .join('|')
}

function buildCacheKey(url, options) {
  return [
    normalizeUrl(url),
    `credentials:${options.credentials ?? 'include'}`,
    `headers:${normalizeHeaders(options.headers)}`,
  ].join('::')
}

function isFresh(entry, now) {
  return entry && entry.expiresAt > now
}

function notifyUnauthorized() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('app:force-login'))
}

export async function cachedJsonFetch(url, options = {}) {
  const {
    ttlMs = DEFAULT_TTL_MS,
    force = false,
    credentials = 'include',
    headers,
    signal,
    method = 'GET',
    ...fetchOptions
  } = options

  if (String(method).toUpperCase() !== 'GET') {
    throw new Error('cachedJsonFetch only supports GET requests')
  }

  const requestOptions = {
    ...fetchOptions,
    method: 'GET',
    credentials,
    headers,
    signal,
  }
  const key = buildCacheKey(url, requestOptions)
  const now = Date.now()
  const existing = cache.get(key)

  if (!force && isFresh(existing, now)) {
    return existing.promise
  }

  const promise = fetch(url, requestOptions)
    .then(async (response) => {
      if (!response.ok) {
        if (response.status === 401) {
          clearRequestCache()
          notifyUnauthorized()
        }
        throw new Error(`HTTP ${response.status}`)
      }
      return response.json()
    })
    .catch((error) => {
      cache.delete(key)
      throw error
    })

  cache.set(key, {
    key,
    url: normalizeUrl(url),
    expiresAt: now + ttlMs,
    promise,
  })

  return promise
}

export function invalidateRequestCache(match) {
  if (!match) {
    cache.clear()
    return
  }

  const shouldInvalidate = typeof match === 'function'
    ? match
    : (entry) => entry.url.startsWith(String(match))

  for (const [key, entry] of cache.entries()) {
    if (shouldInvalidate(entry)) {
      cache.delete(key)
    }
  }
}

export function clearRequestCache() {
  cache.clear()
}
