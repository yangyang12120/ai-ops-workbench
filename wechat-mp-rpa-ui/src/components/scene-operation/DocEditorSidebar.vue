<script setup>
import VirtualScroller from '../ui/VirtualScroller.vue'

const props = defineProps({
  docsLoading: { type: Boolean, default: false },
  filteredDocs: { type: Array, default: () => [] },
  docsSummary: {
    type: Object,
    default: () => ({ total: 0, feishu: 0, local: 0, issues: 0 }),
  },
  searchQuery: { type: String, default: '' },
  docSourceFilter: { type: String, default: 'all' },
  activeDocId: { type: String, default: null },
  feishuSessionReady: { type: Boolean, default: false },
  feishuSessionPanelText: { type: String, default: '' },
  feishuSessionTagText: { type: String, default: '' },
})

const emit = defineEmits([
  'open-bind',
  'open-new-doc',
  'update:searchQuery',
  'update:docSourceFilter',
  'select-doc',
  'delete-doc',
])

function updateSearchQuery(event) {
  emit('update:searchQuery', event?.target?.value ?? '')
}

function updateSourceFilter(value) {
  emit('update:docSourceFilter', value)
}

function sourceLabel(source) {
  return source === 'feishu' ? '飞书' : source === 'local' ? '本地' : source || '本地'
}

function sourceColor(source) {
  return source === 'feishu' ? '#0ecb81' : '#848e9c'
}

function formatTime(ts) {
  if (!ts) return ''
  const date = new Date(ts)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
</script>

<template>
  <aside class="doc-editor__sidebar glass-card hover-lift card-accent-top card-accent-info">
    <div class="doc-editor__sidebar-header">
      <p class="doc-editor__sidebar-kicker">Feishu Workspace</p>
      <h2 class="doc-editor__sidebar-title">
        <svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/>
        </svg>
        文档工作台
      </h2>
      <p class="doc-editor__sidebar-subtitle">飞书导入、本地草稿、同步状态都集中在这里，不用再靠零散按钮找入口。</p>
    </div>

    <section class="doc-editor__sidebar-panel">
      <div class="doc-editor__sidebar-panel-top">
        <div>
          <strong>飞书导入中心</strong>
          <p>{{ feishuSessionPanelText }}</p>
        </div>
        <span class="doc-editor__status-pill" :class="{ 'is-ready': feishuSessionReady }">
          {{ feishuSessionTagText }}
        </span>
      </div>
      <div class="doc-editor__sidebar-cta">
        <button class="doc-editor__action-btn doc-editor__action-btn--primary" type="button" @click="emit('open-bind')">
          绑定飞书文档
        </button>
        <button class="doc-editor__action-btn" type="button" @click="emit('open-new-doc')">
          新建本地文档
        </button>
      </div>
      <div class="doc-editor__sidebar-stats">
        <div class="doc-editor__stat-chip">
          <span>全部</span>
          <strong>{{ docsSummary.total }}</strong>
        </div>
        <div class="doc-editor__stat-chip">
          <span>飞书</span>
          <strong>{{ docsSummary.feishu }}</strong>
        </div>
        <div class="doc-editor__stat-chip">
          <span>本地</span>
          <strong>{{ docsSummary.local }}</strong>
        </div>
        <div class="doc-editor__stat-chip">
          <span>异常</span>
          <strong>{{ docsSummary.issues }}</strong>
        </div>
      </div>
    </section>

    <div class="doc-editor__search">
      <svg class="doc-editor__search-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
      </svg>
      <input
        :value="searchQuery"
        type="text"
        placeholder="按标题或来源搜索文档..."
        class="doc-editor__search-input"
        @input="updateSearchQuery"
      />
    </div>

    <div class="doc-editor__list-head">
      <span>文档列表</span>
      <small>{{ filteredDocs.length }} / {{ docsSummary.total }}</small>
    </div>

    <div class="doc-editor__source-switch">
      <button
        type="button"
        class="doc-editor__source-switch-btn"
        :class="{ 'is-active': docSourceFilter === 'all' }"
        @click="updateSourceFilter('all')"
      >
        全部
      </button>
      <button
        type="button"
        class="doc-editor__source-switch-btn"
        :class="{ 'is-active': docSourceFilter === 'feishu' }"
        @click="updateSourceFilter('feishu')"
      >
        飞书
      </button>
      <button
        type="button"
        class="doc-editor__source-switch-btn"
        :class="{ 'is-active': docSourceFilter === 'local' }"
        @click="updateSourceFilter('local')"
      >
        本地
      </button>
    </div>

    <div class="doc-editor__doc-list">
      <div v-if="docsLoading" class="doc-editor__empty">
        <svg class="w-5 h-5 animate-spin" style="color: var(--brand, #0ecb81);" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
        </svg>
      </div>

      <div v-else-if="!filteredDocs.length" class="doc-editor__empty">
        <svg class="doc-editor__empty-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/>
        </svg>
        <p>当前筛选下没有文档。</p>
        <p class="doc-editor__empty-hint">可以切换来源筛选，或直接从上方导入飞书文档。</p>
      </div>

      <VirtualScroller
        v-else
        :items="filteredDocs"
        :item-height="68"
        :overscan="4"
        container-class="doc-editor__doc-scroll"
      >
        <template #default="{ item: doc }">
          <div
            class="doc-editor__doc-item"
            :class="{ 'doc-editor__doc-item--active': doc.id === activeDocId }"
            @click="emit('select-doc', doc.id)"
          >
            <div class="doc-editor__doc-item-icon">
              <svg v-if="doc.source === 'feishu'" class="w-4 h-4" style="color: #0ecb81;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/>
              </svg>
              <svg v-else class="w-4 h-4" style="color: #848e9c;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/>
              </svg>
            </div>
            <div class="doc-editor__doc-item-body">
              <div class="doc-editor__doc-item-top">
                <p class="doc-editor__doc-item-title">{{ doc.title || '未命名文档' }}</p>
                <span v-if="doc.lastSyncError" class="doc-editor__doc-issue-tag">异常</span>
              </div>
              <div class="doc-editor__doc-item-meta">
                <span class="doc-editor__doc-source" :style="{ color: sourceColor(doc.source) }">
                  {{ sourceLabel(doc.source) }}
                </span>
                <span v-if="doc.lastSaved">保存于 {{ formatTime(doc.lastSaved) }}</span>
              </div>
            </div>
            <button
              class="doc-editor__doc-delete"
              title="删除文档"
              @click.stop="emit('delete-doc', doc.id)"
            >
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>
          </div>
        </template>
      </VirtualScroller>
    </div>

    <div class="doc-editor__sidebar-footer">
      <span>{{ docsSummary.feishu }} 个飞书文档</span>
      <span>{{ docsSummary.local }} 个本地文档</span>
    </div>
  </aside>
</template>

<style scoped>
.doc-editor__sidebar {
  width: 320px;
  min-width: 320px;
  border-right: 1px solid rgba(0, 0, 0, 0.08);
  display: flex;
  flex-direction: column;
  background:
    radial-gradient(circle at top left, rgba(14, 203, 129, 0.08), transparent 36%),
    linear-gradient(180deg, #fafefd 0%, #f7fafc 100%);
}

.doc-editor__sidebar-header {
  display: block;
  padding: 22px 18px 14px;
}

.doc-editor__sidebar-kicker {
  margin: 0 0 8px;
  font-size: 12px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  font-weight: 800;
  color: #0f9f6e;
}

.doc-editor__sidebar-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 15px;
  font-weight: 700;
  color: #1e2329;
}

.doc-editor__sidebar-subtitle {
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.7;
  color: #667085;
}

.doc-editor__sidebar-panel {
  margin: 0 14px 12px;
  padding: 16px;
  border-radius: 18px;
  border: 1px solid rgba(15, 159, 110, 0.14);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(240, 251, 247, 0.94));
  box-shadow: 0 12px 30px rgba(15, 159, 110, 0.08);
}

.doc-editor__sidebar-panel-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.doc-editor__sidebar-panel-top strong {
  font-size: 15px;
  font-weight: 800;
  color: #101828;
}

.doc-editor__sidebar-panel-top p {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.65;
  color: #667085;
}

.doc-editor__status-pill {
  display: inline-flex;
  align-items: center;
  padding: 6px 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  color: #475467;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.doc-editor__status-pill.is-ready {
  background: rgba(15, 159, 110, 0.12);
  color: #0f9f6e;
}

.doc-editor__sidebar-cta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 14px;
}

.doc-editor__action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 38px;
  padding: 9px 14px;
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: rgba(255, 255, 255, 0.9);
  color: #1e2329;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.18s ease;
}

.doc-editor__action-btn:hover,
.doc-editor__source-switch-btn:hover {
  transform: translateY(-1px);
}

.doc-editor__action-btn--primary {
  border-color: rgba(15, 159, 110, 0.2);
  background: linear-gradient(135deg, #0f9f6e, #22c55e);
  color: white;
  box-shadow: 0 12px 24px rgba(15, 159, 110, 0.18);
}

.doc-editor__sidebar-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
}

.doc-editor__stat-chip {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  background: rgba(255, 255, 255, 0.9);
}

.doc-editor__stat-chip span {
  font-size: 12px;
  color: #667085;
}

.doc-editor__stat-chip strong {
  font-size: 19px;
  font-weight: 800;
  color: #101828;
}

.doc-editor__search {
  position: relative;
  padding: 8px 14px;
}

.doc-editor__search-icon {
  position: absolute;
  left: 24px;
  top: 50%;
  transform: translateY(-50%);
  width: 14px;
  height: 14px;
  color: #848e9c;
}

.doc-editor__search-input {
  width: 100%;
  padding: 6px 8px 6px 30px;
  font-size: 13px;
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: 6px;
  background: #fff;
  color: #1e2329;
  outline: none;
  transition: border-color 0.15s;
}

.doc-editor__search-input:focus {
  border-color: var(--brand, #0ecb81);
}

.doc-editor__search-input::placeholder {
  color: #848e9c;
}

.doc-editor__list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 14px 0;
  font-size: 13px;
  font-weight: 700;
  color: #475467;
}

.doc-editor__source-switch {
  display: flex;
  gap: 8px;
  padding: 10px 14px 0;
}

.doc-editor__source-switch-btn {
  flex: 1;
  min-height: 34px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
  color: #667085;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.18s ease;
}

.doc-editor__source-switch-btn.is-active {
  border-color: rgba(15, 159, 110, 0.22);
  background: rgba(15, 159, 110, 0.12);
  color: #0f9f6e;
}

.doc-editor__doc-list {
  flex: 1;
  overflow-y: auto;
  padding: 0;
}

.doc-editor__doc-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 8px 10px 12px;
}

.doc-editor__doc-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.12s;
  position: relative;
  background: rgba(255, 255, 255, 0.82);
  border: 1px solid rgba(15, 23, 42, 0.06);
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.04);
}

.doc-editor__doc-item:hover {
  background: rgba(0, 0, 0, 0.04);
}

.doc-editor__doc-item--active {
  background: rgba(14, 203, 129, 0.08);
}

.doc-editor__doc-item--active .doc-editor__doc-item-title {
  color: #0ecb81;
  font-weight: 600;
}

.doc-editor__doc-item-icon {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.04);
}

.doc-editor__doc-item-body {
  flex: 1;
  min-width: 0;
}

.doc-editor__doc-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.doc-editor__doc-item-title {
  font-size: 14px;
  font-weight: 500;
  color: #1e2329;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.doc-editor__doc-item-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
  font-size: 11px;
  color: #848e9c;
}

.doc-editor__doc-source {
  font-weight: 600;
  font-size: 11px;
}

.doc-editor__doc-issue-tag {
  display: inline-flex;
  align-items: center;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(239, 68, 68, 0.12);
  color: #dc2626;
  font-size: 11px;
  font-weight: 700;
}

.doc-editor__doc-delete {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  display: none;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 5px;
  border: none;
  background: transparent;
  color: #848e9c;
  cursor: pointer;
  transition: all 0.12s;
}

.doc-editor__doc-item:hover .doc-editor__doc-delete {
  display: flex;
}

.doc-editor__doc-delete:hover {
  background: rgba(246, 70, 93, 0.1);
  color: #f6465d;
}

.doc-editor__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
  color: #848e9c;
  font-size: 13px;
  text-align: center;
  gap: 4px;
}

.doc-editor__empty-icon {
  width: 32px;
  height: 32px;
  margin-bottom: 4px;
  opacity: 0.4;
}

.doc-editor__empty-hint {
  font-size: 12px;
  opacity: 0.6;
  margin-top: 4px;
}

.doc-editor__sidebar-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border-top: 1px solid rgba(0, 0, 0, 0.06);
  font-size: 12px;
  color: #848e9c;
  text-align: left;
}

@media (max-width: 1023px) {
  .doc-editor__sidebar {
    width: auto;
    min-width: 0;
    border-right: none;
    border-bottom: 1px solid rgba(0, 0, 0, 0.08);
  }
}

@media (max-width: 767px) {
  .doc-editor__sidebar-panel {
    margin: 0 8px 8px;
    padding: 12px;
  }

  .doc-editor__sidebar-stats {
    grid-template-columns: 1fr 1fr;
  }

  .doc-editor__source-switch {
    overflow-x: auto;
  }
}
</style>
