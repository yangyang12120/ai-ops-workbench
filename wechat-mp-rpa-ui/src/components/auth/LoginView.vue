<template>
  <div class="lv" :class="`lv--${selectedScene}`" @keydown.esc="showSceneMenu = false">
    <!-- 左侧品牌区（随场景切换） -->
    <div class="lv__hero">
      <div class="lv__orb lv__orb--1" />
      <div class="lv__orb lv__orb--2" />
      <div class="lv__orb lv__orb--3" />

      <div class="lv__hero-inner">
        <!-- Logo -->
        <div class="lv__logo lv__anim lv__anim--0">
          <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
            <rect width="36" height="36" rx="10" fill="rgba(255,255,255,0.12)" />
            <path d="M9 18.5L15 24L27 12" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span>{{ selectedScene === 'operation' ? 'PR Ops' : 'Content Ops' }}</span>
        </div>

        <Transition name="lv-hero-text" mode="out-in">
          <div class="lv__hero-text lv__anim lv__anim--1" :key="selectedScene">
            <template v-if="selectedScene === 'operation'">
              <span class="lv__scene-chip">公关运营台</span>
              <h1>舆情公关<br /><em>运营工作台</em></h1>
              <p>客户跟进、监测排班、资料归档和 SOP 流程集中处理。</p>
            </template>
            <template v-else>
              <span class="lv__scene-chip">内容创作台</span>
              <h1>新媒体运营<br /><em>创作中心</em></h1>
              <p>选题、转写、素材与发布排期从这里开始。</p>
            </template>
          </div>
        </Transition>

        <div class="lv__badge lv__anim lv__anim--3">
          <span class="lv__dot" />
          系统运行正常
        </div>
      </div>

      <div ref="sceneSwitcherRef" class="lv__scene-switcher lv__anim lv__anim--4">
        <button
          type="button"
          class="lv__scene-switch-button"
          aria-haspopup="menu"
          :aria-expanded="showSceneMenu"
          @click="showSceneMenu = !showSceneMenu"
        >
          <span class="lv__scene-switch-copy">
            <span>当前工作台</span>
            <strong>{{ currentSceneLabel }}</strong>
          </span>
          <span class="lv__scene-switch-action">切换</span>
          <svg class="lv__scene-chevron" :class="{ 'lv__scene-chevron--open': showSceneMenu }" viewBox="0 0 16 16" fill="none">
            <path d="M4 6L8 10L12 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <Transition name="lv-switch-menu">
          <div v-if="showSceneMenu" class="lv__scene-menu" role="menu" aria-label="选择登录工作台">
            <button
              v-for="scene in sceneOptions"
              :key="scene.key"
              type="button"
              class="lv__scene-option"
              :class="{ 'lv__scene-option--active': selectedScene === scene.key }"
              role="menuitemradio"
              :aria-checked="selectedScene === scene.key"
              @click="chooseScene(scene.key)"
            >
              <span class="lv__scene-option-dot" />
              <span class="lv__scene-option-copy">
                <strong>{{ scene.label }}</strong>
                <small>{{ scene.description }}</small>
              </span>
              <svg v-if="selectedScene === scene.key" class="lv__scene-option-check" viewBox="0 0 16 16" fill="none">
                <path d="M3.5 8.2L6.6 11.2L12.5 4.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>
        </Transition>
      </div>
    </div>

    <!-- 右侧登录区 -->
    <div class="lv__panel">
      <div class="lv__form-wrap lv__anim lv__anim--panel">
        <div class="lv__form-head">
          <h2>{{ selectedScene === 'operation' ? '进入公关运营工作台' : '进入创作工作台' }}</h2>
          <Transition name="lv-head-desc" mode="out-in">
            <p :key="selectedScene">
              {{ selectedScene === 'operation' ? '继续处理客户跟进、监测排班与资料闭环' : '继续处理选题、素材与发布节奏' }}
            </p>
          </Transition>
        </div>

        <!-- 表单 -->
        <form @submit.prevent="handleLogin" class="lv__form">
          <div class="lv__field">
            <label>用户名</label>
            <div class="lv__input-wrap">
              <svg class="lv__field-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <input
                v-model="username"
                type="text"
                placeholder="请输入用户名"
                autocomplete="username"
                required
              />
            </div>
          </div>

          <div class="lv__field">
            <label>密码</label>
            <div class="lv__input-wrap">
              <svg class="lv__field-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <input
                v-model="password"
                :type="showPwd ? 'text' : 'password'"
                placeholder="请输入密码"
                autocomplete="current-password"
                required
              />
              <button type="button" class="lv__eye" @click="showPwd = !showPwd" tabindex="-1">
                <svg v-if="!showPwd" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                <svg v-else fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                </svg>
              </button>
            </div>
          </div>

          <!-- 记住密码 -->
          <div class="lv__remember">
            <label class="lv__checkbox-wrap">
              <input type="checkbox" v-model="rememberMe" />
              <span class="lv__checkbox-box">
                <svg v-if="rememberMe" viewBox="0 0 12 12" fill="none">
                  <path d="M2 6L5 9L10 3" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </span>
              <span class="lv__checkbox-label">记住密码</span>
            </label>
            <button type="button" class="lv__help-link" @click="showRecoveryHint = !showRecoveryHint">
              无法登录？
            </button>
          </div>

          <Transition name="lv-head-desc">
            <div v-if="showRecoveryHint" class="lv__recovery-hint">
              请联系管理员重置账号或确认当前场景权限；为安全起见，页面不直接找回密码。
            </div>
          </Transition>

          <!-- 错误提示 -->
          <Transition name="lv-err">
            <div v-if="errorMsg" class="lv__error">
              <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {{ errorMsg }}
            </div>
          </Transition>

          <!-- 登录按钮（颜色随场景变化） -->
          <button type="submit" class="lv__submit" :class="{ 'lv__submit--loading': loading }" :disabled="loading">
            <span v-if="loading" class="lv__spin-wrap">
              <svg class="lv__spinner" fill="none" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" style="opacity:0.25" />
                <path fill="currentColor" style="opacity:0.75" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              登录中…
            </span>
            <span v-else>登 录</span>
          </button>
        </form>

        <p class="lv__footer">XY Workspace · {{ selectedScene === 'operation' ? '舆情公关运营' : '新媒体运营' }}</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'

const STORAGE_KEY = 'xy_login_remember'
const SCENE_KEY = 'xy_login_scene'

const username = ref('')
const password = ref('')
const rememberMe = ref(false)
const showPwd = ref(false)
const showRecoveryHint = ref(false)
const loading = ref(false)
const errorMsg = ref('')
const selectedScene = ref('operation')
const showSceneMenu = ref(false)
const sceneSwitcherRef = ref(null)

const sceneOptions = [
  { key: 'operation', label: '舆情公关运营', description: '客户跟进、监测排班与资料闭环' },
  { key: 'investment', label: '新媒体运营', description: '选题、素材与发布节奏' },
]

const currentSceneLabel = computed(() => {
  return sceneOptions.find((scene) => scene.key === selectedScene.value)?.label || '舆情公关运营'
})

function switchScene(key) {
  if (selectedScene.value === key) return
  selectedScene.value = key
}

function chooseScene(key) {
  switchScene(key)
  showSceneMenu.value = false
}

function handleDocumentClick(event) {
  if (!showSceneMenu.value) return
  if (sceneSwitcherRef.value?.contains(event.target)) return
  showSceneMenu.value = false
}

onMounted(() => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      const { u, p } = JSON.parse(saved)
      username.value = u || ''
      password.value = p || ''
      rememberMe.value = true
    }
    const savedScene = localStorage.getItem(SCENE_KEY)
    if (savedScene === 'investment' || savedScene === 'operation') {
      selectedScene.value = savedScene
    }
  } catch {}
  document.addEventListener('click', handleDocumentClick)
})

onUnmounted(() => {
  document.removeEventListener('click', handleDocumentClick)
})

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
      body: JSON.stringify({
        username: normalizedUsername,
        password: normalizedPassword,
        sceneId: selectedScene.value,
      }),
    })
    const data = await res.json()
    if (data.ok) {
      if (rememberMe.value) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ u: normalizedUsername, p: normalizedPassword }))
      } else {
        localStorage.removeItem(STORAGE_KEY)
      }
      localStorage.setItem(SCENE_KEY, selectedScene.value)
      fetch('/api/v1/ui-preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sceneId: selectedScene.value }),
        credentials: 'include',
      }).catch(() => {})
      const params = new URLSearchParams(location.search)
      location.href = params.get('redirect') || '/'
    } else {
      errorMsg.value = data.error || '登录失败'
    }
  } catch {
    errorMsg.value = '网络错误，请稍后重试'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
/* ── 根布局 ─────────────────────────────────────────── */
.lv {
  min-height: 100vh;
  min-height: 100dvh;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(420px, 1fr);
  font-family: -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif;
  overflow-x: hidden;
}

/* ═══════════════════════════════════════════════════════
   场景主题色系统
   operation (舆情公关运营) = 绿色
   investment (新媒体运营) = 暖白 + 琥珀 + 青绿
═══════════════════════════════════════════════════════ */

/* ── 舆情公关运营 (绿色) ── */
.lv--operation .lv__hero {
  background: linear-gradient(140deg, #052b1b 0%, #0d3d28 50%, #effaf4 180%);
}
.lv--operation .lv__orb--1 { background: radial-gradient(circle, rgba(14,203,129,0.22) 0%, transparent 65%); }
.lv--operation .lv__orb--2 { background: radial-gradient(circle, rgba(10,174,109,0.18) 0%, transparent 65%); }
.lv--operation .lv__orb--3 { background: radial-gradient(circle, rgba(14,203,129,0.15) 0%, transparent 65%); }
.lv--operation .lv__hero-text h1 em { color: #0ECB81; }
.lv--operation .lv__dot { background: #0ECB81; box-shadow: 0 0 8px rgba(14,203,129,0.7); }
.lv--operation .lv__panel {
  background:
    radial-gradient(circle at 22% 16%, rgba(14,203,129,0.055), transparent 30%),
    radial-gradient(circle at 88% 82%, rgba(96,165,250,0.04), transparent 32%),
    linear-gradient(160deg, #ffffff 0%, #fbfefd 56%, #f7fbff 100%);
}
.lv--operation .lv__panel::before { background: radial-gradient(circle, rgba(14,203,129,0.06) 0%, transparent 65%); }
.lv--operation .lv__panel::after { background: radial-gradient(circle, rgba(96,165,250,0.04) 0%, transparent 65%); }
.lv--operation .lv__form-wrap { border-color: rgba(14,203,129,0.10); box-shadow: 0 2px 8px rgba(15,23,42,0.035), 0 14px 36px rgba(15,23,42,0.055), 0 0 44px rgba(14,203,129,0.045); }
.lv--operation .lv__form-wrap:hover { border-color: rgba(14,203,129,0.16); box-shadow: 0 2px 8px rgba(15,23,42,0.035), 0 18px 42px rgba(15,23,42,0.06), 0 0 56px rgba(14,203,129,0.07); }
.lv--operation .lv__input-wrap input:focus { border-color: #0ECB81; box-shadow: 0 0 0 3px rgba(14,203,129,0.12); }
.lv--operation .lv__checkbox-wrap input[type="checkbox"]:checked ~ .lv__checkbox-box { background: #0ECB81; border-color: #0ECB81; box-shadow: 0 0 0 3px rgba(14,203,129,0.15); }
.lv--operation .lv__checkbox-wrap:hover .lv__checkbox-box { border-color: #0ECB81; }
.lv--operation .lv__submit { background: linear-gradient(135deg, #0ECB81 0%, #0ab874 100%); box-shadow: 0 3px 10px rgba(14,203,129,0.22); }
.lv--operation .lv__submit:hover:not(:disabled) { box-shadow: 0 5px 16px rgba(14,203,129,0.28); }

/* ── 新媒体运营 (晨间运营台：暖白 + 琥珀 + 青绿) ── */
.lv--investment .lv__hero {
  background:
    radial-gradient(circle at 18% 18%, rgba(250, 204, 21, 0.35), transparent 30%),
    radial-gradient(circle at 86% 70%, rgba(14, 165, 233, 0.2), transparent 28%),
    linear-gradient(140deg, #1a1207 0%, #3b2608 48%, #0f172a 100%);
}
.lv--investment .lv__orb--1 { background: radial-gradient(circle, rgba(217,119,6,0.20) 0%, transparent 65%); }
.lv--investment .lv__orb--2 { background: radial-gradient(circle, rgba(13,148,136,0.15) 0%, transparent 65%); }
.lv--investment .lv__orb--3 { background: radial-gradient(circle, rgba(245,158,11,0.15) 0%, transparent 65%); }
.lv--investment .lv__hero-text h1 em { color: #F59E0B; }
.lv--investment .lv__dot { background: #D97706; box-shadow: 0 0 8px rgba(217,119,6,0.7); }
.lv--investment .lv__panel {
  background:
    radial-gradient(circle at 20% 12%, rgba(250, 204, 21, 0.2), transparent 28%),
    radial-gradient(circle at 86% 80%, rgba(45, 212, 191, 0.13), transparent 32%),
    linear-gradient(160deg, #fff8ec 0%, #fffaf0 44%, #f8fbff 100%);
}
.lv--investment .lv__panel::before { background: radial-gradient(circle, rgba(217,119,6,0.08) 0%, transparent 65%); }
.lv--investment .lv__panel::after { background: radial-gradient(circle, rgba(13,148,136,0.05) 0%, transparent 65%); }
.lv--investment .lv__form-wrap { border-color: rgba(217,119,6,0.10); box-shadow: 0 2px 8px rgba(0,0,0,0.03), 0 18px 52px rgba(146,64,14,0.10), 0 0 80px rgba(217,119,6,0.04); }
.lv--investment .lv__form-wrap:hover { border-color: rgba(217,119,6,0.18); box-shadow: 0 2px 8px rgba(0,0,0,0.03), 0 16px 48px rgba(0,0,0,0.05), 0 0 100px rgba(217,119,6,0.06); }
.lv--investment .lv__input-wrap input:focus { border-color: #D97706; box-shadow: 0 0 0 3px rgba(217,119,6,0.10); }
.lv--investment .lv__checkbox-wrap input[type="checkbox"]:checked ~ .lv__checkbox-box { background: #D97706; border-color: #D97706; box-shadow: 0 0 0 3px rgba(217,119,6,0.12); }
.lv--investment .lv__checkbox-wrap:hover .lv__checkbox-box { border-color: #D97706; }
.lv--investment .lv__submit { background: linear-gradient(135deg, #D97706 0%, #B45309 100%); color: #fff; box-shadow: 0 3px 12px rgba(217,119,6,0.20); }
.lv--investment .lv__submit:hover:not(:disabled) { box-shadow: 0 6px 20px rgba(217,119,6,0.28); }

/* ═══════════════════════════════════════════════════════
   入场动画系统
═══════════════════════════════════════════════════════ */
.lv__anim {
  opacity: 0;
  animation: slideInLeft 0.7s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.lv__anim--0 { animation-delay: 0.05s; }
.lv__anim--1 { animation-delay: 0.18s; }
.lv__anim--2 { animation-delay: 0.32s; }
.lv__anim--3 { animation-delay: 0.46s; }
.lv__anim--4 { animation-delay: 0.58s; }

.lv__anim--panel {
  animation-name: fadeInUp;
  animation-duration: 0.65s;
  animation-delay: 0.12s;
  animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
  animation-fill-mode: forwards;
}

@keyframes slideInLeft {
  from { opacity: 0; transform: translateX(-32px) translateY(8px); }
  to { opacity: 1; transform: translateX(0) translateY(0); }
}
@keyframes fadeInUp {
  from { opacity: 0; transform: translateY(28px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

/* ── 场景切换交互动画 ── */
.lv-hero-text-enter-active { transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1); }
.lv-hero-text-leave-active { transition: all 0.2s ease; }
.lv-hero-text-enter-from { opacity: 0; transform: translateY(12px); }
.lv-hero-text-leave-to { opacity: 0; transform: translateY(-8px); }

.lv-head-desc-enter-active { transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1); }
.lv-head-desc-leave-active { transition: all 0.15s ease; }
.lv-head-desc-enter-from { opacity: 0; transform: translateY(6px); }
.lv-head-desc-leave-to { opacity: 0; transform: translateY(-4px); }

/* 错误信息动画 */
.lv-err-enter-active { animation: errShake 0.45s cubic-bezier(0.16, 1, 0.3, 1); }
.lv-err-leave-active { transition: opacity 0.2s ease, transform 0.2s ease; }
.lv-err-leave-to { opacity: 0; transform: translateY(-4px); }
@keyframes errShake {
  0%   { opacity: 0; transform: translateY(-6px); }
  40%  { opacity: 1; transform: translateY(3px); }
  70%  { transform: translateX(-4px); }
  85%  { transform: translateX(4px); }
  100% { transform: translateX(0); }
}

/* ── 左侧品牌区 ──────────────────────────────────────── */
.lv__hero {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  min-height: 100dvh;
  padding: 48px 56px;
  transition: background 0.6s cubic-bezier(0.16, 1, 0.3, 1);
}

.lv__orb {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  animation: orbFloat 8s ease-in-out infinite;
  transition: background 0.6s cubic-bezier(0.16, 1, 0.3, 1);
}
.lv__orb--1 { top: -80px; left: -80px; width: 380px; height: 380px; animation-delay: 0s; }
.lv__orb--2 { bottom: -60px; right: -60px; width: 320px; height: 320px; animation-delay: -3s; }
.lv__orb--3 { top: 45%; left: 35%; width: 200px; height: 200px; animation-delay: -5.5s; }
@keyframes orbFloat {
  0%, 100% { transform: translate(0, 0) scale(1); }
  33%  { transform: translate(12px, -18px) scale(1.04); }
  66%  { transform: translate(-8px, 10px) scale(0.97); }
}

.lv__hero-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 420px;
  display: flex;
  flex-direction: column;
  gap: 34px;
}

.lv__logo {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 17px;
  font-weight: 700;
  color: #fff;
  letter-spacing: -0.2px;
}

.lv__hero-text h1 {
  font-size: clamp(36px, 4.4vw, 58px);
  font-weight: 700;
  color: #fff;
  margin: 0 0 14px;
  line-height: 1.06;
  letter-spacing: -1.6px;
}
.lv__hero-text h1 em { font-style: normal; }
.lv__hero-text p {
  font-size: 15px;
  max-width: 330px;
  color: rgba(255,255,255,0.62);
  line-height: 1.75;
  margin: 0;
}

.lv__scene-chip {
  display: inline-flex;
  align-items: center;
  margin-bottom: 14px;
  padding: 7px 12px;
  border-radius: 999px;
  border: 1px solid rgba(255,255,255,0.18);
  background: rgba(255,255,255,0.08);
  color: rgba(255,255,255,0.78);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.16em;
}

.lv__badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 500;
  color: rgba(255,255,255,0.45);
}
.lv__dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  animation: blink 2.2s ease-in-out infinite;
  transition: background 0.3s ease, box-shadow 0.3s ease;
}
@keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }

/* ── 左下角场景切换器 ───────────────────────────────── */
.lv__scene-switcher {
  position: absolute;
  left: clamp(24px, 4vw, 56px);
  bottom: clamp(24px, 4vw, 48px);
  z-index: 2;
  width: min(320px, calc(100% - 48px));
}
.lv__scene-switch-button {
  width: 100%;
  min-height: 46px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px 8px 14px;
  border: 1px solid rgba(255,255,255,0.16);
  border-radius: 999px;
  background: rgba(255,255,255,0.08);
  color: rgba(255,255,255,0.78);
  cursor: pointer;
  font-family: inherit;
  box-shadow: 0 12px 28px rgba(0,0,0,0.12);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  transition: color 0.2s ease, border-color 0.2s ease, background 0.2s ease, transform 0.2s ease;
}
.lv__scene-switch-button:hover,
.lv__scene-switch-button:focus-visible {
  color: #fff;
  border-color: rgba(255,255,255,0.28);
  background: rgba(255,255,255,0.13);
  outline: none;
  transform: translateY(-1px);
}
.lv__scene-switch-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
}
.lv__scene-switch-copy span {
  font-size: 10px;
  line-height: 1.2;
  color: rgba(255,255,255,0.45);
  letter-spacing: 0.12em;
}
.lv__scene-switch-copy strong {
  max-width: 100%;
  overflow: hidden;
  color: rgba(255,255,255,0.88);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lv__scene-switch-action {
  flex-shrink: 0;
  padding: 5px 8px;
  border-radius: 999px;
  background: rgba(255,255,255,0.09);
  color: rgba(255,255,255,0.64);
  font-size: 11px;
  font-weight: 700;
}
.lv__scene-chevron {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  color: rgba(255,255,255,0.55);
  transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1);
}
.lv__scene-chevron--open {
  transform: rotate(180deg);
}
.lv__scene-menu {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(100% + 10px);
  padding: 8px;
  border: 1px solid rgba(255,255,255,0.14);
  border-radius: 22px;
  background: rgba(5, 21, 16, 0.78);
  box-shadow: 0 22px 50px rgba(0,0,0,0.24);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}
.lv__scene-option {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 11px;
  border: 0;
  border-radius: 16px;
  background: transparent;
  color: rgba(255,255,255,0.76);
  cursor: pointer;
  font-family: inherit;
  text-align: left;
  transition: color 0.18s ease, background 0.18s ease;
}
.lv__scene-option:hover,
.lv__scene-option:focus-visible {
  color: #fff;
  background: rgba(255,255,255,0.09);
  outline: none;
}
.lv__scene-option--active {
  color: #fff;
  background: rgba(14,203,129,0.13);
}
.lv__scene-option-dot {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border-radius: 999px;
  background: rgba(255,255,255,0.25);
}
.lv__scene-option--active .lv__scene-option-dot {
  background: #0ECB81;
  box-shadow: 0 0 0 4px rgba(14,203,129,0.14);
}
.lv--investment .lv__scene-option--active {
  background: rgba(245,158,11,0.15);
}
.lv--investment .lv__scene-option--active .lv__scene-option-dot {
  background: #F59E0B;
  box-shadow: 0 0 0 4px rgba(245,158,11,0.14);
}
.lv__scene-option-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.lv__scene-option-copy strong {
  font-size: 13px;
  line-height: 1.3;
}
.lv__scene-option-copy small {
  overflow: hidden;
  color: rgba(255,255,255,0.48);
  font-size: 11px;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lv__scene-option-check {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: #0ECB81;
}
.lv--investment .lv__scene-option-check {
  color: #F59E0B;
}
.lv-switch-menu-enter-active,
.lv-switch-menu-leave-active {
  transition: opacity 0.18s ease, transform 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}
.lv-switch-menu-enter-from,
.lv-switch-menu-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}

/* ── 右侧登录区 ──────────────────────────────────────── */
.lv__panel {
  display: flex;
  align-items: stretch;
  justify-content: center;
  min-height: 100vh;
  min-height: 100dvh;
  max-height: 100vh;
  max-height: 100dvh;
  padding: clamp(24px, 5vh, 48px) clamp(20px, 4vw, 40px);
  position: relative;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  transition: background 0.6s cubic-bezier(0.16, 1, 0.3, 1);
}
.lv__panel::before, .lv__panel::after {
  content: '';
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  animation: orbFloat 10s ease-in-out infinite;
  transition: background 0.6s cubic-bezier(0.16, 1, 0.3, 1);
}
.lv__panel::before { top: -80px; right: -80px; width: 340px; height: 340px; animation-delay: -2s; }
.lv__panel::after { bottom: -60px; left: -60px; width: 280px; height: 280px; animation-delay: -7s; }

.lv__form-wrap {
  position: relative;
  z-index: 1;
  align-self: center;
  width: 100%;
  max-width: 390px;
  margin-block: auto;
  background:
    linear-gradient(180deg, rgba(255,255,255,0.98), rgba(255,255,255,0.86)),
    radial-gradient(circle at 20% 0%, rgba(14,203,129,0.1), transparent 32%);
  border: 1px solid rgba(255,255,255,0.72);
  border-radius: 32px;
  padding: 30px;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  transition: box-shadow 0.4s ease, border-color 0.4s ease;
}
.lv__form-wrap:hover {
  transform: translateY(-1px);
  transition: box-shadow 0.4s ease, border-color 0.4s ease, transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

/* ── 表单标题 ────────────────────────────────────────── */
.lv__form-head {
  margin-bottom: 22px;
  text-align: center;
}
.lv__form-head h2 {
  font-size: 26px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0 0 6px;
  letter-spacing: -0.3px;
}
.lv__form-head p {
  font-size: 14px;
  color: #848e9c;
  margin: 0;
}

/* ── 表单字段 ────────────────────────────────────────── */
.lv__form { display: flex; flex-direction: column; gap: 14px; }
.lv__field { display: flex; flex-direction: column; gap: 6px; }
.lv__field label {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-secondary);
  letter-spacing: 0.03em;
}
.lv__input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}
.lv__field-icon {
  position: absolute;
  left: 12px;
  width: 16px;
  height: 16px;
  color: #aab0bc;
  flex-shrink: 0;
  pointer-events: none;
}
.lv__input-wrap input {
  width: 100%;
  padding: 12px 12px 12px 38px;
  border: 1.5px solid rgba(0,0,0,0.10);
  border-radius: 14px;
  font-size: 15px;
  color: var(--text-primary);
  background: #f8fafb;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.25s ease, box-shadow 0.25s ease, background 0.18s ease;
  font-family: inherit;
}
.lv__input-wrap input::placeholder { color: #aab0bc; }
.lv__input-wrap input:focus { background: #fff; }

.lv__eye {
  position: absolute;
  right: 12px;
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  cursor: pointer;
  padding: 0;
  color: #aab0bc;
  transition: color 0.15s ease;
  border-radius: 6px;
}
.lv__eye:hover { color: var(--text-secondary); background: rgba(0,0,0,0.04); }
.lv__eye svg { width: 16px; height: 16px; }

/* ── 记住密码 ─────────────────────────────────────────── */
.lv__remember {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: -4px;
}
.lv__checkbox-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
}
.lv__checkbox-wrap input[type="checkbox"] {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
  pointer-events: none;
}
.lv__checkbox-box {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  border: 1.5px solid rgba(0,0,0,0.18);
  background: #f8fafb;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}
.lv__checkbox-box svg {
  width: 12px;
  height: 12px;
  opacity: 0;
  transform: scale(0.5);
  transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}
.lv__checkbox-wrap input[type="checkbox"]:checked ~ .lv__checkbox-box svg { opacity: 1; transform: scale(1); }
.lv__checkbox-label { font-size: 14px; color: var(--text-secondary); font-weight: 500; }

.lv__help-link {
  border: none;
  background: transparent;
  color: var(--text-tertiary, #848e9c);
  cursor: pointer;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  padding: 4px 0;
  transition: color 0.18s ease;
}
.lv__help-link:hover {
  color: var(--brand, #0ecb81);
}
.lv__recovery-hint {
  margin-top: -2px;
  padding: 10px 12px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 12px;
  background: rgba(14, 203, 129, 0.055);
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.6;
}

/* ── 错误提示 ─────────────────────────────────────────── */
.lv__error {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 13px;
  border-radius: 10px;
  background: rgba(246,70,93,0.07);
  border: 1px solid rgba(246,70,93,0.2);
  color: var(--color-error);
  font-size: 14px;
}
.lv__error svg { width: 15px; height: 15px; flex-shrink: 0; }

/* ── 登录按钮 ─────────────────────────────────────────── */
.lv__submit {
  width: 100%;
  padding: 13px;
  margin-top: 8px;
  border-radius: 16px;
  border: none;
  cursor: pointer;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.08em;
  transition: all 0.25s ease;
  font-family: inherit;
  position: relative;
  overflow: hidden;
}
.lv__submit::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, rgba(255,255,255,0.18), transparent);
  transform: translateX(-100%);
  transition: transform 0s;
}
.lv__submit:hover:not(:disabled)::after { transform: translateX(100%); transition: transform 0.55s ease; }
.lv__submit:hover:not(:disabled) { transform: translateY(-1px); }
.lv__submit:active:not(:disabled) { transform: translateY(0); }
.lv__submit:disabled { opacity: 0.45; cursor: not-allowed; }
.lv__submit--loading { letter-spacing: 0; }
.lv__spin-wrap { display: flex; align-items: center; justify-content: center; gap: 8px; }
.lv__spinner { width: 16px; height: 16px; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

/* ── 底部说明 ─────────────────────────────────────────── */
.lv__footer { text-align: center; font-size: 12px; color: #9aa3af; margin: 20px 0 0; }

/* ── 响应式 ──────────────────────────────────────────── */
@media (max-width: 1023px) {
  .lv { grid-template-columns: 1fr; }
  .lv__hero {
    align-items: flex-start;
    flex-direction: column;
    justify-content: flex-start;
    padding: 36px 24px;
    min-height: auto;
  }
  .lv__hero-text h1 { font-size: 30px; }
  .lv__scene-switcher {
    position: relative;
    left: auto;
    bottom: auto;
    width: min(360px, 100%);
    margin-top: 28px;
  }
  .lv__scene-menu {
    top: calc(100% + 10px);
    bottom: auto;
  }
  .lv__panel {
    min-height: auto;
    max-height: none;
    padding: 32px 20px max(32px, env(safe-area-inset-bottom));
    overflow: visible;
  }
  .lv__form-wrap {
    align-self: center;
    margin-block: 0;
  }
  .lv__anim { animation-name: fadeInUp; }
}
@media (max-width: 767px) {
  .lv__hero { padding: 28px 20px; }
  .lv__panel { padding: 24px 16px max(28px, env(safe-area-inset-bottom)); }
  .lv__form-wrap { padding: 24px 18px; border-radius: 26px; }
  .lv__scene-switch-button { min-height: 44px; }
  .lv__scene-option-copy small { white-space: normal; }
  .lv__form-head h2 { font-size: 22px; }
  .lv__hero-text h1 { font-size: 26px; }
  .lv__hero-inner { gap: 20px; }
}
@media (max-height: 680px) and (min-width: 1024px) {
  .lv__hero { padding: 28px 44px; }
  .lv__hero-inner { gap: 22px; }
  .lv__hero-text h1 { font-size: clamp(32px, 3.8vw, 46px); }
  .lv__form-head { margin-bottom: 18px; }
  .lv__form-wrap { padding: 24px; }
  .lv__footer { margin-top: 14px; }
}
</style>
