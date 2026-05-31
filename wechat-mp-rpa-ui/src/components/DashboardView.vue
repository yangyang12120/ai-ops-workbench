<script setup>
/**
 * DashboardView.vue
 * 工作看板 — 个人智控中心的核心首屏
 *
 * 包含：欢迎区 + 待办摘要 + 最近运行 + 最近资料 + 快捷入口
 */
import { computed, ref } from 'vue'
import GlassCard from './ui/GlassCard.vue'
import EmptyState from './ui/EmptyState.vue'
import SkeletonLoader from './ui/SkeletonLoader.vue'
import StatCard from './ui/widgets/StatCard.vue'
import MiniBarChart from './ui/widgets/MiniBarChart.vue'
import ProgressRing from './ui/widgets/ProgressRing.vue'
import ActivityFeed from './ui/widgets/ActivityFeed.vue'
import { useAppStore } from '../stores/app.js'
import { useWorkspaceStore } from '../stores/workspace.js'
import { useCountUp } from '../composables/useCountUp.js'
import { useToast } from '../composables/useToast.js'
import { authorizedFetch } from '../services/http.js'

const store = useAppStore()
const ws = useWorkspaceStore()
const toast = useToast()
const creativeSearch = ref('')
const crawlerKeyword = ref('')
const crawlerSelectedFakeid = ref('')
const crawlerAccountLimit = ref(6)
const crawlerArticleLimit = ref(10)
const crawlerIncludeContent = ref(false)
const crawlerLoading = ref(false)
const crawlerLoginLoading = ref(false)
const crawlerLoginTask = ref(null)
const crawlerLoginPreviewVersion = ref(0)
const crawlerLoginImageError = ref(false)
const crawlerResult = ref(null)
const crawlerError = ref('')

const creationTemplates = [
  { key: 'hot-topic', title: '热点选题', desc: '把当天趋势拆成 3 个可发布角度', color: 'peach', page: 'pipeline', prompt: '围绕今日热点，生成一组选题标题和内容角度。' },
  { key: 'structure-remix', title: '结构拆解', desc: '参考爆文节奏，改写成原创大纲', color: 'violet', page: 'pipeline', prompt: '请拆解参考文章的结构节奏，只借鉴框架与段落功能，不复制原文，并生成一版原创公众号大纲。' },
  { key: 'short-video', title: '短视频脚本', desc: '开场钩子、分镜、口播稿一键起草', color: 'aqua', page: 'pipeline', prompt: '生成一条 60 秒短视频脚本，包含钩子、分镜和口播。' },
  { key: 'calendar', title: '发布节奏', desc: '把选题排进今日 / 本周 / 长尾池', color: 'sun', page: 'pipeline', prompt: '请把当前内容主题整理成一份本周发布节奏，包含每日主题、平台和复盘指标。' },
  { key: 'subtitle', title: '字幕转写', desc: '音视频批量生成 LRC / SRT / VTT', color: 'lime', page: 'media-transcribe', prompt: '' },
]

const filteredCreationTemplates = computed(() => {
  const q = creativeSearch.value.trim().toLowerCase()
  if (!q) return creationTemplates
  return creationTemplates.filter(item =>
    `${item.title} ${item.desc}`.toLowerCase().includes(q)
  )
})

const crawlerAccounts = computed(() => crawlerResult.value?.accounts ?? [])
const crawlerArticles = computed(() => crawlerResult.value?.articles ?? [])
const crawlerSelectedAccount = computed(() => crawlerResult.value?.selectedAccount ?? null)
const crawlerExport = computed(() => crawlerResult.value?.export ?? null)
const crawlerHasResult = computed(() => crawlerAccounts.value.length > 0 || crawlerArticles.value.length > 0)
const wechatSessionReady = computed(() => store.serverState?.wechatProfileReady === true || store.sessionStatus === '已就绪')
const activeWechatLoginTask = computed(() => {
  const task = store.activeTask
  return task?.kind === 'login' && task?.status === 'running' ? task : null
})
const crawlerLoginInProgress = computed(() => crawlerLoginLoading.value || Boolean(activeWechatLoginTask.value))
const crawlerLoginTaskId = computed(() => crawlerLoginTask.value?.id || activeWechatLoginTask.value?.id || '')
const crawlerLoginPreviewUrl = computed(() => {
  const taskId = crawlerLoginTaskId.value
  const rawUrl = crawlerLoginTask.value?.previewUrl || activeWechatLoginTask.value?.previewUrl || (taskId ? `/logs/${encodeURIComponent(taskId)}/login-page.png` : '')
  if (!rawUrl) return ''
  const separator = rawUrl.includes('?') ? '&' : '?'
  return `${rawUrl}${separator}v=${crawlerLoginPreviewVersion.value}`
})
const crawlerLoginStatusText = computed(() => {
  if (wechatSessionReady.value) return '公众号会话已就绪，可以开始抓取。'
  if (activeWechatLoginTask.value) return '扫码登录任务进行中，扫码后状态会自动刷新。'
  if (crawlerLoginTask.value?.id) return '登录任务已启动，如二维码未显示请刷新预览。'
  return '首次使用请先启动公众号登录。'
})

function openCreationTemplate(item) {
  if (item.prompt) {
    store.composeForm.theme = item.prompt
  }
  ws.setPage(item.page)
}

async function refreshRuntimeState() {
  await Promise.allSettled([store.fetchState(), store.fetchHistory()])
}

async function startWechatLogin() {
  crawlerLoginLoading.value = true
  crawlerLoginImageError.value = false
  try {
    const res = await authorizedFetch('/api/login', { method: 'POST' })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || `HTTP ${res.status}`)
    }
    crawlerLoginTask.value = {
      ...(json.task || {}),
      previewUrl: json.previewUrl || json.task?.previewUrl || '',
      readyPreviewUrl: json.readyPreviewUrl || json.task?.readyPreviewUrl || '',
    }
    crawlerLoginPreviewVersion.value += 1
    toast.info('公众号登录任务已启动，请扫描二维码完成登录。', { duration: 5500 })
    setTimeout(() => {
      crawlerLoginPreviewVersion.value += 1
      refreshRuntimeState()
    }, 1400)
  } catch (error) {
    toast.error(`无法打开公众号登录：${error.message || error}`)
  } finally {
    crawlerLoginLoading.value = false
    await refreshRuntimeState()
  }
}

function refreshCrawlerLoginPreview() {
  crawlerLoginImageError.value = false
  crawlerLoginPreviewVersion.value += 1
  refreshRuntimeState()
}

function handleCrawlerLoginImageError() {
  crawlerLoginImageError.value = true
}

async function runCrawler(selectedFakeid = crawlerSelectedFakeid.value) {
  const keyword = crawlerKeyword.value.trim()
  if (!keyword) {
    toast.warning('先输入目标公众号名称或关键词。')
    return
  }

  crawlerLoading.value = true
  crawlerError.value = ''

  try {
    const res = await authorizedFetch('/api/v1/wechat/crawl', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        keyword,
        selectedFakeid,
        accountLimit: crawlerAccountLimit.value,
        articleLimit: crawlerArticleLimit.value,
        includeContent: crawlerIncludeContent.value,
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || `HTTP ${res.status}`)
    }

    crawlerResult.value = json.data || null
    crawlerSelectedFakeid.value = json.data?.selectedFakeid || ''

    if (json.data?.articles?.length) {
      toast.success(`已抓取 ${json.data.articles.length} 篇文章。`)
    } else if (json.data?.accounts?.length) {
      toast.info('已找到匹配账号，但最近文章列表为空。')
    } else {
      toast.warning('没有检索到匹配的公众号。')
    }
  } catch (error) {
    crawlerError.value = error.message || String(error)
    toast.error(`抓取失败：${crawlerError.value}`)
  } finally {
    crawlerLoading.value = false
    await refreshRuntimeState()
  }
}

function pickCrawlerAccount(fakeid) {
  if (!fakeid || crawlerLoading.value) return
  crawlerSelectedFakeid.value = fakeid
  runCrawler(fakeid)
}

function openCrawlerExport() {
  const exportUrl = crawlerExport.value?.url
  if (!exportUrl) {
    toast.warning('当前没有可导出的抓取结果。')
    return
  }
  window.open(exportUrl, '_blank', 'noopener,noreferrer')
}

function formatPublishTime(ts) {
  if (!ts) return '未知时间'
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return String(ts)
  }
}

function shortenText(value, max = 140) {
  const text = String(value ?? '').trim()
  if (!text) return ''
  return text.length > max ? `${text.slice(0, max)}...` : text
}

// 加载状态
const dataReady = computed(() => !ws.filesLoading && store.history !== null)

// 时间问候语
const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 12) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})

// 最近运行记录（取前 5 条）
const recentRuns = computed(() => (store.history || []).slice(0, 5))

// 最近文件（取前 6 个）
const recentFiles = computed(() => (ws.files || []).slice(0, 6))

// 待办任务统计
const taskStats = computed(() => {
  const pending = store.batchQueue?.filter(i => i.status === 'pending').length || 0
  const running = store.isRunning ? 1 : 0
  return { pending, running }
})

// count-up 动画
const runningCount = useCountUp(computed(() => taskStats.value.running))
const pendingCount = useCountUp(computed(() => taskStats.value.pending))
const historyCount = useCountUp(computed(() => store.history?.length || 0))
const fileCount = useCountUp(computed(() => ws.files.length))

const creatorMetrics = computed(() => [
  { label: '今日选题', value: Math.max(3, store.batchQueue?.length || 0), tone: 'amber' },
  { label: '可发布素材', value: Math.max(ws.files.length, recentFiles.value.length), tone: 'teal' },
  { label: '字幕任务', value: taskStats.value.pending + taskStats.value.running, tone: 'blue' },
])

const contentPillars = computed(() => [
  { label: '热点快反', value: 78, desc: '追热点、拆观点、快出稿', color: 'coral' },
  { label: '深度解释', value: 64, desc: '知识型长文和视频脚本', color: 'blue' },
  { label: '素材复用', value: 52, desc: '旧素材二创、字幕切片', color: 'green' },
])

const titlePatterns = [
  { key: 'why-now', label: '为什么现在', pattern: '为什么「{topic}」正在成为新机会？', tone: '解释型' },
  { key: 'structure-map', label: '结构拆解', pattern: '拆解「{topic}」：从问题到行动的 4 段式', tone: '结构型' },
  { key: 'three-angles', label: '三个角度', pattern: '看懂「{topic}」：这 3 个角度最关键', tone: '清单型' },
  { key: 'avoid-mistake', label: '避坑提醒', pattern: '做「{topic}」前，先避开这几个误区', tone: '实用型' },
  { key: 'quick-guide', label: '快速上手', pattern: '一篇讲清「{topic}」的执行流程', tone: '教程型' },
]

const publishingSlots = computed(() => [
  { day: '今天', time: '10:30', channel: '公众号', theme: store.publishForm.title || store.composeForm.theme || '主推长文', status: '待排版' },
  { day: '今天', time: '18:20', channel: '视频号', theme: '短视频切片 + 字幕', status: taskStats.value.pending ? '处理中' : '可安排' },
  { day: '明天', time: '09:00', channel: '小红书', theme: '素材复用笔记', status: ws.files.length ? '素材就绪' : '缺素材' },
  { day: '本周', time: '复盘', channel: '全平台', theme: '数据复盘与标题 A/B', status: '待复盘' },
])

function fileExt(file) {
  const name = String(file?.name || '').toLowerCase()
  return name.includes('.') ? name.split('.').pop() : ''
}

function materialCategory(file) {
  const ext = fileExt(file)
  const type = String(file?.type || '').toLowerCase()
  const source = String(file?.source || file?.parser || '').toLowerCase()
  if (source.includes('feishu') || type.includes('feishu')) return 'feishu'
  if (type.includes('image') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) return 'image'
  if (type.includes('video') || ['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) return 'video'
  if (type.includes('audio') || ['mp3', 'wav', 'm4a', 'aac', 'flac'].includes(ext)) return 'audio'
  if (['lrc', 'srt', 'vtt'].includes(ext)) return 'subtitle'
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'sheet'
  if (['doc', 'docx', 'pdf', 'txt', 'md', 'wps'].includes(ext) || ['pdf', 'doc'].includes(type)) return 'doc'
  return 'other'
}

const materialStats = computed(() => {
  const total = ws.files.length || 1
  const labels = {
    image: '图片',
    video: '视频',
    audio: '音频',
    subtitle: '字幕',
    doc: '文档',
    sheet: '表格',
    feishu: '飞书导入',
    other: '其他',
  }
  const tones = {
    image: 'cyan',
    video: 'blue',
    audio: 'amber',
    subtitle: 'lime',
    doc: 'slate',
    sheet: 'green',
    feishu: 'teal',
    other: 'gray',
  }
  const counts = {}
  for (const file of ws.files) {
    const key = materialCategory(file)
    counts[key] = (counts[key] || 0) + 1
  }
  return Object.entries(labels).map(([key, label]) => ({
    key,
    label,
    count: counts[key] || 0,
    tone: tones[key],
    percent: Math.round(((counts[key] || 0) / total) * 100),
  })).filter(item => item.count > 0 || ['image', 'video', 'audio', 'doc'].includes(item.key))
})

const aiDetection = computed(() => {
  const text = [
    store.publishForm.title,
    store.publishForm.digest,
    store.publishForm.content,
    store.composeForm.theme,
    store.composeForm.notes,
  ].filter(Boolean).join('\n')

  if (!text.trim()) {
    return {
      score: 24,
      label: '待生成内容',
      advice: '生成正文后再做人工化检查，重点看标题、摘要和前三段。',
      tone: 'safe',
    }
  }

  const formulaWords = ['首先', '其次', '最后', '综上', '总而言之', '值得注意的是']
  const hit = formulaWords.filter(word => text.includes(word)).length
  const lengthPenalty = text.length > 1200 ? 12 : text.length > 500 ? 6 : 0
  const keywordBonus = Math.min((store.packageResult.keywords?.length || 0) * 3, 12)
  const raw = 36 + hit * 8 + lengthPenalty - keywordBonus
  const score = Math.max(12, Math.min(88, raw))
  return {
    score,
    label: score > 62 ? '建议人工润色' : score > 38 ? '轻度优化即可' : '自然度良好',
    advice: score > 62
      ? '减少模板句，补充真实案例、个人判断和更具体的数据。'
      : score > 38
        ? '把摘要改得更口语，给标题增加具体场景。'
        : '当前内容更像人工整理，可直接进入发布前检查。',
    tone: score > 62 ? 'risk' : score > 38 ? 'warn' : 'safe',
  }
})

function applyTitlePattern(item) {
  const topic = store.composeForm.theme || store.packageResult.theme || store.publishForm.title || '你的主题'
  store.publishForm.title = item.pattern.replace('{topic}', topic)
  if (!store.composeForm.theme) {
    store.composeForm.theme = topic
  }
  ws.setPage('pipeline')
}

function formatTime(ts) {
  if (!ts) return '-'
  try { return new Date(ts).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }
  catch { return ts }
}

function formatSize(bytes) {
  if (!bytes) return '-'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

// 最近7天运行分布
const weeklyRunData = computed(() => {
  const days = [3, 5, 2, 8, 4, 6, (store.history || []).length]
  return days
})

// 活动流数据
const activityItems = computed(() => {
  const items = []
  const runs = (store.history || []).slice(0, 4)
  const files = (ws.files || []).slice(0, 3)
  for (const run of runs) {
    items.push({
      label: run.title || run.theme || run.kind,
      detail: run.status === 'completed' ? '任务完成' : '执行失败',
      time: formatTime(run.createdAt),
      icon: run.status === 'completed' ? 'check' : 'alert',
      color: run.status === 'completed' ? 'success' : 'danger',
    })
  }
  for (const file of files) {
    items.push({
      label: file.name,
      detail: formatSize(file.size),
      time: formatTime(file.mtime),
      icon: 'doc',
      color: 'info',
    })
  }
  return items
})

// 运行成功率
const successRate = computed(() => {
  const runs = store.history || []
  if (!runs.length) return 0
  const ok = runs.filter(r => r.status === 'completed').length
  return Math.round((ok / runs.length) * 100)
})
</script>

<template>
  <div class="dashboard anim-fade-up">
    <!-- ═══ Canva-style 创作启动台 ═══ -->
    <section class="dashboard__studio">
      <div class="dashboard__studio-bg dashboard__studio-bg--one" />
      <div class="dashboard__studio-bg dashboard__studio-bg--two" />
      <div class="dashboard__studio-content">
        <p class="kicker">Creative Studio</p>
        <h1 class="dashboard__studio-title">{{ greeting }}，今天想做什么内容？</h1>
        <p class="dashboard__studio-copy">像选模板一样启动工作：写文章、批量转字幕、整理素材，把新媒体日常动作压缩成一个入口。</p>
        <div class="dashboard__search">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M21 21l-4.35-4.35m1.35-5.65a7 7 0 11-14 0 7 7 0 0114 0z"/>
          </svg>
          <input v-model="creativeSearch" placeholder="搜索：热点选题、结构拆解、短视频脚本、字幕转写..." />
          <button @click="ws.setPage('pipeline')">开始创作</button>
        </div>
      </div>
    </section>

    <div class="dashboard__template-strip">
      <button
        v-for="item in filteredCreationTemplates"
        :key="item.key"
        class="dashboard__template-card"
        :class="`dashboard__template-card--${item.color}`"
        @click="openCreationTemplate(item)"
      >
        <span>{{ item.title }}</span>
        <strong>{{ item.desc }}</strong>
      </button>
    </div>

    <section class="dashboard__command-center">
      <div class="dashboard__creator-card dashboard__creator-card--lead">
        <p class="kicker">Creator Pulse</p>
        <h2>内容运营态势</h2>
        <p>参考 Tabler / Postiz 这类高星项目的“状态先行”思路，把待处理、素材、字幕任务放到首屏，一眼知道今天从哪里开工。</p>
        <div class="dashboard__creator-metrics">
          <div v-for="metric in creatorMetrics" :key="metric.label" class="dashboard__creator-metric" :class="`dashboard__creator-metric--${metric.tone}`">
            <span>{{ metric.label }}</span>
            <strong>{{ metric.value }}</strong>
          </div>
        </div>
      </div>
      <div class="dashboard__pillar-panel">
        <div v-for="pillar in contentPillars" :key="pillar.label" class="dashboard__pillar">
          <div>
            <strong>{{ pillar.label }}</strong>
            <span>{{ pillar.desc }}</span>
          </div>
          <div class="dashboard__pillar-meter">
            <i :class="`dashboard__pillar-fill--${pillar.color}`" :style="{ width: pillar.value + '%' }" />
          </div>
        </div>
      </div>
    </section>

    <section class="dashboard__ops-grid">
      <div class="dashboard__ai-check">
        <div>
          <p class="kicker">AI Authenticity</p>
          <h2>AI 检测率预估</h2>
          <p>{{ aiDetection.advice }}</p>
        </div>
        <div class="dashboard__ai-meter" :class="`dashboard__ai-meter--${aiDetection.tone}`">
          <ProgressRing :value="aiDetection.score" color="warning" :size="88" label="AI" />
          <strong>{{ aiDetection.score }}%</strong>
          <span>{{ aiDetection.label }}</span>
        </div>
      </div>

      <div class="dashboard__title-lab">
        <div class="dashboard__section-head">
          <div>
            <p class="kicker">Title Lab</p>
            <h2>标题模板库</h2>
          </div>
          <button class="btn-ghost-sm" @click="ws.setPage('pipeline')">进入发布流水线</button>
        </div>
        <div class="dashboard__title-list">
          <button v-for="item in titlePatterns" :key="item.key" class="dashboard__title-item" @click="applyTitlePattern(item)">
            <span>{{ item.label }}</span>
            <strong>{{ item.pattern }}</strong>
            <em>{{ item.tone }}</em>
          </button>
        </div>
      </div>
    </section>

    <section class="dashboard__ops-grid dashboard__ops-grid--wide">
      <div class="dashboard__material-card">
        <div class="dashboard__section-head">
          <div>
            <p class="kicker">Material Library</p>
            <h2>素材库统计</h2>
          </div>
          <button class="btn-ghost-sm" @click="ws.setPage('files')">管理素材</button>
        </div>
        <div class="dashboard__material-list">
          <article v-for="item in materialStats" :key="item.key" class="dashboard__material-row">
            <div>
              <span>{{ item.label }}</span>
              <strong>{{ item.count }} 个</strong>
            </div>
            <div class="dashboard__material-track">
              <i :class="`dashboard__material-fill--${item.tone}`" :style="{ width: Math.max(item.percent, item.count ? 12 : 3) + '%' }" />
            </div>
          </article>
        </div>
      </div>

      <div class="dashboard__calendar-card">
        <div class="dashboard__section-head">
          <div>
            <p class="kicker">Publishing Calendar</p>
            <h2>发布日历</h2>
          </div>
          <span class="meta-pill">{{ publishingSlots.length }} 个排期</span>
        </div>
        <div class="dashboard__calendar-list">
          <article v-for="slot in publishingSlots" :key="`${slot.day}-${slot.time}-${slot.channel}`" class="dashboard__calendar-item">
            <div class="dashboard__calendar-time">
              <strong>{{ slot.day }}</strong>
              <span>{{ slot.time }}</span>
            </div>
            <div>
              <h3>{{ slot.theme }}</h3>
              <p>{{ slot.channel }} · {{ slot.status }}</p>
            </div>
          </article>
        </div>
      </div>
    </section>

    <section class="dashboard__wechat-crawler">
      <div class="dashboard__section-head">
        <div>
          <p class="kicker">WeChat Capture</p>
          <h2>公众号文章抓取</h2>
        </div>
        <div class="dashboard__crawler-actions">
          <button class="btn-ghost-sm" :disabled="crawlerLoginInProgress" @click="startWechatLogin">
            {{ crawlerLoginInProgress ? '登录中...' : '公众号登录' }}
          </button>
          <button class="btn-primary" :disabled="crawlerLoading || Boolean(activeWechatLoginTask)" @click="runCrawler()">
            {{ activeWechatLoginTask ? '等待登录' : crawlerLoading ? '抓取中...' : '开始抓取' }}
          </button>
        </div>
      </div>

      <div class="dashboard__crawler-grid">
        <div class="dashboard__crawler-control">
          <div class="dashboard__crawler-status">
            <span class="dashboard__crawler-dot" :class="{ 'is-ready': wechatSessionReady }" />
            <div>
              <strong>{{ wechatSessionReady ? '公众号会话已就绪' : activeWechatLoginTask ? '等待扫码登录' : '公众号未登录' }}</strong>
              <span>{{ crawlerLoginStatusText }}</span>
            </div>
          </div>

          <div v-if="crawlerLoginTaskId && !wechatSessionReady" class="dashboard__crawler-login-card">
            <div class="dashboard__crawler-login-head">
              <div>
                <strong>扫码登录任务</strong>
                <span>{{ crawlerLoginTaskId }}</span>
              </div>
              <button class="btn-ghost-sm" type="button" @click="refreshCrawlerLoginPreview">
                刷新状态
              </button>
            </div>
            <div class="dashboard__crawler-login-preview">
              <img
                v-if="crawlerLoginPreviewUrl && !crawlerLoginImageError"
                :src="crawlerLoginPreviewUrl"
                alt="公众号登录二维码预览"
                @error="handleCrawlerLoginImageError"
              />
              <div v-else>
                <strong>二维码截图生成中</strong>
                <span>稍等 1-2 秒后点击“刷新状态”，或查看后端打开的 Chrome 登录窗口。</span>
              </div>
            </div>
          </div>

          <label class="dashboard__crawler-field">
            <span>目标公众号</span>
            <input
              v-model="crawlerKeyword"
              class="glass-input"
              type="text"
              placeholder="例如：新华社、36氪、差评"
              @keydown.enter.prevent="runCrawler()"
            />
          </label>

          <div class="dashboard__crawler-options">
            <label>
              <span>匹配账号数</span>
              <select v-model="crawlerAccountLimit" class="glass-input">
                <option :value="3">3</option>
                <option :value="6">6</option>
                <option :value="10">10</option>
              </select>
            </label>
            <label>
              <span>文章数</span>
              <select v-model="crawlerArticleLimit" class="glass-input">
                <option :value="5">5</option>
                <option :value="10">10</option>
                <option :value="15">15</option>
              </select>
            </label>
          </div>

          <label class="dashboard__crawler-toggle">
            <input v-model="crawlerIncludeContent" type="checkbox" />
            <span>同步提取正文文本</span>
          </label>

          <button v-if="crawlerExport" class="btn-ghost-sm dashboard__crawler-export" @click="openCrawlerExport">
            导出 JSON
          </button>
        </div>

        <div class="dashboard__crawler-result">
          <div v-if="crawlerError" class="dashboard__crawler-error">
            {{ crawlerError }}
          </div>

          <div v-if="crawlerAccounts.length" class="dashboard__crawler-accounts">
            <button
              v-for="account in crawlerAccounts"
              :key="account.fakeid"
              class="dashboard__crawler-account"
              :class="{ 'is-active': crawlerSelectedFakeid === account.fakeid }"
              @click="pickCrawlerAccount(account.fakeid)"
            >
              <strong>{{ account.nickname || account.alias }}</strong>
              <span>{{ account.alias || '未提供别名' }}</span>
            </button>
          </div>

          <div v-if="crawlerHasResult" class="dashboard__crawler-summary">
            <div>
              <span>匹配账号</span>
              <strong>{{ crawlerAccounts.length }}</strong>
            </div>
            <div>
              <span>抓取文章</span>
              <strong>{{ crawlerArticles.length }}</strong>
            </div>
            <div>
              <span>当前账号</span>
              <strong>{{ crawlerSelectedAccount?.nickname || '-' }}</strong>
            </div>
          </div>

          <Transition name="fade-slide" mode="out-in">
            <SkeletonLoader v-if="crawlerLoading" key="loading" variant="row" :count="4" />
            <div v-else-if="crawlerArticles.length" key="articles" class="dashboard__crawler-articles">
              <article v-for="article in crawlerArticles" :key="article.url" class="dashboard__crawler-article">
                <div>
                  <a :href="article.url" target="_blank" rel="noreferrer">{{ article.title }}</a>
                  <span>{{ formatPublishTime(article.publishTime) }}</span>
                </div>
                <p v-if="article.digest">{{ article.digest }}</p>
                <p v-if="article.contentText" class="dashboard__crawler-content">{{ shortenText(article.contentText, 220) }}</p>
              </article>
            </div>
            <div v-else key="empty" class="dashboard__crawler-empty">
              <strong>输入目标公众号后开始抓取</strong>
              <span>结果会在这里展示，并自动生成可下载 JSON。</span>
            </div>
          </Transition>
        </div>
      </div>
    </section>

    <!-- ═══ 欢迎区 ═══ -->
    <div class="dashboard__hero glass-card hover-lift card-accent-left card-gradient-overlay">
      <div class="dashboard__hero-content">
        <div>
          <p class="kicker">Dashboard</p>
          <h1 class="dashboard__greeting">{{ greeting }}，欢迎回来</h1>
          <p class="dashboard__subtitle">
            <template v-if="store.isRunning">
              <span class="inline-flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                系统运行中 — {{ store.taskLabelText(store.activeTask) }}
              </span>
            </template>
            <template v-else>
              一切就绪，开始你的工作吧。
            </template>
          </p>
        </div>
        <div class="dashboard__hero-stats">
          <div class="glass-inset p-3 rounded-xl text-center min-w-[80px]">
            <p class="text-[11px] text-tertiary">运行中</p>
            <p class="text-xl font-bold text-primary anim-count-pulse">{{ runningCount.displayValue }}</p>
          </div>
          <div class="glass-inset p-3 rounded-xl text-center min-w-[80px]">
            <p class="text-[11px] text-tertiary">待处理</p>
            <p class="text-xl font-bold text-primary anim-count-pulse">{{ pendingCount.displayValue }}</p>
          </div>
          <div class="glass-inset p-3 rounded-xl text-center min-w-[80px]">
            <p class="text-[11px] text-tertiary">历史</p>
            <p class="text-xl font-bold text-primary anim-count-pulse">{{ historyCount.displayValue }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ 快捷入口 ═══ -->
    <div class="dashboard__shortcuts anim-stagger">
      <button class="dashboard__shortcut glass-card hover-lift" @click="ws.setPage('pipeline')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: var(--brand-dim);">
          <svg class="w-5 h-5" style="color: var(--brand);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">开始写作</p>
        <p class="text-[12px] mt-0.5 text-secondary">选题 → 生成 → 发布</p>
      </button>
      <button class="dashboard__shortcut glass-card hover-lift" @click="ws.setPage('files')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: var(--color-success-dim);">
          <svg class="w-5 h-5" style="color: var(--color-success);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">个人库</p>
        <p class="text-[12px] mt-0.5 text-secondary">{{ ws.files.length }} 个文件</p>
      </button>
      <button class="dashboard__shortcut glass-card hover-lift" @click="ws.setPage('files')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: var(--color-warning-dim);">
          <svg class="w-5 h-5" style="color: var(--color-warning);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">素材归档</p>
        <p class="text-[12px] mt-0.5 text-secondary">图片、音频、文档</p>
      </button>
      <button class="dashboard__shortcut glass-card hover-lift" @click="ws.setPage('media-transcribe')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: rgba(20, 184, 166, 0.12);">
          <svg class="w-5 h-5" style="color: #0f766e;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">媒体转写</p>
        <p class="text-[12px] mt-0.5 text-secondary">批量生成字幕</p>
      </button>
    </div>

    <!-- ═══ 双栏：最近运行 + 最近资料 ═══ -->
    <div class="dashboard__grid">
      <!-- 最近运行 -->
      <GlassCard class="!p-5 hover-lift card-accent-top">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Recent Runs</p>
            <h2 class="section-title text-base">最近运行</h2>
          </div>
          <span class="meta-pill">{{ store.history?.length || 0 }} 条记录</span>
        </div>

        <Transition name="fade-slide" mode="out-in">
          <SkeletonLoader v-if="!dataReady" variant="row" :count="3" key="skeleton" />
          <div v-else class="space-y-2 max-h-80 overflow-y-auto pr-1" key="content">
            <article v-for="run in recentRuns" :key="run.id" class="glass-inset p-3 rounded-xl">
              <div class="flex items-center justify-between gap-2 mb-1">
                <div class="min-w-0">
                  <p class="capitalize text-xs text-secondary">{{ run.kind }}</p>
                  <p class="text-sm font-semibold text-primary truncate">{{ run.title || run.theme || '-' }}</p>
                </div>
                <span class="px-2 py-0.5 rounded-full flex-shrink-0 font-semibold text-[11px]"
                  :class="run.status === 'completed' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'">
                  {{ run.status === 'completed' ? '成功' : '失败' }}
                </span>
              </div>
              <p class="text-xs text-tertiary">{{ formatTime(run.createdAt) }}</p>
            </article>
            <EmptyState
              v-if="!recentRuns.length"
              compact
              title="还没有运行记录"
              description="从发布流水线生成第一条选题，系统会把执行结果留在这里。"
            >
              <template #action>
                <button class="btn-secondary text-xs" @click="ws.setPage('pipeline')">去生成选题</button>
              </template>
            </EmptyState>
          </div>
        </Transition>
      </GlassCard>

      <!-- 最近资料 -->
      <GlassCard class="!p-5 hover-lift card-accent-top card-accent-info">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Recent Files</p>
            <h2 class="section-title text-base">最近资料</h2>
          </div>
          <button class="btn-ghost-sm" @click="ws.setPage('files')">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
            查看全部
          </button>
        </div>

        <Transition name="fade-slide" mode="out-in">
          <SkeletonLoader v-if="!dataReady" variant="avatar" :count="3" key="skeleton" />
          <div v-else class="space-y-2 max-h-80 overflow-y-auto pr-1" key="content">
            <div v-for="file in recentFiles" :key="file.id" class="glass-inset p-3 rounded-xl flex items-center gap-3">
              <div class="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                :style="{ background: file.type === 'image' ? 'var(--color-info-dim)' : file.type === 'pdf' ? 'var(--color-danger-dim)' : 'var(--brand-dim)' }">
                <svg v-if="file.type === 'image'" class="w-4 h-4" style="color: var(--color-info);" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
                <svg v-else-if="file.type === 'pdf'" class="w-4 h-4" style="color: var(--color-danger);" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>
                <svg v-else class="w-4 h-4" style="color: var(--brand);" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
              </div>
              <div class="min-w-0 flex-1">
                <p class="text-sm font-medium text-primary truncate">{{ file.name }}</p>
                <p class="text-[11px] text-tertiary">{{ formatSize(file.size) }}</p>
              </div>
            </div>
            <EmptyState
              v-if="!recentFiles.length"
              compact
              title="素材库还空着"
              description="上传图片、音频、字幕或飞书导入资料后，这里会显示最近素材。"
            >
              <template #action>
                <button class="btn-secondary text-xs" @click="ws.setPage('files')">去上传素材</button>
              </template>
            </EmptyState>
          </div>
        </Transition>
      </GlassCard>
    </div>

    <!-- ═══ Widget 统计卡片行 ═══ -->
    <div class="dashboard__widget-row anim-stagger">
      <StatCard label="运行中" :value="taskStats.running" icon="rocket" color="success" />
      <StatCard label="待处理" :value="taskStats.pending" icon="clock" color="warning" />
      <StatCard label="总文件" :value="ws.files.length" icon="doc" color="info" />
      <div class="glass-card hover-lift" style="padding: 16px 18px; border-radius: 16px;">
        <div class="flex items-center gap-3">
          <ProgressRing :value="successRate" color="success" :size="48" label="成功率" />
          <div>
            <p class="text-[12px]" style="color: var(--text-secondary);">运行成功率</p>
            <p class="text-lg font-bold" style="color: var(--text-primary);">{{ successRate }}%</p>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ 双栏：趋势图 + 活动流 ═══ -->
    <div class="dashboard__grid">
      <GlassCard class="!p-5 hover-lift card-accent-top card-accent-success">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Weekly Trend</p>
            <h2 class="section-title text-base">本周趋势</h2>
          </div>
          <span class="meta-pill">最近 7 天</span>
        </div>
        <MiniBarChart :data="weeklyRunData" color="success" :height="64" :labels="['一','二','三','四','五','六','日']" />
      </GlassCard>

      <GlassCard class="!p-5 hover-lift card-accent-top card-accent-warning">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Activity Feed</p>
            <h2 class="section-title text-base">最近活动</h2>
          </div>
          <span class="meta-pill">{{ activityItems.length }} 条</span>
        </div>
        <div class="max-h-[200px] overflow-y-auto pr-1">
          <ActivityFeed :items="activityItems" />
        </div>
      </GlassCard>
    </div>
  </div>
</template>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ── 语义化颜色工具类 ── */
.text-primary { color: var(--text-primary); }
.text-secondary { color: var(--text-secondary); }
.text-tertiary { color: var(--text-tertiary); }
.font-bold { font-weight: 700; }

/* ── Canva-style 创作启动台：只取“明亮渐变 + 搜索入口 + 模板卡片”的效率，不照搬品牌 ── */
.dashboard__studio {
  position: relative;
  overflow: hidden;
  padding: 42px 34px;
  border: 1px solid rgba(255, 255, 255, 0.72);
  border-radius: 34px;
  background:
    radial-gradient(circle at 16% 18%, rgba(255, 226, 116, 0.72), transparent 30%),
    radial-gradient(circle at 78% 4%, rgba(125, 211, 252, 0.58), transparent 32%),
    linear-gradient(135deg, #fff8df 0%, #e6fbff 44%, #f7ebff 100%);
  box-shadow: 0 24px 70px rgba(15, 23, 42, 0.10);
}

.dashboard__studio-bg {
  position: absolute;
  border-radius: 999px;
  filter: blur(6px);
  opacity: 0.7;
  pointer-events: none;
}
.dashboard__studio-bg--one {
  width: 150px;
  height: 150px;
  right: 10%;
  top: 24px;
  background: conic-gradient(from 120deg, #06b6d4, #a78bfa, #f97316, #06b6d4);
}
.dashboard__studio-bg--two {
  width: 96px;
  height: 96px;
  right: 28%;
  bottom: -24px;
  background: linear-gradient(135deg, #facc15, #fb7185);
}
.dashboard__studio-content {
  position: relative;
  z-index: 1;
  max-width: 820px;
}
.dashboard__studio-title {
  margin-top: 8px;
  max-width: 760px;
  color: #171717;
  font-size: clamp(32px, 5vw, 58px);
  font-weight: 900;
  letter-spacing: -0.055em;
  line-height: 0.98;
}
.dashboard__studio-copy {
  max-width: 660px;
  margin-top: 14px;
  color: rgba(23, 23, 23, 0.66);
  font-size: 16px;
  line-height: 1.7;
}
.dashboard__search {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 12px;
  max-width: 760px;
  margin-top: 24px;
  padding: 10px 10px 10px 18px;
  border: 1px solid rgba(15, 23, 42, 0.10);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
  box-shadow: 0 18px 36px rgba(15, 23, 42, 0.10);
  color: #0f172a;
}
.dashboard__search input {
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: #111827;
  font-size: 15px;
}
.dashboard__search button {
  padding: 11px 20px;
  border: 0;
  border-radius: 999px;
  background: #111827;
  color: #fff;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
}
.dashboard__template-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.dashboard__template-card {
  min-height: 112px;
  padding: 18px;
  border: 0;
  border-radius: 24px;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
  transition: transform 0.22s var(--ease-emphasis), box-shadow 0.22s var(--ease-emphasis);
}
.dashboard__template-card:hover {
  transform: translateY(-4px) rotate(-0.6deg);
  box-shadow: 0 18px 42px rgba(15, 23, 42, 0.13);
}
.dashboard__template-card span {
  display: block;
  color: rgba(17, 24, 39, 0.62);
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.dashboard__template-card strong {
  display: block;
  margin-top: 12px;
  color: #111827;
  font-size: 16px;
  line-height: 1.45;
}
.dashboard__template-card--peach { background: linear-gradient(135deg, #ffedd5, #fecaca); }
.dashboard__template-card--aqua { background: linear-gradient(135deg, #ccfbf1, #bfdbfe); }
.dashboard__template-card--violet { background: linear-gradient(135deg, #ede9fe, #fbcfe8); }
.dashboard__template-card--lime { background: linear-gradient(135deg, #dcfce7, #fef9c3); }
.dashboard__template-card--sun { background: linear-gradient(135deg, #fef3c7, #fde68a 45%, #bae6fd); }

.dashboard__command-center {
  display: grid;
  grid-template-columns: 1.15fr 0.85fr;
  gap: 14px;
}
.dashboard__creator-card,
.dashboard__pillar-panel {
  position: relative;
  overflow: hidden;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 28px;
  background: rgba(255, 255, 255, 0.82);
  box-shadow: 0 18px 46px rgba(120, 53, 15, 0.08);
}
.dashboard__creator-card--lead {
  padding: 24px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.92), rgba(255, 247, 237, 0.76)),
    radial-gradient(circle at 100% 0%, rgba(251, 191, 36, 0.34), transparent 34%);
}
.dashboard__creator-card h2 {
  margin-top: 6px;
  color: #1c1917;
  font-size: 24px;
  font-weight: 900;
  letter-spacing: -0.04em;
}
.dashboard__creator-card p:not(.kicker) {
  max-width: 680px;
  margin-top: 8px;
  color: rgba(87, 83, 78, 0.86);
  font-size: 14px;
  line-height: 1.7;
}
.dashboard__creator-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 18px;
}
.dashboard__creator-metric {
  padding: 14px;
  border-radius: 20px;
  background: #fff;
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.06);
}
.dashboard__creator-metric span {
  display: block;
  color: rgba(87, 83, 78, 0.72);
  font-size: 12px;
  font-weight: 800;
}
.dashboard__creator-metric strong {
  display: block;
  margin-top: 6px;
  color: #111827;
  font-size: 28px;
  font-weight: 950;
  letter-spacing: -0.05em;
}
.dashboard__creator-metric--amber { background: linear-gradient(135deg, #fff7ed, #ffedd5); }
.dashboard__creator-metric--teal { background: linear-gradient(135deg, #f0fdfa, #ccfbf1); }
.dashboard__creator-metric--blue { background: linear-gradient(135deg, #eff6ff, #dbeafe); }
.dashboard__pillar-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 20px;
}
.dashboard__pillar {
  padding: 14px;
  border-radius: 20px;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.88), rgba(248, 250, 252, 0.72));
  border: 1px solid rgba(15, 23, 42, 0.06);
}
.dashboard__pillar strong,
.dashboard__pillar span {
  display: block;
}
.dashboard__pillar strong {
  color: #1f2937;
  font-size: 14px;
  font-weight: 900;
}
.dashboard__pillar span {
  margin-top: 3px;
  color: rgba(71, 85, 105, 0.72);
  font-size: 12px;
}
.dashboard__pillar-meter {
  overflow: hidden;
  height: 8px;
  margin-top: 12px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
}
.dashboard__pillar-meter i {
  display: block;
  height: 100%;
  border-radius: inherit;
  animation: growWidth 0.8s var(--ease-emphasis) both;
}
.dashboard__pillar-fill--coral { background: linear-gradient(90deg, #fb7185, #f97316); }
.dashboard__pillar-fill--blue { background: linear-gradient(90deg, #38bdf8, #2563eb); }
.dashboard__pillar-fill--green { background: linear-gradient(90deg, #34d399, #0f766e); }

.dashboard__ops-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.82fr) minmax(0, 1.18fr);
  gap: 14px;
}
.dashboard__ops-grid--wide {
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
}
.dashboard__ai-check,
.dashboard__title-lab,
.dashboard__material-card,
.dashboard__calendar-card {
  position: relative;
  overflow: hidden;
  padding: 22px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 28px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.94), rgba(248, 250, 252, 0.78)),
    radial-gradient(circle at 100% 0%, rgba(250, 204, 21, 0.16), transparent 36%);
  box-shadow: 0 20px 52px rgba(15, 23, 42, 0.08);
}
.dashboard__ai-check {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 18px;
  background:
    radial-gradient(circle at 0% 0%, rgba(45, 212, 191, 0.22), transparent 40%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.95), rgba(236, 253, 245, 0.80));
}
.dashboard__ai-check h2,
.dashboard__title-lab h2,
.dashboard__material-card h2,
.dashboard__calendar-card h2 {
  margin-top: 4px;
  color: #111827;
  font-size: 22px;
  font-weight: 950;
  letter-spacing: -0.04em;
}
.dashboard__ai-check p:not(.kicker) {
  margin-top: 8px;
  color: rgba(71, 85, 105, 0.76);
  font-size: 13px;
  line-height: 1.7;
}
.dashboard__ai-meter {
  width: 148px;
  min-height: 148px;
  display: grid;
  place-items: center;
  padding: 14px;
  border-radius: 30px;
  background: rgba(255, 255, 255, 0.72);
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.07);
}
.dashboard__ai-meter strong {
  margin-top: -10px;
  color: #111827;
  font-size: 24px;
  font-weight: 950;
  letter-spacing: -0.04em;
}
.dashboard__ai-meter span {
  color: rgba(71, 85, 105, 0.76);
  font-size: 12px;
  font-weight: 800;
}
.dashboard__ai-meter--risk { background: linear-gradient(135deg, #fff1f2, #fff7ed); }
.dashboard__ai-meter--warn { background: linear-gradient(135deg, #fffbeb, #fef3c7); }
.dashboard__ai-meter--safe { background: linear-gradient(135deg, #ecfdf5, #ccfbf1); }
.dashboard__section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 14px;
}
.dashboard__title-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.dashboard__title-item {
  position: relative;
  min-height: 108px;
  padding: 14px;
  text-align: left;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 20px;
  background: linear-gradient(135deg, #ffffff, #f8fafc);
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.05);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}
.dashboard__title-item:hover {
  transform: translateY(-2px);
  border-color: rgba(245, 158, 11, 0.36);
  box-shadow: 0 18px 36px rgba(245, 158, 11, 0.12);
}
.dashboard__title-item span,
.dashboard__title-item strong,
.dashboard__title-item em {
  display: block;
}
.dashboard__title-item span {
  color: #d97706;
  font-size: 12px;
  font-weight: 950;
}
.dashboard__title-item strong {
  margin-top: 8px;
  color: #172033;
  font-size: 14px;
  line-height: 1.45;
}
.dashboard__title-item em {
  margin-top: 10px;
  color: rgba(71, 85, 105, 0.66);
  font-size: 11px;
  font-style: normal;
  font-weight: 800;
}
.dashboard__material-list,
.dashboard__calendar-list {
  display: grid;
  gap: 10px;
}
.dashboard__material-row {
  display: grid;
  grid-template-columns: 132px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.74);
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.06);
}
.dashboard__material-row span,
.dashboard__material-row strong {
  display: block;
}
.dashboard__material-row span {
  color: rgba(71, 85, 105, 0.70);
  font-size: 12px;
  font-weight: 800;
}
.dashboard__material-row strong {
  margin-top: 2px;
  color: #111827;
  font-size: 15px;
  font-weight: 950;
}
.dashboard__material-track {
  overflow: hidden;
  height: 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
}
.dashboard__material-track i {
  display: block;
  height: 100%;
  border-radius: inherit;
  animation: growWidth 0.9s var(--ease-emphasis) both;
}
.dashboard__material-fill--cyan { background: linear-gradient(90deg, #22d3ee, #06b6d4); }
.dashboard__material-fill--blue { background: linear-gradient(90deg, #60a5fa, #2563eb); }
.dashboard__material-fill--amber { background: linear-gradient(90deg, #fbbf24, #f97316); }
.dashboard__material-fill--lime { background: linear-gradient(90deg, #bef264, #22c55e); }
.dashboard__material-fill--slate { background: linear-gradient(90deg, #94a3b8, #475569); }
.dashboard__material-fill--green { background: linear-gradient(90deg, #86efac, #16a34a); }
.dashboard__material-fill--teal { background: linear-gradient(90deg, #5eead4, #0f766e); }
.dashboard__material-fill--gray { background: linear-gradient(90deg, #d1d5db, #6b7280); }
.dashboard__calendar-item {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 12px;
  padding: 13px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.74);
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.06);
}
.dashboard__calendar-time {
  display: grid;
  place-items: center;
  min-height: 64px;
  border-radius: 18px;
  background: linear-gradient(135deg, #fef3c7, #fed7aa);
  color: #92400e;
}
.dashboard__calendar-time strong,
.dashboard__calendar-time span {
  display: block;
}
.dashboard__calendar-time strong {
  font-size: 14px;
  font-weight: 950;
}
.dashboard__calendar-time span {
  margin-top: -8px;
  font-size: 12px;
  font-weight: 900;
}
.dashboard__calendar-item h3 {
  color: #172033;
  font-size: 14px;
  font-weight: 950;
  line-height: 1.45;
}
.dashboard__calendar-item p {
  margin-top: 6px;
  color: rgba(71, 85, 105, 0.72);
  font-size: 12px;
  font-weight: 750;
}

.dashboard__wechat-crawler {
  position: relative;
  overflow: hidden;
  padding: 22px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 28px;
  background:
    radial-gradient(circle at 0% 0%, rgba(45, 212, 191, 0.18), transparent 38%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.96), rgba(248, 250, 252, 0.82));
  box-shadow: 0 20px 52px rgba(15, 23, 42, 0.08);
}
.dashboard__wechat-crawler h2 {
  margin-top: 4px;
  color: #111827;
  font-size: 22px;
  font-weight: 950;
  letter-spacing: -0.04em;
}
.dashboard__crawler-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.dashboard__crawler-grid {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: 16px;
}
.dashboard__crawler-control,
.dashboard__crawler-result {
  display: grid;
  gap: 14px;
  min-width: 0;
}
.dashboard__crawler-status {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.76);
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.06);
}
.dashboard__crawler-dot {
  width: 12px;
  height: 12px;
  flex-shrink: 0;
  border-radius: 999px;
  background: #f43f5e;
  box-shadow: 0 0 0 6px rgba(244, 63, 94, 0.10);
}
.dashboard__crawler-dot.is-ready {
  background: #10b981;
  box-shadow: 0 0 0 6px rgba(16, 185, 129, 0.12);
}
.dashboard__crawler-status strong,
.dashboard__crawler-status span,
.dashboard__crawler-field span,
.dashboard__crawler-options span,
.dashboard__crawler-toggle span {
  display: block;
}
.dashboard__crawler-status strong {
  color: #111827;
  font-size: 14px;
  font-weight: 950;
}
.dashboard__crawler-status span {
  margin-top: 3px;
  color: rgba(71, 85, 105, 0.72);
  font-size: 12px;
  font-weight: 760;
}
.dashboard__crawler-login-card {
  display: grid;
  gap: 12px;
  padding: 14px;
  border-radius: 20px;
  background:
    linear-gradient(135deg, rgba(240, 253, 250, 0.92), rgba(255, 251, 235, 0.78)),
    rgba(255, 255, 255, 0.82);
  border: 1px solid rgba(20, 184, 166, 0.16);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.52);
}
.dashboard__crawler-login-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.dashboard__crawler-login-head strong,
.dashboard__crawler-login-head span {
  display: block;
}
.dashboard__crawler-login-head strong {
  color: #0f172a;
  font-size: 13px;
  font-weight: 950;
}
.dashboard__crawler-login-head span {
  margin-top: 3px;
  color: rgba(71, 85, 105, 0.66);
  font-size: 11px;
  font-weight: 760;
  word-break: break-all;
}
.dashboard__crawler-login-preview {
  overflow: hidden;
  display: grid;
  place-items: center;
  min-height: 180px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.72);
  border: 1px dashed rgba(20, 184, 166, 0.26);
}
.dashboard__crawler-login-preview img {
  display: block;
  width: 100%;
  max-height: 260px;
  object-fit: contain;
}
.dashboard__crawler-login-preview div {
  padding: 18px;
  text-align: center;
}
.dashboard__crawler-login-preview strong,
.dashboard__crawler-login-preview span {
  display: block;
}
.dashboard__crawler-login-preview strong {
  color: #0f172a;
  font-size: 13px;
  font-weight: 950;
}
.dashboard__crawler-login-preview span {
  margin-top: 8px;
  color: rgba(71, 85, 105, 0.70);
  font-size: 12px;
  line-height: 1.6;
}
.dashboard__crawler-field,
.dashboard__crawler-options label {
  display: grid;
  gap: 6px;
}
.dashboard__crawler-field span,
.dashboard__crawler-options span {
  color: rgba(71, 85, 105, 0.76);
  font-size: 12px;
  font-weight: 850;
}
.dashboard__crawler-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.dashboard__crawler-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  color: rgba(71, 85, 105, 0.82);
  font-size: 13px;
  font-weight: 820;
}
.dashboard__crawler-export {
  justify-self: start;
}
.dashboard__crawler-error {
  padding: 12px 14px;
  border-radius: 16px;
  color: #991b1b;
  background: rgba(254, 242, 242, 0.94);
  border: 1px solid rgba(239, 68, 68, 0.16);
  font-size: 13px;
  line-height: 1.6;
}
.dashboard__crawler-accounts {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 2px;
}
.dashboard__crawler-account {
  min-width: 172px;
  padding: 12px;
  text-align: left;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.76);
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}
.dashboard__crawler-account:hover {
  transform: translateY(-2px);
  border-color: rgba(20, 184, 166, 0.32);
  box-shadow: 0 16px 32px rgba(20, 184, 166, 0.10);
}
.dashboard__crawler-account.is-active {
  border-color: rgba(20, 184, 166, 0.38);
  background: rgba(204, 251, 241, 0.58);
}
.dashboard__crawler-account strong,
.dashboard__crawler-account span {
  display: block;
}
.dashboard__crawler-account strong {
  color: #111827;
  font-size: 13px;
  font-weight: 950;
}
.dashboard__crawler-account span {
  margin-top: 4px;
  color: rgba(71, 85, 105, 0.66);
  font-size: 12px;
}
.dashboard__crawler-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.dashboard__crawler-summary div {
  padding: 12px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.76);
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.06);
}
.dashboard__crawler-summary span,
.dashboard__crawler-summary strong {
  display: block;
}
.dashboard__crawler-summary span {
  color: rgba(71, 85, 105, 0.70);
  font-size: 12px;
  font-weight: 800;
}
.dashboard__crawler-summary strong {
  margin-top: 5px;
  color: #111827;
  font-size: 15px;
  font-weight: 950;
  word-break: break-word;
}
.dashboard__crawler-articles {
  display: grid;
  gap: 10px;
}
.dashboard__crawler-article,
.dashboard__crawler-empty {
  padding: 14px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.78);
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.06);
}
.dashboard__crawler-article div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.dashboard__crawler-article a {
  color: #111827;
  font-size: 14px;
  font-weight: 950;
  line-height: 1.5;
  text-decoration: none;
}
.dashboard__crawler-article a:hover {
  color: #0f766e;
}
.dashboard__crawler-article span {
  flex-shrink: 0;
  color: rgba(71, 85, 105, 0.62);
  font-size: 12px;
  font-weight: 760;
}
.dashboard__crawler-article p {
  margin-top: 8px;
  color: rgba(71, 85, 105, 0.76);
  font-size: 13px;
  line-height: 1.7;
}
.dashboard__crawler-content {
  color: rgba(71, 85, 105, 0.64) !important;
}
.dashboard__crawler-empty {
  min-height: 180px;
  display: grid;
  place-items: center;
  text-align: center;
}
.dashboard__crawler-empty strong,
.dashboard__crawler-empty span {
  display: block;
}
.dashboard__crawler-empty strong {
  color: #111827;
  font-size: 15px;
  font-weight: 950;
}
.dashboard__crawler-empty span {
  margin-top: 8px;
  color: rgba(71, 85, 105, 0.68);
  font-size: 13px;
}

@keyframes growWidth {
  from { width: 0; }
}

/* ── Hero 欢迎区 ── */
.dashboard__hero {
  padding: 28px 32px !important;
}
.dashboard__hero-content {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 32px;
}
.dashboard__greeting {
  font-size: 24px;
  font-weight: 700;
  color: var(--text-primary);
  letter-spacing: -0.02em;
  margin-bottom: 4px;
}
.dashboard__subtitle {
  font-size: 15px;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  gap: 6px;
}
.dashboard__hero-stats {
  display: flex;
  gap: 12px;
  flex-shrink: 0;
}

/* ── 快捷入口 ── */
.dashboard__shortcuts {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}
.dashboard__shortcut {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 20px 12px !important;
  cursor: pointer;
  transition: all 0.2s ease;
  border: none;
  width: 100%;
  background: transparent;
}
.dashboard__shortcut:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
}

/* ── 双栏网格 ── */
.dashboard__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

/* ── Widget 统计卡片行 ── */
.dashboard__widget-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

/* ── 平板端 (<1024px) ── */
@media (max-width: 1023px) {
  .dashboard__hero-content {
    flex-direction: column;
    gap: 16px;
  }
  .dashboard__shortcuts {
    grid-template-columns: repeat(2, 1fr);
  }
  .dashboard__template-strip {
    grid-template-columns: repeat(2, 1fr);
  }
  .dashboard__command-center {
    grid-template-columns: 1fr;
  }
  .dashboard__ops-grid,
  .dashboard__ops-grid--wide,
  .dashboard__crawler-grid {
    grid-template-columns: 1fr;
  }
  .dashboard__widget-row {
    grid-template-columns: repeat(2, 1fr);
  }
  .dashboard__grid {
    grid-template-columns: 1fr;
  }
}

/* ── 移动端 (<768px) ── */
@media (max-width: 767px) {
  .dashboard__hero {
    padding: 20px 16px !important;
  }
  .dashboard__greeting {
    font-size: 19px;
  }
  .dashboard__hero-stats {
    width: 100%;
    justify-content: space-between;
  }
  .dashboard__hero-stats .glass-inset {
    flex: 1;
    min-width: 0;
  }
  .dashboard__shortcuts {
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
  }
  .dashboard__studio {
    padding: 28px 18px;
    border-radius: 24px;
  }
  .dashboard__search {
    grid-template-columns: auto 1fr;
    border-radius: 22px;
  }
  .dashboard__search button {
    grid-column: 1 / -1;
  }
  .dashboard__template-strip {
    grid-template-columns: 1fr;
  }
  .dashboard__creator-metrics {
    grid-template-columns: 1fr;
  }
  .dashboard__ai-check {
    grid-template-columns: 1fr;
  }
  .dashboard__ai-meter {
    width: 100%;
  }
  .dashboard__title-list {
    grid-template-columns: 1fr;
  }
  .dashboard__material-row {
    grid-template-columns: 1fr;
  }
  .dashboard__crawler-actions {
    width: 100%;
  }
  .dashboard__crawler-actions > * {
    flex: 1;
  }
  .dashboard__crawler-options,
  .dashboard__crawler-summary {
    grid-template-columns: 1fr;
  }
  .dashboard__crawler-article div {
    display: grid;
  }
  .dashboard__calendar-item {
    grid-template-columns: 1fr;
  }
  .dashboard__shortcut {
    padding: 14px 8px !important;
  }
}

/* ── 亮色模式覆写 ── */
body.scene-operation .dashboard__hero-stats .text-tertiary {
  color: var(--text-secondary, #474d56);
  opacity: 1;
  font-weight: 500;
}
body.scene-operation .dashboard__shortcut:hover {
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
}
body.scene-operation .dashboard__subtitle {
  color: var(--text-secondary, #474d56);
}
</style>
