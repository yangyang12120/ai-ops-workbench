<script setup>
/**
 * DocEditor.vue
 * 舆情公关场景 — 个人文档库编辑器（独立页面级组件）
 *
 * 架构：
 *  左侧：文档列表侧栏（已绑定飞书文档 + 本地创建文档）
 *  右侧：TipTap 富文本编辑器主体
 *
 * 数据流：
 *  飞书文档 → Webhook → 后端 JSON → 前端编辑器（实时）
 *  前端编辑 → debounce 2s → 后端 JSON 存储
 *  本地创建 → 直接存后端 JSON
 *
 * 飞书 API 对接状态：已对接（Token 自动刷新 + raw_content/blocks 双路拉取 + Webhook 实时推送 + 手动同步按钮）
 */
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import Highlight from '@tiptap/extension-highlight'
import Image from '@tiptap/extension-image'
import Link from '@tiptap/extension-link'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { Table } from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import { authorizedFetch } from '../../services/http.js'
import DocEditorFeishuBindModal from './DocEditorFeishuBindModal.vue'
import DocEditorImportOverview from './DocEditorImportOverview.vue'
import DocEditorSidebar from './DocEditorSidebar.vue'
import DocEditorWorkspaceHero from './DocEditorWorkspaceHero.vue'
import FeishuWebhookPanel from './FeishuWebhookPanel.vue'
import FeishuWikiManager from './FeishuWikiManager.vue'

// ── 文档列表数据 ──────────────────────────────────────────────
const docs = ref([])
const docsLoading = ref(true)
const activeDocId = ref(null)
const activeDocContent = ref(null)
const saving = ref(false)
const syncing = ref(false)
const syncFeedback = ref('')
const lastSyncFromFeishu = ref(null) // 飞书同步时间戳
const showImportedRawView = ref(false)

// ── 新建文档弹窗 ──────────────────────────────────────────────
const showNewDocModal = ref(false)
const newDocTitle = ref('')

// ── 绑定飞书文档弹窗 ──────────────────────────────────────────
const showBindModal = ref(false)
const feishuDocUrl = ref('')
const binding = ref(false) // 绑定中 loading 状态

// ── 工具面板切换 ────────────────────────────────────────────────
const activeToolPanel = ref('') // '' | 'webhook' | 'wiki'

// 知识库批量绑定状态
const wikiParsing = ref(false)        // 正在解析知识库链接
const wikiDocs = ref([])              // 知识库解析出的文档列表
const wikiChecked = ref(new Set())    // 已勾选的文档 objToken 集合
const bindMode = ref('single')        // 'single' | 'wiki'
const wikiError = ref('')             // 知识库解析错误信息

// ── 搜索 / 过滤 ──────────────────────────────────────────────
const feishuSessionLoading = ref(false)
const feishuLoginStarting = ref(false)
const feishuSessionReady = ref(false)
const feishuSessionHint = ref('尚未检查飞书共享盘登录状态')
const feishuLoginMode = ref('qr')
const feishuLoginTaskId = ref('')
const feishuLoginPreviewPath = ref('')
const feishuLoginPreviewUrl = ref('')
const feishuLoginTaskState = ref('')
const feishuLoginTaskMessage = ref('')
const feishuLoginImageError = ref('')
let feishuSessionPollTimer = null
let feishuLoginPreviewObjectUrl = ''

const searchQuery = ref('')
const docSourceFilter = ref('all')
const docsSummary = computed(() => {
  const total = docs.value.length
  const feishu = docs.value.filter((doc) => doc.source === 'feishu').length
  const local = docs.value.filter((doc) => doc.source !== 'feishu').length
  const issues = docs.value.filter((doc) => doc.lastSyncError).length
  return { total, feishu, local, issues }
})
const filteredDocs = computed(() => {
  const keyword = searchQuery.value.trim().toLowerCase()
  return docs.value.filter((doc) => {
    const inSource = docSourceFilter.value === 'all' || doc.source === docSourceFilter.value
    const inKeyword = !keyword
      || (doc.title || '').toLowerCase().includes(keyword)
      || (doc.source || '').toLowerCase().includes(keyword)
    return inSource && inKeyword
  })
})

// ── 当前文档 ──────────────────────────────────────────────────
const activeDoc = computed(() =>
  docs.value.find(d => d.id === activeDocId.value) || null
)
const activeDocSyncError = computed(() => activeDoc.value?.lastSyncError || '')
const activeDocSourceText = computed(() =>
  activeDoc.value?.source === 'feishu' ? '飞书文档' : '本地文档'
)
const activeDocImportSource = computed(() => activeDocContent.value?.importSource || {})
const activeDocImportSummary = computed(() => activeDocImportSource.value?.summary || {})

function looksLikeFolderImportContent(content) {
  if (!content) return false

  const importSource = content.importSource || {}
  if (importSource.linkType === 'folder' || String(importSource.method || '').startsWith('browser-folder')) {
    return true
  }

  const blob = `${content.html || ''}\n${content.text || ''}`
  if (!blob.trim()) return false

  return /Imported from Feishu shared folder/i.test(blob)
    || /Only the first \d+ importable items were processed/i.test(blob)
    || /No importable files were detected in this folder view/i.test(blob)
    || (
      /<ul[\s>]/i.test(blob)
      && /<(h1|h2|h3|section)[\s>]/i.test(blob)
      && /\((folder|file|sheets?|doc|wiki|external|link)\)/i.test(blob)
    )
}

const activeDocIsFolderImport = computed(() => (
  activeDoc.value?.source === 'feishu'
  && looksLikeFolderImportContent(activeDocContent.value)
))
const activeDocSummaryText = computed(() => {
  if (!activeDoc.value) return '选择文档后即可继续编辑'
  if (activeDoc.value.source === 'feishu') {
    if (activeDocIsFolderImport.value) {
      return '这是飞书共享文件夹导入结果。页面会优先整理目录项、导入状态和内容块，再决定是否查看原始长文。'
    }
    return feishuSessionReady.value
      ? '服务端飞书会话已就绪，可以直接同步共享文档或文件夹内容。'
      : '这是飞书导入文档，支持手动同步，也会接收实时更新回写。'
  }
  return '本地文档适合补充总结、整理草稿和运营记录，不依赖飞书会话。'
})
const activeDocMetaItems = computed(() => {
  if (!activeDoc.value) return []
  const items = [
    { label: '来源', value: activeDocSourceText.value },
    { label: '最近保存', value: activeDoc.value.lastSaved ? formatTime(activeDoc.value.lastSaved) : '未保存' },
    { label: '最近同步', value: lastSyncFromFeishu.value || (activeDoc.value.lastSync ? formatTime(activeDoc.value.lastSync) : '未同步') },
  ]
  if (activeDocIsFolderImport.value) {
    items.push(
      { label: '导入模式', value: '目录概览' },
      { label: '可导入条目', value: String(activeDocImportSummary.value?.importableEntries ?? 0) },
    )
  }
  return items
})
const docWorkspaceStats = computed(() => {
  const filtered = searchQuery.value.trim() || docSourceFilter.value !== 'all'
  return [
    {
      key: 'library',
      label: '资料库',
      value: docsLoading.value ? '读取中' : `${docsSummary.value.total} 份`,
      hint: `飞书 ${docsSummary.value.feishu} / 本地 ${docsSummary.value.local}`,
      tone: 'mint',
    },
    {
      key: 'visible',
      label: '当前列表',
      value: `${filteredDocs.value.length} 份`,
      hint: filtered ? '已按条件筛选' : '全部文档可见',
      tone: 'blue',
    },
    {
      key: 'issues',
      label: '同步异常',
      value: docsSummary.value.issues ? `${docsSummary.value.issues} 条` : '无异常',
      hint: docsSummary.value.issues ? '优先处理异常文档' : '同步状态稳定',
      tone: docsSummary.value.issues ? 'danger' : 'mint',
    },
    {
      key: 'session',
      label: '飞书会话',
      value: feishuSessionTagText.value,
      hint: feishuSessionPanelText.value,
      tone: feishuSessionReady.value ? 'mint' : 'amber',
    },
  ]
})
const activeDocFlowSteps = computed(() => {
  if (!activeDoc.value) return []
  const importMethod = activeDocImportSource.value?.method
  const savedText = saving.value
    ? '自动保存中'
    : (activeDoc.value.lastSaved ? `已保存 ${formatTime(activeDoc.value.lastSaved)}` : '等待首次保存')
  const syncValue = (() => {
    if (activeDoc.value.source !== 'feishu') return '本地保存'
    if (activeDocSyncError.value) return '同步异常'
    if (syncing.value) return '同步中'
    return lastSyncFromFeishu.value || (activeDoc.value.lastSync ? '已同步' : '待同步')
  })()
  const syncHint = (() => {
    if (activeDoc.value.source !== 'feishu') return '不依赖飞书会话'
    if (activeDocSyncError.value) return '查看上方异常提示'
    if (syncing.value) return '正在拉取最新内容'
    return activeDoc.value.lastSync ? formatTime(activeDoc.value.lastSync) : '可手动同步飞书'
  })()
  return [
    {
      key: 'source',
      index: '01',
      label: '资料来源',
      value: activeDocSourceText.value,
      hint: importMethod ? `导入方式 ${importMethod}` : (activeDoc.value.source === 'feishu' ? '共享资料进入工作台' : '本地资料沉淀'),
      tone: 'mint',
      state: 'done',
    },
    {
      key: 'sync',
      index: '02',
      label: '同步状态',
      value: syncValue,
      hint: syncHint,
      tone: activeDocSyncError.value ? 'danger' : (syncing.value ? 'blue' : 'mint'),
      state: activeDocSyncError.value ? 'error' : (syncing.value ? 'active' : 'done'),
    },
    {
      key: 'mode',
      index: '03',
      label: '处理模式',
      value: activeDocIsFolderImport.value && !showImportedRawView ? '目录概览' : '正文编辑',
      hint: activeDocIsFolderImport.value
        ? (showImportedRawView.value ? '正在查看原始导入正文' : '先核对目录项再展开原文')
        : savedText,
      tone: activeDocIsFolderImport.value ? 'amber' : 'blue',
      state: activeDocIsFolderImport.value ? 'active' : 'done',
    },
  ]
})
const currentShareUrl = computed(() => feishuDocUrl.value.trim() || undefined)
const shouldShowFeishuLoginPreview = computed(() => {
  if (feishuLoginStarting.value || feishuLoginTaskMessage.value || feishuLoginImageError.value) return true
  if (!feishuLoginTaskId.value) return false
  return !feishuSessionReady.value || feishuLoginTaskState.value !== 'completed'
})
const feishuSessionTagText = computed(() => {
  if (feishuSessionLoading.value) return '检查中'
  return feishuSessionReady.value ? '已登录' : '待登录'
})
const feishuSessionPanelText = computed(() => {
  if (feishuSessionLoading.value) return '正在检查服务端飞书共享盘会话...'
  return feishuSessionHint.value
})
const bindGuideSteps = computed(() => ([
  {
    key: 'login',
    index: '01',
    title: '连接飞书会话',
    description: feishuSessionReady.value
      ? '当前服务端会话已经就绪，可以直接导入共享链接。'
      : '先建立服务端登录态，后续导入共享文件夹和文档会更稳定。',
    state: feishuSessionReady.value ? 'done' : (feishuLoginStarting.value || shouldShowFeishuLoginPreview.value ? 'active' : 'idle'),
  },
  {
    key: 'link',
    index: '02',
    title: '粘贴共享链接',
    description: '支持 docx、wiki、drive 文件夹等飞书链接，系统会自动识别类型。',
    state: feishuDocUrl.value.trim() ? 'active' : 'idle',
  },
  {
    key: 'import',
    index: '03',
    title: '导入并进入文档列表',
    description: '成功后会自动进入左侧列表，后续可以继续同步、编辑和查看异常。',
    state: binding.value ? 'active' : ((wikiDocs.value.length || syncFeedback.value) ? 'done' : 'idle'),
  },
]))
const wikiSelectedCount = computed(() => wikiChecked.value.size)
const wikiCheckedTokens = computed(() => Array.from(wikiChecked.value))

async function fetchFeishuLoginTaskSummary(taskId = feishuLoginTaskId.value) {
  if (!taskId) return null
  try {
    const res = await authorizedFetch(`/api/history/${encodeURIComponent(taskId)}`)
    if (!res.ok) return null
    return await res.json().catch(() => null)
  } catch {
    return null
  }
}

function revokeFeishuLoginPreviewObjectUrl() {
  if (feishuLoginPreviewObjectUrl) {
    URL.revokeObjectURL(feishuLoginPreviewObjectUrl)
    feishuLoginPreviewObjectUrl = ''
  }
}

async function loadFeishuLoginPreview(previewPath = feishuLoginPreviewPath.value, allowFallback = true) {
  if (!previewPath) {
    revokeFeishuLoginPreviewObjectUrl()
    feishuLoginPreviewUrl.value = ''
    return false
  }
  const cacheBust = `t=${Date.now()}`
  const url = previewPath.includes('?') ? `${previewPath}&${cacheBust}` : `${previewPath}?${cacheBust}`
  try {
    const res = await authorizedFetch(url)
    if (!res.ok) throw new Error(`二维码预览请求失败（HTTP ${res.status}）`)
    const blob = await res.blob()
    if (!blob.type.startsWith('image/')) {
      throw new Error('服务端返回的不是图片文件')
    }
    revokeFeishuLoginPreviewObjectUrl()
    feishuLoginPreviewObjectUrl = URL.createObjectURL(blob)
    feishuLoginPreviewUrl.value = feishuLoginPreviewObjectUrl
    feishuLoginImageError.value = ''
    return true
  } catch (error) {
    const summary = await fetchFeishuLoginTaskSummary()
    const screenshots = Array.isArray(summary?.screenshots) ? summary.screenshots : []
    const fallbackPath = allowFallback
      ? (screenshots.find((item) => item?.url && item.url !== previewPath)?.url || '')
      : ''
    if (fallbackPath) {
      feishuLoginPreviewPath.value = fallbackPath
      return loadFeishuLoginPreview(fallbackPath, false)
    }
    if (summary?.error) {
      feishuLoginTaskState.value = 'failed'
      feishuLoginTaskMessage.value = summary.error
      feishuSessionHint.value = `服务端登录失败：${summary.error}`
    }
    revokeFeishuLoginPreviewObjectUrl()
    feishuLoginPreviewUrl.value = ''
    feishuLoginImageError.value = error?.message || '二维码截图暂时无法读取'
    return false
  }
}

function upsertDocMeta(docMeta) {
  if (!docMeta?.id) return
  const index = docs.value.findIndex(doc => doc.id === docMeta.id)
  if (index === -1) {
    docs.value.unshift(docMeta)
    return
  }
  docs.value[index] = { ...docs.value[index], ...docMeta }
}

function buildSyncSuccessMessage(content) {
  const method = content?.importSource?.method || ''
  if (method === 'browser-download') return '已通过分享页下载并导入本地内容'
  if (method === 'browser-dom') return '已通过分享页兼容抓取同步内容'
  return ''
}

// ── TipTap 编辑器 ─────────────────────────────────────────────
function resolveSyncSuccessMessage(content) {
  const method = content?.importSource?.method || ''
  if (method === 'browser-folder') return '已通过飞书共享盘会话枚举并导入文件夹内容'
  return buildSyncSuccessMessage(content)
}

async function fetchFeishuShareSession(url = currentShareUrl.value) {
  feishuSessionLoading.value = true
  try {
    const query = url ? `?url=${encodeURIComponent(url)}` : ''
    const res = await authorizedFetch(`/api/feishu/share-session${query}`)
    const json = await res.json().catch(() => ({}))
    if (res.ok && json.ok) {
      feishuSessionReady.value = !!json.data?.ready
      feishuSessionHint.value = json.data?.message || (feishuSessionReady.value ? '飞书共享盘登录已就绪' : '飞书共享盘登录仍不可用')
      return feishuSessionReady.value
    }
    feishuSessionReady.value = false
    feishuSessionHint.value = json.error || `检查失败（HTTP ${res.status}）`
  } catch (e) {
    feishuSessionReady.value = false
    feishuSessionHint.value = e?.message || '检查飞书共享盘登录状态失败'
  } finally {
    feishuSessionLoading.value = false
  }
  return false
}

function stopFeishuShareSessionPolling() {
  if (feishuSessionPollTimer) {
    clearInterval(feishuSessionPollTimer)
    feishuSessionPollTimer = null
  }
}

function startFeishuShareSessionPolling() {
  stopFeishuShareSessionPolling()
  let polling = false
  feishuSessionPollTimer = setInterval(async () => {
    if (polling) return
    polling = true
    try {
      const task = await refreshFeishuLoginTask()
      if (task?.ok || feishuLoginTaskState.value === 'completed' || feishuLoginTaskState.value === 'failed') {
        stopFeishuShareSessionPolling()
      }
    } finally {
      polling = false
    }
  }, 3000)
}

function setFeishuLoginPreview(taskId, previewUrl = '') {
  feishuLoginTaskId.value = taskId || ''
  if (!feishuLoginTaskId.value) {
    feishuLoginPreviewPath.value = ''
    revokeFeishuLoginPreviewObjectUrl()
    feishuLoginPreviewUrl.value = ''
    feishuLoginImageError.value = ''
    return
  }
  const fallback = `/logs/${encodeURIComponent(feishuLoginTaskId.value)}/feishu-share-login-start.png`
  feishuLoginPreviewPath.value = previewUrl || fallback
}

async function refreshFeishuLoginTask(taskId = feishuLoginTaskId.value) {
  if (!taskId) return null
  try {
    const res = await authorizedFetch(`/api/history/${encodeURIComponent(taskId)}`)
    if (!res.ok) return null
    const json = await res.json().catch(() => ({}))
    feishuLoginTaskState.value = json?.ok ? 'completed' : (json?.error ? 'failed' : 'running')
    feishuLoginTaskMessage.value = json?.error || ''
    const screenshots = Array.isArray(json?.screenshots) ? json.screenshots : []
    const readyShot = screenshots.find((item) => item?.name === 'feishu-share-login-ready.png')?.url || ''
    const startShot = screenshots.find((item) => item?.name === 'feishu-share-login-start.png')?.url
      || screenshots.find((item) => item?.name === 'feishu-share-login-timeout.png')?.url
      || readyShot
      || screenshots[0]?.url
      || ''
    if (json?.ok) {
      feishuSessionReady.value = true
      feishuSessionHint.value = '已检测到服务端缓存登录态，可直接同步，无需再次扫码'
      feishuLoginImageError.value = ''
      if (readyShot) {
        setFeishuLoginPreview(taskId, readyShot)
      }
      revokeFeishuLoginPreviewObjectUrl()
      feishuLoginPreviewUrl.value = ''
      return json
    }
    if (startShot) {
      setFeishuLoginPreview(taskId, startShot)
      await loadFeishuLoginPreview(startShot)
    }
    if (json?.error) {
      feishuSessionHint.value = `服务端登录失败：${json.error}`
    } else if (startShot) {
      feishuSessionHint.value = '服务端二维码已生成，请直接扫码登录飞书'
    } else if (!feishuSessionReady.value) {
      feishuSessionHint.value = '登录任务已创建，正在生成服务端二维码...'
    }
    return json
  } catch {
    return null
  }
}

function handleFeishuPreviewError() {
  feishuLoginImageError.value = '二维码截图暂未生成。通常是服务端浏览器启动失败，或登录任务仍在初始化中。'
}

function handleFeishuPreviewLoad() {
  feishuLoginImageError.value = ''
}

async function loadLatestFeishuLoginHistory() {
  try {
    const res = await authorizedFetch('/api/state')
    const json = await res.json().catch(() => ({}))
    const history = Array.isArray(json?.history) ? json.history : []
    const latest = history.find((item) => item?.command === 'feishu-share-login')
    if (!latest?.id) return
    feishuLoginTaskId.value = latest.id
    feishuLoginTaskState.value = latest?.ok ? 'completed' : (latest?.error ? 'failed' : 'running')
    feishuLoginTaskMessage.value = latest.error || ''
    const preview = Array.isArray(latest.screenshots) ? latest.screenshots[0]?.url : ''
    if (latest?.ok) {
      feishuSessionReady.value = true
      feishuSessionHint.value = '已恢复最近一次服务端登录态，可直接同步，无需再次扫码'
      revokeFeishuLoginPreviewObjectUrl()
      feishuLoginPreviewUrl.value = ''
      return
    }
    if (preview) {
      setFeishuLoginPreview(latest.id, preview)
      await loadFeishuLoginPreview(preview)
    }
    if (!latest.error && preview) {
      feishuSessionHint.value = '已恢复最近一次服务端二维码，请直接扫码继续登录。'
    }
    if (latest.error) {
      feishuSessionHint.value = `最近一次服务端登录失败：${latest.error}`
    }
  } catch {
    // ignore
  }
}

async function startFeishuShareLogin() {
  feishuLoginStarting.value = true
  feishuLoginTaskState.value = 'starting'
  feishuLoginTaskMessage.value = ''
  feishuLoginImageError.value = ''
  feishuSessionHint.value = '正在创建服务端飞书登录任务...'
  try {
    const existingReady = await fetchFeishuShareSession(currentShareUrl.value)
    if (existingReady) {
      feishuLoginTaskState.value = 'completed'
      feishuLoginTaskMessage.value = ''
      feishuSessionHint.value = '已检测到服务端缓存登录态，可直接同步，无需再次扫码'
      setFeishuLoginPreview('')
      return
    }
    const res = await authorizedFetch('/api/feishu/share-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: currentShareUrl.value || undefined,
        mode: 'qr',
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (res.ok && json.ok) {
      feishuLoginMode.value = json?.task?.loginMode || 'qr'
      feishuLoginTaskState.value = 'running'
      setFeishuLoginPreview(json?.task?.id, json?.task?.previewUrl)
      await loadFeishuLoginPreview()
      feishuSessionHint.value = feishuLoginMode.value === 'interactive'
        ? '服务端正在尝试打开飞书浏览器窗口，请在服务器桌面完成扫码登录'
        : '已切换为服务端二维码登录模式，请直接扫描下方二维码完成飞书登录'
      await refreshFeishuLoginTask(json?.task?.id)
      startFeishuShareSessionPolling()
      return
    }
    feishuLoginTaskState.value = 'failed'
    feishuLoginTaskMessage.value = json.error || ''
    feishuSessionHint.value = json.error || `启动飞书登录失败（HTTP ${res.status}）`
  } catch (e) {
    feishuSessionHint.value = e?.message || '启动飞书登录失败'
  } finally {
    if (feishuLoginTaskState.value === 'starting') {
      feishuLoginTaskState.value = 'failed'
      feishuLoginTaskMessage.value = feishuSessionHint.value || '服务端登录任务启动失败'
    }
    feishuLoginStarting.value = false
  }
}

const editor = useEditor({
  content: '<p>开始编辑...</p>',
  extensions: [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
    }),
    Placeholder.configure({ placeholder: '开始输入内容...' }),
    Underline,
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Highlight.configure({ multicolor: true }),
    Image.configure({ inline: false, allowBase64: true }),
    Link.configure({ openOnClick: true, autolink: true }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Table.configure({ resizable: true }),
    TableRow,
    TableCell,
    TableHeader,
  ],
  onUpdate: () => {
    // 防抖保存：2s 后自动保存
    debounceSave()
  },
})

// ── 防抖保存 ──────────────────────────────────────────────────
let saveTimer = null
function debounceSave() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(saveCurrentDoc, 2000)
}

async function saveCurrentDoc() {
  if (!editor.value || !activeDocId.value) return
  saving.value = true
  try {
    const html = editor.value.getHTML()
    const text = editor.value.getText()
    await fetch(`/api/feishu/docs/${encodeURIComponent(activeDocId.value)}/content`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ html, text }),
    })
    // 更新文档元数据的 lastSaved
    const doc = docs.value.find(d => d.id === activeDocId.value)
    if (doc) doc.lastSaved = new Date().toISOString()
  } catch (e) {
    console.error('[DocEditor] save failed:', e)
  } finally {
    saving.value = false
  }
}

// ── 加载文档列表 ──────────────────────────────────────────────
async function loadDocs() {
  docsLoading.value = true
  try {
    const res = await fetch('/api/feishu/docs')
    if (res.ok) {
      const json = await res.json()
      docs.value = json?.data ?? json?.docs ?? []
    }
  } catch (e) {
    console.error('[DocEditor] loadDocs failed:', e)
  } finally {
    docsLoading.value = false
  }
}

// ── 选中文档 ──────────────────────────────────────────────────
async function selectDoc(docId) {
  // 先保存当前文档
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
  if (activeDocId.value && editor.value) {
    await saveCurrentDoc()
  }

  syncFeedback.value = ''
  activeDocId.value = docId
  showImportedRawView.value = false

  // 加载文档内容
  try {
    const res = await fetch(`/api/feishu/docs/${encodeURIComponent(docId)}/content`)
    if (res.ok) {
      const json = await res.json()
      activeDocContent.value = json
      const html = json?.html || json?.content || '<p>空文档</p>'
      if (editor.value) {
        editor.value.commands.setContent(html)
      }
    }
  } catch (e) {
    console.error('[DocEditor] loadDocContent failed:', e)
    activeDocContent.value = null
    if (editor.value) editor.value.commands.setContent('<p>加载文档内容失败</p>')
  }
}

// ── 新建本地文档 ──────────────────────────────────────────────
async function createLocalDoc() {
  if (!newDocTitle.value.trim()) return
  const title = newDocTitle.value.trim()
  newDocTitle.value = ''
  showNewDocModal.value = false

  try {
    const res = await fetch('/api/feishu/docs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, source: 'local' }),
    })
    if (res.ok) {
      const json = await res.json()
      const newDoc = json?.data ?? json?.doc
      if (newDoc) {
        upsertDocMeta(newDoc)
        selectDoc(newDoc.id)
      }
    }
  } catch (e) {
    console.error('[DocEditor] createDoc failed:', e)
  }
}

// ── 绑定飞书文档 ──────────────────────────────────────────────
async function bindFeishuDoc() {
  const url = feishuDocUrl.value.trim()
  if (!url) return
  binding.value = true
  wikiError.value = ''

  try {
    // 先通过后端解析链接类型
    const parseRes = await fetch('/api/feishu/wiki/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    })

    if (!parseRes.ok) {
      const errBody = await parseRes.json().catch(() => ({}))
      throw new Error(errBody.error || `HTTP ${parseRes.status}`)
    }

    const parseJson = await parseRes.json()
    console.log('[DocEditor] wiki/parse response:', parseJson)

    if (parseJson.type === 'doc') {
      // 单文档链接 → 直接绑定
      await doBindSingleDoc(url)
    } else if (parseJson.type === 'wiki') {
      // 知识库链接 → 展示文档列表供勾选
      wikiDocs.value = parseJson.docs || []
      wikiChecked.value = new Set(wikiDocs.value.map(d => d.objToken))
      bindMode.value = 'wiki'
      if (wikiDocs.value.length === 0) {
        wikiError.value = '该知识库下没有找到文档'
      }
    }
  } catch (e) {
    console.error('[DocEditor] parse feishu url failed:', e)
    wikiError.value = e.message
  } finally {
    binding.value = false
  }
}

// 实际执行单文档绑定
async function doBindSingleDoc(url) {
  try {
    const res = await fetch('/api/feishu/docs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'feishu', feishuUrl: url }),
    })
    if (res.ok) {
      const json = await res.json()
      console.log('[DocEditor] bindFeishuDoc response:', json)
      const newDoc = json?.data ?? json?.doc
      if (newDoc) {
        closeBindModal()
        upsertDocMeta(newDoc)
        if (json.pending) {
          await selectDoc(newDoc.id)
          syncFeedback.value = json.message || '文件夹同步已转入后台处理，完成后当前页面会自动刷新内容'
        } else if (json.content) {
          activeDocId.value = newDoc.id
          activeDocContent.value = json.content
          showImportedRawView.value = false
          if (editor.value) {
            editor.value.commands.setContent(json.content.html || '')
          }
          lastSyncFromFeishu.value = new Date().toLocaleTimeString('zh-CN')
          syncFeedback.value = resolveSyncSuccessMessage(json.content)
        } else {
          await selectDoc(newDoc.id)
          if (json.syncError) {
            syncFeedback.value = json.syncError
            alert(json.syncError)
          } else {
            syncFeedback.value = '正在拉取飞书文档内容...'
            const synced = await syncFromFeishu(newDoc.id)
            if (!synced && syncFeedback.value) {
              alert(syncFeedback.value)
            }
          }
        }
      } else {
        alert('绑定返回数据异常：' + JSON.stringify(json).substring(0, 200))
      }
    } else {
      const errBody = await res.json().catch(() => ({}))
      alert('绑定失败：' + (errBody.error || `HTTP ${res.status}`))
    }
  } catch (e) {
    console.error('[DocEditor] bindFeishuDoc failed:', e)
    alert('绑定失败：后端服务未响应，请检查服务是否启动（端口 3088）')
  }
}

// 批量绑定知识库文档
async function bindWikiDocs() {
  const selected = wikiDocs.value.filter(d => wikiChecked.value.has(d.objToken))
  if (selected.length === 0) {
    alert('请至少选择一个文档')
    return
  }

  binding.value = true
  try {
    const res = await fetch('/api/feishu/wiki/bind-batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: selected.map(d => ({ objToken: d.objToken, title: d.title })) }),
    })
    if (res.ok) {
      const json = await res.json()
      console.log('[DocEditor] bind-batch response:', json)
      if (json.data && json.data.length > 0) {
        closeBindModal()
        docs.value = [...json.data, ...docs.value]
        // 加载第一个文档
        if (json.data[0]) {
          selectDoc(json.data[0].id)
        }
      }
    } else {
      const errBody = await res.json().catch(() => ({}))
      alert('批量绑定失败：' + (errBody.error || `HTTP ${res.status}`))
    }
  } catch (e) {
    console.error('[DocEditor] bindWikiDocs failed:', e)
    alert('批量绑定失败：' + e.message)
  } finally {
    binding.value = false
  }
}

// 关闭绑定弹窗，重置状态
function closeBindModal() {
  showBindModal.value = false
  feishuDocUrl.value = ''
  bindMode.value = 'single'
  wikiDocs.value = []
  wikiChecked.value = new Set()
  wikiError.value = ''
  feishuLoginMode.value = 'qr'
  feishuLoginTaskId.value = ''
  feishuLoginPreviewPath.value = ''
  revokeFeishuLoginPreviewObjectUrl()
  feishuLoginPreviewUrl.value = ''
  feishuLoginTaskState.value = ''
  feishuLoginTaskMessage.value = ''
  feishuLoginImageError.value = ''
  stopFeishuShareSessionPolling()
}

// 全选/取消全选知识库文档
function toggleWikiSelectAll() {
  if (wikiChecked.value.size === wikiDocs.value.length) {
    wikiChecked.value = new Set()
  } else {
    wikiChecked.value = new Set(wikiDocs.value.map(d => d.objToken))
  }
}

function toggleWikiCheckedToken(token) {
  const next = new Set(wikiChecked.value)
  if (next.has(token)) {
    next.delete(token)
  } else {
    next.add(token)
  }
  wikiChecked.value = next
}

// ── 删除文档 ──────────────────────────────────────────────────
async function deleteDoc(docId) {
  try {
    await fetch(`/api/feishu/docs/${encodeURIComponent(docId)}`, { method: 'DELETE' })
    docs.value = docs.value.filter(d => d.id !== docId)
    if (activeDocId.value === docId) {
      activeDocContent.value = null
      activeDocId.value = docs.value.length ? docs.value[0].id : null
      if (editor.value) editor.value.commands.setContent('<p>请选择一个文档开始编辑</p>')
    }
  } catch (e) {
    console.error('[DocEditor] deleteDoc failed:', e)
  }
}

// ── 手动同步飞书文档 ──────────────────────────────────────────
async function syncFromFeishu(targetDocId = activeDocId.value) {
  if (!targetDocId) return false
  const doc = docs.value.find(d => d.id === targetDocId)
  if (!doc || doc.source !== 'feishu') return false

  syncing.value = true
  syncFeedback.value = ''
  try {
    const res = await fetch(`/api/feishu/docs/${encodeURIComponent(targetDocId)}/sync`, {
      method: 'POST',
    })
    const json = await res.json().catch(() => ({}))
    if (res.ok) {
      if (json.pending) {
        if (json.data) {
          upsertDocMeta(json.data)
        }
        if (json.content) {
          activeDocContent.value = json.content
        }
        if (json.content && targetDocId === activeDocId.value && editor.value) {
          editor.value.commands.setContent(json.content.html || '')
        }
        syncFeedback.value = json.message || '文件夹同步已转入后台处理，完成后当前页面会自动刷新内容'
        return true
      }
      if (json.ok && json.content) {
        activeDocContent.value = json.content
        showImportedRawView.value = false
        // 更新编辑器内容
        if (targetDocId === activeDocId.value && editor.value) {
          editor.value.commands.setContent(json.content.html || '')
        }
        // 更新文档元数据
        if (json.data) {
          upsertDocMeta(json.data)
        }
        lastSyncFromFeishu.value = new Date().toLocaleTimeString('zh-CN')
        syncFeedback.value = resolveSyncSuccessMessage(json.content)
        return true
      }
      syncFeedback.value = json.error || '同步返回为空，请稍后重试'
    } else { /*
      console.error('[DocEditor] sync failed:', res.status)
      syncFeedback.value = json.error || `同步失败（HTTP ${res.status}）`
*/
      syncFeedback.value = json.error || `Sync failed (HTTP ${res.status})`
    }
  } catch (e) {
    console.error('[DocEditor] syncFromFeishu failed:', e)
    syncFeedback.value = e?.message || '同步失败，请稍后重试'
  } finally {
    syncing.value = false
  }
  return false
}

// ── SSE 监听飞书变更 ──────────────────────────────────────────
let sseSource = null
function connectSSE() {
  try {
    sseSource = new EventSource('/api/feishu/sse')
    sseSource.addEventListener('doc-update', (e) => {
      try {
        const data = JSON.parse(e.data)
        // 如果当前正在编辑这个文档，更新内容
        if (data.docId === activeDocId.value && editor.value) {
          editor.value.commands.setContent(data.html || data.content || '')
          lastSyncFromFeishu.value = new Date().toLocaleTimeString('zh-CN')
          syncFeedback.value = ''
          fetch(`/api/feishu/docs/${encodeURIComponent(data.docId)}/content`)
            .then((res) => res.ok ? res.json() : null)
            .then((content) => {
              if (content) activeDocContent.value = content
            })
            .catch(() => null)
        }
        // 更新列表中的 lastSync
        const doc = docs.value.find(d => d.id === data.docId)
        if (doc) doc.lastSync = new Date().toISOString()
      } catch { /* skip */ }
    })
    sseSource.addEventListener('doc-created', (e) => {
      try {
        const data = JSON.parse(e.data)
        if (!docs.value.find(d => d.id === data.id)) {
          docs.value.unshift(data)
        }
      } catch { /* skip */ }
    })
    sseSource.addEventListener('doc-sync-error', (e) => {
      try {
        const data = JSON.parse(e.data)
        const doc = docs.value.find(d => d.id === data.docId)
        if (doc) doc.lastSyncError = data.error || ''
        if (data.docId === activeDocId.value) {
          syncFeedback.value = data.error || '同步失败，请稍后重试'
        }
      } catch { /* skip */ }
    })
  } catch { /* SSE not available, mock mode */ }
}

// ── 工具栏操作 ────────────────────────────────────────────────
const showLinkInput = ref(false)
const linkUrl = ref('')

function setLink() {
  if (linkUrl.value.trim() && editor.value) {
    editor.value.chain().focus().setLink({ href: linkUrl.value.trim() }).run()
  }
  showLinkInput.value = false
  linkUrl.value = ''
}

function insertImage() {
  const url = prompt('请输入图片 URL：')
  if (url && editor.value) {
    editor.value.chain().focus().setImage({ src: url }).run()
  }
}

function insertTable() {
  if (editor.value) {
    editor.value.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
  }
}

// ── 工具函数 ──────────────────────────────────────────────────
function formatTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}


// ── 生命周期 ──────────────────────────────────────────────────
onMounted(async () => {
  await loadDocs()
  await fetchFeishuShareSession()
  await loadLatestFeishuLoginHistory()
  // 默认选中第一个文档
  if (docs.value.length && !activeDocId.value) {
    selectDoc(docs.value[0].id)
  }
  connectSSE()
})

watch(showBindModal, async (open) => {
  if (open) {
    await fetchFeishuShareSession()
    await loadLatestFeishuLoginHistory()
    await refreshFeishuLoginTask()
    if (feishuLoginTaskId.value && !feishuSessionReady.value && feishuLoginTaskState.value !== 'failed') {
      startFeishuShareSessionPolling()
    }
    return
  }
  stopFeishuShareSessionPolling()
})

// ── Wiki 批量绑定完成回调 ──
function onWikiDocsBound(boundDocs) {
  if (Array.isArray(boundDocs)) {
    for (const doc of boundDocs) {
      if (doc && !docs.value.find(d => d.id === doc.id)) {
        docs.value.unshift(doc)
      }
    }
    if (boundDocs.length && boundDocs[0]?.id) {
      selectDoc(boundDocs[0].id)
    }
  }
  activeToolPanel.value = ''
}

onBeforeUnmount(() => {
  if (saveTimer) clearTimeout(saveTimer)
  if (sseSource) sseSource.close()
  stopFeishuShareSessionPolling()
  revokeFeishuLoginPreviewObjectUrl()
})
</script>

<template>
  <div class="doc-editor anim-fade-up">
    <!-- ═══ 左侧：文档列表 ═══ -->
    <DocEditorSidebar
      :docs-loading="docsLoading"
      :filtered-docs="filteredDocs"
      :docs-summary="docsSummary"
      :search-query="searchQuery"
      :doc-source-filter="docSourceFilter"
      :active-doc-id="activeDocId"
      :feishu-session-ready="feishuSessionReady"
      :feishu-session-panel-text="feishuSessionPanelText"
      :feishu-session-tag-text="feishuSessionTagText"
      @open-bind="showBindModal = true"
      @open-new-doc="showNewDocModal = true"
      @update:search-query="searchQuery = $event"
      @update:doc-source-filter="docSourceFilter = $event"
      @select-doc="selectDoc"
      @delete-doc="deleteDoc"
    />

    <!-- ═══ 工具面板（Webhook / Wiki 管理） ═══ -->
    <Transition name="shared-axis-x">
      <div v-if="activeToolPanel" class="doc-editor__tool-panel">
        <div class="doc-editor__tool-panel-header">
          <button class="doc-editor__tool-panel-close" @click="activeToolPanel = ''">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
          <span class="text-xs font-semibold text-secondary">
            {{ activeToolPanel === 'webhook' ? 'Webhook 配置' : '知识库导入' }}
          </span>
        </div>
        <div class="doc-editor__tool-panel-body">
          <FeishuWebhookPanel v-if="activeToolPanel === 'webhook'" />
          <FeishuWikiManager v-else-if="activeToolPanel === 'wiki'" @bound="onWikiDocsBound" />
        </div>
      </div>
    </Transition>

        <main class="doc-editor__main">
      <DocEditorWorkspaceHero
        :active-doc="activeDoc"
        :active-doc-source-text="activeDocSourceText"
        :active-doc-summary-text="activeDocSummaryText"
        :active-doc-meta-items="activeDocMetaItems"
        :saving="saving"
        :syncing="syncing"
        @open-bind="showBindModal = true"
        @open-new-doc="showNewDocModal = true"
        @sync="syncFromFeishu()"
        @open-webhook="activeToolPanel = 'webhook'"
        @open-wiki="activeToolPanel = 'wiki'"
      />

      <section class="doc-editor__status-strip" aria-label="文档工作台状态">
        <article
          v-for="stat in docWorkspaceStats"
          :key="stat.key"
          class="doc-editor__status-item"
          :class="`doc-editor__status-item--${stat.tone}`"
        >
          <span class="doc-editor__status-label">{{ stat.label }}</span>
          <strong class="doc-editor__status-value">{{ stat.value }}</strong>
          <span class="doc-editor__status-hint" :title="stat.hint">{{ stat.hint }}</span>
        </article>
      </section>

      <template v-if="activeDoc">
        <section class="doc-editor__flow-strip" aria-label="当前文档处理流程">
          <article
            v-for="step in activeDocFlowSteps"
            :key="step.key"
            class="doc-editor__flow-step"
            :class="[
              `doc-editor__flow-step--${step.tone}`,
              `is-${step.state}`,
            ]"
          >
            <span class="doc-editor__flow-index">{{ step.index }}</span>
            <span class="doc-editor__flow-copy">
              <span class="doc-editor__flow-label">{{ step.label }}</span>
              <strong>{{ step.value }}</strong>
              <small :title="step.hint">{{ step.hint }}</small>
            </span>
          </article>
        </section>

        <div v-if="syncFeedback || activeDocSyncError" class="doc-editor__notice-stack">
          <div v-if="syncFeedback" class="doc-editor__sync-feedback">
            {{ syncFeedback }}
          </div>
          <div v-if="activeDocSyncError" class="doc-editor__sync-feedback doc-editor__sync-feedback--error">
            {{ activeDocSyncError }}
          </div>
        </div>

        <DocEditorImportOverview
          v-if="activeDocIsFolderImport && !showImportedRawView"
          :doc="activeDoc"
          :content="activeDocContent"
          :syncing="syncing"
          @sync="syncFromFeishu()"
          @open-raw="showImportedRawView = true"
        />

        <template v-else>
        <section class="doc-editor__workspace-surface" aria-label="文档编辑区">
        <div class="doc-editor__toolbar" aria-label="富文本编辑工具栏">

          <!-- 标题 -->
          <select class="doc-editor__tool-select" aria-label="段落样式" @change="e => editor?.chain().focus().toggleHeading({ level: parseInt(e.target.value) || 0 }).run()">
            <option value="0">正文</option>
            <option value="1">标题 1</option>
            <option value="2">标题 2</option>
            <option value="3">标题 3</option>
          </select>
          <button
            v-if="activeDocIsFolderImport"
            class="doc-editor__tool-toggle"
            type="button"
            @click="showImportedRawView = false"
          >
            返回概览
          </button>
          <div class="doc-editor__tool-divider" />
          <!-- 基础格式 -->
          <button
            class="doc-editor__tool-btn"
            :class="{ 'doc-editor__tool-btn--active': editor?.isActive('bold') }"
            title="加粗"
            @click="editor?.chain().focus().toggleBold().run()"
          ><b>B</b></button>
          <button
            class="doc-editor__tool-btn"
            :class="{ 'doc-editor__tool-btn--active': editor?.isActive('italic') }"
            title="斜体"
            @click="editor?.chain().focus().toggleItalic().run()"
          ><i>I</i></button>
          <button
            class="doc-editor__tool-btn"
            :class="{ 'doc-editor__tool-btn--active': editor?.isActive('underline') }"
            title="下划线"
            @click="editor?.chain().focus().toggleUnderline().run()"
          ><u>U</u></button>
          <button
            class="doc-editor__tool-btn"
            :class="{ 'doc-editor__tool-btn--active': editor?.isActive('strike') }"
            title="删除线"
            @click="editor?.chain().focus().toggleStrike().run()"
          ><s>S</s></button>
          <button
            class="doc-editor__tool-btn"
            :class="{ 'doc-editor__tool-btn--active': editor?.isActive('highlight') }"
            title="高亮"
            @click="editor?.chain().focus().toggleHighlight().run()"
          ><mark>H</mark></button>
          <button
            class="doc-editor__tool-btn"
            :class="{ 'doc-editor__tool-btn--active': editor?.isActive('code') }"
            title="行内代码"
            @click="editor?.chain().focus().toggleCode().run()"
          ><code>&lt;/&gt;</code></button>
          <div class="doc-editor__tool-divider" />
          <!-- 对齐 -->
          <button
            class="doc-editor__tool-btn"
            :class="{ 'doc-editor__tool-btn--active': editor?.isActive({ textAlign: 'left' }) }"
            title="左对齐"
            @click="editor?.chain().focus().setTextAlign('left').run()"
          >⫷</button>
          <button
            class="doc-editor__tool-btn"
            :class="{ 'doc-editor__tool-btn--active': editor?.isActive({ textAlign: 'center' }) }"
            title="居中"
            @click="editor?.chain().focus().setTextAlign('center').run()"
          >☰</button>
          <button
            class="doc-editor__tool-btn"
            :class="{ 'doc-editor__tool-btn--active': editor?.isActive({ textAlign: 'right' }) }"
            title="右对齐"
            @click="editor?.chain().focus().setTextAlign('right').run()"
          >⫸</button>
          <div class="doc-editor__tool-divider" />
          <!-- 列表 -->
          <button
            class="doc-editor__tool-btn"
            :class="{ 'doc-editor__tool-btn--active': editor?.isActive('bulletList') }"
            title="无序列表"
            @click="editor?.chain().focus().toggleBulletList().run()"
          >•≡</button>
          <button
            class="doc-editor__tool-btn"
            :class="{ 'doc-editor__tool-btn--active': editor?.isActive('orderedList') }"
            title="有序列表"
            @click="editor?.chain().focus().toggleOrderedList().run()"
          >1.</button>
          <button
            class="doc-editor__tool-btn"
            :class="{ 'doc-editor__tool-btn--active': editor?.isActive('taskList') }"
            title="任务列表"
            @click="editor?.chain().focus().toggleTaskList().run()"
          >☑</button>
          <div class="doc-editor__tool-divider" />
          <!-- 插入 -->
          <button class="doc-editor__tool-btn" title="引用块" @click="editor?.chain().focus().toggleBlockquote().run()">❝</button>
          <button class="doc-editor__tool-btn" title="代码块" @click="editor?.chain().focus().toggleCodeBlock().run()">⟨⟩</button>
          <button class="doc-editor__tool-btn" title="分割线" @click="editor?.chain().focus().setHorizontalRule().run()">—</button>
          <button class="doc-editor__tool-btn" title="表格" @click="insertTable()">⊞</button>
          <button class="doc-editor__tool-btn" title="图片" @click="insertImage()">🖼</button>
          <!-- 链接 -->
          <template v-if="!showLinkInput">
            <button
              class="doc-editor__tool-btn"
              :class="{ 'doc-editor__tool-btn--active': editor?.isActive('link') }"
              title="插入链接"
              @click="showLinkInput = true"
            >🔗</button>
          </template>
          <template v-else>
            <input
              v-model="linkUrl"
              type="url"
              placeholder="输入链接 URL"
              class="doc-editor__link-input"
              @keydown.enter="setLink"
              @keydown.escape="showLinkInput = false; linkUrl = ''"
            />
            <button class="doc-editor__tool-btn" title="确认" @click="setLink">✓</button>
          </template>
          <div class="doc-editor__tool-divider" />
          <!-- 撤销/重做 -->
          <button class="doc-editor__tool-btn" title="撤销" @click="editor?.chain().focus().undo().run()">↩</button>
          <button class="doc-editor__tool-btn" title="重做" @click="editor?.chain().focus().redo().run()">↪</button>
        </div>

        <!-- TipTap 编辑区域 -->
        <div class="doc-editor__editor-area">
          <EditorContent :editor="editor" class="doc-editor__content" />
        </div>
        </section>
        </template>
      </template>
    </main>

    <!-- ═══ 新建文档弹窗 ═══ -->
    <Teleport to="body">
      <div v-if="showNewDocModal" class="doc-editor__overlay" @click.self="showNewDocModal = false">
        <div class="doc-editor__modal">
          <h3 class="doc-editor__modal-title">新建本地文档</h3>
          <input
            v-model="newDocTitle"
            type="text"
            placeholder="文档标题"
            class="doc-editor__modal-input"
            @keydown.enter="createLocalDoc"
          />
          <div class="doc-editor__modal-actions">
            <button class="doc-editor__modal-btn doc-editor__modal-btn--cancel" @click="showNewDocModal = false">取消</button>
            <button class="doc-editor__modal-btn doc-editor__modal-btn--primary" @click="createLocalDoc">创建</button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- ═══ 绑定飞书文档弹窗 ═══ -->
            <DocEditorFeishuBindModal
      :open="showBindModal"
      :bind-mode="bindMode"
      :bind-guide-steps="bindGuideSteps"
      :feishu-session-panel-text="feishuSessionPanelText"
      :feishu-session-tag-text="feishuSessionTagText"
      :feishu-session-ready="feishuSessionReady"
      :feishu-session-loading="feishuSessionLoading"
      :feishu-login-starting="feishuLoginStarting"
      :should-show-feishu-login-preview="shouldShowFeishuLoginPreview"
      :feishu-login-task-id="feishuLoginTaskId"
      :feishu-login-task-state="feishuLoginTaskState"
      :feishu-login-task-message="feishuLoginTaskMessage"
      :feishu-login-image-error="feishuLoginImageError"
      :feishu-login-preview-url="feishuLoginPreviewUrl"
      :feishu-doc-url="feishuDocUrl"
      :binding="binding"
      :wiki-error="wikiError"
      :wiki-docs="wikiDocs"
      :wiki-selected-count="wikiSelectedCount"
      :wiki-checked-tokens="wikiCheckedTokens"
      @close="closeBindModal"
      @update:bind-mode="bindMode = $event"
      @update:feishu-doc-url="feishuDocUrl = $event"
      @start-login="startFeishuShareLogin"
      @refresh-session="fetchFeishuShareSession(currentShareUrl)"
      @refresh-login-task="refreshFeishuLoginTask()"
      @bind="bindFeishuDoc"
      @bind-wiki="bindWikiDocs"
      @toggle-wiki-select-all="toggleWikiSelectAll"
      @toggle-wiki-token="toggleWikiCheckedToken"
      @preview-error="handleFeishuPreviewError"
      @preview-load="handleFeishuPreviewLoad"
    />
  </div>
</template>

<style scoped>
/* ── 主布局 ─────────────────────────────────── */
.doc-editor {
  display: flex;
  height: 100%;
  gap: 0;
}

/* ── 工具面板（Webhook / Wiki） ─────────────── */
.doc-editor__tool-panel {
  width: 380px;
  min-width: 380px;
  border-right: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  background: var(--bg-panel);
  overflow-y: auto;
}
.doc-editor__tool-panel-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-subtle);
}
.doc-editor__tool-panel-close {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: transparent;
  color: var(--text-tertiary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}
.doc-editor__tool-panel-close:hover {
  background: var(--state-layer-hover);
  color: var(--text-primary);
}
.doc-editor__tool-panel-body {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
}

/* ── 左侧文档列表 ────────────────────────────── */


/* ── 右侧编辑器主体 ─────────────────────────── */
.doc-editor__main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  background:
    radial-gradient(circle at 100% 0%, rgba(14, 203, 129, 0.08), transparent 28%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(248, 250, 252, 0.98));
}

.doc-editor__status-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  padding: 12px 20px 0;
}

.doc-editor__status-item {
  position: relative;
  min-width: 0;
  padding: 12px 14px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.04);
  overflow: hidden;
  animation: doc-editor-rise 0.34s cubic-bezier(0.16, 1, 0.3, 1) both;
}

.doc-editor__status-item::before {
  content: "";
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  background: #0f9f6e;
}

.doc-editor__status-item--blue::before {
  background: #2563eb;
}

.doc-editor__status-item--amber::before {
  background: #d97706;
}

.doc-editor__status-item--danger::before {
  background: #dc2626;
}

.doc-editor__status-label,
.doc-editor__flow-label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  color: #667085;
}

.doc-editor__status-value {
  display: block;
  margin-top: 5px;
  font-size: 21px;
  line-height: 1.2;
  font-weight: 700;
  color: #101828;
}

.doc-editor__status-hint {
  display: block;
  min-width: 0;
  margin-top: 6px;
  color: #667085;
  font-size: 12px;
  line-height: 1.45;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.doc-editor__flow-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  padding: 12px 20px 0;
}

.doc-editor__flow-step {
  position: relative;
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
  min-width: 0;
  padding: 12px;
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  background: rgba(255, 255, 255, 0.9);
  box-shadow: 0 10px 22px rgba(15, 23, 42, 0.035);
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.doc-editor__flow-step:hover {
  transform: translateY(-1px);
  box-shadow: 0 14px 28px rgba(15, 23, 42, 0.06);
}

.doc-editor__flow-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: rgba(15, 159, 110, 0.13);
  color: #0f9f6e;
  font-size: 12px;
  font-weight: 700;
}

.doc-editor__flow-step--blue .doc-editor__flow-index {
  background: rgba(37, 99, 235, 0.11);
  color: #2563eb;
}

.doc-editor__flow-step--amber .doc-editor__flow-index {
  background: rgba(217, 119, 6, 0.12);
  color: #b45309;
}

.doc-editor__flow-step--danger {
  border-color: rgba(220, 38, 38, 0.2);
}

.doc-editor__flow-step--danger .doc-editor__flow-index {
  background: rgba(220, 38, 38, 0.12);
  color: #dc2626;
}

.doc-editor__flow-step.is-active {
  border-color: rgba(15, 159, 110, 0.2);
}

.doc-editor__flow-step.is-error {
  border-color: rgba(220, 38, 38, 0.28);
  background: rgba(255, 247, 247, 0.92);
}

.doc-editor__flow-copy {
  min-width: 0;
}

.doc-editor__flow-copy strong {
  display: block;
  margin-top: 2px;
  color: #101828;
  font-size: 14px;
  line-height: 1.35;
  font-weight: 700;
}

.doc-editor__flow-copy small {
  display: block;
  min-width: 0;
  margin-top: 3px;
  color: #667085;
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.doc-editor__workspace-surface {
  display: flex;
  flex: 1;
  min-height: 0;
  margin: 12px 20px 20px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.92);
  box-shadow: 0 18px 44px rgba(15, 23, 42, 0.06);
  overflow: hidden;
}

.doc-editor__main :deep(.feishu-folder-overview) {
  flex: 1;
  min-height: 0;
  margin-top: 12px;
}

.doc-editor__main :deep(.doc-editor__doc-hero) {
  margin: 16px 20px 0;
  padding: 16px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.9);
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.05);
}

.doc-editor__main :deep(.doc-editor__doc-hero:hover) {
  transform: none;
}

.doc-editor__main :deep(.doc-editor__doc-kicker) {
  letter-spacing: 0;
  text-transform: none;
  font-weight: 700;
}

.doc-editor__main :deep(.doc-editor__doc-name) {
  margin: 6px 0 8px;
  font-size: 24px;
  line-height: 1.18;
  letter-spacing: 0;
}

.doc-editor__main :deep(.doc-editor__doc-summary) {
  margin-bottom: 10px;
  line-height: 1.62;
}

.doc-editor__main :deep(.doc-editor__doc-meta-grid) {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.doc-editor__main :deep(.doc-editor__meta-card) {
  padding: 9px 11px;
  border-radius: 12px;
}

.doc-editor__main :deep(.doc-editor__meta-card strong) {
  font-size: 15px;
  font-weight: 700;
}

/* ── 工具栏 ── */
.doc-editor__sync-feedback {
  margin: 8px 20px 0;
  padding: 8px 12px;
  border-radius: 10px;
  background: rgba(14, 203, 129, 0.08);
  color: #0d7a53;
  font-size: 13px;
  line-height: 1.5;
}

.doc-editor__toolbar {
  display: flex;
  align-items: center;
  align-content: center;
  gap: 4px;
  width: 204px;
  flex: 0 0 204px;
  padding: 12px;
  border-right: 1px solid rgba(15, 23, 42, 0.08);
  flex-wrap: wrap;
  background: linear-gradient(180deg, rgba(248, 250, 252, 0.98), rgba(255, 255, 255, 0.96));
  overflow-y: auto;
}

.doc-editor__tool-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 32px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: rgba(255, 255, 255, 0.78);
  color: #474d56;
  font-size: 13px;
  cursor: pointer;
  transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease, color 0.14s ease;
  font-family: inherit;
}
.doc-editor__tool-btn:hover {
  transform: translateY(-1px);
  border-color: rgba(15, 159, 110, 0.18);
  background: rgba(14, 203, 129, 0.08);
  color: #1e2329;
}
.doc-editor__tool-btn:focus-visible,
.doc-editor__tool-select:focus-visible,
.doc-editor__tool-toggle:focus-visible,
.doc-editor__link-input:focus-visible {
  outline: 3px solid rgba(14, 203, 129, 0.18);
  outline-offset: 2px;
}
.doc-editor__tool-btn--active {
  border-color: rgba(15, 159, 110, 0.28);
  background: rgba(14, 203, 129, 0.14);
  color: #0f9f6e;
}

.doc-editor__tool-select {
  width: 100%;
  min-height: 34px;
  padding: 6px 9px;
  font-size: 12px;
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 10px;
  background: #fff;
  color: #474d56;
  outline: none;
  cursor: pointer;
}
.doc-editor__tool-select:focus {
  border-color: var(--brand, #0ecb81);
}

.doc-editor__tool-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  width: 100%;
  padding: 0 10px;
  border-radius: 10px;
  border: 1px solid rgba(14, 203, 129, 0.16);
  background: rgba(14, 203, 129, 0.08);
  color: #0d7a53;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}

.doc-editor__tool-toggle:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 18px rgba(15, 159, 110, 0.12);
}

.doc-editor__tool-divider {
  width: 100%;
  height: 1px;
  background: rgba(15, 23, 42, 0.08);
  margin: 5px 0;
}

.doc-editor__link-input {
  width: 100%;
  padding: 7px 9px;
  font-size: 12px;
  border: 1px solid var(--brand, #0ecb81);
  border-radius: 10px;
  outline: none;
  color: #1e2329;
}

/* ── 编辑区域 ─────────────────────────────────── */
.doc-editor__editor-area {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  padding: 20px 18px;
  background:
    linear-gradient(90deg, rgba(15, 23, 42, 0.025) 1px, transparent 1px),
    linear-gradient(180deg, rgba(15, 23, 42, 0.025) 1px, transparent 1px),
    #f8fafc;
  background-size: 32px 32px;
}

.doc-editor__content {
  padding: 34px 42px;
  max-width: 860px;
  margin: 0 auto;
  min-height: 620px;
  font-size: 15px;
  line-height: 1.75;
  color: #1e2329;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 18px 34px rgba(15, 23, 42, 0.08);
}

/* ── TipTap 内容样式 ── */
.doc-editor__content :deep(.tiptap) {
  outline: none;
}

.doc-editor__content :deep(.tiptap p.is-editor-empty:first-child::before) {
  content: attr(data-placeholder);
  float: left;
  color: #c0c4cc;
  pointer-events: none;
  height: 0;
}

.doc-editor__content :deep(.tiptap h1) {
  font-size: 26px;
  font-weight: 700;
  margin: 0 0 12px;
  color: #1e2329;
  line-height: 1.4;
}
.doc-editor__content :deep(.tiptap h2) {
  font-size: 21px;
  font-weight: 700;
  margin: 0 0 10px;
  color: #1e2329;
  line-height: 1.4;
}
.doc-editor__content :deep(.tiptap h3) {
  font-size: 17px;
  font-weight: 600;
  margin: 0 0 8px;
  color: #1e2329;
  line-height: 1.5;
}
.doc-editor__content :deep(.tiptap p) {
  margin: 0 0 8px;
}
.doc-editor__content :deep(.tiptap ul),
.doc-editor__content :deep(.tiptap ol) {
  padding-left: 20px;
  margin: 0 0 8px;
}
.doc-editor__content :deep(.tiptap blockquote) {
  border-left: 3px solid var(--brand, #0ecb81);
  padding-left: 14px;
  margin: 0 0 8px;
  color: #474d56;
  font-style: italic;
}
.doc-editor__content :deep(.tiptap pre) {
  background: #f5f5f5;
  border-radius: 6px;
  padding: 12px 16px;
  font-family: 'SF Mono', 'Menlo', 'Consolas', monospace;
  font-size: 14px;
  margin: 0 0 8px;
  overflow-x: auto;
}
.doc-editor__content :deep(.tiptap code) {
  background: rgba(0, 0, 0, 0.06);
  padding: 1px 4px;
  border-radius: 3px;
  font-size: 14px;
  font-family: 'SF Mono', 'Menlo', 'Consolas', monospace;
}
.doc-editor__content :deep(.tiptap pre code) {
  background: none;
  padding: 0;
}
.doc-editor__content :deep(.tiptap hr) {
  border: none;
  border-top: 1px solid rgba(0, 0, 0, 0.1);
  margin: 16px 0;
}
.doc-editor__content :deep(.tiptap img) {
  max-width: 100%;
  border-radius: 8px;
  margin: 8px 0;
}
.doc-editor__content :deep(.tiptap a) {
  color: var(--brand, #0ecb81);
  text-decoration: underline;
  cursor: pointer;
}
.doc-editor__content :deep(.tiptap table) {
  border-collapse: collapse;
  width: 100%;
  margin: 12px 0;
}
.doc-editor__content :deep(.tiptap th),
.doc-editor__content :deep(.tiptap td) {
  border: 1px solid rgba(0, 0, 0, 0.1);
  padding: 6px 10px;
  font-size: 14px;
  text-align: left;
}
.doc-editor__content :deep(.tiptap th) {
  background: #f5f5f5;
  font-weight: 600;
}
.doc-editor__content :deep(.tiptap mark) {
  background: rgba(240, 185, 11, 0.25);
  border-radius: 2px;
  padding: 0 2px;
}

/* 任务列表 */
.doc-editor__content :deep(.tiptap ul[data-type="taskList"]) {
  list-style: none;
  padding-left: 4px;
}
.doc-editor__content :deep(.tiptap ul[data-type="taskList"] li) {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-bottom: 4px;
}
.doc-editor__content :deep(.tiptap ul[data-type="taskList"] li label) {
  margin-top: 3px;
}
.doc-editor__content :deep(.tiptap ul[data-type="taskList"] li label input[type="checkbox"]) {
  accent-color: var(--brand, #0ecb81);
  width: 14px;
  height: 14px;
}

/* ── 弹窗 ────────────────────────────────────── */
.doc-editor__overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
}

.doc-editor__modal {
  background: #fff;
  border-radius: 12px;
  padding: 24px;
  width: 400px;
  max-width: 90vw;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.15);
}

.doc-editor__modal-title {
  font-size: 17px;
  font-weight: 700;
  color: #1e2329;
  margin: 0 0 16px;
}

.doc-editor__modal-hint {
  font-size: 13px;
  color: #848e9c;
  margin: -8px 0 12px;
}

.doc-editor__feishu-session {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  margin-bottom: 12px;
  border-radius: 10px;
  background: rgba(14, 203, 129, 0.06);
  border: 1px solid rgba(14, 203, 129, 0.14);
}

.doc-editor__feishu-session-title {
  font-size: 14px;
  font-weight: 700;
  color: #1e2329;
}

.doc-editor__feishu-session-hint {
  margin: 4px 0 0;
  font-size: 13px;
  color: #5b6573;
  line-height: 1.5;
}

.doc-editor__feishu-preview {
  margin: 0 0 12px;
  padding: 16px;
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: linear-gradient(180deg, rgba(248, 250, 252, 0.96) 0%, rgba(241, 245, 249, 0.92) 100%);
}

.doc-editor__feishu-preview__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
  font-size: 13px;
  color: #475569;
}

.doc-editor__feishu-preview__head strong {
  color: #1e2329;
}

.doc-editor__feishu-preview__image {
  display: block;
  width: 100%;
  max-height: 520px;
  object-fit: contain;
  margin: 0 auto;
  padding: 10px;
  box-sizing: border-box;
  border-radius: 14px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: #fff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65);
}

.doc-editor__modal-input {
  width: 100%;
  padding: 10px 12px;
  font-size: 14px;
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 8px;
  outline: none;
  color: #1e2329;
  margin-bottom: 16px;
  transition: border-color 0.15s;
  box-sizing: border-box;
}
.doc-editor__modal-input:focus {
  border-color: var(--brand, #0ecb81);
}

.doc-editor__modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.doc-editor__modal-btn {
  padding: 7px 16px;
  font-size: 13px;
  font-weight: 600;
  border-radius: 8px;
  border: none;
  cursor: pointer;
  transition: all 0.12s;
}
.doc-editor__modal-btn--cancel {
  background: rgba(0, 0, 0, 0.04);
  color: #474d56;
}
.doc-editor__modal-btn--cancel:hover {
  background: rgba(0, 0, 0, 0.08);
}
.doc-editor__modal-btn--primary {
  background: var(--brand, #0ecb81);
  color: #fff;
}
.doc-editor__modal-btn--primary:hover {
  opacity: 0.9;
}
.doc-editor__modal-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.doc-editor__bind-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.doc-editor__bind-card-title {
  font-size: 15px;
  font-weight: 700;
  color: #101828;
}

.doc-editor__bind-card-text {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.65;
  color: #667085;
}

.doc-editor__bind-card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.doc-editor__main {
  background:
    radial-gradient(circle at 100% 0%, rgba(14, 203, 129, 0.08), transparent 28%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(248, 250, 252, 0.98));
}

.doc-editor__notice-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 12px 20px 0;
}

.doc-editor__sync-feedback {
  margin: 0;
}

.doc-editor__sync-feedback--error {
  background: rgba(239, 68, 68, 0.1);
  color: #c62828;
}

.doc-editor__toolbar {
  margin-top: 0;
}

.doc-editor__modal--wide {
  width: min(1040px, 92vw);
  max-height: 90vh;
  padding: 0;
  overflow: hidden;
}

.doc-editor__modal-shell {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  max-height: 90vh;
}

.doc-editor__bind-guide {
  padding: 24px 20px;
  border-right: 1px solid rgba(15, 23, 42, 0.06);
  background: linear-gradient(180deg, rgba(248, 250, 252, 0.96), rgba(240, 251, 247, 0.92));
}

.doc-editor__bind-guide-header .doc-editor__modal-title {
  margin-bottom: 10px;
}

.doc-editor__bind-steps {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 18px;
}

.doc-editor__bind-step {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  gap: 12px;
  padding: 14px;
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  background: rgba(255, 255, 255, 0.82);
}

.doc-editor__bind-step.is-active {
  border-color: rgba(15, 159, 110, 0.2);
  background: rgba(15, 159, 110, 0.08);
}

.doc-editor__bind-step.is-done {
  border-color: rgba(15, 159, 110, 0.18);
}

.doc-editor__bind-step-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.06);
  color: #475467;
  font-size: 13px;
  font-weight: 700;
}

.doc-editor__bind-step.is-active .doc-editor__bind-step-index,
.doc-editor__bind-step.is-done .doc-editor__bind-step-index {
  background: rgba(15, 159, 110, 0.16);
  color: #0f9f6e;
}

.doc-editor__bind-step strong {
  display: block;
  font-size: 14px;
  font-weight: 700;
  color: #101828;
}

.doc-editor__bind-step p {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.7;
  color: #667085;
}

.doc-editor__bind-note {
  margin-top: 18px;
  padding: 14px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.86);
  border: 1px solid rgba(15, 23, 42, 0.06);
}

.doc-editor__bind-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 24px;
  overflow-y: auto;
}

.doc-editor__bind-card {
  padding: 18px;
  border-radius: 20px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.05);
}

.doc-editor__bind-card--fill {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.doc-editor__bind-preview-status,
.doc-editor__bind-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.doc-editor__bind-preview-status {
  margin: 0 0 12px;
}

.doc-editor__bind-chip {
  display: inline-flex;
  align-items: center;
  padding: 7px 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  color: #475467;
  font-size: 12px;
  font-weight: 700;
}

.doc-editor__modal-input--large {
  min-height: 92px;
  resize: vertical;
  margin-bottom: 0;
}

.doc-editor__modal-actions--between {
  justify-content: space-between;
  align-items: center;
}

.doc-editor__bind-error {
  margin: 12px 0 0;
  color: #dc2626;
  font-size: 14px;
}

.doc-editor__bind-select-all {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
  padding: 10px 0 14px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.06);
  font-size: 14px;
  font-weight: 600;
  color: #475467;
}

.doc-editor__bind-doc-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 360px;
  margin-top: 14px;
  overflow-y: auto;
}

.doc-editor__bind-doc-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(248, 250, 252, 0.92);
  border: 1px solid rgba(15, 23, 42, 0.05);
  font-size: 14px;
  color: #1e2329;
  cursor: pointer;
}

.doc-editor__feishu-preview__image {
  max-height: 420px;
}

@keyframes doc-editor-rise {
  from {
    opacity: 0;
    transform: translateY(8px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (max-width: 1023px) {
  .doc-editor {
    flex-direction: column;
  }

  .doc-editor__main {
    overflow: auto;
  }

  .doc-editor__status-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding-inline: 16px;
  }

  .doc-editor__flow-strip {
    grid-template-columns: 1fr;
    padding-inline: 16px;
  }

  .doc-editor__workspace-surface {
    flex-direction: column;
    margin: 12px 16px 16px;
  }

  .doc-editor__toolbar {
    width: auto;
    flex: 0 0 auto;
    align-content: flex-start;
    padding: 10px;
    border-right: none;
    border-bottom: 1px solid rgba(15, 23, 42, 0.08);
    overflow-x: auto;
  }

  .doc-editor__tool-select {
    width: auto;
    min-width: 108px;
  }

  .doc-editor__tool-toggle,
  .doc-editor__link-input {
    width: auto;
  }

  .doc-editor__tool-divider {
    width: 1px;
    height: 28px;
    margin: 0 4px;
  }

  .doc-editor__modal-shell {
    grid-template-columns: 1fr;
  }

  .doc-editor__content {
    padding: 18px 16px;
    min-height: 520px;
  }
}

@media (max-width: 767px) {
  .doc-editor__status-strip {
    grid-template-columns: 1fr;
    gap: 8px;
    padding: 10px 12px 0;
  }

  .doc-editor__status-item {
    padding: 10px 12px;
  }

  .doc-editor__status-value {
    font-size: 18px;
  }

  .doc-editor__flow-strip {
    padding: 10px 12px 0;
  }

  .doc-editor__workspace-surface {
    margin: 10px 12px 12px;
    border-radius: 14px;
  }

  .doc-editor__editor-area {
    padding: 12px;
  }

  .doc-editor__bind-body,
  .doc-editor__bind-guide {
    padding: 14px;
  }

  .doc-editor__modal-actions--between {
    flex-direction: column;
    align-items: stretch;
  }

  .doc-editor__toolbar {
    padding: 8px;
  }

  .doc-editor__link-input {
    width: 100%;
  }

  .doc-editor__modal {
    width: calc(100vw - 32px);
    max-width: 400px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .doc-editor__status-item,
  .doc-editor__flow-step,
  .doc-editor__tool-btn,
  .doc-editor__tool-toggle {
    animation: none;
    transition: none;
  }
}

</style>
