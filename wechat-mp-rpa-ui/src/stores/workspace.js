/**
 * @file stores/workspace.js
 * @description Workspace state for scene-locked navigation, files, and AI chat.
 */

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { openAiExtractStream } from '../services/aiStream.js'
import { authorizedFetch } from '../services/http.js'
import { cachedJsonFetch, invalidateRequestCache } from '../services/requestCache.js'
import { SCENE_REGISTRY, getPageConfig, getSceneConfig } from '../workspaceRegistry.js'

const FILES_ENDPOINT = '/api/v1/files'

export const useWorkspaceStore = defineStore('workspace', () => {
  const activePage = ref('dashboard')
  const pages = SCENE_REGISTRY.investment.nav

  const loading = ref(false)

  const files = ref([])
  const filesLoading = ref(false)
  const selectedFileIds = ref(new Set())
  const fileTypeFilter = ref('')
  const fileModuleFilter = ref('')
  const fileTagFilter = ref('')
  const fileSearchQuery = ref('')
  const archiveSummaryPendingId = ref('')
  const codxInstruction = ref('')
  const codxProcessing = ref(false)
  const codxResult = ref(null)

  const activeScene = ref('investment')
  let sceneSwitching = false

  const SCENES = SCENE_REGISTRY

  const sceneConfig = computed(() => getSceneConfig(activeScene.value))
  const sceneNav = computed(() => sceneConfig.value.nav ?? pages)
  const activePageConfig = computed(() => getPageConfig(activeScene.value, activePage.value))
  const pageBreadcrumb = computed(() => [sceneConfig.value, activePageConfig.value])
  const availablePageKeys = computed(() => new Set(sceneNav.value.map(item => item.key)))

  function defaultPageForScene(sceneKey = activeScene.value) {
    return getSceneConfig(sceneKey)?.nav?.[0]?.key ?? 'dashboard'
  }

  function ensurePageForScene(page = activePage.value) {
    if (availablePageKeys.value.has(page)) return page
    return defaultPageForScene()
  }

  function setScene(key) {
    if (!SCENES[key]) return
    if (key === activeScene.value) return
    sceneSwitching = true

    activeScene.value = key
    activePage.value = defaultPageForScene(key)
    selectedFileIds.value = new Set()
    fileTypeFilter.value = ''
    fileModuleFilter.value = ''
    fileTagFilter.value = ''
    fileSearchQuery.value = ''
    invalidateRequestCache(FILES_ENDPOINT)
    fetchFiles({ force: true })

    fetch('/api/v1/ui-preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sceneId: key }),
      credentials: 'include',
    }).catch(() => {}).finally(() => {
      setTimeout(() => { sceneSwitching = false }, 300)
    })
  }

  function initSceneFromServer(activeSceneFromServer) {
    if (sceneSwitching) return
    if (SCENES[activeSceneFromServer] && activeScene.value !== activeSceneFromServer) {
      activeScene.value = activeSceneFromServer
      activePage.value = defaultPageForScene(activeSceneFromServer)
    } else {
      activePage.value = ensurePageForScene()
    }
  }

  const aiCockpitOpen = ref(false)
  const aiStreamText = ref('')
  const aiStreaming = ref(false)
  const aiHistory = ref([])

  const isMySpace = computed(() => activePage.value !== 'shared')
  const isSharedSpace = computed(() => activePage.value === 'shared')
  const isDashboard = computed(() => activePage.value === 'dashboard')
  const isPipeline = computed(() => activePage.value === 'pipeline')

  const selectedFiles = computed(() =>
    files.value.filter(f => selectedFileIds.value.has(f.id))
  )

  const selectedDeletableFiles = computed(() =>
    selectedFiles.value.filter(file => file?.deletable !== false)
  )

  const selectedCount = computed(() => selectedFileIds.value.size)
  const hasSelection = computed(() => selectedFileIds.value.size > 0)
  const hasDeletableSelection = computed(() => selectedDeletableFiles.value.length > 0)

  const filteredFiles = computed(() => {
    const query = fileSearchQuery.value.trim().toLowerCase()
    return files.value.filter((file) => {
      if (fileTypeFilter.value && file.type !== fileTypeFilter.value) return false
      if (fileModuleFilter.value && file.module !== fileModuleFilter.value) return false
      if (fileTagFilter.value && !(Array.isArray(file.tags) && file.tags.includes(fileTagFilter.value))) return false
      if (!query) return true
      const searchable = [
        file.name,
        file.type,
        file.module,
        ...(Array.isArray(file.tags) ? file.tags : []),
        file.archiveMetadata?.notes,
        file.relatedObjectType,
        file.relatedObjectId,
      ].join(' ').toLowerCase()
      return searchable.includes(query)
    })
  })

  const isAllSelected = computed(() =>
    filteredFiles.value.length > 0 && selectedFileIds.value.size === filteredFiles.value.length
  )

  const fileTypeStats = computed(() => {
    const stats = {}
    for (const f of files.value) {
      stats[f.type] = (stats[f.type] || 0) + 1
    }
    return stats
  })

  const fileModuleStats = computed(() => {
    const stats = {}
    for (const f of files.value) {
      const key = f.module || 'archive'
      stats[key] = (stats[key] || 0) + 1
    }
    return stats
  })

  const fileTagStats = computed(() => {
    const stats = {}
    for (const f of files.value) {
      for (const tag of Array.isArray(f.tags) ? f.tags : []) {
        if (!tag || tag === f.type || tag === f.dir) continue
        stats[tag] = (stats[tag] || 0) + 1
      }
    }
    return stats
  })

  function setPage(page) {
    const nextPage = availablePageKeys.value.has(page) ? page : defaultPageForScene()
    if (nextPage === activePage.value) return
    loading.value = true
    activePage.value = nextPage
    setTimeout(() => { loading.value = false }, 300)
  }

  async function fetchFiles({ force = false } = {}) {
    filesLoading.value = true
    try {
      const params = new URLSearchParams({ scene_id: activeScene.value })
      if (fileTypeFilter.value) params.set('type', fileTypeFilter.value)
      if (fileModuleFilter.value) params.set('module', fileModuleFilter.value)
      if (fileTagFilter.value) params.set('tag', fileTagFilter.value)
      const json = await cachedJsonFetch(`${FILES_ENDPOINT}?${params.toString()}`, { force })
      const list = json?.data ?? json?.files ?? []
      files.value = Array.isArray(list) ? list : []
    } catch {
      // Keep the current list if the network is temporarily unavailable.
    } finally {
      filesLoading.value = false
    }
  }

  function toggleFileSelect(fileId) {
    const next = new Set(selectedFileIds.value)
    if (next.has(fileId)) {
      next.delete(fileId)
    } else {
      next.add(fileId)
    }
    selectedFileIds.value = next
  }

  function toggleSelectAll() {
    if (isAllSelected.value) {
      selectedFileIds.value = new Set()
    } else {
      selectedFileIds.value = new Set(filteredFiles.value.map(f => f.id))
    }
  }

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

  async function deleteFile(fileId) {
    const file = findFileById(fileId)
    if (file && file.deletable === false) {
      return false
    }

    try {
      const res = await fetch(buildDeleteFileUrl(fileId), { method: 'DELETE' })
      if (res.ok) {
        invalidateRequestCache(FILES_ENDPOINT)
        files.value = files.value.filter(f => f.id !== fileId)
        const next = new Set(selectedFileIds.value)
        next.delete(fileId)
        selectedFileIds.value = next
        return true
      }
    } catch {
      // Deletion failures are surfaced by returning false.
    }

    return false
  }

  async function deleteSelected() {
    const ids = selectedDeletableFiles.value.map(file => file.id)
    if (!ids.length) return
    await Promise.all(ids.map(id => deleteFile(id)))
  }

  async function uploadFiles(fileList, metadata = {}) {
    if (!fileList || fileList.length === 0) return { success: 0, fail: 0, files: [] }
    let success = 0
    let fail = 0
    let uploadedFiles = []
    const formData = new FormData()
    for (const f of fileList) {
      formData.append('files', f)
    }
    formData.append('scene_id', activeScene.value)
    if (metadata.module) formData.append('module', metadata.module)
    if (metadata.relatedObjectType) formData.append('related_object_type', metadata.relatedObjectType)
    if (metadata.relatedObjectId) formData.append('related_object_id', metadata.relatedObjectId)
    if (metadata.tags) formData.append('tags', Array.isArray(metadata.tags) ? metadata.tags.join(',') : metadata.tags)
    if (metadata.notes) formData.append('notes', metadata.notes)

    try {
      const res = await fetch('/api/v1/files/upload', {
        method: 'POST',
        body: formData,
      })
      if (res.ok) {
        const json = await res.json().catch(() => ({}))
        success = fileList.length
        uploadedFiles = Array.isArray(json?.data ?? json?.files) ? (json?.data ?? json?.files) : []
        invalidateRequestCache(FILES_ENDPOINT)
        await fetchFiles({ force: true })
      } else {
        fail = fileList.length
      }
    } catch {
      fail = fileList.length
    }
    return { success, fail, files: uploadedFiles }
  }

  async function summarizeArchiveFile(file) {
    if (!file?.id || archiveSummaryPendingId.value) return null
    archiveSummaryPendingId.value = file.id
    try {
      const res = await fetch('/api/archive/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          fileId: file.id,
          file: {
            id: file.id,
            name: file.name,
            url: file.url,
            module: file.module,
            relatedObjectType: file.relatedObjectType,
            relatedObjectId: file.relatedObjectId,
            tags: file.tags,
          },
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || json.ok === false) {
        throw new Error(json.error || '摘要生成失败')
      }
      const indexItem = json.data?.indexItem || {}
      files.value = files.value.map((item) => (
        item.id === file.id
          ? {
            ...item,
            summary: json.data?.summary || indexItem.summary || item.summary,
            archiveSummary: json.data?.summary || indexItem.summary || item.archiveSummary,
            keywords: json.data?.keywords || indexItem.keywords || item.keywords,
            indexStatus: indexItem.indexStatus || item.indexStatus,
            indexedAt: indexItem.indexedAt || item.indexedAt,
          }
          : item
      ))
      return json.data
    } finally {
      archiveSummaryPendingId.value = ''
    }
  }

  function setFileTypeFilter(type) {
    fileTypeFilter.value = type
    selectedFileIds.value = new Set()
    fetchFiles({ force: true })
  }

  function setFileModuleFilter(moduleName) {
    fileModuleFilter.value = moduleName
    selectedFileIds.value = new Set()
    fetchFiles({ force: true })
  }

  function setFileTagFilter(tag) {
    fileTagFilter.value = tag
    selectedFileIds.value = new Set()
    fetchFiles({ force: true })
  }

  function setFileSearchQuery(query) {
    fileSearchQuery.value = query
    selectedFileIds.value = new Set()
  }

  function clearFileFilters() {
    fileTypeFilter.value = ''
    fileModuleFilter.value = ''
    fileTagFilter.value = ''
    fileSearchQuery.value = ''
    selectedFileIds.value = new Set()
    fetchFiles({ force: true })
  }

  async function callCodxProcess() {
    if (!codxInstruction.value.trim() || selectedFiles.value.length === 0) return
    codxProcessing.value = true
    codxResult.value = null
    try {
      const res = await authorizedFetch('/api/codx/process', {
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

  function clearCodxResult() {
    codxResult.value = null
  }

  function toggleAiCockpit(forceState) {
    aiCockpitOpen.value = forceState !== undefined ? forceState : !aiCockpitOpen.value
  }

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
              aiStreamText.value += `\n\n错误：${json.error}`
            } else {
              const chunk = normalizeAiStreamChunk(json.text ?? json.content ?? '')
              if (chunk) aiStreamText.value += chunk
            }
          } catch {
            // Skip malformed SSE rows.
          }
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        if (!aiStreamText.value) aiStreamText.value = '（已取消）'
      } else {
        aiStreamText.value = `错误：${err.message || '未知错误'}`
      }
    } finally {
      aiStreaming.value = false
    }
  }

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
    activePage,
    pages,
    loading,
    files,
    filesLoading,
    selectedFileIds,
    fileTypeFilter,
    fileModuleFilter,
    fileTagFilter,
    fileSearchQuery,
    archiveSummaryPendingId,
    codxInstruction,
    codxProcessing,
    codxResult,
    aiCockpitOpen,
    aiStreamText,
    aiStreaming,
    aiHistory,
    activeScene,
    SCENES,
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
    fileModuleStats,
    fileTagStats,
    sceneConfig,
    sceneNav,
    activePageConfig,
    pageBreadcrumb,
    setPage,
    fetchFiles,
    toggleFileSelect,
    toggleSelectAll,
    clearSelection,
    deleteFile,
    deleteSelected,
    uploadFiles,
    summarizeArchiveFile,
    setFileTypeFilter,
    setFileModuleFilter,
    setFileTagFilter,
    setFileSearchQuery,
    clearFileFilters,
    callCodxProcess,
    clearCodxResult,
    toggleAiCockpit,
    callAiChat,
    clearAiChat,
    setScene,
    initSceneFromServer,
  }
})
