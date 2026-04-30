import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useWorkspaceStore } from './workspace.js'

const SETTINGS_KEY = 'wechat-mp-rpa.api-settings.v1'

export const useAppStore = defineStore('app', () => {
  // ── 运行时状态 ──────────────────────────────
  const serverState = ref(null)          // 后端 /api/state 的完整响应
  const pollTimer = ref(null)

  // ── API 设置 ────────────────────────────────
  const settings = ref({
    openaiBaseUrl: 'https://api.openai.com',
    openaiApiKey: '',
    openaiModel: 'gpt-5.4-mini',
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash-image',
    geminiAspectRatio: '9:16',
    imageProvider: 'web',
  })

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')
      Object.assign(settings.value, saved)
    } catch { /* ignore */ }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings.value))
    } catch { /* ignore */ }
  }

  // ── 封面 ────────────────────────────────────
  const coverObjectUrl = ref(null)
  const coverPreviewSrc = ref('')

  // ── 模板库 ──────────────────────────────────
  const templates = ref([])
  const activeTemplateId = ref(null)

  // ── 批量队列 ────────────────────────────────
  const batchQueue = ref([])
  const batchRunning = ref(false)
  const batchStopRequested = ref(false)
  const batchSequence = ref(0)

  // ── 表单数据 ────────────────────────────────
  const composeForm = ref({
    theme: '',
    audience: '',
    tone: '',
    length: '',
    angle: '',
    notes: '',
    autoGenerateCover: true,
  })

  const publishForm = ref({
    title: '',
    author: '',
    digest: '',
    content: '',
    contentType: 'markdown',
    publishImmediately: false,
  })

  const geminiPrompt = ref('')

  // ── 生成结果摘要 ────────────────────────────
  const packageResult = ref({ theme: '', model: '', keywords: [] })

  // ── 计算属性 ────────────────────────────────
  const activeTask = computed(() => serverState.value?.activeTask ?? serverState.value?.task ?? null)
  const isRunning = computed(() => activeTask.value?.status === 'running')

  const sessionStatus = computed(() => serverState.value?.wechatSession ?? '未准备')
  const browserChannel = computed(() => serverState.value?.browserChannel ?? '-')
  const openaiModelBadge = computed(() => serverState.value?.openaiModel ?? '-')
  const openaiStatus = computed(() => settings.value.openaiApiKey ? '已配置' : '等待 Key')
  const geminiStatus = computed(() => settings.value.geminiApiKey ? '已配置' : '等待 Key')
  const geminiWebStatus = computed(() => serverState.value?.geminiWebStatus ?? '未登录')
  const geminiWebSessionLabel = computed(() => serverState.value?.geminiWebSessionLabel ?? '需要预登录')
  const geminiWebSessionStatus = computed(() => serverState.value?.geminiWebSessionStatus ?? '尚未预登录')
  const providerLabel = computed(() => settings.value.imageProvider === 'web' ? 'Gemini Web 会员' : 'Gemini API')

  const batchPendingCount = computed(() => batchQueue.value.filter(i => i.status === 'pending').length)
  const batchRunningCount = computed(() => batchQueue.value.filter(i => i.status === 'running').length)
  const batchDoneCount = computed(() => batchQueue.value.filter(i => ['done', 'failed'].includes(i.status)).length)

  // ── 运行历史 ────────────────────────────────
  const history = ref([])

  // ── 任务标签工具 ────────────────────────────
  function taskStatusLabel(status) {
    const map = { running: '运行中', completed: '已完成', failed: '失败' }
    return map[status] ?? status ?? '空闲'
  }

  function taskLabelText(task) {
    if (!task) return '空闲'
    const map = {
      compose: `生成文章：${task.theme ?? ''}`,
      'generate-image': '生成封面图',
      'wechat-login': '公众号登录',
      'gemini-web-login': 'Gemini 预登录',
      publish: `发布文章：${task.title ?? ''}`,
      batch: `批量任务 [${task.index ?? 0}/${task.total ?? 0}]`,
    }
    return map[task.kind] ?? task.kind ?? '空闲'
  }

  // ── 拉取服务器状态 ──────────────────────────
  // 标记：本轮轮询周期内是否曾经处于登录状态（用于检测被踢出）
  let wasEverAuthenticated = false

  async function fetchState() {
    try {
      const res = await fetch('/api/state')
      if (res.ok) {
        const data = await res.json()
        serverState.value = data

        // 检测被其他 IP 顶掉：之前已登录，但现在后端说没登录
        const currentlyLoggedIn = data?.data?.loggedIn === true
        if (wasEverAuthenticated && !currentlyLoggedIn) {
          window.dispatchEvent(new CustomEvent('app:force-login'))
          return
        }
        if (currentlyLoggedIn) {
          wasEverAuthenticated = true
        }

        // 同步场景偏好到 workspace store（仅当后端场景与前端不同时）
        const serverScene = data?.activeScene ?? data?.uiPreferences?.sceneId
        if (serverScene) {
          const ws = useWorkspaceStore()
          if (ws.activeScene !== serverScene) {
            ws.initSceneFromServer(serverScene)
          }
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

  // ── 加载模板 ────────────────────────────────
  async function fetchTemplates() {
    try {
      const res = await fetch('/api/templates')
      if (res.ok) {
        const data = await res.json()
        templates.value = data.templates ?? []
      }
    } catch { /* ignore */ }
  }

  // ── 加载历史 ────────────────────────────────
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
    composeForm, publishForm, geminiPrompt, packageResult,
    history,
    // computed
    activeTask, isRunning, sessionStatus, browserChannel,
    openaiModelBadge, openaiStatus, geminiStatus,
    geminiWebStatus, geminiWebSessionLabel, geminiWebSessionStatus,
    providerLabel,
    batchPendingCount, batchRunningCount, batchDoneCount,
    // methods
    loadSettings, saveSettings, fetchState, startPolling, stopPolling,
    fetchTemplates, fetchHistory, taskStatusLabel, taskLabelText,
  }
})
