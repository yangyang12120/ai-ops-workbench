import { createApp, watchEffect } from 'vue'
import { createPinia } from 'pinia'
import { useWorkspaceStore } from './stores/workspace.js'
import { clearRequestCache } from './services/requestCache.js'
import { ensureSafeStoredAuthToken } from './services/http.js'
import { vRipple } from './directives/vRipple.js'
import App from './App.vue'
import './style.css'

// ── /login 路径重定向到独立登录页 ──
// SPA 的 try_files 回退会让 /login 也加载 index.html，
// 但用户期望看到独立的 login.html 页面。
if (location.pathname === '/login') {
  location.replace('/login.html')
} else {
  ensureSafeStoredAuthToken()

  // ── 主应用初始化 ──
  ;(async () => {
    let needsLogin = true
    let serverActiveScene = null

    try {
      const res = await fetch('/api/state', {
        method: 'GET',
        credentials: 'include',
      })
      const json = await res.json().catch(() => ({}))
      needsLogin = !json?.data?.loggedIn
      serverActiveScene = json?.activeScene ?? json?.uiPreferences?.sceneId ?? null
    } catch {
      // 网络异常时保持锁定状态，要求登录
    }

    // 未登录时直接跳转到独立登录页，不挂载 Vue 应用
    if (needsLogin) {
      clearRequestCache()
      location.replace('/login.html')
      return
    }

    const app = createApp(App)
    const pinia = createPinia()

    app.use(pinia)
    app.directive('ripple', vRipple)
    app.config.errorHandler = (error, instance, info) => {
      console.error('[app] uncaught Vue error', error, info)
      window.dispatchEvent(new CustomEvent('app:error', { detail: { error, info } }))
    }

    const ws = useWorkspaceStore()
    // 登录页的本次选择优先，避免旧后端偏好把新会话拉回另一板块。
    const sceneToUse = localStorage.getItem('xy_login_scene') || serverActiveScene
    if (sceneToUse) {
      ws.initSceneFromServer(sceneToUse)
    }

    watchEffect(() => {
      const body = document.body
      body.classList.remove('scene-investment', 'scene-operation')
      body.classList.add(`scene-${ws.activeScene}`)
    })

    app.mount('#app')
  })()
}
