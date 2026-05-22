<script setup>
/**
 * DashboardView.vue
 * 工作看板 — 新媒体运营首页
 */
import { computed, ref } from 'vue'
import GlassCard from './ui/GlassCard.vue'
import SkeletonLoader from './ui/SkeletonLoader.vue'
import StatCard from './ui/widgets/StatCard.vue'
import MiniBarChart from './ui/widgets/MiniBarChart.vue'
import ProgressRing from './ui/widgets/ProgressRing.vue'
import ActivityFeed from './ui/widgets/ActivityFeed.vue'
import { useAppStore } from '../stores/app.js'
import { useWorkspaceStore } from '../stores/workspace.js'
import { useCountUp } from '../composables/useCountUp.js'
import { useToast } from '../composables/useToast.js'

const store = useAppStore()
const ws = useWorkspaceStore()
const toast = useToast()

const articleCrawlerSteps = [
  '先用当前工作台拉起公众号后台登录，保留长期会话。',
  '输入目标公众号名称，直接调用公众号后台搜索结果。',
  '抓取最近文章并导出 JSON，方便做素材归档、竞品跟踪和选题观察。',
]

const crawlerKeyword = ref('')
const crawlerSelectedFakeid = ref('')
const crawlerAccountLimit = ref(6)
const crawlerArticleLimit = ref(10)
const crawlerIncludeContent = ref(false)
const crawlerLoading = ref(false)
const crawlerLoginLoading = ref(false)
const crawlerResult = ref(null)
const crawlerError = ref('')

const dataReady = computed(() => !ws.filesLoading && store.history !== null)
const recentRuns = computed(() => (store.history || []).slice(0, 5))
const recentFiles = computed(() => (ws.files || []).slice(0, 6))
const crawlerAccounts = computed(() => crawlerResult.value?.accounts ?? [])
const crawlerArticles = computed(() => crawlerResult.value?.articles ?? [])
const crawlerSelectedAccount = computed(() => crawlerResult.value?.selectedAccount ?? null)
const crawlerExport = computed(() => crawlerResult.value?.export ?? null)
const crawlerHasResult = computed(() => crawlerAccounts.value.length > 0 || crawlerArticles.value.length > 0)
const wechatSessionReady = computed(() => store.serverState?.wechatProfileReady === true || store.sessionStatus === '已就绪')

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 12) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})

const taskStats = computed(() => {
  const pending = store.batchQueue?.filter(i => i.status === 'pending').length || 0
  const running = store.isRunning ? 1 : 0
  return { pending, running }
})

const runningCount = useCountUp(computed(() => taskStats.value.running))
const pendingCount = useCountUp(computed(() => taskStats.value.pending))
const historyCount = useCountUp(computed(() => store.history?.length || 0))

const weeklyRunData = computed(() => [3, 5, 2, 8, 4, 6, (store.history || []).length])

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

const successRate = computed(() => {
  const runs = store.history || []
  if (!runs.length) return 0
  const ok = runs.filter(r => r.status === 'completed').length
  return Math.round((ok / runs.length) * 100)
})

function formatTime(ts) {
  if (!ts) return '-'
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ts
  }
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

function formatSize(bytes) {
  if (!bytes) return '-'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function shortenText(value, max = 140) {
  const text = String(value ?? '').trim()
  if (!text) return ''
  return text.length > max ? `${text.slice(0, max)}...` : text
}

async function refreshRuntimeState() {
  await Promise.allSettled([store.fetchState(), store.fetchHistory()])
}

async function startWechatLogin() {
  crawlerLoginLoading.value = true
  try {
    const res = await fetch('/api/login', { method: 'POST' })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || `HTTP ${res.status}`)
    }
    toast.info('公众号登录窗口已打开，请在浏览器里完成扫码登录。', { duration: 4500 })
  } catch (error) {
    toast.error(`无法打开公众号登录：${error.message || error}`)
  } finally {
    crawlerLoginLoading.value = false
    await refreshRuntimeState()
  }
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
    const res = await fetch('/api/v1/wechat/crawl', {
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
</script>

<template>
  <div class="dashboard anim-fade-up">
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
      <button class="dashboard__shortcut glass-card hover-lift" @click="ws.setPage('cover')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: var(--color-info-dim);">
          <svg class="w-5 h-5" style="color: var(--color-info);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">生成封面</p>
        <p class="text-[12px] mt-0.5 text-secondary">Gemini AI 封面</p>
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
      <button class="dashboard__shortcut glass-card hover-lift" @click="ws.setPage('shared')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: var(--color-warning-dim);">
          <svg class="w-5 h-5" style="color: var(--color-warning);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">协作空间</p>
        <p class="text-[12px] mt-0.5 text-secondary">团队共享资源</p>
      </button>
    </div>

    <GlassCard class="dashboard__crawler hover-lift card-accent-top card-accent-warning">
      <div class="dashboard__crawler-head">
        <div>
          <p class="kicker">Native Capture</p>
          <h2 class="section-title text-base">公众号文章抓取</h2>
          <p class="dashboard__crawler-copy">
            这块现在直接使用站内能力完成公众号文章检索和 JSON 导出，不再依赖第三方授权后台。
          </p>
        </div>
        <div class="dashboard__crawler-actions">
          <button class="btn-ghost dashboard__crawler-ghost" :disabled="crawlerLoginLoading" @click="startWechatLogin">
            {{ crawlerLoginLoading ? '打开中…' : '公众号登录' }}
          </button>
          <button class="btn-primary dashboard__crawler-cta" :disabled="crawlerLoading" @click="runCrawler()">
            {{ crawlerLoading ? '抓取中…' : '开始抓取' }}
          </button>
        </div>
      </div>

      <div class="dashboard__crawler-body">
        <div class="dashboard__crawler-side">
          <div class="dashboard__crawler-status-card">
            <div class="dashboard__crawler-status-top">
              <span class="dashboard__crawler-status-dot" :class="{ 'is-ready': wechatSessionReady }" />
              <div>
                <p class="dashboard__crawler-status-label">公众号会话</p>
                <p class="dashboard__crawler-status-value">{{ wechatSessionReady ? '已就绪' : '未登录' }}</p>
              </div>
            </div>
            <p class="dashboard__crawler-status-copy">
              {{ wechatSessionReady ? '当前可以直接搜索公众号并抓取最近文章。' : '首次使用需要先点击“公众号登录”，在浏览器里完成扫码。' }}
            </p>
          </div>

          <ol class="dashboard__crawler-steps">
            <li v-for="(step, index) in articleCrawlerSteps" :key="step" class="dashboard__crawler-step">
              <span class="dashboard__crawler-index">0{{ index + 1 }}</span>
              <span class="dashboard__crawler-step-text">{{ step }}</span>
            </li>
          </ol>

          <div class="dashboard__crawler-note">
            <p class="dashboard__crawler-note-title">适用场景</p>
            <p class="dashboard__crawler-note-copy">
              适合做选题库、竞品跟踪、热点归档。文章正文提取默认关闭，打开后会额外抓取正文文本，速度会慢一些。
            </p>
          </div>
        </div>

        <div class="dashboard__crawler-main">
          <div class="dashboard__crawler-search">
            <label class="dashboard__crawler-field dashboard__crawler-field--grow">
              <span class="dashboard__crawler-field-label">目标公众号</span>
              <input
                v-model="crawlerKeyword"
                type="text"
                class="glass-input"
                placeholder="例如：新华社、36氪、差评"
                @keydown.enter.prevent="runCrawler()"
              />
            </label>
            <label class="dashboard__crawler-field">
              <span class="dashboard__crawler-field-label">匹配账号数</span>
              <select v-model="crawlerAccountLimit" class="glass-input">
                <option :value="3">3</option>
                <option :value="6">6</option>
                <option :value="10">10</option>
              </select>
            </label>
            <label class="dashboard__crawler-field">
              <span class="dashboard__crawler-field-label">文章数</span>
              <select v-model="crawlerArticleLimit" class="glass-input">
                <option :value="5">5</option>
                <option :value="10">10</option>
                <option :value="15">15</option>
              </select>
            </label>
          </div>

          <div class="dashboard__crawler-toolbar">
            <label class="dashboard__crawler-toggle">
              <input v-model="crawlerIncludeContent" type="checkbox" />
              <span>抓取正文文本</span>
            </label>
            <span class="meta-pill">
              {{ crawlerSelectedAccount ? `当前账号：${crawlerSelectedAccount.nickname}` : '等待检索' }}
            </span>
            <button v-if="crawlerExport" class="btn-ghost-sm" @click="openCrawlerExport">
              导出 JSON
            </button>
          </div>

          <div v-if="crawlerError" class="dashboard__crawler-feedback dashboard__crawler-feedback--error">
            {{ crawlerError }}
          </div>

          <div v-if="crawlerAccounts.length" class="dashboard__crawler-account-strip">
            <button
              v-for="account in crawlerAccounts"
              :key="account.fakeid"
              class="dashboard__crawler-account"
              :class="{ 'is-active': crawlerSelectedFakeid === account.fakeid }"
              @click="pickCrawlerAccount(account.fakeid)"
            >
              <div class="dashboard__crawler-account-name">{{ account.nickname || account.alias }}</div>
              <div class="dashboard__crawler-account-meta">
                {{ account.alias || '未提供别名' }}
              </div>
            </button>
          </div>

          <div v-if="crawlerHasResult" class="dashboard__crawler-summary">
            <div class="dashboard__crawler-summary-card">
              <span>匹配账号</span>
              <strong>{{ crawlerAccounts.length }}</strong>
            </div>
            <div class="dashboard__crawler-summary-card">
              <span>抓取文章</span>
              <strong>{{ crawlerArticles.length }}</strong>
            </div>
            <div class="dashboard__crawler-summary-card">
              <span>导出文件</span>
              <strong>{{ crawlerExport?.fileName || '未生成' }}</strong>
            </div>
          </div>

          <Transition name="fade-slide" mode="out-in">
            <div v-if="crawlerLoading" key="loading" class="dashboard__crawler-loading">
              <SkeletonLoader variant="row" :count="4" />
            </div>
            <div v-else-if="crawlerArticles.length" key="articles" class="dashboard__crawler-results">
              <article v-for="article in crawlerArticles" :key="article.url" class="dashboard__crawler-article">
                <div class="dashboard__crawler-article-top">
                  <div class="min-w-0">
                    <a
                      :href="article.url"
                      target="_blank"
                      rel="noreferrer"
                      class="dashboard__crawler-article-title"
                    >
                      {{ article.title }}
                    </a>
                    <p class="dashboard__crawler-article-meta">
                      {{ formatPublishTime(article.publishTime) }}
                      <span v-if="article.author"> · {{ article.author }}</span>
                    </p>
                  </div>
                  <span class="dashboard__crawler-article-chip">
                    {{ article.contentLength ? `${article.contentLength} 字` : '元数据' }}
                  </span>
                </div>
                <p v-if="article.digest" class="dashboard__crawler-article-digest">
                  {{ article.digest }}
                </p>
                <p v-if="article.contentText" class="dashboard__crawler-article-content">
                  {{ shortenText(article.contentText, 220) }}
                </p>
              </article>
            </div>
            <div v-else key="empty" class="dashboard__crawler-empty">
              <p class="dashboard__crawler-empty-title">原生抓取面板已就位</p>
              <p class="dashboard__crawler-empty-copy">
                先登录公众号后台，再输入目标公众号名称即可直接在站内拉取最近文章并导出 JSON。
              </p>
            </div>
          </Transition>
        </div>
      </div>
    </GlassCard>

    <div class="dashboard__grid">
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
                <span
                  class="px-2 py-0.5 rounded-full flex-shrink-0 font-semibold text-[11px]"
                  :class="run.status === 'completed' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'"
                >
                  {{ run.status === 'completed' ? '成功' : '失败' }}
                </span>
              </div>
              <p class="text-xs text-tertiary">{{ formatTime(run.createdAt) }}</p>
            </article>
            <p v-if="!recentRuns.length" class="text-xs text-center py-8 text-tertiary">暂无运行记录</p>
          </div>
        </Transition>
      </GlassCard>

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
              <div
                class="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                :style="{ background: file.type === 'image' ? 'var(--color-info-dim)' : file.type === 'pdf' ? 'var(--color-danger-dim)' : 'var(--brand-dim)' }"
              >
                <svg v-if="file.type === 'image'" class="w-4 h-4" style="color: var(--color-info);" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
                <svg v-else-if="file.type === 'pdf'" class="w-4 h-4" style="color: var(--color-danger);" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>
                <svg v-else class="w-4 h-4" style="color: var(--brand);" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
              </div>
              <div class="min-w-0 flex-1">
                <p class="text-sm font-medium text-primary truncate">{{ file.name }}</p>
                <p class="text-[11px] text-tertiary">{{ formatSize(file.size) }}</p>
              </div>
            </div>
            <p v-if="!recentFiles.length" class="text-xs text-center py-8 text-tertiary">暂无文件</p>
          </div>
        </Transition>
      </GlassCard>
    </div>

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

    <div class="dashboard__grid">
      <GlassCard class="!p-5 hover-lift card-accent-top card-accent-success">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Weekly Trend</p>
            <h2 class="section-title text-base">本周趋势</h2>
          </div>
          <span class="meta-pill">最近 7 天</span>
        </div>
        <MiniBarChart :data="weeklyRunData" color="success" :height="64" :labels="['一', '二', '三', '四', '五', '六', '日']" />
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

.text-primary { color: var(--text-primary); }
.text-secondary { color: var(--text-secondary); }
.text-tertiary { color: var(--text-tertiary); }
.font-bold { font-weight: 700; }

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

.dashboard__crawler {
  padding: 22px 24px !important;
}

.dashboard__crawler-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 18px;
}

.dashboard__crawler-copy {
  margin-top: 6px;
  max-width: 760px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.dashboard__crawler-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.dashboard__crawler-ghost {
  min-width: 112px;
}

.dashboard__crawler-cta {
  min-width: 132px;
}

.dashboard__crawler-body {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: 16px;
}

.dashboard__crawler-side {
  display: grid;
  gap: 14px;
}

.dashboard__crawler-status-card,
.dashboard__crawler-note {
  padding: 18px;
  border-radius: 16px;
  background:
    radial-gradient(circle at top right, rgba(240, 185, 11, 0.16), transparent 48%),
    rgba(0, 0, 0, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.dashboard__crawler-status-top {
  display: flex;
  align-items: center;
  gap: 12px;
}

.dashboard__crawler-status-dot {
  width: 12px;
  height: 12px;
  border-radius: 999px;
  background: rgba(244, 63, 94, 0.86);
  box-shadow: 0 0 0 6px rgba(244, 63, 94, 0.12);
  flex-shrink: 0;
}

.dashboard__crawler-status-dot.is-ready {
  background: rgba(16, 185, 129, 0.94);
  box-shadow: 0 0 0 6px rgba(16, 185, 129, 0.14);
}

.dashboard__crawler-status-label,
.dashboard__crawler-note-title {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-tertiary);
}

.dashboard__crawler-status-value {
  margin-top: 4px;
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
}

.dashboard__crawler-status-copy,
.dashboard__crawler-note-copy {
  margin-top: 10px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.dashboard__crawler-steps {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dashboard__crawler-step {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 14px;
  background:
    linear-gradient(135deg, rgba(240, 185, 11, 0.12), rgba(240, 185, 11, 0.03)),
    rgba(255, 255, 255, 0.02);
  border: 1px solid rgba(240, 185, 11, 0.12);
}

.dashboard__crawler-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  height: 34px;
  border-radius: 10px;
  background: rgba(240, 185, 11, 0.14);
  color: var(--brand);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
}

.dashboard__crawler-step-text {
  padding-top: 5px;
  font-size: 14px;
  line-height: 1.6;
  color: var(--text-primary);
}

.dashboard__crawler-main {
  display: grid;
  gap: 14px;
  min-width: 0;
}

.dashboard__crawler-search {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 132px 120px;
  gap: 12px;
}

.dashboard__crawler-field {
  display: grid;
  gap: 6px;
}

.dashboard__crawler-field--grow {
  min-width: 0;
}

.dashboard__crawler-field-label {
  font-size: 12px;
  color: var(--text-secondary);
}

.dashboard__crawler-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.dashboard__crawler-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-secondary);
}

.dashboard__crawler-feedback {
  padding: 12px 14px;
  border-radius: 12px;
  font-size: 13px;
  line-height: 1.6;
}

.dashboard__crawler-feedback--error {
  color: #fecaca;
  background: rgba(127, 29, 29, 0.22);
  border: 1px solid rgba(248, 113, 113, 0.18);
}

.dashboard__crawler-account-strip {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.dashboard__crawler-account {
  min-width: 180px;
  padding: 12px 14px;
  text-align: left;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.03);
  transition: all 0.2s ease;
}

.dashboard__crawler-account:hover {
  transform: translateY(-1px);
  border-color: rgba(240, 185, 11, 0.24);
}

.dashboard__crawler-account.is-active {
  background: rgba(240, 185, 11, 0.12);
  border-color: rgba(240, 185, 11, 0.28);
}

.dashboard__crawler-account-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
}

.dashboard__crawler-account-meta {
  margin-top: 4px;
  font-size: 12px;
  color: var(--text-tertiary);
}

.dashboard__crawler-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.dashboard__crawler-summary-card {
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.dashboard__crawler-summary-card span {
  display: block;
  font-size: 12px;
  color: var(--text-secondary);
}

.dashboard__crawler-summary-card strong {
  display: block;
  margin-top: 6px;
  font-size: 15px;
  color: var(--text-primary);
  word-break: break-word;
}

.dashboard__crawler-loading,
.dashboard__crawler-empty {
  min-height: 240px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 18px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0)),
    rgba(0, 0, 0, 0.16);
  padding: 18px;
}

.dashboard__crawler-empty {
  flex-direction: column;
  text-align: center;
  gap: 10px;
}

.dashboard__crawler-empty-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
}

.dashboard__crawler-empty-copy {
  max-width: 420px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.dashboard__crawler-results {
  display: grid;
  gap: 12px;
}

.dashboard__crawler-article {
  padding: 16px 18px;
  border-radius: 16px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.02)),
    rgba(0, 0, 0, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.dashboard__crawler-article-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.dashboard__crawler-article-title {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.6;
  color: var(--text-primary);
  text-decoration: none;
}

.dashboard__crawler-article-title:hover {
  color: var(--brand);
}

.dashboard__crawler-article-meta {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-tertiary);
}

.dashboard__crawler-article-chip {
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(240, 185, 11, 0.12);
  color: var(--brand);
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.dashboard__crawler-article-digest,
.dashboard__crawler-article-content {
  margin-top: 10px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.dashboard__crawler-article-content {
  color: var(--text-tertiary);
}

.dashboard__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.dashboard__widget-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

@media (max-width: 1023px) {
  .dashboard__hero-content {
    flex-direction: column;
    gap: 16px;
  }

  .dashboard__shortcuts {
    grid-template-columns: repeat(2, 1fr);
  }

  .dashboard__widget-row,
  .dashboard__crawler-summary {
    grid-template-columns: repeat(2, 1fr);
  }

  .dashboard__crawler-head,
  .dashboard__crawler-body,
  .dashboard__grid,
  .dashboard__crawler-search {
    grid-template-columns: 1fr;
  }

  .dashboard__crawler-actions {
    width: 100%;
  }

  .dashboard__crawler-actions > * {
    flex: 1;
  }
}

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

  .dashboard__crawler {
    padding: 18px 16px !important;
  }

  .dashboard__crawler-actions {
    flex-direction: column;
  }

  .dashboard__crawler-summary,
  .dashboard__widget-row {
    grid-template-columns: 1fr;
  }

  .dashboard__shortcut {
    padding: 14px 8px !important;
  }
}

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

body.scene-operation .dashboard__crawler-step {
  background:
    linear-gradient(135deg, rgba(14, 203, 129, 0.12), rgba(14, 203, 129, 0.03)),
    rgba(255, 255, 255, 0.86);
  border-color: rgba(14, 203, 129, 0.12);
}

body.scene-operation .dashboard__crawler-index {
  background: rgba(14, 203, 129, 0.12);
  color: #0ab874;
}

body.scene-operation .dashboard__crawler-status-card,
body.scene-operation .dashboard__crawler-note {
  background:
    radial-gradient(circle at top right, rgba(14, 203, 129, 0.16), transparent 48%),
    rgba(255, 255, 255, 0.9);
  border-color: rgba(0, 0, 0, 0.06);
}

body.scene-operation .dashboard__crawler-account,
body.scene-operation .dashboard__crawler-summary-card,
body.scene-operation .dashboard__crawler-loading,
body.scene-operation .dashboard__crawler-empty,
body.scene-operation .dashboard__crawler-article {
  background:
    linear-gradient(180deg, rgba(14, 203, 129, 0.04), rgba(255, 255, 255, 0)),
    rgba(255, 255, 255, 0.94);
  border-color: rgba(0, 0, 0, 0.08);
}

body.scene-operation .dashboard__crawler-account.is-active {
  background: rgba(14, 203, 129, 0.12);
  border-color: rgba(14, 203, 129, 0.24);
}

body.scene-operation .dashboard__crawler-article-chip {
  background: rgba(14, 203, 129, 0.12);
  color: #0ab874;
}

body.scene-operation .dashboard__crawler-feedback--error {
  color: #991b1b;
  background: rgba(254, 242, 242, 0.96);
  border-color: rgba(239, 68, 68, 0.16);
}
</style>
