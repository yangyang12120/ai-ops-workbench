import { createApp, watchEffect } from 'vue'
import { createPinia } from 'pinia'
import { useWorkspaceStore } from './stores/workspace.js'
import App from './App.vue'
import './style.css'

// ── /login 路径重定向到独立登录页 ──
// SPA 的 try_files 回退会让 /login 也加载 index.html，
// 但用户期望看到独立的 login.html 页面。
if (location.pathname === '/login' && !location.pathname.endsWith('.html')) {
  location.replace('/login.html')
}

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
    // Keep the app locked when auth state cannot be verified.
  }

  const app = createApp(App)
  const pinia = createPinia()

  app.config.globalProperties.$needsLogin = needsLogin
  app.use(pinia)

  const ws = useWorkspaceStore()
  if (serverActiveScene) {
    ws.initSceneFromServer(serverActiveScene)
  }

  watchEffect(() => {
    const body = document.body
    body.classList.remove('scene-investment', 'scene-operation')
    body.classList.add(`scene-${ws.activeScene}`)
  })

  app.mount('#app')
})()
