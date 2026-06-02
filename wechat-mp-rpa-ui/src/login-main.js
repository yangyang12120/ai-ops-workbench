import { createApp } from 'vue'
import { createPinia } from 'pinia'
import LoginView from './components/auth/LoginView.vue'
import './login-reset.css'

const app = createApp(LoginView)
app.use(createPinia())
app.mount('#app')

// Mount first so a slow /api/state or Worker issue never leaves the login page blank.
;(async function redirectIfSessionIsActive() {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 2500)
  try {
    const res = await fetch('/api/state', {
      method: 'GET',
      credentials: 'include',
      signal: controller.signal,
    })
    const json = await res.json().catch(() => ({}))
    if (json?.data?.loggedIn) {
      location.replace('/')
    }
  } catch {
    // Keep the mounted login form visible when the state probe is slow or unavailable.
  } finally {
    window.clearTimeout(timeout)
  }
})()
