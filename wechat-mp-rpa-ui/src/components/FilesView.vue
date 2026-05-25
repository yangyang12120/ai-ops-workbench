<script setup>
import { computed, ref, watch } from 'vue'
import GlassCard from './ui/GlassCard.vue'
import ActionIcon from './ui/ActionIcon.vue'
import FileListPanel from './FileListPanel.vue'
import ImmersivePreview from './ImmersivePreview.vue'
import AiCockpit from './ai/AiCockpit.vue'
import { authorizedFetch } from '../services/http.js'
import { useWorkspaceStore } from '../stores/workspace.js'

const ws = useWorkspaceStore()
const pageTitle = computed(() => {
  if (ws.activeScene === 'operation' && ws.activePage === 'training-vault') return '档案库'
  if (ws.activeScene === 'operation' && ws.activePage === 'doc-editor') return '个人文档库'
  return '个人库'
})
const pageKicker = computed(() => (ws.activeScene === 'operation' && ws.activePage === 'training-vault' ? 'Archive Library' : 'My Files'))
const isArchiveLibrary = computed(() => ws.activeScene === 'operation' && ws.activePage === 'training-vault')

const archiveModuleOptions = [
  { value: 'archive', label: '通用档案' },
  { value: 'product', label: '产品资料' },
  { value: 'customer', label: '客户资料' },
  { value: 'monitoring', label: '监测资料' },
  { value: 'operations', label: '运营资料' },
  { value: 'sop', label: 'SOP / 流程' },
  { value: 'training', label: '培训资料' },
]

const trainingArchiveCategories = [
  { module: 'training', title: '客户名单', tags: ['新人培训', '客户名单', '服务内容'], note: '用于新人熟悉客户与服务范围，上传时注意脱敏联系人隐私。' },
  { module: 'training', title: '监测系统', tags: ['新人培训', '监测系统', '账号交付'], note: '只记录系统名称、使用场景和交付状态，不上传真实密码。' },
  { module: 'sop', title: '报送模板', tags: ['报送模板', '负面报送', '正面报送'], note: '沉淀常规负面、正面报送、专项汇报等可复用格式。' },
  { module: 'sop', title: '报送标准', tags: ['报送标准', '风险判断', '群内预警'], note: '归档报送级别、字段标准、注意事项和临时情况应对。' },
  { module: 'sop', title: '专项汇报', tags: ['专项汇报', '关键词配置', '实战案例'], note: '归档专项汇报模板、案例、配词更新和整体流程。' },
  { module: 'operations', title: '台账日报', tags: ['台账日报', '日报', 'AI梳理'], note: '沉淀经开日报、东区日报、漯河台账等周期性材料。' },
]

const relatedObjectOptions = [
  { value: '', label: '不关联对象' },
  { value: 'product', label: '关联产品' },
  { value: 'customer', label: '关联客户' },
  { value: 'staff', label: '关联成员' },
  { value: 'schedule', label: '关联排班' },
]

const previewOpen = ref(false)
const previewFiles = ref([])
const previewIndex = ref(0)

const viewerOpen = ref(false)
const viewerUrl = ref('')
const viewerTitle = ref('')

const uploading = ref(false)
const uploadResult = ref(null)
const fileInputRef = ref(null)
const archiveMetadata = ref({
  module: 'archive',
  relatedObjectType: '',
  relatedObjectId: '',
  tags: '',
  notes: '',
})

const archiveSearchQuery = ref('')
const archiveSearchLoading = ref(false)
const archiveSearchResults = ref([])
const archiveIndexLoading = ref(false)
const archiveIndexUpdatedAt = ref('')
const documentRefineLoading = ref(false)
const documentRefineResult = ref(null)

const selectedRefineFile = computed(() => ws.selectedFiles?.[0] || null)

function applyTrainingArchiveCategory(category) {
  archiveMetadata.value.module = category.module || 'training'
  archiveMetadata.value.tags = category.tags.join('，')
  archiveMetadata.value.notes = category.note
}

function triggerUpload() {
  fileInputRef.value?.click()
}

async function onFilesSelected(event) {
  const files = event.target.files
  if (!files || files.length === 0) return

  uploading.value = true
  uploadResult.value = null

  try {
    const metadata = isArchiveLibrary.value ? archiveMetadata.value : {}
    const { success, fail } = await ws.uploadFiles(files, metadata)
    if (success > 0 && fail === 0) {
      uploadResult.value = { type: 'success', text: `${success} 个文件上传成功` }
      if (isArchiveLibrary.value) {
        await rebuildArchiveIndex({ silent: true })
      }
    } else if (success > 0 && fail > 0) {
      uploadResult.value = { type: 'warn', text: `${success} 个成功，${fail} 个失败` }
    } else {
      uploadResult.value = { type: 'error', text: `${fail} 个文件上传失败` }
    }
    setTimeout(() => {
      uploadResult.value = null
    }, 3000)
  } catch {
    uploadResult.value = { type: 'error', text: '上传异常' }
  } finally {
    uploading.value = false
    if (fileInputRef.value) fileInputRef.value.value = ''
  }
}

async function rebuildArchiveIndex(options = {}) {
  archiveIndexLoading.value = true
  try {
    const res = await fetch('/api/archive/index/rebuild', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ limit: 500 }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json.ok === false) throw new Error(json.error || '索引重建失败')
    archiveIndexUpdatedAt.value = json.lastUpdated || json.data?.updatedAt || ''
    if (!options.silent) {
      uploadResult.value = { type: 'success', text: `索引已更新，收录 ${json.items?.length || 0} 条` }
      setTimeout(() => { uploadResult.value = null }, 3000)
    }
    if (archiveSearchQuery.value.trim()) {
      await searchArchive()
    }
  } catch (error) {
    if (!options.silent) {
      uploadResult.value = { type: 'error', text: error.message || '索引重建失败' }
    }
  } finally {
    archiveIndexLoading.value = false
  }
}

async function searchArchive() {
  const query = archiveSearchQuery.value.trim()
  archiveSearchLoading.value = true
  try {
    const params = new URLSearchParams({ q: query, limit: '20' })
    const res = await fetch(`/api/archive/search?${params.toString()}`)
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json.ok === false) throw new Error(json.error || '搜索失败')
    archiveSearchResults.value = Array.isArray(json.items) ? json.items : []
    archiveIndexUpdatedAt.value = json.data?.lastUpdated || json.lastUpdated || archiveIndexUpdatedAt.value
  } catch (error) {
    archiveSearchResults.value = []
    uploadResult.value = { type: 'error', text: error.message || '搜索失败' }
  } finally {
    archiveSearchLoading.value = false
  }
}

function openArchiveResult(item) {
  openFileViewer({
    name: item.name,
    url: item.url,
    viewUrl: `/api/v1/files/view?url=${encodeURIComponent(item.url || item.fileId)}`,
  })
}

async function copyArchiveSnippet(item) {
  const text = `${item.name}\n${item.snippet || item.summary || ''}`.trim()
  try {
    await navigator.clipboard?.writeText(text)
    uploadResult.value = { type: 'success', text: '已复制匹配片段' }
  } catch {
    uploadResult.value = { type: 'warn', text: '复制失败，请手动选择文本' }
  }
  setTimeout(() => { uploadResult.value = null }, 2500)
}

async function summarizeArchiveFile(file) {
  if (!isArchiveLibrary.value) return
  try {
    const result = await ws.summarizeArchiveFile(file)
    uploadResult.value = {
      type: 'success',
      text: result?.model === 'local-fallback' ? '已生成本地摘要并写入档案索引' : 'AI 摘要已生成并写入档案索引',
    }
  } catch (error) {
    uploadResult.value = { type: 'error', text: error.message || '摘要生成失败' }
  } finally {
    setTimeout(() => { uploadResult.value = null }, 3000)
  }
}

function serializeRefineVariant(title, variant) {
  if (!variant) return ''
  const lines = [`# ${variant.title || title}`]
  if (variant.summary) lines.push('', variant.summary)
  if (variant.objective) lines.push('', `目标：${variant.objective}`)
  if (variant.background) lines.push('', `背景：${variant.background}`)
  if (Array.isArray(variant.keyPoints) && variant.keyPoints.length) {
    lines.push('', '要点：', ...variant.keyPoints.map((item) => `- ${item}`))
  }
  if (Array.isArray(variant.actions) && variant.actions.length) {
    lines.push('', '动作：', ...variant.actions.map((item, index) => `${item.step || index + 1}. ${item.action}${item.owner ? `（负责人：${item.owner}）` : ''}${item.output ? `，输出：${item.output}` : ''}`))
  }
  if (Array.isArray(variant.findings) && variant.findings.length) {
    lines.push('', '发现：', ...variant.findings.map((item) => `- ${item}`))
  }
  if (Array.isArray(variant.risks) && variant.risks.length) {
    lines.push('', '风险：', ...variant.risks.map((item) => `- ${item}`))
  }
  if (variant.recommendation) lines.push('', `建议：${variant.recommendation}`)
  return lines.join('\n')
}

async function refineSelectedDocument(force = false) {
  const file = selectedRefineFile.value
  if (!file) {
    uploadResult.value = { type: 'warn', text: '请先在文件列表选择一个档案文件' }
    setTimeout(() => { uploadResult.value = null }, 2500)
    return
  }
  documentRefineLoading.value = true
  try {
    const res = await authorizedFetch('/api/v1/ai/document-refine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file, force }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json.ok === false) throw new Error(json.error || '文档精炼失败')
    documentRefineResult.value = json.data
    uploadResult.value = { type: 'success', text: json.data?.cached ? '已读取留存精炼结果' : '三版本精炼已生成' }
  } catch (error) {
    uploadResult.value = { type: 'error', text: error.message || '文档精炼失败' }
  } finally {
    documentRefineLoading.value = false
    setTimeout(() => { uploadResult.value = null }, 3000)
  }
}

async function copyRefineVariant(key) {
  const variant = documentRefineResult.value?.variants?.[key]
  if (!variant) return
  try {
    await navigator.clipboard?.writeText(serializeRefineVariant(key, variant))
    uploadResult.value = { type: 'success', text: '精炼内容已复制' }
  } catch {
    uploadResult.value = { type: 'warn', text: '复制失败，请手动选择文本' }
  }
  setTimeout(() => { uploadResult.value = null }, 2500)
}

function openFilePreview(file) {
  const typeMap = { image: 'image', pdf: 'pdf' }
  previewFiles.value = [{ name: file.name, url: file.url, type: typeMap[file.type] || 'other' }]
  previewIndex.value = 0
  previewOpen.value = true
}

function formatArchiveTime(value) {
  if (!value) return '尚未更新'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '尚未更新'
  return date.toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function openFileViewer(file) {
  const url = file.viewUrl || `/api/v1/files/view?url=${encodeURIComponent(file.url || file.id)}`
  viewerUrl.value = url
  viewerTitle.value = file.name || '文件查看'
  viewerOpen.value = true
}

function openAiCockpit() {
  if (!ws.hasSelection) return
  ws.toggleAiCockpit(true)
}

watch(
  () => ws.selectedCount,
  (count) => {
    if (count === 0 && ws.aiCockpitOpen) {
      ws.toggleAiCockpit(false)
    }
  },
)

watch(
  () => selectedRefineFile.value?.id,
  () => {
    documentRefineResult.value = null
  },
)
</script>

<template>
  <div class="files-view anim-fade-up">
    <GlassCard class="!p-6 card-accent-top card-accent-info">
      <div class="flex items-center justify-between mb-4">
        <div>
          <p class="kicker">{{ pageKicker }}</p>
          <h2 class="section-title">{{ pageTitle }}</h2>
        </div>
        <div class="flex items-center gap-2">
          <span
            v-if="ws.hasSelection"
            class="meta-pill files-selected-pill"
          >
            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>
            已选 <strong>{{ ws.selectedCount }}</strong> 项
          </span>

          <button
            class="upload-btn"
            :class="{ 'upload-btn--loading': uploading }"
            :disabled="uploading"
            @click="triggerUpload"
          >
            <svg
              v-if="!uploading"
              class="w-3.5 h-3.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
              />
            </svg>
            <svg v-else class="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            {{ uploading ? '上传中...' : '上传' }}
          </button>

          <input
            ref="fileInputRef"
            type="file"
            multiple
            class="hidden"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.jpg,.jpeg,.png,.gif,.webp"
            @change="onFilesSelected"
          />

          <button v-if="ws.hasSelection" class="ai-trigger-btn" @click="openAiCockpit">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"
              />
            </svg>
            AI 分析
          </button>

          <ActionIcon v-if="ws.hasSelection" tip="取消全选" size="sm" @click="ws.clearSelection()">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </ActionIcon>

          <ActionIcon
            v-if="ws.hasDeletableSelection"
            tip="删除选中"
            size="sm"
            variant="danger"
            @click="ws.deleteSelected()"
          >
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
              />
            </svg>
          </ActionIcon>

          <button class="btn-ghost-sm" @click="ws.fetchFiles({ force: true })">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </button>
        </div>
      </div>

      <section v-if="isArchiveLibrary" class="archive-toolbar">
        <div class="archive-toolbar__metadata">
          <div>
            <p class="archive-toolbar__eyebrow">Upload Metadata</p>
            <h3>上传前先归档</h3>
            <p>给新资料补模块、标签和关联对象，后续搜索和 AI 摘要才不会散。</p>
          </div>
          <div class="archive-toolbar__grid">
            <label>
              <span>所属模块</span>
              <select v-model="archiveMetadata.module" class="archive-input">
                <option v-for="item in archiveModuleOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
              </select>
            </label>
            <label>
              <span>关联类型</span>
              <select v-model="archiveMetadata.relatedObjectType" class="archive-input">
                <option v-for="item in relatedObjectOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
              </select>
            </label>
            <label>
              <span>关联对象</span>
              <input v-model="archiveMetadata.relatedObjectId" class="archive-input" placeholder="例如：客户 A / 产品 B" />
            </label>
            <label>
              <span>标签</span>
              <input v-model="archiveMetadata.tags" class="archive-input" placeholder="多个标签用逗号分隔" />
            </label>
          </div>
          <label class="archive-toolbar__notes">
            <span>备注</span>
            <input v-model="archiveMetadata.notes" class="archive-input" placeholder="补充资料用途、来源或后续处理方式" />
          </label>
          <div class="archive-training-categories">
            <div class="archive-training-categories__head">
              <p class="archive-toolbar__eyebrow">Training Taxonomy</p>
              <strong>培训资料分类</strong>
            </div>
            <button
              v-for="category in trainingArchiveCategories"
              :key="category.title"
              type="button"
              class="archive-training-chip"
              @click="applyTrainingArchiveCategory(category)"
            >
              <span>{{ category.title }}</span>
              <small>{{ category.tags.join(' / ') }}</small>
            </button>
          </div>
        </div>

        <div class="archive-toolbar__search">
          <div class="archive-toolbar__search-head">
            <div>
              <p class="archive-toolbar__eyebrow">Archive Search</p>
              <h3>跨文档搜索</h3>
            </div>
            <button class="btn-ghost-sm" :disabled="archiveIndexLoading" @click="rebuildArchiveIndex()">
              {{ archiveIndexLoading ? '索引中...' : '重建索引' }}
            </button>
          </div>
          <div class="archive-search-row">
            <input
              v-model="archiveSearchQuery"
              class="archive-input"
              placeholder="搜索客户、产品、问题、关键词..."
              @keyup.enter="searchArchive"
            />
            <button class="upload-btn" :disabled="archiveSearchLoading" @click="searchArchive">
              {{ archiveSearchLoading ? '搜索中...' : '搜索' }}
            </button>
          </div>
          <p class="archive-search-meta">索引更新时间：{{ formatArchiveTime(archiveIndexUpdatedAt) }}</p>
          <div v-if="archiveSearchResults.length" class="archive-results">
            <article v-for="item in archiveSearchResults" :key="item.fileId" class="archive-result-card">
              <div>
                <p class="archive-result-card__title">{{ item.name }}</p>
                <p class="archive-result-card__snippet">{{ item.snippet || item.summary || '暂无匹配片段' }}</p>
                <div class="archive-result-card__tags">
                  <span v-if="item.module">{{ item.module }}</span>
                  <span v-if="item.indexStatus">{{ item.indexStatus }}</span>
                  <span v-for="tag in (item.tags || []).slice(0, 4)" :key="`${item.fileId}-${tag}`">{{ tag }}</span>
                </div>
              </div>
              <div class="archive-result-card__actions">
                <button @click="openArchiveResult(item)">打开</button>
                <button @click="copyArchiveSnippet(item)">复制</button>
              </div>
            </article>
          </div>
        </div>

        <div class="archive-toolbar__refine">
          <div class="archive-toolbar__search-head">
            <div>
              <p class="archive-toolbar__eyebrow">Document Refine</p>
              <h3>单文档三版本</h3>
              <p>选择一个档案文件，生成精简版、执行版和汇报版，结果会留存，刷新后可复用。</p>
            </div>
            <button class="btn-ghost-sm" :disabled="documentRefineLoading || !selectedRefineFile" @click="refineSelectedDocument(false)">
              {{ documentRefineLoading ? '生成中...' : '生成精炼' }}
            </button>
          </div>
          <p class="archive-search-meta archive-refine-current">
            <template v-if="!ws.selectedFiles?.length">
              <span class="archive-refine-current__hint">请先在下方文件列表选择一个文件</span>
            </template>
            <template v-else-if="ws.selectedFiles.length === 1">
              当前文件：<strong>{{ ws.selectedFiles[0].name }}</strong>
            </template>
            <template v-else>
              <span class="archive-refine-current__lead">已选 {{ ws.selectedFiles.length }} 个文件，将对第 1 个生成精炼：</span>
              <span class="archive-refine-current__list">
                <span
                  v-for="(file, idx) in ws.selectedFiles"
                  :key="file.id"
                  class="archive-refine-current__item"
                  :class="{ 'archive-refine-current__item--target': idx === 0 }"
                  :title="file.name"
                >
                  <span v-if="idx === 0" class="archive-refine-current__dot" />
                  {{ file.name }}
                </span>
              </span>
            </template>
          </p>
          <div v-if="documentRefineResult?.variants" class="document-refine-grid">
            <article class="document-refine-card">
              <div>
                <span>精简版</span>
                <button @click="copyRefineVariant('concise')">复制</button>
              </div>
              <h4>{{ documentRefineResult.variants.concise?.title }}</h4>
              <p>{{ documentRefineResult.variants.concise?.summary }}</p>
              <ul>
                <li v-for="item in (documentRefineResult.variants.concise?.keyPoints || []).slice(0, 4)" :key="`concise-${item}`">{{ item }}</li>
              </ul>
            </article>
            <article class="document-refine-card">
              <div>
                <span>执行版</span>
                <button @click="copyRefineVariant('execution')">复制</button>
              </div>
              <h4>{{ documentRefineResult.variants.execution?.objective }}</h4>
              <ol>
                <li v-for="item in (documentRefineResult.variants.execution?.actions || []).slice(0, 5)" :key="`action-${item.step}-${item.action}`">
                  {{ item.action }}<small v-if="item.owner">负责人：{{ item.owner }}</small>
                </li>
              </ol>
            </article>
            <article class="document-refine-card">
              <div>
                <span>汇报版</span>
                <button @click="copyRefineVariant('report')">复制</button>
              </div>
              <h4>{{ documentRefineResult.variants.report?.title }}</h4>
              <p>{{ documentRefineResult.variants.report?.background }}</p>
              <p class="document-refine-card__recommendation">{{ documentRefineResult.variants.report?.recommendation }}</p>
            </article>
          </div>
        </div>
      </section>

      <section v-if="isArchiveLibrary" class="archive-filter-bar">
        <div class="archive-filter-bar__search">
          <span>列表筛选</span>
          <input
            :value="ws.fileSearchQuery"
            class="archive-input"
            placeholder="按文件名、模块、标签筛选当前列表"
            @input="ws.setFileSearchQuery($event.target.value)"
          />
        </div>
        <select :value="ws.fileModuleFilter" class="archive-input" @change="ws.setFileModuleFilter($event.target.value)">
          <option value="">全部模块</option>
          <option v-for="(_, moduleName) in ws.fileModuleStats" :key="moduleName" :value="moduleName">{{ moduleName }}</option>
        </select>
        <select :value="ws.fileTagFilter" class="archive-input" @change="ws.setFileTagFilter($event.target.value)">
          <option value="">全部标签</option>
          <option v-for="(_, tag) in ws.fileTagStats" :key="tag" :value="tag">{{ tag }}</option>
        </select>
        <button class="btn-ghost-sm" @click="ws.clearFileFilters()">清空筛选</button>
      </section>

      <FileListPanel @preview="openFilePreview" @view="openFileViewer" @summarize="summarizeArchiveFile" />
    </GlassCard>

    <ImmersivePreview
      :show="previewOpen"
      :files="previewFiles"
      :current-index="previewIndex"
      @close="previewOpen = false"
    />

    <!-- 文档在线查看器 -->
    <Teleport to="body">
      <Transition name="preview-fade">
        <div v-if="viewerOpen" class="preview-overlay" @click.self="viewerOpen = false">
          <div class="preview-toolbar">
            <div class="flex items-center gap-2">
              <span class="preview-toolbar__filename">{{ viewerTitle }}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <a :href="viewerUrl" target="_blank" class="preview-toolbar__btn" title="新窗口打开">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>
              </a>
              <button class="preview-toolbar__btn" @click="viewerOpen = false" title="关闭">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
          </div>
          <div class="preview-content">
            <iframe :src="viewerUrl" class="preview-pdf" frameborder="0" />
          </div>
        </div>
      </Transition>
    </Teleport>

    <AiCockpit />

    <Transition name="upload-toast">
      <div v-if="uploadResult" class="upload-toast" :class="`upload-toast--${uploadResult.type}`">
        {{ uploadResult.text }}
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.files-view {
  max-width: 1180px;
}

.archive-toolbar {
  display: grid;
  grid-template-columns: minmax(260px, 0.95fr) minmax(300px, 0.85fr) minmax(320px, 1.1fr);
  gap: 16px;
  margin-bottom: 18px;
}

.archive-toolbar__metadata,
.archive-toolbar__search,
.archive-toolbar__refine,
.archive-filter-bar {
  border: 1px solid var(--border-subtle);
  background: rgba(var(--bg-panel-rgb, 255, 255, 255), 0.72);
  border-radius: 20px;
  padding: 16px;
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.06);
}

.archive-toolbar__metadata h3,
.archive-toolbar__search h3,
.archive-toolbar__refine h3 {
  margin: 2px 0 4px;
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 700;
}

.archive-toolbar__metadata p,
.archive-toolbar__refine p,
.archive-search-meta {
  color: var(--text-secondary);
  font-size: 13px;
}

/* "当前文件"区域：单选/多选自适应展示 */
.archive-refine-current {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}
.archive-refine-current strong {
  color: var(--text-primary);
  font-weight: 700;
}
.archive-refine-current__hint {
  color: var(--text-tertiary);
  font-style: italic;
}
.archive-refine-current__lead {
  color: var(--brand);
  font-weight: 600;
  font-size: 12px;
}
.archive-refine-current__list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-left: 4px;
}
.archive-refine-current__item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 0;
  font-size: 12px;
  color: var(--text-secondary);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.archive-refine-current__item--target {
  color: var(--text-primary);
  font-weight: 700;
}
.archive-refine-current__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--brand, #f0b90b);
  box-shadow: 0 0 6px var(--brand-border);
  flex-shrink: 0;
}
body.scene-operation .archive-refine-current__lead {
  color: #047857;
}
body.scene-operation .archive-refine-current__dot {
  background: #0ab874;
  box-shadow: 0 0 0 3px rgba(14, 203, 129, 0.2);
}

.archive-toolbar__eyebrow {
  color: var(--brand) !important;
  font-size: 11px !important;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.archive-toolbar__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
}

.archive-toolbar__notes {
  display: block;
  margin-top: 10px;
}

.archive-training-categories {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.archive-training-categories__head {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.archive-training-categories__head strong {
  color: var(--text-primary);
  font-size: 13px;
}

.archive-training-chip {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 14px;
  background:
    radial-gradient(circle at 0% 0%, rgba(14, 203, 129, 0.12), transparent 36%),
    rgba(255, 255, 255, 0.7);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
}

.archive-training-chip:hover {
  border-color: rgba(14, 203, 129, 0.32);
  box-shadow: 0 10px 22px rgba(14, 203, 129, 0.08);
  transform: translateY(-1px);
}

.archive-training-chip span {
  color: #047857;
  font-size: 13px;
  font-weight: 800;
}

.archive-training-chip small {
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.45;
}

.archive-toolbar label,
.archive-filter-bar__search {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.archive-toolbar label span,
.archive-filter-bar__search span {
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 700;
}

.archive-input {
  width: 100%;
  min-height: 38px;
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  background: var(--bg-input);
  color: var(--text-primary);
  padding: 8px 11px;
  font-size: 13px;
  outline: none;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
}

.archive-input:focus {
  border-color: var(--brand-border);
  background: rgba(var(--bg-panel-rgb, 255, 255, 255), 0.9);
  box-shadow: 0 0 0 3px var(--brand-glow);
}

.archive-toolbar__search-head,
.archive-search-row,
.archive-filter-bar {
  display: flex;
  align-items: center;
  gap: 10px;
}

.archive-toolbar__search-head {
  justify-content: space-between;
}

.archive-search-row {
  margin-top: 14px;
}

.archive-search-row .archive-input {
  flex: 1;
}

.archive-search-meta {
  margin-top: 8px;
}

.archive-results {
  display: grid;
  gap: 10px;
  margin-top: 12px;
  max-height: 260px;
  overflow: auto;
  padding-right: 4px;
}

.archive-result-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  align-items: start;
  border: 1px solid var(--border-subtle);
  background: rgba(var(--bg-panel-rgb, 255, 255, 255), 0.78);
  border-radius: 16px;
  padding: 12px;
}

.archive-result-card__title {
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 700;
}

.archive-result-card__snippet {
  margin-top: 5px;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.archive-result-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 9px;
}

.archive-result-card__tags span {
  padding: 2px 7px;
  border-radius: 999px;
  color: var(--brand);
  background: var(--brand-glow);
  border: 1px solid var(--brand-border);
  font-size: 11px;
  font-weight: 700;
}

.archive-result-card__actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.archive-result-card__actions button {
  padding: 5px 10px;
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
  color: var(--text-primary);
  background: rgba(var(--bg-panel-rgb, 255, 255, 255), 0.72);
  font-size: 12px;
  font-weight: 700;
}

.archive-result-card__actions button:hover {
  color: var(--brand);
  border-color: var(--brand-border);
  background: var(--brand-glow);
}

.document-refine-grid {
  display: grid;
  gap: 10px;
  margin-top: 12px;
  max-height: 360px;
  overflow: auto;
  padding-right: 4px;
}

.document-refine-card {
  display: grid;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--border-subtle);
  border-radius: 16px;
  background: var(--surface-1, rgba(var(--bg-panel-rgb, 255, 255, 255), 0.82));
}

.document-refine-card > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.document-refine-card span {
  color: var(--brand);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
}

.document-refine-card button {
  padding: 4px 9px;
  border: 1px solid var(--brand-border);
  border-radius: 999px;
  color: var(--brand);
  background: var(--brand-glow);
  font-size: 11px;
  font-weight: 800;
}

.document-refine-card h4 {
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 700;
}

.document-refine-card p,
.document-refine-card li {
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.65;
}

.document-refine-card ul,
.document-refine-card ol {
  display: grid;
  gap: 6px;
  margin: 0;
  padding-left: 18px;
}

.document-refine-card small {
  display: block;
  margin-top: 2px;
  color: var(--text-tertiary, #8a94a6);
}

.document-refine-card__recommendation {
  padding: 9px 10px;
  border-radius: 12px;
  background: var(--brand-glow);
  color: var(--text-primary) !important;
  font-weight: 600;
}

.archive-filter-bar {
  grid-template-columns: minmax(0, 1fr) 180px 180px auto;
  margin-bottom: 14px;
}

/* ── 平板端 (768-1023px) ── */
@media (max-width: 1023px) {
  .files-view {
    max-width: 100%;
  }
  .archive-toolbar {
    grid-template-columns: 1fr;
  }
  .archive-filter-bar {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
}

/* ── 移动端 (<768px) ── */
@media (max-width: 767px) {
  .files-view {
    max-width: 100%;
  }
  .archive-toolbar__grid,
  .archive-filter-bar,
  .archive-training-categories {
    grid-template-columns: 1fr;
  }
  .archive-search-row,
  .archive-toolbar__search-head {
    align-items: stretch;
    flex-direction: column;
  }
  .archive-result-card {
    grid-template-columns: 1fr;
  }
  .archive-result-card__actions {
    flex-direction: row;
  }
  /* 工具栏按钮换行 */
  .files-view .flex.items-center.gap-2 {
    flex-wrap: wrap;
    gap: 6px;
  }
  /* 上传 toast 位置调整 */
  .upload-toast {
    bottom: 16px;
    right: 16px;
    left: 16px;
  }
}

.upload-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  color: #fff;
  background: var(--brand, #f0b90b);
  border: 1px solid rgba(240, 185, 11, 0.3);
  cursor: pointer;
  transition: all 0.2s ease;
}

.upload-btn:hover:not(:disabled) {
  background: #e5ac00;
  transform: translateY(-1px);
  box-shadow: 0 4px 16px rgba(240, 185, 11, 0.25);
}

.upload-btn:active:not(:disabled) {
  transform: translateY(0);
}

.upload-btn--loading {
  opacity: 0.7;
  cursor: wait;
}

body.scene-operation .upload-btn {
  background: var(--color-success);
  border-color: rgba(14, 203, 129, 0.3);
}

/* 顶部"已选 N 项" pill：高对比版，避免用户以为没选中 */
.files-selected-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: #fcd535;
  background: rgba(252, 213, 53, 0.18);
  border: 1px solid rgba(252, 213, 53, 0.5);
  box-shadow: 0 0 12px rgba(252, 213, 53, 0.25);
}
.files-selected-pill strong {
  font-weight: 700;
  font-size: 13px;
}
body.scene-operation .files-selected-pill {
  color: #047857;
  background: rgba(14, 203, 129, 0.16);
  border-color: rgba(14, 203, 129, 0.45);
  box-shadow: 0 0 0 3px rgba(14, 203, 129, 0.08);
}

body.scene-operation .upload-btn:hover:not(:disabled) {
  background: #0ab874;
  box-shadow: 0 4px 16px rgba(14, 203, 129, 0.2);
}

.upload-toast {
  position: fixed;
  bottom: 32px;
  right: 32px;
  z-index: 100;
  padding: 10px 20px;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 600;
  backdrop-filter: blur(12px);
}

.upload-toast--success {
  background: rgba(14, 203, 129, 0.15);
  color: var(--color-success);
  border: 1px solid rgba(14, 203, 129, 0.25);
}

.upload-toast--warn {
  background: rgba(240, 185, 11, 0.15);
  color: var(--brand);
  border: 1px solid rgba(240, 185, 11, 0.25);
}

.upload-toast--error {
  background: rgba(246, 70, 93, 0.15);
  color: var(--color-error);
  border: 1px solid rgba(246, 70, 93, 0.25);
}

.upload-toast-enter-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.upload-toast-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}

.upload-toast-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.upload-toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

.ai-trigger-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  color: #e2e8f0;
  background: linear-gradient(135deg, rgba(240, 185, 11, 0.2), rgba(212, 162, 10, 0.12));
  border: 1px solid rgba(240, 185, 11, 0.3);
  cursor: pointer;
  transition: all 0.2s ease;
  box-shadow: 0 0 20px rgba(240, 185, 11, 0.1);
}

.ai-trigger-btn:hover {
  background: linear-gradient(135deg, rgba(240, 185, 11, 0.3), rgba(212, 162, 10, 0.2));
  border-color: rgba(240, 185, 11, 0.5);
  box-shadow: 0 0 28px rgba(240, 185, 11, 0.2);
  transform: translateY(-1px);
}

.ai-trigger-btn:active {
  transform: translateY(0);
}

.ai-trigger-btn svg {
  color: var(--brand);
}
</style>
