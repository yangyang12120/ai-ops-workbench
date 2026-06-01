import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useWorkspaceStore } from './workspace.js'
import { cachedJsonFetch } from '../services/requestCache.js'

const SETTINGS_KEY = 'wechat-mp-rpa.api-settings.v1'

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

  const activeTask = computed(() => serverState.value?.activeTask ?? serverState.value?.task ?? null)
  const isRunning = computed(() => activeTask.value?.status === 'running')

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

  return {
    serverState, settings, coverObjectUrl, coverPreviewSrc,
    templates, activeTemplateId,
    batchQueue, batchRunning, batchStopRequested, batchSequence,
    composeForm, publishForm, gptImagePrompt, packageResult,
    history,
    activeTask, isRunning, sessionStatus, browserChannel,
    openaiModelBadge, openaiStatus,
    gptImageStatus, serverConfigStatus,
    providerLabel,
    batchPendingCount, batchRunningCount, batchDoneCount,
    loadSettings, saveSettings, fetchState, startPolling, stopPolling,
    fetchTemplates, fetchHistory, taskStatusLabel, taskLabelText,
  }
})
