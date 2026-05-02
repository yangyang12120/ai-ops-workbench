import { createApp, watchEffect } from 'vue'
import { createPinia } from 'pinia'
import { useWorkspaceStore } from './stores/workspace.js'
import { vRipple } from './directives/vRipple.js'
import App from './App.vue'
import './style.css'

// ── /login 路径重定向到独立登录页 ──
// SPA 的 try_files 回退会让 /login 也加载 index.html，
// 但用户期望看到独立的 login.html 页面。
if (location.pathname === '/login') {
  location.replace('/login.html')
} else {
  // ── 主应用初始化 ──
  ;(async () => {
    let needsLogin = true
    let serverActiveScene = null
    const sceneFromUrl = new URLSearchParams(location.search).get('scene')
    const urlScene = sceneFromUrl === 'operation' || sceneFromUrl === 'investment' ? sceneFromUrl : null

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
      location.replace('/login.html')
      return
    }

    const app = createApp(App)
    const pinia = createPinia()

    app.use(pinia)
    app.directive('ripple', vRipple)

    const ws = useWorkspaceStore()
    // 优先使用后端场景，否则从 localStorage 读取登录时选择的场景
    const sceneToUse = urlScene || serverActiveScene || localStorage.getItem('xy_login_scene')
    if (sceneToUse) {
      ws.initSceneFromServer(sceneToUse)
    }

    if (urlScene) {
      const cleanUrl = new URL(location.href)
      cleanUrl.searchParams.delete('scene')
      history.replaceState(null, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`)
    }

    watchEffect(() => {
      const body = document.body
      body.classList.remove('scene-investment', 'scene-operation')
      body.classList.add(`scene-${ws.activeScene}`)
    })

    app.mount('#app')
  })()
}
