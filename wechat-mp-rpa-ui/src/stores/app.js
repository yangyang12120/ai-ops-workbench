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
  const pendingCreatorAction = ref(null)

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
    } catch {
      hotMaterials.value = []
      activeHotMaterialId.value = ''
      platformDrafts.value = []
      publishSchedule.value = []
      creatorActionLogs.value = []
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
    })

    if (material && applyToCompose) {
      composeForm.value.contentType = PILLAR_CONTENT_TYPE[pillar.key] || 'hot-commentary'
      composeForm.value.angle = idea.angle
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
    publishSchedule, publishScheduleSorted, publishScheduleReadiness, creatorActionLogs,
    publishReviewSummary, publishReuseCandidates, contentPillarCoverage, contentPillarGaps, creatorNextActions, creatorHandoffText,
    pendingCreatorAction, nextPublishScheduleItem,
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
    queueCreatorAction, consumeQueuedCreatorAction,
    addCreatorActionLog, clearCreatorActionLogs,
    addHotMaterial, removeHotMaterial, selectHotMaterial,
    applyHotMaterialToCompose, backflowScheduleItemToMaterial, addPillarGapMaterial, setPlatformDrafts,
    addPublishScheduleItem, addPlatformDraftToSchedule,
    updatePublishScheduleItem, updatePublishScheduleCheck, updatePublishScheduleMetric, removePublishScheduleItem,
    getPublishChecklistProgress, getScheduleReviewScore,
  }
})
