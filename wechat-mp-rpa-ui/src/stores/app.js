import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useWorkspaceStore } from './workspace.js'
import { cachedJsonFetch } from '../services/requestCache.js'

const SETTINGS_KEY = 'wechat-mp-rpa.api-settings.v1'
const CREATOR_WORKFLOW_KEY = 'wechat-mp-rpa.creator-workflow.v1'

function createWorkflowId(prefix = 'item') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

const MATERIAL_CATEGORIES = [
  { key: 'hotspot', label: '热点线索' },
  { key: 'wechat', label: '公众号抓取' },
  { key: 'tool', label: '工具/项目' },
  { key: 'research', label: '资料研报' },
  { key: 'community', label: '社群反馈' },
  { key: 'review', label: '复盘回流' },
]

const MATERIAL_STATUS_OPTIONS = [
  { key: 'inbox', label: '待筛选' },
  { key: 'briefed', label: '已成 Brief' },
  { key: 'gap-fill', label: '栏目补位' },
  { key: 'reuse', label: '复用素材' },
  { key: 'second-topic', label: '二次选题' },
  { key: 'archive', label: '已归档' },
]

const MATERIAL_VALUE_LEVELS = [
  { value: 1, label: '仅留档' },
  { value: 2, label: '可参考' },
  { value: 3, label: '可成稿' },
  { value: 4, label: '优先写' },
  { value: 5, label: '爆款种子' },
]

function normalizeMaterialCategory(value, text = '') {
  const key = String(value || '').trim()
  if (MATERIAL_CATEGORIES.some(item => item.key === key)) return key
  const haystack = String(text || '').toLowerCase()
  if (/mp\.weixin|weixin|公众号|公号/.test(haystack)) return 'wechat'
  if (/github|tool|工具|agent|ai/.test(haystack)) return 'tool'
  if (/研报|报告|数据|白皮书|政策|库存|供需/.test(haystack)) return 'research'
  if (/评论区|社群|朋友圈|用户|问答/.test(haystack)) return 'community'
  if (/复盘|回流|二次选题|reuse/.test(haystack)) return 'review'
  return 'hotspot'
}

function normalizeMaterialStatus(value) {
  const key = String(value || '').trim()
  return MATERIAL_STATUS_OPTIONS.some(item => item.key === key) ? key : 'inbox'
}

function normalizeMaterialValueScore(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return 3
  return Math.min(5, Math.max(1, Math.round(number)))
}

function inferMaterialPillar(value, tags = [], text = '') {
  const key = String(value || '').trim()
  if (CONTENT_PILLARS.some(item => item.key === key)) return key
  const haystack = [text, ...tags].join(' ')
  if (/AI|模型|工具|agent|自动化|AIGC/i.test(haystack)) return 'ai-tools'
  if (/期货|品种|库存|供需|产业链|价格|交易|螺纹|纯碱|玻璃/i.test(haystack)) return 'commodity-research'
  if (/运营|方法|流程|SOP|复盘|选题|排期/i.test(haystack)) return 'creator-method'
  if (/社群|用户|评论|问答|朋友圈|故事/i.test(haystack)) return 'community-story'
  return 'market-hotspot'
}

function normalizeHotMaterial(input = {}) {
  const title = String(input.title || '').trim()
  const rawText = String(input.rawText || input.text || input.summary || '').trim()
  const tags = Array.isArray(input.tags) ? input.tags.slice(0, 6).map(item => String(item).trim()).filter(Boolean) : []
  const source = String(input.source || '').trim()
  const searchText = [title, source, rawText, ...tags].join(' ')
  return {
    id: input.id || createWorkflowId('hot'),
    title: title || rawText.slice(0, 32) || '未命名素材',
    source,
    rawText,
    category: normalizeMaterialCategory(input.category, searchText),
    pillar: inferMaterialPillar(input.pillar, tags, searchText),
    valueScore: normalizeMaterialValueScore(input.valueScore ?? input.score),
    tags,
    status: normalizeMaterialStatus(input.status || input.ideaStatus),
    createdAt: input.createdAt || new Date().toISOString(),
    updatedAt: input.updatedAt || input.createdAt || new Date().toISOString(),
    lastUsedAt: input.lastUsedAt || '',
  }
}

function normalizeCreatorActionLog(input = {}) {
  return {
    id: input.id || createWorkflowId('action'),
    stage: String(input.stage || '动作').trim(),
    title: String(input.title || '已执行工作流动作').trim(),
    detail: String(input.detail || '').trim(),
    status: input.status || 'done',
    createdAt: input.createdAt || new Date().toISOString(),
  }
}

function normalizeAiRecommendationDraft(input = {}) {
  const title = String(input.title || input.topic || '').trim()
  const angle = String(input.angle || input.summary || input.reason || '').trim()
  const platform = String(input.platform || input.channel || '公众号摘要').trim()
  const tags = Array.isArray(input.tags) ? input.tags.slice(0, 6).map(item => String(item).trim()).filter(Boolean) : []
  const sourceType = String(input.sourceType || input.source_type || input.source || '').trim()
  const factNeeds = Array.isArray(input.factNeeds)
    ? input.factNeeds.map(item => String(item).trim()).filter(Boolean).slice(0, 5)
    : String(input.factNeeds || input.fact_needs || input.needVerify || '').split(/[;；\n]/).map(item => item.trim()).filter(Boolean).slice(0, 5)
  const text = [title, angle, platform, sourceType, ...tags, ...factNeeds].join(' ')
  return {
    id: input.id || createWorkflowId('ai-topic'),
    title: title || angle.slice(0, 36) || 'AI 推荐选题',
    angle,
    platform,
    pillar: inferMaterialPillar(input.pillar, tags, text),
    reason: String(input.reason || '').trim(),
    sourceType: sourceType || 'AI 推荐',
    factNeeds,
    tags,
    valueScore: normalizeMaterialValueScore(input.valueScore ?? input.score ?? 4),
    status: input.status || 'draft',
    rawText: String(input.rawText || input.raw || '').trim(),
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

const PILLAR_GAP_IDEAS = {
  'market-hotspot': [
    {
      title: '本周市场最值得拆的一个变化',
      angle: '先讲发生了什么，再给普通读者一个可复用的判断框架',
      prompt: '梳理事件背景、影响对象、关键变量和风险提示，避免只追热点不解释原因。',
    },
    {
      title: '一个热搜财经话题的冷静解读',
      angle: '用三问三答拆掉情绪化观点',
      prompt: '列出争议点、事实边界和读者最需要知道的行动提醒。',
    },
  ],
  'ai-tools': [
    {
      title: '一个 AI 工具如何进入内容工作流',
      angle: '从真实任务出发，说明能省哪一步、不能替代哪一步',
      prompt: '写清工具适用场景、输入素材、产出检查点和人工复核边界。',
    },
    {
      title: 'AI 生成内容的发布前质检清单',
      angle: '把工具效率转成可执行 SOP',
      prompt: '围绕事实核查、语气统一、平台改写和风险提示展开。',
    },
  ],
  'commodity-research': [
    {
      title: '一个期货品种的供需矛盾快读',
      angle: '把专业信息翻译成普通读者能理解的变量表',
      prompt: '包含价格驱动、库存/需求、政策或季节因素，并补充非投资建议提醒。',
    },
    {
      title: '从一张产业链图看品种机会',
      angle: '用上中下游关系解释波动，不直接给交易结论',
      prompt: '拆成产业链位置、关键成本、需求端变化和观察指标。',
    },
  ],
  'creator-method': [
    {
      title: '一套可复用的新媒体选题方法',
      angle: '把经验沉淀成团队每天都能照着跑的流程',
      prompt: '包含输入来源、筛选标准、标题角度、复盘动作和负责人。',
    },
    {
      title: '从一条爆款拆出下周内容计划',
      angle: '用复盘结果反推系列化选题',
      prompt: '拆标题、开头、评论区反馈、可复用素材和二次分发版本。',
    },
  ],
  'community-story': [
    {
      title: '一个社群问题背后的真实用户需求',
      angle: '从具体提问切入，提炼出内容产品可以回应的痛点',
      prompt: '保留用户原始问题、场景、误区和可交付的解决建议。',
    },
    {
      title: '本周社群里最值得回答的一问',
      angle: '把答疑做成有传播价值的公开内容',
      prompt: '先回应问题，再补背景知识，最后给读者一个互动问题。',
    },
  ],
}

const PILLAR_CONTENT_TYPE = {
  'ai-tools': 'ai-explainer',
  'commodity-research': 'commodity-analysis',
}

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

function formatDateKey(value) {
  const date = value instanceof Date ? new Date(value) : new Date(value || Date.now())
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getWeekStart(value = new Date()) {
  const date = value instanceof Date ? new Date(value) : new Date(value)
  if (Number.isNaN(date.getTime())) return getWeekStart(new Date())
  const day = date.getDay() || 7
  date.setDate(date.getDate() - day + 1)
  date.setHours(0, 0, 0, 0)
  return date
}

function addDays(value, days) {
  const date = new Date(value)
  date.setDate(date.getDate() + days)
  return date
}

function compactWorkflowText(value, limit = 180) {
  const text = String(value || '').replace(/\s+/g, ' ').trim()
  return text.length > limit ? `${text.slice(0, limit)}...` : text
}

function getMaterialCategoryLabel(key) {
  return MATERIAL_CATEGORIES.find(item => item.key === key)?.label || '热点线索'
}

function getMaterialStatusLabel(key) {
  return MATERIAL_STATUS_OPTIONS.find(item => item.key === key)?.label || '待筛选'
}

function getMaterialValueLabel(value) {
  return MATERIAL_VALUE_LEVELS.find(item => item.value === normalizeMaterialValueScore(value))?.label || '可成稿'
}

function buildSecondTopicSuggestions(item = {}) {
  if (!item?.id) return []
  const score = getScheduleReviewScore(item)
  const baseTitle = String(item.title || '').replace(/^复用：/, '').trim() || '已发布内容'
  const platform = item.platform || '公众号'
  const reviewReason = item.reviewNote
    ? compactWorkflowText(item.reviewNote, 86)
    : `表现分 ${score.score}/100，互动率 ${score.engagementRate}%`
  const reuseLabel = {
    expand: '扩写成长文/深度稿',
    'short-video': '剪成短视频脚本',
    series: '做成系列选题',
  }[item.reuseAction] || (score.score >= 70 ? '继续放大高潜角度' : '换角度再测一次')

  return [
    {
      id: `${item.id}-followup`,
      scheduleId: item.id,
      title: `二次选题：${baseTitle}`,
      angle: '保留表现好的核心判断，换一个更具体的问题切入，避免重复发布同一篇。',
      platform,
      reason: `${reuseLabel} · ${reviewReason}`,
      pillar: item.pillar || 'market-hotspot',
      source: `${platform} 发布复盘`,
      valueScore: Math.max(3, Math.min(5, Math.ceil(score.score / 20) || 3)),
    },
    {
      id: `${item.id}-comments`,
      scheduleId: item.id,
      title: `${baseTitle}：评论区最该追问的 3 个问题`,
      angle: '把复盘备注、评论区反馈或未展开的争议点，转成问答型内容。',
      platform: platform === '视频号口播' ? '公众号摘要' : '视频号口播',
      reason: item.reviewNote ? `来自复盘备注：${compactWorkflowText(item.reviewNote, 72)}` : '缺少评论反馈时，先按读者可能追问做二次拆解。',
      pillar: item.pillar || 'creator-method',
      source: `${platform} 反馈延展`,
      valueScore: Math.max(3, Math.min(5, Math.ceil((score.score + 10) / 22) || 3)),
    },
  ]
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
  const creatorActionLogs = ref([])
  const aiRecommendationDrafts = ref([])
  const pendingCreatorAction = ref(null)

  const activeTask = computed(() => serverState.value?.activeTask ?? serverState.value?.task ?? null)
  const isRunning = computed(() => activeTask.value?.status === 'running')
  const activeHotMaterial = computed(() =>
    hotMaterials.value.find(item => item.id === activeHotMaterialId.value) || hotMaterials.value[0] || null
  )
  const structuredHotMaterials = computed(() =>
    hotMaterials.value
      .slice()
      .sort((a, b) =>
        (normalizeMaterialValueScore(b.valueScore) - normalizeMaterialValueScore(a.valueScore)) ||
        new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
      )
  )
  const materialLibrarySummary = computed(() => {
    const total = hotMaterials.value.length
    const highValue = hotMaterials.value.filter(item => normalizeMaterialValueScore(item.valueScore) >= 4).length
    const readyBriefs = hotMaterials.value.filter(item => item.status === 'briefed' || item.status === 'second-topic').length
    const categories = MATERIAL_CATEGORIES.map(category => {
      const items = hotMaterials.value.filter(item => item.category === category.key)
      return {
        ...category,
        count: items.length,
        top: items
          .slice()
          .sort((a, b) => normalizeMaterialValueScore(b.valueScore) - normalizeMaterialValueScore(a.valueScore))
          .slice(0, 2),
      }
    })
    const statuses = MATERIAL_STATUS_OPTIONS.map(status => ({
      ...status,
      count: hotMaterials.value.filter(item => item.status === status.key).length,
    }))
    const pillars = CONTENT_PILLARS.map(pillar => ({
      ...pillar,
      count: hotMaterials.value.filter(item => item.pillar === pillar.key).length,
    }))
    return {
      total,
      highValue,
      readyBriefs,
      categories,
      statuses,
      pillars,
      topMaterials: structuredHotMaterials.value.slice(0, 5),
    }
  })
  const publishScheduleSorted = computed(() =>
    publishSchedule.value
      .slice()
      .sort((a, b) => new Date(a.plannedFor).getTime() - new Date(b.plannedFor).getTime())
  )
  const publishScheduleWeekView = computed(() => {
    const start = getWeekStart(new Date())
    return Array.from({ length: 7 }, (_, index) => {
      const date = addDays(start, index)
      const key = formatDateKey(date)
      const items = publishScheduleSorted.value.filter(item => formatDateKey(item.plannedFor) === key)
      const ready = items.filter(item => getPublishChecklistProgress(item).done === PUBLISH_CHECK_ITEMS.length).length
      return {
        key,
        date: date.toISOString(),
        label: date.toLocaleDateString('zh-CN', { weekday: 'short' }),
        day: date.getDate(),
        isToday: key === formatDateKey(new Date()),
        items,
        ready,
        planned: items.filter(item => item.status !== 'published').length,
        published: items.filter(item => item.status === 'published').length,
      }
    })
  })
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
  const reviewSecondTopicCandidates = computed(() =>
    publishSchedule.value
      .filter(item => item.status === 'published')
      .map(item => ({ item, score: getScheduleReviewScore(item), suggestions: buildSecondTopicSuggestions(item) }))
      .filter(entry => entry.score.hasMetrics || entry.item.reviewNote || entry.item.reuseAction)
      .sort((a, b) => b.score.score - a.score.score)
      .slice(0, 5)
      .flatMap(entry => entry.suggestions.slice(0, 1).map(suggestion => ({
        ...suggestion,
        reviewScore: entry.score.score,
        engagementRate: entry.score.engagementRate,
      })))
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
  const contentPillarGaps = computed(() =>
    contentPillarCoverage.value.rows
      .filter(pillar => pillar.count < pillar.target)
      .map(pillar => ({
        ...pillar,
        gap: pillar.target - pillar.count,
        ideas: PILLAR_GAP_IDEAS[pillar.key] || [],
      }))
      .sort((a, b) => b.gap - a.gap || a.count - b.count)
  )
  const creatorNextActions = computed(() => {
    const actions = []
    const hasBrief = Boolean(composeForm.value.theme?.trim())
    const hasDraft = Boolean(publishForm.value.content?.trim())
    const hasPlatformDrafts = platformDrafts.value.length > 0
    const activeMaterial = activeHotMaterial.value
    const scheduleToCheck = publishScheduleSorted.value.find(item =>
      item.status !== 'published' && getPublishChecklistProgress(item).done < PUBLISH_CHECK_ITEMS.length
    )
    const reviewTarget = publishScheduleSorted.value.find(item =>
      item.status === 'published' && !getScheduleReviewScore(item).hasMetrics && !item.reviewNote
    )
    const reuseTarget = publishReuseCandidates.value[0]
    const gapTarget = contentPillarGaps.value[0]

    if (!hotMaterials.value.length) {
      actions.push({
        key: 'collect-material',
        stage: '素材',
        title: '先补一条热点素材',
        detail: '把链接、评论区观点或市场线索放进素材箱，后续 Brief 才有燃料。',
        actionLabel: '去素材箱',
        targetPage: 'pipeline',
        priority: 10,
      })
    }

    if (activeMaterial && (!hasBrief || activeMaterial.status !== 'briefed')) {
      actions.push({
        key: 'generate-brief',
        stage: 'Brief',
        title: `提炼选题：${activeMaterial.title}`,
        detail: '把当前素材转成主题、角度、受众和资料边界。',
        actionLabel: '生成 Brief',
        targetPage: 'pipeline',
        priority: 20,
        payload: { materialId: activeMaterial.id },
      })
    }

    if (hasBrief && !hasDraft) {
      actions.push({
        key: 'compose-main-draft',
        stage: '主稿',
        title: `生成主稿：${composeForm.value.theme}`,
        detail: 'Brief 已经就绪，下一步进入选题策划台生成公众号长文。',
        actionLabel: '去生成主稿',
        targetPage: 'pipeline',
        priority: 30,
      })
    }

    if ((hasDraft || hasBrief || activeMaterial?.rawText) && !hasPlatformDrafts) {
      actions.push({
        key: 'split-platforms',
        stage: '分发',
        title: '拆成多平台文案',
        detail: '把主稿或 Brief 改写成公众号摘要、视频号口播、小红书笔记和朋友圈短文。',
        actionLabel: '拆稿',
        targetPage: 'pipeline',
        priority: 40,
      })
    }

    if (hasPlatformDrafts) {
      const unscheduled = platformDrafts.value.filter(draft =>
        !publishSchedule.value.some(item => item.sourceDraftPlatform === draft.platform && item.title === draft.title)
      )
      if (unscheduled.length) {
        actions.push({
          key: 'schedule-drafts',
          stage: '排期',
          title: `${unscheduled.length} 个平台稿待排期`,
          detail: '把已经拆好的平台稿加入发布排期，再做发布前质检。',
          actionLabel: '加入排期',
          targetPage: 'pipeline',
          priority: 50,
        })
      }
    }

    if (scheduleToCheck) {
      const progress = getPublishChecklistProgress(scheduleToCheck)
      actions.push({
        key: 'prepublish-check',
        stage: '质检',
        title: `补齐发布包：${scheduleToCheck.title}`,
        detail: `还差 ${progress.total - progress.done} 项检查，先核对事实、风险提示、互动和视觉物料。`,
        actionLabel: '去质检',
        targetPage: 'pipeline',
        priority: 60,
        payload: { scheduleId: scheduleToCheck.id },
      })
    }

    if (reviewTarget) {
      actions.push({
        key: 'review-published',
        stage: '复盘',
        title: `补复盘：${reviewTarget.title}`,
        detail: '录入阅读、互动、收藏、评论和复盘备注，为下一轮复用提供依据。',
        actionLabel: '去复盘',
        targetPage: 'pipeline',
        priority: 70,
        payload: { scheduleId: reviewTarget.id },
      })
    }

    if (reuseTarget) {
      actions.push({
        key: 'reuse-candidate',
        stage: '复用',
        title: `回流高潜内容：${reuseTarget.title}`,
        detail: `复盘分 ${reuseTarget.reviewScore}/100，适合扩写、短视频或系列选题。`,
        actionLabel: '生成复用 Brief',
        targetPage: 'pipeline',
        priority: 80,
        payload: { scheduleId: reuseTarget.id },
      })
    }

    if (gapTarget) {
      actions.push({
        key: 'fill-pillar-gap',
        stage: '补位',
        title: `补齐${gapTarget.label}`,
        detail: `本周还差 ${gapTarget.gap} 条，建议先做：${gapTarget.ideas[0]?.title || `${gapTarget.label}补位选题`}。`,
        actionLabel: '生成补位 Brief',
        targetPage: 'pipeline',
        priority: 90,
        payload: { pillarKey: gapTarget.key },
      })
    }

    return actions.sort((a, b) => a.priority - b.priority).slice(0, 6)
  })
  const creatorHandoffText = computed(() => {
    const lines = [
      '【新媒体今日交接】',
      `生成时间：${new Date().toLocaleString('zh-CN', { hour12: false })}`,
      '',
      '一、已执行动作',
    ]

    const logs = creatorActionLogs.value.slice(0, 5)
    if (logs.length) {
      logs.forEach((log, index) => {
        lines.push(`${index + 1}. [${log.stage}] ${log.title}${log.detail ? `：${log.detail}` : ''}`)
      })
    } else {
      lines.push('暂无执行记录。')
    }

    lines.push('', '二、下一步待办')
    const actions = creatorNextActions.value.slice(0, 5)
    if (actions.length) {
      actions.forEach((action, index) => {
        lines.push(`${index + 1}. [${action.stage}] ${action.title} - ${action.detail}`)
      })
    } else {
      lines.push('暂无待办动作。')
    }

    lines.push('', '三、发布排期')
    const schedule = publishScheduleSorted.value.slice(0, 4)
    if (schedule.length) {
      schedule.forEach((item, index) => {
        const progress = getPublishChecklistProgress(item)
        lines.push(`${index + 1}. ${item.platform}｜${item.title}｜${item.status === 'published' ? '已发布' : '待发布'}｜质检 ${progress.done}/${progress.total}`)
      })
    } else {
      lines.push('暂无发布排期。')
    }

    lines.push('', '四、栏目缺口')
    const gaps = contentPillarGaps.value.slice(0, 3)
    if (gaps.length) {
      gaps.forEach((gap, index) => {
        lines.push(`${index + 1}. ${gap.label} 还差 ${gap.gap} 条：${gap.ideas[0]?.title || `${gap.label}补位选题`}`)
      })
    } else {
      lines.push('内容支柱目标已覆盖。')
    }

    return lines.join('\n')
  })
  const hotspotAiRecommendationPrompt = computed(() => {
    const lines = [
      '【新媒体热点/AI 推荐请求】',
      '请基于下面真实素材库、发布排期、栏目缺口和复盘数据，推荐下一轮选题。',
      '输出要求：',
      '1. 给出 5 个可写选题，标注内容支柱、推荐平台、切入角度和需要补充的事实来源。',
      '2. 标注哪些来自真实素材，哪些只是基于复盘/栏目缺口的推断。',
      '3. 不要编造最新事实；若需要联网核验，请明确写“待核验”。',
      '4. 每个选题给一条公众号标题、一条视频号口播开头和一条小红书笔记标题。',
      '',
      '一、素材库高价值条目',
    ]

    const materials = materialLibrarySummary.value.topMaterials.slice(0, 6)
    if (materials.length) {
      materials.forEach((item, index) => {
        lines.push(`${index + 1}. [${getMaterialCategoryLabel(item.category)}｜${getMaterialValueLabel(item.valueScore)}｜${CONTENT_PILLARS.find(pillar => pillar.key === item.pillar)?.label || '市场热点'}] ${item.title}`)
        if (item.source) lines.push(`   来源：${item.source}`)
        if (item.rawText) lines.push(`   摘要：${compactWorkflowText(item.rawText, 180)}`)
      })
    } else {
      lines.push('暂无素材，请先用真实来源链接、公众号抓取或手动粘贴补充。')
    }

    lines.push('', '二、本周排期')
    const weekItems = publishScheduleWeekView.value.flatMap(day =>
      day.items.map(item => `${day.label} ${day.day}日｜${item.platform}｜${item.status === 'published' ? '已发布' : '待发'}｜${item.title}`)
    )
    if (weekItems.length) {
      weekItems.slice(0, 8).forEach((line, index) => lines.push(`${index + 1}. ${line}`))
    } else {
      lines.push('暂无本周排期。')
    }

    lines.push('', '三、栏目缺口')
    const gaps = contentPillarGaps.value.slice(0, 4)
    if (gaps.length) {
      gaps.forEach((gap, index) => {
        lines.push(`${index + 1}. ${gap.label} 还差 ${gap.gap} 条，建议：${gap.ideas[0]?.title || `${gap.label}补位选题`}`)
      })
    } else {
      lines.push('栏目覆盖已达成本周目标。')
    }

    lines.push('', '四、复盘二次选题线索')
    const secondTopics = reviewSecondTopicCandidates.value.slice(0, 4)
    if (secondTopics.length) {
      secondTopics.forEach((item, index) => {
        lines.push(`${index + 1}. ${item.title}｜${item.reason}`)
      })
    } else {
      lines.push('暂无发布复盘数据，优先从素材库和栏目缺口推荐。')
    }

    return lines.join('\n')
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
      creatorActionLogs.value = Array.isArray(saved.creatorActionLogs)
        ? saved.creatorActionLogs.map(normalizeCreatorActionLog).slice(0, 20)
        : []
      aiRecommendationDrafts.value = Array.isArray(saved.aiRecommendationDrafts)
        ? saved.aiRecommendationDrafts.map(normalizeAiRecommendationDraft).slice(0, 12)
        : []
    } catch {
      hotMaterials.value = []
      activeHotMaterialId.value = ''
      platformDrafts.value = []
      publishSchedule.value = []
      creatorActionLogs.value = []
      aiRecommendationDrafts.value = []
    }
  }

  function saveCreatorWorkflow() {
    try {
      localStorage.setItem(CREATOR_WORKFLOW_KEY, JSON.stringify({
        hotMaterials: hotMaterials.value,
        activeHotMaterialId: activeHotMaterialId.value,
        platformDrafts: platformDrafts.value,
        publishSchedule: publishSchedule.value,
        creatorActionLogs: creatorActionLogs.value,
        aiRecommendationDrafts: aiRecommendationDrafts.value,
      }))
    } catch { /* ignore */ }
  }

  function queueCreatorAction(action) {
    pendingCreatorAction.value = action
      ? {
          key: action.key,
          stage: action.stage,
          title: action.title,
          detail: action.detail,
          actionLabel: action.actionLabel,
          payload: action.payload || {},
          queuedAt: new Date().toISOString(),
        }
      : null
  }

  function consumeQueuedCreatorAction() {
    const action = pendingCreatorAction.value
    pendingCreatorAction.value = null
    return action
  }

  function addCreatorActionLog(input) {
    const log = normalizeCreatorActionLog(input)
    creatorActionLogs.value.unshift(log)
    creatorActionLogs.value = creatorActionLogs.value.slice(0, 20)
    saveCreatorWorkflow()
    return log
  }

  function clearCreatorActionLogs() {
    creatorActionLogs.value = []
    saveCreatorWorkflow()
  }

  function setAiRecommendationDrafts(items = []) {
    aiRecommendationDrafts.value = (Array.isArray(items) ? items : [])
      .map(normalizeAiRecommendationDraft)
      .filter(item => item.title || item.angle)
      .slice(0, 12)
    saveCreatorWorkflow()
    return aiRecommendationDrafts.value
  }

  function clearAiRecommendationDrafts() {
    aiRecommendationDrafts.value = []
    saveCreatorWorkflow()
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

  function addAiRecommendationToMaterial(draftId, { applyToCompose = false } = {}) {
    const draft = aiRecommendationDrafts.value.find(item => item.id === draftId)
    if (!draft) return null
    const material = addHotMaterial({
      title: draft.title,
      source: draft.sourceType || 'AI 推荐',
      rawText: [
        draft.reason ? `推荐理由：${draft.reason}` : '',
        draft.angle ? `切入角度：${draft.angle}` : '',
        draft.platform ? `推荐平台：${draft.platform}` : '',
        draft.factNeeds?.length ? `待核验事实：${draft.factNeeds.join('；')}` : '',
        draft.rawText,
      ].filter(Boolean).join('\n'),
      tags: ['AI 推荐', draft.platform, ...draft.tags].filter(Boolean),
      status: applyToCompose ? 'briefed' : 'inbox',
      category: draft.sourceType?.includes('复盘') ? 'review' : 'hotspot',
      pillar: draft.pillar,
      valueScore: draft.valueScore,
    })
    if (material && applyToCompose) {
      applyHotMaterialToCompose(material)
    }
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

  function updateHotMaterial(id, patch = {}) {
    const index = hotMaterials.value.findIndex(item => item.id === id)
    if (index < 0) return null
    const next = normalizeHotMaterial({
      ...hotMaterials.value[index],
      ...patch,
      id,
      updatedAt: new Date().toISOString(),
    })
    hotMaterials.value.splice(index, 1, next)
    saveCreatorWorkflow()
    return next
  }

  function updateHotMaterials(ids = [], patch = {}) {
    const idSet = new Set((Array.isArray(ids) ? ids : []).filter(Boolean))
    if (!idSet.size || !patch || typeof patch !== 'object') return []

    const updated = []
    const now = new Date().toISOString()
    hotMaterials.value = hotMaterials.value.map(item => {
      if (!idSet.has(item.id)) return item
      const next = normalizeHotMaterial({
        ...item,
        ...patch,
        id: item.id,
        updatedAt: now,
      })
      updated.push(next)
      return next
    })
    if (updated.length) {
      saveCreatorWorkflow()
    }
    return updated
  }

  function applyHotMaterialToCompose(material = activeHotMaterial.value) {
    if (!material) return
    const text = material.rawText || material.title
    composeForm.value.contentType = PILLAR_CONTENT_TYPE[material.pillar] || 'hot-commentary'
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
    updateHotMaterial(material.id, { status: 'briefed', lastUsedAt: new Date().toISOString() })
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
      category: 'review',
      pillar: item.pillar,
      valueScore: Math.max(3, Math.min(5, Math.ceil(score.score / 20) || 3)),
    })
    if (material && applyToCompose) {
      applyHotMaterialToCompose(material)
    }
    return material
  }

  function addPillarGapMaterial(pillarKey, ideaIndex = 0, { applyToCompose = false } = {}) {
    const pillar = CONTENT_PILLARS.find(item => item.key === pillarKey)
    if (!pillar) return null

    const gap = contentPillarGaps.value.find(item => item.key === pillarKey)
    const ideas = PILLAR_GAP_IDEAS[pillar.key] || []
    const idea = ideas[ideaIndex] || ideas[0] || {
      title: `${pillar.label}补位选题`,
      angle: '补齐栏目覆盖，形成更稳定的内容矩阵',
      prompt: '围绕栏目目标补一条可发布内容，并写清事实边界、读者价值和分发平台。',
    }
    const material = addHotMaterial({
      title: idea.title,
      source: `内容支柱缺口 · ${pillar.label}`,
      rawText: [
        `栏目：${pillar.label}`,
        `当前排期：${gap?.count ?? 0}/${pillar.target}`,
        gap ? `还差：${gap.gap} 条` : '',
        `建议角度：${idea.angle}`,
        '',
        `执行提示：${idea.prompt}`,
      ].filter(Boolean).join('\n'),
      tags: ['栏目补位', pillar.label],
      status: 'gap-fill',
      category: 'hotspot',
      pillar: pillar.key,
      valueScore: 4,
    })

    if (material && applyToCompose) {
      composeForm.value.contentType = PILLAR_CONTENT_TYPE[pillar.key] || 'hot-commentary'
      composeForm.value.angle = idea.angle
      applyHotMaterialToCompose(material)
    }
    return material
  }

  function createSecondTopicFromReview(scheduleId, { applyToCompose = false } = {}) {
    const item = publishSchedule.value.find(entry => entry.id === scheduleId)
    if (!item) return null
    const suggestion = buildSecondTopicSuggestions(item)[0]
    if (!suggestion) return null
    const score = getScheduleReviewScore(item)
    const material = addHotMaterial({
      title: suggestion.title,
      source: suggestion.source,
      rawText: [
        `原内容：${item.title}`,
        `原平台：${item.platform}`,
        `表现分：${score.score}/100，互动率：${score.engagementRate}%`,
        `推荐理由：${suggestion.reason}`,
        `二次角度：${suggestion.angle}`,
        item.reviewNote ? `复盘备注：${item.reviewNote}` : '',
        '',
        item.body,
      ].filter(Boolean).join('\n'),
      tags: ['二次选题', item.platform, suggestion.platform].filter(Boolean),
      status: 'second-topic',
      category: 'review',
      pillar: suggestion.pillar,
      valueScore: suggestion.valueScore,
    })
    if (material && applyToCompose) {
      applyHotMaterialToCompose(material)
    }
    return material
  }

  function addWechatArticlesToMaterials(articles = [], account = null) {
    const imported = []
    for (const article of Array.isArray(articles) ? articles : []) {
      const title = String(article?.title || '').trim()
      const rawText = String(article?.contentText || article?.digest || article?.summary || '').trim()
      const source = String(article?.url || '').trim()
      if (!title && !rawText) continue
      const duplicated = source && hotMaterials.value.some(item => item.source === source)
      if (duplicated) continue
      const material = addHotMaterial({
        title,
        source,
        rawText: [
          article?.digest ? `摘要：${article.digest}` : '',
          article?.publishTime ? `发布时间：${article.publishTime}` : '',
          article?.contentText || '',
        ].filter(Boolean).join('\n'),
        tags: ['公众号抓取', account?.nickname || account?.alias, article?.publishTime ? '近期文章' : ''].filter(Boolean),
        status: 'inbox',
        category: 'wechat',
        pillar: inferMaterialPillar('', ['公众号抓取', title], rawText),
        valueScore: article?.contentText ? 4 : 3,
      })
      if (material) imported.push(material)
    }
    return imported
  }

  function addHotspotSourcesToMaterials(items = [], { category = '综合热点' } = {}) {
    const imported = []
    for (const item of Array.isArray(items) ? items : []) {
      const title = String(item?.title || '').trim()
      const source = String(item?.url || item?.source || '').trim()
      const rawText = String(item?.summary || item?.description || '').trim()
      if (!title && !rawText) continue
      const duplicated = source && hotMaterials.value.some(material => material.source === source)
      if (duplicated) continue
      const material = addHotMaterial({
        title,
        source,
        rawText: [
          item?.provider ? `来源媒体：${item.provider}` : '',
          item?.publishedAt ? `发布时间：${item.publishedAt}` : '',
          rawText,
        ].filter(Boolean).join('\n'),
        tags: ['热点聚合', category, item?.provider].filter(Boolean),
        status: 'inbox',
        category: 'hotspot',
        pillar: inferMaterialPillar('', ['热点聚合', category, title], rawText),
        valueScore: rawText ? 4 : 3,
      })
      if (material) imported.push(material)
    }
    return imported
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
    hotMaterials, activeHotMaterialId, activeHotMaterial, structuredHotMaterials, materialLibrarySummary, platformDrafts,
    publishSchedule, publishScheduleSorted, publishScheduleWeekView, publishScheduleReadiness, creatorActionLogs,
    publishReviewSummary, publishReuseCandidates, reviewSecondTopicCandidates, contentPillarCoverage, contentPillarGaps,
    creatorNextActions, creatorHandoffText, hotspotAiRecommendationPrompt, aiRecommendationDrafts,
    pendingCreatorAction, nextPublishScheduleItem,
    publishCheckItems: PUBLISH_CHECK_ITEMS,
    contentPillars: CONTENT_PILLARS,
    materialCategories: MATERIAL_CATEGORIES,
    materialStatusOptions: MATERIAL_STATUS_OPTIONS,
    materialValueLevels: MATERIAL_VALUE_LEVELS,
    history,
    activeTask, isRunning, sessionStatus, browserChannel,
    openaiModelBadge, openaiStatus,
    gptImageStatus, serverConfigStatus,
    providerLabel,
    batchPendingCount, batchRunningCount, batchDoneCount,
    loadSettings, saveSettings, fetchState, startPolling, stopPolling,
    fetchTemplates, fetchHistory, taskStatusLabel, taskLabelText,
    loadCreatorWorkflow, saveCreatorWorkflow,
    queueCreatorAction, consumeQueuedCreatorAction,
    addCreatorActionLog, clearCreatorActionLogs, setAiRecommendationDrafts, clearAiRecommendationDrafts,
    addHotMaterial, addAiRecommendationToMaterial, removeHotMaterial, selectHotMaterial, updateHotMaterial, updateHotMaterials,
    applyHotMaterialToCompose, backflowScheduleItemToMaterial, addPillarGapMaterial, createSecondTopicFromReview,
    addWechatArticlesToMaterials, addHotspotSourcesToMaterials, setPlatformDrafts,
    addPublishScheduleItem, addPlatformDraftToSchedule,
    updatePublishScheduleItem, updatePublishScheduleCheck, updatePublishScheduleMetric, removePublishScheduleItem,
    getPublishChecklistProgress, getScheduleReviewScore,
  }
})
