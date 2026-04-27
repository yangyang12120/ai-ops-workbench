import { createApp } from 'vue'
import { createPinia } from 'pinia'
import LoginView from './components/LoginView.vue'
import './style.css'

const app = createApp(LoginView)
app.use(createPinia())
app.mount('#app')
