<script setup>
const props = defineProps({
  activeDoc: { type: Object, default: null },
  activeDocSourceText: { type: String, default: '' },
  activeDocSummaryText: { type: String, default: '' },
  activeDocMetaItems: { type: Array, default: () => [] },
  saving: { type: Boolean, default: false },
  syncing: { type: Boolean, default: false },
})

const emit = defineEmits(['open-bind', 'open-new-doc', 'sync', 'open-webhook', 'open-wiki'])
</script>

<template>
  <div v-if="!activeDoc" class="doc-editor__no-doc">
    <div class="doc-editor__no-doc-card glass-card hover-lift card-accent-top card-accent-info">
      <p class="doc-editor__workspace-kicker">Document Workspace</p>
      <h3>先选择一份文档，再开始编辑</h3>
      <p>飞书导入更适合共享资料和在线协作，本地文档更适合补充总结、会议纪要和草稿整理。</p>
      <div class="doc-editor__empty-actions">
        <button class="doc-editor__action-btn doc-editor__action-btn--primary" type="button" @click="emit('open-bind')">
          绑定飞书文档
        </button>
        <button class="doc-editor__action-btn" type="button" @click="emit('open-new-doc')">
          新建本地文档
        </button>
        <button class="doc-editor__action-btn" type="button" @click="emit('open-wiki')">
          知识库批量导入
        </button>
        <button class="doc-editor__action-btn" type="button" @click="emit('open-webhook')">
          Webhook 配置
        </button>
      </div>
    </div>
  </div>

  <div v-else class="doc-editor__doc-hero glass-card hover-lift card-accent-left card-gradient-overlay">
    <div class="doc-editor__doc-hero-main">
      <p class="doc-editor__doc-kicker">{{ activeDocSourceText }}</p>
      <h1 class="doc-editor__doc-name">{{ activeDoc.title || '未命名文档' }}</h1>
      <p class="doc-editor__doc-summary">{{ activeDocSummaryText }}</p>
      <div class="doc-editor__doc-meta-grid">
        <div v-for="item in activeDocMetaItems" :key="item.label" class="doc-editor__meta-card">
          <span>{{ item.label }}</span>
          <strong>{{ item.value }}</strong>
        </div>
      </div>
    </div>
    <div class="doc-editor__doc-hero-actions">
      <span v-if="saving" class="doc-editor__saving">
        <svg class="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
        </svg>
        自动保存中...
      </span>
      <button
        v-if="activeDoc.source === 'feishu'"
        class="doc-editor__action-btn doc-editor__action-btn--primary"
        :disabled="syncing"
        @click="emit('sync')"
      >
        {{ syncing ? '同步中...' : '立即同步飞书' }}
      </button>
      <button class="doc-editor__action-btn" type="button" @click="emit('open-bind')">
        导入更多文档
      </button>
    </div>
  </div>
</template>

<style scoped>
.doc-editor__workspace-kicker {
  margin: 0 0 8px;
  font-size: 12px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  font-weight: 800;
  color: #0f9f6e;
}

.doc-editor__empty-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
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

.doc-editor__action-btn:hover {
  transform: translateY(-1px);
}

.doc-editor__action-btn--primary {
  border-color: rgba(15, 159, 110, 0.2);
  background: linear-gradient(135deg, #0f9f6e, #22c55e);
  color: white;
  box-shadow: 0 12px 24px rgba(15, 159, 110, 0.18);
}

.doc-editor__action-btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
  transform: none;
}

.doc-editor__saving {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--brand, #0ecb81);
  font-weight: 500;
}

.doc-editor__doc-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.doc-editor__meta-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  background: rgba(255, 255, 255, 0.9);
}

.doc-editor__meta-card span {
  font-size: 12px;
  color: #667085;
}

.doc-editor__meta-card strong {
  font-size: 19px;
  font-weight: 800;
  color: #101828;
}

.doc-editor__no-doc {
  padding: 28px;
}

.doc-editor__no-doc-card {
  max-width: 560px;
  padding: 28px;
  border-radius: 26px;
  border: 1px solid rgba(15, 159, 110, 0.14);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(240, 251, 247, 0.94));
  box-shadow: 0 18px 42px rgba(15, 159, 110, 0.1);
  text-align: left;
}

.doc-editor__no-doc-card h3 {
  margin: 8px 0 10px;
  font-size: 30px;
  font-weight: 800;
  letter-spacing: -0.04em;
  color: #101828;
}

.doc-editor__no-doc-card p:last-of-type {
  margin: 0 0 18px;
  font-size: 15px;
  line-height: 1.75;
  color: #667085;
}

.doc-editor__doc-hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 18px;
  padding: 20px 20px 12px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.06);
}

.doc-editor__doc-hero-main {
  min-width: 0;
}

.doc-editor__doc-kicker {
  margin: 0;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #0f9f6e;
}

.doc-editor__doc-name {
  margin: 8px 0 10px;
  font-size: 32px;
  line-height: 1.08;
  letter-spacing: -0.04em;
  color: #101828;
}

.doc-editor__doc-summary {
  margin: 0 0 14px;
  max-width: 760px;
  font-size: 14px;
  line-height: 1.75;
  color: #667085;
}

.doc-editor__doc-hero-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
}

@media (max-width: 980px) {
  .doc-editor__doc-hero {
    grid-template-columns: 1fr;
  }

  .doc-editor__doc-hero-actions {
    align-items: flex-start;
  }
}

@media (max-width: 720px) {
  .doc-editor__doc-meta-grid {
    grid-template-columns: 1fr 1fr;
  }

  .doc-editor__no-doc {
    padding: 20px;
  }

  .doc-editor__no-doc-card {
    padding: 22px;
  }
}
</style>
