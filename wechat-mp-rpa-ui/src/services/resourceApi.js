/**
 * @file resourceApi.js
 * @description 资源模块 API（对应后端路由 /api/v1/resources）
 *
 * 设计原则：
 *  - 每个函数只做一件事：构造参数 → 调用 http → 返回 Promise
 *  - 不持有状态（状态交给 Pinia store）
 *  - 参数通过对象解构，便于扩展
 */

import http, { invalidateHttpCache } from './http.js'

const RESOURCE_CACHE_PREFIX = '/resources'
const RESOURCE_CACHE_TTL_MS = 60_000

function withResourceCache({ force = false, forceRefresh = false } = {}) {
  return {
    cache: true,
    cacheTtlMs: RESOURCE_CACHE_TTL_MS,
    forceRefresh: force || forceRefresh,
  }
}

function withResourceMutation(config = {}) {
  return {
    ...config,
    invalidateCache: RESOURCE_CACHE_PREFIX,
  }
}

export function invalidateResourceCache() {
  invalidateHttpCache(RESOURCE_CACHE_PREFIX)
}

// ─────────────────────────────────────────────
// GET /api/v1/resources
// 获取资源列表（支持分页、过滤、用户隔离）
// ─────────────────────────────────────────────
/**
 * @param {object}  opts
 * @param {string}  opts.userId   - 当前工作空间的用户 ID（A 或 B 账号）
 * @param {number}  [opts.page=1]
 * @param {number}  [opts.pageSize=20]
 * @param {string}  [opts.status]  - 'published' | 'draft' | 'queued'
 * @param {string}  [opts.keyword]
 * @param {boolean} [opts.force]    - 跳过缓存，强制刷新
 * @returns {Promise<{ list: Resource[], total: number }>}
 */
export function fetchResources({ userId, page = 1, pageSize = 20, status, keyword, force = false } = {}) {
  return http.get('/resources', {
    params: {
      user_id:   userId,
      page,
      page_size: pageSize,
      ...(status  && { status }),
      ...(keyword && { keyword }),
    },
    ...withResourceCache({ force }),
  })
}

// ─────────────────────────────────────────────
// GET /api/v1/resources/:id
// 获取单条资源详情
// ─────────────────────────────────────────────
/**
 * @param {string} id
 * @param {string} userId - 用于权限校验
 * @param {object} [opts]
 * @param {boolean} [opts.force]
 */
export function fetchResourceById(id, userId, opts = {}) {
  return http.get(`/resources/${id}`, {
    params: { user_id: userId },
    ...withResourceCache(opts),
  })
}

// ─────────────────────────────────────────────
// POST /api/v1/resources
// 新建资源
// ─────────────────────────────────────────────
/**
 * @param {object} payload - 资源数据
 * @param {string} userId
 */
export function createResource(payload, userId) {
  return http.post('/resources', { ...payload, user_id: userId }, withResourceMutation())
}

// ─────────────────────────────────────────────
// PATCH /api/v1/resources/:id
// 更新资源（部分字段）
// ─────────────────────────────────────────────
export function updateResource(id, patch, userId) {
  return http.patch(`/resources/${id}`, { ...patch, user_id: userId }, withResourceMutation())
}

// ─────────────────────────────────────────────
// DELETE /api/v1/resources/:id
// ─────────────────────────────────────────────
export function deleteResource(id, userId) {
  return http.delete(`/resources/${id}`, withResourceMutation({ params: { user_id: userId } }))
}

// ─────────────────────────────────────────────
// GET /api/v1/resources/stats
// 当前用户的统计摘要（发布数、队列数、成功率…）
// ─────────────────────────────────────────────
export function fetchResourceStats(userId, opts = {}) {
  return http.get('/resources/stats', {
    params: { user_id: userId },
    ...withResourceCache(opts),
  })
}
