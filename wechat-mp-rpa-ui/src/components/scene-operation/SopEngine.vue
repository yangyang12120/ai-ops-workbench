<script setup>
import { computed, onMounted, ref } from 'vue'
import { useWorkspaceStore } from '../../stores/workspace.js'
import { queueKanbanCards } from '../../services/operationTaskSync.js'
import SopKanban from './SopKanban.vue'

const AREA_LABELS = {
  products: '产品管理',
  customers: '客户管理',
  monitoring: '舆情监测',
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

const sops = ref([
  {
    id: 'seed-crisis',
    name: '负面舆情响应 SOP',
    status: 'active',
    updated: '今天',
    area: 'monitoring',
    tag: '危机响应',
    summary: '适用于负面舆情确认、口径输出与后续复盘。',
    sourceFiles: [],
    stepsList: [
      { n: 1, text: '接收舆情预警并确认来源', owner: '舆情值班' },
      { n: 2, text: '15 分钟内完成影响范围判断', owner: '公关主管' },
      { n: 3, text: '同步业务负责人并输出应对建议', owner: '公关负责人' },
      { n: 4, text: '回写任务进度并安排复盘', owner: '项目 owner' },
    ],
  },
])

const activeSop = computed(() => sops.value.find((item) => item.id === activeSopId.value) || sops.value[0] || null)
const availableFiles = computed(() => [...ws.files].sort((a, b) => (b.mtime || 0) - (a.mtime || 0)))
const selectedFiles = computed(() => availableFiles.value.filter((file) => selectedFileIds.value.includes(file.id)))

function toggleFile(id) {
  const next = new Set(selectedFileIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedFileIds.value = [...next]
}

function selectSop(sopId) {
  activeSopId.value = activeSopId.value === sopId ? null : sopId
}

function normalizeGeneratedSop(draft) {
  const steps = Array.isArray(draft?.steps) ? draft.steps : []
  return {
    id: `generated-${Date.now()}`,
    name: draft?.title || '自动生成 SOP',
    status: 'draft',
    updated: '刚刚',
    area: draft?.area || 'operations',
    tag: draft?.tag || '自动生成',
    summary: draft?.summary || '根据上传内容自动整理的 SOP 草案。',
    sourceFiles: Array.isArray(draft?.sourceFiles) ? draft.sourceFiles : [],
    analysisMode: draft?.analysisMode || 'heuristic',
    stepsList: steps.map((step, index) => ({
      n: step?.n || index + 1,
      text: step?.text || `步骤 ${index + 1}`,
      owner: step?.owner || '待分配',
    })),
  }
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
  <div class="sop-engine">
    <div class="sop-engine__header">
      <div>
        <h2>SOP 引擎</h2>
        <p>上传文件后自动分析并生成 SOP 草案，支持一键导入任务看板。</p>
      </div>
      <div class="sop-engine__actions">
        <div class="sop-engine__switch">
          <button :class="{ active: viewMode === 'list' }" @click="viewMode = 'list'">列表</button>
          <button :class="{ active: viewMode === 'kanban' }" @click="viewMode = 'kanban'">看板</button>
        </div>
      </div>
    </div>

    <SopKanban v-if="viewMode === 'kanban'" />

    <template v-else>
      <section class="sop-engine__generator">
        <div class="sop-engine__generator-main">
          <p class="sop-engine__eyebrow">Upload & Generate</p>
          <h3>根据文件自动生成 SOP</h3>
          <p>支持文档、表格、Markdown、TXT、JSON、PDF 等常见格式。上传后会优先提取关键步骤，再生成可继续修改的 SOP 草案。</p>
          <div class="sop-engine__generator-actions">
            <label class="sop-engine__upload-btn">
              上传文件
              <input type="file" multiple hidden @change="handleUploadChange" />
            </label>
            <button class="sop-engine__primary-btn" :disabled="generating || !selectedFileIds.length" @click="generateFromFiles">
              {{ generating ? '生成中...' : '生成 SOP 草案' }}
            </button>
          </div>
          <p v-if="uploadFeedback" class="sop-engine__feedback">{{ uploadFeedback }}</p>
          <p v-if="generateFeedback" class="sop-engine__feedback">{{ generateFeedback }}</p>
        </div>
        <div class="sop-engine__generator-side">
          <p class="sop-engine__eyebrow">Source Files</p>
          <div class="sop-engine__file-list">
            <label v-for="file in availableFiles" :key="file.id" class="sop-engine__file-item">
              <input type="checkbox" :checked="selectedFileIds.includes(file.id)" @change="toggleFile(file.id)" />
              <div>
                <strong>{{ file.name }}</strong>
                <span>{{ file.type || 'file' }}</span>
              </div>
            </label>
            <div v-if="!availableFiles.length" class="sop-engine__empty">当前场景还没有可用文件。</div>
          </div>
        </div>
      </section>

      <section class="sop-engine__layout">
        <aside class="sop-engine__list">
          <button
            v-for="sop in sops"
            :key="sop.id"
            class="sop-engine__item"
            :class="{ active: activeSop?.id === sop.id }"
            @click="selectSop(sop.id)"
          >
            <div class="sop-engine__item-top">
              <strong>{{ sop.name }}</strong>
              <span>{{ sop.status === 'active' ? '生效中' : '草案' }}</span>
            </div>
            <p>{{ sop.summary }}</p>
            <small>{{ sop.stepsList.length }} 个步骤 · {{ sop.updated }}</small>
          </button>
        </aside>

        <main class="sop-engine__detail">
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
                  <p>{{ step.owner }}</p>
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
.sop-engine { display: flex; flex-direction: column; gap: 18px; }
.sop-engine__header, .sop-engine__actions, .sop-engine__switch, .sop-engine__generator-actions, .sop-engine__item-top, .sop-engine__detail-head { display: flex; align-items: center; }
.sop-engine__header, .sop-engine__detail-head { justify-content: space-between; }
.sop-engine__header h2, .sop-engine__generator h3, .sop-engine__detail h3 { margin: 0; }
.sop-engine__header p, .sop-engine__generator p, .sop-engine__detail-head p, .sop-engine__item p, .sop-engine__step p { color: #5e6673; }
.sop-engine__header p, .sop-engine__generator p, .sop-engine__detail-head p { margin: 8px 0 0; }
.sop-engine__switch, .sop-engine__generator-actions, .sop-engine__detail-head, .sop-engine__item-top { gap: 8px; }
.sop-engine__switch button, .sop-engine__upload-btn, .sop-engine__primary-btn { border: none; border-radius: 999px; cursor: pointer; font-weight: 700; }
.sop-engine__switch button { padding: 8px 14px; background: rgba(15,23,42,.05); color: #5e6673; }
.sop-engine__switch button.active { background: #fff; color: #0f9f6e; box-shadow: 0 1px 6px rgba(15,23,42,.08); }
.sop-engine__upload-btn, .sop-engine__primary-btn { padding: 10px 16px; }
.sop-engine__upload-btn { background: #fff; color: #111827; border: 1px solid rgba(15,23,42,.08); }
.sop-engine__primary-btn { background: linear-gradient(135deg, #0f9f6e, #0a7f58); color: #fff; }
.sop-engine__generator, .sop-engine__item, .sop-engine__detail { border: 1px solid rgba(15,23,42,.08); background: rgba(255,255,255,.96); box-shadow: 0 18px 40px rgba(15,23,42,.06); border-radius: 22px; }
.sop-engine__generator { padding: 22px; display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(280px, .8fr); gap: 18px; background: radial-gradient(circle at top right, rgba(15,159,110,.14), transparent 36%), linear-gradient(135deg, rgba(255,255,255,.98), rgba(240,251,247,.92)); }
.sop-engine__eyebrow { margin: 0; font-size: 11px; font-weight: 800; letter-spacing: .18em; text-transform: uppercase; color: #0f9f6e; }
.sop-engine__feedback { font-size: 12px; margin-top: 10px; }
.sop-engine__file-list { display: flex; flex-direction: column; gap: 10px; max-height: 240px; overflow: auto; }
.sop-engine__file-item { display: flex; gap: 10px; padding: 12px 14px; border-radius: 16px; border: 1px solid rgba(15,23,42,.08); background: rgba(255,255,255,.9); cursor: pointer; }
.sop-engine__file-item strong, .sop-engine__step strong, .sop-engine__item strong { color: #111827; }
.sop-engine__file-item span, .sop-engine__item small, .sop-engine__step p { font-size: 12px; }
.sop-engine__layout { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 18px; }
.sop-engine__list { display: flex; flex-direction: column; gap: 10px; }
.sop-engine__item { padding: 14px 16px; text-align: left; cursor: pointer; }
.sop-engine__item.active { border-color: rgba(15,159,110,.24); box-shadow: 0 0 0 2px rgba(15,159,110,.08); }
.sop-engine__item-top span { font-size: 11px; font-weight: 700; color: #0f9f6e; }
.sop-engine__detail { padding: 24px; display: flex; flex-direction: column; gap: 18px; }
.sop-engine__sources { display: flex; flex-wrap: wrap; gap: 8px; }
.sop-engine__source-pill { display: inline-flex; align-items: center; padding: 8px 12px; border-radius: 999px; background: rgba(15,159,110,.1); color: #0f9f6e; font-size: 11px; font-weight: 700; }
.sop-engine__steps { display: flex; flex-direction: column; gap: 10px; }
.sop-engine__step { display: flex; gap: 14px; padding: 14px 16px; border-radius: 18px; background: rgba(255,255,255,.94); border: 1px solid rgba(15,23,42,.08); }
.sop-engine__step-num { width: 30px; height: 30px; border-radius: 10px; display: grid; place-items: center; background: rgba(15,159,110,.1); color: #0f9f6e; font-size: 12px; font-weight: 800; }
.sop-engine__empty { display: grid; place-items: center; min-height: 180px; color: #5e6673; }
@media (max-width: 1100px) { .sop-engine__generator, .sop-engine__layout { grid-template-columns: 1fr; } }
</style>
