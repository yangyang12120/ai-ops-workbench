/**
 * @file http.js
 * @description Axios 基础实例
 *
 * 职责：
 *  1. 统一 baseURL / 超时
 *  2. 请求拦截：自动注入 Authorization: Bearer <token>
 *  3. 响应拦截：统一解包 data 字段 + 错误处理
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
  clear: ()        => { localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY) },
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
function isAsciiSafe(str) {
  if (typeof str !== 'string') return false
  for (let i = 0; i < str.length; i += 1) {
    if (str.charCodeAt(i) > 0xff) return false
  }
  return true
}

http.interceptors.request.use(
  (config) => {
    const token = tokenStorage.get()
    if (token && isAsciiSafe(token)) {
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

export default http
