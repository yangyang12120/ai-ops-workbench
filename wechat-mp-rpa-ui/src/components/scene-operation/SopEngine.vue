<script setup>
import { computed, onMounted, ref } from 'vue'
import { useWorkspaceStore } from '../../stores/workspace.js'
import { queueKanbanCards } from '../../services/operationTaskSync.js'
import SopKanban from './SopKanban.vue'

const AREA_LABELS = {
  products: '产品管理',
  customers: '客户管理',
  monitoring: '监测管理',
  operations: '运营工作',
  crisis: '危机响应',
}

const ws = useWorkspaceStore()
const viewMode = ref('list')
const generating = ref(false)
const uploadFeedback = ref('')
const generateFeedback = ref('')
const selectedFileIds = ref([])
const activeSopId = ref(null)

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
const sopStats = computed(() => ({
  total: sops.value.length,
  files: availableFiles.value.length,
  selected: selectedFiles.value.length,
  steps: activeSop.value?.stepsList?.length || 0,
}))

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
  generateFeedback.value = '已导入任务看板，可继续分配负责人和优先级'
  ws.setPage('kanban')
}

onMounted(async () => {
  await ws.fetchFiles()
  if (sops.value[0]) activeSopId.value = sops.value[0].id
})
</script>

<template>
  <div class="sop-engine anim-fade-up">
    <header class="sop-engine__hero glass-card hover-lift card-accent-left card-gradient-overlay">
      <div class="sop-engine__hero-copy">
        <p class="sop-engine__eyebrow">AI Workflow Engine</p>
        <h2>AI 流程引擎</h2>
        <p>把上传文档、飞书资料和工作经验转成 SOP，再一键拆成任务看板。</p>
        <div class="sop-engine__chips">
          <span>AI 分析</span>
          <span>结构化流程</span>
          <span>任务闭环</span>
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
        <div class="sop-engine__switch">
          <button :class="{ active: viewMode === 'list' }" @click="viewMode = 'list'">生成工作台</button>
          <button :class="{ active: viewMode === 'kanban' }" @click="viewMode = 'kanban'">任务看板</button>
        </div>
      </div>
    </header>

    <SopKanban v-if="viewMode === 'kanban'" />

    <template v-else>
      <section class="sop-engine__generator glass-card hover-lift card-accent-top card-accent-info">
        <div class="sop-engine__dropzone">
          <div class="sop-engine__drop-icon">SOP</div>
          <p class="sop-engine__eyebrow">Upload & Analyze</p>
          <h3>上传文件，自动生成流程草案</h3>
          <p>支持文档、表格、Markdown、TXT、JSON、PDF。系统会先清洗文件名和文本，再抽取步骤、责任人、输出物。</p>
          <div class="sop-engine__generator-actions">
            <label class="sop-engine__upload-btn">
              上传文件
              <input type="file" multiple hidden @change="handleUploadChange" />
            </label>
            <button class="sop-engine__primary-btn" :disabled="generating || !selectedFileIds.length" @click="generateFromFiles">
              {{ generating ? '分析生成中...' : '生成 SOP 草案' }}
            </button>
          </div>
          <p v-if="uploadFeedback" class="sop-engine__feedback">{{ uploadFeedback }}</p>
          <p v-if="generateFeedback" class="sop-engine__feedback">{{ generateFeedback }}</p>
        </div>

        <div class="sop-engine__template-panel">
          <div class="sop-engine__source-head">
            <div>
              <p class="sop-engine__eyebrow">Report Templates</p>
              <h3>报送 / SOP 模板</h3>
            </div>
            <span>{{ reportSopTemplates.length }} 套</span>
          </div>
          <div class="sop-engine__template-grid">
            <button
              v-for="template in reportSopTemplates"
              :key="template.id"
              type="button"
              class="sop-engine__template-card"
              :class="{ active: activeSop?.id === template.id }"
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
              <p class="sop-engine__eyebrow">Source Files</p>
              <h3>选择分析资料</h3>
            </div>
            <span>{{ sopStats.selected }} / {{ sopStats.files }}</span>
          </div>
          <div v-if="selectedFiles.length" class="sop-engine__selected-strip">
            <span v-for="file in selectedFiles.slice(0, 3)" :key="file.id">{{ displayFileName(file) }}</span>
            <span v-if="selectedFiles.length > 3">+{{ selectedFiles.length - 3 }}</span>
          </div>
          <div class="sop-engine__file-list">
            <label v-for="file in availableFiles" :key="file.id" class="sop-engine__file-item">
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
            <h3>SOP 草案库</h3>
          </div>
          <button
            v-for="sop in sops"
            :key="sop.id"
            class="sop-engine__item hover-lift"
            :class="{ active: activeSop?.id === sop.id }"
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

        <main class="sop-engine__detail glass-card hover-lift card-accent-top card-accent-success">
          <template v-if="activeSop">
            <div class="sop-engine__detail-head">
              <div>
                <p class="sop-engine__eyebrow">{{ activeSop.tag }}</p>
                <h3>{{ activeSop.name }}</h3>
                <p>{{ activeSop.summary }}</p>
              </div>
              <button class="sop-engine__primary-btn" :disabled="!activeSop.stepsList.length" @click="importToKanban">导入任务看板</button>
            </div>

            <div v-if="activeSop.sourceFiles?.length" class="sop-engine__sources">
              <span v-for="file in activeSop.sourceFiles" :key="file" class="sop-engine__source-pill">{{ file }}</span>
            </div>

            <div class="sop-engine__steps">
              <article v-for="step in activeSop.stepsList" :key="`${activeSop.id}-${step.n}`" class="sop-engine__step">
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
    </template>
  </div>
</template>

<style scoped>
.sop-engine {
  display: flex;
  flex-direction: column;
  gap: 14px;
  color: #111827;
}
.sop-engine__hero,
.sop-engine__generator,
.sop-engine__item,
.sop-engine__detail {
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.06);
  border-radius: 20px;
}
/* glass-card 兼容 */
.sop-engine__hero.glass-card {
  background:
    radial-gradient(circle at 18% 0%, rgba(14, 203, 129, 0.2), transparent 34%),
    radial-gradient(circle at 94% 24%, rgba(96, 165, 250, 0.16), transparent 28%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(238, 253, 247, 0.92)) !important;
  backdrop-filter: blur(16px) saturate(140%) !important;
  -webkit-backdrop-filter: blur(16px) saturate(140%) !important;
}
.sop-engine__generator.glass-card,
.sop-engine__detail.glass-card {
  background: rgba(255, 255, 255, 0.92) !important;
  backdrop-filter: blur(12px) saturate(130%) !important;
  -webkit-backdrop-filter: blur(12px) saturate(130%) !important;
}
.sop-engine__hero {
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 16px;
  padding: 20px;
  background:
    radial-gradient(circle at 18% 0%, rgba(14, 203, 129, 0.2), transparent 34%),
    radial-gradient(circle at 94% 24%, rgba(96, 165, 250, 0.16), transparent 28%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(238, 253, 247, 0.92));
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
  margin-top: 6px;
  font-size: clamp(24px, 2.6vw, 32px);
  line-height: 1.15;
  letter-spacing: -0.035em;
}
.sop-engine__hero p,
.sop-engine__generator p,
.sop-engine__detail-head p,
.sop-engine__item p,
.sop-engine__step p {
  color: #5e6673;
}
.sop-engine__hero-copy > p:not(.sop-engine__eyebrow) {
  max-width: 620px;
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.65;
}
.sop-engine__chips,
.sop-engine__switch,
.sop-engine__generator-actions,
.sop-engine__item-top,
.sop-engine__detail-head,
.sop-engine__sources,
.sop-engine__selected-strip {
  display: flex;
  align-items: center;
  gap: 8px;
}
.sop-engine__chips {
  flex-wrap: wrap;
  margin-top: 12px;
}
.sop-engine__chips span,
.sop-engine__source-pill,
.sop-engine__selected-strip span {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  background: rgba(14, 203, 129, 0.1);
  color: #087a52;
  font-size: 12px;
  font-weight: 800;
  padding: 7px 11px;
}
.sop-engine__hero-panel {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  padding: 14px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(14, 203, 129, 0.12);
  backdrop-filter: blur(20px);
}
.sop-engine__stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.sop-engine__stats article {
  min-height: 66px;
  padding: 12px;
  border-radius: 14px;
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
  margin-top: 6px;
  font-size: 26px;
  line-height: 1;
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
  color: #0f9f6e;
  box-shadow: 0 8px 22px rgba(15, 23, 42, 0.08);
}
.sop-engine__generator {
  display: grid;
  grid-template-columns: minmax(0, 0.78fr) minmax(280px, 0.86fr) minmax(320px, 1fr);
  gap: 14px;
  padding: 16px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(247, 250, 252, 0.92)),
    radial-gradient(circle at bottom left, rgba(14, 203, 129, 0.12), transparent 30%);
}
.sop-engine__dropzone,
.sop-engine__template-panel,
.sop-engine__source-panel {
  min-height: 230px;
  padding: 18px;
  border-radius: 18px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  background: rgba(255, 255, 255, 0.78);
}
.sop-engine__dropzone {
  display: flex;
  flex-direction: column;
  justify-content: center;
  border-style: dashed;
  background:
    radial-gradient(circle at 18% 20%, rgba(14, 203, 129, 0.14), transparent 26%),
    rgba(255, 255, 255, 0.8);
}
.sop-engine__drop-icon {
  width: 52px;
  height: 52px;
  display: grid;
  place-items: center;
  margin-bottom: 14px;
  border-radius: 16px;
  color: #0f9f6e;
  font-size: 19px;
  font-weight: 900;
  letter-spacing: -0.04em;
  background: linear-gradient(135deg, rgba(14, 203, 129, 0.18), rgba(96, 165, 250, 0.12));
  border: 1px solid rgba(14, 203, 129, 0.18);
}
.sop-engine__eyebrow {
  margin: 0;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #0f9f6e;
}
.sop-engine__generator-actions {
  flex-wrap: wrap;
  margin-top: 14px;
}
.sop-engine__upload-btn,
.sop-engine__primary-btn {
  padding: 11px 18px;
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
}
.sop-engine__feedback {
  margin: 12px 0 0;
  font-size: 13px;
  font-weight: 700;
  color: #087a52;
}
.sop-engine__source-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}
.sop-engine__selected-strip {
  flex-wrap: wrap;
  margin: 14px 0;
}
.sop-engine__template-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
}
.sop-engine__template-card {
  display: flex;
  min-height: 116px;
  flex-direction: column;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 13px 14px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 18px;
  background:
    radial-gradient(circle at 0% 0%, rgba(14, 203, 129, 0.13), transparent 38%),
    rgba(255, 255, 255, 0.84);
  color: #111827;
  cursor: pointer;
  text-align: left;
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}
.sop-engine__template-card:hover,
.sop-engine__template-card.active {
  border-color: rgba(14, 203, 129, 0.36);
  box-shadow: 0 12px 24px rgba(14, 203, 129, 0.1);
  transform: translateY(-1px);
}
.sop-engine__template-card span {
  color: #0f9f6e;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.08em;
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
  gap: 10px;
  max-height: 236px;
  overflow: auto;
  padding-right: 4px;
}
.sop-engine__file-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 18px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: rgba(255, 255, 255, 0.9);
  cursor: pointer;
}
.sop-engine__file-item input {
  margin-top: 3px;
  accent-color: #0f9f6e;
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
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 14px;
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
  padding: 16px;
  text-align: left;
  cursor: pointer;
}
.sop-engine__item.active {
  border-color: rgba(15, 159, 110, 0.26);
  box-shadow: 0 0 0 2px rgba(15, 159, 110, 0.08), 0 18px 36px rgba(15, 23, 42, 0.07);
}
.sop-engine__item-top {
  justify-content: space-between;
}
.sop-engine__item-top span {
  flex-shrink: 0;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(14, 203, 129, 0.1);
  color: #0f9f6e;
  font-size: 12px;
  font-weight: 800;
}
.sop-engine__detail {
  min-height: 360px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sop-engine__detail-head {
  justify-content: space-between;
  align-items: flex-start;
}
.sop-engine__detail-head > div {
  max-width: 720px;
}
.sop-engine__sources {
  flex-wrap: wrap;
}
.sop-engine__steps {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sop-engine__step {
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr);
  gap: 14px;
  padding: 16px;
  border-radius: 20px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(247, 250, 252, 0.94));
  border: 1px solid rgba(15, 23, 42, 0.08);
}
.sop-engine__step-num {
  width: 36px;
  height: 36px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  background: rgba(15, 159, 110, 0.12);
  color: #0f9f6e;
  font-size: 14px;
  font-weight: 900;
}
.sop-engine__empty {
  display: grid;
  place-items: center;
  min-height: 180px;
  color: #5e6673;
}
@media (max-width: 1023px) {
  .sop-engine__hero,
  .sop-engine__generator,
  .sop-engine__layout {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 767px) {
  .sop-engine__hero,
  .sop-engine__generator,
  .sop-engine__detail {
    padding: 14px;
    border-radius: 16px;
  }
  .sop-engine__stats {
    grid-template-columns: 1fr 1fr;
  }
  .sop-engine__template-grid {
    grid-template-columns: 1fr;
  }
  .sop-engine__detail-head {
    flex-direction: column;
  }
  .sop-engine__stats strong {
    font-size: 24px;
  }
  .sop-engine__file-item strong {
    max-width: 100%;
  }
}
</style>
