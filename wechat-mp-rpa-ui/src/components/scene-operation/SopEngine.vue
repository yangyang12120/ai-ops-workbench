<script setup>
import { computed, onMounted, ref } from 'vue'
import { useWorkspaceStore } from '../../stores/workspace.js'
import { queueKanbanCards } from '../../services/operationTaskSync.js'

const AREA_LABELS = {
  products: '产品管理',
  customers: '客户管理',
  monitoring: '监测管理',
  operations: '运营工作',
  crisis: '危机响应',
}

const ws = useWorkspaceStore()
const generating = ref(false)
const uploadFeedback = ref('')
const generateFeedback = ref('')
const selectedFileIds = ref([])
const activeSopId = ref(null)
const syncedSopId = ref('')

const reportSopTemplates = [
  {
    id: 'seed-negative-report',
    name: '常规负面报送模板',
    status: 'active',
    updated: '今天',
    area: 'monitoring',
    tag: '报送模板',
    summary: '适用于发现负面信息后的快速摘取、判断、群内报送和留痕复盘。',
    sourceFiles: [],
    stepsList: [
      { n: 1, text: '确认信息来源、发布时间、作者和链接是否有效', owner: '舆情值班' },
      { n: 2, text: '判断负面类型、涉及客户和潜在影响范围', owner: '监测分析' },
      { n: 3, text: '提取标题、摘要、平台、传播状态和截图留证', owner: '舆情值班' },
      { n: 4, text: '按客户群格式完成负面报送并标注紧急程度', owner: '客户对接' },
      { n: 5, text: '记录处置动作、责任人和后续观察节点', owner: '项目 owner' },
    ],
  },
  {
    id: 'seed-positive-report',
    name: '正面信息报送模板',
    status: 'active',
    updated: '今天',
    area: 'monitoring',
    tag: '报送模板',
    summary: '适用于经开区、伊川县等客户正面报道的标题、来源、摘要和统计口径整理。',
    sourceFiles: [],
    stepsList: [
      { n: 1, text: '确认正面信息所属客户、平台、标题和链接', owner: '舆情值班' },
      { n: 2, text: '提取报道主体、亮点事件、涉及单位和传播价值', owner: '监测分析' },
      { n: 3, text: '按客户要求整理报送编号、日期和摘要字段', owner: '客户对接' },
      { n: 4, text: '同步至日报、正面统计或月度宣传表', owner: '台账负责人' },
    ],
  },
  {
    id: 'seed-special-report',
    name: '专项汇报 SOP',
    status: 'active',
    updated: '今天',
    area: 'operations',
    tag: '专项汇报',
    summary: '适用于围绕关键词、事件、区域或客户临时需求生成专项汇报。',
    sourceFiles: [],
    stepsList: [
      { n: 1, text: '确认专项主题、关键词、时间范围和客户输出口径', owner: '策略运营' },
      { n: 2, text: '配置或更新关键词，收集相关样本和历史案例', owner: '监测分析' },
      { n: 3, text: '按舆情级别标准分类信息并标注风险点', owner: '舆情值班' },
      { n: 4, text: '形成背景、发现、判断、建议和附件清单', owner: '策略运营' },
      { n: 5, text: '复核事实、链接、截图和客户称呼后再提交', owner: '负责人' },
    ],
  },
  {
    id: 'seed-daily-ledger',
    name: '日报台账梳理 SOP',
    status: 'active',
    updated: '今天',
    area: 'operations',
    tag: '台账日报',
    summary: '适用于经开日报、东区日报、管城台账、漯河台账等周期性材料整理。',
    sourceFiles: [],
    stepsList: [
      { n: 1, text: '按客户和日期汇总当日监测信息、正负面报送和专项事项', owner: '舆情值班' },
      { n: 2, text: '核对标题、来源、链接、时间、类别和处理状态', owner: '台账负责人' },
      { n: 3, text: '用统一格式输出日报/台账，标明未闭环事项', owner: '台账负责人' },
      { n: 4, text: '将待处理风险同步到任务看板或客户跟进记录', owner: '项目 owner' },
    ],
  },
]

const sops = ref([...reportSopTemplates])

const activeSop = computed(() => sops.value.find((item) => item.id === activeSopId.value) || sops.value[0] || null)
const availableFiles = computed(() => [...ws.files].sort((a, b) => (b.mtime || 0) - (a.mtime || 0)))
const selectedFiles = computed(() => availableFiles.value.filter((file) => selectedFileIds.value.includes(file.id)))
const activeSopSynced = computed(() => Boolean(activeSop.value?.id && syncedSopId.value === activeSop.value.id))
const sopStats = computed(() => ({
  total: sops.value.length,
  files: availableFiles.value.length,
  selected: selectedFiles.value.length,
  steps: activeSop.value?.stepsList?.length || 0,
}))
const generationHint = computed(() => {
  if (activeSopSynced.value) return '已同步到任务看板，可以继续分派负责人'
  if (generating.value) return 'AI 正在清洗资料、抽取步骤和责任人'
  if (selectedFiles.value.length) return `已选择 ${selectedFiles.value.length} 个资料源，可以生成草案`
  if (availableFiles.value.length) return '勾选源文件后开始生成 SOP 草案'
  return '先上传客户资料、报送样例或历史复盘文件'
})
const generationFlowSteps = computed(() => [
  {
    key: 'source',
    label: '资料接入',
    meta: sopStats.value.files ? `${sopStats.value.files} 个文件可用` : '等待上传',
    state: sopStats.value.files ? 'complete' : 'active',
  },
  {
    key: 'select',
    label: '选择样本',
    meta: sopStats.value.selected ? `${sopStats.value.selected} 个已选` : '尚未选择',
    state: sopStats.value.selected ? 'complete' : sopStats.value.files ? 'active' : 'idle',
  },
  {
    key: 'draft',
    label: '生成草案',
    meta: generating.value ? '分析中' : activeSop.value?.status === 'draft' ? '已有新草案' : `${sopStats.value.steps} 个步骤`,
    state: generating.value ? 'running' : activeSop.value?.status === 'draft' ? 'complete' : sopStats.value.selected ? 'active' : 'idle',
  },
  {
    key: 'handoff',
    label: '同步看板',
    meta: activeSopSynced.value ? '已进入看板' : activeSop.value?.stepsList?.length ? `可拆 ${activeSop.value.stepsList.length} 张卡` : '等待草案',
    state: activeSopSynced.value ? 'complete' : activeSop.value?.stepsList?.length ? 'active' : 'idle',
  },
])
const activeSopMeta = computed(() => {
  if (!activeSop.value) return []
  return [
    AREA_LABELS[activeSop.value.area] || '运营工作',
    `${activeSop.value.stepsList?.length || 0} 个步骤`,
    activeSop.value.updated,
  ].filter(Boolean)
})

function toggleFile(id) {
  const next = new Set(selectedFileIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedFileIds.value = [...next]
}

function selectSop(sopId) {
  activeSopId.value = activeSopId.value === sopId ? null : sopId
}

function applyReportTemplate(templateId) {
  const template = reportSopTemplates.find((item) => item.id === templateId)
  if (!template) return
  activeSopId.value = template.id
  syncedSopId.value = ''
  generateFeedback.value = `已选用「${template.name}」，可直接导入任务看板或结合文件继续生成。`
}

function normalizeGeneratedSop(draft) {
  const steps = Array.isArray(draft?.steps) ? draft.steps : []
  return {
    id: `generated-${Date.now()}`,
    name: cleanDisplayText(draft?.title, '自动生成 SOP'),
    status: 'draft',
    updated: '刚刚',
    area: draft?.area || 'operations',
    tag: cleanDisplayText(draft?.tag, '自动生成'),
    summary: cleanDisplayText(draft?.summary, '根据上传内容自动整理的 SOP 草案。'),
    sourceFiles: Array.isArray(draft?.sourceFiles) ? draft.sourceFiles.map((item) => displayFileName(item)) : [],
    analysisMode: draft?.analysisMode || 'heuristic',
    stepsList: steps.map((step, index) => ({
      n: step?.n || index + 1,
      text: cleanDisplayText(step?.text, `步骤 ${index + 1}`),
      owner: cleanDisplayText(step?.owner, '待分配'),
    })),
  }
}

function maybeDecodeMojibake(value) {
  const text = String(value ?? '')
  if (!/[ÃÂÄÅÆÇÈÉäåæçèé�]/.test(text)) return text
  try {
    const bytes = Uint8Array.from([...text].map((char) => char.charCodeAt(0) & 0xff))
    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
    const originalBadness = (text.match(/[ÃÂÄÅÆÇÈÉäåæçèé�]/g) || []).length
    const decodedBadness = (decoded.match(/[ÃÂÄÅÆÇÈÉäåæçèé�]/g) || []).length
    if (decoded && decodedBadness < originalBadness) return decoded
  } catch { /* keep original */ }
  return text
}

function cleanDisplayText(value, fallback = '') {
  const text = maybeDecodeMojibake(value)
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return text || fallback
}

function displayFileName(fileOrName) {
  const raw = typeof fileOrName === 'string' ? fileOrName : fileOrName?.name
  return cleanDisplayText(raw, '未命名文件')
    .replace(/^\d{10,14}-/, '')
    .replace(/-[0-9a-f]{8}(\.[^.]+)$/i, '$1')
}

function fileKindLabel(file) {
  const type = cleanDisplayText(file?.type, 'file')
  const map = {
    pdf: 'PDF',
    markdown: 'Markdown',
    image: '图片',
    code: '代码',
    text: '文本',
    file: '文件',
  }
  return map[type] || type.toUpperCase()
}

async function handleUploadChange(event) {
  const fileList = Array.from(event.target.files || [])
  event.target.value = ''
  if (!fileList.length) return

  const result = await ws.uploadFiles(fileList)
  if (result.success) {
    uploadFeedback.value = `已上传 ${result.success} 个文件`
    const uploadedIds = (result.files || []).map((file) => file.id).filter(Boolean)
    if (uploadedIds.length) {
      selectedFileIds.value = [...new Set([...uploadedIds, ...selectedFileIds.value])]
    }
  } else {
    uploadFeedback.value = '上传失败，请稍后重试'
  }
}

async function generateFromFiles() {
  generateFeedback.value = ''
  if (!selectedFiles.value.length) {
    generateFeedback.value = '请先上传或勾选至少一个文件'
    return
  }

  generating.value = true
  try {
    const res = await fetch('/api/sop/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        files: selectedFiles.value.map((file) => ({
          id: file.id,
          name: file.name,
          url: file.url,
          type: file.type,
        })),
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || `生成失败（HTTP ${res.status}）`)
    }

    const sop = normalizeGeneratedSop(json.data?.draft)
    sops.value.unshift(sop)
    activeSopId.value = sop.id
    syncedSopId.value = ''
    generateFeedback.value = `已根据 ${selectedFiles.value.length} 个文件生成 SOP 草案`
  } catch (error) {
    generateFeedback.value = error.message || '生成失败，请稍后重试'
  } finally {
    generating.value = false
  }
}

function importToKanban() {
  if (!activeSop.value?.stepsList?.length) return
  queueKanbanCards(
    activeSop.value.stepsList.map((step, index) => ({
      title: step.text,
      owner: step.owner,
      priority: index === 0 ? 'high' : 'mid',
      area: activeSop.value.area || 'operations',
      areaLabel: AREA_LABELS[activeSop.value.area] || '运营工作',
      source: 'sop',
      tag: activeSop.value.tag || 'SOP',
      sop: activeSop.value.name,
      desc: activeSop.value.summary || '',
      col: 'todo',
    })),
    { source: 'sop' },
  )
  syncedSopId.value = activeSop.value.id
  generateFeedback.value = '已同步到任务看板，可在任务看板统一分配负责人和优先级'
}

function stepDelay(index) {
  return `${Math.min(index, 8) * 44}ms`
}

onMounted(async () => {
  await ws.fetchFiles()
  if (sops.value[0]) activeSopId.value = sops.value[0].id
})
</script>

<template>
  <div class="sop-engine anim-fade-up">
    <header class="sop-engine__hero glass-card card-accent-left">
      <div class="sop-engine__hero-copy">
        <p class="sop-engine__eyebrow">SOP 指挥台</p>
        <h2>AI 流程引擎</h2>
        <p>资料转 SOP，再同步到任务看板。</p>
        <div class="sop-engine__chips">
          <span>AI 分析</span>
          <span>结构化流程</span>
          <span>报送模板</span>
        </div>
      </div>

      <div class="sop-engine__hero-panel">
        <div class="sop-engine__stats">
          <article>
            <span>SOP</span>
            <strong>{{ sopStats.total }}</strong>
          </article>
          <article>
            <span>文件</span>
            <strong>{{ sopStats.files }}</strong>
          </article>
          <article>
            <span>已选</span>
            <strong>{{ sopStats.selected }}</strong>
          </article>
          <article>
            <span>步骤</span>
            <strong>{{ sopStats.steps }}</strong>
          </article>
        </div>
        <div class="sop-engine__hero-status">
          <span :class="{ 'is-running': generating }"></span>
          <p>{{ generationHint }}</p>
        </div>
      </div>
    </header>

    <section class="sop-engine__flow glass-card" aria-label="SOP 生成流程">
      <article
        v-for="(step, index) in generationFlowSteps"
        :key="step.key"
        class="sop-engine__flow-step"
        :class="`is-${step.state}`"
        :style="{ '--entry-delay': stepDelay(index) }"
      >
        <span class="sop-engine__flow-index">{{ index + 1 }}</span>
        <div>
          <strong>{{ step.label }}</strong>
          <p>{{ step.meta }}</p>
        </div>
      </article>
    </section>

    <section class="sop-engine__generator glass-card card-accent-top card-accent-info">
        <div class="sop-engine__dropzone" :class="{ 'is-ready': selectedFileIds.length, 'is-generating': generating }">
          <div class="sop-engine__drop-icon">SOP</div>
          <p class="sop-engine__eyebrow">资料接入</p>
          <h3>上传文件生成草案</h3>
          <p>抽取步骤、负责人和输出物。</p>
          <div class="sop-engine__generator-actions">
            <label class="sop-engine__upload-btn">
              上传文件
              <input type="file" multiple hidden @change="handleUploadChange" />
            </label>
            <button class="sop-engine__primary-btn" :disabled="generating || !selectedFileIds.length" @click="generateFromFiles">
              {{ generating ? '分析生成中...' : '生成 SOP 草案' }}
            </button>
          </div>
          <Transition name="sop-feedback">
            <p v-if="uploadFeedback || generateFeedback" class="sop-engine__feedback">
              {{ generateFeedback || uploadFeedback }}
            </p>
          </Transition>
        </div>

        <div class="sop-engine__template-panel">
          <div class="sop-engine__source-head">
            <div>
              <p class="sop-engine__eyebrow">模板调用</p>
              <h3>报送模板</h3>
            </div>
            <span>{{ reportSopTemplates.length }} 套</span>
          </div>
          <div class="sop-engine__template-grid">
            <button
              v-for="(template, index) in reportSopTemplates"
              :key="template.id"
              type="button"
              class="sop-engine__template-card"
              :class="{ active: activeSop?.id === template.id }"
              :style="{ '--entry-delay': stepDelay(index) }"
              @click="applyReportTemplate(template.id)"
            >
              <span>{{ template.tag }}</span>
              <strong>{{ template.name }}</strong>
              <small>{{ template.stepsList.length }} 步 · {{ AREA_LABELS[template.area] || '运营工作' }}</small>
            </button>
          </div>
        </div>

        <div class="sop-engine__source-panel">
          <div class="sop-engine__source-head">
            <div>
              <p class="sop-engine__eyebrow">源文件</p>
              <h3>分析资料</h3>
            </div>
            <span>{{ sopStats.selected }} / {{ sopStats.files }}</span>
          </div>
          <Transition name="sop-feedback">
            <div v-if="selectedFiles.length" class="sop-engine__selected-strip">
              <span v-for="file in selectedFiles.slice(0, 3)" :key="file.id">{{ displayFileName(file) }}</span>
              <span v-if="selectedFiles.length > 3">+{{ selectedFiles.length - 3 }}</span>
            </div>
          </Transition>
          <div class="sop-engine__file-list">
            <label
              v-for="(file, index) in availableFiles"
              :key="file.id"
              class="sop-engine__file-item"
              :class="{ 'is-selected': selectedFileIds.includes(file.id) }"
              :style="{ '--entry-delay': stepDelay(index) }"
            >
              <input type="checkbox" :checked="selectedFileIds.includes(file.id)" @change="toggleFile(file.id)" />
              <div>
                <strong>{{ displayFileName(file) }}</strong>
                <span>{{ fileKindLabel(file) }}</span>
              </div>
            </label>
            <div v-if="!availableFiles.length" class="sop-engine__empty">当前场景还没有可用文件。</div>
          </div>
        </div>
    </section>

    <section class="sop-engine__layout">
        <aside class="sop-engine__list">
          <div class="sop-engine__section-title">
            <p class="sop-engine__eyebrow">Library</p>
            <h3>SOP 库</h3>
          </div>
          <button
            v-for="(sop, index) in sops"
            :key="sop.id"
            class="sop-engine__item"
            :class="{ active: activeSop?.id === sop.id }"
            :style="{ '--entry-delay': stepDelay(index) }"
            @click="selectSop(sop.id)"
          >
            <div class="sop-engine__item-top">
              <strong>{{ sop.name }}</strong>
              <span>{{ sop.status === 'active' ? '生效中' : '草案' }}</span>
            </div>
            <p>{{ sop.summary }}</p>
            <small>{{ AREA_LABELS[sop.area] || '运营工作' }} · {{ sop.stepsList.length }} 个步骤 · {{ sop.updated }}</small>
          </button>
        </aside>

        <main class="sop-engine__detail glass-card card-accent-top card-accent-success">
          <template v-if="activeSop">
            <div class="sop-engine__detail-head">
              <div>
                <p class="sop-engine__eyebrow">{{ activeSop.tag }}</p>
                <h3>{{ activeSop.name }}</h3>
                <p>{{ activeSop.summary }}</p>
                <div class="sop-engine__detail-meta">
                  <span v-for="meta in activeSopMeta" :key="meta">{{ meta }}</span>
                </div>
              </div>
              <button class="sop-engine__primary-btn" :disabled="!activeSop.stepsList.length" @click="importToKanban">导入任务看板</button>
            </div>

            <div v-if="activeSop.sourceFiles?.length" class="sop-engine__sources">
              <span v-for="file in activeSop.sourceFiles" :key="file" class="sop-engine__source-pill">{{ file }}</span>
            </div>

            <div class="sop-engine__steps">
              <article
                v-for="(step, index) in activeSop.stepsList"
                :key="`${activeSop.id}-${step.n}`"
                class="sop-engine__step"
                :style="{ '--entry-delay': stepDelay(index) }"
              >
                <div class="sop-engine__step-num">{{ step.n }}</div>
                <div>
                  <strong>{{ step.text }}</strong>
                  <p>负责人：{{ step.owner }}</p>
                </div>
              </article>
            </div>
          </template>
          <div v-else class="sop-engine__empty">请选择一个 SOP 查看详情。</div>
        </main>
    </section>
  </div>
</template>

<style scoped>
.sop-engine {
  display: flex;
  flex-direction: column;
  gap: 14px;
  --sop-accent: #0f9f6e;
  --sop-accent-strong: #087a52;
  --sop-accent-soft: rgba(14, 203, 129, 0.1);
  --sop-blue: #2563eb;
  --sop-amber: #d97706;
  --sop-border: rgba(15, 23, 42, 0.08);
  --sop-shadow: 0 14px 34px rgba(15, 23, 42, 0.07);
  color: #111827;
}
.sop-engine__hero,
.sop-engine__flow,
.sop-engine__generator,
.sop-engine__item,
.sop-engine__detail {
  border: 1px solid var(--sop-border);
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.055);
  border-radius: 16px;
}
/* glass-card 兼容 */
.sop-engine__hero.glass-card {
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(246, 253, 250, 0.94)),
    radial-gradient(circle at 16% 0%, rgba(14, 203, 129, 0.12), transparent 32%) !important;
  backdrop-filter: blur(12px) saturate(125%) !important;
  -webkit-backdrop-filter: blur(12px) saturate(125%) !important;
}
.sop-engine__flow.glass-card,
.sop-engine__generator.glass-card,
.sop-engine__detail.glass-card {
  background: rgba(255, 255, 255, 0.95) !important;
  backdrop-filter: blur(10px) saturate(120%) !important;
  -webkit-backdrop-filter: blur(10px) saturate(120%) !important;
}
.sop-engine__hero {
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 330px;
  gap: 14px;
  padding: 16px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(246, 253, 250, 0.94)),
    radial-gradient(circle at 16% 0%, rgba(14, 203, 129, 0.12), transparent 32%);
}
.sop-engine__hero h2,
.sop-engine__hero h3,
.sop-engine__generator h3,
.sop-engine__detail h3,
.sop-engine__section-title h3,
.sop-engine__source-head h3 {
  margin: 0;
}
.sop-engine__hero h2 {
  margin-top: 4px;
  font-size: 24px;
  line-height: 1.15;
  letter-spacing: 0;
}
.sop-engine__hero p,
.sop-engine__generator p,
.sop-engine__detail-head p,
.sop-engine__item p,
.sop-engine__step p {
  color: #5e6673;
}
.sop-engine__hero-copy > p:not(.sop-engine__eyebrow) {
  max-width: 680px;
  margin: 7px 0 0;
  font-size: 13px;
  line-height: 1.55;
}
.sop-engine__chips,
.sop-engine__switch,
.sop-engine__generator-actions,
.sop-engine__item-top,
.sop-engine__detail-head,
.sop-engine__detail-meta,
.sop-engine__sources,
.sop-engine__selected-strip {
  display: flex;
  align-items: center;
  gap: 8px;
}
.sop-engine__chips {
  flex-wrap: wrap;
  margin-top: 10px;
}
.sop-engine__chips span,
.sop-engine__source-pill,
.sop-engine__selected-strip span,
.sop-engine__detail-meta span {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  background: var(--sop-accent-soft);
  color: var(--sop-accent-strong);
  font-size: 11px;
  font-weight: 700;
  padding: 5px 9px;
}
.sop-engine__hero-panel {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  padding: 10px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.78);
  border: 1px solid rgba(14, 203, 129, 0.12);
  backdrop-filter: blur(16px);
}
.sop-engine__stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.sop-engine__stats article {
  min-height: 54px;
  padding: 10px;
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.86);
  border: 1px solid rgba(15, 23, 42, 0.06);
}
.sop-engine__stats span,
.sop-engine__source-head span,
.sop-engine__file-item span,
.sop-engine__item small,
.sop-engine__step p {
  font-size: 13px;
}
.sop-engine__stats span,
.sop-engine__source-head span,
.sop-engine__file-item span,
.sop-engine__item small {
  color: #687385;
}
.sop-engine__stats strong {
  display: block;
  margin-top: 5px;
  font-size: 22px;
  line-height: 1;
}
.sop-engine__hero-status {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 36px;
  padding: 8px 10px;
  border-radius: 12px;
  background: rgba(14, 203, 129, 0.08);
  border: 1px solid rgba(14, 203, 129, 0.16);
}
.sop-engine__hero-status span {
  width: 9px;
  height: 9px;
  flex-shrink: 0;
  border-radius: 999px;
  background: var(--sop-accent);
  box-shadow: 0 0 0 5px rgba(14, 203, 129, 0.12);
}
.sop-engine__hero-status span.is-running {
  animation: sopPulse 1.2s ease-in-out infinite;
}
.sop-engine__hero-status p {
  margin: 0;
  color: #234339;
  font-size: 12px;
  font-weight: 700;
}
.sop-engine__switch {
  padding: 4px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.05);
}
.sop-engine__switch button,
.sop-engine__upload-btn,
.sop-engine__primary-btn {
  border: none;
  border-radius: 999px;
  cursor: pointer;
  font-weight: 800;
  transition: transform 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
}
.sop-engine__switch button {
  flex: 1;
  padding: 9px 14px;
  background: transparent;
  color: #5e6673;
}
.sop-engine__switch button.active {
  background: #fff;
  color: var(--sop-accent);
  box-shadow: 0 8px 22px rgba(15, 23, 42, 0.08);
}
.sop-engine__flow {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  padding: 10px;
}
.sop-engine__flow-step {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 62px;
  padding: 10px;
  overflow: hidden;
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  background: #f8fafc;
  opacity: 0;
  transform: translateY(8px);
  animation: sopRise 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  animation-delay: var(--entry-delay, 0ms);
}
.sop-engine__flow-step::after {
  content: "";
  position: absolute;
  inset: auto 12px 0;
  height: 3px;
  border-radius: 999px 999px 0 0;
  background: transparent;
}
.sop-engine__flow-step.is-complete {
  background: linear-gradient(135deg, rgba(14, 203, 129, 0.12), rgba(255, 255, 255, 0.94));
  border-color: rgba(14, 203, 129, 0.24);
}
.sop-engine__flow-step.is-complete::after {
  background: var(--sop-accent);
}
.sop-engine__flow-step.is-active {
  background: linear-gradient(135deg, rgba(37, 99, 235, 0.1), rgba(255, 255, 255, 0.94));
  border-color: rgba(37, 99, 235, 0.22);
}
.sop-engine__flow-step.is-active::after {
  background: var(--sop-blue);
}
.sop-engine__flow-step.is-running {
  background: linear-gradient(135deg, rgba(217, 119, 6, 0.12), rgba(255, 255, 255, 0.95));
  border-color: rgba(217, 119, 6, 0.24);
}
.sop-engine__flow-step.is-running::after {
  background: var(--sop-amber);
  animation: sopProgress 1.2s ease-in-out infinite;
}
.sop-engine__flow-index {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: 10px;
  color: #0f172a;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.08);
  font-size: 13px;
  font-weight: 800;
}
.sop-engine__flow-step strong {
  display: block;
  color: #111827;
  font-size: 14px;
}
.sop-engine__flow-step p {
  margin: 4px 0 0;
  color: #64748b;
  font-size: 12px;
  line-height: 1.45;
}
.sop-engine__generator {
  display: grid;
  grid-template-columns: minmax(240px, 0.74fr) minmax(300px, 1fr) minmax(320px, 1.08fr);
  gap: 12px;
  padding: 14px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(247, 250, 252, 0.94)),
    radial-gradient(circle at bottom left, rgba(14, 203, 129, 0.08), transparent 30%);
}
.sop-engine__dropzone,
.sop-engine__template-panel,
.sop-engine__source-panel {
  min-height: 205px;
  padding: 14px;
  border-radius: 14px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  background: rgba(255, 255, 255, 0.82);
}
.sop-engine__dropzone {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  overflow: hidden;
  border-style: dashed;
  background:
    radial-gradient(circle at 18% 20%, rgba(14, 203, 129, 0.1), transparent 26%),
    rgba(255, 255, 255, 0.8);
}
.sop-engine__dropzone::before {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(115deg, transparent 0%, rgba(14, 203, 129, 0.08) 42%, transparent 72%);
  opacity: 0;
  transform: translateX(-28%);
}
.sop-engine__dropzone.is-ready {
  border-color: rgba(14, 203, 129, 0.3);
}
.sop-engine__dropzone.is-generating::before {
  opacity: 1;
  animation: sopScan 1.5s ease-in-out infinite;
}
.sop-engine__drop-icon {
  width: 46px;
  height: 46px;
  display: grid;
  place-items: center;
  margin-bottom: 12px;
  border-radius: 14px;
  color: var(--sop-accent);
  font-size: 17px;
  font-weight: 900;
  letter-spacing: 0;
  background: linear-gradient(135deg, rgba(14, 203, 129, 0.18), rgba(96, 165, 250, 0.12));
  border: 1px solid rgba(14, 203, 129, 0.18);
}
.sop-engine__eyebrow {
  margin: 0;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0;
  text-transform: uppercase;
  color: var(--sop-accent);
}
.sop-engine__generator-actions {
  flex-wrap: wrap;
  margin-top: 12px;
}
.sop-engine__upload-btn,
.sop-engine__primary-btn {
  min-height: 38px;
  padding: 9px 15px;
}
.sop-engine__upload-btn {
  color: #111827;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.08);
}
.sop-engine__primary-btn {
  color: #fff;
  background: linear-gradient(135deg, #12b981, #087a52);
  box-shadow: 0 12px 24px rgba(14, 203, 129, 0.18);
}
.sop-engine__primary-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
  box-shadow: none;
}
.sop-engine__upload-btn:hover,
.sop-engine__primary-btn:not(:disabled):hover {
  transform: translateY(-1px);
  box-shadow: 0 12px 24px rgba(14, 203, 129, 0.14);
}
.sop-engine__upload-btn:focus-visible,
.sop-engine__primary-btn:focus-visible,
.sop-engine__template-card:focus-visible,
.sop-engine__item:focus-visible {
  outline: 3px solid rgba(14, 203, 129, 0.2);
  outline-offset: 2px;
}
.sop-engine__feedback {
  margin: 12px 0 0;
  width: fit-content;
  max-width: 100%;
  padding: 8px 10px;
  border-radius: 12px;
  background: rgba(14, 203, 129, 0.1);
  border: 1px solid rgba(14, 203, 129, 0.16);
  font-size: 13px;
  font-weight: 700;
  color: var(--sop-accent-strong);
}
.sop-engine__source-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}
.sop-engine__selected-strip {
  flex-wrap: wrap;
  margin: 12px 0;
}
.sop-engine__template-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}
.sop-engine__template-card {
  display: flex;
  min-height: 94px;
  flex-direction: column;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 12px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 12px;
  background:
    radial-gradient(circle at 0% 0%, rgba(14, 203, 129, 0.1), transparent 38%),
    rgba(255, 255, 255, 0.84);
  color: #111827;
  cursor: pointer;
  text-align: left;
  opacity: 0;
  transform: translateY(8px);
  animation: sopRise 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  animation-delay: var(--entry-delay, 0ms);
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}
.sop-engine__template-card:hover,
.sop-engine__template-card.active {
  border-color: rgba(14, 203, 129, 0.36);
  box-shadow: 0 12px 24px rgba(14, 203, 129, 0.1);
  transform: translateY(-1px);
}
.sop-engine__template-card span {
  color: var(--sop-accent);
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0;
}
.sop-engine__template-card strong {
  font-size: 14px;
  line-height: 1.35;
}
.sop-engine__template-card small {
  color: #687385;
  font-size: 12px;
}
.sop-engine__file-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 216px;
  overflow: auto;
  padding-right: 4px;
}
.sop-engine__file-item {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 11px;
  overflow: hidden;
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: rgba(255, 255, 255, 0.9);
  cursor: pointer;
  opacity: 0;
  transform: translateY(8px);
  animation: sopRise 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  animation-delay: var(--entry-delay, 0ms);
  transition: border-color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
}
.sop-engine__file-item::before {
  content: "";
  width: 3px;
  align-self: stretch;
  margin: -11px 0 -11px -12px;
  background: transparent;
}
.sop-engine__file-item input {
  margin-top: 3px;
  accent-color: var(--sop-accent);
}
.sop-engine__file-item:hover {
  transform: translateY(-1px);
  border-color: rgba(15, 159, 110, 0.24);
}
.sop-engine__file-item.is-selected {
  background: rgba(14, 203, 129, 0.12);
  border-color: rgba(14, 203, 129, 0.42);
  box-shadow: inset 3px 0 0 var(--sop-accent), 0 10px 22px rgba(14, 203, 129, 0.1);
}
.sop-engine__file-item.is-selected::before {
  background: var(--sop-accent);
}
.sop-engine__file-item strong,
.sop-engine__item strong,
.sop-engine__step strong {
  color: #111827;
}
.sop-engine__file-item strong {
  display: block;
  max-width: 420px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sop-engine__layout {
  display: grid;
  grid-template-columns: 296px minmax(0, 1fr);
  gap: 12px;
}
.sop-engine__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.sop-engine__section-title {
  padding: 0 4px 4px;
}
.sop-engine__item {
  position: relative;
  padding: 12px;
  overflow: hidden;
  text-align: left;
  cursor: pointer;
  opacity: 0;
  transform: translateY(8px);
  animation: sopRise 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  animation-delay: var(--entry-delay, 0ms);
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
}
.sop-engine__item:hover {
  transform: translateY(-1px);
  border-color: rgba(15, 159, 110, 0.22);
}
.sop-engine__item.active {
  border-color: rgba(15, 159, 110, 0.26);
  background:
    linear-gradient(135deg, rgba(14, 203, 129, 0.1), rgba(255, 255, 255, 0.96));
  box-shadow: inset 3px 0 0 var(--sop-accent), 0 0 0 2px rgba(15, 159, 110, 0.08), 0 18px 36px rgba(15, 23, 42, 0.07);
}
.sop-engine__item-top {
  justify-content: space-between;
}
.sop-engine__item-top span {
  flex-shrink: 0;
  padding: 4px 8px;
  border-radius: 999px;
  background: var(--sop-accent-soft);
  color: var(--sop-accent);
  font-size: 12px;
  font-weight: 800;
}
.sop-engine__detail {
  min-height: 360px;
  padding: 15px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sop-engine__detail-head {
  justify-content: space-between;
  align-items: flex-start;
}
.sop-engine__detail-head > div {
  max-width: 720px;
}
.sop-engine__detail-meta {
  flex-wrap: wrap;
  margin-top: 10px;
}
.sop-engine__sources {
  flex-wrap: wrap;
}
.sop-engine__steps {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.sop-engine__step {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr);
  gap: 12px;
  padding: 12px;
  border-radius: 14px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(247, 250, 252, 0.94));
  border: 1px solid rgba(15, 23, 42, 0.08);
  opacity: 0;
  transform: translateY(8px);
  animation: sopRise 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  animation-delay: var(--entry-delay, 0ms);
}
.sop-engine__step-num {
  width: 32px;
  height: 32px;
  border-radius: 11px;
  display: grid;
  place-items: center;
  background: rgba(15, 159, 110, 0.12);
  color: var(--sop-accent);
  font-size: 14px;
  font-weight: 900;
}
.sop-engine__empty {
  display: grid;
  place-items: center;
  min-height: 180px;
  color: #5e6673;
}
.sop-feedback-enter-active,
.sop-feedback-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.sop-feedback-enter-from,
.sop-feedback-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
@keyframes sopRise {
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@keyframes sopPulse {
  0%,
  100% {
    transform: scale(1);
    box-shadow: 0 0 0 5px rgba(14, 203, 129, 0.12);
  }
  50% {
    transform: scale(1.14);
    box-shadow: 0 0 0 8px rgba(14, 203, 129, 0.08);
  }
}
@keyframes sopScan {
  0% {
    transform: translateX(-45%);
  }
  100% {
    transform: translateX(45%);
  }
}
@keyframes sopProgress {
  0%,
  100% {
    opacity: 0.45;
    transform: scaleX(0.35);
  }
  50% {
    opacity: 1;
    transform: scaleX(1);
  }
}
@media (max-width: 1023px) {
  .sop-engine__hero,
  .sop-engine__generator,
  .sop-engine__layout,
  .sop-engine__flow {
    grid-template-columns: 1fr;
  }
  .sop-engine__flow {
    gap: 8px;
  }
  .sop-engine__flow-step {
    min-height: 62px;
  }
}
@media (max-width: 767px) {
  .sop-engine {
    min-width: 0;
    max-width: 100%;
    gap: 12px;
  }

  .sop-engine__hero,
  .sop-engine__generator,
  .sop-engine__detail,
  .sop-engine__flow {
    padding: 14px;
    border-radius: 16px;
    min-width: 0;
    max-width: 100%;
  }

  .sop-engine__hero h2 {
    font-size: 24px;
  }

  .sop-engine__stats {
    grid-template-columns: 1fr 1fr;
  }

  .sop-engine__template-grid {
    grid-template-columns: 1fr;
  }

  .sop-engine__dropzone,
  .sop-engine__template-panel,
  .sop-engine__source-panel {
    min-width: 0;
    min-height: auto;
    padding: 12px;
  }

  .sop-engine__switch,
  .sop-engine__generator-actions,
  .sop-engine__source-head,
  .sop-engine__selected-strip,
  .sop-engine__item-top {
    align-items: stretch;
    flex-direction: column;
  }

  .sop-engine__switch {
    border-radius: 14px;
  }

  .sop-engine__switch button,
  .sop-engine__upload-btn,
  .sop-engine__primary-btn {
    width: 100%;
    min-height: 44px;
  }

  .sop-engine__file-list {
    max-height: 320px;
    padding-right: 0;
  }

  .sop-engine__file-item {
    min-width: 0;
  }

  .sop-engine__layout {
    min-width: 0;
  }

  .sop-engine__detail-head {
    flex-direction: column;
    gap: 10px;
  }

  .sop-engine__detail-head > div {
    max-width: 100%;
  }

  .sop-engine__detail-meta,
  .sop-engine__sources {
    align-items: flex-start;
  }

  .sop-engine__step {
    grid-template-columns: 30px minmax(0, 1fr);
    padding: 10px;
  }

  .sop-engine__stats strong {
    font-size: 24px;
  }

  .sop-engine__file-item strong {
    max-width: 100%;
    white-space: normal;
    word-break: break-word;
  }
}
@media (prefers-reduced-motion: reduce) {
  .sop-engine__flow-step,
  .sop-engine__template-card,
  .sop-engine__file-item,
  .sop-engine__item,
  .sop-engine__step,
  .sop-engine__hero-status span.is-running,
  .sop-engine__dropzone.is-generating::before,
  .sop-engine__flow-step.is-running::after {
    animation: none;
    opacity: 1;
    transform: none;
  }
  .sop-engine__upload-btn,
  .sop-engine__primary-btn,
  .sop-engine__template-card,
  .sop-engine__file-item,
  .sop-engine__item {
    transition: none;
  }
}
</style>
