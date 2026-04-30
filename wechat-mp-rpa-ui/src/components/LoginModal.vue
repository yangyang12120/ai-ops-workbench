<template>
  <Teleport to="body">
    <Transition name="login-fade">
      <div v-if="show" class="login-overlay">
        <div class="login-card glass-card-strong">
          <!-- 头部 -->
          <div class="text-center mb-6">
            <div class="inline-flex items-center gap-2 rounded-full px-4 py-1.5 mb-3"
                 style="background: rgba(240,185,11,0.12); border: 1px solid rgba(240,185,11,0.25);">
              <span class="w-2 h-2 rounded-full bg-yellow-400 animate-pulse" />
              <span class="text-xs font-semibold tracking-wider uppercase" style="color: #F0B90B;">Content Ops Studio</span>
            </div>
            <h2 class="text-xl font-semibold text-white" style="letter-spacing:-0.02em;">请登录后继续</h2>
          </div>

          <!-- 登录表单 -->
          <form @submit.prevent="handleLogin" class="space-y-4">
            <div>
              <label class="field-label">选择工作板块</label>
              <div class="login-scene-grid">
                <button
                  v-for="scene in scenes"
                  :key="scene.key"
                  type="button"
                  class="login-scene-card"
                  :class="{ 'login-scene-card--active': selectedScene === scene.key }"
                  @click="selectedScene = scene.key"
                >
                  <span>{{ scene.icon }}</span>
                  <strong>{{ scene.title }}</strong>
                </button>
              </div>
            </div>
            <div>
              <label class="field-label">用户名</label>
              <div class="relative">
                <span class="absolute left-3 top-1/2 -translate-y-1/2" style="color: rgba(148,163,184,0.4);">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                </span>
                <input
                  v-model="username"
                  type="text"
                  class="glass-input pl-9"
                  placeholder="admin"
                  autocomplete="username"
                  required
                />
              </div>
            </div>

            <div>
              <label class="field-label">密码</label>
              <div class="relative">
                <span class="absolute left-3 top-1/2 -translate-y-1/2" style="color: rgba(148,163,184,0.4);">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                </span>
                <input
                  v-model="password"
                  :type="showPwd ? 'text' : 'password'"
                  class="glass-input pl-9 pr-10"
                  placeholder="••••••••"
                  autocomplete="current-password"
                  required
                />
                <button
                  type="button"
                  class="absolute right-3 top-1/2 -translate-y-1/2 transition-colors"
                  style="color: rgba(148,163,184,0.4);"
                  @click="showPwd = !showPwd"
                  @mouseenter="$event.target.style.color='#94a3b8'"
                  @mouseleave="$event.target.style.color='rgba(148,163,184,0.4)'"
                  tabindex="-1"
                >
                  <svg v-if="!showPwd" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                  <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                </button>
              </div>
            </div>

            <!-- 错误提示 -->
            <div
              v-if="errorMsg"
              class="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-rose-400"
              style="background: rgba(244,63,94,0.08); border: 1px solid rgba(244,63,94,0.2);"
            >
              <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {{ errorMsg }}
            </div>

            <!-- 登录按钮 -->
            <button
              type="submit"
              class="btn-primary w-full py-3 text-base font-semibold"
              :disabled="loading"
            >
              <span v-if="loading" class="flex items-center justify-center gap-2">
                <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                登录中…
              </span>
              <span v-else>登 录</span>
            </button>
          </form>

          <p class="text-center text-xs mt-4" style="color: rgba(148,163,184,0.4);">
            Content Ops Studio · 内容运营与发布平台
          </p>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref } from 'vue'
import { tokenStorage } from '../services/http.js'

defineProps({ show: Boolean })
const emit = defineEmits(['success'])

const username = ref('')
const password = ref('')
const selectedScene = ref('investment')
const showPwd = ref(false)
const loading = ref(false)
const errorMsg = ref('')

const scenes = [
  { key: 'investment', title: '新媒体运营', icon: '▶' },
  { key: 'operation', title: '舆情公关', icon: '◎' },
]

async function handleLogin() {
  const normalizedUsername = username.value.trim()
  const normalizedPassword = password.value.trim()
  if (!normalizedUsername || !normalizedPassword) {
    errorMsg.value = '请输入账号和密码后再登录'
    return
  }

  loading.value = true
  errorMsg.value = ''
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ username: normalizedUsername, password: normalizedPassword, sceneId: selectedScene.value }),
    })
    const raw = await res.text()
    let data = {}
    try {
      data = raw ? JSON.parse(raw) : {}
    } catch {
      data = { error: raw?.slice(0, 120) }
    }
    if (!res.ok) {
      errorMsg.value = data.error || `登录接口异常（HTTP ${res.status}）`
      return
    }
    if (data.ok) {
      if (data.token) tokenStorage.set(data.token)
      emit('success')
    } else {
      errorMsg.value = data.error || '登录失败'
    }
  } catch (error) {
    errorMsg.value = `登录接口无法连接：${error?.message || '请稍后重试'}`
  } finally {
    loading.value = false
  }
}
</script>

<style>
.login-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  /* 亮色舆情场景用半透底色 + 毛玻璃，暗色新媒体场景亦兼容 */
  background: rgba(20, 40, 30, 0.45);
  backdrop-filter: blur(14px) saturate(140%);
  -webkit-backdrop-filter: blur(14px) saturate(140%);
}

.login-card {
  flex: none;
  width: min(100%, 23rem);
  padding: 2rem 2rem 1.5rem;
  border-radius: 1.75rem;
  /* 亮白卡片，适配亮色场景 */
  background: #fff !important;
  border: 1px solid rgba(0,0,0,0.10) !important;
  box-shadow:
    0 4px 24px rgba(0,0,0,0.12),
    0 24px 60px rgba(0,0,0,0.10) !important;
  position: relative;
  overflow: hidden;
}

/* 顶部绿色装饰条 */
.login-card::before {
  content: '';
  position: absolute;
  top: 0; left: 0; right: 0;
  height: 3px;
  background: linear-gradient(90deg, #0ecb81, #0ab874, transparent);
  border-radius: 1.75rem 1.75rem 0 0;
}

/* 修复弹窗内文字颜色（亮色模式） */
.login-card h2 {
  color: #1e2329 !important;
}
.login-card .field-label {
  color: #474d56 !important;
}
.login-card .glass-input {
  background: #f8fafb !important;
  border: 1.5px solid rgba(0,0,0,0.10) !important;
  color: #1e2329 !important;
  box-shadow: none !important;
}
.login-card .glass-input::placeholder {
  color: #aab0bc !important;
}
.login-card .glass-input:focus {
  border-color: #0ecb81 !important;
  box-shadow: 0 0 0 3px rgba(14,203,129,0.12) !important;
  background: #fff !important;
}
.login-card .btn-primary {
  background: linear-gradient(135deg, #0ecb81 0%, #0ab874 100%) !important;
  color: #fff !important;
  border-color: rgba(14,203,129,0.3) !important;
  box-shadow: 0 3px 12px rgba(14,203,129,0.25) !important;
}
.login-card .btn-primary:hover:not(:disabled) {
  box-shadow: 0 6px 20px rgba(14,203,129,0.35) !important;
}

/* 过渡动画 */
.login-scene-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
  margin-top: 0.35rem;
}
.login-scene-card {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  min-height: 3rem;
  border-radius: 0.85rem;
  border: 1px solid rgba(0,0,0,0.1);
  background: #f8fafb;
  color: #474d56;
  font-size: 0.8rem;
  cursor: pointer;
}
.login-scene-card--active {
  color: #0ab874;
  border-color: rgba(14,203,129,0.42);
  background: rgba(14,203,129,0.08);
}

.login-fade-enter-active,
.login-fade-leave-active {
  transition: opacity 0.28s cubic-bezier(0.16, 1, 0.3, 1);
}
.login-fade-enter-active .login-card,
.login-fade-leave-active .login-card {
  transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.28s cubic-bezier(0.16, 1, 0.3, 1);
}
.login-fade-enter-from,
.login-fade-leave-to {
  opacity: 0;
}
.login-fade-enter-from .login-card,
.login-fade-leave-to .login-card {
  transform: scale(0.95) translateY(14px);
  opacity: 0;
}

@media (max-width: 640px) {
  .login-overlay {
    padding: 16px;
  }

  .login-card {
    width: min(100%, 28rem);
    padding: 1.5rem 1.25rem 1.25rem;
  }
}
</style>
