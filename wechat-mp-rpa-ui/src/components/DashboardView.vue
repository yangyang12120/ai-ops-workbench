<script setup>
import { computed, onMounted, ref } from 'vue'
import GlassCard from './ui/GlassCard.vue'
import EmptyState from './ui/EmptyState.vue'
import { useAppStore } from '../stores/app.js'
import { useWorkspaceStore } from '../stores/workspace.js'
import { useCountUp } from '../composables/useCountUp.js'

const store = useAppStore()
const ws = useWorkspaceStore()
const handoffMessage = ref('')

onMounted(() => {
  store.loadCreatorWorkflow()
})

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 12) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})

const activeWechatLoginTask = computed(() => {
  const task = store.activeTask
  return ['login', 'wechat-login'].includes(task?.kind) && task?.status === 'running' ? task : null
})
const wechatSessionReady = computed(() => store.sessionStatus === '已就绪' && !activeWechatLoginTask.value)
const recentRuns = computed(() => (store.history || []).slice(0, 5))
const recentFiles = computed(() => (ws.files || []).slice(0, 5))
const taskStats = computed(() => ({
  running: store.isRunning ? 1 : 0,
  pending: store.batchQueue?.filter(item => item.status === 'pending').length || 0,
  history: store.history?.length || 0,
}))
const runningCount = useCountUp(computed(() => taskStats.value.running))
const pendingCount = useCountUp(computed(() => taskStats.value.pending))
const historyCount = useCountUp(computed(() => taskStats.value.history))
const fileCount = useCountUp(computed(() => ws.files.length))
const workflowStats = computed(() => {
  const hasDraft = Boolean(store.publishForm.content?.trim())
  const hasCover = Boolean(store.publishForm.generatedCoverPath || store.coverPreviewSrc || store.gptImagePrompt?.trim())
  const hasBrief = Boolean(store.composeForm.theme?.trim() || store.activeHotMaterial?.status === 'briefed')
  const hasPlatformDrafts = store.platformDrafts.length > 0
  const hasSchedule = store.publishSchedule.length > 0
  const steps = [
    { key: 'materials', label: '热点素材', detail: `${store.hotMaterials.length} 条素材`, ready: store.hotMaterials.length > 0 },
    { key: 'brief', label: '选题 Brief', detail: store.composeForm.theme || store.activeHotMaterial?.title || '等待提炼角度', ready: hasBrief },
    { key: 'draft', label: '主稿生成', detail: hasDraft ? store.publishForm.title || '草稿已回填' : '等待生成公众号长文', ready: hasDraft },
    { key: 'cover', label: '视觉物料', detail: hasCover ? '封面或提示词已准备' : '等待封面/分镜提示词', ready: hasCover },
    { key: 'platforms', label: '多平台拆稿', detail: hasPlatformDrafts ? `${store.platformDrafts.length} 个渠道版本` : '等待拆成视频号/小红书/朋友圈', ready: hasPlatformDrafts },
    { key: 'schedule', label: '发布排期', detail: hasSchedule ? `${store.publishSchedule.length} 个内容已排队` : '等待把平台稿加入排期', ready: hasSchedule },
  ]
  return {
    steps,
    readyCount: steps.filter(item => item.ready).length,
    total: steps.length,
  }
})
const workflowProgress = computed(() => Math.round((workflowStats.value.readyCount / workflowStats.value.total) * 100))
const nextActionQueue = computed(() => store.creatorNextActions.slice(0, 3))
const recentActionLogs = computed(() => store.creatorActionLogs.slice(0, 3))
const materialLibrary = computed(() => store.materialLibrarySummary)
const topStructuredMaterials = computed(() => store.structuredHotMaterials.slice(0, 4))
const weekScheduleView = computed(() => store.publishScheduleWeekView)
const secondTopicCandidates = computed(() => store.reviewSecondTopicCandidates.slice(0, 3))
const scheduleStats = computed(() => {
  const items = store.publishScheduleSorted
  const published = items.filter(item => item.status === 'published').length
  const planned = items.length - published
  const readiness = store.publishScheduleReadiness
  const review = store.publishReviewSummary
  const reuseCandidates = store.publishReuseCandidates
  return {
    items,
    preview: items.slice(0, 4),
    published,
    planned,
    readiness,
    review,
    reuseCandidates,
    next: store.nextPublishScheduleItem,
  }
})
const pillarCoverage = computed(() => store.contentPillarCoverage)
const pillarGaps = computed(() => store.contentPillarGaps.slice(0, 3))
const imageFiles = computed(() => (ws.files || []).filter((file) => {
  const name = String(file?.name || '').toLowerCase()
  const type = String(file?.type || '').toLowerCase()
  return type.includes('image') || /\.(png|jpe?g|gif|webp|svg)$/.test(name)
}))

const visualReadinessScore = computed(() => {
  const draftLength = store.publishForm.content?.trim().length || 0
  const hasCover = Boolean(store.publishForm.generatedCoverPath || store.coverPreviewSrc)
  let score = 0
  if (store.publishForm.title?.trim()) score += 15
  if (store.publishForm.digest?.trim()) score += 10
  if (draftLength >= 900) score += 25
  else if (draftLength >= 300) score += 14
  if (hasCover) score += 22
  else if (store.gptImagePrompt?.trim()) score += 12
  if (imageFiles.value.length >= 3) score += 16
  else if (imageFiles.value.length > 0) score += 8
  if (store.packageResult.keywords?.length) score += 7
  if (store.publishForm.contentType === 'markdown') score += 5
  return Math.min(score, 100)
})
const visualReadinessLabel = computed(() => {
  if (visualReadinessScore.value >= 78) return '可分发'
  if (visualReadinessScore.value >= 48) return '待补视觉'
  return '待成稿'
})

function createPillarGapBrief(gap) {
  store.addPillarGapMaterial(gap.key, 0, { applyToCompose: true })
  ws.setPage('pipeline')
}

function openNextAction(action) {
  store.queueCreatorAction(action)
  ws.setPage(action.targetPage || 'pipeline')
}

function openHotspotAiRecommendation() {
  window.dispatchEvent(new CustomEvent('copilot:feed-strategy', {
    detail: {
      strategyId: 'creator-ai-trend-frame',
      contextText: store.hotspotAiRecommendationPrompt,
    },
  }))
}

async function copyHotspotAiPrompt() {
  try {
    await navigator.clipboard.writeText(store.hotspotAiRecommendationPrompt)
    handoffMessage.value = 'AI 推荐提示词已复制'
  } catch {
    handoffMessage.value = '复制失败，请到流水线里手动复制'
  }
}

function openSecondTopic(candidate) {
  if (candidate?.scheduleId) {
    store.createSecondTopicFromReview(candidate.scheduleId, { applyToCompose: true })
  }
  ws.setPage('pipeline')
}

async function copyHandoffText() {
  try {
    await navigator.clipboard.writeText(store.creatorHandoffText)
    handoffMessage.value = '交接单已复制'
  } catch {
    handoffMessage.value = '复制失败，请到流水线里手动复制'
  }
}

const visualDistributionSlots = computed(() => {
  const draftLength = store.publishForm.content?.trim().length || 0
  const hasCover = Boolean(store.publishForm.generatedCoverPath || store.coverPreviewSrc)
  return [
    {
      key: 'cover',
      label: '公众号封面',
      state: hasCover ? '已绑定' : store.gptImagePrompt ? '可生成' : '待提示词',
      detail: hasCover ? '封面图已经进入发布表单' : '先生成或补一版封面提示词',
      ready: hasCover,
      page: 'pipeline',
      actionLabel: '去生成',
    },
    {
      key: 'body',
      label: '正文配图',
      state: draftLength >= 600 ? '可拆解' : '等草稿',
      detail: draftLength >= 600 ? '适合拆 3-5 张正文插图' : '正文达到 600 字后更稳',
      ready: draftLength >= 600,
      strategyId: 'creator-illustration-brief',
      actionLabel: '拆 brief',
    },
    {
      key: 'cards',
      label: '社交卡片',
      state: draftLength >= 900 ? '可分发' : '等长文',
      detail: '小红书轮播、朋友圈分享图、封面标题可一起拆',
      ready: draftLength >= 900,
      strategyId: 'creator-social-card-pack',
      actionLabel: '拆卡片',
    },
    {
      key: 'assets',
      label: '图片素材',
      state: `${imageFiles.value.length} 张`,
      detail: imageFiles.value.length ? '素材库已有可复用图片' : '素材库还缺图片底稿',
      ready: imageFiles.value.length > 0,
      page: 'files',
      actionLabel: '看素材',
    },
  ]
})

const materialStats = computed(() => {
  const stats = { doc: 0, image: 0, audio: 0, video: 0, other: 0 }
  for (const file of ws.files) {
    const name = String(file?.name || '').toLowerCase()
    const type = String(file?.type || '').toLowerCase()
    if (type.includes('image') || /\.(png|jpe?g|gif|webp|svg)$/.test(name)) stats.image += 1
    else if (type.includes('audio') || /\.(mp3|wav|m4a|aac|flac)$/.test(name)) stats.audio += 1
    else if (type.includes('video') || /\.(mp4|mov|avi|mkv|webm)$/.test(name)) stats.video += 1
    else if (type.includes('pdf') || type.includes('doc') || /\.(pdf|docx?|md|txt|wps)$/.test(name)) stats.doc += 1
    else stats.other += 1
  }
  return [
    { key: 'doc', label: '文档', value: stats.doc },
    { key: 'image', label: '图片', value: stats.image },
    { key: 'audio', label: '音频', value: stats.audio },
    { key: 'video', label: '视频', value: stats.video },
  ]
})

const publishingSlots = computed(() => [
  { label: '公众号', title: store.publishForm.title || store.composeForm.theme || '等待生成主推长文', state: store.publishForm.content ? '草稿已就绪' : '待写作' },
  { label: '下一条发布', title: scheduleStats.value.next?.title || '还没有排期内容', state: scheduleStats.value.next ? formatTime(scheduleStats.value.next.plannedFor) : '待排期' },
  { label: '素材', title: ws.files.length ? `${ws.files.length} 个素材可复用` : '素材库为空', state: ws.files.length ? '可整理' : '待上传' },
  { label: '登录', title: wechatSessionReady.value ? '公众号会话可复用' : activeWechatLoginTask.value ? '正在扫码登录' : '公众号未登录', state: wechatSessionReady.value ? '已就绪' : '需处理' },
])

function normalizeTimestamp(ts) {
  const text = String(ts || '').trim()
  const pathSafeMatch = text.match(/^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/)
  return pathSafeMatch
    ? `${pathSafeMatch[1]}T${pathSafeMatch[2]}:${pathSafeMatch[3]}:${pathSafeMatch[4]}.${pathSafeMatch[5]}Z`
    : text
}

function formatTime(ts) {
  if (!ts) return '-'
  const date = new Date(normalizeTimestamp(ts))
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function formatSize(bytes) {
  if (!bytes) return '-'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}

function buildVisualStrategyContext() {
  const draft = store.publishForm.content?.trim()
  return [
    `当前标题：${store.publishForm.title || '无'}`,
    `当前摘要：${store.publishForm.digest || '无'}`,
    `当前主题：${store.composeForm.theme || store.packageResult.theme || '无'}`,
    `封面提示词：${store.gptImagePrompt || '无'}`,
    `素材库图片数：${imageFiles.value.length}`,
    `草稿片段：${draft?.slice(0, 1600) || '暂无正文，请先基于主题规划视觉分发。'}`,
  ].join('\n')
}

function handleVisualSlot(slot) {
  if (slot.strategyId && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('copilot:feed-strategy', {
      detail: {
        strategyId: slot.strategyId,
        contextText: buildVisualStrategyContext(),
      },
    }))
    return
  }
  if (slot.page) ws.setPage(slot.page)
}
</script>

<template>
  <div class="dashboard dashboard--calm anim-fade-up">
    <section class="dashboard__hero">
      <div>
        <p class="kicker">Overview</p>
        <h1>{{ greeting }}，工作看板已精简</h1>
        <p>这里保留状态、登录态和下一步提示；选题写作、公众号抓取、素材库、媒体转写和排版都从左侧导航进入。</p>
      </div>
      <span class="dashboard__hero-note">操作入口已收纳到左侧</span>
    </section>

    <section class="dashboard__metrics">
      <article>
        <span>运行中</span>
        <strong>{{ runningCount.displayValue }}</strong>
      </article>
      <article>
        <span>待处理队列</span>
        <strong>{{ pendingCount.displayValue }}</strong>
      </article>
      <article>
        <span>历史任务</span>
        <strong>{{ historyCount.displayValue }}</strong>
      </article>
      <article>
        <span>素材文件</span>
        <strong>{{ fileCount.displayValue }}</strong>
      </article>
    </section>

    <GlassCard class="!p-6 hover-lift dashboard__workflow-card">
      <div class="dashboard__section-head">
        <div>
          <p class="kicker">Creator Workflow</p>
          <h2 class="section-title">本周内容流水线</h2>
          <p class="dashboard__copy">从热点素材到多平台分发，先看哪一环已经就绪，下一步直接进入创作台处理。</p>
        </div>
        <div class="dashboard__workflow-score">
          <strong>{{ workflowProgress }}%</strong>
          <span>{{ workflowStats.readyCount }}/{{ workflowStats.total }} 已就绪</span>
        </div>
      </div>
      <div class="dashboard__workflow-track">
        <span :style="{ width: `${workflowProgress}%` }" />
      </div>
      <div class="dashboard__workflow-steps">
        <article v-for="step in workflowStats.steps" :key="step.key" :class="{ 'is-ready': step.ready }">
          <span>{{ step.label }}</span>
          <strong>{{ step.ready ? '已就绪' : '待处理' }}</strong>
          <p>{{ step.detail }}</p>
        </article>
      </div>
      <div v-if="nextActionQueue.length" class="dashboard__next-queue">
        <div class="dashboard__next-queue-head">
          <strong>今天先做这几件</strong>
          <span>系统按当前流水线状态自动排序</span>
        </div>
        <article v-for="action in nextActionQueue" :key="action.key">
          <em>{{ action.stage }}</em>
          <div>
            <strong>{{ action.title }}</strong>
            <p>{{ action.detail }}</p>
          </div>
          <button type="button" @click="openNextAction(action)">{{ action.actionLabel }}</button>
        </article>
      </div>
      <div v-if="recentActionLogs.length" class="dashboard__action-log">
        <div class="dashboard__action-log-head">
          <strong>最近行动结果</strong>
          <div>
            <button type="button" @click="copyHandoffText">复制交接单</button>
            <button type="button" @click="store.clearCreatorActionLogs()">清空</button>
          </div>
        </div>
        <article v-for="log in recentActionLogs" :key="log.id">
          <span>{{ log.stage }}</span>
          <div>
            <strong>{{ log.title }}</strong>
            <p>{{ log.detail }}</p>
          </div>
        </article>
      </div>
      <div class="dashboard__workflow-actions">
        <button class="btn-primary" type="button" @click="ws.setPage('pipeline')">进入内容流水线</button>
        <button class="btn-ghost-sm" type="button" @click="copyHandoffText">复制今日交接单</button>
        <button class="btn-ghost-sm" type="button" @click="ws.setPage('files')">查看素材库</button>
        <span v-if="handoffMessage">{{ handoffMessage }}</span>
      </div>
    </GlassCard>

    <GlassCard class="!p-6 hover-lift dashboard__material-card">
      <div class="dashboard__section-head">
        <div>
          <p class="kicker">Material Library</p>
          <h2 class="section-title">结构化内容素材库</h2>
          <p class="dashboard__copy">素材按真实来源、栏目支柱和价值分整理，AI 推荐会直接读取这份上下文，不再靠临时任务卡传话。</p>
        </div>
        <div class="dashboard__material-score">
          <strong>{{ materialLibrary.total }}</strong>
          <span>{{ materialLibrary.highValue }} 条高价值</span>
        </div>
      </div>
      <div class="dashboard__material-stats">
        <article v-for="category in materialLibrary.categories" :key="category.key" :class="{ 'is-empty': category.count === 0 }">
          <span>{{ category.label }}</span>
          <strong>{{ category.count }}</strong>
        </article>
      </div>
      <div v-if="topStructuredMaterials.length" class="dashboard__material-list">
        <article v-for="item in topStructuredMaterials" :key="item.id">
          <div>
            <span>{{ item.source || '手动素材' }}</span>
            <strong>{{ item.title }}</strong>
          </div>
          <em>{{ item.valueScore }}/5</em>
        </article>
      </div>
      <div class="dashboard__ai-recommend">
        <div>
          <strong>热点 / AI 推荐</strong>
          <span>把素材库、栏目缺口、排期和复盘线索一次性喂给 AI 助手，让它只负责推荐选题，不制造任务卡。</span>
        </div>
        <button type="button" @click="openHotspotAiRecommendation">打开 AI 推荐</button>
        <button type="button" @click="copyHotspotAiPrompt">复制提示词</button>
      </div>
    </GlassCard>

    <GlassCard class="!p-6 hover-lift dashboard__schedule-card">
      <div class="dashboard__section-head">
        <div>
          <p class="kicker">Publishing Calendar</p>
          <h2 class="section-title">本周发布排期</h2>
          <p class="dashboard__copy">承接流水线里的平台稿，先排队、做发布前质检，再把发布后的阅读和互动回收到下一轮选题。</p>
        </div>
        <div class="dashboard__schedule-score">
          <strong>{{ scheduleStats.readiness.percent }}</strong>
          <span>质检完成度</span>
        </div>
      </div>
      <div class="dashboard__schedule-progress">
        <span :style="{ width: `${scheduleStats.readiness.percent}%` }" />
      </div>
      <div class="dashboard__week-view">
        <article v-for="day in weekScheduleView" :key="day.key" :class="{ 'is-today': day.isToday, 'is-empty': !day.items.length }">
          <header>
            <span>{{ day.label }} {{ day.day }}日</span>
            <strong>{{ day.items.length }}</strong>
          </header>
          <div v-if="day.items.length">
            <p v-for="item in day.items.slice(0, 2)" :key="item.id">{{ item.platform }} · {{ item.title }}</p>
          </div>
          <em v-else>留白</em>
        </article>
      </div>
      <div v-if="scheduleStats.preview.length" class="dashboard__schedule-list">
        <article
          v-for="item in scheduleStats.preview"
          :key="item.id"
          :class="{ 'is-published': item.status === 'published' }"
        >
          <div>
            <span>{{ item.platform }}</span>
            <strong>{{ item.title }}</strong>
            <p>{{ formatTime(item.plannedFor) }}</p>
            <small>质检 {{ store.getPublishChecklistProgress(item).done }}/{{ store.publishCheckItems.length }}</small>
            <small v-if="item.status === 'published'">复盘 {{ store.getScheduleReviewScore(item).score }}/100</small>
          </div>
          <em>{{ item.status === 'published' ? '已发布' : '待发布' }}</em>
        </article>
      </div>
      <EmptyState
        v-else
        compact
        title="排期还是空的"
        description="进入内容流水线，把多平台文案加入排期后会显示在这里。"
      />
      <div class="dashboard__workflow-actions">
        <button class="btn-primary" type="button" @click="ws.setPage('pipeline')">打开发布排期</button>
        <span>{{ scheduleStats.planned }} 个待发布 · {{ scheduleStats.published }} 个已发布</span>
      </div>
      <div class="dashboard__review-strip">
        <article>
          <span>复盘率</span>
          <strong>{{ scheduleStats.review.reviewRate }}%</strong>
        </article>
        <article>
          <span>总阅读</span>
          <strong>{{ scheduleStats.review.totalViews }}</strong>
        </article>
        <article>
          <span>总互动</span>
          <strong>{{ scheduleStats.review.totalEngagements }}</strong>
        </article>
        <article>
          <span>最佳内容</span>
          <strong>{{ scheduleStats.review.best?.title || '等待发布后复盘' }}</strong>
        </article>
      </div>
      <div v-if="scheduleStats.reuseCandidates.length" class="dashboard__reuse-candidates">
        <div class="dashboard__reuse-head">
          <strong>复用候选</strong>
          <span>把表现好的内容回流成下一轮选题</span>
        </div>
        <article v-for="item in scheduleStats.reuseCandidates.slice(0, 3)" :key="item.id">
          <div>
            <span>{{ item.platform }} · {{ item.reviewScore }}/100</span>
            <strong>{{ item.title }}</strong>
          </div>
          <button type="button" @click="ws.setPage('pipeline')">去回流</button>
        </article>
      </div>
      <div v-if="secondTopicCandidates.length" class="dashboard__second-topic">
        <div class="dashboard__reuse-head">
          <strong>复盘二次选题</strong>
          <span>表现数据和复盘备注自动生成下一轮选题</span>
        </div>
        <article v-for="candidate in secondTopicCandidates" :key="candidate.id">
          <div>
            <span>{{ candidate.platform }} · {{ candidate.reviewScore }}/100</span>
            <strong>{{ candidate.title }}</strong>
          </div>
          <button type="button" @click="openSecondTopic(candidate)">生成 Brief</button>
        </article>
      </div>
    </GlassCard>

    <GlassCard class="!p-6 hover-lift dashboard__pillar-card">
      <div class="dashboard__section-head">
        <div>
          <p class="kicker">Content Pillars</p>
          <h2 class="section-title">内容支柱覆盖</h2>
          <p class="dashboard__copy">把排期内容归到固定栏目里，看本周是否只追热点，还是形成稳定内容矩阵。</p>
        </div>
        <div class="dashboard__pillar-score">
          <strong>{{ pillarCoverage.percent }}</strong>
          <span>{{ pillarCoverage.covered }}/{{ pillarCoverage.total }} 栏目覆盖</span>
        </div>
      </div>
      <div class="dashboard__pillar-list">
        <article v-for="pillar in pillarCoverage.rows" :key="pillar.key" :class="{ 'is-covered': pillar.count > 0 }">
          <div>
            <span>{{ pillar.label }}</span>
            <strong>{{ pillar.count }}/{{ pillar.target }}</strong>
          </div>
          <i><b :style="{ width: `${pillar.percent}%` }" /></i>
          <em>{{ pillar.published }} 个已发布</em>
        </article>
      </div>
      <div v-if="pillarGaps.length" class="dashboard__pillar-gapbox">
        <div class="dashboard__pillar-gapbox-head">
          <strong>本周优先补位</strong>
          <span>按目标缺口自动推荐，点击后进入选题策划台</span>
        </div>
        <article v-for="gap in pillarGaps" :key="gap.key">
          <div>
            <span>{{ gap.label }} · 还差 {{ gap.gap }} 条</span>
            <strong>{{ gap.ideas[0]?.title || `${gap.label}补位选题` }}</strong>
            <em>{{ gap.ideas[0]?.angle || '补齐栏目覆盖，形成稳定内容矩阵' }}</em>
          </div>
          <button type="button" @click="createPillarGapBrief(gap)">生成 Brief</button>
        </article>
      </div>
    </GlassCard>

    <GlassCard class="!p-6 hover-lift dashboard__visual-card">
      <div class="dashboard__visual-head">
        <div>
          <p class="kicker">Visual Ops</p>
          <h2 class="section-title">视觉分发准备度</h2>
          <p class="dashboard__copy">把公众号封面、正文配图、社交卡片和素材库图片放在发布前一起检查。</p>
        </div>
        <div class="dashboard__visual-score">
          <strong>{{ visualReadinessScore }}</strong>
          <span>{{ visualReadinessLabel }}</span>
        </div>
      </div>
      <div class="dashboard__visual-progress">
        <span :style="{ width: `${visualReadinessScore}%` }" />
      </div>
      <div class="dashboard__visual-grid">
        <article v-for="slot in visualDistributionSlots" :key="slot.key" :class="{ 'is-ready': slot.ready }">
          <div>
            <span>{{ slot.label }}</span>
            <strong>{{ slot.state }}</strong>
            <p>{{ slot.detail }}</p>
          </div>
          <button type="button" @click="handleVisualSlot(slot)">{{ slot.actionLabel }}</button>
        </article>
      </div>
    </GlassCard>

    <section class="dashboard__layout">
      <GlassCard class="!p-6 hover-lift card-accent-top card-accent-success">
        <div class="dashboard__section-head">
          <div>
            <p class="kicker">Shared Session</p>
            <h2 class="section-title">公众号登录态</h2>
          </div>
          <span class="dashboard__session-pill" :class="{ 'is-ready': wechatSessionReady }">
            {{ wechatSessionReady ? '已就绪' : activeWechatLoginTask ? '扫码中' : '未登录' }}
          </span>
        </div>
        <p class="dashboard__copy">
          公众号文章抓取、发布流水线和公众号排版共用同一个后端浏览器会话。需要扫码时，从左侧进入“公众号抓取”完成一次登录即可。
        </p>
        <div class="dashboard__session-actions">
          <button class="btn-primary" type="button" @click="ws.setPage('wechat-capture')">打开公众号抓取</button>
          <button class="btn-ghost-sm" type="button" @click="store.fetchState()">刷新状态</button>
        </div>
      </GlassCard>

      <GlassCard class="!p-6 hover-lift">
        <div class="dashboard__section-head">
          <div>
            <p class="kicker">Next</p>
            <h2 class="section-title">下一步提示</h2>
          </div>
          <button class="btn-ghost-sm" type="button" @click="store.fetchHistory()">刷新</button>
        </div>
        <div class="dashboard__next-list">
          <article v-for="slot in publishingSlots" :key="slot.label">
            <span>{{ slot.label }}</span>
            <strong>{{ slot.title }}</strong>
            <em>{{ slot.state }}</em>
          </article>
        </div>
      </GlassCard>
    </section>

    <section class="dashboard__layout dashboard__layout--wide">
      <GlassCard class="!p-6 hover-lift">
        <div class="dashboard__section-head">
          <div>
            <p class="kicker">Materials</p>
            <h2 class="section-title">素材概览</h2>
          </div>
          <button class="btn-ghost-sm" type="button" @click="ws.setPage('files')">进入素材库</button>
        </div>
        <div class="dashboard__material-grid">
          <article v-for="item in materialStats" :key="item.key">
            <span>{{ item.label }}</span>
            <strong>{{ item.value }}</strong>
          </article>
        </div>
        <div v-if="recentFiles.length" class="dashboard__recent-files">
          <article v-for="file in recentFiles" :key="file.id || file.name">
            <strong>{{ file.name }}</strong>
            <span>{{ formatSize(file.size) }}</span>
          </article>
        </div>
        <EmptyState
          v-else
          compact
          title="素材库还没有文件"
          description="从左侧进入素材库，上传文档、图片或音视频。"
        />
      </GlassCard>

      <GlassCard class="!p-6 hover-lift">
        <div class="dashboard__section-head">
          <div>
            <p class="kicker">Recent</p>
            <h2 class="section-title">最近运行</h2>
          </div>
          <button class="btn-ghost-sm" type="button" @click="store.fetchHistory()">刷新</button>
        </div>
        <div class="dashboard__runs">
          <article v-for="run in recentRuns" :key="run.id">
            <div>
              <strong>{{ run.title || run.theme || run.command || run.kind || '-' }}</strong>
              <span>{{ formatTime(run.createdAt || run.startedAt || run.id) }}</span>
            </div>
            <em :class="{ 'is-ok': run.status === 'completed' || run.ok === true }">
              {{ run.status === 'completed' || run.ok === true ? '成功' : '失败' }}
            </em>
          </article>
        </div>
        <EmptyState
          v-if="!recentRuns.length"
          compact
          title="还没有运行记录"
          description="开始写作、抓取或转写后，记录会显示在这里。"
        />
      </GlassCard>
    </section>
  </div>
</template>

<style scoped>
.dashboard--calm {
  display: grid;
  gap: 16px;
}

.dashboard__hero {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  padding: 30px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 32px;
  background:
    radial-gradient(circle at 15% 0%, rgba(251, 191, 36, 0.36), transparent 34%),
    radial-gradient(circle at 100% 20%, rgba(45, 212, 191, 0.22), transparent 36%),
    rgba(255, 255, 255, 0.86);
  box-shadow: 0 20px 56px rgba(120, 53, 15, 0.08);
}

.dashboard__hero h1 {
  margin-top: 6px;
  max-width: 780px;
  color: #111827;
  font-size: clamp(30px, 4vw, 48px);
  font-weight: 950;
  letter-spacing: -0.055em;
  line-height: 1;
}

.dashboard__hero p:not(.kicker) {
  max-width: 720px;
  margin-top: 12px;
  color: rgba(71, 85, 105, 0.76);
  font-size: 15px;
  line-height: 1.7;
}

.dashboard__hero-note {
  flex-shrink: 0;
  padding: 12px 18px;
  border: 1px solid rgba(245, 158, 11, 0.16);
  border-radius: 999px;
  background: rgba(255, 247, 237, 0.82);
  color: #b45309;
  font-size: 14px;
  font-weight: 900;
}

.dashboard__metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.dashboard__metrics article,
.dashboard__material-grid article,
.dashboard__next-list article,
.dashboard__recent-files article,
.dashboard__runs article {
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.78);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.52);
}

.dashboard__metrics article {
  padding: 16px;
}

.dashboard__metrics span,
.dashboard__material-grid span,
.dashboard__next-list span,
.dashboard__recent-files span,
.dashboard__runs span {
  display: block;
  color: rgba(71, 85, 105, 0.66);
  font-size: 12px;
  font-weight: 850;
}

.dashboard__metrics strong {
  display: block;
  margin-top: 8px;
  color: #111827;
  font-size: 30px;
  font-weight: 950;
  letter-spacing: -0.05em;
}

.dashboard__workflow-card {
  overflow: hidden;
  background:
    radial-gradient(circle at 8% 0%, rgba(251, 191, 36, 0.26), transparent 34%),
    radial-gradient(circle at 94% 10%, rgba(20, 184, 166, 0.18), transparent 30%),
    rgba(255, 255, 255, 0.92);
}

.dashboard__workflow-score {
  display: grid;
  justify-items: end;
  min-width: 120px;
}

.dashboard__workflow-score strong {
  color: #111827;
  font-size: 36px;
  font-weight: 950;
  letter-spacing: -0.06em;
  line-height: 1;
}

.dashboard__workflow-score span {
  margin-top: 5px;
  color: #0f766e;
  font-size: 12px;
  font-weight: 950;
}

.dashboard__workflow-track {
  height: 10px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
}

.dashboard__workflow-track span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #f59e0b, #14b8a6);
  transition: width 0.26s ease;
}

.dashboard__workflow-steps {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
}

.dashboard__workflow-steps article {
  min-height: 118px;
  padding: 13px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.76);
}

.dashboard__workflow-steps article.is-ready {
  border-color: rgba(20, 184, 166, 0.24);
  background: rgba(240, 253, 250, 0.84);
}

.dashboard__workflow-steps span {
  color: rgba(71, 85, 105, 0.66);
  font-size: 12px;
  font-weight: 900;
}

.dashboard__workflow-steps strong {
  display: block;
  margin-top: 6px;
  color: #111827;
  font-size: 16px;
  font-weight: 950;
}

.dashboard__workflow-steps p {
  margin-top: 6px;
  color: rgba(71, 85, 105, 0.74);
  font-size: 12px;
  line-height: 1.45;
}

.dashboard__next-queue {
  display: grid;
  gap: 10px;
  margin-top: 16px;
  padding: 14px;
  border: 1px solid rgba(20, 184, 166, 0.2);
  border-radius: 22px;
  background:
    linear-gradient(135deg, rgba(240, 253, 250, 0.88), rgba(255, 251, 235, 0.82));
}

.dashboard__next-queue-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dashboard__next-queue-head strong {
  color: #111827;
  font-size: 14px;
  font-weight: 950;
}

.dashboard__next-queue-head span {
  color: rgba(71, 85, 105, 0.7);
  font-size: 12px;
  font-weight: 850;
}

.dashboard__next-queue article {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.84);
}

.dashboard__next-queue em {
  display: inline-grid;
  place-items: center;
  min-width: 48px;
  padding: 6px 9px;
  border-radius: 999px;
  background: rgba(20, 184, 166, 0.1);
  color: #0f766e;
  font-size: 11px;
  font-style: normal;
  font-weight: 950;
}

.dashboard__next-queue article strong {
  display: block;
  color: #111827;
  font-size: 14px;
  font-weight: 950;
}

.dashboard__next-queue article p {
  margin-top: 4px;
  color: rgba(71, 85, 105, 0.72);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.5;
}

.dashboard__next-queue button {
  padding: 8px 12px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(135deg, #14b8a6, #f59e0b);
  color: #fff;
  font-size: 12px;
  font-weight: 950;
  box-shadow: 0 12px 24px rgba(20, 184, 166, 0.18);
}

.dashboard__action-log {
  display: grid;
  gap: 9px;
  margin-top: 12px;
  padding: 13px;
  border: 1px solid rgba(34, 197, 94, 0.18);
  border-radius: 20px;
  background: rgba(240, 253, 244, 0.74);
}

.dashboard__action-log-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dashboard__action-log-head strong {
  color: #14532d;
  font-size: 13px;
  font-weight: 950;
}

.dashboard__action-log-head div {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: flex-end;
}

.dashboard__action-log-head button {
  padding: 5px 9px;
  border: 1px solid rgba(34, 197, 94, 0.18);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.72);
  color: #15803d;
  font-size: 11px;
  font-weight: 950;
}

.dashboard__action-log article {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 10px;
  padding: 10px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.72);
}

.dashboard__action-log article span {
  width: max-content;
  height: max-content;
  padding: 5px 8px;
  border-radius: 999px;
  background: rgba(34, 197, 94, 0.12);
  color: #15803d;
  font-size: 11px;
  font-weight: 950;
}

.dashboard__action-log article strong {
  display: block;
  color: #111827;
  font-size: 13px;
  font-weight: 950;
}

.dashboard__action-log article p {
  margin-top: 3px;
  color: rgba(71, 85, 105, 0.74);
  font-size: 12px;
  font-weight: 800;
}

.dashboard__workflow-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}

.dashboard__workflow-actions span {
  color: rgba(71, 85, 105, 0.66);
  font-size: 12px;
  font-weight: 850;
}

.dashboard__material-card {
  overflow: hidden;
  background:
    radial-gradient(circle at 9% 0%, rgba(245, 158, 11, 0.18), transparent 32%),
    radial-gradient(circle at 92% 8%, rgba(20, 184, 166, 0.16), transparent 30%),
    rgba(255, 255, 255, 0.9);
}

.dashboard__material-score {
  display: grid;
  justify-items: end;
  min-width: 118px;
}

.dashboard__material-score strong {
  color: #111827;
  font-size: 36px;
  font-weight: 950;
  letter-spacing: -0.06em;
  line-height: 1;
}

.dashboard__material-score span {
  margin-top: 5px;
  color: #b45309;
  font-size: 12px;
  font-weight: 950;
}

.dashboard__material-stats {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 9px;
  margin-bottom: 12px;
}

.dashboard__material-stats article {
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.76);
}

.dashboard__material-stats article.is-empty {
  opacity: 0.56;
}

.dashboard__material-stats span {
  display: block;
  color: rgba(71, 85, 105, 0.7);
  font-size: 11px;
  font-weight: 900;
}

.dashboard__material-stats strong {
  display: block;
  margin-top: 5px;
  color: #111827;
  font-size: 22px;
  font-weight: 950;
}

.dashboard__material-list {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 9px;
}

.dashboard__material-list article {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
  padding: 12px;
  border: 1px solid rgba(20, 184, 166, 0.14);
  border-radius: 18px;
  background: rgba(240, 253, 250, 0.7);
}

.dashboard__material-list span {
  display: block;
  overflow: hidden;
  color: #0f766e;
  font-size: 11px;
  font-weight: 900;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dashboard__material-list strong {
  display: block;
  margin-top: 4px;
  overflow: hidden;
  color: #111827;
  font-size: 13px;
  font-weight: 950;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dashboard__material-list em {
  display: inline-grid;
  place-items: center;
  min-width: 34px;
  height: 30px;
  border-radius: 999px;
  background: rgba(255, 247, 237, 0.92);
  color: #b45309;
  font-size: 11px;
  font-style: normal;
  font-weight: 950;
}

.dashboard__ai-recommend {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 10px;
  align-items: center;
  margin-top: 12px;
  padding: 14px;
  border: 1px solid rgba(245, 158, 11, 0.2);
  border-radius: 20px;
  background:
    linear-gradient(135deg, rgba(255, 251, 235, 0.9), rgba(236, 254, 255, 0.72));
}

.dashboard__ai-recommend strong {
  color: #111827;
  font-size: 14px;
  font-weight: 950;
}

.dashboard__ai-recommend span {
  display: block;
  margin-top: 4px;
  color: rgba(71, 85, 105, 0.72);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.45;
}

.dashboard__ai-recommend button {
  padding: 8px 12px;
  border: 1px solid rgba(20, 184, 166, 0.22);
  border-radius: 999px;
  background: rgba(240, 253, 250, 0.92);
  color: #0f766e;
  font-size: 12px;
  font-weight: 950;
}

.dashboard__ai-recommend button:first-of-type {
  border-color: transparent;
  background: linear-gradient(135deg, #14b8a6, #f59e0b);
  color: #fff;
  box-shadow: 0 12px 24px rgba(20, 184, 166, 0.16);
}

.dashboard__schedule-card {
  overflow: hidden;
  background:
    radial-gradient(circle at 10% 0%, rgba(20, 184, 166, 0.18), transparent 32%),
    radial-gradient(circle at 92% 14%, rgba(251, 191, 36, 0.24), transparent 34%),
    rgba(255, 255, 255, 0.9);
}

.dashboard__schedule-score {
  display: grid;
  place-items: center;
  min-width: 96px;
  min-height: 82px;
  border: 1px solid rgba(20, 184, 166, 0.18);
  border-radius: 26px;
  background: rgba(240, 253, 250, 0.82);
}

.dashboard__schedule-score strong {
  color: #0f766e;
  font-size: 36px;
  font-weight: 950;
  letter-spacing: -0.06em;
  line-height: 1;
}

.dashboard__schedule-score span {
  color: rgba(15, 118, 110, 0.74);
  font-size: 12px;
  font-weight: 950;
}

.dashboard__schedule-progress {
  height: 10px;
  overflow: hidden;
  margin-bottom: 14px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
}

.dashboard__schedule-progress span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #f59e0b, #14b8a6);
  box-shadow: 0 8px 18px rgba(20, 184, 166, 0.16);
  transition: width 0.26s ease;
}

.dashboard__week-view {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 14px;
}

.dashboard__week-view article {
  display: grid;
  gap: 8px;
  min-height: 126px;
  padding: 10px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.72);
}

.dashboard__week-view article.is-today {
  border-color: rgba(245, 158, 11, 0.34);
  background: rgba(255, 247, 237, 0.86);
}

.dashboard__week-view article.is-empty {
  opacity: 0.72;
}

.dashboard__week-view header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.dashboard__week-view header span {
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.dashboard__week-view header strong {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: rgba(20, 184, 166, 0.12);
  color: #0f766e;
  font-size: 12px;
  font-weight: 950;
}

.dashboard__week-view p {
  display: -webkit-box;
  margin: 0 0 6px;
  overflow: hidden;
  color: #111827;
  font-size: 11px;
  font-weight: 850;
  line-height: 1.35;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.dashboard__week-view em {
  align-self: center;
  color: rgba(71, 85, 105, 0.54);
  font-size: 12px;
  font-style: normal;
  font-weight: 850;
  text-align: center;
}

.dashboard__schedule-list {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.dashboard__schedule-list article {
  display: grid;
  align-content: space-between;
  min-height: 142px;
  padding: 14px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.78);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.62);
}

.dashboard__schedule-list article.is-published {
  border-color: rgba(16, 185, 129, 0.22);
  background: rgba(236, 253, 245, 0.82);
}

.dashboard__schedule-list span {
  display: block;
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.dashboard__schedule-list strong {
  display: block;
  margin-top: 7px;
  overflow: hidden;
  color: #111827;
  font-size: 15px;
  font-weight: 950;
  line-height: 1.25;
  text-overflow: ellipsis;
}

.dashboard__schedule-list p {
  margin-top: 7px;
  color: rgba(71, 85, 105, 0.72);
  font-size: 12px;
  font-weight: 850;
}

.dashboard__schedule-list small {
  display: inline-flex;
  width: max-content;
  margin-top: 9px;
  margin-right: 5px;
  padding: 3px 8px;
  border: 1px solid rgba(20, 184, 166, 0.16);
  border-radius: 999px;
  background: rgba(240, 253, 250, 0.78);
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.dashboard__review-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 9px;
  margin-top: 14px;
}

.dashboard__review-strip article {
  min-width: 0;
  padding: 12px;
  border: 1px solid rgba(245, 158, 11, 0.14);
  border-radius: 18px;
  background: rgba(255, 247, 237, 0.7);
}

.dashboard__review-strip span {
  display: block;
  color: rgba(120, 53, 15, 0.6);
  font-size: 11px;
  font-weight: 900;
}

.dashboard__review-strip strong {
  display: block;
  margin-top: 6px;
  overflow: hidden;
  color: #111827;
  font-size: 16px;
  font-weight: 950;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dashboard__reuse-candidates {
  display: grid;
  gap: 8px;
  margin-top: 12px;
  padding: 12px;
  border: 1px solid rgba(20, 184, 166, 0.14);
  border-radius: 20px;
  background: rgba(240, 253, 250, 0.72);
}

.dashboard__second-topic {
  display: grid;
  gap: 8px;
  margin-top: 12px;
  padding: 12px;
  border: 1px solid rgba(245, 158, 11, 0.18);
  border-radius: 20px;
  background: rgba(255, 247, 237, 0.74);
}

.dashboard__reuse-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dashboard__reuse-head strong {
  color: #0f766e;
  font-size: 13px;
  font-weight: 950;
}

.dashboard__reuse-head span {
  color: rgba(15, 118, 110, 0.68);
  font-size: 11px;
  font-weight: 850;
}

.dashboard__reuse-candidates article,
.dashboard__second-topic article {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  padding: 10px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.78);
}

.dashboard__reuse-candidates article span,
.dashboard__second-topic article span {
  display: block;
  color: #0f766e;
  font-size: 11px;
  font-weight: 900;
}

.dashboard__reuse-candidates article strong,
.dashboard__second-topic article strong {
  display: block;
  margin-top: 3px;
  overflow: hidden;
  color: #111827;
  font-size: 13px;
  font-weight: 950;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dashboard__reuse-candidates button,
.dashboard__second-topic button {
  padding: 6px 10px;
  border: 1px solid rgba(20, 184, 166, 0.22);
  border-radius: 999px;
  background: rgba(240, 253, 250, 0.92);
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.dashboard__second-topic button {
  border-color: transparent;
  background: linear-gradient(135deg, #f59e0b, #14b8a6);
  color: #fff;
}

.dashboard__pillar-card {
  overflow: hidden;
  background:
    radial-gradient(circle at 8% 0%, rgba(20, 184, 166, 0.18), transparent 32%),
    radial-gradient(circle at 90% 10%, rgba(245, 158, 11, 0.18), transparent 30%),
    rgba(255, 255, 255, 0.9);
}

.dashboard__pillar-score {
  display: grid;
  justify-items: end;
  min-width: 120px;
}

.dashboard__pillar-score strong {
  color: #111827;
  font-size: 34px;
  font-weight: 950;
  letter-spacing: -0.06em;
  line-height: 1;
}

.dashboard__pillar-score span {
  margin-top: 5px;
  color: #0f766e;
  font-size: 12px;
  font-weight: 950;
}

.dashboard__pillar-list {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}

.dashboard__pillar-list article {
  display: grid;
  gap: 9px;
  min-height: 128px;
  padding: 13px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.76);
}

.dashboard__pillar-list article.is-covered {
  border-color: rgba(20, 184, 166, 0.24);
  background: rgba(240, 253, 250, 0.82);
}

.dashboard__pillar-list span {
  color: rgba(71, 85, 105, 0.68);
  font-size: 12px;
  font-weight: 900;
}

.dashboard__pillar-list strong {
  display: block;
  margin-top: 5px;
  color: #111827;
  font-size: 22px;
  font-weight: 950;
}

.dashboard__pillar-list i {
  display: block;
  height: 8px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
}

.dashboard__pillar-list b {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #14b8a6, #f59e0b);
}

.dashboard__pillar-list em {
  color: #b45309;
  font-size: 11px;
  font-style: normal;
  font-weight: 900;
}

.dashboard__pillar-gapbox {
  display: grid;
  gap: 10px;
  margin-top: 16px;
  padding: 14px;
  border: 1px solid rgba(245, 158, 11, 0.22);
  border-radius: 22px;
  background:
    linear-gradient(135deg, rgba(255, 251, 235, 0.92), rgba(240, 253, 250, 0.86));
}

.dashboard__pillar-gapbox-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dashboard__pillar-gapbox-head strong {
  color: #111827;
  font-size: 14px;
  font-weight: 950;
}

.dashboard__pillar-gapbox-head span {
  color: rgba(71, 85, 105, 0.72);
  font-size: 12px;
  font-weight: 800;
}

.dashboard__pillar-gapbox article {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.82);
}

.dashboard__pillar-gapbox article span {
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.dashboard__pillar-gapbox article strong {
  display: block;
  margin-top: 4px;
  color: #111827;
  font-size: 14px;
  font-weight: 950;
}

.dashboard__pillar-gapbox article em {
  display: block;
  margin-top: 4px;
  color: rgba(71, 85, 105, 0.78);
  font-size: 12px;
  font-style: normal;
  font-weight: 800;
}

.dashboard__pillar-gapbox button {
  flex: 0 0 auto;
  padding: 8px 12px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(135deg, #f59e0b, #14b8a6);
  color: #fff;
  font-size: 12px;
  font-weight: 950;
  box-shadow: 0 12px 24px rgba(20, 184, 166, 0.18);
}

@media (max-width: 760px) {
  .dashboard__pillar-gapbox-head,
  .dashboard__pillar-gapbox article {
    flex-direction: column;
    align-items: flex-start;
  }
}

.dashboard__schedule-list em {
  width: max-content;
  margin-top: 12px;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(254, 243, 199, 0.86);
  color: #b45309;
  font-size: 11px;
  font-style: normal;
  font-weight: 950;
}

.dashboard__schedule-list article.is-published em {
  background: rgba(209, 250, 229, 0.86);
  color: #047857;
}

.dashboard__visual-card {
  overflow: hidden;
  background:
    radial-gradient(circle at 0% 0%, rgba(6, 182, 212, 0.16), transparent 32%),
    radial-gradient(circle at 88% 12%, rgba(245, 158, 11, 0.22), transparent 30%),
    rgba(255, 255, 255, 0.9);
}

.dashboard__visual-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
}

.dashboard__visual-score {
  display: grid;
  place-items: center;
  min-width: 104px;
  min-height: 104px;
  border: 1px solid rgba(245, 158, 11, 0.20);
  border-radius: 30px;
  background: linear-gradient(145deg, rgba(255, 247, 237, 0.94), rgba(236, 254, 255, 0.76));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72);
}

.dashboard__visual-score strong {
  color: #111827;
  font-size: 38px;
  font-weight: 950;
  letter-spacing: -0.06em;
  line-height: 1;
}

.dashboard__visual-score span {
  color: #b45309;
  font-size: 12px;
  font-weight: 950;
}

.dashboard__visual-progress {
  height: 10px;
  overflow: hidden;
  margin-top: 16px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
}

.dashboard__visual-progress span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #f59e0b, #06b6d4);
  box-shadow: 0 8px 20px rgba(6, 182, 212, 0.22);
  transition: width 0.32s ease;
}

.dashboard__visual-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
}

.dashboard__visual-grid article {
  display: grid;
  gap: 12px;
  align-content: space-between;
  min-height: 152px;
  padding: 14px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.76);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.64);
}

.dashboard__visual-grid article.is-ready {
  border-color: rgba(16, 185, 129, 0.22);
  background: rgba(236, 253, 245, 0.82);
}

.dashboard__visual-grid span {
  display: block;
  color: rgba(71, 85, 105, 0.66);
  font-size: 12px;
  font-weight: 850;
}

.dashboard__visual-grid strong {
  display: block;
  margin-top: 5px;
  color: #111827;
  font-size: 18px;
  font-weight: 950;
}

.dashboard__visual-grid p {
  margin-top: 6px;
  color: rgba(71, 85, 105, 0.76);
  font-size: 12px;
  line-height: 1.45;
}

.dashboard__visual-grid button {
  width: max-content;
  padding: 6px 10px;
  border: 1px solid rgba(245, 158, 11, 0.28);
  border-radius: 999px;
  background: rgba(255, 247, 237, 0.92);
  color: #b45309;
  font-size: 12px;
  font-weight: 900;
}

.dashboard__layout {
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
  gap: 16px;
  align-items: start;
}

.dashboard__layout--wide {
  grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
}

.dashboard__section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 14px;
}

.dashboard__session-pill {
  padding: 5px 10px;
  border: 1px solid rgba(245, 158, 11, 0.20);
  border-radius: 999px;
  background: rgba(254, 243, 199, 0.84);
  color: #b45309;
  font-size: 12px;
  font-weight: 950;
}

.dashboard__session-pill.is-ready {
  border-color: rgba(16, 185, 129, 0.18);
  background: rgba(209, 250, 229, 0.82);
  color: #047857;
}

.dashboard__copy {
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.7;
}

.dashboard__session-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.dashboard__material-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.dashboard__material-grid article {
  padding: 14px;
}

.dashboard__material-grid strong {
  display: block;
  margin-top: 7px;
  color: #111827;
  font-size: 24px;
  font-weight: 950;
}

.dashboard__recent-files,
.dashboard__next-list,
.dashboard__runs {
  display: grid;
  gap: 8px;
  margin-top: 14px;
}

.dashboard__recent-files article,
.dashboard__next-list article,
.dashboard__runs article {
  padding: 12px;
}

.dashboard__recent-files strong,
.dashboard__next-list strong,
.dashboard__runs strong {
  display: block;
  overflow: hidden;
  color: #111827;
  font-size: 13px;
  font-weight: 920;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dashboard__next-list em,
.dashboard__runs em {
  display: inline-flex;
  width: max-content;
  margin-top: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(254, 243, 199, 0.86);
  color: #b45309;
  font-size: 11px;
  font-style: normal;
  font-weight: 900;
}

.dashboard__runs article {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dashboard__runs em {
  margin-top: 0;
  flex-shrink: 0;
  background: rgba(254, 226, 226, 0.86);
  color: #be123c;
}

.dashboard__runs em.is-ok {
  background: rgba(209, 250, 229, 0.86);
  color: #047857;
}

@media (max-width: 1023px) {
  .dashboard__layout,
  .dashboard__layout--wide,
  .dashboard__metrics,
  .dashboard__workflow-steps,
  .dashboard__schedule-list,
  .dashboard__review-strip,
  .dashboard__pillar-list,
  .dashboard__visual-grid,
  .dashboard__material-stats,
  .dashboard__material-list,
  .dashboard__week-view {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 767px) {
  .dashboard__hero,
  .dashboard__section-head,
  .dashboard__runs article,
  .dashboard__visual-head,
  .dashboard__reuse-head,
  .dashboard__reuse-candidates article,
  .dashboard__second-topic article,
  .dashboard__ai-recommend {
    display: grid;
  }

  .dashboard__layout,
  .dashboard__layout--wide,
  .dashboard__metrics,
  .dashboard__workflow-steps,
  .dashboard__material-grid,
  .dashboard__schedule-list,
  .dashboard__review-strip,
  .dashboard__pillar-list,
  .dashboard__visual-grid,
  .dashboard__material-stats,
  .dashboard__material-list,
  .dashboard__week-view {
    grid-template-columns: 1fr;
  }

  .dashboard__workflow-score {
    justify-items: start;
  }

  .dashboard__pillar-score {
    justify-items: start;
  }

  .dashboard__ai-recommend button {
    width: max-content;
  }
}
</style>
