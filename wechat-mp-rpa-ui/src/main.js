import { createApp, watchEffect } from 'vue'
import { createPinia } from 'pinia'
import { useWorkspaceStore } from './stores/workspace.js'
import App from './App.vue'
import './style.css'

// ─────────────────────────────────────────────────────
// 认证检查：调用公开接口 /api/state，根据 loggedIn 字段判断
// 不再依赖 HTTP 401 状态码，不触发任何页面跳转/刷新
// ─────────────────────────────────────────────────────
;(async () => {
  let needsLogin = false
  let serverActiveScene = null
  try {
    const res = await fetch('/api/state', {
      method: 'GET',
      credentials: 'include',   // 携带 Cookie
    })
    const json = await res.json()
    // /api/state 返回 { code: 0, data: { loggedIn: boolean }, activeScene, uiPreferences, ... }
    needsLogin = !json?.data?.loggedIn
    serverActiveScene = json?.activeScene ?? json?.uiPreferences?.sceneId ?? null
  } catch {
    // 网络错误：静默挂载，不阻断用户
  }

  const app = createApp(App)
  const pinia = createPinia()

  // 将认证状态注入全局，供 App.vue 读取
  app.config.globalProperties.$needsLogin = needsLogin
  app.use(pinia)

  // 场景模式：从后端初始化 → 同步到 <body> class → 驱动 CSS 变量切换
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
