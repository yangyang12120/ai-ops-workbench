<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import PR_MOCK_DATA from '../../data/chameleon-pr-mock-data.json'
import { drainKanbanCardQueue, loadKanbanCards, loadOperationTaskSync, OPERATION_TASK_SYNC_EVENT, saveKanbanCards } from '../../services/operationTaskSync.js'

const COLUMNS = [
  { key: 'todo', label: '待处理', color: '#74808f' },
  { key: 'doing', label: '进行中', color: '#f59e0b' },
  { key: 'review', label: '待复核', color: '#2563eb' },
  { key: 'done', label: '已完成', color: '#059669' },
]

const PRIORITY_META = {
  urgent: { label: '紧急', color: '#dc2626', weight: 4 },
  high: { label: '高优', color: '#d97706', weight: 3 },
  mid: { label: '处理中', color: '#2563eb', weight: 2 },
  low: { label: '常规', color: '#64748b', weight: 1 },
}

const AREA_META = {
  products: '产品管理',
  customers: '客户管理',
  monitoring: '舆情监测',
  operations: '运营工作',
  crisis: '危机响应',
  ai: 'AI 系统',
  sop: 'SOP 导入',
  manual: '手动任务',
}

const SOURCE_META = {
  business: '业务同步',
  crisis: '危机雷达',
  ai: 'AI 推送',
  sop: 'SOP 生成',
  manual: '手动创建',
}

const BOARD_SOPS = [
  { id: 'crisis', name: '危机事件响应 SOP', area: 'crisis', tag: '危机处置', steps: ['核实事件事实与传播节点', '同步公关、法务和业务负责人', '输出首版对外口径与节奏安排', '跟踪舆情走势并回写处理进度'] },
  { id: 'monitoring', name: '舆情巡检 SOP', area: 'monitoring', tag: '日常巡检', steps: ['检查品牌词与热点词波动', '确认负面来源与扩散范围', '更新风险摘要并同步任务看板'] },
]

const DEFAULT_CARDS = [
  { id: 1, externalId: 'seed-risk', col: 'todo', title: '检查今日重点舆情与续费风险', owner: '值班同事', priority: 'high', tag: '日常巡检', sop: '基础巡检', desc: '优先确认舆情波动、试用到期客户和运营阻塞项。', source: 'business', area: 'monitoring', areaLabel: AREA_META.monitoring },
  { id: 2, externalId: 'seed-ai', col: 'doing', title: '整理 AI 今日新增任务摘要', owner: 'AI 系统', priority: 'mid', tag: 'AI 提醒', sop: 'AI 协同', desc: '业务表单、提醒与危机预警会自动汇总到同一块任务看板。', source: 'ai', area: 'ai', areaLabel: AREA_META.ai },
]

let cardIdSeq = 1000
const cards = ref([])
const businessPayload = ref(loadOperationTaskSync())
const expandedCardId = ref(null)
const dragCardId = ref(null)
const dragOverCol = ref(null)
const filterArea = ref('all')
const filterPriority = ref('all')
const latestSyncAt = ref('')
const showImportPanel = ref(false)
const importSopId = ref('')
const addingCol = ref('')
const viewMode = ref('board')

const newCard = reactive({ title: '', owner: '待分配', priority: 'mid', area: 'operations', tag: '手动任务' })
const VIEW_MODES = [
  { key: 'board', label: '看板' },
  { key: 'calendar', label: '日历' },
  { key: 'table', label: '表格' },
]

const stats = computed(() => {
  const counts = Object.fromEntries(COLUMNS.map((item) => [item.key, 0]))
  cards.value.forEach((card) => { counts[card.col] = (counts[card.col] || 0) + 1 })
  const total = cards.value.length
  return { total, counts, donePercent: total ? Math.round((counts.done / total) * 100) : 0 }
})

const pendingCards = computed(() => cards.value.filter((card) => card.col !== 'done'))
const filteredCards = computed(() => cards.value.filter((card) => (filterArea.value === 'all' || card.area === filterArea.value) && (filterPriority.value === 'all' || card.priority === filterPriority.value)))
const areaSummary = computed(() => Object.entries(AREA_META).filter(([key]) => !['manual', 'sop'].includes(key)).map(([key, label]) => ({ key, label, count: pendingCards.value.filter((card) => card.area === key).length })))
const calendarDays = computed(() => {
  const today = new Date()
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today)
    date.setDate(today.getDate() + index)
    return {
      key: date.toISOString().slice(0, 10),
      day: date.toLocaleDateString('zh-CN', { weekday: 'short' }),
      date: date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' }),
      isToday: index === 0,
    }
  })
})
const sortedTableCards = computed(() => [...filteredCards.value].sort((a, b) => {
  const priorityDelta = (PRIORITY_META[b.priority]?.weight || 0) - (PRIORITY_META[a.priority]?.weight || 0)
  if (priorityDelta) return priorityDelta
  return String(a.title).localeCompare(String(b.title), 'zh-CN')
}))

const boardAnalysis = computed(() => {
  const snapshot = businessPayload.value?.snapshot || {}
  const areaScores = {}
  pendingCards.value.forEach((card) => {
    const weight = PRIORITY_META[card.priority]?.weight || 1
    areaScores[card.area] = (areaScores[card.area] || 0) + weight
  })
  ;(businessPayload.value?.priorityRanking || []).forEach((item) => {
    areaScores[item.key] = (areaScores[item.key] || 0) + Number(item.score || 0)
  })
  const ranking = Object.entries(areaScores)
    .map(([key, score]) => ({ key, label: AREA_META[key] || key, score, reason: (businessPayload.value?.priorityRanking || []).find((item) => item.key === key)?.reason || `当前有 ${pendingCards.value.filter((card) => card.area === key).length} 项待处理任务。` }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)

  const dataGaps = [
    snapshot.products?.missingPrice ? `还有 ${snapshot.products.missingPrice} 个产品未补齐价格。` : '',
    snapshot.products?.missingFunctions ? `还有 ${snapshot.products.missingFunctions} 个产品缺少核心功能描述。` : '',
    snapshot.customers?.followUpPending ? `${snapshot.customers.followUpPending} 个客户缺少最新跟进结果。` : '',
    snapshot.operations?.blockerCount ? `${snapshot.operations.blockerCount} 位运营同事存在阻塞项。` : '',
    snapshot.monitoring && !snapshot.monitoring.scheduleCount ? '本周舆情排班尚未配置。' : '',
  ].filter(Boolean)

  const automationIdeas = [
    snapshot.customers?.trialEndingSoon ? '为试用即将到期客户增加自动提醒与跟进模板。' : '',
    snapshot.products?.missingPrice ? '把产品价格缺口自动转成“待完善报价”任务。' : '',
    snapshot.operations?.blockerCount ? '对运营阻塞项做每日回写，避免任务长期停留。' : '',
    snapshot.monitoring?.latestSummary ? '将本周舆情排班摘要同步到看板顶部作战简报。' : '',
  ].filter(Boolean)

  const nextActions = [...pendingCards.value]
    .sort((a, b) => (PRIORITY_META[b.priority]?.weight || 0) - (PRIORITY_META[a.priority]?.weight || 0))
    .slice(0, 4)

  return {
    headline: ranking[0] ? `优先推进 ${ranking[0].label}` : '当前任务压力平稳',
    summary: businessPayload.value?.summaryText || (ranking[0] ? ranking[0].reason : '当前没有待处理任务，可以继续完善业务资料与 SOP。'),
    ranking,
    nextActions,
    dataGaps,
    automationIdeas,
    highlights: businessPayload.value?.highlights || [],
  }
})

function colFilteredCards(col) { return filteredCards.value.filter((card) => card.col === col) }
function calendarCardsForDay(dayIndex) {
  const active = sortedTableCards.value.filter((card) => card.col !== 'done')
  return active.filter((_, index) => index % calendarDays.value.length === dayIndex).slice(0, 6)
}
function nextCardId() { cardIdSeq += 1; return cardIdSeq }
function normalizePriority(priority) { return priority === 'critical' ? 'urgent' : priority === 'medium' ? 'mid' : (PRIORITY_META[priority] ? priority : 'mid') }
function normalizeCard(card, fallback = {}) {
  const area = AREA_META[card.area] ? card.area : (card.source === 'crisis' ? 'crisis' : card.source === 'ai' ? 'ai' : card.source === 'sop' ? 'sop' : 'operations')
  return {
    id: Number(card.id) || nextCardId(),
    externalId: card.externalId || fallback.externalId || '',
    col: COLUMNS.some((item) => item.key === card.col) ? card.col : 'todo',
    title: String(card.title || '').trim() || '待确认任务',
    owner: String(card.owner || fallback.owner || '待分配').trim() || '待分配',
    priority: normalizePriority(card.priority || fallback.priority || 'mid'),
    tag: String(card.tag || fallback.tag || AREA_META[area]).trim() || AREA_META[area],
    sop: String(card.sop || fallback.sop || '统一任务').trim() || '统一任务',
    desc: String(card.desc || card.description || fallback.desc || '').trim(),
    source: card.source || fallback.source || 'manual',
    area,
    areaLabel: String(card.areaLabel || fallback.areaLabel || AREA_META[area]).trim() || AREA_META[area],
  }
}

function hydrateCards(seed) {
  cards.value = seed.map((item) => normalizeCard(item))
  cardIdSeq = Math.max(1000, ...cards.value.map((item) => Number(item.id) || 0))
}

function upsertSyncedCards(nextCards) {
  nextCards.filter((card) => card?.title).map((card) => normalizeCard(card)).forEach((incoming) => {
    if (incoming.externalId) {
      const index = cards.value.findIndex((card) => card.externalId === incoming.externalId)
      if (index >= 0) {
        cards.value[index] = { ...cards.value[index], ...incoming, id: cards.value[index].id, col: cards.value[index].col }
        return
      }
    }
    cards.value.unshift({ ...incoming, id: nextCardId() })
  })
}

function buildCrisisCards() {
  const crisisItems = Array.isArray(PR_MOCK_DATA?.crisisRadar?.items) ? PR_MOCK_DATA.crisisRadar.items : []
  const alertItems = Array.isArray(PR_MOCK_DATA?.alertStream?.items) ? PR_MOCK_DATA.alertStream.items : []
  return [
    ...crisisItems.filter((item) => ['RED', 'ORANGE'].includes(item.crisisLevel)).map((item) => ({ externalId: `crisis-${item.id}`, source: 'crisis', area: 'crisis', areaLabel: AREA_META.crisis, title: item.title, owner: item.assignedTo || '舆情值班', priority: item.crisisLevel === 'RED' ? 'urgent' : 'high', tag: '危机预警', sop: '危机响应', desc: item.suggestedAction || item.summary || '', col: 'todo' })),
    ...alertItems.filter((item) => item.actionRequired).map((item) => ({ externalId: `alert-${item.id}`, source: 'crisis', area: 'crisis', areaLabel: AREA_META.crisis, title: item.message, owner: '舆情值班', priority: item.level === 'CRITICAL' ? 'urgent' : 'high', tag: item.source || '实时预警', sop: '危机雷达', desc: '请尽快确认预警来源并回写处理进度。', col: 'todo' })),
  ]
}

function applyBusinessSync(payload) {
  businessPayload.value = payload || null
  if (payload?.updatedAt) latestSyncAt.value = payload.updatedAt
  if (payload?.tasks?.length) upsertSyncedCards(payload.tasks)
}

function addCardsToBoard(nextCards, source = 'ai') {
  nextCards.filter((card) => card?.title).forEach((card) => cards.value.unshift(normalizeCard({ ...card, id: nextCardId(), source, area: source === 'crisis' ? 'crisis' : card.area || source === 'ai' ? 'ai' : 'operations', areaLabel: card.areaLabel || AREA_META[source === 'crisis' ? 'crisis' : card.area || 'ai'] })))
}

function acceptAiCards(nextCards) { addCardsToBoard(nextCards, 'ai') }
defineExpose({ acceptAiCards })

function sourceLabel(source) { return SOURCE_META[source] || '任务' }
function formatSyncTime(value) { if (!value) return '未同步'; const date = new Date(value); return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }
function changePriority(card, priority) { card.priority = normalizePriority(priority) }
function changeOwner(card, owner) { card.owner = owner }
function deleteCard(id) { cards.value = cards.value.filter((card) => card.id !== id) }
function toggleExpand(id) { expandedCardId.value = expandedCardId.value === id ? null : id }
function onDragStart(card, event) { dragCardId.value = card.id; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(card.id)) }
function onDragEnd() { dragCardId.value = null; dragOverCol.value = null }
function onDragOver(col, event) { event.preventDefault(); dragOverCol.value = col }
function onDrop(col) { const card = cards.value.find((item) => item.id === dragCardId.value); if (card) card.col = col; onDragEnd() }

function startAdd(col) { addingCol.value = col; Object.assign(newCard, { title: '', owner: '待分配', priority: 'mid', area: 'operations', tag: '手动任务' }) }
function confirmAdd() { if (!newCard.title.trim()) return cancelAdd(); cards.value.unshift(normalizeCard({ id: nextCardId(), externalId: `manual-${Date.now()}`, col: addingCol.value || 'todo', title: newCard.title.trim(), owner: newCard.owner, priority: newCard.priority, area: newCard.area, areaLabel: AREA_META[newCard.area], tag: newCard.tag, sop: '手动创建', source: 'manual' })); cancelAdd() }
function cancelAdd() { addingCol.value = '' }
function openImport() { showImportPanel.value = true; importSopId.value = '' }
function closeImport() { showImportPanel.value = false; importSopId.value = '' }
function confirmImport() {
  const sop = BOARD_SOPS.find((item) => item.id === importSopId.value)
  if (!sop) return
  sop.steps.forEach((step, index) => cards.value.unshift(normalizeCard({ id: nextCardId(), externalId: `sop-${sop.id}-${index + 1}`, col: 'todo', title: step, owner: index === 0 ? '负责人' : '协作同学', priority: index === 0 ? 'high' : 'mid', area: sop.area, areaLabel: AREA_META[sop.area], tag: sop.tag, sop: sop.name, desc: '由 SOP 模板导入，可继续补充说明与负责人。', source: 'sop' })))
  closeImport()
}

function onKanbanPush(event) {
  const incoming = event.detail?.cards || []
  if (!incoming.length) return
  addCardsToBoard(incoming, event.detail?.meta?.source || 'ai')
  drainKanbanCardQueue()
}

function onOperationTaskSync(event) {
  applyBusinessSync(event.detail)
}

watch(cards, (value) => saveKanbanCards(value), { deep: true })

onMounted(() => {
  const persisted = loadKanbanCards([])
  hydrateCards(persisted.length ? persisted : DEFAULT_CARDS)
  applyBusinessSync(loadOperationTaskSync())
  upsertSyncedCards(buildCrisisCards())
  const queued = drainKanbanCardQueue()
  if (queued.length) addCardsToBoard(queued, 'ai')
  window.addEventListener('kanban-push', onKanbanPush)
  window.addEventListener(OPERATION_TASK_SYNC_EVENT, onOperationTaskSync)
})

onBeforeUnmount(() => {
  window.removeEventListener('kanban-push', onKanbanPush)
  window.removeEventListener(OPERATION_TASK_SYNC_EVENT, onOperationTaskSync)
})
</script>

<template>
  <div class="sk anim-fade-up">
    <div class="sk__header">
      <div>
        <h2>统一任务看板</h2>
        <p>{{ stats.total }} 项任务，完成 {{ stats.donePercent }}%</p>
      </div>
      <div class="sk__actions">
        <button class="sk__btn sk__btn--light" @click="openImport">导入 SOP</button>
        <button class="sk__btn" @click="startAdd('todo')">新建任务</button>
      </div>
    </div>

    <section class="sk__analysis glass-card hover-lift card-accent-top card-accent-success">
      <div>
        <p class="sk__eyebrow">AI Priority Analysis</p>
        <h3>{{ boardAnalysis.headline }}</h3>
        <p>{{ boardAnalysis.summary }}</p>
      </div>
      <div class="sk__meta">
        <span>最近同步 {{ formatSyncTime(latestSyncAt) }}</span>
        <span>AI {{ areaSummary.find((item) => item.key === 'ai')?.count || 0 }}</span>
        <span>危机 {{ areaSummary.find((item) => item.key === 'crisis')?.count || 0 }}</span>
      </div>
      <div class="sk__analysis-grid">
        <article class="sk__panel glass-inset glass-inset-hover">
          <h4>版块优先级</h4>
          <button v-for="item in boardAnalysis.ranking" :key="item.key" class="sk__rank" @click="filterArea = item.key">
            <strong>P{{ boardAnalysis.ranking.indexOf(item) + 1 }} {{ item.label }}</strong>
            <span>{{ item.reason }}</span>
          </button>
        </article>
        <article class="sk__panel glass-inset glass-inset-hover">
          <h4>下一步建议</h4>
          <div v-for="card in boardAnalysis.nextActions" :key="card.id" class="sk__note">
            <strong>{{ card.title }}</strong>
            <span>{{ card.areaLabel }} · {{ card.owner }}</span>
          </div>
        </article>
        <article class="sk__panel glass-inset glass-inset-hover">
          <h4>数据缺口</h4>
          <div v-for="item in boardAnalysis.dataGaps" :key="item" class="sk__note">{{ item }}</div>
          <div v-if="!boardAnalysis.dataGaps.length" class="sk__note">当前业务数据较完整。</div>
        </article>
        <article class="sk__panel glass-inset glass-inset-hover">
          <h4>强化能力</h4>
          <div v-for="item in [...boardAnalysis.automationIdeas, ...boardAnalysis.highlights]" :key="item" class="sk__note">{{ item }}</div>
          <div v-if="![...boardAnalysis.automationIdeas, ...boardAnalysis.highlights].length" class="sk__note">后续可继续接入更多自动提醒。</div>
        </article>
      </div>
    </section>

    <div class="sk__filters">
      <div class="sk__chips">
        <button class="sk__chip" :class="{ active: filterArea === 'all' }" @click="filterArea = 'all'">全部</button>
        <button v-for="item in areaSummary" :key="item.key" class="sk__chip" :class="{ active: filterArea === item.key }" @click="filterArea = item.key">{{ item.label }} {{ item.count }}</button>
      </div>
      <div class="sk__chips">
        <button class="sk__chip" :class="{ active: filterPriority === 'all' }" @click="filterPriority = 'all'">全部优先级</button>
        <button v-for="(meta, key) in PRIORITY_META" :key="key" class="sk__chip" :class="{ active: filterPriority === key }" @click="filterPriority = key">{{ meta.label }}</button>
      </div>
    </div>

    <div class="sk__view-tabs glass-inset">
      <button
        v-for="mode in VIEW_MODES"
        :key="mode.key"
        :class="{ active: viewMode === mode.key }"
        @click="viewMode = mode.key"
      >
        {{ mode.label }}
      </button>
    </div>

    <div v-if="viewMode === 'board'" class="sk__board">
      <section
        v-for="column in COLUMNS"
        :key="column.key"
        class="sk__col glass-card"
        :class="{ 'drag-over': dragOverCol === column.key }"
        :style="{ '--col-color': column.color }"
        @dragover="onDragOver(column.key, $event)"
        @drop="onDrop(column.key)"
      >
        <div class="sk__col-head">
          <strong :style="{ color: column.color }">{{ column.label }}</strong>
          <span class="sk__col-count">{{ colFilteredCards(column.key).length }}</span>
          <button class="sk__col-add" @click="startAdd(column.key)">+</button>
        </div>

        <div
          v-for="card in colFilteredCards(column.key)"
          :key="card.id"
          class="sk__card hover-lift"
          :class="{ dragging: dragCardId === card.id }"
          draggable="true"
          @dragstart="onDragStart(card, $event)"
          @dragend="onDragEnd"
          @click="toggleExpand(card.id)"
        >
          <div class="sk__card-top">
            <span
              class="sk__badge sk__badge--priority"
              :style="{ color: PRIORITY_META[card.priority]?.color }"
            >{{ PRIORITY_META[card.priority]?.label || card.priority }}</span>
            <span class="sk__badge">{{ card.areaLabel }}</span>
            <span class="sk__badge">{{ sourceLabel(card.source) }}</span>
            <button class="sk__delete" @click.stop="deleteCard(card.id)">×</button>
          </div>
          <h4>{{ card.title }}</h4>
          <p>{{ card.owner }}</p>
          <div v-if="expandedCardId === card.id" class="sk__expand" @click.stop>
            <div v-if="card.desc" class="sk__note">{{ card.desc }}</div>
            <select class="sk__input" :value="card.priority" @change="changePriority(card, $event.target.value)">
              <option v-for="(meta, key) in PRIORITY_META" :key="key" :value="key">{{ meta.label }}</option>
            </select>
            <input class="sk__input" :value="card.owner" @input="changeOwner(card, $event.target.value)" />
          </div>
        </div>

        <div v-if="addingCol === column.key" class="sk__card sk__form glass-inset glass-inset--brand">
          <input v-model="newCard.title" class="sk__input" placeholder="任务标题" />
          <input v-model="newCard.owner" class="sk__input" placeholder="负责人" />
          <div class="sk__inline">
            <select v-model="newCard.priority" class="sk__input">
              <option v-for="(meta, key) in PRIORITY_META" :key="key" :value="key">{{ meta.label }}</option>
            </select>
            <select v-model="newCard.area" class="sk__input">
              <option v-for="(label, key) in AREA_META" :key="key" :value="key" v-show="!['manual','sop'].includes(key)">{{ label }}</option>
            </select>
          </div>
          <div class="sk__inline">
            <button class="sk__btn" @click="confirmAdd">保存</button>
            <button class="sk__btn sk__btn--light" @click="cancelAdd">取消</button>
          </div>
        </div>
      </section>
    </div>

    <div v-else-if="viewMode === 'calendar'" class="sk__calendar glass-card">
      <section
        v-for="(day, dayIndex) in calendarDays"
        :key="day.key"
        class="sk__day"
        :class="{ 'sk__day--today': day.isToday }"
      >
        <div class="sk__day-head">
          <strong>{{ day.day }}</strong>
          <span>{{ day.date }}</span>
        </div>
        <button
          v-for="card in calendarCardsForDay(dayIndex)"
          :key="card.id"
          class="sk__calendar-card"
          :style="{ '--priority-color': PRIORITY_META[card.priority]?.color || '#64748b' }"
          @click="expandedCardId = card.id; viewMode = 'board'"
        >
          <span>{{ PRIORITY_META[card.priority]?.label || card.priority }}</span>
          <strong>{{ card.title }}</strong>
          <small>{{ card.areaLabel }} · {{ card.owner }}</small>
        </button>
        <p v-if="!calendarCardsForDay(dayIndex).length" class="sk__day-empty">暂无任务</p>
      </section>
    </div>

    <div v-else class="sk__table glass-card">
      <div class="sk__table-head">
        <span>优先级</span>
        <span>任务</span>
        <span>版块</span>
        <span>负责人</span>
        <span>状态</span>
        <span>操作</span>
      </div>
      <div v-for="card in sortedTableCards" :key="card.id" class="sk__table-row">
        <span class="sk__table-priority" :style="{ color: PRIORITY_META[card.priority]?.color }">{{ PRIORITY_META[card.priority]?.label }}</span>
        <strong>{{ card.title }}</strong>
        <span>{{ card.areaLabel }}</span>
        <input class="sk__table-input" :value="card.owner" @input="changeOwner(card, $event.target.value)" />
        <select class="sk__table-input" v-model="card.col">
          <option v-for="column in COLUMNS" :key="column.key" :value="column.key">{{ column.label }}</option>
        </select>
        <button class="sk__table-delete" @click="deleteCard(card.id)">删除</button>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="showImportPanel" class="sk__mask" @click.self="closeImport">
        <div class="sk__modal glass-card-strong">
          <h3>导入 SOP 模板</h3>
          <button v-for="sop in BOARD_SOPS" :key="sop.id" class="sk__rank" :class="{ active: importSopId === sop.id }" @click="importSopId = sop.id">
            <strong>{{ sop.name }}</strong>
            <span>{{ sop.steps.length }} 个步骤</span>
          </button>
          <div class="sk__inline">
            <button class="sk__btn sk__btn--light" @click="closeImport">取消</button>
            <button class="sk__btn" :disabled="!importSopId" @click="confirmImport">导入到看板</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
/* ── 根容器 ─────────────────────────────────────────── */
.sk {
  display: flex;
  flex-direction: column;
  gap: 20px;
  font-family: var(--font-sans, -apple-system, 'PingFang SC', sans-serif);
  color: var(--text-primary, #1e2329);
}

/* ── Flex 工具行 ─────────────────────────────────────── */
.sk__header,
.sk__actions,
.sk__meta,
.sk__chips,
.sk__col-head,
.sk__card-top,
.sk__inline { display: flex; align-items: center; }

.sk__header { justify-content: space-between; }

.sk__header h2 {
  margin: 0;
  font-size: var(--text-xl, 18px);
  font-weight: 700;
  color: var(--text-primary, #1e2329);
  letter-spacing: -0.3px;
}
.sk__header p,
.sk__analysis p,
.sk__card p {
  margin: 4px 0 0;
  font-size: var(--text-sm, 12px);
  color: var(--text-secondary, #5e6673);
}
.sk__analysis h3 { margin: 0; font-size: var(--text-lg, 16px); font-weight: 700; color: var(--text-primary, #1e2329); }
.sk__card h4 { margin: 4px 0 2px; font-size: var(--text-md, 14px); font-weight: 600; color: var(--text-primary, #1e2329); line-height: 1.45; }
.sk__panel h4 { margin: 0 0 4px; font-size: var(--text-xs, 11px); font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--text-secondary, #5e6673); }
.sk__modal h3 { margin: 0; font-size: var(--text-lg, 16px); font-weight: 700; color: var(--text-primary, #1e2329); }

.sk__actions,
.sk__meta,
.sk__chips,
.sk__inline { gap: 8px; flex-wrap: wrap; }

.sk__view-tabs {
  display: inline-flex;
  align-self: flex-start;
  gap: 6px;
  padding: 6px !important;
  border-radius: 999px !important;
}
.sk__view-tabs button {
  min-width: 72px;
  padding: 8px 14px;
  border: 0;
  border-radius: 999px;
  color: var(--text-secondary, #5e6673);
  background: transparent;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  transition: all 0.18s ease;
}
.sk__view-tabs button:hover {
  color: var(--text-primary, #1e2329);
  background: rgba(14, 203, 129, 0.08);
}
.sk__view-tabs button.active {
  color: #fff;
  background: linear-gradient(135deg, var(--color-success), #0ab874);
  box-shadow: 0 8px 18px rgba(14, 203, 129, 0.22);
}

/* ── 按钮 ────────────────────────────────────────────── */
.sk__btn,
.sk__chip,
.sk__col-head button,
.sk__delete {
  border: none;
  cursor: pointer;
  border-radius: 999px;
  transition: all 0.18s ease;
  font-size: var(--text-sm, 12px);
  font-weight: 600;
}

.sk__btn {
  padding: 7px 16px;
  background: linear-gradient(135deg, var(--color-success), #0ab874);
  color: #fff;
  font-weight: 700;
  box-shadow: 0 2px 8px rgba(14, 203, 129, 0.28);
  letter-spacing: 0.01em;
}
.sk__btn:hover { transform: translateY(-1px); box-shadow: 0 4px 14px rgba(14, 203, 129, 0.38); }
.sk__btn:active { transform: translateY(0); }
.sk__btn:disabled { opacity: 0.45; cursor: not-allowed; transform: none; box-shadow: none; }

.sk__btn--light {
  background: #fff;
  color: var(--text-primary, #1e2329);
  border: 1px solid var(--border-default, rgba(15,23,42,.10));
  box-shadow: 0 1px 4px rgba(15,23,42,.06);
}
.sk__btn--light:hover { border-color: var(--border-hover, rgba(15,23,42,.18)); box-shadow: 0 2px 8px rgba(15,23,42,.10); }

/* ── AI 分析区 ───────────────────────────────────────── */
.sk__analysis {
  padding: 18px 20px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  background: linear-gradient(140deg, rgba(255,255,255,.99) 0%, rgba(236,253,245,.88) 100%);
  box-shadow: 0 4px 24px rgba(14, 203, 129, 0.07), 0 1px 4px rgba(15,23,42,.05);
  border-radius: 16px;
  position: relative;
  overflow: hidden;
}
/* glass-card 兼容：覆盖默认 backdrop-filter，保留自定义渐变 */
.sk__analysis.glass-card {
  background: linear-gradient(140deg, rgba(255,255,255,.99) 0%, rgba(236,253,245,.88) 100%) !important;
  backdrop-filter: blur(16px) saturate(140%) !important;
  -webkit-backdrop-filter: blur(16px) saturate(140%) !important;
}
.sk__analysis::before {
  content: '';
  position: absolute;
  top: -60px;
  right: -60px;
  width: 200px;
  height: 200px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(14,203,129,.12), transparent 70%);
  pointer-events: none;
}

.sk__eyebrow {
  font-size: var(--text-xs, 11px);
  font-weight: 800;
  letter-spacing: .2em;
  text-transform: uppercase;
  color: var(--color-success);
  margin-bottom: 4px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.sk__eyebrow::before {
  content: '';
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-success);
  box-shadow: 0 0 6px rgba(14,203,129,.6);
  animation: pulse-dot 2.4s infinite;
}
@keyframes pulse-dot {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(0.7); }
}

.sk__meta {
  margin-top: 12px;
  gap: 10px;
}
.sk__meta span {
  font-size: var(--text-xs, 11px);
  color: var(--text-secondary, #5e6673);
  background: rgba(14, 203, 129, 0.08);
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 999px;
  padding: 2px 8px;
  font-weight: 500;
}

.sk__analysis-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 16px;
}

.sk__panel {
  padding: 12px 14px;
  border-radius: 12px;
  background: rgba(255,255,255,.82);
  border: 1px solid rgba(15,23,42,.07);
  box-shadow: 0 1px 4px rgba(15,23,42,.04);
  display: flex;
  flex-direction: column;
  gap: 6px;
  backdrop-filter: blur(4px);
}

.sk__rank {
  display: flex;
  flex-direction: column;
  gap: 4px;
  cursor: pointer;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(15,23,42,.07);
  background: rgba(255,255,255,.9);
  text-align: left;
  transition: all 0.18s ease;
}
.sk__rank:hover { border-color: rgba(14,203,129,.22); box-shadow: 0 2px 8px rgba(14,203,129,.10); }
.sk__rank strong { font-size: var(--text-sm, 12px); font-weight: 700; color: var(--text-primary, #1e2329); }
.sk__rank span { font-size: var(--text-xs, 11px); color: var(--text-secondary, #5e6673); line-height: 1.6; }
.sk__rank.active { border-color: rgba(14,203,129,.3); background: rgba(14,203,129,.07); box-shadow: 0 0 0 3px rgba(14,203,129,.08); }

.sk__note {
  padding: 6px 8px;
  border-radius: 9px;
  border: 1px solid rgba(15,23,42,.06);
  background: rgba(248,250,252,.9);
  font-size: var(--text-xs, 11px);
  color: var(--text-secondary, #5e6673);
  line-height: 1.6;
}
.sk__note strong { color: var(--text-primary, #1e2329); display: block; margin-bottom: 2px; font-size: var(--text-sm, 12px); }
.sk__note span { font-size: var(--text-xs, 11px); color: var(--text-tertiary, #848e9c); }

/* ── 过滤栏 ──────────────────────────────────────────── */
.sk__filters {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.sk__chip {
  padding: 5px 12px;
  font-size: var(--text-sm, 12px);
  font-weight: 600;
  background: #fff;
  color: var(--text-secondary, #5e6673);
  border: 1px solid var(--border-default, rgba(15,23,42,.09));
  box-shadow: 0 1px 3px rgba(15,23,42,.04);
  transition: all 0.16s ease;
}
.sk__chip:hover { border-color: rgba(14,203,129,.25); color: var(--color-success); }
.sk__chip.active {
  background: rgba(14,203,129,.10);
  border-color: rgba(14,203,129,.28);
  color: #0aad6c;
  box-shadow: 0 0 0 3px rgba(14,203,129,.07);
}

/* ── 看板区 ──────────────────────────────────────────── */
.sk__board {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  align-items: start;
}

.sk__calendar {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 10px;
  padding: 14px !important;
}
.sk__day {
  min-height: 220px;
  padding: 12px;
  border: 1px solid rgba(15,23,42,.08);
  border-radius: 18px;
  background: linear-gradient(180deg, rgba(255,255,255,.88), rgba(247,249,251,.76));
}
.sk__day--today {
  border-color: rgba(14,203,129,.32);
  background: linear-gradient(180deg, rgba(14,203,129,.14), rgba(255,255,255,.78));
}
.sk__day-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.sk__day-head strong {
  color: var(--text-primary, #1e2329);
  font-size: 15px;
  font-weight: 900;
}
.sk__day-head span {
  color: var(--text-tertiary, #848e9c);
  font-size: 11px;
  font-weight: 800;
}
.sk__calendar-card {
  width: 100%;
  display: block;
  margin-top: 8px;
  padding: 9px;
  border: 1px solid color-mix(in srgb, var(--priority-color) 20%, transparent);
  border-left: 4px solid var(--priority-color);
  border-radius: 12px;
  background: color-mix(in srgb, var(--priority-color) 8%, white);
  text-align: left;
  cursor: pointer;
  transition: transform .16s ease, box-shadow .16s ease;
}
.sk__calendar-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 20px rgba(15,23,42,.08);
}
.sk__calendar-card span {
  color: var(--priority-color);
  font-size: 10px;
  font-weight: 900;
}
.sk__calendar-card strong {
  display: block;
  margin-top: 3px;
  color: var(--text-primary, #1e2329);
  font-size: 12px;
  line-height: 1.35;
}
.sk__calendar-card small {
  display: block;
  margin-top: 4px;
  color: var(--text-secondary, #5e6673);
  font-size: 10px;
}
.sk__day-empty {
  margin: 28px 0 0;
  color: var(--text-tertiary, #848e9c);
  font-size: 12px;
  text-align: center;
}

.sk__table {
  padding: 12px !important;
  overflow-x: auto;
}
.sk__table-head,
.sk__table-row {
  display: grid;
  grid-template-columns: 88px minmax(240px, 1.6fr) 120px 140px 130px 76px;
  gap: 10px;
  align-items: center;
  min-width: 880px;
}
.sk__table-head {
  padding: 10px 12px;
  color: var(--text-tertiary, #848e9c);
  font-size: 11px;
  font-weight: 900;
  letter-spacing: .08em;
  text-transform: uppercase;
}
.sk__table-row {
  margin-top: 8px;
  padding: 10px 12px;
  border: 1px solid rgba(15,23,42,.07);
  border-radius: 14px;
  background: rgba(255,255,255,.86);
  box-shadow: 0 1px 4px rgba(15,23,42,.04);
}
.sk__table-row strong {
  color: var(--text-primary, #1e2329);
  font-size: 13px;
}
.sk__table-row span {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}
.sk__table-priority {
  font-weight: 900;
}
.sk__table-input {
  width: 100%;
  min-width: 0;
  padding: 7px 9px;
  border: 1px solid rgba(15,23,42,.1);
  border-radius: 10px;
  color: var(--text-primary, #1e2329);
  background: rgba(15,23,42,.035);
  font-size: 12px;
  outline: none;
}
.sk__table-delete {
  padding: 7px 10px;
  border: 0;
  border-radius: 999px;
  color: #dc2626;
  background: rgba(220,38,38,.08);
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}

.sk__col {
  border-radius: 16px;
  border: 1px solid var(--border-default, rgba(15,23,42,.08));
  background: rgba(247, 249, 251, 0.85);
  backdrop-filter: blur(12px) saturate(130%);
  -webkit-backdrop-filter: blur(12px) saturate(130%);
  box-shadow: 0 2px 12px rgba(15,23,42,.04);
  padding: 0 10px 12px;
  min-height: 340px;
  transition: background 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease;
  position: relative;
  overflow: hidden;
}
/* glass-card 兼容看板列 */
.sk__col.glass-card {
  background: rgba(247, 249, 251, 0.75) !important;
  backdrop-filter: blur(12px) saturate(130%) !important;
  -webkit-backdrop-filter: blur(12px) saturate(130%) !important;
}
/* 拖拽悬停高亮 */
.sk__col.drag-over {
  background: rgba(14,203,129,.05);
  border-color: rgba(14,203,129,.30);
  box-shadow: 0 0 0 3px rgba(14,203,129,.10), 0 4px 20px rgba(14,203,129,.08);
}

/* 列头彩色指示条 */
.sk__col-head {
  gap: 8px;
  padding: 14px 4px 10px;
  margin-bottom: 2px;
  border-bottom: 1px solid rgba(15,23,42,.06);
  position: relative;
}
.sk__col-head::before {
  content: '';
  position: absolute;
  top: 0;
  left: -12px;
  right: -12px;
  height: 3px;
  border-radius: 0 0 4px 4px;
  background: var(--col-color, #74808f);
  opacity: 0.7;
}

.sk__col-head strong {
  flex: 1;
  font-size: var(--text-md, 14px);
  font-weight: 700;
  letter-spacing: 0.01em;
}

/* 列计数气泡 */
.sk__col-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  border-radius: 999px;
  background: rgba(15,23,42,.07);
  font-size: var(--text-xs, 11px);
  font-weight: 700;
  color: var(--text-secondary, #5e6673);
  padding: 0 6px;
}

/* 列内 + 按钮 */
.sk__col-add {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px dashed rgba(15,23,42,.18) !important;
  background: transparent !important;
  color: var(--text-tertiary, #848e9c) !important;
  font-size: 19px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.16s ease;
  flex-shrink: 0;
}
.sk__col-add:hover {
  border-color: var(--color-success) !important;
  color: var(--color-success) !important;
  background: rgba(14,203,129,.07) !important;
}

/* ── 卡片 ────────────────────────────────────────────── */
.sk__card {
  margin-top: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid rgba(15,23,42,.08);
  background: #fff;
  box-shadow: 0 1px 4px rgba(15,23,42,.05), 0 4px 12px rgba(15,23,42,.04);
  cursor: pointer;
  transition: transform 0.18s var(--ease-out-expo, ease), box-shadow 0.18s ease, border-color 0.18s ease;
  user-select: none;
}
.sk__card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 18px rgba(15,23,42,.10), 0 1px 4px rgba(15,23,42,.06);
  border-color: rgba(15,23,42,.13);
}
.sk__card:active { transform: translateY(0); }

/* 拖拽中的卡片 */
.sk__card.dragging {
  opacity: 0.45;
  transform: rotate(1.5deg) scale(0.97);
  box-shadow: none;
}

.sk__card-top {
  gap: 5px;
  flex-wrap: wrap;
  margin-bottom: 2px;
}

/* ── 优先级 & 标签 Badge ─────────────────────────────── */
.sk__badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: var(--text-xs, 11px);
  font-weight: 700;
  line-height: 1.5;
  letter-spacing: 0.03em;
  background: rgba(15,23,42,.06);
  color: var(--text-secondary, #5e6673);
  border: 1px solid transparent;
}

/* 优先级 badge 颜色（通过 inline style color 继承） */
.sk__badge--priority {
  border-color: currentColor;
  background: color-mix(in srgb, currentColor 10%, transparent);
  opacity: 0.95;
}

.sk__delete {
  margin-left: auto;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: none !important;
  background: transparent !important;
  color: #b7bdc6 !important;
  font-size: 17px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding: 0;
  transition: all 0.15s ease;
  line-height: 1;
}
.sk__delete:hover {
  background: rgba(246,70,93,.10) !important;
  color: var(--color-error) !important;
}

.sk__card p {
  font-size: var(--text-xs, 11px);
  color: var(--text-tertiary, #848e9c);
  margin: 0;
  display: flex;
  align-items: center;
  gap: 4px;
}
.sk__card p::before {
  content: '';
  display: inline-block;
  width: 14px;
  height: 14px;
  background: rgba(15,23,42,.08);
  border-radius: 50%;
  flex-shrink: 0;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235e6673' stroke-width='2'%3E%3Cpath d='M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2'/%3E%3Ccircle cx='12' cy='7' r='4'/%3E%3C/svg%3E");
  background-size: 10px;
  background-repeat: no-repeat;
  background-position: center;
}

/* ── 展开区 ──────────────────────────────────────────── */
.sk__expand {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid rgba(15,23,42,.06);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sk__input {
  width: 100%;
  padding: 7px 10px;
  border-radius: 10px;
  border: 1px solid var(--border-default, rgba(15,23,42,.10));
  background: var(--bg-input, rgba(0,0,0,.03));
  font-size: var(--text-md, 14px);
  color: var(--text-primary, #1e2329);
  box-sizing: border-box;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
  outline: none;
  font-family: inherit;
}
.sk__input:focus {
  border-color: rgba(14,203,129,.35);
  box-shadow: 0 0 0 3px rgba(14,203,129,.10);
}

/* ── 新建表单卡片 ─────────────────────────────────────── */
.sk__form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 10px;
  padding: 14px;
  border-radius: 14px;
  border: 1px dashed rgba(14,203,129,.30);
  background: rgba(14,203,129,.04);
  box-shadow: none;
}
.sk__form:hover { transform: none; box-shadow: none; }

/* ── SOP 导入弹窗 ─────────────────────────────────────── */
.sk__mask {
  position: fixed;
  inset: 0;
  background: rgba(15,23,42,.40);
  backdrop-filter: blur(4px);
  display: grid;
  place-items: center;
  z-index: 1000;
}

.sk__modal {
  width: min(480px, calc(100vw - 32px));
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  border: 1px solid rgba(15,23,42,.10);
  background: #fff;
  box-shadow: 0 20px 60px rgba(15,23,42,.18), 0 4px 16px rgba(15,23,42,.08);
  border-radius: 22px;
}

/* ── 响应式 ──────────────────────────────────────────── */
@media (max-width: 1023px) {
  .sk__analysis-grid,
  .sk__board,
  .sk__calendar { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sk__header { flex-wrap: wrap; gap: 8px; }
}
@media (max-width: 767px) {
  .sk__analysis-grid,
  .sk__board,
  .sk__calendar { grid-template-columns: 1fr; }
  .sk__header,
  .sk__filters { flex-direction: column; align-items: flex-start; }
  .sk__col { min-height: 200px; }
}
</style>
