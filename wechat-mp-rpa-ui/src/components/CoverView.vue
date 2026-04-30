<script setup>
/**
 * CoverView.vue
 * 封面引擎 — 独立页面
 */
import { ref, computed } from 'vue'
import GlassCard from './ui/GlassCard.vue'
import StatusBadge from './ui/StatusBadge.vue'
import { useAppStore } from '../stores/app.js'

const store = useAppStore()
const genBusy = ref(false)

const providers = [
  { value: 'web', label: 'Web 会员' },
  { value: 'api', label: 'API 接口' },
]

const previewRatio = computed(() => {
  const map = { '9:16': '9/16', '3:4': '3/4', '1:1': '1/1', '16:9': '16/9' }
  return map[store.settings.geminiAspectRatio] ?? '9/16'
})

function setProvider(val) { store.settings.imageProvider = val; store.saveSettings() }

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
    const body = { prompt: store.geminiPrompt, imageProvider: store.settings.imageProvider, geminiApiKey: store.settings.geminiApiKey, geminiModel: store.settings.geminiModel, geminiAspectRatio: store.settings.geminiAspectRatio }
    const res = await fetch('/api/generate-image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await res.json()
    if (data.ok && data.path) { store.coverPreviewSrc = data.path }
  } finally { genBusy.value = false }
}
</script>

<template>
  <div class="cover-view anim-fade-up">
    <div class="cover-view__grid anim-stagger">
      <!-- 封面预览 -->
      <GlassCard class="!p-6 hover-lift card-accent-top">
        <p class="kicker">Preview</p>
        <h2 class="section-title mb-4">封面预览</h2>

        <div class="relative rounded-2xl overflow-hidden mb-4" style="background: linear-gradient(135deg, rgba(120,90,10,0.2) 0%, rgba(30,58,138,0.15) 100%); border: 1px solid rgba(255,255,255,0.08);" :style="{ aspectRatio: previewRatio }">
          <Transition name="fade-scale" mode="out-in">
          <img v-if="store.coverPreviewSrc" :src="store.coverPreviewSrc" class="w-full h-full object-cover" alt="封面预览" key="image" />
          <div v-else class="absolute inset-0 flex flex-col items-center justify-center text-center p-4" key="placeholder">
            <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: var(--brand-glow);">
              <svg class="w-5 h-5 brand-dim" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
            </div>
            <p class="text-xs font-medium text-secondary">封面预览</p>
          </div>
          </Transition>
        </div>

        <label class="mb-3 block">
          <span class="field-label">手动上传封面</span>
          <input type="file" accept="image/*" class="glass-input text-xs" @change="onCoverFile" />
        </label>
      </GlassCard>

      <!-- 配置面板 -->
      <div class="flex flex-col gap-4">
        <!-- 提示词 -->
        <GlassCard class="!p-6 hover-lift card-accent-top card-accent-info">
          <p class="kicker">Gemini Prompt</p>
          <h2 class="section-title mb-1">提示词</h2>
          <p class="section-copy mb-3">生成文章后自动回填，也可手动编辑。</p>
          <textarea v-model="store.geminiPrompt" class="glass-input resize-none h-32 text-xs" placeholder="生成文章后自动回填" />
        </GlassCard>

        <!-- 通道切换 -->
        <GlassCard class="!p-6 hover-lift">
          <p class="kicker">Provider</p>
          <h2 class="section-title mb-3">图片通道</h2>

          <div class="flex items-center justify-between mb-4">
            <div class="flex gap-1.5 p-1 rounded-xl glass-inset">
              <button v-for="p in providers" :key="p.value" class="px-3 py-1 rounded-lg text-xs font-semibold transition-all duration-150"
                :class="store.settings.imageProvider === p.value ? 'bg-yellow-500/20 text-yellow-300' : 'text-slate-500 hover:text-slate-300'"
                @click="setProvider(p.value)">{{ p.label }}</button>
            </div>
          </div>

          <!-- API 配置 -->
          <div v-if="store.settings.imageProvider === 'api'" class="glass-inset p-3 rounded-xl mb-3 space-y-2">
            <label>
              <span class="field-label">Gemini API Key</span>
              <input v-model="store.settings.geminiApiKey" type="password" class="glass-input" placeholder="Gemini API Key" @change="store.saveSettings()" />
            </label>
            <label>
              <span class="field-label">模型</span>
              <input v-model="store.settings.geminiModel" type="text" class="glass-input" @change="store.saveSettings()" />
            </label>
            <label>
              <span class="field-label">画幅</span>
              <select v-model="store.settings.geminiAspectRatio" class="glass-input" @change="store.saveSettings()">
                <option value="9:16">9:16</option><option value="3:4">3:4</option><option value="1:1">1:1</option><option value="16:9">16:9</option>
              </select>
            </label>
          </div>

          <!-- Web 状态 -->
          <div v-if="store.settings.imageProvider === 'web'" class="glass-inset p-3 rounded-xl mb-3">
            <StatusBadge label="Web 会话" :value="store.geminiWebSessionLabel" :sub="store.geminiWebSessionStatus" :status="store.geminiWebStatus === '已登录' ? 'ok' : 'idle'" />
          </div>
        </GlassCard>

        <!-- 生成按钮 -->
        <button class="btn-primary w-full text-sm py-3" :disabled="genBusy" @click="generateCover">
          <span v-if="genBusy" class="flex items-center justify-center gap-2">
            <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
            生成中…
          </span>
          <span v-else>Gemini 生成封面</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cover-view__grid {
  display: grid;
  grid-template-columns: 1fr 400px;
  gap: 16px;
  align-items: start;
}

/* ── 平板端 (768-1023px) ── */
@media (max-width: 1023px) {
  .cover-view__grid {
    grid-template-columns: 1fr 320px;
  }
}

/* ── 移动端 (<768px) ── */
@media (max-width: 767px) {
  .cover-view__grid {
    grid-template-columns: 1fr;
    gap: 12px;
  }
}
</style>
