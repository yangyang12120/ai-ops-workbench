<script setup>
/**
 * FileListPanel.vue
 * 文件列表面板：支持多选 checkbox + 类型过滤 + 操作按钮
 */
import { onMounted } from 'vue'
import ActionIcon from './ActionIcon.vue'
import { useWorkspaceStore } from '../stores/workspace'

const store = useWorkspaceStore()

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

const emit = defineEmits(['preview'])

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
    </div>

    <!-- 加载态 -->
    <div class="file-tag-bar">
      <button
        class="file-smart-tag"
        :class="{ 'file-smart-tag--active': !store.fileTagFilter }"
        @click="store.setFileTagFilter('')"
      >全部标签</button>
      <button
        v-for="(count, tag) in store.fileTagStats"
        :key="tag"
        class="file-smart-tag"
        :class="{ 'file-smart-tag--active': store.fileTagFilter === tag }"
        @click="store.setFileTagFilter(tag)"
      >
        {{ tag }} {{ count }}
      </button>
    </div>

    <div v-if="store.filesLoading" class="flex items-center justify-center py-8">
      <svg class="w-5 h-5 animate-spin text-yellow-400" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
      </svg>
    </div>

    <!-- 空态 -->
    <div v-else-if="!store.filteredFiles.length" class="file-empty-state">
      <svg class="w-10 h-10 mx-auto mb-3" style="color: rgba(240,185,11,0.25);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
    <div class="space-y-1 max-h-[420px] overflow-y-auto pr-1">
      <article
        v-for="file in store.filteredFiles"
        :key="file.id"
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
          <a
            v-if="file.downloadUrl"
            :href="file.downloadUrl"
            target="_blank"
            class="file-name file-name--link truncate"
            @click.stop
          >{{ file.name }}</a>
          <p v-else class="file-name truncate">{{ file.name }}</p>
          <div class="file-row-tags">
            <span v-for="tag in store.getFileTags(file)" :key="tag">{{ tag }}</span>
          </div>
          <p class="file-meta">{{ formatSize(file.size) }} · {{ formatTime(file.mtime) }}</p>
        </div>

        <!-- 操作按钮 -->
        <div class="flex items-center gap-1 flex-shrink-0" @click.stop>
          <ActionIcon
            v-if="file.type === 'image' || file.type === 'pdf'"
            tip="预览"
            size="sm"
            @click="emit('preview', file)"
          >
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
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
    </div>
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
  font-size: 11px;
  font-weight: 500;
  color: rgba(148, 163, 184, 0.6);
  background: rgba(0, 0, 0, 0.15);
  border: 1px solid rgba(255, 255, 255, 0.06);
  cursor: pointer;
  transition: all 0.15s ease;
}
.file-filter-tag:hover {
  color: #e2e8f0;
  background: rgba(0, 0, 0, 0.1);
  border-color: rgba(255, 255, 255, 0.1);
}
.file-filter-tag--active {
  color: #fcd535;
  background: rgba(240, 185, 11, 0.12);
  border-color: rgba(240, 185, 11, 0.25);
}

.file-tag-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: -4px 0 12px;
}

.file-smart-tag {
  padding: 3px 9px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 999px;
  color: rgba(148, 163, 184, 0.62);
  background: rgba(255, 255, 255, 0.035);
  font-size: 10px;
  font-weight: 700;
  transition: all 0.15s ease;
}

.file-smart-tag:hover,
.file-smart-tag--active {
  color: #0f172a;
  background: #f0b90b;
  border-color: rgba(240, 185, 11, 0.45);
}

.file-row-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.file-row-tags span {
  padding: 1px 6px;
  border-radius: 999px;
  color: rgba(148, 163, 184, 0.68);
  background: rgba(255, 255, 255, 0.045);
  font-size: 9px;
  font-weight: 700;
}

/* Checkbox */
.file-checkbox {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  border: 1.5px solid rgba(255, 255, 255, 0.1);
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
  background: #F0B90B;
  border-color: #F0B90B;
  box-shadow: 0 0 12px rgba(240, 185, 11, 0.3);
}

/* 空态 */
.file-empty-state {
  text-align: center;
  padding: 32px 16px;
}
.file-empty-state__text {
  font-size: 13px;
  font-weight: 500;
  color: #fcd535;
  background: rgba(240, 185, 11, 0.06);
  border: 1px solid rgba(240, 185, 11, 0.12);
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
  border-color: rgba(255, 255, 255, 0.06);
}
.file-row--selected {
  background: rgba(240, 185, 11, 0.08);
  border-color: rgba(240, 185, 11, 0.2);
}
.file-row--selected:hover {
  background: rgba(240, 185, 11, 0.12);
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
  border: 1px solid rgba(255, 255, 255, 0.06);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.15);
}

/* 文件信息 */
.file-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.file-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary, #e2e8f0);
  line-height: 1.3;
  text-decoration: none;
}
.file-name--link {
  color: var(--brand, #fcd535);
  border-bottom: 1px solid var(--brand-border, rgba(252, 213, 53, 0.25));
  transition: border-color 0.15s;
}
.file-name--link:hover {
  border-bottom-color: var(--brand, #fcd535);
}
.file-meta {
  font-size: 11px;
  color: var(--text-secondary, rgba(148, 163, 184, 0.4));
}

/* 语义化文字色（亮/暗模式自适应） */
.file-text-primary { color: var(--text-primary, #e2e8f0); }
.file-text-secondary { color: var(--text-secondary, rgba(148, 163, 184, 0.5)); }
.file-text-tertiary { color: var(--text-secondary, rgba(148, 163, 184, 0.3)); }

/* 滚动条 */
.max-h-\[420px\]::-webkit-scrollbar {
  width: 4px;
}
.max-h-\[420px\]::-webkit-scrollbar-track {
  background: transparent;
}
.max-h-\[420px\]::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.08);
  border-radius: 2px;
}
</style>
