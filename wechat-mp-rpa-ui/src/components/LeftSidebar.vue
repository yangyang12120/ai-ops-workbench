<template>
  <aside class="w-[300px] flex-shrink-0 flex flex-col gap-4">
    <!-- 品牌 + 导航 -->
    <GlassCard class="!p-6">
      <div class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 mb-3"
           style="background: rgba(240,185,11,0.1); border: 1px solid rgba(240,185,11,0.2);">
        <span class="w-1.5 h-1.5 rounded-full bg-yellow-400" />
        <span class="text-[10px] font-bold tracking-[0.08em] uppercase" style="color: #F0B90B;">Content Ops Studio</span>
      </div>
      <h1 class="text-lg font-semibold text-white leading-snug mb-1" style="letter-spacing:-0.02em;">
        内容运营工作台
      </h1>
      <p class="text-xs leading-relaxed mb-4" style="color: rgba(148,163,184,0.7);">
        选题、舆情、公关、素材、封面与发布流程放到一个统一清晰的工作台里。
      </p>

      <nav class="space-y-0.5">
        <a
          v-for="item in navItems"
          :key="item.href"
          :href="item.href"
          class="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-all duration-150 group"
          style="color: #94a3b8;"
          @mouseenter="$event.target.style.color='#e2e8f0'"
          @mouseleave="$event.target.style.color='#94a3b8'"
        >
          <span class="w-1.5 h-1.5 rounded-full transition-colors duration-150"
                style="background: rgba(240,185,11,0.3);"
                :style="{ background: $event.target?.matches(':hover') ? '#F0B90B' : 'rgba(240,185,11,0.3)' }" />
          {{ item.label }}
        </a>
      </nav>

      <button
        @click="logout"
        class="mt-4 w-full text-xs rounded-xl py-2 transition-all duration-200"
        style="color: #64748b; border: 1px solid rgba(255,255,255,0.08);"
        onmouseenter="this.style.background='rgba(255,255,255,0.04)'; this.style.borderColor='rgba(255,255,255,0.15)'; this.style.color='#94a3b8';"
        onmouseleave="this.style.background='transparent'; this.style.borderColor='rgba(255,255,255,0.08)'; this.style.color='#64748b';"
      >
        退出登录
      </button>
    </GlassCard>

    <!-- 插图卡片 -->
    <GlassCard class="!p-5 overflow-hidden">
      <div class="mb-3 rounded-2xl overflow-hidden" style="background: linear-gradient(135deg, rgba(120,90,10,0.3) 0%, rgba(30,58,138,0.2) 100%);">
        <svg viewBox="0 0 280 200" class="w-full" role="img">
          <defs>
            <linearGradient id="pg2" x1="0%" x2="100%" y1="0%" y2="100%">
              <stop offset="0%" stop-color="#F0B90B" />
              <stop offset="100%" stop-color="#fcd535" />
            </linearGradient>
            <linearGradient id="sg2" x1="0%" x2="100%" y1="0%" y2="100%">
              <stop offset="0%" stop-color="#60a5fa" />
              <stop offset="100%" stop-color="#F0B90B" />
            </linearGradient>
          </defs>
          <circle cx="226" cy="52" r="20" fill="url(#sg2)" opacity="0.6" />
          <circle cx="68" cy="64" r="8" fill="rgba(255,255,255,0.15)" />
          <circle cx="94" cy="52" r="5" fill="rgba(255,255,255,0.1)" />
          <path d="M55 147c0-16 13-29 29-29h35c7-18 24-31 44-31 24 0 44 18 47 41h7c17 0 30 13 30 29s-13 29-30 29H84c-16 0-29-13-29-29z" fill="rgba(255,255,255,0.08)" />
          <circle cx="126" cy="100" r="22" fill="rgba(240,185,11,0.3)" />
          <rect x="102" y="124" width="49" height="30" rx="14" fill="url(#pg2)" opacity="0.6" />
          <rect x="115" y="132" width="11" height="38" rx="5" fill="rgba(255,255,255,0.15)" />
          <rect x="131" y="132" width="11" height="32" rx="5" fill="rgba(255,255,255,0.15)" />
          <circle cx="120" cy="97" r="3" fill="#fbbf24" opacity="0.8" />
          <circle cx="133" cy="97" r="3" fill="#fbbf24" opacity="0.8" />
        </svg>
      </div>
      <p class="kicker">Soft Workflow</p>
      <h2 class="text-sm font-semibold text-white leading-snug" style="letter-spacing:-0.02em;">像轻量编辑台，而不是堆满表单的后台。</h2>
      <p class="text-xs mt-1 leading-relaxed" style="color: rgba(148,163,184,0.6);">左边做导航和状态，中间处理主题与正文，右边专注封面和运行反馈。</p>
    </GlassCard>

    <!-- 系统状态 -->
    <GlassCard class="!p-5">
      <div class="flex items-center justify-between mb-4">
        <div>
          <p class="kicker">Runtime</p>
          <h2 class="section-title text-base">系统状态</h2>
        </div>
        <span
          class="meta-pill"
          :class="store.isRunning ? '!bg-emerald-500/10 !text-emerald-400 !border-emerald-500/20' : ''"
        >
          {{ store.isRunning ? '运行中' : '空闲' }}
        </span>
      </div>

      <div class="grid grid-cols-2 gap-2 mb-4">
        <StatusBadge
          label="当前任务"
          :value="store.taskLabelText(store.activeTask)"
          :sub="store.activeTask?.message ?? '等待操作'"
          :status="store.isRunning ? 'running' : 'idle'"
        />
        <StatusBadge
          label="浏览器通道"
          :value="store.browserChannel"
          sub="用于公众号与 Gemini Web"
          :status="store.browserChannel !== '-' ? 'ok' : 'idle'"
        />
        <StatusBadge
          label="公众号会话"
          :value="store.sessionStatus"
          :status="store.sessionStatus === '已就绪' ? 'ok' : 'idle'"
        />
        <StatusBadge
          label="文字模型"
          :value="store.openaiStatus"
          :sub="store.openaiModelBadge"
          :status="store.openaiStatus === '已配置' ? 'ok' : 'idle'"
        />
        <StatusBadge
          label="Gemini API"
          :value="store.geminiStatus"
          sub="图片接口模式"
          :status="store.geminiStatus === '已配置' ? 'ok' : 'idle'"
        />
        <StatusBadge
          label="Gemini Web"
          :value="store.geminiWebStatus"
          sub="会员网页登录态"
          :status="store.geminiWebStatus === '已登录' ? 'ok' : 'idle'"
        />
      </div>

      <div class="flex gap-2">
        <button class="btn-ghost flex-1 text-sm py-2" :disabled="loginLoading" @click="doLogin">
          {{ loginLoading ? '连接中…' : '公众号登录' }}
        </button>
        <button class="btn-primary flex-1 text-sm py-2" :disabled="geminiLoginLoading" @click="doGeminiLogin">
          {{ geminiLoginLoading ? '连接中…' : 'Gemini 预登录' }}
        </button>
      </div>

      <div class="mt-3 p-3 rounded-xl text-xs" style="background: rgba(240,185,11,0.06); border: 1px solid rgba(240,185,11,0.1); color: rgba(148,163,184,0.8);">
        <strong class="text-white">会话准备</strong>
        <p class="mt-0.5">{{ store.providerLabel }}</p>
      </div>
    </GlassCard>
  </aside>
</template>

<script setup>
import { ref } from 'vue'
import GlassCard from './GlassCard.vue'
import StatusBadge from './StatusBadge.vue'
import { useAppStore } from '../stores/app.js'
import { tokenStorage } from '../services/http.js'

const store = useAppStore()

const navItems = [
  { href: '#composeStudio', label: '选题策划' },
  { href: '#templateSection', label: '模板库' },
  { href: '#batchSection', label: '批量队列' },
  { href: '#publishStudio', label: '排版发布' },
  { href: '#coverStudio', label: 'Gemini 封面' },
  { href: '#opsStudio', label: '运行追踪' },
]

const loginLoading = ref(false)
const geminiLoginLoading = ref(false)

async function doLogin() {
  loginLoading.value = true
  try { await fetch('/api/wechat-login', { method: 'POST' }) }
  finally { loginLoading.value = false }
}

async function doGeminiLogin() {
  geminiLoginLoading.value = true
  try { await fetch('/api/gemini-web-login', { method: 'POST' }) }
  finally { geminiLoginLoading.value = false }
}

async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
  tokenStorage.clear()
  window.dispatchEvent(new CustomEvent('app:force-login'))
}
</script>
