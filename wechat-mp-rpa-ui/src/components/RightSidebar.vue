<template>
  <aside class="w-[380px] flex-shrink-0 flex flex-col gap-4">
    <!-- 封面引擎 -->
    <GlassCard class="!p-6" id="coverStudio">
      <p class="kicker">Gemini Cover</p>
      <h2 class="section-title mb-1">封面引擎</h2>
      <p class="section-copy mb-4">提示词、模型和封面预览统一放右侧，便于边看边调。</p>

      <!-- 通道切换 -->
      <div class="flex items-center justify-between mb-4">
        <div class="flex gap-1.5 p-1 rounded-xl" style="background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);">
          <button
            v-for="p in providers"
            :key="p.value"
            class="px-3 py-1.5 rounded-[10px] text-xs font-semibold transition-all duration-150"
            :class="store.settings.imageProvider === p.value
              ? 'bg-yellow-500/20 text-yellow-300 shadow-sm'
              : 'text-slate-500 hover:text-slate-300'"
            @click="setProvider(p.value)"
          >{{ p.label }}</button>
        </div>
        <span class="meta-pill">{{ store.providerLabel }}</span>
      </div>

      <!-- 封面预览 -->
      <div
        class="relative rounded-2xl overflow-hidden mb-4"
        style="background: linear-gradient(135deg, rgba(120,90,10,0.2) 0%, rgba(30,58,138,0.15) 100%); border: 1px solid rgba(255,255,255,0.08);"
        :style="{ aspectRatio: previewRatio }"
      >
        <img
          v-if="store.coverPreviewSrc"
          :src="store.coverPreviewSrc"
          class="w-full h-full object-cover"
          alt="封面预览"
        />
        <div v-else class="absolute inset-0 flex flex-col items-center justify-center text-center p-4">
          <div class="w-12 h-12 rounded-2xl flex items-center justify-center mb-3" style="background: rgba(240,185,11,0.1);">
            <svg class="w-6 h-6" style="color: rgba(240,185,11,0.5);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
          <p class="text-sm font-semibold text-slate-400">封面预览</p>
          <p class="text-xs mt-1" style="color: rgba(148,163,184,0.5);">生成后会自动回填到这里</p>
        </div>
      </div>

      <!-- 手动上传 -->
      <label class="mb-3 block">
        <span class="field-label">手动上传封面</span>
        <input type="file" accept="image/*" class="glass-input text-sm" @change="onCoverFile" />
      </label>

      <!-- Gemini 提示词 -->
      <label class="mb-4 block">
        <span class="field-label">Gemini 提示词</span>
        <textarea
          v-model="store.geminiPrompt"
          class="glass-input resize-none h-20 text-sm"
          placeholder="生成文章后会自动回填，也可以手工修改。"
        />
      </label>

      <!-- API 配置 -->
      <div v-if="store.settings.imageProvider === 'api'" class="p-4 rounded-xl mb-4 space-y-3" style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06);">
        <label>
          <span class="field-label">Gemini API Key</span>
          <input v-model="store.settings.geminiApiKey" type="password" class="glass-input" placeholder="输入可用的 Gemini API Key" @change="store.saveSettings()" />
        </label>
        <label>
          <span class="field-label">Gemini 模型</span>
          <input v-model="store.settings.geminiModel" type="text" class="glass-input" @change="store.saveSettings()" />
        </label>
        <label>
          <span class="field-label">画幅比例</span>
          <select v-model="store.settings.geminiAspectRatio" class="glass-input" @change="store.saveSettings()">
            <option value="9:16">9:16</option>
            <option value="3:4">3:4</option>
            <option value="1:1">1:1</option>
            <option value="16:9">16:9</option>
          </select>
        </label>
      </div>

      <!-- Web 模式会话状态 -->
      <div v-if="store.settings.imageProvider === 'web'" class="p-4 rounded-xl mb-4" style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06);">
        <StatusBadge
          label="Web 会话"
          :value="store.geminiWebSessionLabel"
          :sub="store.geminiWebSessionStatus"
          :status="store.geminiWebStatus === '已登录' ? 'ok' : 'idle'"
        />
      </div>

      <button class="btn-primary w-full" :disabled="genBusy" @click="generateCover">
        <span v-if="genBusy" class="flex items-center justify-center gap-2">
          <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          生成中…
        </span>
        <span v-else>Gemini 生成封面</span>
      </button>
    </GlassCard>

    <!-- 运行追踪 -->
    <GlassCard class="!p-6" id="opsStudio">
      <div class="flex items-center justify-between mb-4">
        <div>
          <p class="kicker">Operations</p>
          <h2 class="section-title text-base">运行追踪</h2>
        </div>
        <button class="btn-ghost-sm" @click="store.fetchHistory()">刷新</button>
      </div>

      <!-- 当前任务 -->
      <div class="grid grid-cols-2 gap-2 mb-4">
        <StatusBadge
          label="当前任务"
          :value="store.taskLabelText(store.activeTask)"
          :sub="store.activeTask?.message ?? '等待操作'"
          :status="store.isRunning ? 'running' : 'idle'"
          class="col-span-2"
        />
        <StatusBadge label="发布目录" value="见左侧状态面板" sub="登录态与会话会保存在这里" />
      </div>

      <!-- 进行中任务详情 -->
      <div
        v-if="store.activeTask"
        class="mb-4 p-3 rounded-xl"
        :class="store.isRunning
          ? 'bg-emerald-500/5'
          : 'bg-glass-subtle'"
        :style="{ border: store.isRunning ? '1px solid rgba(16,185,129,0.2)' : undefined }"
      >
        <div class="flex items-center gap-2 mb-1">
          <span :class="store.isRunning ? 'status-dot-running' : 'status-dot-idle'" />
          <span class="text-xs font-semibold text-white">{{ store.taskLabelText(store.activeTask) }}</span>
          <span class="meta-pill ml-auto text-[10px]">{{ store.taskStatusLabel(store.activeTask.status) }}</span>
        </div>
        <p class="text-xs" style="color: rgba(148,163,184,0.6);">{{ store.activeTask.message ?? '' }}</p>
      </div>

      <!-- 历史记录 -->
      <div>
        <div class="flex items-center justify-between mb-2">
          <p class="kicker mb-0">History</p>
          <p class="text-xs" style="color: rgba(148,163,184,0.5);">最近执行记录</p>
        </div>
        <div class="space-y-2 max-h-64 overflow-y-auto pr-1">
          <article
            v-for="run in store.history"
            :key="run.id"
            class="p-3 rounded-xl text-xs"
            style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06);"
          >
            <div class="flex items-start justify-between gap-2 mb-1">
              <div>
                <p class="capitalize" style="color: rgba(148,163,184,0.6);">{{ run.kind }}</p>
                <p class="font-semibold text-white">{{ run.title || run.theme || '-' }}</p>
              </div>
              <span
                class="px-2 py-0.5 rounded-full flex-shrink-0 font-semibold text-[10px]"
                :class="run.status === 'completed'
                  ? 'bg-emerald-500/10 text-emerald-400'
                  : 'bg-rose-500/10 text-rose-400'"
              >{{ run.status === 'completed' ? '成功' : '失败' }}</span>
            </div>
            <p style="color: rgba(148,163,184,0.5);">{{ formatTime(run.createdAt) }}</p>
            <p v-if="run.error" class="text-rose-400 mt-0.5 line-clamp-1">{{ run.error }}</p>
            <a v-if="run.screenshotPath" :href="run.screenshotPath" target="_blank" rel="noreferrer"
               class="text-yellow-400 mt-0.5 inline-block hover:underline">查看截图</a>
          </article>
          <p v-if="!store.history.length" class="text-xs text-center py-6" style="color: rgba(148,163,184,0.4);">暂无记录</p>
        </div>
      </div>
    </GlassCard>
  </aside>
</template>

<script setup>
import { ref, computed } from 'vue'
import GlassCard from './GlassCard.vue'
import StatusBadge from './StatusBadge.vue'
import { useAppStore } from '../stores/app.js'

const store = useAppStore()
const genBusy = ref(false)
const generatedCoverPath = ref('')

const providers = [
  { value: 'web', label: 'Web 会员' },
  { value: 'api', label: 'API 接口' },
]

const previewRatio = computed(() => {
  const map = { '9:16': '9/16', '3:4': '3/4', '1:1': '1/1', '16:9': '16/9' }
  return map[store.settings.geminiAspectRatio] ?? '9/16'
})

function setProvider(val) {
  store.settings.imageProvider = val
  store.saveSettings()
}

function onCoverFile(e) {
  const file = e.target.files?.[0]
  if (!file) return
  if (store.coverObjectUrl) URL.revokeObjectURL(store.coverObjectUrl)
  store.coverObjectUrl = URL.createObjectURL(file)
  store.coverPreviewSrc = store.coverObjectUrl
}

async function generateCover() {
  genBusy.value = true
  try {
    const body = {
      prompt: store.geminiPrompt,
      imageProvider: store.settings.imageProvider,
      geminiApiKey: store.settings.geminiApiKey,
      geminiModel: store.settings.geminiModel,
      geminiAspectRatio: store.settings.geminiAspectRatio,
    }
    const res = await fetch('/api/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    if (data.ok && data.path) {
      generatedCoverPath.value = data.path
      store.coverPreviewSrc = data.path
    }
  } finally {
    genBusy.value = false
  }
}

function formatTime(ts) {
  if (!ts) return '-'
  try {
    return new Date(ts).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch { return ts }
}
</script>
