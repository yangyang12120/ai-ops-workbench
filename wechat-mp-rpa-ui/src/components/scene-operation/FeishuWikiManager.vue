<script setup>
/**
 * FeishuWikiManager.vue
 * 飞书知识库管理 — 解析 Wiki 链接 → 获取文档列表 → 批量绑定
 *
 * 后端接口:
 *   POST /api/feishu/wiki/parse       → { ok, type, docId, title, docs? }
 *   POST /api/feishu/wiki/bind-batch   → { ok, data: boundDocs[], count }
 */
import { ref, computed } from 'vue'
import GlassCard from '../ui/GlassCard.vue'

const emit = defineEmits(['bound'])

const wikiUrl = ref('')
const parsing = ref(false)
const parseResult = ref(null)
const parseError = ref('')

const selectedDocs = ref(new Set())
const binding = ref(false)
const bindResult = ref(null)

async function parseWiki() {
  if (!wikiUrl.value.trim()) return
  parsing.value = true
  parseError.value = ''
  parseResult.value = null
  selectedDocs.value = new Set()
  bindResult.value = null

  try {
    const res = await fetch('/api/feishu/wiki/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: wikiUrl.value.trim() }),
    })
    const data = await res.json()
    if (data.ok) {
      parseResult.value = data
      // 如果返回了文档列表，自动全选
      if (data.docs?.length) {
        selectedDocs.value = new Set(data.docs.map(d => d.objToken))
      }
    } else {
      parseError.value = data.error || '解析失败'
    }
  } catch (err) {
    parseError.value = err.message || '网络错误'
  } finally {
    parsing.value = false
  }
}

function toggleDoc(objToken) {
  const next = new Set(selectedDocs.value)
  if (next.has(objToken)) next.delete(objToken)
  else next.add(objToken)
  selectedDocs.value = next
}

function toggleAll() {
  if (!parseResult.value?.docs?.length) return
  if (allSelected.value) {
    selectedDocs.value = new Set()
  } else {
    selectedDocs.value = new Set(parseResult.value.docs.map(d => d.objToken))
  }
}

const allSelected = computed(() => {
  if (!parseResult.value?.docs?.length) return false
  return parseResult.value.docs.every(d => selectedDocs.value.has(d.objToken))
})

const isSingleDoc = computed(() => parseResult.value?.type === 'doc' && parseResult.value?.docId)

async function bindSelected() {
  const items = []
  if (isSingleDoc.value) {
    items.push({ objToken: parseResult.value.docId, title: parseResult.value.title })
  } else if (parseResult.value?.docs) {
    for (const doc of parseResult.value.docs) {
      if (selectedDocs.value.has(doc.objToken)) {
        items.push({ objToken: doc.objToken, title: doc.title })
      }
    }
  }
  if (!items.length) return

  binding.value = true
  bindResult.value = null

  try {
    const res = await fetch('/api/feishu/wiki/bind-batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    })
    const data = await res.json()
    if (data.ok) {
      bindResult.value = { type: 'success', text: `成功绑定 ${data.count} 个文档` }
      emit('bound', data.data)
    } else {
      bindResult.value = { type: 'error', text: data.error || '绑定失败' }
    }
  } catch (err) {
    bindResult.value = { type: 'error', text: err.message || '网络错误' }
  } finally {
    binding.value = false
  }
}

function clearAll() {
  wikiUrl.value = ''
  parseResult.value = null
  parseError.value = ''
  selectedDocs.value = new Set()
  bindResult.value = null
}
</script>

<template>
  <GlassCard class="!p-6 card-accent-top card-accent-info">
    <div class="mb-4">
      <p class="kicker">Feishu Wiki</p>
      <h2 class="section-title">知识库导入</h2>
      <p class="section-copy mt-1">粘贴飞书知识库链接，解析并批量绑定文档到工作区。</p>
    </div>

    <!-- URL 输入 -->
    <div class="fwm-url-row">
      <input
        v-model="wikiUrl"
        type="url"
        placeholder="粘贴飞书知识库或文档链接…"
        class="glass-input flex-1"
        @keydown.enter="parseWiki"
      />
      <button class="btn-primary" :disabled="!wikiUrl.trim() || parsing" @click="parseWiki">
        <span v-if="parsing" class="flex items-center gap-1.5">
          <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
          解析中
        </span>
        <span v-else>解析</span>
      </button>
      <button v-if="parseResult" class="btn-ghost" @click="clearAll">清除</button>
    </div>

    <!-- 错误提示 -->
    <Transition name="lv-err">
      <div v-if="parseError" class="fwm-error mt-3">
        <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        {{ parseError }}
      </div>
    </Transition>

    <!-- 单文档直接绑定 -->
    <Transition name="fade-slide">
      <div v-if="isSingleDoc" class="fwm-single mt-4">
        <div class="fwm-single__info">
          <svg class="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
          <div>
            <p class="text-sm font-semibold text-primary">{{ parseResult.title || '飞书文档' }}</p>
            <p class="text-xs text-tertiary">单个文档 · ID: {{ parseResult.docId }}</p>
          </div>
        </div>
        <button class="btn-primary" :disabled="binding" @click="bindSelected">
          {{ binding ? '绑定中…' : '绑定到工作区' }}
        </button>
      </div>
    </Transition>

    <!-- 文档列表（知识库多文档） -->
    <Transition name="fade-slide">
      <div v-if="parseResult?.docs?.length" class="mt-4">
        <div class="flex items-center justify-between mb-2">
          <div class="flex items-center gap-2">
            <p class="text-xs font-semibold text-secondary">文档列表</p>
            <span class="meta-pill">{{ selectedDocs.size }} / {{ parseResult.docs.length }} 已选</span>
          </div>
          <button class="text-xs font-medium" style="color: var(--brand);" @click="toggleAll">
            {{ allSelected ? '取消全选' : '全选' }}
          </button>
        </div>

        <div class="fwm-doc-list glass-inset">
          <label
            v-for="doc in parseResult.docs"
            :key="doc.objToken"
            class="fwm-doc-item"
            :class="{ 'fwm-doc-item--selected': selectedDocs.has(doc.objToken) }"
          >
            <input
              type="checkbox"
              :checked="selectedDocs.has(doc.objToken)"
              class="fwm-checkbox"
              @change="toggleDoc(doc.objToken)"
            />
            <svg class="w-4 h-4 text-blue-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
            <span class="fwm-doc-title truncate">{{ doc.title || '未命名文档' }}</span>
            <span v-if="doc.objType" class="text-xs text-tertiary ml-auto flex-shrink-0">{{ doc.objType }}</span>
          </label>
        </div>

        <div class="mt-3 flex items-center gap-3">
          <button class="btn-primary" :disabled="!selectedDocs.size || binding" @click="bindSelected">
            <span v-if="binding" class="flex items-center gap-1.5">
              <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
              绑定中…
            </span>
            <span v-else>绑定选中文档 ({{ selectedDocs.size }})</span>
          </button>
        </div>
      </div>
    </Transition>

    <!-- 绑定结果 -->
    <Transition name="fade-slide">
      <div v-if="bindResult" class="mt-3 fwm-bind-result" :class="`fwm-bind-result--${bindResult.type}`">
        <svg v-if="bindResult.type === 'success'" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
        <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        {{ bindResult.text }}
      </div>
    </Transition>
  </GlassCard>
</template>

<style scoped>
.fwm-url-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.fwm-error {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--color-danger-dim);
  border: 1px solid rgba(246,70,93,0.2);
  color: var(--color-error);
  font-size: 14px;
}

.fwm-single {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px;
  border-radius: 12px;
  background: var(--brand-dim);
  border: 1px solid var(--brand-border);
}
.fwm-single__info {
  display: flex;
  align-items: center;
  gap: 12px;
}

.fwm-doc-list {
  max-height: 300px;
  overflow-y: auto;
  padding: 4px;
}

.fwm-doc-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.15s ease;
}
.fwm-doc-item:hover { background: var(--state-layer-hover); }
.fwm-doc-item--selected { background: var(--brand-dim); }

.fwm-checkbox {
  width: 16px;
  height: 16px;
  accent-color: var(--brand);
  flex-shrink: 0;
  cursor: pointer;
}

.fwm-doc-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  min-width: 0;
}

.fwm-bind-result {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 500;
}
.fwm-bind-result--success {
  background: var(--color-success-dim);
  border: 1px solid var(--border-success);
  color: var(--color-success);
}
.fwm-bind-result--error {
  background: var(--color-danger-dim);
  border: 1px solid rgba(246,70,93,0.2);
  color: var(--color-error);
}

.lv-err-enter-active { animation: errShake 0.45s cubic-bezier(0.16, 1, 0.3, 1); }
.lv-err-leave-active { transition: opacity 0.2s ease, transform 0.2s ease; }
.lv-err-leave-to { opacity: 0; transform: translateY(-4px); }
@keyframes errShake {
  0%   { opacity: 0; transform: translateY(-6px); }
  40%  { opacity: 1; transform: translateY(3px); }
  70%  { transform: translateX(-4px); }
  85%  { transform: translateX(4px); }
  100% { transform: translateX(0); }
}
</style>
