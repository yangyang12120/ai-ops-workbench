import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useWorkspaceStore } from './workspace.js'
import { cachedJsonFetch } from '../services/requestCache.js'

const SETTINGS_KEY = 'wechat-mp-rpa.api-settings.v1'
const CREATOR_WORKFLOW_KEY = 'wechat-mp-rpa.creator-workflow.v1'

function createWorkflowId(prefix = 'item') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function normalizeHotMaterial(input = {}) {
  const title = String(input.title || '').trim()
  const rawText = String(input.rawText || input.text || input.summary || '').trim()
  return {
    id: input.id || createWorkflowId('hot'),
    title: title || rawText.slice(0, 32) || '未命名素材',
    source: String(input.source || '').trim(),
    rawText,
    tags: Array.isArray(input.tags) ? input.tags.slice(0, 6) : [],
    status: input.status || 'inbox',
    createdAt: input.createdAt || new Date().toISOString(),
  }
}

const PLATFORM_PUBLISH_SLOTS = {
  '公众号摘要': { days: 1, hour: 20, minute: 30 },
  '视频号口播': { days: 2, hour: 12, minute: 20 },
  '小红书笔记': { days: 2, hour: 21, minute: 10 },
  '朋友圈短文': { days: 1, hour: 18, minute: 40 },
}

const PUBLISH_CHECK_ITEMS = [
  { key: 'facts', label: '事实/来源已核对' },
  { key: 'risk', label: '风险提示已补齐' },
  { key: 'cta', label: '互动/行动提示明确' },
  { key: 'assets', label: '封面/配图/口播物料就绪' },
]

const CONTENT_PILLARS = [
  { key: 'market-hotspot', label: '市场热点', target: 3 },
  { key: 'ai-tools', label: 'AI 工具', target: 2 },
  { key: 'commodity-research', label: '期货品种', target: 2 },
  { key: 'creator-method', label: '运营方法', target: 2 },
  { key: 'community-story', label: '社群故事', target: 1 },
]

const REVIEW_METRIC_KEYS = ['views', 'engagements', 'saves', 'comments']

function toMetricNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? Math.round(number) : 0
}

function getSuggestedPublishTime(platform = '', sequence = 0) {
  const slot = PLATFORM_PUBLISH_SLOTS[platform] || { days: 1, hour: 19, minute: 30 }
  const date = new Date()
  date.setDate(date.getDate() + slot.days + Math.floor(sequence / 4))
  date.setHours(slot.hour, slot.minute, 0, 0)
  return date.toISOString()
}

function normalizePublishScheduleItem(input = {}) {
  const title = String(input.title || '').trim()
  const platform = String(input.platform || '').trim()
  const checks = typeof input.checks === 'object' && input.checks
    ? input.checks
    : {}
  const metrics = typeof input.metrics === 'object' && input.metrics
    ? input.metrics
    : {}
  return {
    id: input.id || createWorkflowId('schedule'),
    platform: platform || '待定渠道',
    title: title || '待命名内容',
    body: String(input.body || input.content || '').trim(),
    pillar: CONTENT_PILLARS.some(item => item.key === input.pillar) ? input.pillar : 'market-hotspot',
    plannedFor: input.plannedFor || getSuggestedPublishTime(platform),
    status: input.status || 'planned',
    checks: PUBLISH_CHECK_ITEMS.reduce((acc, item) => {
      acc[item.key] = Boolean(checks[item.key])
      return acc
    }, {}),
    packageNote: String(input.packageNote || '').trim(),
    metrics: REVIEW_METRIC_KEYS.reduce((acc, key) => {
      acc[key] = toMetricNumber(metrics[key])
      return acc
    }, {}),
    reviewNote: String(input.reviewNote || '').trim(),
    reuseAction: input.reuseAction || '',
    sourceDraftPlatform: input.sourceDraftPlatform || platform || '',
    createdAt: input.createdAt || new Date().toISOString(),
    updatedAt: input.updatedAt || input.createdAt || new Date().toISOString(),
  }
}

function getPublishChecklistProgress(item = {}) {
  const checks = item.checks || {}
  const done = PUBLISH_CHECK_ITEMS.filter(check => Boolean(checks[check.key])).length
  return {
    done,
    total: PUBLISH_CHECK_ITEMS.length,
    percent: Math.round((done / PUBLISH_CHECK_ITEMS.length) * 100),
  }
}

function getScheduleReviewScore(item = {}) {
  const metrics = item.metrics || {}
  const views = toMetricNumber(metrics.views)
  const engagements = toMetricNumber(metrics.engagements)
  const saves = toMetricNumber(metrics.saves)
  const comments = toMetricNumber(metrics.comments)
  const engagementRate = views > 0 ? Math.round(((engagements + saves + comments) / views) * 1000) / 10 : 0
  const score = Math.min(100, Math.round(
    Math.min(views / 1000, 1) * 35 +
    Math.min((engagements + comments) / 80, 1) * 35 +
    Math.min(saves / 40, 1) * 20 +
    (item.reviewNote ? 10 : 0)
  ))
  return {
    views,
    engagements,
    saves,
    comments,
    engagementRate,
    score,
    hasMetrics: views + engagements + saves + comments > 0,
  }
}

export const useAppStore = defineStore('app', () => {
  const serverState = ref(null)
  const pollTimer = ref(null)

  const settings = ref({
    openaiModel: 'gpt-5.4',
    gptImageModel: 'gpt-image-2',
    gptImageAspectRatio: '9:16',
    imageProvider: 'gpt',
  })

  function normalizeSettings() {
    settings.value.openaiModel = 'gpt-5.4'
    settings.value.gptImageModel = settings.value.gptImageModel || settings.value.geminiModel || 'gpt-image-2'
    settings.value.gptImageAspectRatio = settings.value.gptImageAspectRatio || settings.value.geminiAspectRatio || '9:16'
    settings.value.imageProvider = 'gpt'
    delete settings.value.openaiBaseUrl
    delete settings.value.openaiApiKey
    delete settings.value.geminiApiKey
    delete settings.value.geminiModel
    delete settings.value.geminiAspectRatio
  }

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')
      Object.assign(settings.value, saved)
    } catch { /* ignore */ }
    normalizeSettings()
    saveSettings()
  }

  function saveSettings() {
    normalizeSettings()
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings.value))
    } catch { /* ignore */ }
  }

  const coverObjectUrl = ref(null)
  const coverPreviewSrc = ref('')

  const templates = ref([])
  const activeTemplateId = ref(null)

  const batchQueue = ref([])
  const batchRunning = ref(false)
  const batchStopRequested = ref(false)
  const batchSequence = ref(0)

  const composeForm = ref({
    contentType: 'hot-commentary',
    theme: '',
    audience: '',
    tone: '',
    length: '',
    angle: '',
    notes: '',
    sourceRequirement: '',
    factRequirement: '',
    riskLevel: 'medium',
    needsLatestNews: false,
    needsFundamentalFramework: false,
    generateLayoutReady: true,
    commodity: '',
    commodityTimeRange: 'today',
    commodityStyle: 'quick',
    commodityUseCase: 'wechat-long',
    autoGenerateCover: true,
  })

  const publishForm = ref({
    title: '',
    author: '',
    digest: '',
    content: '',
    contentType: 'markdown',
    publishImmediately: false,
    generatedCoverPath: '',
  })

  const gptImagePrompt = ref('')
  const packageResult = ref({ theme: '', model: '', keywords: [], contentType: '', researchBrief: null })
  const hotMaterials = ref([])
  const activeHotMaterialId = ref('')
  const platformDrafts = ref([])
  const publishSchedule = ref([])

  const activeTask = computed(() => serverState.value?.activeTask ?? serverState.value?.task ?? null)
  const isRunning = computed(() => activeTask.value?.status === 'running')
  const activeHotMaterial = computed(() =>
    hotMaterials.value.find(item => item.id === activeHotMaterialId.value) || hotMaterials.value[0] || null
  )
  const publishScheduleSorted = computed(() =>
    publishSchedule.value
      .slice()
      .sort((a, b) => new Date(a.plannedFor).getTime() - new Date(b.plannedFor).getTime())
  )
  const publishScheduleReadiness = computed(() => {
    const scheduled = publishSchedule.value.length
    if (!scheduled) return { scheduled: 0, ready: 0, percent: 0 }
    const ready = publishSchedule.value.filter(item => getPublishChecklistProgress(item).done === PUBLISH_CHECK_ITEMS.length).length
    return {
      scheduled,
      ready,
      percent: Math.round((ready / scheduled) * 100),
    }
  })
  const nextPublishScheduleItem = computed(() =>
    publishScheduleSorted.value.find(item => item.status !== 'published') || null
  )
  const publishReviewSummary = computed(() => {
    const published = publishSchedule.value.filter(item => item.status === 'published')
    const reviewed = published.filter(item => getScheduleReviewScore(item).hasMetrics || item.reviewNote)
    const totalViews = published.reduce((sum, item) => sum + getScheduleReviewScore(item).views, 0)
    const totalEngagements = published.reduce((sum, item) => {
      const score = getScheduleReviewScore(item)
      return sum + score.engagements + score.saves + score.comments
    }, 0)
    const best = published
      .slice()
      .sort((a, b) => getScheduleReviewScore(b).score - getScheduleReviewScore(a).score)[0] || null
    return {
      published: published.length,
      reviewed: reviewed.length,
      totalViews,
      totalEngagements,
      best,
      reviewRate: published.length ? Math.round((reviewed.length / published.length) * 100) : 0,
    }
  })
  const publishReuseCandidates = computed(() =>
    publishSchedule.value
      .filter(item => item.status === 'published')
      .map(item => ({ item, score: getScheduleReviewScore(item) }))
      .filter(({ item, score }) => item.reuseAction && item.reuseAction !== 'archive' || score.score >= 60)
      .sort((a, b) => b.score.score - a.score.score)
      .slice(0, 6)
      .map(({ item, score }) => ({ ...item, reviewScore: score.score, engagementRate: score.engagementRate }))
  )
  const contentPillarCoverage = computed(() => {
    const scheduled = publishSchedule.value
    const rows = CONTENT_PILLARS.map(pillar => {
      const count = scheduled.filter(item => item.pillar === pillar.key).length
      const published = scheduled.filter(item => item.pillar === pillar.key && item.status === 'published').length
      return {
        ...pillar,
        count,
        published,
        percent: Math.min(100, Math.round((count / pillar.target) * 100)),
      }
    })
    const covered = rows.filter(item => item.count > 0).length
    return {
      rows,
      covered,
      total: rows.length,
      percent: Math.round((covered / rows.length) * 100),
    }
  })

  const sessionStatus = computed(() => serverState.value?.wechatSession ?? '未准备')
  const browserChannel = computed(() => serverState.value?.browserChannel ?? '-')
  const openaiModelBadge = computed(() => serverState.value?.openaiModel ?? settings.value.openaiModel ?? 'gpt-5.4')
  const openaiStatus = computed(() => serverState.value?.openaiConfigured ? '已配置' : '等待服务端 Key')
  const gptImageModel = computed(() => serverState.value?.gptImageModel ?? settings.value.gptImageModel ?? 'gpt-image-2')
  const gptImageStatus = computed(() => serverState.value?.gptImageConfigured ? '已配置' : '等待服务端 Key')
  const serverConfigStatus = computed(() =>
    serverState.value?.openaiConfigured && serverState.value?.gptImageConfigured ? '已就绪' : '待补齐'
  )
  const providerLabel = computed(() => `GPT 图像 · ${gptImageModel.value}`)

  const batchPendingCount = computed(() => batchQueue.value.filter(i => i.status === 'pending').length)
  const batchRunningCount = computed(() => batchQueue.value.filter(i => i.status === 'running').length)
  const batchDoneCount = computed(() => batchQueue.value.filter(i => ['done', 'failed'].includes(i.status)).length)

  const history = ref([])

  function taskStatusLabel(status) {
    const map = { running: '运行中', completed: '已完成', failed: '失败' }
    return map[status] ?? status ?? '空闲'
  }

  function taskLabelText(task) {
    if (!task) return '空闲'
    const map = {
      compose: `生成文章：${task.theme ?? ''}`,
      'generate-image': '生成封面图',
      login: '公众号登录',
      'wechat-login': '公众号登录',
      'gemini-web-login': '旧图像通道（已停用）',
      publish: `发布文章：${task.title ?? ''}`,
      batch: `批量任务 [${task.index ?? 0}/${task.total ?? 0}]`,
    }
    return map[task.kind] ?? task.kind ?? '空闲'
  }

  let wasEverAuthenticated = false

  async function fetchState() {
    try {
      const res = await fetch('/api/state')
      if (!res.ok) return
      const data = await res.json()
      serverState.value = data

      const currentlyLoggedIn = data?.data?.loggedIn === true
      if (wasEverAuthenticated && !currentlyLoggedIn) {
        window.dispatchEvent(new CustomEvent('app:force-login'))
        return
      }
      if (currentlyLoggedIn) {
        wasEverAuthenticated = true
      }

      const serverScene = data?.activeScene ?? data?.uiPreferences?.sceneId
      if (serverScene) {
        const ws = useWorkspaceStore()
        if (ws.activeScene !== serverScene) {
          ws.initSceneFromServer(serverScene)
        }
      }
    } catch { /* ignore */ }
  }

  function startPolling(interval = 3000) {
    stopPolling()
    fetchState()
    pollTimer.value = setInterval(fetchState, interval)
  }

  function stopPolling() {
    if (pollTimer.value) {
      clearInterval(pollTimer.value)
      pollTimer.value = null
    }
  }

  async function fetchTemplates() {
    try {
      const data = await cachedJsonFetch('/api/templates')
      templates.value = data.templates ?? []
    } catch { /* ignore */ }
  }

  async function fetchHistory() {
    try {
      const res = await fetch('/api/history')
      if (res.ok) {
        const data = await res.json()
        history.value = data.runs ?? []
      }
    } catch { /* ignore */ }
  }

  function loadCreatorWorkflow() {
    try {
      const saved = JSON.parse(localStorage.getItem(CREATOR_WORKFLOW_KEY) || '{}')
      hotMaterials.value = Array.isArray(saved.hotMaterials)
        ? saved.hotMaterials.map(normalizeHotMaterial).slice(0, 40)
        : []
      activeHotMaterialId.value = saved.activeHotMaterialId || hotMaterials.value[0]?.id || ''
      platformDrafts.value = Array.isArray(saved.platformDrafts) ? saved.platformDrafts.slice(0, 12) : []
      publishSchedule.value = Array.isArray(saved.publishSchedule)
        ? saved.publishSchedule.map(normalizePublishScheduleItem).slice(0, 40)
        : []
    } catch {
      hotMaterials.value = []
      activeHotMaterialId.value = ''
      platformDrafts.value = []
      publishSchedule.value = []
    }
  }

  function saveCreatorWorkflow() {
    try {
      localStorage.setItem(CREATOR_WORKFLOW_KEY, JSON.stringify({
        hotMaterials: hotMaterials.value,
        activeHotMaterialId: activeHotMaterialId.value,
        platformDrafts: platformDrafts.value,
        publishSchedule: publishSchedule.value,
      }))
    } catch { /* ignore */ }
  }

  function addHotMaterial(input) {
    const rawTitle = String(input?.title || '').trim()
    const rawText = String(input?.rawText || input?.text || input?.summary || '').trim()
    if (!rawTitle && !rawText) return null

    const material = normalizeHotMaterial(input)
    hotMaterials.value.unshift(material)
    hotMaterials.value = hotMaterials.value.slice(0, 40)
    activeHotMaterialId.value = material.id
    saveCreatorWorkflow()
    return material
  }

  function removeHotMaterial(id) {
    hotMaterials.value = hotMaterials.value.filter(item => item.id !== id)
    if (activeHotMaterialId.value === id) {
      activeHotMaterialId.value = hotMaterials.value[0]?.id || ''
    }
    saveCreatorWorkflow()
  }

  function selectHotMaterial(id) {
    activeHotMaterialId.value = id
    saveCreatorWorkflow()
  }

  function applyHotMaterialToCompose(material = activeHotMaterial.value) {
    if (!material) return
    const text = material.rawText || material.title
    composeForm.value.contentType = composeForm.value.contentType || 'hot-commentary'
    composeForm.value.theme = material.title
    composeForm.value.angle = composeForm.value.angle || '从热点事实切入，提炼对普通读者有用的判断'
    composeForm.value.audience = composeForm.value.audience || '公众号读者、短视频财经用户'
    composeForm.value.tone = composeForm.value.tone || '判断先行、清晰、有传播感'
    composeForm.value.length = composeForm.value.length || '900-1300 字'
    composeForm.value.sourceRequirement = composeForm.value.sourceRequirement || 'provided-materials'
    composeForm.value.factRequirement = composeForm.value.factRequirement || 'source-cited'
    composeForm.value.needsLatestNews = true
    composeForm.value.notes = [
      text,
      material.source ? `来源/链接：${material.source}` : '',
      material.tags?.length ? `标签：${material.tags.join('、')}` : '',
    ].filter(Boolean).join('\n\n')
    material.status = 'briefed'
    saveCreatorWorkflow()
  }

  function backflowScheduleItemToMaterial(item, { applyToCompose = false } = {}) {
    if (!item) return null
    const score = getScheduleReviewScore(item)
    const material = addHotMaterial({
      title: `复用：${item.title}`,
      source: `${item.platform} · ${item.status === 'published' ? '已发布' : '排期内容'}`,
      rawText: [
        `原平台：${item.platform}`,
        `原标题：${item.title}`,
        `阅读：${score.views}，互动率：${score.engagementRate}%`,
        item.reuseAction ? `复用判断：${item.reuseAction}` : '',
        item.reviewNote ? `复盘备注：${item.reviewNote}` : '',
        '',
        item.body,
      ].filter(Boolean).join('\n'),
      tags: ['发布复盘', item.platform, item.reuseAction].filter(Boolean),
      status: 'reuse',
    })
    if (material && applyToCompose) {
      applyHotMaterialToCompose(material)
    }
    return material
  }

  function setPlatformDrafts(drafts) {
    platformDrafts.value = Array.isArray(drafts) ? drafts.slice(0, 12) : []
    saveCreatorWorkflow()
  }

  function addPublishScheduleItem(input) {
    const item = normalizePublishScheduleItem({
      ...input,
      plannedFor: input?.plannedFor || getSuggestedPublishTime(input?.platform, publishSchedule.value.length),
    })
    publishSchedule.value.unshift(item)
    publishSchedule.value = publishSchedule.value.slice(0, 40)
    saveCreatorWorkflow()
    return item
  }

  function addPlatformDraftToSchedule(draft) {
    if (!draft) return null
    return addPublishScheduleItem({
      platform: draft.platform,
      title: draft.title,
      body: draft.body,
      sourceDraftPlatform: draft.platform,
    })
  }

  function updatePublishScheduleItem(id, patch) {
    const item = publishSchedule.value.find(entry => entry.id === id)
    if (!item) return null
    Object.assign(item, patch, { updatedAt: new Date().toISOString() })
    saveCreatorWorkflow()
    return item
  }

  function updatePublishScheduleCheck(id, key, checked) {
    const item = publishSchedule.value.find(entry => entry.id === id)
    if (!item || !PUBLISH_CHECK_ITEMS.some(check => check.key === key)) return null
    item.checks = { ...(item.checks || {}), [key]: Boolean(checked) }
    item.updatedAt = new Date().toISOString()
    saveCreatorWorkflow()
    return item
  }

  function updatePublishScheduleMetric(id, key, value) {
    const item = publishSchedule.value.find(entry => entry.id === id)
    if (!item || !REVIEW_METRIC_KEYS.includes(key)) return null
    item.metrics = { ...(item.metrics || {}), [key]: toMetricNumber(value) }
    item.updatedAt = new Date().toISOString()
    saveCreatorWorkflow()
    return item
  }

  function removePublishScheduleItem(id) {
    publishSchedule.value = publishSchedule.value.filter(item => item.id !== id)
    saveCreatorWorkflow()
  }

  return {
    serverState, settings, coverObjectUrl, coverPreviewSrc,
    templates, activeTemplateId,
    batchQueue, batchRunning, batchStopRequested, batchSequence,
    composeForm, publishForm, gptImagePrompt, packageResult,
    hotMaterials, activeHotMaterialId, activeHotMaterial, platformDrafts,
    publishSchedule, publishScheduleSorted, publishScheduleReadiness,
    publishReviewSummary, publishReuseCandidates, contentPillarCoverage, nextPublishScheduleItem,
    publishCheckItems: PUBLISH_CHECK_ITEMS,
    contentPillars: CONTENT_PILLARS,
    history,
    activeTask, isRunning, sessionStatus, browserChannel,
    openaiModelBadge, openaiStatus,
    gptImageStatus, serverConfigStatus,
    providerLabel,
    batchPendingCount, batchRunningCount, batchDoneCount,
    loadSettings, saveSettings, fetchState, startPolling, stopPolling,
    fetchTemplates, fetchHistory, taskStatusLabel, taskLabelText,
    loadCreatorWorkflow, saveCreatorWorkflow,
    addHotMaterial, removeHotMaterial, selectHotMaterial,
    applyHotMaterialToCompose, backflowScheduleItemToMaterial, setPlatformDrafts,
    addPublishScheduleItem, addPlatformDraftToSchedule,
    updatePublishScheduleItem, updatePublishScheduleCheck, updatePublishScheduleMetric, removePublishScheduleItem,
    getPublishChecklistProgress, getScheduleReviewScore,
  }
})
