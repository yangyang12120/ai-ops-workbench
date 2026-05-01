<script setup>
/**
 * FeishuWebhookPanel.vue
 * 飞书 Webhook 配置面板 — 显示 Webhook URL + 加密配置 + SSE 实时事件
 *
 * 后端接口:
 *   GET  /api/feishu/webhook/config  → { publicUrl, validationMode, encryptKeyConfigured, verificationTokenConfigured }
 *   GET  /api/feishu/sse             → SSE 事件流
 */
import { ref, onMounted, onUnmounted } from 'vue'
import GlassCard from '../ui/GlassCard.vue'

const config = ref(null)
const loading = ref(false)
const copied = ref(false)
const events = ref([])
const sseConnected = ref(false)
let eventSource = null

async function fetchConfig() {
  loading.value = true
  try {
    const res = await fetch('/api/feishu/webhook/config')
    const data = await res.json()
    if (data.ok) config.value = data.data
  } catch { /* ignore */ }
  finally { loading.value = false }
}

function copyUrl() {
  if (!config.value?.publicUrl) return
  navigator.clipboard.writeText(config.value.publicUrl).then(() => {
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  }).catch(() => {})
}

function connectSSE() {
  if (eventSource) eventSource.close()
  eventSource = new EventSource('/api/feishu/sse')
  sseConnected.value = true

  eventSource.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data)
      events.value.unshift({
        id: Date.now(),
        time: new Date().toLocaleTimeString('zh-CN'),
        type: data.type || 'event',
        detail: data.message || data.title || JSON.stringify(data).slice(0, 120),
      })
      if (events.value.length > 50) events.value = events.value.slice(0, 50)
    } catch {
      events.value.unshift({ id: Date.now(), time: new Date().toLocaleTimeString('zh-CN'), type: 'raw', detail: e.data })
    }
  }

  eventSource.onerror = () => {
    sseConnected.value = false
    setTimeout(connectSSE, 5000)
  }
}

onMounted(() => {
  fetchConfig()
  connectSSE()
})

onUnmounted(() => {
  if (eventSource) {
    eventSource.close()
    eventSource = null
  }
})
</script>

<template>
  <GlassCard class="!p-6 card-accent-top card-accent-info">
    <div class="mb-4">
      <p class="kicker">Feishu Webhook</p>
      <h2 class="section-title">飞书 Webhook 配置</h2>
      <p class="section-copy mt-1">查看 Webhook 配置状态和实时同步事件。</p>
    </div>

    <!-- 加载中 -->
    <div v-if="loading" class="text-center py-6">
      <svg class="w-6 h-6 animate-spin mx-auto" style="color: var(--brand);" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
      </svg>
    </div>

    <!-- 配置面板 -->
    <div v-else-if="config" class="space-y-4">
      <!-- Webhook URL -->
      <div class="whp-url-box">
        <div class="whp-url-label">Webhook URL</div>
        <div class="whp-url-row">
          <code class="whp-url-text">{{ config.publicUrl || '未配置' }}</code>
          <button class="whp-copy-btn" @click="copyUrl" :class="{ 'whp-copy-btn--copied': copied }">
            <svg v-if="!copied" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
            <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
            {{ copied ? '已复制' : '复制' }}
          </button>
        </div>
      </div>

      <!-- 配置状态 -->
      <div class="grid grid-cols-2 gap-3">
        <div class="whp-status-item">
          <span class="whp-status-dot" :class="config.encryptKeyConfigured ? 'whp-status-dot--ok' : 'whp-status-dot--warn'" />
          <span class="text-xs text-secondary">加密密钥</span>
          <span class="text-xs font-semibold ml-auto" :class="config.encryptKeyConfigured ? 'text-green-400' : 'text-amber-400'">
            {{ config.encryptKeyConfigured ? '已配置' : '未配置' }}
          </span>
        </div>
        <div class="whp-status-item">
          <span class="whp-status-dot" :class="config.verificationTokenConfigured ? 'whp-status-dot--ok' : 'whp-status-dot--warn'" />
          <span class="text-xs text-secondary">验证令牌</span>
          <span class="text-xs font-semibold ml-auto" :class="config.verificationTokenConfigured ? 'text-green-400' : 'text-amber-400'">
            {{ config.verificationTokenConfigured ? '已配置' : '未配置' }}
          </span>
        </div>
        <div class="whp-status-item">
          <span class="whp-status-dot" :class="sseConnected ? 'whp-status-dot--ok' : 'whp-status-dot--error'" />
          <span class="text-xs text-secondary">SSE 连接</span>
          <span class="text-xs font-semibold ml-auto" :class="sseConnected ? 'text-green-400' : 'text-red-400'">
            {{ sseConnected ? '已连接' : '断开' }}
          </span>
        </div>
        <div class="whp-status-item">
          <span class="text-xs text-secondary">验证模式</span>
          <span class="text-xs font-semibold ml-auto text-primary">{{ config.validationMode || 'standard' }}</span>
        </div>
      </div>

      <!-- SSE 实时事件 -->
      <div>
        <div class="flex items-center justify-between mb-2">
          <p class="text-xs font-semibold text-secondary">实时事件</p>
          <span class="meta-pill">{{ events.length }}</span>
        </div>
        <div class="glass-inset p-0 max-h-[240px] overflow-y-auto">
          <div v-if="!events.length" class="text-center py-6 text-xs text-tertiary">等待事件…</div>
          <div
            v-for="evt in events"
            :key="evt.id"
            class="whp-event-row"
          >
            <span class="whp-event-time">{{ evt.time }}</span>
            <span class="whp-event-type">{{ evt.type }}</span>
            <span class="whp-event-detail truncate">{{ evt.detail }}</span>
          </div>
        </div>
      </div>
    </div>
  </GlassCard>
</template>

<style scoped>
.whp-url-box {
  background: var(--brand-dim);
  border: 1px solid var(--brand-border);
  border-radius: 12px;
  padding: 12px 16px;
}
.whp-url-label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-tertiary);
  margin-bottom: 6px;
}
.whp-url-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.whp-url-text {
  flex: 1;
  font-size: 13px;
  font-family: var(--font-mono);
  color: var(--text-primary);
  word-break: break-all;
  background: none;
}
.whp-copy-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  background: rgba(255,255,255,0.06);
  border: 1px solid var(--border-subtle);
  cursor: pointer;
  transition: all 0.15s ease;
  flex-shrink: 0;
}
.whp-copy-btn:hover { color: var(--text-primary); background: rgba(255,255,255,0.1); }
.whp-copy-btn--copied { color: var(--color-success); border-color: var(--border-success); }

.whp-status-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 10px;
  background: rgba(255,255,255,0.03);
  border: 1px solid var(--border-subtle);
}
.whp-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.whp-status-dot--ok { background: var(--color-success); box-shadow: 0 0 6px rgba(14,203,129,0.5); }
.whp-status-dot--warn { background: var(--color-warning); box-shadow: 0 0 6px rgba(240,185,11,0.4); }
.whp-status-dot--error { background: var(--color-danger); box-shadow: 0 0 6px rgba(246,70,93,0.4); }

.whp-event-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--border-subtle);
  font-size: 12px;
}
.whp-event-row:last-child { border-bottom: none; }
.whp-event-time { color: var(--text-tertiary); flex-shrink: 0; width: 70px; }
.whp-event-type {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--brand-dim);
  color: var(--brand);
  font-weight: 600;
  font-size: 11px;
  flex-shrink: 0;
}
.whp-event-detail { color: var(--text-secondary); min-width: 0; }
</style>
