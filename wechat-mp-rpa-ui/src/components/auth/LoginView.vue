<template>
  <div class="lv">
    <!-- 左侧品牌区 -->
    <div class="lv__hero">
      <!-- 背景装饰光球 -->
      <div class="lv__orb lv__orb--1" />
      <div class="lv__orb lv__orb--2" />
      <div class="lv__orb lv__orb--3" />

      <!-- 品牌内容 -->
      <div class="lv__hero-inner">
        <div class="lv__logo lv__anim lv__anim--0">
          <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
            <rect width="36" height="36" rx="10" fill="rgba(14,203,129,0.18)" />
            <path d="M9 18.5L15 24L27 12" stroke="var(--color-success)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span>Content Ops</span>
        </div>

        <div class="lv__hero-text lv__anim lv__anim--1">
          <h1>内容运营<br /><em>智能工作台</em></h1>
          <p>舆情监测 · SOP 管理 · 危机雷达<br />一站式公关运营解决方案</p>
        </div>

        <div class="lv__features lv__anim lv__anim--2">
          <div class="lv__feature">
            <span class="lv__feature-icon">📡</span>
            <div>
              <strong>实时舆情监测</strong>
              <span>24小时全网数据追踪</span>
            </div>
          </div>
          <div class="lv__feature">
            <span class="lv__feature-icon">⚡</span>
            <div>
              <strong>AI 智能助理</strong>
              <span>一键生成危机应对策略</span>
            </div>
          </div>
          <div class="lv__feature">
            <span class="lv__feature-icon">🎯</span>
            <div>
              <strong>SOP 任务看板</strong>
              <span>流程规范化与团队协作</span>
            </div>
          </div>
        </div>

        <div class="lv__badge lv__anim lv__anim--3">
          <span class="lv__dot" />
          系统运行正常
        </div>
      </div>
    </div>

    <!-- 右侧登录区 -->
    <div class="lv__panel">
      <div class="lv__form-wrap lv__anim lv__anim--panel">
        <!-- 头部 -->
        <div class="lv__form-head">
          <h2>欢迎回来</h2>
          <p>登录后继续使用内容运营工作台</p>
        </div>

        <!-- 场景选择器 -->
        <div class="lv__scene-group">
          <label class="lv__scene-label">选择板块</label>
          <div class="lv__scene-options">
            <button
              type="button"
              class="lv__scene-card"
              :class="{ 'lv__scene-card--active': selectedScene === 'investment' }"
              @click="selectedScene = 'investment'"
            >
              <span class="lv__scene-icon lv__scene-icon--gold">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z"/>
                </svg>
              </span>
              <span class="lv__scene-info">
                <strong>新媒体运营</strong>
                <span>内容创作 · 封面引擎 · 发布流水线</span>
              </span>
              <span class="lv__scene-check">
                <svg v-if="selectedScene === 'investment'" viewBox="0 0 16 16" fill="none">
                  <path d="M3 8l3.5 3.5L13 5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </span>
            </button>
            <button
              type="button"
              class="lv__scene-card"
              :class="{ 'lv__scene-card--active': selectedScene === 'operation' }"
              @click="selectedScene = 'operation'"
            >
              <span class="lv__scene-icon lv__scene-icon--green">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/>
                </svg>
              </span>
              <span class="lv__scene-info">
                <strong>舆情公关</strong>
                <span>危机雷达 · SOP 引擎 · 舆情监测</span>
              </span>
              <span class="lv__scene-check">
                <svg v-if="selectedScene === 'operation'" viewBox="0 0 16 16" fill="none">
                  <path d="M3 8l3.5 3.5L13 5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </span>
            </button>
          </div>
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
          </div>

          <!-- 错误提示 -->
          <Transition name="lv-err">
            <div v-if="errorMsg" class="lv__error">
              <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {{ errorMsg }}
            </div>
          </Transition>

          <!-- 登录按钮 -->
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

        <p class="lv__footer">Content Ops Studio · 内容运营与发布平台</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'

const STORAGE_KEY = 'xy_login_remember'
const SCENE_KEY = 'xy_login_scene'

const username = ref('')
const password = ref('')
const rememberMe = ref(false)
const showPwd = ref(false)
const loading = ref(false)
const errorMsg = ref('')
const selectedScene = ref('operation')

// 页面加载时读取记住的凭据和上次选择的场景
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
      body: JSON.stringify({ username: normalizedUsername, password: normalizedPassword }),
    })
    const data = await res.json()
    if (data.ok) {
      // 记住密码处理
      if (rememberMe.value) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ u: normalizedUsername, p: normalizedPassword }))
      } else {
        localStorage.removeItem(STORAGE_KEY)
      }
      // 保存场景偏好到 localStorage
      localStorage.setItem(SCENE_KEY, selectedScene.value)
      // 同步场景偏好到后端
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
  display: grid;
  grid-template-columns: 1fr 1fr;
  font-family: -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

/* ═══════════════════════════════════════════════════════
   入场动画系统
   左侧内容：从左下角滑入（slideInLeft）
   右侧卡片：从下淡入（fadeInUp）
   各元素按 delay 错落出现
══════════════════════════════════════════════════════ */
.lv__anim {
  opacity: 0;
  animation: slideInLeft 0.7s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.lv__anim--0 { animation-delay: 0.05s; }
.lv__anim--1 { animation-delay: 0.18s; }
.lv__anim--2 { animation-delay: 0.32s; }
.lv__anim--3 { animation-delay: 0.46s; }

/* 右侧卡片单独使用 fadeInUp */
.lv__anim--panel {
  animation-name: fadeInUp;
  animation-duration: 0.65s;
  animation-delay: 0.12s;
  animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
  animation-fill-mode: forwards;
}

@keyframes slideInLeft {
  from {
    opacity: 0;
    transform: translateX(-32px) translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateX(0) translateY(0);
  }
}

@keyframes fadeInUp {
  from {
    opacity: 0;
    transform: translateY(28px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

/* 错误信息出现动画 */
.lv-err-enter-active {
  animation: errShake 0.45s cubic-bezier(0.16, 1, 0.3, 1);
}
.lv-err-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.lv-err-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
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
  background: linear-gradient(140deg, #0a2e1e 0%, #0d3d28 40%, #0f4f33 100%);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 56px;
}

/* 光球装饰（本身也带缓慢漂浮动画） */
.lv__orb {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  animation: orbFloat 8s ease-in-out infinite;
}
.lv__orb--1 {
  top: -80px; left: -80px;
  width: 380px; height: 380px;
  background: radial-gradient(circle, rgba(14,203,129,0.22) 0%, transparent 65%);
  animation-delay: 0s;
}
.lv__orb--2 {
  bottom: -60px; right: -60px;
  width: 320px; height: 320px;
  background: radial-gradient(circle, rgba(10,174,109,0.18) 0%, transparent 65%);
  animation-delay: -3s;
}
.lv__orb--3 {
  top: 45%; left: 35%;
  width: 200px; height: 200px;
  background: radial-gradient(circle, var(--brand-glow) 0%, transparent 65%);
  animation-delay: -5.5s;
}
@keyframes orbFloat {
  0%, 100% { transform: translate(0, 0) scale(1); }
  33%  { transform: translate(12px, -18px) scale(1.04); }
  66%  { transform: translate(-8px, 10px) scale(0.97); }
}

.lv__hero-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 360px;
  display: flex;
  flex-direction: column;
  gap: 36px;
}

/* Logo 行 */
.lv__logo {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 17px;
  font-weight: 700;
  color: #fff;
  letter-spacing: -0.2px;
}

/* 主标题 */
.lv__hero-text h1 {
  font-size: 38px;
  font-weight: 800;
  color: #fff;
  margin: 0 0 14px;
  line-height: 1.25;
  letter-spacing: -0.8px;
}
.lv__hero-text h1 em {
  font-style: normal;
  color: var(--color-success);
}
.lv__hero-text p {
  font-size: 15px;
  color: rgba(255,255,255,0.55);
  line-height: 1.75;
  margin: 0;
}

/* 特性列表 */
.lv__features {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.lv__feature {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 13px 16px;
  border-radius: 14px;
  background: rgba(255,255,255,0.05);
  border: 1px solid rgba(255,255,255,0.08);
  backdrop-filter: blur(8px);
  transition: background 0.2s ease, border-color 0.2s ease;
}
.lv__feature:hover {
  background: rgba(255,255,255,0.08);
  border-color: rgba(14,203,129,0.2);
}
.lv__feature-icon {
  font-size: 19px;
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(14,203,129,0.12);
  border-radius: 10px;
}
.lv__feature div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.lv__feature strong {
  font-size: 14px;
  font-weight: 700;
  color: rgba(255,255,255,0.92);
}
.lv__feature span {
  font-size: 12px;
  color: rgba(255,255,255,0.45);
}

/* 状态徽章 */
.lv__badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: rgba(255,255,255,0.45);
}
.lv__dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--color-success);
  box-shadow: 0 0 8px rgba(14,203,129,0.7);
  animation: blink 2.2s ease-in-out infinite;
}
@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

/* ── 右侧登录区 ──────────────────────────────────────── */
.lv__panel {
  background: linear-gradient(160deg, #f0f5f1 0%, #e8f0ec 35%, #f2f6f4 70%, #eef3f0 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 40px;
  position: relative;
  overflow: hidden;
}

/* 右侧浅色装饰光 */
.lv__panel::before {
  content: '';
  position: absolute;
  top: -80px; right: -80px;
  width: 340px; height: 340px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(14,203,129,0.12) 0%, transparent 65%);
  pointer-events: none;
  animation: orbFloat 10s ease-in-out infinite;
  animation-delay: -2s;
}
.lv__panel::after {
  content: '';
  position: absolute;
  bottom: -60px; left: -60px;
  width: 280px; height: 280px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(14,203,129,0.08) 0%, transparent 65%);
  pointer-events: none;
  animation: orbFloat 12s ease-in-out infinite;
  animation-delay: -7s;
}

.lv__form-wrap {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 380px;
  background: rgba(255,255,255,0.82);
  border: 1px solid rgba(14,203,129,0.10);
  border-radius: 24px;
  padding: 36px 32px;
  box-shadow:
    0 2px 8px rgba(0,0,0,0.04),
    0 12px 40px rgba(0,0,0,0.06),
    0 0 80px rgba(14,203,129,0.06);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  transition: box-shadow 0.3s ease, border-color 0.3s ease;
}
.lv__form-wrap:hover {
  border-color: rgba(14,203,129,0.18);
  box-shadow:
    0 2px 8px rgba(0,0,0,0.04),
    0 16px 48px rgba(0,0,0,0.07),
    0 0 100px rgba(14,203,129,0.10);
}

/* 表单标题 */
.lv__form-head {
  margin-bottom: 20px;
  text-align: center;
}
.lv__form-head h2 {
  font-size: 24px;
  font-weight: 800;
  color: var(--text-primary);
  margin: 0 0 6px;
  letter-spacing: -0.3px;
}
.lv__form-head p {
  font-size: 14px;
  color: #848e9c;
  margin: 0;
}

/* ── 场景选择器 ──────────────────────────────────────── */
.lv__scene-group {
  margin-bottom: 20px;
}
.lv__scene-label {
  display: block;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-secondary);
  letter-spacing: 0.03em;
  margin-bottom: 8px;
}
.lv__scene-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.lv__scene-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1.5px solid rgba(0, 0, 0, 0.08);
  background: #f8fafb;
  cursor: pointer;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  text-align: left;
  font-family: inherit;
}
.lv__scene-card:hover {
  border-color: rgba(0, 0, 0, 0.15);
  background: #fff;
  transform: translateY(-1px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}
.lv__scene-card--active {
  border-color: var(--color-success);
  background: rgba(14, 203, 129, 0.06);
  box-shadow: 0 0 0 3px rgba(14, 203, 129, 0.1);
}
.lv__scene-card--active:hover {
  border-color: var(--color-success);
  background: rgba(14, 203, 129, 0.08);
}
.lv__scene-icon {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.lv__scene-icon--gold {
  background: rgba(240, 185, 11, 0.12);
  color: #c9a400;
}
.lv__scene-icon--green {
  background: rgba(14, 203, 129, 0.12);
  color: #0ab874;
}
.lv__scene-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.lv__scene-info strong {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
}
.lv__scene-info span {
  font-size: 12px;
  color: #848e9c;
}
.lv__scene-check {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1.5px solid rgba(0, 0, 0, 0.12);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all 0.2s ease;
}
.lv__scene-check svg {
  width: 12px;
  height: 12px;
  color: white;
}
.lv__scene-card--active .lv__scene-check {
  background: var(--color-success);
  border-color: var(--color-success);
  box-shadow: 0 0 8px rgba(14, 203, 129, 0.3);
}

/* 表单字段 */
.lv__form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.lv__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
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
  padding: 11px 12px 11px 38px;
  border: 1.5px solid rgba(0,0,0,0.10);
  border-radius: 12px;
  font-size: 15px;
  color: var(--text-primary);
  background: #f8fafb;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
  font-family: inherit;
}
.lv__input-wrap input::placeholder { color: #aab0bc; }
.lv__input-wrap input:focus {
  border-color: var(--color-success);
  background: #fff;
  box-shadow: 0 0 0 3px rgba(14,203,129,0.12);
}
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
  margin-top: -4px;
}
.lv__checkbox-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
}
/* 隐藏原生 checkbox */
.lv__checkbox-wrap input[type="checkbox"] {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
  pointer-events: none;
}
/* 自定义方框 */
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
/* 选中态 */
.lv__checkbox-wrap input[type="checkbox"]:checked ~ .lv__checkbox-box {
  background: var(--color-success);
  border-color: var(--color-success);
  box-shadow: 0 0 0 3px rgba(14,203,129,0.15);
}
.lv__checkbox-wrap input[type="checkbox"]:checked ~ .lv__checkbox-box svg {
  opacity: 1;
  transform: scale(1);
}
.lv__checkbox-wrap:hover .lv__checkbox-box {
  border-color: var(--color-success);
}
.lv__checkbox-label {
  font-size: 14px;
  color: var(--text-secondary);
  font-weight: 500;
}

/* 错误提示 */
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

/* 登录按钮 */
.lv__submit {
  width: 100%;
  padding: 13px;
  margin-top: 4px;
  border-radius: 12px;
  border: none;
  cursor: pointer;
  background: linear-gradient(135deg, var(--color-success) 0%, #0ab874 100%);
  color: #fff;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.08em;
  box-shadow: 0 3px 12px rgba(14,203,129,0.28);
  transition: all 0.2s ease;
  font-family: inherit;
  position: relative;
  overflow: hidden;
}
/* 光波涟漪 */
.lv__submit::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, rgba(255,255,255,0.18), transparent);
  transform: translateX(-100%);
  transition: transform 0s;
}
.lv__submit:hover:not(:disabled)::after {
  transform: translateX(100%);
  transition: transform 0.55s ease;
}
.lv__submit:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(14,203,129,0.36);
}
.lv__submit:active:not(:disabled) { transform: translateY(0); }
.lv__submit:disabled { opacity: 0.45; cursor: not-allowed; }
.lv__submit--loading { letter-spacing: 0; }
.lv__spin-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.lv__spinner {
  width: 16px;
  height: 16px;
  animation: spin 0.8s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }

/* 底部说明 */
.lv__footer {
  text-align: center;
  font-size: 12px;
  color: #b7bdc6;
  margin: 20px 0 0;
}

/* ── 响应式 ──────────────────────────────────────────── */
@media (max-width: 1023px) {
  .lv {
    grid-template-columns: 1fr;
  }
  .lv__hero {
    padding: 36px 24px;
    min-height: auto;
  }
  .lv__hero-text h1 { font-size: 30px; }
  .lv__features { display: none; }
  .lv__panel { padding: 32px 20px; }
  .lv__anim { animation-name: fadeInUp; }
}
@media (max-width: 767px) {
  .lv__hero { padding: 28px 20px; }
  .lv__form-wrap { padding: 24px 18px; }
  .lv__hero-text h1 { font-size: 26px; }
  .lv__hero-inner { gap: 20px; }
}
</style>
