/**
 * @file http.js
 * @description Axios 基础实例
 *
 * 职责：
 *  1. 统一 baseURL / 超时
 *  2. 请求拦截：自动注入 Authorization: Bearer <token>
 *  3. 响应拦截：统一解包 data 字段 + 错误处理
 *  4. 可选 GET 内存缓存（60s，stale-while-revalidate）
 *
 * ⚠️ 401 处理策略：只清理 Token，绝不跳转页面。
 *    页面跳转由 App.vue 内部统一处理（展示登录弹窗或组件）。
 */

import axios from 'axios'

// ─────────────────────────────────────────────
// Token 读写工具（与 Pinia auth store 解耦，避免循环依赖）
// ─────────────────────────────────────────────
const TOKEN_KEY = 'rpa_access_token'

export const tokenStorage = {
  get: ()          => localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY),
  set: (v, keep)   => (keep ? localStorage : sessionStorage).setItem(TOKEN_KEY, v),
  clear: ()        => {
    localStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(TOKEN_KEY)
    clearHttpCache()
  },
}

// ─────────────────────────────────────────────
// 401 事件通知（替代页面跳转）
// ─────────────────────────────────────────────
const _401Listeners = new Set()

/**
 * 注册 401 回调，当收到 401 响应时通知所有监听者
 * @param {() => void} fn
 */
export function onUnauthorized(fn) {
  _401Listeners.add(fn)
  return () => _401Listeners.delete(fn)
}

// ─────────────────────────────────────────────
// 创建实例
// ─────────────────────────────────────────────
const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api',
  timeout: 15_000,
  withCredentials: true,            // 允许跨域携带 Cookie（配合后端 CORS credentials）
  headers: { 'Content-Type': 'application/json' },
})

// ─────────────────────────────────────────────
// 请求拦截器：注入 Token
// ─────────────────────────────────────────────
// HTTP header 值必须是 ByteString（ISO-8859-1 / 0x00-0xFF）。
// 如果 token 含中文/emoji 等非 ASCII 字符，axios 在底层调
// XHR.setRequestHeader 时会抛 "String contains non ISO-8859-1 code point"，
// 浏览器把这个未捕获错误弹成顶部提示。这里在写入前过滤一遍，
// 非法 token 直接清掉而不是带病发请求。
export function isHeaderByteStringSafe(str) {
  if (typeof str !== 'string') return false
  for (let i = 0; i < str.length; i += 1) {
    if (str.charCodeAt(i) > 0xff) return false
  }
  return true
}

export function getSafeAuthToken() {
  const token = tokenStorage.get()
  if (!token) return ''
  if (isHeaderByteStringSafe(token)) return token
  tokenStorage.clear()
  return ''
}

export function ensureSafeStoredAuthToken() {
  getSafeAuthToken()
}

export function buildAuthorizedHeaders(headers = {}) {
  const nextHeaders = new Headers(headers)
  const token = getSafeAuthToken()
  if (token && !nextHeaders.has('Authorization')) {
    nextHeaders.set('Authorization', `Bearer ${token}`)
  }
  return nextHeaders
}

export async function authorizedFetch(input, init = {}) {
  return fetch(input, {
    credentials: 'include',
    ...init,
    headers: buildAuthorizedHeaders(init.headers),
  })
}

// ─────────────────────────────────────────────
// GET 请求缓存：显式开启，避免误缓存轮询 / 实时接口
// ─────────────────────────────────────────────
const DEFAULT_GET_CACHE_TTL_MS = 60_000
const httpGetCache = new Map()

function stripCacheOptions(config = {}) {
  const {
    cache,
    cacheTtlMs,
    forceRefresh,
    staleWhileRevalidate,
    invalidateCache,
    ...axiosConfig
  } = config ?? {}
  return axiosConfig
}

function shouldUseGetCache(config = {}) {
  if (!config || config.cache === false) return false
  return config.cache === true ||
    (typeof config.cache === 'object' && config.cache !== null) ||
    Number.isFinite(Number(config.cacheTtlMs))
}

function resolveGetCacheTtlMs(config = {}) {
  const cacheObjectTtl = typeof config.cache === 'object' && config.cache !== null
    ? config.cache.ttlMs
    : undefined
  const ttl = Number(config.cacheTtlMs ?? cacheObjectTtl ?? DEFAULT_GET_CACHE_TTL_MS)
  return Number.isFinite(ttl) && ttl > 0 ? ttl : DEFAULT_GET_CACHE_TTL_MS
}

function getAuthCachePrefix() {
  const token = tokenStorage.get()
  if (!token) return 'anonymous'
  if (isHeaderByteStringSafe(token)) return token.slice(0, 10)
  tokenStorage.clear()
  return 'anonymous'
}

function canonicalizeUri(uri) {
  const raw = String(uri ?? '')
  try {
    const origin = typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost'
    const parsed = new URL(raw, origin)
    const entries = Array.from(parsed.searchParams.entries())
      .sort(([leftKey, leftValue], [rightKey, rightValue]) =>
        leftKey.localeCompare(rightKey) || leftValue.localeCompare(rightValue)
      )

    parsed.search = ''
    for (const [key, value] of entries) {
      parsed.searchParams.append(key, value)
    }

    const isAbsolute = /^https?:\/\//i.test(raw)
    return isAbsolute ? parsed.toString() : `${parsed.pathname}${parsed.search}`
  } catch {
    return raw
  }
}

function pathWithoutQuery(uri) {
  return canonicalizeUri(uri).split('?')[0]
}

function buildCacheMatchVariants(match) {
  const raw = String(match ?? '')
  const path = pathWithoutQuery(raw)
  const variants = new Set([raw, canonicalizeUri(raw), path])

  if (path.startsWith('/api/v1/')) {
    variants.add(path.replace('/api/v1', ''))
    variants.add(path.replace('/api/v1', '/v1'))
  } else if (path.startsWith('/api/')) {
    variants.add(path.replace('/api', ''))
  } else if (path.startsWith('/v1/')) {
    variants.add(`/api${path}`)
    variants.add(path.replace('/v1', ''))
  } else if (path.startsWith('/')) {
    variants.add(`/api${path}`)
    variants.add(`/api/v1${path}`)
  }

  return Array.from(variants).filter(Boolean)
}

function buildGetCacheMeta(url, config = {}) {
  const axiosConfig = stripCacheOptions(config)
  const fullUrl = canonicalizeUri(http.getUri({ ...axiosConfig, method: 'get', url }))
  const requestUrl = canonicalizeUri(url)
  const authPrefix = getAuthCachePrefix()
  return {
    key: `${fullUrl}::auth:${authPrefix}`,
    url: fullUrl,
    requestUrl,
    authPrefix,
  }
}

function isFreshCacheEntry(entry, now = Date.now()) {
  return entry && entry.expiresAt > now
}

function storeResolvedGetCache(meta, value, ttlMs) {
  httpGetCache.set(meta.key, {
    ...meta,
    expiresAt: Date.now() + ttlMs,
    promise: Promise.resolve(value),
    value,
    hasValue: true,
    refreshing: false,
  })
}

function errorStatus(error) {
  return error?.response?.status ?? error?.status
}

function refreshGetCache(meta, url, config, ttlMs) {
  const previous = httpGetCache.get(meta.key)
  const axiosConfig = stripCacheOptions(config)
  const promise = uncachedGet(url, axiosConfig)
    .then((value) => {
      storeResolvedGetCache(meta, value, ttlMs)
      return value
    })
    .catch((error) => {
      if (errorStatus(error) === 401) {
        httpGetCache.delete(meta.key)
        throw error
      }

      if (!previous?.hasValue) {
        httpGetCache.delete(meta.key)
      } else {
        httpGetCache.set(meta.key, { ...previous, refreshing: false })
      }
      throw error
    })

  httpGetCache.set(meta.key, {
    ...meta,
    expiresAt: previous?.expiresAt ?? Date.now() + ttlMs,
    promise,
    value: previous?.value,
    hasValue: previous?.hasValue ?? false,
    refreshing: true,
  })

  return promise
}

function requestCachedGet(url, config = {}) {
  if (!shouldUseGetCache(config)) {
    return uncachedGet(url, stripCacheOptions(config))
  }

  const ttlMs = resolveGetCacheTtlMs(config)
  const meta = buildGetCacheMeta(url, config)
  const existing = httpGetCache.get(meta.key)
  const forceRefresh = config.forceRefresh === true
  const allowStale = config.staleWhileRevalidate !== false

  if (!forceRefresh && isFreshCacheEntry(existing)) {
    return existing.promise
  }

  if (!forceRefresh && existing?.refreshing && !existing.hasValue) {
    return existing.promise
  }

  if (!forceRefresh && allowStale && existing?.hasValue) {
    if (!existing.refreshing) {
      refreshGetCache(meta, url, config, ttlMs).catch(() => {})
    }
    return Promise.resolve(existing.value)
  }

  return refreshGetCache(meta, url, config, ttlMs)
}

function mutationInvalidationPrefix(url) {
  const path = pathWithoutQuery(url)
  const parts = path.split('/').filter(Boolean)
  if (parts[0] === 'api' && parts[1] === 'v1' && parts[2]) return `/api/v1/${parts[2]}`
  if (parts[0] === 'api' && parts[1]) return `/api/${parts[1]}`
  if (parts[0] === 'v1' && parts[1]) return `/v1/${parts[1]}`
  return parts[0] ? `/${parts[0]}` : path
}

function invalidateCacheAfterMutation(promise, url, config = {}) {
  const match = config.invalidateCache === undefined
    ? mutationInvalidationPrefix(url)
    : config.invalidateCache

  return promise.then((value) => {
    if (match !== false) {
      invalidateHttpCache(match)
    }
    return value
  })
}

export function invalidateHttpCache(match) {
  if (!match) {
    httpGetCache.clear()
    return
  }

  const shouldInvalidate = typeof match === 'function'
    ? match
    : (entry) => {
      const variants = buildCacheMatchVariants(match)
      return variants.some((variant) =>
        entry.url.startsWith(variant) || entry.requestUrl.startsWith(variant)
      )
    }

  for (const [key, entry] of httpGetCache.entries()) {
    if (shouldInvalidate(entry)) {
      httpGetCache.delete(key)
    }
  }
}

export function clearHttpCache() {
  httpGetCache.clear()
}

http.interceptors.request.use(
  (config) => {
    const token = tokenStorage.get()
    if (token && isHeaderByteStringSafe(token)) {
      config.headers['Authorization'] = `Bearer ${token}`
    } else if (token) {
      // token 损坏（含非 ASCII 字符），清掉避免后续请求继续抛 ByteString
      tokenStorage.clear()
    }
    return config
  },
  (error) => Promise.reject(error),
)

// ─────────────────────────────────────────────
// 响应拦截器：解包 + 统一错误
// ⚠️ 401 只清理 Token + 通知，不做任何页面跳转
// ─────────────────────────────────────────────
http.interceptors.response.use(
  (response) => {
    // 后端统一结构：{ code, message, data }
    // 直接返回 data 字段，让调用方无需每次 .data.data
    const { data } = response
    if (data && 'data' in data) return data.data
    return data
  },
  (error) => {
    const status = error.response?.status

    if (status === 401) {
      // 只清理本地 Token + 通知监听者，绝不跳转页面
      tokenStorage.clear()
      _401Listeners.forEach(fn => { try { fn() } catch {} })
      return Promise.reject(error)
    }

    if (status === 403) {
      console.error('[http] 403 无权限', error.config?.url)
    }

    if (status >= 500) {
      console.error('[http] 服务器错误', status, error.config?.url)
    }

    // 统一错误对象：{ status, message, raw }
    const normalized = {
      status,
      message: error.response?.data?.message ?? error.message ?? '请求失败',
      raw: error,
    }
    return Promise.reject(normalized)
  },
)

// ─────────────────────────────────────────────
// 对外方法：GET 可选缓存；写操作成功后清理相关 GET 缓存
// ─────────────────────────────────────────────
const uncachedGet = http.get.bind(http)
const uncachedPost = http.post.bind(http)
const uncachedPut = http.put.bind(http)
const uncachedPatch = http.patch.bind(http)
const uncachedDelete = http.delete.bind(http)

http.get = requestCachedGet

http.post = (url, data, config = {}) => invalidateCacheAfterMutation(
  uncachedPost(url, data, stripCacheOptions(config)),
  url,
  config,
)

http.put = (url, data, config = {}) => invalidateCacheAfterMutation(
  uncachedPut(url, data, stripCacheOptions(config)),
  url,
  config,
)

http.patch = (url, data, config = {}) => invalidateCacheAfterMutation(
  uncachedPatch(url, data, stripCacheOptions(config)),
  url,
  config,
)

http.delete = (url, config = {}) => invalidateCacheAfterMutation(
  uncachedDelete(url, stripCacheOptions(config)),
  url,
  config,
)

export default http
