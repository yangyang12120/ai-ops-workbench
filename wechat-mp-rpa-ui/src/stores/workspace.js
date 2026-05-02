/**
 * @file stores/workspace.js
 * @description useWorkspaceStore — 工作空间状态管理
 *
 * 核心能力：
 *  1. 维护当前工作空间（'my' | 'shared'）
 *  2. setSpace(space) 切换工作区
 *  3. 文件列表管理 + 多选逻辑
 *  4. Codx process 调用
 */

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { openAiExtractStream } from '../services/aiStream.js'

export const useWorkspaceStore = defineStore('workspace', () => {
  // ─────────────────────────────────────────────
  // State: 页面导航（替代旧的工作空间切换）
  // ─────────────────────────────────────────────

  /** 当前活跃页面 */
  const activePage = ref('dashboard')

  const pages = [
    { key: 'dashboard',   label: '工作看板',   icon: 'dashboard' },
    { key: 'pipeline',    label: '发布流水线', icon: 'pipeline' },
    { key: 'cover',       label: '封面引擎',   icon: 'cover' },
    { key: 'files',       label: '个人库',     icon: 'files' },
  ]

  /** 加载状态 */
  const loading = ref(false)

  // ─────────────────────────────────────────────
  // State: 文件管理
  // ─────────────────────────────────────────────

  /** 文件列表 */
  const files = ref([])

  /** 文件加载中 */
  const filesLoading = ref(false)

  /** 当前选中的文件 ID 集合 */
  const selectedFileIds = ref(new Set())

  /** 文件类型过滤 */
  const fileTypeFilter = ref('')
  const fileTagFilter = ref('')

  /** Codx 指令输入 */
  const codxInstruction = ref('')

  /** Codx 处理中 */
  const codxProcessing = ref(false)

  /** Codx 结果 */
  const codxResult = ref(null)

  // ── 场景模式 ──

  /** 当前场景：'investment'（大宗投研） | 'operation'（策略运营） */
  const activeScene = ref('investment')

  /** 场景切换锁：setScene 异步期间阻止 fetchState 覆盖 */
  let sceneSwitching = false

  /** 场景配置表 */
  const SCENES = {
    investment: {
      key: 'investment',
      label: '新媒体运营',
      accentClass: 'scene-gold',
      sidebarComponents: ['AudioTranscriber', 'ContentAssistant', 'DailyBot'],
      nav: [
        { key: 'dashboard',   label: '工作看板',   icon: 'dashboard' },
        { key: 'pipeline',    label: '发布流水线', icon: 'pipeline' },
        { key: 'media-transcribe', label: '媒体转写', icon: 'files' },
        { key: 'cover',       label: '封面引擎',   icon: 'cover' },
        { key: 'files',       label: '个人库',     icon: 'files' },
      ],
      quickActions: [
        { key: 'summary',   label: '生成总结',     icon: '📋', prompt: '请对以上文件进行全面总结，提取核心内容。' },
        { key: 'viewpoint', label: '提取核心观点', icon: '💡', prompt: '请从以上文件中提取核心观点和关键论据，以条目形式呈现。' },
        { key: 'compare',   label: '对比分析',     icon: '⚖️', prompt: '请对这些文件进行对比分析，列出相同点和差异点。' },
        { key: 'risk',      label: '风险评估',     icon: '🛡️', prompt: '请分析以上文件中的风险因素，给出风险等级和应对建议。' },
      ],
    },
    operation: {
      key: 'operation',
      label: '舆情公关',
      accentClass: 'scene-green',
      sidebarComponents: ['CrisisRadar', 'SopEngine', 'TrainingVault'],
      nav: [
        { key: 'dashboard',      label: '工作看板',   icon: 'dashboard' },
        { key: 'ops-calendar',   label: '运营日历',   icon: 'kanban' },
        { key: 'kanban',         label: '任务看板',   icon: 'kanban' },
        { key: 'products',       label: '产品管理',   icon: 'pr-management' },
        { key: 'customers',      label: '客户管理',   icon: 'pr-management' },
        { key: 'monitoring',     label: '舆情监测',   icon: 'pr-management' },
        { key: 'operations',     label: '运营工作',   icon: 'pr-management' },
        { key: 'doc-editor',     label: '在线文档',   icon: 'doc-editor' },
        { key: 'sop-engine',     label: 'SOP 引擎',   icon: 'sop-engine' },
        { key: 'training-vault', label: '培训文档库', icon: 'training-vault' },
      ],
      quickActions: [
        { key: 'summary',   label: '内容概览',     icon: '📋', prompt: '请概览以上文件的核心内容，提炼适合传播的要点。' },
        { key: 'sop',       label: '转为 SOP 流程', icon: '🔄', prompt: '请将以上文件的内容整理为标准操作流程（SOP），以步骤编号形式呈现。' },
        { key: 'copywrite', label: '文案提炼',     icon: '✍️', prompt: '请从以上文件中提炼适合公众号传播的文案素材，包含标题建议和核心金句。' },
        { key: 'sentiment', label: '舆情分析',     icon: '📡', prompt: '请分析以上文件中涉及的品牌舆情和公众反馈，给出公关策略建议。' },
      ],
    },
  }

  /** 当前场景配置 */
  const sceneConfig = computed(() => SCENES[activeScene.value] ?? SCENES.investment)

  /** 当前场景的导航菜单 */
  const sceneNav = computed(() => sceneConfig.value.nav ?? pages)

  /** 切换场景（立即切 UI，后台静默同步到后端） */
  function setScene(key) {
    if (!SCENES[key]) return
    // 加锁：防止 fetchState 在后台 POST 完成前拉回旧值
    sceneSwitching = true

    // ① 立即切换前端 UI（零延迟感知）
    activeScene.value = key
    const defaultPage = SCENES[key].nav?.[0]?.key
    if (defaultPage) activePage.value = defaultPage
    // 清空文件选中状态
    selectedFileIds.value = new Set()
    fileTypeFilter.value = ''
    fileTagFilter.value = ''
    // 刷新文件列表（按新场景过滤）
    fetchFiles()

    // ② 后台静默同步到后端（不阻塞 UI）
    fetch('/api/v1/ui-preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sceneId: key }),
      credentials: 'include',
    }).catch(() => {}).finally(() => {
      // POST 完成后释放锁，轮询可正常同步
      setTimeout(() => { sceneSwitching = false }, 300)
    })
  }

  /** 从后端 state 初始化场景（启动时调用一次，或轮询同步时调用） */
  function initSceneFromServer(activeSceneFromServer) {
    // 场景切换锁激活期间，拒绝轮询覆盖（防止拉回旧值）
    if (sceneSwitching) return
    if (SCENES[activeSceneFromServer] && activeScene.value !== activeSceneFromServer) {
      activeScene.value = activeSceneFromServer
      // 同步重置页面到新场景的默认页，避免场景与页面不匹配
      const defaultPage = SCENES[activeSceneFromServer].nav?.[0]?.key
      if (defaultPage) activePage.value = defaultPage
    }
  }

  // ── AI Chat（SSE 流式） ──

  /** AI 提问舱是否打开 */
  const aiCockpitOpen = ref(false)

  /** AI 流式输出文本（实时追加） */
  const aiStreamText = ref('')

  /** AI 流式是否进行中 */
  const aiStreaming = ref(false)

  /** AI 对话历史（用于上下文） */
  const aiHistory = ref([])

  // ─────────────────────────────────────────────
  // Getters
  // ─────────────────────────────────────────────

  const isMySpace = computed(() => activePage.value !== 'shared')
  const isSharedSpace = computed(() => activePage.value === 'shared')
  const isDashboard = computed(() => activePage.value === 'dashboard')
  const isPipeline = computed(() => activePage.value === 'pipeline')

  /** 当前选中的文件对象列表 */
  const selectedFiles = computed(() =>
    files.value.filter(f => selectedFileIds.value.has(f.id))
  )

  /** 选中文件数量 */
  const selectedDeletableFiles = computed(() =>
    selectedFiles.value.filter(file => file?.deletable !== false)
  )

  const selectedCount = computed(() => selectedFileIds.value.size)

  /** 是否有文件被选中 */
  const hasSelection = computed(() => selectedFileIds.value.size > 0)

  const hasDeletableSelection = computed(() => selectedDeletableFiles.value.length > 0)

  /** 全选状态 */
  const isAllSelected = computed(() =>
    filteredFiles.value.length > 0 && selectedFileIds.value.size === filteredFiles.value.length
  )

  /** 过滤后的文件列表 */
  const filteredFiles = computed(() => {
    return files.value.filter(file => {
      if (fileTypeFilter.value && file.type !== fileTypeFilter.value) return false
      if (fileTagFilter.value && !getFileTags(file).includes(fileTagFilter.value)) return false
      return true
    })
  })

  /** 文件类型统计 */
  const fileTypeStats = computed(() => {
    const stats = {}
    for (const f of files.value) {
      stats[f.type] = (stats[f.type] || 0) + 1
    }
    return stats
  })

  const fileTagStats = computed(() => {
    const stats = {}
    for (const file of files.value) {
      for (const tag of getFileTags(file)) {
        stats[tag] = (stats[tag] || 0) + 1
      }
    }
    return stats
  })

  function getFileTags(file) {
    const tags = new Set()
    const name = String(file?.name || file?.filename || '').toLowerCase()
    const type = String(file?.type || '').toLowerCase()
    const mime = String(file?.mime || file?.mimeType || '').toLowerCase()
    const source = String(file?.source || file?.origin || file?.parser || '').toLowerCase()
    const ext = name.includes('.') ? name.split('.').pop() : ''
    const hasExt = (...exts) => exts.includes(ext)
    const hasText = (...words) => words.some(word => name.includes(word) || source.includes(word))

    if (type === 'image' || mime.startsWith('image/') || hasExt('png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp')) tags.add('图片')
    if (mime.startsWith('video/') || hasExt('mp4', 'mov', 'avi', 'mkv', 'webm', '3gp')) tags.add('视频')
    if (mime.startsWith('audio/') || hasExt('mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'wma')) tags.add('音频')
    if (hasExt('lrc', 'srt', 'vtt', 'ass')) tags.add('字幕')
    if (type === 'pdf' || type === 'markdown' || type === 'text' || hasExt('pdf', 'doc', 'docx', 'txt', 'md', 'wps')) tags.add('文档')
    if (hasExt('xls', 'xlsx', 'csv')) tags.add('表格')
    if (hasText('feishu', '飞书', 'share-import', 'share-imports')) tags.add('飞书导入')
    if (hasText('cover', '封面', 'poster')) tags.add('封面')
    if (!tags.size || hasText('素材', 'asset', 'material')) tags.add('素材')
    return Array.from(tags)
  }

  // ─────────────────────────────────────────────
  // Actions
  // ─────────────────────────────────────────────

  /**
   * 切换页面
   * @param {string} page
   */
  function setPage(page) {
    if (page === activePage.value) return
    loading.value = true
    activePage.value = page
    setTimeout(() => { loading.value = false }, 300)
  }

  // ── 文件操作 ────────────────────────────────

  /** 加载文件列表 — 对接 /api/v1/files，按场景过滤 */
  async function fetchFiles() {
    filesLoading.value = true
    try {
      const res = await fetch(`/api/v1/files?scene_id=${activeScene.value}`)
      if (res.ok) {
        const json = await res.json()
        // 兼容后端两种格式：{success, data} 和 {files}
        const list = json?.data ?? json?.files ?? []
        files.value = Array.isArray(list) ? list : []
      }
    } catch { /* ignore */ }
    finally { filesLoading.value = false }
  }

  /** 切换单个文件选中 */
  function toggleFileSelect(fileId) {
    const next = new Set(selectedFileIds.value)
    if (next.has(fileId)) {
      next.delete(fileId)
    } else {
      next.add(fileId)
    }
    selectedFileIds.value = next
  }

  /** 全选 / 取消全选 */
  function toggleSelectAll() {
    if (isAllSelected.value) {
      selectedFileIds.value = new Set()
    } else {
      selectedFileIds.value = new Set(filteredFiles.value.map(f => f.id))
    }
  }

  /** 清空选中 */
  function clearSelection() {
    selectedFileIds.value = new Set()
  }

  function findFileById(fileId) {
    return files.value.find(file => file.id === fileId) ?? null
  }

  function buildDeleteFileUrl(fileId) {
    const params = new URLSearchParams()
    if (activeScene.value) {
      params.set('scene_id', activeScene.value)
    }
    const query = params.toString()
    return `/api/v1/files/${encodeURIComponent(fileId)}${query ? `?${query}` : ''}`
  }

  /** 删除单个文件 */
  async function deleteFile(fileId) {
    const file = findFileById(fileId)
    if (file && file.deletable === false) {
      return false
    }

    try {
      const res = await fetch(buildDeleteFileUrl(fileId), { method: 'DELETE' })
      if (res.ok) {
        files.value = files.value.filter(f => f.id !== fileId)
        const next = new Set(selectedFileIds.value)
        next.delete(fileId)
        selectedFileIds.value = next
        return true
      }
    } catch { /* ignore */ }

    return false
  }

  /** 删除选中文件 */
  async function deleteSelected() {
    const ids = selectedDeletableFiles.value.map(file => file.id)
    if (!ids.length) return
    await Promise.all(ids.map(id => deleteFile(id)))
  }

  /** 上传文件 — 对接 /api/v1/files/upload，按场景存入对应目录 */
  async function uploadFiles(fileList) {
    if (!fileList || fileList.length === 0) return { success: 0, fail: 0, files: [] }
    let success = 0
    let fail = 0
    let uploadedFiles = []
    const formData = new FormData()
    for (const f of fileList) {
      formData.append('files', f)
    }
    // 附加 scene_id，让后端存入对应存储空间
    formData.append('scene_id', activeScene.value)
    try {
      const res = await fetch('/api/v1/files/upload', {
        method: 'POST',
        body: formData,
      })
      if (res.ok) {
        const json = await res.json().catch(() => ({}))
        success = fileList.length
        uploadedFiles = Array.isArray(json?.data ?? json?.files) ? (json?.data ?? json?.files) : []
        await fetchFiles() // 刷新列表
      } else {
        fail = fileList.length
      }
    } catch {
      fail = fileList.length
    }
    return { success, fail, files: uploadedFiles }
  }

  /** 设置文件类型过滤 */
  function setFileTypeFilter(type) {
    fileTypeFilter.value = type
    selectedFileIds.value = new Set()
    fetchFiles()
  }

  function setFileTagFilter(tag) {
    fileTagFilter.value = tag
    selectedFileIds.value = new Set()
  }

  // ── Codx 操作 ───────────────────────────────

  /** 调用 Codx process 接口 — 携带 file_ids 供后端文档粉碎 */
  async function callCodxProcess() {
    if (!codxInstruction.value.trim() || selectedFiles.value.length === 0) return
    codxProcessing.value = true
    codxResult.value = null
    try {
      const res = await fetch('/api/codx/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          files: selectedFiles.value.map(f => ({ name: f.name, url: f.url, type: f.type })),
          instruction: codxInstruction.value.trim(),
          file_ids: selectedFiles.value.map(f => f.id),
        }),
      })
      const data = await res.json()
      if (data.ok) {
        codxResult.value = data.data
      } else {
        codxResult.value = { error: data.error }
      }
    } catch (err) {
      codxResult.value = { error: err.message }
    } finally {
      codxProcessing.value = false
    }
  }

  /** 清除 Codx 结果 */
  function clearCodxResult() {
    codxResult.value = null
  }

  // ── AI Chat（SSE 流式） ─────────────────────────

  /** 打开/关闭 AI 提问舱 */
  function toggleAiCockpit(forceState) {
    aiCockpitOpen.value = forceState !== undefined ? forceState : !aiCockpitOpen.value
  }

  /**
   * 调用流式 AI 接口（SSE 打字机）
   * 后端接口：POST /api/v1/ai/extract
   * SSE 格式：data: {"text":"字"} 或 data: [DONE]
   *
   * @param {string} instruction - 用户指令
   * @param {AbortSignal} [signal] - 取消信号
   * @returns {Promise<void>}
   */
  async function callAiChat(instruction, signal) {
    if (!instruction?.trim() || aiStreaming.value) return

    aiStreaming.value = true
    aiStreamText.value = ''
    signal?.throwIfAborted?.()

    try {
      const res = await openAiExtractStream({
        prompt: instruction.trim(),
        files: selectedFiles.value,
        context: {
          scene: activeScene.value,
          activePage: activePage.value,
          selectedFilesCount: selectedFiles.value.length,
        },
        signal,
      })

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed) continue
          if (trimmed === 'data: [DONE]') {
            aiHistory.value.push({ role: 'user', content: instruction.trim() })
            aiHistory.value.push({ role: 'assistant', content: aiStreamText.value })
            if (aiHistory.value.length > 20) aiHistory.value = aiHistory.value.slice(-20)
            return
          }
          if (!trimmed.startsWith('data: ')) continue
          try {
            const json = JSON.parse(trimmed.slice(6))
            if (json.error) {
              aiStreamText.value += `\n\n❌ ${json.error}`
            } else {
              const chunk = normalizeAiStreamChunk(json.text ?? json.content ?? '')
              if (chunk) aiStreamText.value += chunk
            }
          } catch { /* skip malformed JSON */ }
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        if (!aiStreamText.value) aiStreamText.value = '（已取消）'
      } else {
        aiStreamText.value = `❌ ${err.message || '未知错误'}`
      }
    } finally {
      aiStreaming.value = false
    }
  }

  /** 清除 AI 对话 */
  function clearAiChat() {
    aiStreamText.value = ''
    aiHistory.value = []
  }

  function normalizeAiStreamChunk(value) {
    return String(value ?? '')
      .normalize('NFC')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  }

  return {
    // state: 页面导航
    activePage,
    pages,
    loading,
    // state: 文件
    files,
    filesLoading,
    selectedFileIds,
    fileTypeFilter,
    fileTagFilter,
    codxInstruction,
    codxProcessing,
    codxResult,
    // state: AI Chat
    aiCockpitOpen,
    aiStreamText,
    aiStreaming,
    aiHistory,
    // state: Scene
    activeScene,
    SCENES,
    // getters
    isMySpace,
    isSharedSpace,
    isDashboard,
    isPipeline,
    selectedFiles,
    selectedCount,
    hasSelection,
    hasDeletableSelection,
    isAllSelected,
    filteredFiles,
    fileTypeStats,
    fileTagStats,
    sceneConfig,
    sceneNav,
    // actions: 页面导航
    setPage,
    // actions: 文件
    fetchFiles,
    toggleFileSelect,
    toggleSelectAll,
    clearSelection,
    deleteFile,
    deleteSelected,
    uploadFiles,
    setFileTypeFilter,
    setFileTagFilter,
    getFileTags,
    // actions: Codx
    callCodxProcess,
    clearCodxResult,
    // actions: AI Chat
    toggleAiCockpit,
    callAiChat,
    clearAiChat,
    // actions: Scene
    setScene,
    initSceneFromServer,
  }
})
