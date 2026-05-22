<script setup>
/**
 * FileListPanel.vue
 * 文件列表面板：支持多选 checkbox + 类型过滤 + 操作按钮
 */
import { onMounted } from 'vue'
import ActionIcon from './ui/ActionIcon.vue'
import SkeletonLoader from './ui/SkeletonLoader.vue'
import VirtualScroller from './ui/VirtualScroller.vue'
import { useWorkspaceStore } from '../stores/workspace'

const store = useWorkspaceStore()
const archiveModuleLabels = {
  archive: '通用档案',
  product: '产品资料',
  customer: '客户资料',
  monitoring: '监测资料',
  operations: '运营资料',
  sop: 'SOP / 流程',
}

const typeIcons = {
  image: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>`,
  pdf: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>`,
  markdown: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>`,
  text: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>`,
  code: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"/></svg>`,
  json: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"/></svg>`,
  html: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"/></svg>`,
  other: `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>`,
}

const typeColors = {
  image: 'text-yellow-400',
  pdf: 'text-rose-400',
  markdown: 'text-emerald-400',
  text: 'text-slate-400',
  code: 'text-amber-400',
  json: 'text-cyan-400',
  html: 'text-orange-400',
  other: 'text-slate-500',
}

const typeLabels = {
  image: '图片', pdf: 'PDF', markdown: 'MD', text: '文本',
  code: '代码', json: 'JSON', html: 'HTML', other: '其他',
}

function formatSize(bytes) {
  if (bytes == null || isNaN(bytes) || bytes <= 0) return '未知大小'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

function formatTime(ts) {
  if (!ts) return '未知时间'
  const d = new Date(ts)
  if (isNaN(d.getTime())) return '未知时间'
  try { return d.toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }
  catch { return '未知时间' }
}

function archiveModuleLabel(value) {
  return archiveModuleLabels[value] || value || '通用档案'
}

const emit = defineEmits(['preview', 'view', 'summarize'])

onMounted(() => store.fetchFiles())
</script>

<template>
  <div class="file-list-panel">
    <!-- 过滤标签 -->
    <div class="flex items-center gap-1.5 mb-3 flex-wrap">
      <button
        class="file-filter-tag"
        :class="{ 'file-filter-tag--active': !store.fileTypeFilter }"
        @click="store.setFileTypeFilter('')"
      >全部 {{ store.files.length }}</button>
      <button
        v-for="(count, type) in store.fileTypeStats"
        :key="type"
        class="file-filter-tag"
        :class="{ 'file-filter-tag--active': store.fileTypeFilter === type }"
        @click="store.setFileTypeFilter(type)"
      >
        <span v-html="typeIcons[type] || typeIcons.other" class="inline-block" style="width:14px;height:14px;vertical-align:-2px;" />
        {{ typeLabels[type] || type }} {{ count }}
      </button>
      <button
        v-if="store.activePage === 'training-vault'"
        v-for="(count, moduleName) in store.fileModuleStats"
        :key="`module-${moduleName}`"
        class="file-filter-tag"
        :class="{ 'file-filter-tag--active': store.fileModuleFilter === moduleName }"
        @click="store.setFileModuleFilter(moduleName)"
      >
        {{ archiveModuleLabel(moduleName) }} {{ count }}
      </button>
    </div>

    <!-- 加载态 -->
    <div v-if="store.filesLoading" class="py-2">
      <SkeletonLoader variant="row" :count="4" />
    </div>

    <!-- 空态 -->
    <div v-else-if="!store.filteredFiles.length" class="file-empty-state">
      <svg class="w-10 h-10 mx-auto mb-3 brand-border" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/>
      </svg>
      <p class="file-empty-state__text">暂无真实研报，请联系运维上传资料</p>
    </div>

    <!-- 全选栏 -->
    <div v-else class="flex items-center gap-2 mb-2 px-1">
      <label class="inline-flex items-center gap-2 cursor-pointer select-none">
        <div class="file-checkbox" :class="{ 'file-checkbox--checked': store.isAllSelected }" @click="store.toggleSelectAll()">
          <svg v-if="store.isAllSelected" class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>
        </div>
        <span class="text-xs file-text-secondary">全选</span>
      </label>
      <span class="text-xs ml-auto file-text-tertiary">{{ store.filteredFiles.length }} 项</span>
    </div>

    <!-- 文件列表 -->
    <VirtualScroller
      :items="store.filteredFiles"
      :item-height="store.activePage === 'training-vault' ? 128 : 58"
      :overscan="4"
      container-class="max-h-[420px] overflow-y-auto pr-1 space-y-1"
    >
      <template #default="{ item: file }">
        <article
          class="file-row"
          :class="{ 'file-row--selected': store.selectedFileIds.has(file.id) }"
          @click="store.toggleFileSelect(file.id)"
        >
          <!-- Checkbox -->
          <div class="file-checkbox" :class="{ 'file-checkbox--checked': store.selectedFileIds.has(file.id) }">
            <svg v-if="store.selectedFileIds.has(file.id)" class="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>
          </div>

          <!-- 类型图标 -->
          <div class="file-type-icon" :class="typeColors[file.type] || typeColors.other" v-html="typeIcons[file.type] || typeIcons.other" />

          <!-- 文件信息 -->
          <div class="file-info min-w-0 flex-1">
            <div class="file-name-row">
              <a
                v-if="file.downloadUrl"
                :href="file.downloadUrl"
                target="_blank"
                class="file-name file-name--link truncate"
                @click.stop
              >{{ file.name }}</a>
              <p v-else class="file-name truncate">{{ file.name }}</p>
              <span v-if="store.selectedFileIds.has(file.id)" class="file-selected-badge" title="已选中">
                <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>
                已选
              </span>
            </div>
            <p class="file-meta">{{ formatSize(file.size) }} · {{ formatTime(file.mtime) }}</p>
            <div v-if="store.activePage === 'training-vault'" class="file-tags">
              <span>{{ archiveModuleLabel(file.module) }}</span>
              <span v-if="file.indexStatus">{{ file.indexStatus }}</span>
              <span v-for="tag in (file.tags || []).filter(tag => tag !== file.type && tag !== file.dir).slice(0, 3)" :key="`${file.id}-${tag}`">{{ tag }}</span>
            </div>
            <p v-if="store.activePage === 'training-vault' && file.archiveSummary" class="file-archive-summary">
              {{ file.archiveSummary }}
            </p>
            <div v-if="store.activePage === 'training-vault' && file.keywords?.length" class="file-keywords">
              <span v-for="keyword in file.keywords.slice(0, 5)" :key="`${file.id}-keyword-${keyword}`">{{ keyword }}</span>
            </div>
          </div>

          <!-- 操作按钮 -->
          <div class="flex items-center gap-1 flex-shrink-0" @click.stop>
            <button
              v-if="store.activePage === 'training-vault'"
              type="button"
              class="file-summary-btn"
              :disabled="store.archiveSummaryPendingId === file.id"
              @click="emit('summarize', file)"
            >
              {{ store.archiveSummaryPendingId === file.id ? '生成中' : (file.archiveSummary ? '更新摘要' : '生成摘要') }}
            </button>
            <ActionIcon
              v-if="file.type === 'image' || file.type === 'pdf'"
              tip="预览"
              size="sm"
              @click="emit('preview', file)"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
            </ActionIcon>
            <ActionIcon
              v-if="file.viewUrl || file.downloadUrl"
              tip="在线查看"
              size="sm"
              @click="emit('view', file)"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
            </ActionIcon>
            <ActionIcon
              tip="删除"
              size="sm"
              v-if="file.deletable !== false"
              variant="danger"
              @click="store.deleteFile(file.id)"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </ActionIcon>
          </div>
        </article>
      </template>
    </VirtualScroller>
  </div>
</template>

<style scoped>
/* 过滤标签 */
.file-filter-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
  background: rgba(0, 0, 0, 0.15);
  border: 1px solid var(--border-subtle);
  cursor: pointer;
  transition: all 0.15s ease;
}
.file-filter-tag:hover {
  color: #e2e8f0;
  background: rgba(0, 0, 0, 0.1);
  border-color: var(--border-subtle);
}
.file-filter-tag--active {
  color: var(--brand);
  background: var(--brand-glow);
  border-color: var(--brand-border);
}

/* Checkbox */
.file-checkbox {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  border: 1.5px solid var(--border-subtle);
  background: rgba(0, 0, 0, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  cursor: pointer;
  transition: all 0.15s ease;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.15);
}
.file-checkbox--checked {
  background: var(--brand);
  border-color: var(--brand);
  box-shadow: 0 0 12px var(--brand-border);
}

/* 空态 */
.file-empty-state {
  text-align: center;
  padding: 32px 16px;
}
.file-empty-state__text {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-secondary);
  background: var(--surface-1, rgba(var(--bg-panel-rgb, 255, 255, 255), 0.72));
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
  padding: 12px 20px;
  display: inline-block;
}

/* 文件行 */
.file-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.15s ease;
  border: 1px solid transparent;
}
.file-row:hover {
  background: rgba(0, 0, 0, 0.15);
  border-color: var(--border-subtle);
}
.file-row--selected {
  background: rgba(252, 213, 53, 0.16);
  border-color: rgba(252, 213, 53, 0.45);
  box-shadow: inset 3px 0 0 var(--brand);
}
.file-row--selected:hover {
  background: rgba(252, 213, 53, 0.22);
  border-color: rgba(252, 213, 53, 0.55);
}

/* 类型图标 */
.file-type-icon {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid var(--border-subtle);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.15);
}

/* 文件信息 */
.file-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.file-name {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary, #e2e8f0);
  line-height: 1.3;
  text-decoration: none;
}
.file-name--link {
  color: var(--brand);
  border-bottom: 1px solid var(--brand-border);
  transition: border-color 0.15s;
}
.file-name--link:hover {
  border-bottom-color: var(--brand);
}
.file-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.file-name-row .file-name {
  min-width: 0;
  flex: 0 1 auto;
}
.file-selected-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: #fcd535;
  background: rgba(252, 213, 53, 0.18);
  border: 1px solid rgba(252, 213, 53, 0.5);
  flex-shrink: 0;
  letter-spacing: 0.02em;
  animation: file-selected-badge-pop 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}
@keyframes file-selected-badge-pop {
  from { transform: scale(0.6); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}
.file-meta {
  font-size: 12px;
  color: var(--text-secondary);
}
.file-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 5px;
}
.file-tags span {
  max-width: 96px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: var(--brand);
  background: var(--brand-glow);
  border: 1px solid var(--brand-border);
}
.file-archive-summary {
  margin-top: 6px;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.file-keywords {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 6px;
}
.file-keywords span {
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(15, 159, 110, 0.08);
  border: 1px solid rgba(15, 159, 110, 0.18);
  color: var(--brand);
  font-size: 11px;
  font-weight: 700;
}
.file-summary-btn {
  min-width: 68px;
  padding: 6px 8px;
  border: 1px solid var(--brand-border);
  border-radius: 10px;
  background: var(--brand-glow);
  color: var(--brand);
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
  transition: opacity 0.15s ease, transform 0.15s ease;
}
.file-summary-btn:hover:not(:disabled) {
  transform: translateY(-1px);
}
.file-summary-btn:disabled {
  cursor: wait;
  opacity: 0.65;
}
.file-text-primary { color: var(--text-primary); }
.file-text-secondary { color: var(--text-secondary); }
.file-text-tertiary { color: var(--text-tertiary); }

/* 滚动条 */
.max-h-\[420px\]::-webkit-scrollbar {
  width: 4px;
}
.max-h-\[420px\]::-webkit-scrollbar-track {
  background: transparent;
}
.max-h-\[420px\]::-webkit-scrollbar-thumb {
  background: var(--border-subtle);
  border-radius: 2px;
}
</style>
