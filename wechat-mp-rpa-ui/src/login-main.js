import { createApp } from 'vue'
import { createPinia } from 'pinia'
import LoginView from './components/LoginView.vue'
import './login-reset.css'

const app = createApp(LoginView)
app.use(createPinia())
app.mount('#app')
