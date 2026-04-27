<template>
  <section class="flex-1 min-w-0 flex flex-col gap-4">
    <!-- Hero -->
    <GlassCard class="!p-7">
      <p class="kicker">Editorial Flow</p>
      <h2 class="text-xl font-semibold text-white leading-snug mb-2" style="letter-spacing:-0.02em;">
        从一个主题出发，自动产出标题、正文、提示词和封面。
      </h2>
      <p class="text-sm leading-relaxed mb-5" style="color: rgba(148,163,184,0.7);">
        工作流按"策划 → 生成 → 校对 → 发布"排开，减少来回找输入框的负担，适合高频发文和批量选题。
      </p>
      <div class="grid grid-cols-3 gap-3">
        <div v-for="r in ribbonCards" :key="r.label" class="p-3 rounded-xl"
             style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06);">
          <p class="text-xs mb-0.5" style="color: rgba(148,163,184,0.5);">{{ r.label }}</p>
          <p class="text-sm font-semibold text-white truncate">{{ r.value }}</p>
        </div>
      </div>
    </GlassCard>

    <!-- 选题策划台 -->
    <GlassCard class="!p-7" id="composeStudio">
      <p class="kicker">Compose</p>
      <h2 class="section-title mb-1">选题策划台</h2>
      <p class="section-copy mb-5">先定义主题，再把受众、语气、角度和文本接口一起固定下来。</p>

      <form @submit.prevent="doCompose" class="space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <label class="col-span-2">
            <span class="field-label">主题</span>
            <input v-model="store.composeForm.theme" type="text" class="glass-input" placeholder="例如：今日期货市场为什么不是全面转空" />
          </label>
          <label>
            <span class="field-label">受众</span>
            <input v-model="store.composeForm.audience" type="text" class="glass-input" placeholder="例如：短视频财经用户" />
          </label>
          <label>
            <span class="field-label">语气</span>
            <input v-model="store.composeForm.tone" type="text" class="glass-input" placeholder="例如：清晰、专业、有判断力" />
          </label>
          <label>
            <span class="field-label">篇幅</span>
            <input v-model="store.composeForm.length" type="text" class="glass-input" placeholder="例如：1200 字以内" />
          </label>
          <label>
            <span class="field-label">切入角度</span>
            <input v-model="store.composeForm.angle" type="text" class="glass-input" placeholder="例如：盘面逻辑拆解" />
          </label>
          <label class="col-span-2">
            <span class="field-label">补充备注</span>
            <textarea v-model="store.composeForm.notes" class="glass-input resize-none h-16" placeholder="补充希望强调的数据、风险提示、风格禁忌等。" />
          </label>
        </div>

        <!-- 自动生成封面开关 -->
        <label class="inline-flex items-center gap-2.5 cursor-pointer select-none group">
          <div
            class="relative w-9 h-5 rounded-full transition-colors duration-200"
            :class="store.composeForm.autoGenerateCover ? 'bg-yellow-500' : 'bg-slate-700'"
            @click="store.composeForm.autoGenerateCover = !store.composeForm.autoGenerateCover"
          >
            <div
              class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200"
              :class="store.composeForm.autoGenerateCover ? 'translate-x-4' : 'translate-x-0.5'"
            />
          </div>
          <span class="text-sm" style="color: rgba(148,163,184,0.8);">生成文章时同步生成封面</span>
        </label>

        <!-- API 配置 -->
        <div class="grid grid-cols-3 gap-3 pt-3" style="border-top: 1px solid rgba(255,255,255,0.06);">
          <label>
            <span class="field-label">文字接口地址</span>
            <input v-model="store.settings.openaiBaseUrl" type="text" class="glass-input" @change="store.saveSettings()" />
          </label>
          <label>
            <span class="field-label">文字接口 Key</span>
            <input v-model="store.settings.openaiApiKey" type="password" class="glass-input" placeholder="输入可用的文本模型 Key" @change="store.saveSettings()" />
          </label>
          <label>
            <span class="field-label">文字模型</span>
            <input v-model="store.settings.openaiModel" type="text" class="glass-input" @change="store.saveSettings()" />
          </label>
        </div>

        <div class="flex justify-end">
          <button type="submit" class="btn-primary px-6" :disabled="composeBusy">
            <span v-if="composeBusy" class="flex items-center gap-2">
              <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              生成中…
            </span>
            <span v-else>生成当前主题</span>
          </button>
        </div>
      </form>
    </GlassCard>

    <!-- 模板库 + 生成摘要 -->
    <div class="grid grid-cols-2 gap-4">
      <!-- 模板库 -->
      <GlassCard class="!p-5" id="templateSection">
        <div class="flex items-center justify-between mb-4">
          <div>
            <p class="kicker">Templates</p>
            <h2 class="section-title text-base">选题模板库</h2>
          </div>
          <span class="meta-pill">{{ store.templates.length ? `${store.templates.length} 个` : '加载中' }}</span>
        </div>
        <div class="space-y-2 max-h-72 overflow-y-auto pr-1">
          <article
            v-for="tpl in store.templates"
            :key="tpl.id"
            class="p-3 rounded-xl transition-all duration-150 cursor-pointer"
            :class="store.activeTemplateId === tpl.id
              ? '!bg-yellow-500/10'
              : 'hover:bg-white/[0.04]'"
            :style="{
              background: store.activeTemplateId === tpl.id ? 'rgba(240,185,11,0.1)' : 'rgba(255,255,255,0.02)',
              border: store.activeTemplateId === tpl.id
                ? '1px solid rgba(240,185,11,0.25)'
                : '1px solid rgba(255,255,255,0.06)',
            }"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <h3 class="text-sm font-semibold text-white truncate">{{ tpl.name }}</h3>
                <p class="text-xs leading-relaxed mt-0.5 line-clamp-2" style="color: rgba(148,163,184,0.6);">{{ tpl.summary }}</p>
              </div>
              <button class="btn-ghost-sm flex-shrink-0" @click="applyTemplate(tpl)">套用</button>
            </div>
            <div class="flex gap-1.5 mt-2 flex-wrap">
              <span v-for="tag in [tpl.tone, tpl.audience, tpl.length].filter(Boolean)" :key="tag"
                class="text-[10px] rounded-full px-2 py-0.5"
                style="background: rgba(240,185,11,0.1); color: #F0B90B; border: 1px solid rgba(240,185,11,0.15);">
                {{ tag }}
              </span>
            </div>
          </article>
          <p v-if="!store.templates.length" class="text-xs text-center py-6" style="color: rgba(148,163,184,0.4);">暂无模板</p>
        </div>
      </GlassCard>

      <!-- 生成结果摘要 -->
      <GlassCard class="!p-5">
        <p class="kicker">Package</p>
        <h2 class="section-title text-base mb-4">生成结果摘要</h2>
        <div class="grid grid-cols-2 gap-2 mb-4">
          <div class="p-3 rounded-xl" style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06);">
            <p class="text-xs mb-1" style="color: rgba(148,163,184,0.5);">主题</p>
            <p class="text-sm font-semibold text-white truncate">{{ store.packageResult.theme || '未记录' }}</p>
          </div>
          <div class="p-3 rounded-xl" style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06);">
            <p class="text-xs mb-1" style="color: rgba(148,163,184,0.5);">模型</p>
            <p class="text-sm font-semibold text-white truncate">{{ store.packageResult.model || '-' }}</p>
          </div>
        </div>
        <div>
          <p class="text-xs mb-2" style="color: rgba(148,163,184,0.5);">关键词</p>
          <div class="flex flex-wrap gap-1.5">
            <span
              v-for="kw in store.packageResult.keywords"
              :key="kw"
              class="text-xs rounded-full px-2.5 py-0.5"
              style="background: rgba(240,185,11,0.1); color: #F0B90B; border: 1px solid rgba(240,185,11,0.15);"
            >{{ kw }}</span>
            <span v-if="!store.packageResult.keywords.length" class="text-xs" style="color: rgba(148,163,184,0.4);">-</span>
          </div>
        </div>
      </GlassCard>
    </div>

    <!-- 批量队列 -->
    <GlassCard class="!p-7" id="batchSection">
      <p class="kicker">Batch Queue</p>
      <h2 class="section-title mb-1">多主题批量生成队列</h2>
      <p class="section-copy mb-5">每行一个主题，入队时会冻结当前模板和模型配置，按顺序执行。</p>

      <div class="grid grid-cols-2 gap-5">
        <div class="space-y-3">
          <label>
            <span class="field-label">批量主题</span>
            <textarea
              v-model="batchThemesText"
              class="glass-input resize-none h-28"
              placeholder="每行输入一个主题"
            />
          </label>
          <div class="flex gap-2 flex-wrap">
            <button class="btn-secondary text-sm" @click="enqueueBatch">加入队列</button>
            <button class="btn-primary text-sm" :disabled="store.batchRunning" @click="runBatch">
              {{ store.batchRunning ? '运行中…' : '开始队列' }}
            </button>
            <button class="btn-ghost text-sm" @click="stopBatch">停止</button>
            <button class="btn-ghost text-sm" @click="clearBatch">清空</button>
          </div>
        </div>

        <div>
          <div class="grid grid-cols-3 gap-2 mb-3">
            <div v-for="s in batchStats" :key="s.label" class="p-2 rounded-xl text-center"
                 style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06);">
              <p class="text-xs" style="color: rgba(148,163,184,0.5);">{{ s.label }}</p>
              <p class="text-lg font-bold text-white">{{ s.value }}</p>
            </div>
          </div>
          <div class="flex items-center gap-2 mb-2">
            <span class="meta-pill"
                  :class="store.batchRunning ? '!bg-emerald-500/10 !text-emerald-400 !border-emerald-500/20' : ''">
              {{ store.batchRunning ? '队列运行中' : '队列空闲' }}
            </span>
          </div>
          <div class="space-y-1.5 max-h-36 overflow-y-auto pr-1">
            <article
              v-for="item in store.batchQueue"
              :key="item.id"
              class="p-2.5 rounded-xl text-xs"
              style="background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.06);"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-medium text-white truncate">{{ item.theme }}</span>
                <span
                  class="px-2 py-0.5 rounded-full text-[10px] font-semibold flex-shrink-0"
                  :class="{
                    'bg-yellow-500/10 text-yellow-300': item.status === 'pending',
                    'bg-emerald-500/10 text-emerald-400': item.status === 'done',
                    'bg-rose-500/10 text-rose-400': item.status === 'failed',
                    'bg-amber-500/10 text-amber-400': item.status === 'running',
                  }"
                >{{ statusMap[item.status] || item.status }}</span>
              </div>
              <p v-if="item.message" class="mt-0.5 line-clamp-1" style="color: rgba(148,163,184,0.5);">{{ item.message }}</p>
            </article>
          </div>
        </div>
      </div>
    </GlassCard>

    <!-- 排版发布 -->
    <GlassCard class="!p-7" id="publishStudio">
      <p class="kicker">Publish</p>
      <h2 class="section-title mb-1">排版与发布</h2>
      <p class="section-copy mb-5">标题、摘要、正文和正文文件入口放在一个面板里，方便最后统一核对。</p>

      <form @submit.prevent="doPublish" class="space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <label>
            <span class="field-label">标题 <span style="color: rgba(148,163,184,0.4); font-weight: 400;">（{{ store.publishForm.title.length }} 字）</span></span>
            <input v-model="store.publishForm.title" type="text" class="glass-input" placeholder="生成后自动回填，仍可手改" />
          </label>
          <label>
            <span class="field-label">作者</span>
            <input v-model="store.publishForm.author" type="text" class="glass-input" placeholder="公众号展示作者名" />
          </label>
          <label class="col-span-2">
            <span class="field-label">摘要 <span style="color: rgba(148,163,184,0.4); font-weight: 400;">（{{ store.publishForm.digest.length }} 字）</span></span>
            <textarea v-model="store.publishForm.digest" class="glass-input resize-none h-16" placeholder="文章摘要" />
          </label>
        </div>

        <div class="grid grid-cols-3 gap-3 items-end pt-3" style="border-top: 1px solid rgba(255,255,255,0.06);">
          <label>
            <span class="field-label">正文类型</span>
            <select v-model="store.publishForm.contentType" class="glass-input">
              <option value="markdown">Markdown</option>
              <option value="html">HTML</option>
            </select>
          </label>
          <label>
            <span class="field-label">正文文件</span>
            <input type="file" class="glass-input text-sm" @change="onContentFile" />
          </label>
          <label class="inline-flex items-center gap-2.5 cursor-pointer pb-2">
            <div
              class="relative w-9 h-5 rounded-full transition-colors duration-200"
              :class="store.publishForm.publishImmediately ? 'bg-yellow-500' : 'bg-slate-700'"
              @click="store.publishForm.publishImmediately = !store.publishForm.publishImmediately"
            >
              <div
                class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200"
                :class="store.publishForm.publishImmediately ? 'translate-x-4' : 'translate-x-0.5'"
              />
            </div>
            <span class="text-sm" style="color: rgba(148,163,184,0.8);">直接提交发布</span>
          </label>
        </div>

        <label>
          <span class="field-label">正文内容 <span style="color: rgba(148,163,184,0.4); font-weight: 400;">（{{ store.publishForm.content.length }} 字）</span></span>
          <textarea
            v-model="store.publishForm.content"
            class="glass-input resize-none h-48 font-mono text-xs"
            placeholder="支持直接粘贴正文，也可以用上面的正文文件。"
          />
        </label>

        <div class="flex justify-end">
          <button type="submit" class="btn-primary px-6" :disabled="publishBusy">
            <span v-if="publishBusy" class="flex items-center gap-2">
              <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              提交中…
            </span>
            <span v-else>提交到公众号</span>
          </button>
        </div>
      </form>
    </GlassCard>
  </section>
</template>

<script setup>
import { ref, computed } from 'vue'
import GlassCard from './GlassCard.vue'
import { useAppStore } from '../stores/app.js'

const store = useAppStore()

const composeBusy = ref(false)
const publishBusy = ref(false)
const batchThemesText = ref('')
const contentFileRef = ref(null)

const statusMap = { pending: '待处理', running: '进行中', done: '已完成', failed: '失败' }

const ribbonCards = computed(() => [
  { label: '当前图片通道', value: store.providerLabel },
  { label: '发布目录', value: store.serverState?.sessionDir ?? '-' },
  { label: '封面流程', value: '提示词自动回填' },
])

const batchStats = computed(() => [
  { label: '待处理', value: store.batchPendingCount },
  { label: '进行中', value: store.batchRunningCount },
  { label: '已完成', value: store.batchDoneCount },
])

async function doCompose() {
  composeBusy.value = true
  try {
    const body = {
      theme: store.composeForm.theme,
      audience: store.composeForm.audience,
      tone: store.composeForm.tone,
      length: store.composeForm.length,
      angle: store.composeForm.angle,
      notes: store.composeForm.notes,
      autoGenerateCover: store.composeForm.autoGenerateCover,
      openaiBaseUrl: store.settings.openaiBaseUrl,
      openaiApiKey: store.settings.openaiApiKey,
      openaiModel: store.settings.openaiModel,
      imageProvider: store.settings.imageProvider,
      geminiApiKey: store.settings.geminiApiKey,
      geminiModel: store.settings.geminiModel,
      geminiAspectRatio: store.settings.geminiAspectRatio,
    }
    const res = await fetch('/api/compose', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await res.json()
    if (data.ok) {
      if (data.title) store.publishForm.title = data.title
      if (data.content) store.publishForm.content = data.content
      if (data.digest) store.publishForm.digest = data.digest
      if (data.geminiPrompt) store.geminiPrompt = data.geminiPrompt
      if (data.theme) store.packageResult.theme = data.theme
      if (data.model) store.packageResult.model = data.model
      if (data.keywords) store.packageResult.keywords = data.keywords
    }
  } finally {
    composeBusy.value = false
  }
}

async function doPublish() {
  publishBusy.value = true
  try {
    const fd = new FormData()
    Object.entries(store.publishForm).forEach(([k, v]) => fd.append(k, v))
    await fetch('/api/publish', { method: 'POST', body: fd })
  } finally {
    publishBusy.value = false
  }
}

function onContentFile(e) {
  const file = e.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => { store.publishForm.content = reader.result }
  reader.readAsText(file)
}

function enqueueBatch() {
  const lines = batchThemesText.value.split('\n').map(s => s.trim()).filter(Boolean)
  for (const theme of lines) {
    store.batchQueue.push({ id: ++store.batchSequence, theme, status: 'pending', message: '' })
  }
  batchThemesText.value = ''
}

async function runBatch() {
  if (store.batchRunning) return
  store.batchRunning = true
  store.batchStopRequested = false
  for (const item of store.batchQueue) {
    if (item.status !== 'pending') continue
    if (store.batchStopRequested) break
    item.status = 'running'
    try {
      const body = {
        theme: item.theme,
        openaiBaseUrl: store.settings.openaiBaseUrl,
        openaiApiKey: store.settings.openaiApiKey,
        openaiModel: store.settings.openaiModel,
        imageProvider: store.settings.imageProvider,
        geminiApiKey: store.settings.geminiApiKey,
        geminiModel: store.settings.geminiModel,
        geminiAspectRatio: store.settings.geminiAspectRatio,
        autoGenerateCover: store.composeForm.autoGenerateCover,
      }
      const res = await fetch('/api/compose', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json()
      item.status = data.ok ? 'done' : 'failed'
      item.message = data.error || ''
    } catch (err) {
      item.status = 'failed'
      item.message = err.message
    }
  }
  store.batchRunning = false
}

function stopBatch() { store.batchStopRequested = true }
function clearBatch() { store.batchQueue.splice(0) }

function applyTemplate(tpl) {
  store.activeTemplateId = tpl.id
  if (tpl.audience) store.composeForm.audience = tpl.audience
  if (tpl.tone) store.composeForm.tone = tpl.tone
  if (tpl.length) store.composeForm.length = tpl.length
  if (tpl.angle) store.composeForm.angle = tpl.angle
  if (tpl.notes) store.composeForm.notes = tpl.notes
}
</script>
