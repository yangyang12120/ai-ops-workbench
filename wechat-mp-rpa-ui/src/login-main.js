import { createApp } from 'vue'
import { createPinia } from 'pinia'
import LoginView from './components/LoginView.vue'
import './login-reset.css'

// ── 已登录检测：如果 session 仍有效，直接跳转到首页 ──
;(async () => {
  try {
    const res = await fetch('/api/state', {
      method: 'GET',
      credentials: 'include',
    })
    const json = await res.json().catch(() => ({}))
    if (json?.data?.loggedIn) {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {})
    }
  } catch {
    // 网络异常时继续显示登录页，让用户手动操作
  }

  const app = createApp(LoginView)
  app.use(createPinia())
  app.mount('#app')
})()
