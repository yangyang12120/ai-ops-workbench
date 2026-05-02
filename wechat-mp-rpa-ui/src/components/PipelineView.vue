<template>
  <div class="pipeline anim-fade-up">
    <section class="pipeline__hero">
      <div>
        <p class="kicker">Content Factory</p>
        <h1>发布流水线</h1>
        <p>从选题到标题、正文、AI 痕迹检查、字幕和封面，一次走完整条内容生产线。</p>
      </div>
      <div class="pipeline__hero-steps">
        <span>选题</span>
        <span>标题</span>
        <span>检测</span>
        <span>发布</span>
      </div>
    </section>

    <!-- ═══ 左栏：系统状态 + 配置 ═══ -->
    <aside class="pipeline__sidebar anim-stagger">
      <GlassCard class="!p-5 hover-lift card-accent-top">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Runtime</p>
            <h2 class="section-title text-base">系统状态</h2>
          </div>
          <span class="meta-pill" :class="store.isRunning ? '!bg-emerald-500/10 !text-emerald-400 !border-emerald-500/20' : ''">
            {{ store.isRunning ? '运行中' : '空闲' }}
          </span>
        </div>

        <div class="grid grid-cols-2 gap-2 mb-3">
          <StatusBadge label="当前任务" :value="store.taskLabelText(store.activeTask)" :sub="store.activeTask?.message ?? '等待操作'" :status="store.isRunning ? 'running' : 'idle'" />
          <StatusBadge label="浏览器通道" :value="store.browserChannel" sub="RPA & Gemini Web" :status="store.browserChannel !== '-' ? 'ok' : 'idle'" />
          <StatusBadge label="平台会话" :value="store.sessionStatus" :status="store.sessionStatus === '已就绪' ? 'ok' : 'idle'" />
          <StatusBadge label="文字模型" :value="store.openaiStatus" :sub="store.openaiModelBadge" :status="store.openaiStatus === '已配置' ? 'ok' : 'idle'" />
          <StatusBadge label="图片 API" :value="store.geminiStatus" sub="图片接口模式" :status="store.geminiStatus === '已配置' ? 'ok' : 'idle'" />
          <StatusBadge label="Gemini Web" :value="store.geminiWebStatus" sub="会员网页登录态" :status="store.geminiWebStatus === '已登录' ? 'ok' : 'idle'" />
        </div>

        <div class="flex gap-2">
          <button class="btn-ghost flex-1 text-xs py-2" :disabled="loginLoading" @click="doLogin">
            {{ loginLoading ? '连接中…' : '平台登录' }}
          </button>
          <button class="btn-primary flex-1 text-xs py-2" :disabled="geminiLoginLoading" @click="doGeminiLogin">
            {{ geminiLoginLoading ? '连接中…' : 'Gemini 预登录' }}
          </button>
        </div>
      </GlassCard>

      <!-- 通道说明 -->
      <GlassCard class="!p-5 hover-lift">
        <div class="glass-inset p-3 rounded-xl" style="border-color: var(--brand-border);">
          <strong class="text-white text-xs">当前图片通道</strong>
          <p class="text-xs mt-0.5 text-secondary">{{ store.providerLabel }}</p>
        </div>
      </GlassCard>
    </aside>

    <!-- ═══ 中栏：选题 + 模板 + 批量 + 排版 ═══ -->
    <section class="pipeline__main anim-stagger">
      <!-- 选题策划台 -->
      <GlassCard class="!p-6 hover-lift card-accent-top" id="composeStudio">
        <p class="kicker">Compose</p>
        <h2 class="section-title mb-1">选题策划台</h2>
        <p class="section-copy mb-4">定义主题、受众、语气和角度，固定文本接口。</p>

        <form @submit.prevent="doCompose" class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <label class="col-span-2">
              <span class="field-label">主题</span>
              <input v-model="store.composeForm.theme" type="text" class="glass-input" placeholder="例如：今日期货市场为什么不是全面转空" />
            </label>
            <label>
              <span class="field-label">受众</span>
              <input v-model="store.composeForm.audience" type="text" class="glass-input" placeholder="短视频财经用户" />
            </label>
            <label>
              <span class="field-label">语气</span>
              <input v-model="store.composeForm.tone" type="text" class="glass-input" placeholder="清晰、专业、有判断力" />
            </label>
            <label>
              <span class="field-label">篇幅</span>
              <input v-model="store.composeForm.length" type="text" class="glass-input" placeholder="1200 字以内" />
            </label>
            <label>
              <span class="field-label">切入角度</span>
              <input v-model="store.composeForm.angle" type="text" class="glass-input" placeholder="盘面逻辑拆解" />
            </label>
            <label class="col-span-2">
              <span class="field-label">补充备注</span>
              <textarea v-model="store.composeForm.notes" class="glass-input resize-none h-14" placeholder="补充希望强调的数据、风险提示、风格禁忌等。" />
            </label>
          </div>

          <!-- 自动生成封面开关 -->
          <label class="inline-flex items-center gap-2.5 cursor-pointer select-none group">
            <div class="relative w-9 h-5 rounded-full transition-colors duration-200" :class="store.composeForm.autoGenerateCover ? 'bg-yellow-500' : 'bg-slate-700'" @click="store.composeForm.autoGenerateCover = !store.composeForm.autoGenerateCover">
              <div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200" :class="store.composeForm.autoGenerateCover ? 'translate-x-4' : 'translate-x-0.5'" />
            </div>
            <span class="text-sm text-secondary">生成文章时同步生成封面</span>
          </label>

          <!-- API 配置 -->
          <div class="grid grid-cols-3 gap-3 pt-3" style="border-top: 1px solid var(--border-subtle);">
            <label>
              <span class="field-label">文字接口地址</span>
              <input v-model="store.settings.openaiBaseUrl" type="text" class="glass-input" @change="store.saveSettings()" />
            </label>
            <label>
              <span class="field-label">文字接口 Key</span>
              <input v-model="store.settings.openaiApiKey" type="password" class="glass-input" placeholder="文本模型 Key" @change="store.saveSettings()" />
            </label>
            <label>
              <span class="field-label">文字模型</span>
              <input v-model="store.settings.openaiModel" type="text" class="glass-input" @change="store.saveSettings()" />
            </label>
          </div>

          <div class="flex justify-end">
            <button type="submit" class="btn-primary px-5" :disabled="composeBusy">
              <span v-if="composeBusy" class="flex items-center gap-2">
                <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
                生成中…
              </span>
              <span v-else>生成当前主题</span>
            </button>
          </div>
        </form>
      </GlassCard>

      <!-- 模板库 + 生成摘要 -->
      <div class="grid grid-cols-2 gap-4">
        <GlassCard class="!p-5 hover-lift" id="templateSection">
          <div class="flex items-center justify-between mb-3">
            <div>
              <p class="kicker">Templates</p>
              <h2 class="section-title text-base">选题模板库</h2>
            </div>
            <span class="meta-pill">{{ store.templates.length ? `${store.templates.length} 个` : '加载中' }}</span>
          </div>
          <div class="space-y-2 max-h-60 overflow-y-auto pr-1">
            <article v-for="tpl in store.templates" :key="tpl.id" class="glass-inset p-3 rounded-xl transition-all duration-150 cursor-pointer"
              :style="{ ...store.activeTemplateId === tpl.id && { background: 'var(--brand-dim)', borderColor: 'var(--brand-glow)' } }"
              @click="applyTemplate(tpl)">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <h3 class="text-sm font-semibold text-white truncate">{{ tpl.name }}</h3>
                  <p class="text-xs mt-0.5 line-clamp-2 text-tertiary">{{ tpl.summary }}</p>
                </div>
                <button class="btn-ghost-sm flex-shrink-0" @click.stop="applyTemplate(tpl)">套用</button>
              </div>
              <div class="flex gap-1.5 mt-2 flex-wrap">
                <span v-for="tag in [tpl.tone, tpl.audience, tpl.length].filter(Boolean)" :key="tag" class="text-[11px] rounded-full px-2 py-0.5" style="background: var(--brand-dim); color: var(--brand); border: 1px solid var(--brand-border);">{{ tag }}</span>
              </div>
            </article>
            <Transition name="fade">
              <p v-if="!store.templates.length" class="text-xs text-center py-6 text-disabled">暂无模板</p>
            </Transition>
          </div>
        </GlassCard>

        <GlassCard class="!p-5 hover-lift">
          <p class="kicker">Package</p>
          <h2 class="section-title text-base mb-3">生成结果摘要</h2>
          <div class="grid grid-cols-2 gap-2 mb-3">
            <div class="glass-inset p-3 rounded-xl">
              <p class="text-xs mb-1 text-tertiary">主题</p>
              <p class="text-sm font-semibold text-white truncate">{{ store.packageResult.theme || '未记录' }}</p>
            </div>
            <div class="glass-inset p-3 rounded-xl">
              <p class="text-xs mb-1 text-tertiary">模型</p>
              <p class="text-sm font-semibold text-white truncate">{{ store.packageResult.model || '-' }}</p>
            </div>
          </div>
          <div>
            <p class="text-xs mb-2 text-tertiary">关键词</p>
            <div class="flex flex-wrap gap-1.5">
              <span v-for="kw in store.packageResult.keywords" :key="kw" class="text-xs rounded-full px-2.5 py-0.5" style="background: var(--brand-dim); color: var(--brand); border: 1px solid var(--brand-border);">{{ kw }}</span>
              <span v-if="!store.packageResult.keywords.length" class="text-xs text-disabled">-</span>
            </div>
          </div>
        </GlassCard>
      </div>

      <GlassCard class="!p-5 hover-lift title-lab card-accent-top card-accent-warning">
        <div class="flex items-center justify-between gap-4 mb-3">
          <div>
            <p class="kicker">Headline Lab</p>
            <h2 class="section-title text-base">标题模板库</h2>
            <p class="section-copy mt-1">把当前主题一键套进运营标题，不调用模型，秒级生成。</p>
          </div>
          <button class="btn-ghost-sm" @click="jumpToMediaTranscriber">去做 LRC</button>
        </div>
        <div class="title-template-grid">
          <article v-for="tpl in titleTemplates" :key="tpl.key" class="title-template-card">
            <div>
              <span>{{ tpl.scene }}</span>
              <h3>{{ buildTitle(tpl) }}</h3>
              <p>{{ tpl.hint }}</p>
            </div>
            <button @click="applyTitleTemplate(tpl)">套用标题</button>
          </article>
        </div>
      </GlassCard>

      <!-- 批量队列 -->
      <GlassCard class="!p-6 hover-lift card-accent-top card-accent-warning" id="batchSection">
        <p class="kicker">Batch Queue</p>
        <h2 class="section-title mb-1">多主题批量生成队列</h2>
        <p class="section-copy mb-4">每行一个主题，入队时冻结当前模板和模型配置。</p>

        <div class="grid grid-cols-2 gap-4">
          <div class="space-y-3">
            <label>
              <span class="field-label">批量主题</span>
              <textarea v-model="batchThemesText" class="glass-input resize-none h-24" placeholder="每行输入一个主题" />
            </label>
            <div class="flex gap-2 flex-wrap">
              <button class="btn-secondary text-xs" @click="enqueueBatch">加入队列</button>
              <button class="btn-primary text-xs" :disabled="store.batchRunning" @click="runBatch">{{ store.batchRunning ? '运行中…' : '开始队列' }}</button>
              <button class="btn-ghost text-xs" @click="stopBatch">停止</button>
              <button class="btn-ghost text-xs" @click="clearBatch">清空</button>
            </div>
          </div>
          <div>
            <div class="grid grid-cols-3 gap-2 mb-2">
              <div v-for="s in batchStats" :key="s.label" class="glass-inset p-2 rounded-xl text-center">
                <p class="text-xs text-tertiary">{{ s.label }}</p>
                <p class="text-lg font-bold text-white">{{ s.value }}</p>
              </div>
            </div>
            <div class="flex items-center gap-2 mb-2">
              <span class="meta-pill" :class="store.batchRunning ? '!bg-emerald-500/10 !text-emerald-400 !border-emerald-500/20' : ''">
                {{ store.batchRunning ? '队列运行中' : '队列空闲' }}
              </span>
            </div>
            <div class="space-y-1.5 max-h-32 overflow-y-auto pr-1">
              <article v-for="item in store.batchQueue" :key="item.id" class="glass-inset p-2.5 rounded-xl text-xs">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-medium text-white truncate">{{ item.theme }}</span>
                  <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold flex-shrink-0" :class="{ 'bg-yellow-500/10 text-yellow-300': item.status === 'pending', 'bg-emerald-500/10 text-emerald-400': item.status === 'done', 'bg-rose-500/10 text-rose-400': item.status === 'failed', 'bg-amber-500/10 text-amber-400': item.status === 'running' }">{{ statusMap[item.status] || item.status }}</span>
                </div>
                <p v-if="item.message" class="mt-0.5 line-clamp-1 text-tertiary">{{ item.message }}</p>
              </article>
            </div>
          </div>
        </div>
      </GlassCard>

      <!-- 排版发布 -->
      <GlassCard class="!p-6 hover-lift card-accent-top card-accent-success" id="publishStudio">
        <p class="kicker">Publish</p>
        <h2 class="section-title mb-1">排版与发布</h2>
        <p class="section-copy mb-4">标题、摘要、正文统一核对后提交。</p>

        <form @submit.prevent="doPublish" class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <label>
              <span class="field-label">标题 <span class="text-disabled font-normal">（{{ store.publishForm.title.length }} 字）</span></span>
              <input v-model="store.publishForm.title" type="text" class="glass-input" placeholder="生成后自动回填" />
            </label>
            <label>
              <span class="field-label">作者</span>
              <input v-model="store.publishForm.author" type="text" class="glass-input" placeholder="展示作者名" />
            </label>
            <label class="col-span-2">
              <span class="field-label">摘要 <span class="text-tertiary" style="font-weight: 400;">（{{ store.publishForm.digest.length }} 字）</span></span>
              <textarea v-model="store.publishForm.digest" class="glass-input resize-none h-14" placeholder="文章摘要" />
            </label>
          </div>
          <div class="grid grid-cols-3 gap-3 items-end pt-3" style="border-top: 1px solid var(--border-subtle);">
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
              <div class="relative w-9 h-5 rounded-full transition-colors duration-200" :class="store.publishForm.publishImmediately ? 'bg-yellow-500' : 'bg-slate-700'" @click="store.publishForm.publishImmediately = !store.publishForm.publishImmediately">
                <div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200" :class="store.publishForm.publishImmediately ? 'translate-x-4' : 'translate-x-0.5'" />
              </div>
              <span class="text-sm text-secondary">直接提交</span>
            </label>
          </div>
          <label>
            <span class="field-label">正文内容 <span class="text-disabled font-normal">（{{ store.publishForm.content.length }} 字）</span></span>
            <textarea v-model="store.publishForm.content" class="glass-input resize-none h-40 font-mono text-xs" placeholder="支持直接粘贴正文。" />
          </label>
          <div class="flex justify-end">
            <button type="submit" class="btn-primary px-5" :disabled="publishBusy">
              <span v-if="publishBusy" class="flex items-center gap-2">
                <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
                提交中…
              </span>
              <span v-else>提交发布</span>
            </button>
          </div>
        </form>
      </GlassCard>
    </section>

    <!-- ═══ 右栏：运行追踪 ═══ -->
    <aside class="pipeline__right anim-stagger">
      <AiDetectionPanel
        :title="store.publishForm.title"
        :digest="store.publishForm.digest"
        :content="store.publishForm.content"
      />

      <GlassCard class="!p-5 hover-lift card-accent-top card-accent-info" id="opsStudio">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Operations</p>
            <h2 class="section-title text-base">运行追踪</h2>
          </div>
          <button class="btn-ghost-sm" @click="store.fetchHistory()">刷新</button>
        </div>

        <div v-if="store.activeTask" class="mb-3 p-3 rounded-xl glass-inset" :style="store.isRunning ? { background: 'var(--color-success-dim)', borderColor: 'var(--border-success)' } : undefined">
          <div class="flex items-center gap-2 mb-1">
            <span :class="store.isRunning ? 'status-dot-running' : 'status-dot-idle'" />
            <span class="text-xs font-semibold text-white">{{ store.taskLabelText(store.activeTask) }}</span>
            <span class="meta-pill ml-auto text-[11px]">{{ store.taskStatusLabel(store.activeTask.status) }}</span>
          </div>
          <p class="text-xs text-tertiary">{{ store.activeTask.message ?? '' }}</p>
        </div>

        <div class="space-y-2 max-h-96 overflow-y-auto pr-1">
          <article v-for="run in store.history" :key="run.id" class="glass-inset p-2.5 rounded-xl text-xs">
            <div class="flex items-start justify-between gap-2 mb-0.5">
              <div>
                <p class="capitalize text-tertiary">{{ run.kind }}</p>
                <p class="font-semibold text-white">{{ run.title || run.theme || '-' }}</p>
              </div>
              <span class="px-2 py-0.5 rounded-full flex-shrink-0 font-semibold text-[11px]" :class="run.status === 'completed' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'">{{ run.status === 'completed' ? '成功' : '失败' }}</span>
            </div>
            <p class="text-tertiary">{{ formatTime(run.createdAt) }}</p>
            <p v-if="run.error" class="text-rose-400 mt-0.5 line-clamp-1">{{ run.error }}</p>
            <a v-if="run.screenshotPath" :href="run.screenshotPath" target="_blank" rel="noreferrer" class="text-yellow-400 mt-0.5 inline-block hover:underline">查看截图</a>
          </article>
          <Transition name="fade">
            <p v-if="!store.history.length" class="text-xs text-center py-6 text-disabled">暂无记录</p>
          </Transition>
        </div>
      </GlassCard>
    </aside>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import GlassCard from './ui/GlassCard.vue'
import StatusBadge from './ui/StatusBadge.vue'
import AiDetectionPanel from './AiDetectionPanel.vue'
import { useAppStore } from '../stores/app.js'
import { useWorkspaceStore } from '../stores/workspace.js'

const store = useAppStore()
const workspaceStore = useWorkspaceStore()
const composeBusy = ref(false)
const publishBusy = ref(false)
const loginLoading = ref(false)
const geminiLoginLoading = ref(false)
const batchThemesText = ref('')

const statusMap = { pending: '待处理', running: '进行中', done: '已完成', failed: '失败' }
const titleTemplates = [
  { key: 'why', scene: '解释型', pattern: '为什么「{theme}」现在值得关注？', hint: '适合观点拆解、政策/行业变化解读。' },
  { key: 'list', scene: '清单型', pattern: '关于「{theme}」，先看这 5 个关键信号', hint: '适合短视频口播和图文开头。' },
  { key: 'risk', scene: '提醒型', pattern: '「{theme}」背后的机会和风险，一次说清', hint: '适合稳健、专业的运营内容。' },
  { key: 'case', scene: '案例型', pattern: '从一个真实案例，看懂「{theme}」', hint: '适合故事化表达和转化型内容。' },
  { key: 'action', scene: '行动型', pattern: '如果你正在关注「{theme}」，今天先做这 3 件事', hint: '适合结尾导行动、评论和私域转化。' },
]

const batchStats = computed(() => [
  { label: '待处理', value: store.batchPendingCount },
  { label: '进行中', value: store.batchRunningCount },
  { label: '已完成', value: store.batchDoneCount },
])

function onContentFile(e) {
  const file = e.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => { store.publishForm.content = reader.result }
  reader.readAsText(file)
}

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

async function doCompose() {
  composeBusy.value = true
  try {
    const body = {
      theme: store.composeForm.theme, audience: store.composeForm.audience,
      tone: store.composeForm.tone, length: store.composeForm.length,
      angle: store.composeForm.angle, notes: store.composeForm.notes,
      autoGenerateCover: store.composeForm.autoGenerateCover,
      openaiBaseUrl: store.settings.openaiBaseUrl, openaiApiKey: store.settings.openaiApiKey,
      openaiModel: store.settings.openaiModel, imageProvider: store.settings.imageProvider,
      geminiApiKey: store.settings.geminiApiKey, geminiModel: store.settings.geminiModel,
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
  } finally { composeBusy.value = false }
}

async function doPublish() {
  publishBusy.value = true
  try {
    const fd = new FormData()
    Object.entries(store.publishForm).forEach(([k, v]) => fd.append(k, v))
    await fetch('/api/publish', { method: 'POST', body: fd })
  } finally { publishBusy.value = false }
}

function enqueueBatch() {
  const lines = batchThemesText.value.split('\n').map(s => s.trim()).filter(Boolean)
  for (const theme of lines) { store.batchQueue.push({ id: ++store.batchSequence, theme, status: 'pending', message: '' }) }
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
      const body = { theme: item.theme, openaiBaseUrl: store.settings.openaiBaseUrl, openaiApiKey: store.settings.openaiApiKey, openaiModel: store.settings.openaiModel, imageProvider: store.settings.imageProvider, geminiApiKey: store.settings.geminiApiKey, geminiModel: store.settings.geminiModel, geminiAspectRatio: store.settings.geminiAspectRatio, autoGenerateCover: store.composeForm.autoGenerateCover }
      const res = await fetch('/api/compose', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json()
      item.status = data.ok ? 'done' : 'failed'
      item.message = data.error || ''
    } catch (err) { item.status = 'failed'; item.message = err.message }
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

function getCurrentTheme() {
  return store.composeForm.theme?.trim() || store.publishForm.title?.trim() || '你的选题'
}

function buildTitle(tpl) {
  return tpl.pattern.replace('{theme}', getCurrentTheme())
}

function applyTitleTemplate(tpl) {
  store.publishForm.title = buildTitle(tpl)
  if (!store.composeForm.theme?.trim()) store.composeForm.theme = getCurrentTheme()
}

function jumpToMediaTranscriber() {
  workspaceStore.setPage('media-transcribe')
}

function formatTime(ts) {
  if (!ts) return '-'
  try { return new Date(ts).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }
  catch { return ts }
}
</script>

<style scoped>
.pipeline {
  display: grid;
  grid-template-columns: 260px 1fr 300px;
  gap: 16px;
  align-items: start;
}
.pipeline__hero {
  grid-column: 1 / -1;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  padding: 26px 30px;
  border: 1px solid rgba(154, 104, 21, 0.14);
  border-radius: 30px;
  background:
    radial-gradient(circle at 8% 0%, rgba(250, 176, 5, 0.2), transparent 34%),
    radial-gradient(circle at 92% 22%, rgba(20, 184, 166, 0.14), transparent 30%),
    linear-gradient(135deg, rgba(255,255,255,0.95), rgba(255,249,236,0.88));
  box-shadow: 0 22px 54px rgba(92, 68, 25, 0.09);
}
.pipeline__hero h1 {
  margin: 4px 0 8px;
  color: var(--text-primary);
  font-size: clamp(26px, 3vw, 44px);
  font-weight: 950;
  letter-spacing: -0.05em;
}
.pipeline__hero p:last-child {
  max-width: 720px;
  color: var(--text-secondary);
  font-size: 14px;
  line-height: 1.7;
}
.pipeline__hero-steps {
  display: grid;
  grid-template-columns: repeat(4, auto);
  gap: 8px;
  flex-shrink: 0;
}
.pipeline__hero-steps span {
  padding: 8px 11px;
  border-radius: 999px;
  color: #8a5b00;
  background: rgba(250, 176, 5, 0.12);
  border: 1px solid rgba(250, 176, 5, 0.2);
  font-size: 12px;
  font-weight: 850;
}
.pipeline__sidebar { display: flex; flex-direction: column; gap: 16px; }
.pipeline__main   { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.pipeline__right  { display: flex; flex-direction: column; gap: 16px; }

.title-lab {
  background:
    radial-gradient(circle at 10% 0%, rgba(250, 176, 5, 0.16), transparent 32%),
    linear-gradient(180deg, rgba(255,255,255,0.94), rgba(255,248,236,0.88)) !important;
}
.title-template-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}
.title-template-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 148px;
  padding: 14px;
  border: 1px solid var(--border-subtle);
  border-radius: 18px;
  background: rgba(0, 0, 0, 0.16);
  transition: all 0.18s ease;
}
.title-template-card:hover {
  transform: translateY(-2px);
  border-color: var(--brand-border);
  background: var(--brand-dim);
}
.title-template-card span {
  display: inline-flex;
  width: fit-content;
  margin-bottom: 8px;
  border-radius: 999px;
  padding: 3px 8px;
  color: var(--brand);
  background: var(--brand-dim);
  border: 1px solid var(--brand-border);
  font-size: 11px;
  font-weight: 800;
}
.title-template-card h3 {
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 800;
  line-height: 1.45;
}
.title-template-card p {
  margin-top: 8px;
  color: var(--text-tertiary);
  font-size: 12px;
  line-height: 1.45;
}
.title-template-card button {
  width: 100%;
  margin-top: 12px;
  border: 1px solid var(--brand-border);
  border-radius: 999px;
  padding: 7px 10px;
  color: var(--brand);
  background: var(--brand-dim);
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}

/* ── 平板端 (768-1023px) ── */
@media (max-width: 1023px) {
  .pipeline {
    grid-template-columns: 1fr;
  }
  .pipeline__hero {
    align-items: flex-start;
    flex-direction: column;
  }
  .pipeline__sidebar,
  .pipeline__right {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }
  .title-template-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  /* 侧栏内的 GlassCard 横排展示 */
  .pipeline__sidebar > *,
  .pipeline__right > * {
    min-width: 0;
  }
}

/* ── 移动端 (<768px) ── */
@media (max-width: 767px) {
  .pipeline {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  .pipeline__hero {
    padding: 22px;
    border-radius: 24px;
  }
  .pipeline__hero-steps {
    width: 100%;
    grid-template-columns: repeat(2, 1fr);
  }
  .pipeline__hero-steps span {
    text-align: center;
  }
  .pipeline__sidebar,
  .pipeline__right {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  /* 表单内网格：2列 → 1列 */
  .pipeline__main .grid.grid-cols-2 {
    grid-template-columns: 1fr;
  }
  .pipeline__main .grid.grid-cols-3 {
    grid-template-columns: 1fr;
  }
  .title-template-grid {
    grid-template-columns: 1fr;
  }
  /* 按钮组换行 */
  .pipeline__main .flex.gap-2.flex-wrap {
    gap: 6px;
  }
  /* GlassCard 内边距缩减 */
  .pipeline__main .glass-card,
  .pipeline .glass-card {
    padding: 16px !important;
  }
}
</style>
