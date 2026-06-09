<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { authorizedFetch } from '../../services/http.js'
import { drainKanbanCardQueue, loadKanbanCards, loadOperationTaskSync, OPERATION_TASK_SYNC_EVENT, saveKanbanCards } from '../../services/operationTaskSync.js'
import { useWorkspaceStore } from '../../stores/workspace.js'
import VirtualScroller from '../ui/VirtualScroller.vue'
import ParticleField from './ParticleField.vue'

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
  monitoring: '监测管理',
  operations: '运营工作',
  crisis: '危机响应',
  ai: 'AI 系统',
  sop: 'SOP 导入',
  manual: '手动任务',
}

const AREA_PAGE_MAP = {
  products: 'products',
  customers: 'customers',
  monitoring: 'monitoring',
  operations: 'operations',
  crisis: 'dashboard',
  ai: 'sop-engine',
  sop: 'sop-engine',
  manual: 'operations',
}

const SOURCE_META = {
  business: '业务同步',
  crisis: '危机雷达',
  ai: 'AI 推送',
  sop: 'SOP 生成',
  manual: '手动创建',
}

const VIEW_MODES = [
  { key: 'board', label: '看板' },
  { key: 'calendar', label: '日历' },
  { key: 'table', label: '表格' },
]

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
const viewMode = ref('board')
const latestSyncAt = ref('')
const showImportPanel = ref(false)
const importSopId = ref('')
const addingCol = ref('')
const ws = useWorkspaceStore()

const newCard = reactive({ title: '', owner: '待分配', priority: 'mid', area: 'operations', tag: '手动任务' })

const stats = computed(() => {
  const counts = Object.fromEntries(COLUMNS.map((item) => [item.key, 0]))
  cards.value.forEach((card) => { counts[card.col] = (counts[card.col] || 0) + 1 })
  const total = cards.value.length
  return { total, counts, donePercent: total ? Math.round((counts.done / total) * 100) : 0 }
})

const pendingCards = computed(() => cards.value.filter((card) => card.col !== 'done'))
const filteredCards = computed(() => cards.value.filter((card) => (filterArea.value === 'all' || card.area === filterArea.value) && (filterPriority.value === 'all' || card.priority === filterPriority.value)))
const areaSummary = computed(() => Object.entries(AREA_META).filter(([key]) => !['manual', 'sop'].includes(key)).map(([key, label]) => ({ key, label, count: pendingCards.value.filter((card) => card.area === key).length })))

const compactBoardSummary = computed(() => {
  const urgent = pendingCards.value.filter((card) => ['urgent', 'high'].includes(card.priority)).length
  return [
    { label: '待处理', value: stats.value.counts.todo || 0, tone: 'slate' },
    { label: '高优先级', value: urgent, tone: 'amber' },
    { label: '监测建议', value: boardAnalysis.value.scheduleRecommendations.length, tone: 'blue' },
    { label: '完成率', value: `${stats.value.donePercent}%`, tone: 'green' },
  ]
})
const commandFlow = computed(() => [
  {
    key: 'intake',
    label: '接入',
    value: stats.value.total,
    hint: '业务 / 危机 / SOP / AI',
    state: stats.value.total ? 'complete' : 'idle',
  },
  {
    key: 'assign',
    label: '分派',
    value: stats.value.counts.todo || 0,
    hint: '待定负责人和优先级',
    state: stats.value.counts.todo ? 'active' : 'complete',
  },
  {
    key: 'doing',
    label: '推进',
    value: stats.value.counts.doing || 0,
    hint: '正在处置',
    state: stats.value.counts.doing ? 'active' : 'idle',
  },
  {
    key: 'review',
    label: '复核',
    value: stats.value.counts.review || 0,
    hint: '等待复盘确认',
    state: stats.value.counts.review ? 'active' : 'idle',
  },
  {
    key: 'done',
    label: '闭环',
    value: `${stats.value.donePercent}%`,
    hint: `${stats.value.counts.done || 0} 项已完成`,
    state: stats.value.donePercent >= 80 ? 'complete' : 'idle',
  },
])
const sourceSummary = computed(() => Object.entries(SOURCE_META)
  .map(([key, label]) => ({
    key,
    label,
    count: cards.value.filter((card) => card.source === key).length,
  }))
  .filter((item) => item.count)
)
const hasActiveFilters = computed(() => filterArea.value !== 'all' || filterPriority.value !== 'all')
const filterSummaryText = computed(() => {
  const parts = []
  if (filterArea.value !== 'all') parts.push(AREA_META[filterArea.value] || filterArea.value)
  if (filterPriority.value !== 'all') parts.push(PRIORITY_META[filterPriority.value]?.label || filterPriority.value)
  const label = parts.length ? parts.join(' / ') : '全部任务'
  return `${label} · ${filteredCards.value.length}/${cards.value.length} 项`
})

const tableCards = computed(() => {
  const colOrder = Object.fromEntries(COLUMNS.map((item, index) => [item.key, index]))
  return [...filteredCards.value].sort((a, b) => {
    const priorityDiff = (PRIORITY_META[b.priority]?.weight || 0) - (PRIORITY_META[a.priority]?.weight || 0)
    if (priorityDiff) return priorityDiff
    return (colOrder[a.col] || 0) - (colOrder[b.col] || 0)
  })
})

const calendarBuckets = computed(() => {
  const weight = (card) => PRIORITY_META[card.priority]?.weight || 0
  return [
    {
      key: 'today',
      label: '今日必须处理',
      hint: '紧急 / 高优待办',
      cards: filteredCards.value.filter((card) => card.col === 'todo' && weight(card) >= 3),
    },
    {
      key: 'week',
      label: '本周推进',
      hint: '进行中与待复核',
      cards: filteredCards.value.filter((card) => ['doing', 'review'].includes(card.col)),
    },
    {
      key: 'plan',
      label: '后续排队',
      hint: '常规待办',
      cards: filteredCards.value.filter((card) => card.col === 'todo' && weight(card) < 3),
    },
    {
      key: 'done',
      label: '已完成复盘',
      hint: '归档与复盘',
      cards: filteredCards.value.filter((card) => card.col === 'done'),
    },
  ]
})

const boardAnalysis = computed(() => {
  const snapshot = businessPayload.value?.snapshot || {}
  const scheduleRecommendations = Array.isArray(businessPayload.value?.scheduleRecommendations)
    ? businessPayload.value.scheduleRecommendations
    : []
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
    snapshot.monitoring && !snapshot.monitoring.scheduleCount ? '本周监测排班尚未配置。' : '',
  ].filter(Boolean)

  const automationIdeas = [
    snapshot.customers?.trialEndingSoon ? '为试用即将到期客户增加自动提醒与跟进模板。' : '',
    snapshot.products?.missingPrice ? '把产品价格缺口自动转成“待完善报价”任务。' : '',
    snapshot.operations?.blockerCount ? '对运营阻塞项做每日回写，避免任务长期停留。' : '',
    snapshot.monitoring?.latestSummary ? '将本周监测排班摘要同步到看板顶部作战简报。' : '',
  ].filter(Boolean)

  const nextActions = [...pendingCards.value]
    .sort((a, b) => (PRIORITY_META[b.priority]?.weight || 0) - (PRIORITY_META[a.priority]?.weight || 0))
    .slice(0, 4)
  const primaryAction = nextActions[0] || null
  const primaryArea = primaryAction
    ? ranking.find((item) => item.key === primaryAction.area)
    : ranking[0]
  const highPriorityCount = pendingCards.value.filter((card) => ['urgent', 'high'].includes(card.priority)).length
  const actionMetrics = [
    {
      key: 'risk',
      label: '风险事项',
      value: highPriorityCount,
      hint: highPriorityCount ? '紧急 / 高优待处理' : '暂无高优风险',
      tone: highPriorityCount ? 'rose' : 'green',
    },
    {
      key: 'pending',
      label: '待办任务',
      value: pendingCards.value.length,
      hint: '未完成任务总数',
      tone: 'amber',
    },
    {
      key: 'gap',
      label: '资料缺口',
      value: dataGaps.length,
      hint: dataGaps[0] || '业务资料状态较完整',
      tone: dataGaps.length ? 'blue' : 'green',
    },
  ]
  const actionSteps = nextActions.slice(0, 3).map((card, index) => ({
    id: card.id,
    index: index + 1,
    card,
    title: card.title,
    areaLabel: card.areaLabel || AREA_META[card.area] || '任务',
    owner: card.owner || '待分配',
    priorityLabel: PRIORITY_META[card.priority]?.label || card.priority,
  }))

  return {
    headline: '今日先处理什么',
    summary: '已按危机预警、监测排班、客户跟进、资料缺口排序，建议先处理下面的动作。',
    primaryAction,
    primaryReason: primaryAction
      ? (primaryAction.desc || primaryArea?.reason || `这项任务属于 ${primaryAction.areaLabel || primaryArea?.label || '当前重点'}，优先处理可推动闭环。`)
      : '当前没有待处理任务，可以继续完善业务资料与 SOP。',
    primaryPriorityLabel: primaryAction ? (PRIORITY_META[primaryAction.priority]?.label || primaryAction.priority) : '',
    actionMetrics,
    actionSteps,
    ranking,
    nextActions,
    dataGaps,
    automationIdeas,
    scheduleRecommendations,
    highlights: businessPayload.value?.highlights || [],
  }
})

function colFilteredCards(col) { return filteredCards.value.filter((card) => card.col === col) }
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

function buildCrisisCards(snapshot = {}) {
  const crisisItems = Array.isArray(snapshot?.crisisRadar?.items) ? snapshot.crisisRadar.items : []
  const alertItems = Array.isArray(snapshot?.alertStream?.items) ? snapshot.alertStream.items : []
  return [
    ...crisisItems.filter((item) => ['RED', 'ORANGE'].includes(item.crisisLevel)).map((item) => ({ externalId: `crisis-${item.id}`, source: 'crisis', area: 'crisis', areaLabel: AREA_META.crisis, title: item.title, owner: item.assignedTo || '舆情值班', priority: item.crisisLevel === 'RED' ? 'urgent' : 'high', tag: '危机预警', sop: '危机响应', desc: item.suggestedAction || item.summary || '', col: 'todo' })),
    ...alertItems.filter((item) => item.actionRequired).map((item) => ({ externalId: `alert-${item.id}`, source: 'crisis', area: 'crisis', areaLabel: AREA_META.crisis, title: item.message, owner: '舆情值班', priority: item.level === 'CRITICAL' ? 'urgent' : 'high', tag: item.source || '实时预警', sop: '危机雷达', desc: '请尽快确认预警来源并回写处理进度。', col: 'todo' })),
  ]
}

async function syncCrisisRadarCards() {
  try {
    const response = await authorizedFetch('/api/pr/crisis-radar?limit=20')
    const json = await response.json()
    if (!response.ok || json?.ok === false) return
    const snapshot = json?.data || json?.snapshot
    const nextCards = buildCrisisCards(snapshot)
    if (nextCards.length) upsertSyncedCards(nextCards)
  } catch {
    // Keep existing board cards if the radar endpoint is temporarily unavailable.
  }
}

function applyBusinessSync(payload) {
  businessPayload.value = payload || null
  if (payload?.updatedAt) latestSyncAt.value = payload.updatedAt
  if (payload?.tasks?.length) upsertSyncedCards(payload.tasks)
}

function addCardsToBoard(nextCards, source = 'ai') {
  nextCards.filter((card) => card?.title).forEach((card) => cards.value.unshift(normalizeCard({ ...card, id: nextCardId(), source, area: source === 'crisis' ? 'crisis' : card.area || source === 'ai' ? 'ai' : 'operations', areaLabel: card.areaLabel || AREA_META[source === 'crisis' ? 'crisis' : card.area || 'ai'] })))
}

function syncScheduleRecommendation(card) {
  if (!card?.title) return
  const exists = cards.value.some((item) => item.externalId && item.externalId === card.externalId)
  if (exists) return
  addCardsToBoard([card], 'business')
}

function acceptAiCards(nextCards) { addCardsToBoard(nextCards, 'ai') }
defineExpose({ acceptAiCards })

function sourceLabel(source) { return SOURCE_META[source] || '任务' }
function pageForArea(area) { return AREA_PAGE_MAP[area] || 'dashboard' }
function openArea(area) { ws.setPage(pageForArea(area)) }
function openCardSource(card) { if (card) openArea(card.area) }
function focusActionCard(card) {
  if (!card) return
  filterArea.value = AREA_META[card.area] ? card.area : 'all'
  filterPriority.value = PRIORITY_META[card.priority] ? card.priority : 'all'
  viewMode.value = 'board'
  expandedCardId.value = card.id
}
function clearFilters() {
  filterArea.value = 'all'
  filterPriority.value = 'all'
}
function priorityColor(priority) {
  return PRIORITY_META[priority]?.color || '#64748b'
}
function priorityBg(priority) {
  const map = {
    urgent: 'rgba(220, 38, 38, 0.12)',
    high: 'rgba(217, 119, 6, 0.13)',
    mid: 'rgba(37, 99, 235, 0.11)',
    low: 'rgba(100, 116, 139, 0.1)',
  }
  return map[priority] || 'rgba(100, 116, 139, 0.1)'
}
function priorityBorder(priority) {
  const map = {
    urgent: 'rgba(220, 38, 38, 0.42)',
    high: 'rgba(217, 119, 6, 0.42)',
    mid: 'rgba(37, 99, 235, 0.34)',
    low: 'rgba(100, 116, 139, 0.28)',
  }
  return map[priority] || 'rgba(100, 116, 139, 0.28)'
}
function cardStyle(card) {
  return {
    '--priority-color': priorityColor(card.priority),
    '--priority-bg': priorityBg(card.priority),
    '--priority-border': priorityBorder(card.priority),
  }
}
function stepDelay(index) {
  return `${Math.min(index, 8) * 42}ms`
}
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

onMounted(async () => {
  const persisted = loadKanbanCards([])
  hydrateCards(persisted.length ? persisted : DEFAULT_CARDS)
  applyBusinessSync(loadOperationTaskSync())
  await syncCrisisRadarCards()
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
    <section class="sk__command sk__command--compact op-compact-surface">
      <ParticleField />
      <div class="sk__command-copy">
        <p class="sk__eyebrow">任务指挥条</p>
        <h2>统一任务看板</h2>
        <p>危机、SOP、AI 和业务提醒统一推进。</p>
        <div class="sk__source-strip" aria-label="任务来源分布">
          <span v-for="source in sourceSummary" :key="source.key">
            {{ source.label }} <strong>{{ source.count }}</strong>
          </span>
        </div>
      </div>
      <div class="sk__command-metrics sk__command-metrics--compact">
        <article
          v-for="metric in compactBoardSummary"
          :key="metric.label"
          class="sk__metric"
          :class="`sk__metric--${metric.tone}`"
        >
          <span>{{ metric.label }}</span>
          <strong>{{ metric.value }}</strong>
        </article>
      </div>
      <div class="sk__actions sk__command-actions">
        <button class="sk__btn sk__btn--light" @click="openImport">导入 SOP</button>
        <button class="sk__btn" @click="startAdd('todo')">新建任务</button>
      </div>
    </section>

    <section class="sk__flow-strip glass-card" aria-label="任务处置流程">
      <article
        v-for="(step, index) in commandFlow"
        :key="step.key"
        class="sk__flow-step"
        :class="`is-${step.state}`"
        :style="{ '--entry-delay': stepDelay(index) }"
      >
        <span>{{ index + 1 }}</span>
        <div>
          <strong>{{ step.label }}</strong>
          <b>{{ step.value }}</b>
          <small>{{ step.hint }}</small>
        </div>
      </article>
    </section>

    <div class="sk__filters sk__filters--sticky">
      <div class="sk__chips">
        <button class="sk__chip" :class="{ active: filterArea === 'all' }" @click="filterArea = 'all'">全部</button>
        <button
          v-for="item in areaSummary"
          :key="item.key"
          class="sk__chip"
          :class="{ active: filterArea === item.key }"
          @click="filterArea = item.key"
        >
          {{ item.label }} {{ item.count }}
        </button>
      </div>
      <div class="sk__chips">
        <button class="sk__chip" :class="{ active: filterPriority === 'all' }" @click="filterPriority = 'all'">全部优先级</button>
        <button v-for="(meta, key) in PRIORITY_META" :key="key" class="sk__chip" :class="{ active: filterPriority === key }" @click="filterPriority = key">{{ meta.label }}</button>
      </div>
      <div class="sk__filter-summary" :class="{ active: hasActiveFilters }">
        <span>{{ filterSummaryText }}</span>
        <button v-if="hasActiveFilters" type="button" @click="clearFilters">清除</button>
      </div>
      <div class="sk__view-toggle" aria-label="任务视图切换">
        <button
          v-for="mode in VIEW_MODES"
          :key="mode.key"
          class="sk__view-btn"
          :class="{ active: viewMode === mode.key }"
          @click="viewMode = mode.key"
        >
          {{ mode.label }}
        </button>
      </div>
    </div>

    <section class="sk__route-strip glass-card">
      <div>
        <p class="sk__eyebrow">Board Dispatch</p>
        <h3>跳转处理</h3>
      </div>
      <div class="sk__route-actions">
        <button
          v-for="item in areaSummary.filter((area) => !['ai', 'crisis'].includes(area.key))"
          :key="`route-${item.key}`"
          type="button"
          class="sk__route-btn"
          @click="openArea(item.key)"
        >
          <span>{{ item.label }}</span>
          <strong>{{ item.count }}</strong>
        </button>
        <button type="button" class="sk__route-btn" @click="ws.setPage('sop-engine')">
          <span>SOP 流程</span>
          <strong>去处理</strong>
        </button>
      </div>
    </section>

    <section class="sk__today-action glass-card card-accent-top card-accent-success">
      <div class="sk__today-head">
        <div>
          <p class="sk__eyebrow">运营动作建议</p>
          <h3>{{ boardAnalysis.headline }}</h3>
          <p>{{ boardAnalysis.summary }}</p>
        </div>
        <div class="sk__meta">
          <span>最近同步 {{ formatSyncTime(latestSyncAt) }}</span>
          <span>AI 推送 {{ areaSummary.find((item) => item.key === 'ai')?.count || 0 }}</span>
          <span>危机预警 {{ areaSummary.find((item) => item.key === 'crisis')?.count || 0 }}</span>
        </div>
      </div>

      <div class="sk__today-grid">
        <article class="sk__today-main">
          <span class="sk__today-label">先处理</span>
          <h4>{{ boardAnalysis.primaryAction?.title || '当前任务压力平稳' }}</h4>
          <p>{{ boardAnalysis.primaryReason }}</p>
          <div v-if="boardAnalysis.primaryAction" class="sk__today-tags">
            <span>{{ boardAnalysis.primaryAction.areaLabel }}</span>
            <span>{{ boardAnalysis.primaryPriorityLabel }}</span>
            <span>{{ boardAnalysis.primaryAction.owner }}</span>
          </div>
          <div v-if="boardAnalysis.primaryAction" class="sk__today-actions">
            <button class="sk__btn" @click="focusActionCard(boardAnalysis.primaryAction)">筛选此任务</button>
            <button class="sk__btn sk__btn--light" @click="openCardSource(boardAnalysis.primaryAction)">
              进入{{ boardAnalysis.primaryAction.areaLabel }}
            </button>
          </div>
        </article>

        <div class="sk__today-side">
          <article
            v-for="metric in boardAnalysis.actionMetrics"
            :key="metric.key"
            class="sk__today-metric"
            :class="`sk__today-metric--${metric.tone}`"
          >
            <span>{{ metric.label }}</span>
            <strong>{{ metric.value }}</strong>
            <small>{{ metric.hint }}</small>
          </article>
        </div>
      </div>

      <div class="sk__today-steps">
        <div class="sk__today-steps-head">
          <strong>下一步动作</strong>
          <span>保留 1-3 条，先处理能推动闭环的任务。</span>
        </div>
        <button
          v-for="step in boardAnalysis.actionSteps"
          :key="step.id"
          type="button"
          class="sk__today-step"
          @click="focusActionCard(step.card)"
        >
          <span class="sk__today-step-index">{{ step.index }}</span>
          <span class="sk__today-step-copy">
            <strong>{{ step.title }}</strong>
            <small>{{ step.areaLabel }} · {{ step.priorityLabel }} · {{ step.owner }}</small>
          </span>
        </button>
        <div v-if="!boardAnalysis.actionSteps.length" class="sk__today-empty">
          当前没有待处理任务，可以继续整理 SOP、客户资料和监测档案。
        </div>
      </div>

      <details class="sk__today-details">
        <summary>查看数据缺口与辅助建议</summary>
        <div class="sk__today-details-grid">
          <div>
            <strong>数据缺口</strong>
            <p v-for="item in boardAnalysis.dataGaps" :key="item">{{ item }}</p>
            <p v-if="!boardAnalysis.dataGaps.length">当前业务数据较完整。</p>
          </div>
          <div>
            <strong>可顺带优化</strong>
            <p v-for="item in [...boardAnalysis.automationIdeas, ...boardAnalysis.highlights]" :key="item">{{ item }}</p>
            <p v-if="![...boardAnalysis.automationIdeas, ...boardAnalysis.highlights].length">后续可继续接入更多自动提醒。</p>
          </div>
        </div>
      </details>

      <div v-if="boardAnalysis.scheduleRecommendations.length" class="sk__schedule-recs">
        <div class="sk__schedule-recs-head">
          <strong>监测排班规则建议</strong>
          <span>{{ boardAnalysis.scheduleRecommendations.length }} 条可同步</span>
        </div>
        <article v-for="item in boardAnalysis.scheduleRecommendations.slice(0, 4)" :key="item.externalId" class="sk__schedule-rec">
          <div>
            <strong>{{ item.title }}</strong>
            <span>{{ item.desc }}</span>
          </div>
          <button class="sk__btn sk__btn--light" @click="syncScheduleRecommendation(item)">同步到任务</button>
        </article>
      </div>
    </section>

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

        <TransitionGroup name="sk-card-list" tag="div" class="sk__card-stack">
          <article
            v-for="(card, index) in colFilteredCards(column.key)"
            :key="card.id"
            class="sk__card"
            :class="{ dragging: dragCardId === card.id }"
            :style="{ ...cardStyle(card), '--entry-delay': stepDelay(index) }"
            draggable="true"
            role="button"
            tabindex="0"
            :aria-expanded="expandedCardId === card.id"
            @dragstart="onDragStart(card, $event)"
            @dragend="onDragEnd"
            @click="toggleExpand(card.id)"
            @keydown.enter.prevent="toggleExpand(card.id)"
            @keydown.space.prevent="toggleExpand(card.id)"
          >
            <div class="sk__card-top">
              <span class="sk__badge sk__badge--priority">{{ PRIORITY_META[card.priority]?.label || card.priority }}</span>
              <span class="sk__badge">{{ card.areaLabel }}</span>
              <span class="sk__badge">{{ sourceLabel(card.source) }}</span>
              <button class="sk__delete" @click.stop="deleteCard(card.id)">×</button>
            </div>
            <h4>{{ card.title }}</h4>
            <p>{{ card.owner }}</p>
            <button type="button" class="sk__source-link" @click.stop="openCardSource(card)">
              去{{ card.areaLabel || '对应板块' }}处理
            </button>
            <Transition name="sk-expand">
              <div v-if="expandedCardId === card.id" class="sk__expand" @click.stop>
                <div v-if="card.desc" class="sk__note">{{ card.desc }}</div>
                <select class="sk__input" :value="card.priority" @change="changePriority(card, $event.target.value)">
                  <option v-for="(meta, key) in PRIORITY_META" :key="key" :value="key">{{ meta.label }}</option>
                </select>
                <input class="sk__input" :value="card.owner" @input="changeOwner(card, $event.target.value)" />
              </div>
            </Transition>
          </article>
        </TransitionGroup>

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

    <section v-else-if="viewMode === 'calendar'" class="sk__calendar op-compact-section">
      <article
        v-for="bucket in calendarBuckets"
        :key="bucket.key"
        class="sk__calendar-day glass-card"
      >
        <div class="sk__calendar-head">
          <div>
            <strong>{{ bucket.label }}</strong>
            <span>{{ bucket.hint }}</span>
          </div>
          <b>{{ bucket.cards.length }}</b>
        </div>
        <VirtualScroller
          v-if="bucket.cards.length"
          :items="bucket.cards"
          :item-height="86"
          :overscan="3"
          :threshold="12"
          container-class="sk__calendar-list sk__virtual-list"
          content-class="sk__virtual-stack"
        >
          <template #default="{ item: card }">
          <button
            :key="card.id"
            class="sk__calendar-card"
            @click="toggleExpand(card.id)"
          >
            <span :style="{ color: PRIORITY_META[card.priority]?.color }">{{ PRIORITY_META[card.priority]?.label || card.priority }}</span>
            <strong>{{ card.title }}</strong>
            <small>{{ card.areaLabel }} · {{ card.owner }}</small>
            <em @click.stop="openCardSource(card)">去处理</em>
          </button>
          </template>
        </VirtualScroller>
        <div v-else class="sk__empty-mini">当前没有匹配任务</div>
      </article>
    </section>

    <section v-else class="sk__table-wrap op-compact-section">
      <div class="sk__table-head">
        <strong>任务明细表</strong>
        <span>{{ tableCards.length }} 条</span>
      </div>
      <div class="sk__table" role="table" aria-label="任务明细表">
        <div class="sk__table-row sk__table-row--head" role="row">
          <span>任务</span>
          <span>板块</span>
          <span>优先级</span>
          <span>负责人</span>
          <span>状态</span>
        </div>
        <VirtualScroller
          v-if="tableCards.length"
          :items="tableCards"
          :item-height="66"
          :overscan="6"
          :threshold="20"
          container-class="sk__table-body sk__virtual-list"
          content-class="sk__virtual-stack"
        >
          <template #default="{ item: card }">
            <button
              :key="card.id"
              class="sk__table-row"
              role="row"
              @click="toggleExpand(card.id)"
            >
              <span>
                <strong>{{ card.title }}</strong>
                <small>{{ card.desc || card.tag }}</small>
              </span>
              <span>{{ card.areaLabel }}</span>
              <span :style="{ color: PRIORITY_META[card.priority]?.color }">{{ PRIORITY_META[card.priority]?.label || card.priority }}</span>
              <span>{{ card.owner }}</span>
              <span>
                {{ COLUMNS.find((item) => item.key === card.col)?.label || card.col }}
                <b @click.stop="openCardSource(card)">去处理</b>
              </span>
            </button>
          </template>
        </VirtualScroller>
        <div v-if="!tableCards.length" class="sk__empty-mini">没有符合筛选条件的任务</div>
      </div>
    </section>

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
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 14px;
  --sk-accent: #0ecb81;
  --sk-accent-strong: #0f766e;
  --sk-border: rgba(15, 23, 42, 0.08);
  --sk-shadow: 0 14px 34px rgba(15, 23, 42, 0.065);
  font-family: var(--font-sans, -apple-system, 'PingFang SC', sans-serif);
  color: var(--text-primary, #1e2329);
}

.sk__command {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(300px, 0.78fr);
  gap: 16px;
  overflow: hidden;
  padding: 18px;
  border: 1px solid rgba(14, 203, 129, 0.18);
  border-radius: 16px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(246, 253, 250, 0.94)),
    radial-gradient(circle at 14% 18%, rgba(14, 203, 129, 0.12), transparent 32%);
  box-shadow:
    var(--sk-shadow),
    inset 0 1px 0 rgba(255, 255, 255, 0.85);
}

.sk__command::before {
  content: '';
  position: absolute;
  inset: 10px;
  border-radius: 14px;
  background-image:
    linear-gradient(rgba(14, 203, 129, 0.055) 1px, transparent 1px),
    linear-gradient(90deg, rgba(14, 203, 129, 0.055) 1px, transparent 1px);
  background-size: 30px 30px;
  mask-image: linear-gradient(135deg, #000, transparent 70%);
  pointer-events: none;
}

.sk__command-copy,
.sk__command-metrics,
.sk__command-actions {
  position: relative;
  z-index: 1;
}

.sk__command-copy h2 {
  max-width: 680px;
  margin: 6px 0 0;
  color: #101827;
  font-size: 24px;
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: 0;
}

.sk__command-copy p:not(.sk__eyebrow) {
  max-width: 660px;
  margin-top: 8px;
  color: rgba(30, 35, 41, 0.68);
  font-size: 13px;
  line-height: 1.55;
}

.sk__phase-callout {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 680px;
  margin-top: 16px;
  padding: 7px 10px;
  border: 1px solid rgba(14, 203, 129, 0.24);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.74);
  box-shadow: 0 12px 28px rgba(14, 203, 129, 0.1);
}

.sk__phase-callout span {
  padding: 4px 8px;
  border-radius: 999px;
  background: linear-gradient(135deg, #0ecb81, #14b8a6);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0;
  white-space: nowrap;
}

.sk__phase-callout b {
  color: #0f766e;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.45;
}

.sk__command-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

.sk__metric {
  position: relative;
  overflow: hidden;
  padding: 12px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.76);
  box-shadow: 0 10px 22px rgba(14, 203, 129, 0.06);
}

.sk__metric::after {
  content: '';
  position: absolute;
  right: -30px;
  bottom: -36px;
  width: 82px;
  height: 82px;
  border-radius: 999px;
  background: var(--metric-glow, rgba(14, 203, 129, 0.12));
  filter: blur(10px);
}

.sk__metric span,
.sk__metric strong {
  position: relative;
  z-index: 1;
  display: block;
}

.sk__metric span {
  color: rgba(94, 102, 115, 0.82);
  font-size: 12px;
  font-weight: 700;
}

.sk__metric strong {
  margin-top: 6px;
  color: #101827;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: 0;
}

.sk__metric--slate { --metric-glow: rgba(100, 116, 139, 0.12); }
.sk__metric--amber { --metric-glow: rgba(245, 158, 11, 0.15); }
.sk__metric--blue { --metric-glow: rgba(59, 130, 246, 0.14); }
.sk__metric--green { --metric-glow: rgba(14, 203, 129, 0.16); }

.sk__command-actions {
  grid-column: 1 / -1;
  justify-content: flex-start;
}

.sk__command--compact {
  grid-template-columns: minmax(0, 0.86fr) minmax(360px, 1fr);
  gap: 12px 14px;
  padding: 16px;
  border-radius: 16px;
  box-shadow:
    0 12px 30px rgba(14, 203, 129, 0.07),
    inset 0 1px 0 rgba(255, 255, 255, 0.88);
}

.sk__command--compact::before {
  inset: 10px;
  border-radius: 14px;
  background-size: 28px 28px;
}

.sk__command--compact .sk__command-copy h2 {
  max-width: 520px;
  margin-top: 6px;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: 0;
}

.sk__command--compact .sk__command-copy p:not(.sk__eyebrow) {
  max-width: 540px;
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.5;
}

.sk__command-metrics--compact {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 7px;
  align-self: stretch;
}

.sk__command-metrics--compact .sk__metric {
  min-height: 68px;
  padding: 10px;
  border-radius: 12px;
}

.sk__command-metrics--compact .sk__metric span {
  font-weight: 700;
}

.sk__command-metrics--compact .sk__metric strong {
  margin-top: 6px;
  font-size: 22px;
  font-weight: 700;
}

.sk__command--compact .sk__command-actions {
  margin-top: -2px;
}

.sk__source-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.sk__source-strip span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  border: 1px solid rgba(14, 203, 129, 0.16);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.8);
  color: var(--text-secondary, #5e6673);
  font-size: 11px;
  font-weight: 600;
}

.sk__source-strip strong {
  color: var(--sk-accent-strong);
  font-size: 12px;
}

.sk__flow-strip {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--sk-border);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.95) !important;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.05);
}

.sk__flow-step {
  position: relative;
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr);
  gap: 10px;
  min-height: 64px;
  padding: 10px;
  overflow: hidden;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 12px;
  background: #f8fafc;
  opacity: 0;
  transform: translateY(8px);
  animation: skRise 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  animation-delay: var(--entry-delay, 0ms);
}

.sk__flow-step::after {
  content: "";
  position: absolute;
  inset: auto 12px 0;
  height: 3px;
  border-radius: 999px 999px 0 0;
  background: transparent;
}

.sk__flow-step > span {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 10px;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.08);
  color: #111827;
  font-size: 12px;
  font-weight: 700;
}

.sk__flow-step strong,
.sk__flow-step b,
.sk__flow-step small {
  display: block;
}

.sk__flow-step strong {
  color: #111827;
  font-size: 13px;
  font-weight: 700;
}

.sk__flow-step b {
  margin-top: 3px;
  color: #0f172a;
  font-size: 16px;
  font-weight: 700;
}

.sk__flow-step small {
  margin-top: 2px;
  color: #64748b;
  font-size: 11px;
  line-height: 1.35;
}

.sk__flow-step.is-complete {
  border-color: rgba(14, 203, 129, 0.24);
  background: linear-gradient(135deg, rgba(14, 203, 129, 0.12), rgba(255, 255, 255, 0.94));
}

.sk__flow-step.is-complete::after {
  background: var(--sk-accent);
}

.sk__flow-step.is-active {
  border-color: rgba(37, 99, 235, 0.22);
  background: linear-gradient(135deg, rgba(37, 99, 235, 0.09), rgba(255, 255, 255, 0.94));
}

.sk__flow-step.is-active::after {
  background: #2563eb;
}

.sk__route-strip {
  display: grid;
  grid-template-columns: minmax(180px, 0.32fr) minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 16px;
  background:
    radial-gradient(circle at 2% 0%, rgba(14, 203, 129, 0.12), transparent 30%),
    rgba(255, 255, 255, 0.9);
}

.sk__route-strip h3 {
  margin: 3px 0 0;
  color: var(--text-primary, #1e2329);
  font-size: 15px;
  font-weight: 700;
}

.sk__route-actions {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}

.sk__route-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 38px;
  padding: 8px 10px;
  border: 1px solid rgba(15, 159, 110, 0.14);
  border-radius: 12px;
  background: linear-gradient(135deg, rgba(236, 253, 245, 0.86), rgba(255, 255, 255, 0.9));
  color: var(--text-primary, #1e2329);
  cursor: pointer;
  font: inherit;
  text-align: left;
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}

.sk__route-btn:hover {
  border-color: rgba(14, 203, 129, 0.34);
  box-shadow: 0 8px 18px rgba(14, 203, 129, 0.08);
  transform: translateY(-1px);
}

.sk__route-btn span {
  overflow: hidden;
  color: #0f766e;
  font-size: 12px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sk__route-btn strong {
  flex: 0 0 auto;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  font-weight: 700;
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
  letter-spacing: 0;
}
.sk__header p,
.sk__today-action p,
.sk__card p {
  margin: 4px 0 0;
  font-size: var(--text-sm, 12px);
  color: var(--text-secondary, #5e6673);
}
.sk__today-action h3 { margin: 0; font-size: var(--text-xl, 18px); font-weight: 700; color: var(--text-primary, #1e2329); }
.sk__card h4 { margin: 4px 0 2px; font-size: var(--text-md, 14px); font-weight: 600; color: var(--text-primary, #1e2329); line-height: 1.45; }
.sk__panel h4 { margin: 0 0 4px; font-size: var(--text-xs, 11px); font-weight: 700; letter-spacing: 0; text-transform: uppercase; color: var(--text-secondary, #5e6673); }
.sk__modal h3 { margin: 0; font-size: var(--text-lg, 16px); font-weight: 700; color: var(--text-primary, #1e2329); }

.sk__actions,
.sk__meta,
.sk__chips,
.sk__inline { gap: 8px; flex-wrap: wrap; }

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
  letter-spacing: 0;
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

.sk__btn--phase {
  background: linear-gradient(135deg, #111827 0%, #0f766e 100%);
  box-shadow: 0 8px 22px rgba(15, 118, 110, 0.2);
}

.sk__btn--phase:hover {
  box-shadow: 0 12px 30px rgba(15, 118, 110, 0.28);
}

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
  font-weight: 700;
  letter-spacing: 0;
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

/* ── 今日行动建议 ───────────────────────────────────── */
.sk__today-action {
  position: relative;
  overflow: hidden;
  padding: 18px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 4px 22px rgba(15, 23, 42, 0.055);
}

.sk__today-action.glass-card {
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(248, 253, 251, 0.94)) !important;
  backdrop-filter: blur(14px) saturate(130%) !important;
  -webkit-backdrop-filter: blur(14px) saturate(130%) !important;
}

.sk__today-action::before {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, rgba(14, 203, 129, 0.09), transparent 30%),
    linear-gradient(rgba(14, 203, 129, 0.04) 1px, transparent 1px);
  background-size: auto, 28px 28px;
  mask-image: linear-gradient(90deg, #000, transparent 78%);
  pointer-events: none;
}

.sk__today-head,
.sk__today-grid,
.sk__today-steps,
.sk__today-details {
  position: relative;
  z-index: 1;
}

.sk__today-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.sk__today-grid {
  display: grid;
  grid-template-columns: minmax(280px, 0.8fr) minmax(0, 1.2fr);
  gap: 12px;
  margin-top: 16px;
}

.sk__today-main {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 1px solid rgba(14, 203, 129, 0.18);
  border-radius: 16px;
  background: linear-gradient(135deg, rgba(236, 253, 245, 0.88), rgba(255, 255, 255, 0.96));
  box-shadow: inset 4px 0 0 rgba(14, 203, 129, 0.82);
}

.sk__today-label {
  width: fit-content;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(14, 203, 129, 0.12);
  color: #0f766e;
  font-size: 11px;
  font-weight: 700;
}

.sk__today-main h4 {
  margin: 0;
  color: var(--text-primary, #1e2329);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.35;
}

.sk__today-main p {
  margin: 0;
  color: var(--text-secondary, #5e6673);
  font-size: 13px;
  line-height: 1.65;
}

.sk__today-tags,
.sk__today-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.sk__today-tags span {
  padding: 4px 8px;
  border: 1px solid rgba(14, 203, 129, 0.16);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
  color: var(--text-secondary, #5e6673);
  font-size: 11px;
  font-weight: 600;
}

.sk__today-actions {
  margin-top: auto;
}

.sk__today-side {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.sk__today-metric {
  min-width: 0;
  padding: 14px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.04);
}

.sk__today-metric span,
.sk__today-metric strong,
.sk__today-metric small {
  display: block;
}

.sk__today-metric span {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  font-weight: 700;
}

.sk__today-metric strong {
  margin-top: 8px;
  color: var(--text-primary, #1e2329);
  font-size: 28px;
  font-weight: 700;
  line-height: 1;
}

.sk__today-metric small {
  margin-top: 8px;
  color: var(--text-tertiary, #848e9c);
  font-size: 12px;
  line-height: 1.5;
}

.sk__today-metric--rose { border-color: rgba(220, 38, 38, 0.16); background: rgba(254, 242, 242, 0.9); }
.sk__today-metric--amber { border-color: rgba(245, 158, 11, 0.18); background: rgba(255, 251, 235, 0.92); }
.sk__today-metric--blue { border-color: rgba(37, 99, 235, 0.14); background: rgba(239, 246, 255, 0.92); }
.sk__today-metric--green { border-color: rgba(14, 203, 129, 0.16); background: rgba(236, 253, 245, 0.9); }

.sk__today-steps {
  display: grid;
  gap: 8px;
  margin-top: 14px;
}

.sk__today-steps-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.sk__today-steps-head strong {
  color: var(--text-primary, #1e2329);
  font-size: 14px;
}

.sk__today-steps-head span {
  color: var(--text-tertiary, #848e9c);
  font-size: 12px;
}

.sk__today-step {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 10px;
  align-items: center;
  padding: 10px 12px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.86);
  text-align: left;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.16s ease;
}

.sk__today-step:hover {
  transform: translateY(-1px);
  border-color: rgba(14, 203, 129, 0.24);
  box-shadow: 0 6px 16px rgba(14, 203, 129, 0.08);
}

.sk__today-step-index {
  display: grid;
  width: 26px;
  height: 26px;
  place-items: center;
  border-radius: 50%;
  background: #0ecb81;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
}

.sk__today-step-copy {
  min-width: 0;
}

.sk__today-step-copy strong,
.sk__today-step-copy small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sk__today-step-copy strong {
  color: var(--text-primary, #1e2329);
  font-size: 13px;
  font-weight: 700;
}

.sk__today-step-copy small {
  margin-top: 2px;
  color: var(--text-tertiary, #848e9c);
  font-size: 12px;
}

.sk__today-empty {
  padding: 12px;
  border: 1px dashed rgba(14, 203, 129, 0.24);
  border-radius: 12px;
  background: rgba(236, 253, 245, 0.5);
  color: var(--text-secondary, #5e6673);
  font-size: 13px;
}

.sk__today-details {
  margin-top: 12px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.72);
}

.sk__today-details summary {
  cursor: pointer;
  padding: 10px 12px;
  color: var(--text-secondary, #5e6673);
  font-size: 13px;
  font-weight: 700;
}

.sk__today-details-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding: 0 12px 12px;
}

.sk__today-details-grid div {
  padding: 10px;
  border-radius: 12px;
  background: rgba(248, 250, 252, 0.88);
}

.sk__today-details-grid strong {
  display: block;
  margin-bottom: 6px;
  color: var(--text-primary, #1e2329);
  font-size: 13px;
}

.sk__today-details-grid p {
  margin: 4px 0 0;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  line-height: 1.55;
}

.sk__analysis-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 16px;
}

.sk__schedule-recs {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 10px;
  margin-top: 16px;
  padding: 12px;
  border: 1px solid rgba(245, 158, 11, 0.18);
  border-radius: 18px;
  background: rgba(255, 251, 235, 0.74);
}

.sk__schedule-recs-head,
.sk__schedule-rec {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.sk__schedule-recs-head strong {
  color: #92400e;
  font-size: 13px;
}

.sk__schedule-recs-head span,
.sk__schedule-rec span {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.sk__schedule-rec {
  padding: 10px 12px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.78);
  border: 1px solid rgba(245, 158, 11, 0.14);
}

.sk__schedule-rec div {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 3px;
}

.sk__schedule-rec strong {
  color: var(--text-primary, #1e2329);
  font-size: 13px;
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
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.sk__filters--sticky {
  position: sticky;
  top: calc(var(--header-height, 56px) + 8px);
  z-index: 8;
  padding: 10px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.055);
}

.sk__filter-summary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 30px;
  padding: 4px 8px 4px 10px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 999px;
  background: rgba(248, 250, 252, 0.86);
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  font-weight: 600;
}

.sk__filter-summary.active {
  border-color: rgba(14, 203, 129, 0.36);
  background: rgba(14, 203, 129, 0.12);
  color: var(--sk-accent-strong);
  box-shadow: inset 3px 0 0 var(--sk-accent);
}

.sk__filter-summary button {
  border: 0;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.86);
  color: var(--sk-accent-strong);
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  padding: 3px 8px;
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

.sk__view-toggle {
  display: inline-flex;
  gap: 4px;
  padding: 4px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 999px;
  background: rgba(248, 250, 252, 0.9);
  box-shadow: inset 0 1px 2px rgba(15, 23, 42, 0.04);
}

.sk__view-btn {
  border: 0;
  border-radius: 999px;
  padding: 6px 13px;
  background: transparent;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}

.sk__view-btn:hover,
.sk__view-btn.active {
  background: #fff;
  color: #0aad6c;
  box-shadow: 0 3px 10px rgba(14, 203, 129, 0.11);
}

/* ── 看板区 ──────────────────────────────────────────── */
.sk__board {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  align-items: start;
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
  letter-spacing: 0;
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

.sk__card-stack {
  display: grid;
  gap: 8px;
}

/* ── 卡片 ────────────────────────────────────────────── */
.sk__card {
  position: relative;
  margin-top: 0;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--priority-border, rgba(15,23,42,.08));
  background:
    linear-gradient(135deg, var(--priority-bg, rgba(255, 255, 255, 0.95)), rgba(255, 255, 255, 0.96));
  box-shadow: 0 1px 4px rgba(15,23,42,.05), 0 4px 12px rgba(15,23,42,.04);
  cursor: pointer;
  opacity: 0;
  transform: translateY(8px);
  animation: skRise 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  animation-delay: var(--entry-delay, 0ms);
  transition: transform 0.18s var(--ease-out-expo, ease), box-shadow 0.18s ease, border-color 0.18s ease;
  user-select: none;
}
.sk__card::before {
  content: "";
  position: absolute;
  inset: 10px auto 10px 0;
  width: 3px;
  border-radius: 0 999px 999px 0;
  background: var(--priority-color, #64748b);
}
.sk__card:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 18px rgba(15,23,42,.10), 0 1px 4px rgba(15,23,42,.06);
  border-color: var(--priority-border, rgba(15,23,42,.13));
}
.sk__card:active { transform: translateY(0); }
.sk__card:focus-visible {
  outline: 3px solid rgba(14, 203, 129, 0.2);
  outline-offset: 2px;
}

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
  letter-spacing: 0;
  background: rgba(15,23,42,.06);
  color: var(--text-secondary, #5e6673);
  border: 1px solid transparent;
}

/* 优先级 badge 颜色（通过 inline style color 继承） */
.sk__badge--priority {
  color: var(--priority-color, #64748b);
  border-color: var(--priority-border, rgba(100, 116, 139, 0.28));
  background: var(--priority-bg, rgba(100, 116, 139, 0.1));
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

.sk__source-link {
  display: inline-flex;
  width: fit-content;
  margin-top: 8px;
  padding: 4px 9px;
  border: 1px solid rgba(15, 159, 110, 0.16);
  border-radius: 999px;
  background: rgba(236, 253, 245, 0.78);
  color: #0f766e;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  transition: background 0.16s ease, transform 0.16s ease;
}

.sk__source-link:hover {
  background: rgba(209, 250, 229, 0.92);
  transform: translateY(-1px);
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

/* ── 日历 / 表格视图 ─────────────────────────────────── */
.sk__calendar,
.sk__table-wrap {
  padding: 14px;
  border: 1px solid rgba(14, 203, 129, 0.12);
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.72);
}

.sk__calendar {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.sk__calendar-day {
  min-height: 220px;
  padding: 12px;
  border-radius: 18px;
}

.sk__calendar-head,
.sk__table-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.sk__calendar-head strong,
.sk__table-head strong {
  color: var(--text-primary, #1e2329);
  font-size: 14px;
  font-weight: 700;
}

.sk__calendar-head span,
.sk__table-head span {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.sk__calendar-head b {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  height: 28px;
  border-radius: 999px;
  background: rgba(14, 203, 129, 0.1);
  color: #0aad6c;
  font-size: 13px;
}

.sk__calendar-head div {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 3px;
}

.sk__calendar-list {
  display: grid;
  gap: 8px;
  margin-top: 12px;
}

.sk-expand-enter-active,
.sk-expand-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.sk-expand-enter-from,
.sk-expand-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.sk-card-list-enter-active,
.sk-card-list-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.sk-card-list-enter-from,
.sk-card-list-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

.sk-card-list-move {
  transition: transform 0.2s ease;
}

.sk__virtual-list {
  overflow-y: auto;
  padding-right: 4px;
  overscroll-behavior: contain;
}

.sk__calendar-list.sk__virtual-list {
  max-height: min(52vh, 420px);
}

.sk__table-body.sk__virtual-list {
  max-height: min(58vh, 560px);
}

.sk__virtual-stack {
  display: grid;
  gap: 8px;
}

.sk__virtual-list::-webkit-scrollbar {
  width: 5px;
}

.sk__virtual-list::-webkit-scrollbar-track {
  background: transparent;
}

.sk__virtual-list::-webkit-scrollbar-thumb {
  background: rgba(14, 203, 129, 0.24);
  border-radius: 999px;
}

.sk__calendar-card {
  display: grid;
  gap: 4px;
  width: 100%;
  padding: 10px;
  border: 1px solid rgba(15, 23, 42, 0.075);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.88);
  text-align: left;
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.sk__calendar-card:hover {
  transform: translateY(-1px);
  border-color: rgba(14, 203, 129, 0.22);
  box-shadow: 0 8px 18px rgba(14, 203, 129, 0.08);
}

.sk__calendar-card span,
.sk__calendar-card small,
.sk__table-row small {
  font-size: 11px;
  font-weight: 700;
}

.sk__calendar-card strong {
  color: var(--text-primary, #1e2329);
  font-size: 13px;
  line-height: 1.45;
}

.sk__calendar-card small,
.sk__table-row small {
  color: var(--text-tertiary, #848e9c);
  font-weight: 500;
}

.sk__calendar-card em {
  width: fit-content;
  margin-top: 2px;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(14, 203, 129, 0.1);
  color: #0f766e;
  font-size: 11px;
  font-style: normal;
  font-weight: 700;
}

.sk__table {
  display: grid;
  gap: 8px;
  margin-top: 12px;
}

.sk__table-body {
  display: grid;
  gap: 8px;
}

.sk__table-row {
  display: grid;
  grid-template-columns: minmax(260px, 1.6fr) minmax(90px, 0.7fr) minmax(86px, 0.55fr) minmax(90px, 0.65fr) minmax(82px, 0.55fr);
  gap: 12px;
  align-items: center;
  width: 100%;
  padding: 11px 12px;
  border: 1px solid rgba(15, 23, 42, 0.075);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.86);
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  text-align: left;
}

button.sk__table-row {
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

button.sk__table-row:hover {
  transform: translateY(-1px);
  border-color: rgba(14, 203, 129, 0.22);
  box-shadow: 0 8px 18px rgba(15, 23, 42, 0.06);
}

.sk__table-row--head {
  border-color: transparent;
  background: transparent;
  color: var(--text-tertiary, #848e9c);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0;
}

.sk__table-row span {
  min-width: 0;
}

.sk__table-row b {
  display: inline-flex;
  width: fit-content;
  margin-top: 3px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(14, 203, 129, 0.1);
  color: #0f766e;
  font-size: 11px;
  font-weight: 700;
}

.sk__table-row strong,
.sk__table-row small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sk__table-row strong {
  color: var(--text-primary, #1e2329);
  font-size: 13px;
  font-weight: 700;
}

.sk__empty-mini {
  display: grid;
  min-height: 72px;
  place-items: center;
  border: 1px dashed rgba(14, 203, 129, 0.18);
  border-radius: 14px;
  color: var(--text-tertiary, #848e9c);
  font-size: 12px;
}

@keyframes skRise {
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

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
  .sk__command,
  .sk__analysis-grid,
  .sk__board,
  .sk__calendar,
  .sk__flow-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sk__today-head,
  .sk__today-grid {
    grid-template-columns: 1fr;
  }
  .sk__today-head {
    display: grid;
  }
  .sk__today-side {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .sk__command--compact,
  .sk__command-metrics--compact { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sk__table-row {
    grid-template-columns: minmax(220px, 1.4fr) minmax(90px, 0.7fr) minmax(76px, 0.55fr);
  }
  .sk__table-row span:nth-child(4),
  .sk__table-row span:nth-child(5) { display: none; }
  .sk__header { flex-wrap: wrap; gap: 8px; }
  .sk__route-strip {
    grid-template-columns: 1fr;
  }
  .sk__route-actions {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 767px) {
  .sk {
    min-width: 0;
    max-width: 100%;
    overflow-x: hidden;
  }

  .sk__command,
  .sk__command-metrics,
  .sk__analysis-grid,
  .sk__board,
  .sk__calendar,
  .sk__flow-strip { grid-template-columns: 1fr; }
  .sk__today-action {
    padding: 14px;
    border-radius: 16px;
  }
  .sk__today-side,
  .sk__today-details-grid {
    grid-template-columns: 1fr;
  }
  .sk__today-steps-head {
    display: grid;
    gap: 4px;
  }
  .sk__today-actions > * {
    flex: 1;
  }
  .sk__command {
    padding: 18px;
    border-radius: 22px;
  }
  .sk__command--compact,
  .sk__command-metrics--compact { grid-template-columns: 1fr; }
  .sk__header,
  .sk__filters { flex-direction: column; align-items: flex-start; }
  .sk__filters--sticky {
    position: static;
    width: 100%;
    max-width: 100%;
    border-radius: 16px;
  }
  .sk__chips {
    width: 100%;
    max-width: 100%;
    flex-wrap: nowrap;
    overflow-x: auto;
    padding-bottom: 3px;
    -webkit-overflow-scrolling: touch;
  }
  .sk__chip {
    flex: 0 0 auto;
    min-height: 38px;
  }
  .sk__view-toggle {
    width: 100%;
    justify-content: space-between;
  }
  .sk__view-btn { flex: 1; }
  .sk__filter-summary {
    width: 100%;
    justify-content: space-between;
    border-radius: 12px;
  }
  .sk__route-actions {
    grid-template-columns: 1fr;
  }
  .sk__calendar,
  .sk__table-wrap {
    padding: 12px;
    border-radius: 16px;
    max-width: 100%;
    overflow: hidden;
  }
  .sk__table,
  .sk__table-body {
    min-width: 0;
    max-width: 100%;
  }
  .sk__table-row {
    grid-template-columns: 1fr;
    gap: 6px;
    min-width: 0;
    padding: 12px;
  }
  .sk__table-row--head { display: none; }
  .sk__table-row strong,
  .sk__table-row small {
    white-space: normal;
  }
  .sk__col {
    min-height: 200px;
    max-width: 100%;
  }
  .sk__card {
    min-width: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .sk__flow-step,
  .sk__card {
    animation: none;
    opacity: 1;
    transform: none;
  }
  .sk__btn,
  .sk__chip,
  .sk__route-btn,
  .sk__today-step,
  .sk__card,
  .sk__source-link,
  .sk__calendar-card,
  button.sk__table-row,
  .sk-expand-enter-active,
  .sk-expand-leave-active,
  .sk-card-list-enter-active,
  .sk-card-list-leave-active,
  .sk-card-list-move {
    transition: none;
  }
}
</style>
