<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useWorkspaceStore } from '../../stores/workspace.js'
import { saveOperationTaskSync } from '../../services/operationTaskSync.js'
import ScheduleBoard from './ScheduleBoard.vue'
import { scheduleWarningsToTasks, validateSchedule } from './scheduleUtils.js'

const props = defineProps({
  /** 由路由指定初始 tab，为空则显示全部 tab 切换 */
  initialTab: { type: String, default: '' },
})

const ws = useWorkspaceStore()

const tabOptions = [
  { key: 'products', label: '产品管理', eyebrow: 'Product Matrix', desc: '维护产品核心功能、价格体系和售卖状态，让客户跟进时信息不再散落。' },
  { key: 'customers', label: '客户管理', eyebrow: 'Customer 360', desc: '聚合下单时间、试用状态、续费意向和跟进记录，优先处理高价值客户。' },
  { key: 'operations', label: '运营工作', eyebrow: 'Operation Crew', desc: '先维护运营人员、岗位能力、考勤和晋升复盘，给监测排班提供可靠成员池。' },
  { key: 'monitoring', label: '监测排班', eyebrow: 'Monitoring Schedule', desc: '基于运营人员池安排每周监测排班、值班交接和重点监测节点。' },
]

const productTypeOptions = [
  { value: 'service', label: '服务' },
  { value: 'software', label: '软件' },
  { value: 'subscription', label: '订阅' },
  { value: 'project', label: '项目' },
]

const productStatusOptions = [
  { value: 'active', label: '在售' },
  { value: 'pilot', label: '试点' },
  { value: 'paused', label: '暂停' },
  { value: 'retired', label: '下线' },
]

const customerStatusOptions = [
  { value: 'potential', label: '潜在客户' },
  { value: 'pendingContact', label: '待联系' },
  { value: 'pendingSign', label: '待签约' },
  { value: 'trial', label: '试用中' },
  { value: 'signed', label: '已签约' },
  { value: 'active', label: '合作中' },
  { value: 'pending', label: '待推进' },
  { value: 'lost', label: '已流失' },
]

const lifecycleStatusOptions = [
  { value: 'potential', label: '潜在' },
  { value: 'pendingContact', label: '待联系' },
  { value: 'pendingSign', label: '待签约' },
  { value: 'trial', label: '试用' },
  { value: 'signed', label: '已签约' },
  { value: 'lost', label: '流失' },
]

const usageStatusOptions = [
  { value: 'notProvisioned', label: '未开通' },
  { value: 'provisionedUnused', label: '已开通未使用' },
  { value: 'lowUsage', label: '低频使用' },
  { value: 'normalUsage', label: '正常使用' },
  { value: 'highUsage', label: '高频使用' },
]

const renewalIntentOptions = [
  { value: 'interested', label: '有续费意向' },
  { value: 'watching', label: '继续观察' },
  { value: 'risk', label: '存在风险' },
  { value: 'unknown', label: '待判断' },
]

const contractPeriodOptions = [
  { value: 'month', label: '月度' },
  { value: 'quarter', label: '季度' },
  { value: 'year', label: '年度' },
  { value: 'project', label: '项目制' },
]

const paymentStatusOptions = [
  { value: '', label: '未设置' },
  { value: 'unpaid', label: '待回款' },
  { value: 'partial', label: '部分回款' },
  { value: 'paid', label: '已回款' },
]

const salesIssueStatusOptions = [
  { value: 'open', label: '待处理' },
  { value: 'solving', label: '处理中' },
  { value: 'resolved', label: '已解决' },
  { value: 'archived', label: '已归档' },
]

const staffIssueTypeOptions = [
  { value: 'quality', label: '质量问题' },
  { value: 'attendance', label: '考勤异常' },
  { value: 'collaboration', label: '协作问题' },
  { value: 'process', label: '流程问题' },
  { value: 'other', label: '其他' },
]

const productLibrarySections = [
  { key: 'introFileIds', title: '产品介绍资料', desc: '产品说明、演示稿、介绍文档等' },
  { key: 'quoteFileIds', title: '报价资料', desc: '报价单、套餐表、价格说明等' },
  { key: 'followUpFileIds', title: '客户跟进资料', desc: '跟进话术、沟通纪要、客户案例等' },
  { key: 'issueFileIds', title: '问题与解决资料', desc: '常见异议、解决方案、复盘材料等' },
]

const followStatusOptions = [
  { value: 'done', label: '已跟进' },
  { value: 'planned', label: '已计划' },
  { value: 'pending', label: '待处理' },
]

const staffStatusOptions = [
  { value: 'active', label: '在岗' },
  { value: 'leave', label: '请假' },
  { value: 'inactive', label: '停用' },
]

const priorityOptions = [
  { value: 'critical', label: '高优先级' },
  { value: 'high', label: '重点推进' },
  { value: 'medium', label: '稳步推进' },
  { value: 'low', label: '常规跟进' },
]

const currencyOptions = [
  { value: 'CNY', label: '人民币' },
  { value: 'USD', label: '美元' },
]

const billingCycleOptions = [
  { value: 'month', label: '按月' },
  { value: 'quarter', label: '按季度' },
  { value: 'year', label: '按年' },
  { value: 'project', label: '按项目' },
]

const scheduleTypeOptions = [
  { value: 'monitoring', label: '监测排班' },
]

const SENTIMENT_MONITOR_ROLE_TEMPLATE_ID = 'sentiment-monitor-specialist'

const staffRoleTemplates = [
  {
    id: SENTIMENT_MONITOR_ROLE_TEMPLATE_ID,
    label: '舆情监测专员',
    position: '舆情监测专员',
    department: '运营部',
    directManager: '侯英',
    coreResponsibilities: [
      '实时监测涉客户风险信息，并群内预警',
      '及时群内响应客户需求',
      '积极响应并落实上级交办的工作',
    ],
    compensationFactors: [
      '个人工作是否出现重大失误，或者因个人决策失误导致团队损失',
      '客户需求响应速度',
      '问题解决速度及能力',
    ],
    careerPath: ['监测专员', '监测分析师', '策略运营', '客户运营'],
    tags: ['早班OK', '危机处置', '客户对接', '文档规范'],
  },
]

const sentimentMonitorTrainingStages = [
  {
    key: 'preboarding',
    label: '岗前准备',
    desc: '把入门权限、练习群和资料包交付到位。',
    items: ['录入面部识别门锁', '进入练习工作群', '交付工作账号及常用字体库'],
  },
  {
    key: 'skills',
    label: '岗位技能培训',
    desc: '让新人先理解客户、系统、标准和完整流程。',
    items: ['熟悉客户及服务内容', '熟悉监测工作系统', '熟悉监测工作标准', '熟悉监测工作流程'],
  },
  {
    key: 'practice',
    label: '工作内容练习',
    desc: '用真实样例完成监测、专项汇报和群内报送跟练。',
    items: ['练习监测与专项汇报'],
  },
  {
    key: 'assessment',
    label: '培训考核阶段',
    desc: '确认新人能独立判断、报送、留痕和复盘。',
    items: ['完成岗位考核'],
  },
  {
    key: 'go-live',
    label: '上岗',
    desc: '进入正式排班和客户响应闭环。',
    items: ['正式上岗'],
  },
]

const externalLiaisonRules = [
  {
    title: '先回复再解决',
    scope: '客户群消息',
    desc: '客户群里出现需求、催办或风险提醒时，先确认“已收到/马上处理”，再拆解责任和方案。',
  },
  {
    title: '排查任务转内部群',
    scope: '经开区/重点监测',
    desc: '排查、重点监测和资料核对可先转内部群协同，避免在客户群里暴露未确认过程。',
  },
  {
    title: '报告类问题升级',
    scope: '报告/无法解决',
    desc: '涉及正式报告、口径确认或一线无法解决的问题，及时升级给侯英并补清背景材料。',
  },
  {
    title: '称呼与周期材料',
    scope: '外联礼仪',
    desc: '客户称呼按对方职务走；月度宣传统计、日报台账等周期材料提前留痕和提醒。',
  },
]

const fallbackShiftTemplates = [
  { id: 'early-late-1', name: '早晚班 1', shiftType: 'earlyLate', time: '07:00-09:00 / 18:00-22:00' },
  { id: 'early-late-2', name: '早晚班 2', shiftType: 'earlyLate', time: '07:00-09:00 / 18:00-22:00' },
  { id: 'early-late-3', name: '早晚班 3', shiftType: 'earlyLate', time: '07:00-09:00 / 18:00-22:00' },
  { id: 'day-1', name: '白班 1', shiftType: 'day', time: '09:00-18:00' },
  { id: 'day-2', name: '白班 2', shiftType: 'day', time: '09:00-18:00' },
  { id: 'day-3', name: '白班 3', shiftType: 'day', time: '09:00-18:00' },
  { id: 'day-4', name: '白班 4', shiftType: 'day', time: '09:00-18:00' },
  { id: 'day-5', name: '白班 5', shiftType: 'day', time: '09:00-18:00' },
]

const SHIFT_TEMPLATE_STORAGE_KEY = 'xy-pr-shift-templates-v1'

function normalizeShiftTemplate(template = {}, index = 0) {
  const fallback = fallbackShiftTemplates[index] || {}
  const name = String(template.name || fallback.name || `班次 ${index + 1}`).trim()
  const shiftType = String(template.shiftType || fallback.shiftType || 'custom').trim()
  return {
    id: String(template.id || fallback.id || `custom-template-${index + 1}-${nowStamp()}`).trim(),
    name,
    shiftType: ['earlyLate', 'day', 'custom'].includes(shiftType) ? shiftType : 'custom',
    time: String(template.time || fallback.time || '').trim(),
    description: String(template.description || fallback.description || '').trim(),
  }
}

function loadStoredShiftTemplates() {
  if (typeof window === 'undefined') return fallbackShiftTemplates.map((item, index) => normalizeShiftTemplate(item, index))
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SHIFT_TEMPLATE_STORAGE_KEY) || '[]')
    if (Array.isArray(parsed) && parsed.length) {
      return parsed.map((item, index) => normalizeShiftTemplate(item, index)).filter((item) => item.name)
    }
  } catch {
    // Ignore damaged local template data and fall back to the default template set.
  }
  return fallbackShiftTemplates.map((item, index) => normalizeShiftTemplate(item, index))
}

const activeTab = ref('products')
const loading = ref(false)
const feedback = reactive({ type: '', text: '' })
const shiftTemplateDrafts = ref(loadStoredShiftTemplates())
const activeShiftTemplates = computed(() => (
  shiftTemplateDrafts.value.length
    ? shiftTemplateDrafts.value
    : fallbackShiftTemplates.map((item, index) => normalizeShiftTemplate(item, index))
))

/** 通过 prop 锁定 tab 时，隐藏 tab 栏，直接显示指定板块 */
const isSingleTab = computed(() => props.initialTab && tabOptions.some(t => t.key === props.initialTab))
const activeTabMeta = computed(() => tabOptions.find(t => t.key === activeTab.value) || tabOptions[0])

// prop 驱动 activeTab
if (props.initialTab) activeTab.value = props.initialTab
watch(() => props.initialTab, (val) => {
  if (val) activeTab.value = val
})

const store = reactive({
  products: [],
  customers: [],
  staff: [],
  schedules: [],
  lastUpdated: {
    products: null,
    customers: null,
    staff: null,
    schedule: null,
    attendance: null,
  },
})

const pending = reactive({
  products: false,
  customers: false,
  staff: false,
  monitoring: false,
  operations: false,
})

const filters = reactive({
  products: { keyword: '', status: '', type: '' },
  customers: { keyword: '', status: '', renewalIntent: '', trialOnly: false },
  monitoring: { keyword: '' },
  operations: { keyword: '', status: '', priority: '' },
})

const selections = reactive({
  productId: null,
  customerId: null,
  staffId: null,
  monitoringScheduleId: null,
  operationsScheduleId: null,
})

const drafts = reactive({
  product: createEmptyProduct(),
  customer: createEmptyCustomer(),
  staff: createEmptyStaff(),
  monitoringSchedule: createEmptySchedule('monitoring'),
  operationsSchedule: createEmptySchedule('operations'),
  attendanceReport: createEmptyAttendanceReport(currentMonthString()),
})

const staffTrainingProgress = computed(() => trainingProgressSummary(drafts.staff))

const staffTrainingStages = computed(() =>
  sentimentMonitorTrainingStages.map((stage, index) => {
    const items = getTrainingStageItems(drafts.staff.trainingChecklist, stage.key)
    const done = items.filter((item) => item.done).length
    const total = items.length
    return {
      ...stage,
      index,
      items,
      done,
      total,
      percent: total ? Math.round((done / total) * 100) : 0,
      statusLabel: !total ? '待配置' : done === total ? '已完成' : done > 0 ? '进行中' : '未开始',
    }
  }),
)

const attendanceControls = reactive({
  month: currentMonthString(),
  loading: false,
  saving: false,
})

const holidayRotation = reactive({
  monitoring: {
    dates: '',
    loading: false,
    result: null,
  },
  operations: {
    dates: '',
    loading: false,
    result: null,
  },
})

function cloneDeep(value) {
  return JSON.parse(JSON.stringify(value))
}

function nowStamp() {
  return Date.now().toString(36)
}

function todayString() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function currentMonthString() {
  return todayString().slice(0, 7)
}

function normalizeTextList(values, fallback = []) {
  const result = Array.isArray(values)
    ? values.map((item) => String(item ?? '').trim()).filter(Boolean)
    : []
  return result.length ? result : fallback
}

function createTrainingChecklist() {
  return sentimentMonitorTrainingStages.flatMap((stage) =>
    stage.items.map((item, index) => ({
      id: `${stage.key}-${index + 1}`,
      stageKey: stage.key,
      stageLabel: stage.label,
      item,
      done: false,
      notes: '',
    })),
  )
}

function normalizeTrainingChecklist(values, fallback = createTrainingChecklist()) {
  const source = Array.isArray(values) && values.length ? values : fallback
  return source.map((entry, index) => {
    const stage = sentimentMonitorTrainingStages.find((item) => item.key === entry?.stageKey)
      || sentimentMonitorTrainingStages.find((item) => item.label === entry?.stageLabel)
      || sentimentMonitorTrainingStages[0]
    return {
      id: String(entry?.id || `${stage.key}-${index + 1}`),
      stageKey: stage.key,
      stageLabel: String(entry?.stageLabel || stage.label),
      item: String(entry?.item || entry?.text || '').trim(),
      done: Boolean(entry?.done),
      notes: String(entry?.notes || '').trim(),
    }
  }).filter((entry) => entry.item)
}

function getTrainingStageItems(checklist, stageKey) {
  return (Array.isArray(checklist) ? checklist : []).filter((entry) => entry?.stageKey === stageKey)
}

function trainingProgressSummary(staff = drafts.staff) {
  const checklist = normalizeTrainingChecklist(staff?.trainingChecklist, [])
  const total = checklist.length
  const done = checklist.filter((item) => item.done).length
  return {
    total,
    done,
    percent: total ? Math.round((done / total) * 100) : 0,
  }
}

function normalizeUsageStatus(value, isTrial = false) {
  const status = String(value || '').trim()
  if (['notProvisioned', 'provisionedUnused', 'lowUsage', 'normalUsage', 'highUsage'].includes(status)) return status
  if (['active', 'using'].includes(status)) return 'normalUsage'
  if (status === 'trial' || isTrial) return 'lowUsage'
  if (status === 'idle') return 'provisionedUnused'
  return 'notProvisioned'
}

function splitDateList(value) {
  return String(value || '')
    .split(/[,\n，、;；\s]+/)
    .map((item) => item.trim())
    .filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item))
}

function addDays(dateText, days) {
  if (!dateText) return ''
  const date = new Date(`${dateText}T00:00:00`)
  if (Number.isNaN(date.getTime())) return ''
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function getWeekdayLabel(dateText) {
  if (!dateText) return ''
  const date = new Date(`${dateText}T00:00:00`)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('zh-CN', { weekday: 'short' }).replace('周', '星期')
}

function getThisWeekRange() {
  const date = new Date()
  const day = date.getDay() || 7
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() - day + 1)
  const weekStart = date.toISOString().slice(0, 10)
  const weekEnd = addDays(weekStart, 6)
  return { weekStart, weekEnd }
}

function formatDateLabel(dateText) {
  if (!dateText) return '未设置'
  const date = new Date(`${dateText}T00:00:00`)
  if (Number.isNaN(date.getTime())) return dateText
  return date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric', weekday: 'short' })
}

function formatDateTime(value) {
  if (!value) return '未同步'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function daysUntil(dateText) {
  if (!dateText) return Number.POSITIVE_INFINITY
  const target = new Date(`${dateText}T00:00:00`)
  if (Number.isNaN(target.getTime())) return Number.POSITIVE_INFINITY
  const today = new Date(`${todayString()}T00:00:00`)
  return Math.ceil((target.getTime() - today.getTime()) / 86400000)
}

function formatPrice(price) {
  const amount = Number(price?.amount)
  if (!Number.isFinite(amount)) return '未配置'
  const currency = price?.currency === 'USD' ? '$' : '¥'
  const cycleMap = { month: '/ 月', quarter: '/ 季', year: '/ 年', project: '/ 项目' }
  return `${currency}${amount.toLocaleString('zh-CN')}${cycleMap[price?.billingCycle] || ''}`
}

function formatQuoteHistoryAmount(entry) {
  const amount = Number(entry?.amount)
  if (!Number.isFinite(amount)) return '未填金额'
  const currency = entry?.currency === 'USD' ? '$' : '¥'
  const cycleMap = { month: '/ 月', quarter: '/ 季', year: '/ 年', project: '/ 项目' }
  return `${currency}${amount.toLocaleString('zh-CN')}${cycleMap[entry?.billingCycle] || ''}`
}

function formatPercent(value) {
  const number = Number(value)
  return Number.isFinite(number) ? `${number}%` : '0%'
}

function scheduleDisplayName(kind) {
  return kind === 'monitoring' ? '监测排班' : '历史排班'
}

function showFeedback(type, text) {
  feedback.type = type
  feedback.text = text
  if (typeof window !== 'undefined') {
    window.clearTimeout(showFeedback.timer)
    showFeedback.timer = window.setTimeout(() => {
      feedback.type = ''
      feedback.text = ''
    }, 4000)
  }
}

function createEmptyProductLibrary() {
  return {
    introFileIds: [''],
    quoteFileIds: [''],
    followUpFileIds: [''],
    issueFileIds: [''],
  }
}

function createEmptySalesIssue() {
  return {
    id: `issue-${nowStamp()}`,
    title: '',
    scenario: '',
    customerId: '',
    solution: '',
    owner: '',
    status: 'open',
    createdAt: todayString(),
  }
}

function createEmptyProduct() {
  return {
    id: '',
    name: '',
    type: 'service',
    status: 'active',
    description: '',
    mainFunctions: [''],
    priceCode: '',
    price: {
      amount: '',
      currency: 'CNY',
      billingCycle: 'month',
      notes: '',
      version: '',
      validFrom: '',
      validUntil: '',
    },
    quoteFileIds: [],
    quoteHistory: [],
    library: createEmptyProductLibrary(),
    salesIssues: [createEmptySalesIssue()],
  }
}

function snapshotQuote(price) {
  return {
    id: `quote-${nowStamp()}`,
    version: String(price?.version || '').trim(),
    validFrom: String(price?.validFrom || '').trim(),
    validUntil: String(price?.validUntil || '').trim(),
    amount: String(price?.amount ?? '').trim() === '' ? null : Number(price.amount),
    currency: price?.currency || 'CNY',
    billingCycle: price?.billingCycle || 'month',
    notes: String(price?.notes || '').trim(),
    archivedAt: todayString(),
  }
}

function createEmptyFollowUp() {
  return {
    id: `follow-${nowStamp()}`,
    date: todayString(),
    contactDate: todayString(),
    result: '',
    feedback: '',
    nextStep: '',
    nextAction: '',
    notes: '',
    owner: '',
    status: 'planned',
    intent: '',
    productId: '',
  }
}

function createEmptyProductRelation(productId = '') {
  return {
    id: `relation-${nowStamp()}`,
    productId,
    lifecycleStatus: 'potential',
    usageStatus: 'notProvisioned',
    trialStart: '',
    trialEnd: '',
    purchaseNeeds: ['product'],
    renewalIntent: 'unknown',
    feedback: '',
  }
}

function createEmptyContract() {
  return {
    id: `contract-${nowStamp()}`,
    productIds: [],
    periodType: 'year',
    startDate: todayString(),
    endDate: '',
    amount: '',
    serviceItems: [''],
    paymentStatus: '',
  }
}

function createEmptyCustomer() {
  return {
    id: '',
    name: '',
    contact: '',
    phone: '',
    email: '',
    owner: '',
    contactName: '',
    contactPhone: '',
    orderDate: todayString(),
    products: [],
    productRelations: [],
    contracts: [createEmptyContract()],
    isTrial: false,
    trialStartDate: '',
    trialEndDate: '',
    status: 'pending',
    renewalIntent: 'unknown',
    followUpRecords: [createEmptyFollowUp()],
  }
}

function createEmptyStaff() {
  return {
    id: '',
    name: '',
    position: '',
    department: '',
    directManager: '',
    entryDate: todayString(),
    probationDate: '',
    status: 'active',
    roleTemplateId: '',
    strengths: [''],
    focusAreas: [''],
    capableModules: [''],
    tags: [],
    coreResponsibilities: [''],
    compensationFactors: [''],
    careerPath: [''],
    trainingChecklist: createTrainingChecklist(),
    workStatus: {
      currentFocus: '',
      currentProjects: [''],
      progressSummary: '',
      blockers: '',
      priority: 'medium',
    },
    performance: {
      month: currentMonthString(),
      score: 0,
      metrics: {
        reportCount: 0,
        alertAccuracy: 0,
        responseTime: '',
      },
      notes: '',
    },
    attendance: {
      month: currentMonthString(),
      workDays: 22,
      actualDays: 22,
      lateCount: 0,
      absenceCount: 0,
      leaveDays: 0,
    },
    direction: {
      personalWish: '',
      managerExpectation: '',
      nextReviewDate: '',
    },
    onboarding: {
      trainingStatus: '',
      adaptationStatus: '',
      abilityMatch: '',
      proposedRole: '',
    },
    issues: [createEmptyStaffIssue()],
    promotion: {
      currentLevel: '',
      targetLevel: '',
      progress: 0,
      nextReview: '',
      requirements: [''],
    },
  }
}

function createEmptyStaffIssue() {
  return {
    id: `staff-issue-${nowStamp()}`,
    date: todayString(),
    type: 'quality',
    description: '',
    impact: '',
    resolution: '',
    performanceImpact: '',
  }
}

function createEmptyAttendanceReport(month = currentMonthString()) {
  return {
    id: `attendance-${month}`,
    month,
    legalWorkDays: 0,
    generatedAt: '',
    updatedAt: '',
    rows: [],
  }
}

function getShiftTemplates() {
  return activeShiftTemplates.value.length
    ? activeShiftTemplates.value
    : fallbackShiftTemplates.map((item, index) => normalizeShiftTemplate(item, index))
}

function createEmptyShift(index = 0) {
  const template = getShiftTemplates()[index] || { id: `custom-${index}`, name: `班次 ${index + 1}`, shiftType: 'custom', time: '', description: '' }
  return {
    id: `${template.id}-${nowStamp()}`,
    name: template.name,
    shiftType: template.shiftType,
    time: template.time,
    staff: '',
    staffId: '',
    staffName: '',
    role: '',
    notes: '',
    description: template.description || '',
  }
}

function createEmptyScheduleDay(dateText = '', index = 0) {
  return {
    id: `day-${index}-${nowStamp()}`,
    date: dateText,
    dayName: getWeekdayLabel(dateText),
    handoverNotes: '',
    shifts: getShiftTemplates().map((_, shiftIndex) => createEmptyShift(shiftIndex)),
  }
}

function createWeeklyScheduleDays(weekStart = getThisWeekRange().weekStart) {
  return Array.from({ length: 7 }, (_, index) => createEmptyScheduleDay(addDays(weekStart, index), index))
}

function createEmptySchedule(scheduleType = 'monitoring') {
  const range = getThisWeekRange()
  const days = createWeeklyScheduleDays(range.weekStart)
  return {
    id: '',
    scheduleType,
    summary: '',
    weekStart: range.weekStart,
    weekEnd: range.weekEnd,
    days,
    shifts: days,
    warnings: [],
  }
}

function normalizeShiftForDraft(shift = {}, index = 0) {
  const template = getShiftTemplates()[index] || {}
  const staffName = shift.staffName || shift.staff || ''
  return {
    ...createEmptyShift(index),
    ...shift,
    id: shift.id || `${template.id || `shift-${index}`}-${nowStamp()}`,
    name: shift.name || template.name || `班次 ${index + 1}`,
    shiftType: shift.shiftType || template.shiftType || 'custom',
    time: shift.time || template.time || '',
    staff: staffName,
    staffName,
    staffId: shift.staffId || '',
    role: shift.role || '',
    notes: shift.notes || '',
    description: shift.description || '',
  }
}

function normalizeScheduleDayForDraft(day = {}, index = 0, weekStart = '') {
  const date = day.date || addDays(weekStart, index)
  const explicitShifts = Array.isArray(day.shifts) ? day.shifts : []
  const templates = getShiftTemplates()
  const shifts = templates.map((_, shiftIndex) => {
    const existing = explicitShifts[shiftIndex] || {}
    return normalizeShiftForDraft(existing, shiftIndex)
  })
  if (explicitShifts.length > templates.length) {
    shifts.push(...explicitShifts.slice(templates.length).map((shift, shiftIndex) => (
      normalizeShiftForDraft(shift, templates.length + shiftIndex)
    )))
  }
  return {
    id: day.id || `day-${index}-${nowStamp()}`,
    date,
    dayName: day.dayName || getWeekdayLabel(date),
    handoverNotes: day.handoverNotes || '',
    shifts,
  }
}

function normalizeScheduleForDraft(schedule = {}, scheduleType = 'monitoring') {
  const range = getThisWeekRange()
  const weekStart = schedule.weekStart || range.weekStart
  const sourceDays = Array.isArray(schedule.days) && schedule.days.length
    ? schedule.days
    : Array.isArray(schedule.shifts) && schedule.shifts.length
      ? schedule.shifts
      : createWeeklyScheduleDays(weekStart)
  const days = Array.from({ length: 7 }, (_, index) => (
    normalizeScheduleDayForDraft(sourceDays[index] || {}, index, weekStart)
  ))
  return {
    ...createEmptySchedule(scheduleType),
    ...cloneDeep(schedule),
    scheduleType,
    weekStart,
    weekEnd: schedule.weekEnd || addDays(weekStart, 6),
    days,
    shifts: days,
    warnings: Array.isArray(schedule.warnings) ? schedule.warnings : [],
  }
}

function ensureProductLibrary(product = {}) {
  const library = product.library && typeof product.library === 'object' ? product.library : {}
  const next = createEmptyProductLibrary()
  for (const section of productLibrarySections) {
    const values = Array.isArray(library[section.key])
      ? library[section.key]
      : section.key === 'quoteFileIds' && Array.isArray(product.quoteFileIds)
        ? product.quoteFileIds
        : []
    next[section.key] = values.length ? [...values] : ['']
  }
  return next
}

function normalizeProductForDraft(product = {}) {
  const next = {
    ...createEmptyProduct(),
    ...cloneDeep(product),
  }
  next.mainFunctions = Array.isArray(next.mainFunctions) && next.mainFunctions.length ? next.mainFunctions : ['']
  next.price = {
    ...createEmptyProduct().price,
    ...(next.price || {}),
  }
  next.library = ensureProductLibrary(next)
  next.quoteFileIds = normalizeTextList(next.library.quoteFileIds, [])
  next.salesIssues = Array.isArray(next.salesIssues) && next.salesIssues.length
    ? next.salesIssues.map((item) => ({ ...createEmptySalesIssue(), ...item }))
    : [createEmptySalesIssue()]
  return next
}

function normalizeCustomerRelations(customer = {}) {
  const explicit = Array.isArray(customer.productRelations) ? customer.productRelations : []
  if (explicit.length) {
    return explicit.map((item) => ({
      ...item,
      usageStatus: normalizeUsageStatus(item.usageStatus, customer.isTrial),
    }))
  }
  const products = Array.isArray(customer.products) ? customer.products : []
  return products.map((productId) => ({
    ...createEmptyProductRelation(productId),
    lifecycleStatus: customer.status || (customer.isTrial ? 'trial' : 'potential'),
    usageStatus: normalizeUsageStatus('', customer.isTrial),
    trialStart: customer.trialStartDate || '',
    trialEnd: customer.trialEndDate || '',
    renewalIntent: customer.renewalIntent || 'unknown',
  }))
}

function normalizeCustomerForDraft(customer = {}) {
  const next = {
    ...createEmptyCustomer(),
    ...cloneDeep(customer),
  }
  next.contact = next.contact || next.contactName || ''
  next.phone = next.phone || next.contactPhone || ''
  next.contactName = next.contactName || next.contact || ''
  next.contactPhone = next.contactPhone || next.phone || ''
  next.productRelations = normalizeCustomerRelations(next)
    .map((item) => ({
      ...createEmptyProductRelation(item.productId),
      ...item,
      purchaseNeeds: Array.isArray(item.purchaseNeeds) && item.purchaseNeeds.length ? item.purchaseNeeds : [''],
    }))
  next.products = [...new Set([
    ...(Array.isArray(next.products) ? next.products : []),
    ...next.productRelations.map((item) => item.productId).filter(Boolean),
  ])]
  next.contracts = Array.isArray(next.contracts) && next.contracts.length
    ? next.contracts.map((item) => ({
      ...createEmptyContract(),
      ...item,
      productIds: Array.isArray(item.productIds) ? item.productIds : [],
      serviceItems: Array.isArray(item.serviceItems) && item.serviceItems.length ? item.serviceItems : [''],
    }))
    : [createEmptyContract()]
  next.followUpRecords = Array.isArray(next.followUpRecords) && next.followUpRecords.length
    ? next.followUpRecords.map((item) => ({ ...createEmptyFollowUp(), ...item }))
    : [createEmptyFollowUp()]
  return next
}

function normalizeStaffForDraft(staff = {}) {
  const empty = createEmptyStaff()
  const next = {
    ...empty,
    ...cloneDeep(staff),
  }
  next.workStatus = {
    ...empty.workStatus,
    ...(next.workStatus || {}),
    currentProjects: Array.isArray(next.workStatus?.currentProjects) && next.workStatus.currentProjects.length
      ? next.workStatus.currentProjects
      : [''],
  }
  next.performance = {
    ...empty.performance,
    ...(next.performance || {}),
    metrics: {
      ...empty.performance.metrics,
      ...(next.performance?.metrics || {}),
    },
  }
  next.attendance = {
    ...empty.attendance,
    ...(next.attendance || {}),
  }
  next.promotion = {
    ...empty.promotion,
    ...(next.promotion || {}),
    requirements: Array.isArray(next.promotion?.requirements) && next.promotion.requirements.length
      ? next.promotion.requirements
      : [''],
  }
  next.strengths = Array.isArray(next.strengths) && next.strengths.length ? next.strengths : ['']
  next.focusAreas = Array.isArray(next.focusAreas) && next.focusAreas.length ? next.focusAreas : ['']
  next.capableModules = Array.isArray(next.capableModules) && next.capableModules.length ? next.capableModules : ['']
  next.tags = Array.isArray(next.tags) ? next.tags.map((tag) => String(tag || '').trim()).filter(Boolean) : []
  next.roleTemplateId = String(next.roleTemplateId || '').trim()
  next.directManager = String(next.directManager || '').trim()
  next.coreResponsibilities = Array.isArray(next.coreResponsibilities) && next.coreResponsibilities.length ? next.coreResponsibilities : ['']
  next.compensationFactors = Array.isArray(next.compensationFactors) && next.compensationFactors.length ? next.compensationFactors : ['']
  next.careerPath = Array.isArray(next.careerPath) && next.careerPath.length ? next.careerPath : ['']
  next.trainingChecklist = normalizeTrainingChecklist(next.trainingChecklist)
  next.direction = {
    ...empty.direction,
    ...(next.direction || {}),
  }
  next.onboarding = {
    ...empty.onboarding,
    ...(next.onboarding || {}),
  }
  next.issues = Array.isArray(next.issues) && next.issues.length
    ? next.issues.map((item) => ({ ...createEmptyStaffIssue(), ...item }))
    : [createEmptyStaffIssue()]
  return next
}

function normalizeAttendanceReportForDraft(report = {}, month = attendanceControls?.month || currentMonthString()) {
  const next = {
    ...createEmptyAttendanceReport(month),
    ...cloneDeep(report || {}),
  }
  next.month = next.month || month
  next.rows = Array.isArray(next.rows) ? next.rows.map((row, index) => ({
    id: row.id || `attendance-row-${index}-${nowStamp()}`,
    staffId: row.staffId || '',
    name: row.name || '',
    position: row.position || '',
    scheduledDays: Number(row.scheduledDays || 0),
    scheduledShifts: Number(row.scheduledShifts || 0),
    actualDays: Number(row.actualDays || 0),
    restDays: Number(row.restDays || 0),
    legalWorkDays: Number(row.legalWorkDays || next.legalWorkDays || 0),
    lateCount: Number(row.lateCount || 0),
    absenceCount: Number(row.absenceCount || 0),
    leaveDays: Number(row.leaveDays || 0),
    notes: row.notes || '',
  })) : []
  return next
}

function extractItems(payload, key) {
  if (Array.isArray(payload?.data?.items)) return payload.data.items
  if (Array.isArray(payload?.[key])) return payload[key]
  return []
}

async function requestJson(url, options = {}) {
  const headers = { ...(options.headers || {}) }
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }
  const response = await fetch(url, {
    credentials: 'include',
    ...options,
    headers,
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok || payload?.ok === false) {
    throw new Error(payload?.error || `请求失败（${response.status}）`)
  }
  return payload
}

const productMap = computed(() => new Map(store.products.map((item) => [item.id, item])))

const monitoringSchedules = computed(() =>
  [...store.schedules]
    .filter((item) => item.scheduleType === 'monitoring')
    .sort((a, b) => String(b.weekStart || '').localeCompare(String(a.weekStart || ''))),
)

const monitoringScheduleWarnings = computed(() => validateSchedule(drafts.monitoringSchedule.days, store.staff))
const savedScheduleWarnings = computed(() => store.schedules.flatMap((schedule) => (
  Array.isArray(schedule.warnings)
    ? schedule.warnings.map((warning) => ({ ...warning, schedule }))
    : []
)))
const highSeverityScheduleWarnings = computed(() => savedScheduleWarnings.value.filter((item) => (
  item.schedule?.scheduleType === 'monitoring' && ['danger', 'warning'].includes(item.severity)
)))

const filteredProducts = computed(() =>
  store.products.filter((item) => {
    const keyword = filters.products.keyword.trim()
    const inKeyword = !keyword || [item.name, item.description, ...(item.mainFunctions || [])].join(' ').toLowerCase().includes(keyword.toLowerCase())
    const inStatus = !filters.products.status || item.status === filters.products.status
    const inType = !filters.products.type || item.type === filters.products.type
    return inKeyword && inStatus && inType
  }),
)

const filteredCustomers = computed(() =>
  store.customers.filter((item) => {
    const keyword = filters.customers.keyword.trim()
    const inKeyword = !keyword || [item.name, item.contact, item.email, item.phone].join(' ').toLowerCase().includes(keyword.toLowerCase())
    const inStatus = !filters.customers.status || item.status === filters.customers.status
    const inIntent = !filters.customers.renewalIntent || item.renewalIntent === filters.customers.renewalIntent
    const inTrial = !filters.customers.trialOnly || item.isTrial
    return inKeyword && inStatus && inIntent && inTrial
  }),
)

const productCustomerMatrix = computed(() =>
  store.products.map((product) => {
    const relations = store.customers
      .map((customer) => {
        const explicit = Array.isArray(customer.productRelations)
          ? customer.productRelations.find((relation) => relation.productId === product.id)
          : null
        if (explicit) return { customer, relation: explicit }
        if ((customer.products || []).includes(product.id)) {
          return {
            customer,
            relation: {
              lifecycleStatus: customer.status || (customer.isTrial ? 'trial' : 'potential'),
              usageStatus: customer.isTrial ? 'trial' : 'unknown',
              renewalIntent: customer.renewalIntent || 'unknown',
            },
          }
        }
        return null
      })
      .filter(Boolean)

    const countBy = (predicate) => relations.filter(({ relation, customer }) => predicate(relation, customer)).length
    return {
      product,
      total: relations.length,
      signed: countBy((relation) => ['signed', 'active'].includes(relation.lifecycleStatus)),
      trial: countBy((relation, customer) => relation.lifecycleStatus === 'trial' || relation.usageStatus === 'trial' || customer.isTrial),
      intent: countBy((relation, customer) => ['potential', 'pendingContact', 'pendingSign'].includes(relation.lifecycleStatus) || ['interested', 'watching'].includes(relation.renewalIntent || customer.renewalIntent)),
      pendingContact: countBy((relation) => relation.lifecycleStatus === 'pendingContact'),
      actualUsage: countBy((relation) => ['normalUsage', 'highUsage'].includes(normalizeUsageStatus(relation.usageStatus))),
    }
  }),
)

const filteredMonitoringSchedules = computed(() =>
  monitoringSchedules.value.filter((item) => {
    const keyword = filters.monitoring.keyword.trim().toLowerCase()
    if (!keyword) return true
    return [item.summary, item.weekStart, item.weekEnd].join(' ').toLowerCase().includes(keyword)
  }),
)

const filteredStaff = computed(() =>
  store.staff.filter((item) => {
    const keyword = filters.operations.keyword.trim()
    const inKeyword = !keyword || [item.name, item.position, item.department, item.workStatus?.currentFocus].join(' ').toLowerCase().includes(keyword.toLowerCase())
    const inStatus = !filters.operations.status || item.status === filters.operations.status
    const inPriority = !filters.operations.priority || item.workStatus?.priority === filters.operations.priority
    return inKeyword && inStatus && inPriority
  }),
)

const workbenchSummary = computed(() => ({
  productCount: store.products.length,
  customerCount: store.customers.length,
  trialCount: store.customers.filter((item) => item.isTrial).length,
  staffCount: store.staff.filter((item) => item.status === 'active').length,
}))

function optionLabel(options, value, fallback = '未设置') {
  return options.find((item) => item.value === value)?.label || fallback
}

function percentOf(value, total) {
  if (!total) return 0
  return Math.round((Number(value || 0) / total) * 100)
}

function createChartItem(label, value, total, tone = 'mint', hint = '') {
  return {
    label,
    value,
    tone,
    hint,
    percent: percentOf(value, total),
  }
}

const currentStats = computed(() => {
  if (activeTab.value === 'products') {
    const pricedCount = store.products.filter((item) => Number.isFinite(Number(item.price?.amount))).length
    const activeCount = store.products.filter((item) => item.status === 'active').length
    const customerCoverage = new Set(store.customers.flatMap((item) => item.products || []))
    return [
      { label: '产品总数', value: store.products.length, tone: 'mint' },
      { label: '在售产品', value: activeCount, tone: 'green' },
      { label: '已配置报价', value: pricedCount, tone: 'gold' },
      { label: '被客户引用', value: customerCoverage.size, tone: 'blue' },
    ]
  }
  if (activeTab.value === 'customers') {
    const trialCount = store.customers.filter((item) => item.isTrial).length
    const interestedCount = store.customers.filter((item) => item.renewalIntent === 'interested').length
    const dueCount = store.customers.filter((item) => {
      const latest = getLatestFollowUp(item)
      return latest && daysUntil(latest.date) <= 3
    }).length
    return [
      { label: '客户总数', value: store.customers.length, tone: 'mint' },
      { label: '试用中', value: trialCount, tone: 'blue' },
      { label: '续费意向强', value: interestedCount, tone: 'green' },
      { label: '近期需跟进', value: dueCount, tone: 'gold' },
    ]
  }
  if (activeTab.value === 'monitoring') {
    return [
      { label: '监测排班', value: monitoringSchedules.value.length, tone: 'mint' },
      { label: '本周班次', value: sumScheduleShifts(monitoringSchedules.value), tone: 'green' },
      { label: '交接备注', value: countHandoverNotes(monitoringSchedules.value), tone: 'gold' },
      { label: '待看提醒', value: reminderCards.value.filter((item) => item.tab === 'monitoring').length, tone: 'blue' },
    ]
  }
  return [
    { label: '运营同事', value: store.staff.length, tone: 'mint' },
    { label: '待处理阻塞', value: store.staff.filter((item) => item.workStatus?.blockers).length, tone: 'gold' },
    { label: '晋升复盘', value: store.staff.filter((item) => daysUntil(item.promotion?.nextReview) <= 30).length, tone: 'blue' },
    { label: '可排班成员', value: store.staff.filter((item) => item.status === 'active').length, tone: 'green' },
  ]
})

const activeTabActionLabel = computed(() => ({
  products: '新建产品',
  customers: '新增客户',
  operations: '新增人员',
  monitoring: '新增排班',
}[activeTab.value] || '新建记录'))

const activeTabRecordCount = computed(() => ({
  products: filteredProducts.value.length,
  customers: filteredCustomers.value.length,
  operations: filteredStaff.value.length,
  monitoring: filteredMonitoringSchedules.value.length,
}[activeTab.value] || 0))

const workbenchFlow = computed(() => [
  {
    key: 'products',
    label: '资料底座',
    value: workbenchSummary.value.productCount,
    desc: '产品报价与资料库',
    tone: 'mint',
  },
  {
    key: 'customers',
    label: '客户推进',
    value: workbenchSummary.value.customerCount,
    desc: `${workbenchSummary.value.trialCount} 个试用跟进`,
    tone: 'blue',
  },
  {
    key: 'operations',
    label: '人员池',
    value: workbenchSummary.value.staffCount,
    desc: '在岗可排班成员',
    tone: 'green',
  },
  {
    key: 'monitoring',
    label: '监测排班',
    value: sumScheduleShifts(monitoringSchedules.value),
    desc: `${monitoringSchedules.value.length} 个周表`,
    tone: 'gold',
  },
])

const workbenchTabs = computed(() =>
  tabOptions.map((tab) => {
    const countMap = {
      products: store.products.length,
      customers: store.customers.length,
      operations: store.staff.length,
      monitoring: monitoringSchedules.value.length,
    }
    const reminderCount = reminderCards.value.filter((item) => item.tab === tab.key).length
    return {
      ...tab,
      count: countMap[tab.key] || 0,
      status: reminderCount ? `${reminderCount} 条提醒` : '状态稳定',
    }
  }),
)

const managementOverview = computed(() => {
  const snapshot = taskBoardSnapshot.value

  if (activeTab.value === 'products') {
    const total = Math.max(store.products.length, 1)
    const statusItems = productStatusOptions.map((option) => createChartItem(
      option.label,
      store.products.filter((item) => item.status === option.value).length,
      total,
      option.value === 'active' ? 'green' : option.value === 'pilot' ? 'blue' : option.value === 'paused' ? 'gold' : 'danger',
    ))
    const materialReady = store.products.filter((item) => {
      const library = item.library || {}
      return productLibrarySections.some((section) => Array.isArray(library[section.key]) && library[section.key].length)
    }).length

    return {
      insightTitle: '产品状态分布',
      insightDesc: '优先补齐报价、核心功能和资料库，让客户跟进不再缺信息。',
      chartItems: statusItems,
      focusItems: [
        createChartItem('已配置报价', store.products.length - snapshot.products.missingPrice, total, 'green', '报价完整度'),
        createChartItem('核心功能完整', store.products.length - snapshot.products.missingFunctions, total, 'mint', '销售介绍可用'),
        createChartItem('资料库已挂载', materialReady, total, 'blue', '至少有一类资料'),
      ],
      actionItems: [
        { label: '待补报价', value: snapshot.products.missingPrice, tone: 'gold' },
        { label: '待补功能', value: snapshot.products.missingFunctions, tone: 'blue' },
        { label: '试点产品', value: snapshot.products.pilotCount, tone: 'mint' },
      ],
    }
  }

  if (activeTab.value === 'customers') {
    const total = Math.max(store.customers.length, 1)
    const statusValues = ['trial', 'active', 'pendingContact', 'pendingSign', 'lost']
    const statusItems = statusValues.map((value) => createChartItem(
      optionLabel(customerStatusOptions, value, value),
      store.customers.filter((item) => item.status === value || (value === 'trial' && item.isTrial)).length,
      total,
      value === 'active' ? 'green' : value === 'trial' ? 'blue' : value === 'lost' ? 'danger' : 'gold',
    ))

    return {
      insightTitle: '客户转化漏斗',
      insightDesc: '看试用、续费、跟进三件事，先把高价值客户推进到下一步。',
      chartItems: statusItems,
      focusItems: renewalIntentOptions.map((option) => createChartItem(
        option.label,
        store.customers.filter((item) => item.renewalIntent === option.value).length,
        total,
        option.value === 'interested' ? 'green' : option.value === 'risk' ? 'danger' : option.value === 'watching' ? 'blue' : 'gold',
      )),
      actionItems: [
        { label: '试用到期', value: snapshot.customers.trialEndingSoon, tone: 'gold' },
        { label: '续费风险', value: snapshot.customers.renewalRisk, tone: 'danger' },
        { label: '待补跟进', value: snapshot.customers.followUpPending, tone: 'blue' },
      ],
    }
  }

  if (activeTab.value === 'monitoring') {
    const total = Math.max(snapshot.monitoring.shiftCount, 1)
    return {
      insightTitle: '排班负载概览',
      insightDesc: '用班次、交接和规则预警判断本周监测是否有空档。',
      chartItems: [
        createChartItem('已排班次', snapshot.monitoring.shiftCount, total, 'green', `${snapshot.monitoring.scheduleCount} 个周表`),
        createChartItem('交接备注', snapshot.monitoring.handoverCount, total, 'blue', '交接覆盖'),
        createChartItem('规则预警', snapshot.monitoring.warningCount, Math.max(snapshot.monitoring.warningCount + snapshot.monitoring.shiftCount, 1), 'danger', '需人工处理'),
      ],
      focusItems: monitoringSchedules.value.slice(0, 4).map((schedule) => ({
        label: formatDateLabel(schedule.weekStart),
        value: sumScheduleShifts([schedule]),
        percent: percentOf(sumScheduleShifts([schedule]), Math.max(snapshot.monitoring.shiftCount, 1)),
        tone: 'mint',
        hint: schedule.summary || '暂无摘要',
      })),
      actionItems: [
        { label: '排班周数', value: snapshot.monitoring.scheduleCount, tone: 'mint' },
        { label: '规则预警', value: snapshot.monitoring.warningCount, tone: 'danger' },
        { label: '待看提醒', value: snapshot.monitoring.reminderCount, tone: 'gold' },
      ],
    }
  }

  const total = Math.max(store.staff.length, 1)
  return {
    insightTitle: '运营人员池',
    insightDesc: '先把人员、岗位、能力和阻塞整理清楚，再进入监测排班配置。',
    chartItems: [
      createChartItem('在岗成员', store.staff.filter((item) => item.status === 'active').length, total, 'green'),
      createChartItem('高优先级', snapshot.operations.highPriorityCount, total, 'gold'),
      createChartItem('存在阻塞', snapshot.operations.blockerCount, total, 'danger'),
      createChartItem('晋升复盘', snapshot.operations.reviewCount, total, 'blue'),
    ],
    focusItems: priorityOptions.map((option) => createChartItem(
      option.label,
      store.staff.filter((item) => item.workStatus?.priority === option.value).length,
      total,
      option.value === 'critical' || option.value === 'high' ? 'gold' : option.value === 'low' ? 'blue' : 'mint',
    )),
    actionItems: [
      { label: '可排班成员', value: store.staff.filter((item) => item.status === 'active').length, tone: 'green' },
      { label: '能力待补', value: store.staff.filter((item) => !(item.capableModules || []).length).length, tone: 'blue' },
      { label: '阻塞事项', value: snapshot.operations.blockerCount, tone: 'gold' },
    ],
  }
})

const lastUpdatedText = computed(() => {
  const values = Object.values(store.lastUpdated).filter(Boolean)
  if (!values.length) return '尚未同步'
  const latest = values.sort().slice(-1)[0]
  return formatDateTime(latest)
})

const reminderCards = computed(() => {
  const reminders = []

  for (const product of store.products) {
    const mainFunctions = normalizeTextList(product.mainFunctions)
    const hasPrice = Number.isFinite(Number(product.price?.amount))

    if (!mainFunctions.length) {
      reminders.push({
        id: `product-functions-${product.id}`,
        tab: 'products',
        tone: 'blue',
        priority: 'mid',
        title: `${product.name} 待补充核心功能`,
        description: '补齐 mainFunctions，方便销售介绍和客户选择。',
        targetId: product.id,
        targetType: 'product',
        owner: '产品负责人',
      })
    }

    if (!hasPrice) {
      reminders.push({
        id: `product-price-${product.id}`,
        tab: 'products',
        tone: 'gold',
        priority: 'high',
        title: `${product.name} 待配置报价`,
        description: '补齐价格和计费周期，避免客户跟进时缺失报价信息。',
        targetId: product.id,
        targetType: 'product',
        owner: '产品负责人',
      })
    }

    if (product.status === 'pilot') {
      reminders.push({
        id: `product-pilot-${product.id}`,
        tab: 'products',
        tone: 'mint',
        priority: 'mid',
        title: `${product.name} 仍处于试点状态`,
        description: '建议确认是否进入正式售卖，或补充试点阶段说明。',
        targetId: product.id,
        targetType: 'product',
        owner: '产品负责人',
      })
    }
  }

  for (const customer of store.customers) {
    if (customer.isTrial && customer.trialEndDate) {
      const remaining = daysUntil(customer.trialEndDate)
      if (remaining <= 7) {
        reminders.push({
          id: `trial-${customer.id}`,
          tab: 'customers',
          tone: remaining <= 1 ? 'danger' : 'gold',
          priority: remaining <= 1 ? 'urgent' : 'high',
          title: `${customer.name} 试用即将到期`,
          description: remaining < 0 ? '已超过试用到期日' : `${remaining} 天后到期`,
          targetId: customer.id,
          targetType: 'customer',
          owner: customer.name,
        })
      }
    }
    if (customer.renewalIntent === 'interested') {
      const latest = getLatestFollowUp(customer)
      if (!latest || daysUntil(latest.date) <= 0) {
        reminders.push({
          id: `renewal-${customer.id}`,
          tab: 'customers',
          tone: 'mint',
          priority: 'high',
          title: `${customer.name} 需要推进续费`,
          description: latest?.nextStep || '建议尽快更新下一步计划',
          targetId: customer.id,
          targetType: 'customer',
          owner: customer.name,
        })
      }
    }
  }

  for (const member of store.staff) {
    if (member.workStatus?.blockers) {
      reminders.push({
        id: `blocker-${member.id}`,
        tab: 'operations',
        tone: 'danger',
        priority: 'urgent',
        title: `${member.name} 存在阻塞项`,
        description: member.workStatus.blockers,
        targetId: member.id,
        targetType: 'staff',
        owner: member.name,
      })
    }
    if (daysUntil(member.promotion?.nextReview) <= 30) {
      reminders.push({
        id: `promotion-${member.id}`,
        tab: 'operations',
        tone: 'blue',
        priority: 'mid',
        title: `${member.name} 即将进行晋升复盘`,
        description: `复盘时间：${formatDateLabel(member.promotion?.nextReview)}`,
        targetId: member.id,
        targetType: 'staff',
        owner: member.name,
      })
    }
  }

  for (const schedule of store.schedules) {
    if (schedule.scheduleType !== 'monitoring') continue
    reminders.push({
      id: `schedule-${schedule.id}`,
      tab: 'monitoring',
      tone: 'mint',
      priority: 'mid',
      title: `监测排班周 ${formatDateLabel(schedule.weekStart)}`,
      description: schedule.summary || '建议补充本周排班摘要',
      targetId: schedule.id,
      targetType: 'schedule',
      owner: '监测排班',
    })
  }

  return reminders
})

const taskBoardSnapshot = computed(() => {
  const missingFunctions = store.products.filter((item) => !normalizeTextList(item.mainFunctions).length)
  const missingPrice = store.products.filter((item) => !Number.isFinite(Number(item.price?.amount)))
  const pilotProducts = store.products.filter((item) => item.status === 'pilot')
  const trialEndingSoon = store.customers.filter((item) => item.isTrial && item.trialEndDate && daysUntil(item.trialEndDate) <= 7)
  const renewalFocused = store.customers.filter((item) => item.renewalIntent === 'interested')
  const renewalRisk = store.customers.filter((item) => item.renewalIntent === 'risk')
  const followUpPending = store.customers.filter((item) => {
    const latest = getLatestFollowUp(item)
    return !latest || daysUntil(latest.date) <= 0
  })
  const operationBlockers = store.staff.filter((item) => item.workStatus?.blockers)
  const highPriorityStaff = store.staff.filter((item) => item.workStatus?.priority === 'critical' || item.workStatus?.priority === 'high')
  const promotionReviews = store.staff.filter((item) => daysUntil(item.promotion?.nextReview) <= 30)

  return {
    products: {
      total: store.products.length,
      missingFunctions: missingFunctions.length,
      missingPrice: missingPrice.length,
      pilotCount: pilotProducts.length,
      highlights: [...missingPrice, ...missingFunctions].slice(0, 4).map((item) => item.name),
    },
    customers: {
      total: store.customers.length,
      trialEndingSoon: trialEndingSoon.length,
      renewalFocused: renewalFocused.length,
      renewalRisk: renewalRisk.length,
      followUpPending: followUpPending.length,
      highlights: [...trialEndingSoon, ...renewalRisk, ...followUpPending].slice(0, 4).map((item) => item.name),
    },
    monitoring: {
      scheduleCount: monitoringSchedules.value.length,
      shiftCount: sumScheduleShifts(monitoringSchedules.value),
      handoverCount: countHandoverNotes(monitoringSchedules.value),
      warningCount: savedScheduleWarnings.value.filter((item) => item.schedule?.scheduleType === 'monitoring').length,
      reminderCount: reminderCards.value.filter((item) => item.tab === 'monitoring').length,
      latestSummary: monitoringSchedules.value[0]?.summary || '',
    },
    operations: {
      staffCount: store.staff.length,
      blockerCount: operationBlockers.length,
      highPriorityCount: highPriorityStaff.length,
      reviewCount: promotionReviews.length,
      highlights: [...operationBlockers, ...promotionReviews].slice(0, 4).map((item) => item.name),
    },
  }
})

const taskPriorityRanking = computed(() => {
  const snapshot = taskBoardSnapshot.value
  const areaScores = [
    {
      key: 'customers',
      label: '客户管理',
      score: snapshot.customers.trialEndingSoon * 5 + snapshot.customers.renewalRisk * 4 + snapshot.customers.followUpPending * 3 + snapshot.customers.renewalFocused * 2,
      reason: snapshot.customers.trialEndingSoon
        ? `有 ${snapshot.customers.trialEndingSoon} 个试用客户即将到期`
        : snapshot.customers.renewalRisk
          ? `有 ${snapshot.customers.renewalRisk} 个客户存在续费风险`
          : `待补跟进 ${snapshot.customers.followUpPending} 项`,
    },
    {
      key: 'operations',
      label: '运营工作',
      score: snapshot.operations.blockerCount * 5 + snapshot.operations.highPriorityCount * 3 + snapshot.operations.reviewCount * 2,
      reason: snapshot.operations.blockerCount
        ? `有 ${snapshot.operations.blockerCount} 位同事存在阻塞`
        : snapshot.operations.reviewCount
          ? `${snapshot.operations.reviewCount} 位同事临近晋升复盘`
          : `当前可排班成员 ${store.staff.filter((item) => item.status === 'active').length} 位`,
    },
    {
      key: 'products',
      label: '产品管理',
      score: snapshot.products.missingPrice * 4 + snapshot.products.missingFunctions * 3 + snapshot.products.pilotCount * 2,
      reason: snapshot.products.missingPrice
        ? `${snapshot.products.missingPrice} 个产品未补齐报价`
        : snapshot.products.missingFunctions
          ? `${snapshot.products.missingFunctions} 个产品缺少核心功能描述`
          : `${snapshot.products.pilotCount} 个产品仍处试点阶段`,
    },
    {
      key: 'monitoring',
      label: '监测排班',
      score: snapshot.monitoring.warningCount * 5 + snapshot.monitoring.reminderCount * 4 + (snapshot.monitoring.scheduleCount ? 0 : 6) + snapshot.monitoring.handoverCount,
      reason: snapshot.monitoring.warningCount
        ? `有 ${snapshot.monitoring.warningCount} 条监测排班规则预警`
        : snapshot.monitoring.reminderCount
        ? `当前有 ${snapshot.monitoring.reminderCount} 条监测排班提醒`
        : snapshot.monitoring.scheduleCount
          ? `本周排班 ${snapshot.monitoring.shiftCount} 个班次`
          : '尚未配置监测排班',
    },
  ]

  return areaScores.sort((left, right) => right.score - left.score)
})

const taskHighlights = computed(() => {
  const snapshot = taskBoardSnapshot.value
  return [
    snapshot.products.missingPrice ? `补齐 ${snapshot.products.missingPrice} 个产品报价，避免客户跟进时信息断层。` : '',
    snapshot.customers.trialEndingSoon ? `优先推进 ${snapshot.customers.trialEndingSoon} 个即将到期的试用客户转化。` : '',
    snapshot.monitoring.warningCount ? `处理 ${snapshot.monitoring.warningCount} 条监测排班预警，避免值班强度失衡。` : '',
    snapshot.operations.blockerCount ? `先清理 ${snapshot.operations.blockerCount} 个运营阻塞项，再安排监测排班。` : '',
    !snapshot.monitoring.scheduleCount ? '补上本周监测排班，避免监测窗口空档。' : '',
  ].filter(Boolean)
})

const taskAreaSummary = computed(() =>
  tabOptions.map((tab) => ({
    ...tab,
    count: reminderCards.value.filter((item) => item.tab === tab.key).length,
  })),
)

const taskSyncPayload = computed(() => ({
  activeTab: activeTab.value,
  areas: taskAreaSummary.value.map((item) => ({
    key: item.key,
    label: item.label,
    count: item.count,
  })),
  snapshot: taskBoardSnapshot.value,
  priorityRanking: taskPriorityRanking.value.map((item, index) => ({
    ...item,
    rank: index + 1,
  })),
  highlights: taskHighlights.value,
  scheduleRecommendations: highSeverityScheduleWarnings.value.flatMap((item) => scheduleWarningsToTasks([item], item.schedule)),
  tasks: reminderCards.value.map((item) => ({
    externalId: `business-${item.id}`,
    source: 'business',
    area: item.tab,
    areaLabel: tabOptions.find((tab) => tab.key === item.tab)?.label || '业务任务',
    title: item.title,
    owner: item.owner || '待分配',
    priority: item.priority || mapReminderPriority(item.tone),
    tag: tabOptions.find((tab) => tab.key === item.tab)?.label || '业务任务',
    sop: '业务提醒',
    desc: item.description || '',
    col: 'todo',
    targetId: item.targetId,
    targetType: item.targetType || 'record',
  })),
  summaryText: taskPriorityRanking.value[0]
    ? `当前优先处理 ${taskPriorityRanking.value[0].label}，其次关注 ${taskPriorityRanking.value[1]?.label || '其他板块'}。`
    : '当前暂无待处理任务。',
}))

watch(taskSyncPayload, (payload) => {
  saveOperationTaskSync({
    ...payload,
    updatedAt: new Date().toISOString(),
  })
}, { immediate: true })

function mapReminderPriority(tone) {
  if (tone === 'danger') return 'urgent'
  if (tone === 'gold') return 'high'
  if (tone === 'blue') return 'mid'
  return 'low'
}

function getLatestFollowUp(customer) {
  const items = Array.isArray(customer?.followUpRecords) ? customer.followUpRecords : []
  return [...items].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0] || null
}

function countHandoverNotes(schedules) {
  return schedules.reduce((count, schedule) => {
    const days = Array.isArray(schedule.days) && schedule.days.length ? schedule.days : schedule.shifts || []
    return count + days.filter((day) => day.handoverNotes).length
  }, 0)
}

function sumScheduleShifts(schedules) {
  return schedules.reduce((count, schedule) => {
    const days = Array.isArray(schedule.days) && schedule.days.length ? schedule.days : schedule.shifts || []
    return count + days.reduce((dayCount, day) => dayCount + (day.shifts?.length || 0), 0)
  }, 0)
}

function customerProductNames(customer) {
  const ids = [
    ...(customer.products || []),
    ...((customer.productRelations || []).map((item) => item.productId).filter(Boolean)),
  ]
  return [...new Set(ids)].map((id) => productMap.value.get(id)?.name || id).filter(Boolean)
}

function selectProduct(id) {
  selections.productId = id
  const target = store.products.find((item) => item.id === id)
  drafts.product = target ? normalizeProductForDraft(target) : createEmptyProduct()
}

function selectCustomer(id) {
  selections.customerId = id
  const target = store.customers.find((item) => item.id === id)
  drafts.customer = target ? normalizeCustomerForDraft(target) : createEmptyCustomer()
}

function selectStaff(id) {
  selections.staffId = id
  const target = store.staff.find((item) => item.id === id)
  drafts.staff = target ? normalizeStaffForDraft(target) : createEmptyStaff()
}

function selectSchedule(kind, id) {
  const source = store.schedules
    .filter((item) => item.scheduleType === kind)
    .sort((a, b) => String(b.weekStart || '').localeCompare(String(a.weekStart || '')))
  const key = kind === 'monitoring' ? 'monitoringScheduleId' : 'operationsScheduleId'
  const draftKey = kind === 'monitoring' ? 'monitoringSchedule' : 'operationsSchedule'
  selections[key] = id
  const target = source.find((item) => item.id === id)
  drafts[draftKey] = target ? normalizeScheduleForDraft(target, kind) : createEmptySchedule(kind)
}

function createNewProduct() {
  activeTab.value = 'products'
  selections.productId = null
  drafts.product = createEmptyProduct()
}

function createNewCustomer() {
  activeTab.value = 'customers'
  selections.customerId = null
  drafts.customer = createEmptyCustomer()
}

function createNewStaff() {
  activeTab.value = 'operations'
  selections.staffId = null
  drafts.staff = createEmptyStaff()
}

function createActiveTabRecord() {
  if (activeTab.value === 'products') createNewProduct()
  else if (activeTab.value === 'customers') createNewCustomer()
  else if (activeTab.value === 'monitoring') createNewSchedule('monitoring')
  else createNewStaff()
}

function getStaffRoleTemplate(id) {
  return staffRoleTemplates.find((template) => template.id === id) || null
}

function applyStaffRoleTemplate(templateId = SENTIMENT_MONITOR_ROLE_TEMPLATE_ID) {
  const template = getStaffRoleTemplate(templateId)
  if (!template) return
  drafts.staff.roleTemplateId = template.id
  drafts.staff.position = template.position
  drafts.staff.department = template.department
  drafts.staff.directManager = template.directManager
  drafts.staff.coreResponsibilities = [...template.coreResponsibilities]
  drafts.staff.compensationFactors = [...template.compensationFactors]
  drafts.staff.careerPath = [...template.careerPath]
  drafts.staff.tags = [...(template.tags || [])]
  drafts.staff.trainingChecklist = createTrainingChecklist()
  drafts.staff.onboarding.proposedRole = drafts.staff.onboarding.proposedRole || template.label
  drafts.staff.onboarding.trainingStatus = drafts.staff.onboarding.trainingStatus || '新人培训中'
  drafts.staff.workStatus.currentFocus = drafts.staff.workStatus.currentFocus || '监测客户风险信息、群内预警和客户需求响应'
}

function createNewSchedule(kind) {
  activeTab.value = kind === 'monitoring' ? 'monitoring' : 'operations'
  const key = kind === 'monitoring' ? 'monitoringScheduleId' : 'operationsScheduleId'
  const draftKey = kind === 'monitoring' ? 'monitoringSchedule' : 'operationsSchedule'
  selections[key] = null
  drafts[draftKey] = createEmptySchedule(kind)
}

function ensureSelections() {
  if (store.products.length && !store.products.find((item) => item.id === selections.productId)) selectProduct(store.products[0].id)
  if (!store.products.length) { selections.productId = null; drafts.product = createEmptyProduct() }

  if (store.customers.length && !store.customers.find((item) => item.id === selections.customerId)) selectCustomer(store.customers[0].id)
  if (!store.customers.length) { selections.customerId = null; drafts.customer = createEmptyCustomer() }

  if (store.staff.length && !store.staff.find((item) => item.id === selections.staffId)) selectStaff(store.staff[0].id)
  if (!store.staff.length) { selections.staffId = null; drafts.staff = createEmptyStaff() }

  if (monitoringSchedules.value.length && !monitoringSchedules.value.find((item) => item.id === selections.monitoringScheduleId)) {
    selectSchedule('monitoring', monitoringSchedules.value[0].id)
  }
  if (!monitoringSchedules.value.length) { selections.monitoringScheduleId = null; drafts.monitoringSchedule = createEmptySchedule('monitoring') }
}

async function loadResource(kind) {
  if (kind === 'products') {
    const payload = await requestJson('/api/pr/products')
    store.products = extractItems(payload, 'products')
    store.lastUpdated.products = payload?.data?.lastUpdated || payload?.lastUpdated || null
    return
  }
  if (kind === 'customers') {
    const payload = await requestJson('/api/pr/customers')
    store.customers = extractItems(payload, 'customers')
    store.lastUpdated.customers = payload?.data?.lastUpdated || payload?.lastUpdated || null
    return
  }
  if (kind === 'staff') {
    const payload = await requestJson('/api/pr/staff')
    store.staff = extractItems(payload, 'staff')
    store.lastUpdated.staff = payload?.data?.lastUpdated || payload?.lastUpdated || null
    return
  }
  if (kind === 'attendance') {
    const payload = await requestJson(`/api/pr/attendance?month=${encodeURIComponent(attendanceControls.month)}`)
    drafts.attendanceReport = normalizeAttendanceReportForDraft(payload?.data?.report || payload?.report || null, attendanceControls.month)
    store.lastUpdated.attendance = payload?.data?.lastUpdated || payload?.lastUpdated || null
    return
  }
  const payload = await requestJson('/api/pr/schedule')
  store.schedules = extractItems(payload, 'schedules')
  store.lastUpdated.schedule = payload?.data?.lastUpdated || payload?.lastUpdated || null
}

async function loadAllData() {
  loading.value = true
  try {
    await Promise.all([loadResource('products'), loadResource('customers'), loadResource('staff'), loadResource('schedule')])
    ensureSelections()
    await loadResource('attendance')
  } catch (error) {
    showFeedback('error', error.message || '加载失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

function normalizeProductPayload() {
  const draft = cloneDeep(drafts.product)
  const library = createEmptyProductLibrary()
  for (const section of productLibrarySections) {
    library[section.key] = normalizeTextList(draft.library?.[section.key], [])
  }
  return {
    ...draft,
    name: String(draft.name || '').trim(),
    description: String(draft.description || '').trim(),
    priceCode: String(draft.priceCode || '').trim(),
    mainFunctions: normalizeTextList(draft.mainFunctions, []),
    price: {
      amount: String(draft.price?.amount ?? '').trim() === '' ? null : Number(draft.price.amount),
      currency: draft.price?.currency || 'CNY',
      billingCycle: draft.price?.billingCycle || 'month',
      notes: String(draft.price?.notes || '').trim(),
      version: String(draft.price?.version || '').trim(),
      validFrom: String(draft.price?.validFrom || '').trim(),
      validUntil: String(draft.price?.validUntil || '').trim(),
    },
    quoteFileIds: library.quoteFileIds,
    quoteHistory: (draft.quoteHistory || []).map((item) => ({
      id: item.id || `quote-${nowStamp()}`,
      version: String(item.version || '').trim(),
      validFrom: String(item.validFrom || '').trim(),
      validUntil: String(item.validUntil || '').trim(),
      amount: String(item.amount ?? '').trim() === '' ? null : Number(item.amount),
      currency: item.currency || 'CNY',
      billingCycle: item.billingCycle || 'month',
      notes: String(item.notes || '').trim(),
      archivedAt: String(item.archivedAt || todayString()).trim(),
    })),
    library,
    salesIssues: (draft.salesIssues || []).map((item) => ({
      id: item.id || `issue-${nowStamp()}`,
      title: String(item.title || '').trim(),
      scenario: String(item.scenario || '').trim(),
      customerId: String(item.customerId || '').trim(),
      solution: String(item.solution || '').trim(),
      owner: String(item.owner || '').trim(),
      status: item.status || 'open',
      createdAt: String(item.createdAt || todayString()).trim(),
    })).filter((item) => item.title || item.scenario || item.solution || item.customerId || item.owner),
  }
}

function normalizeCustomerPayload() {
  const draft = cloneDeep(drafts.customer)
  const productRelations = (draft.productRelations || []).map((item) => ({
    id: item.id || `relation-${nowStamp()}`,
    productId: String(item.productId || '').trim(),
    lifecycleStatus: item.lifecycleStatus || draft.status || 'potential',
    usageStatus: normalizeUsageStatus(item.usageStatus, draft.isTrial),
    trialStart: String(item.trialStart || draft.trialStartDate || '').trim(),
    trialEnd: String(item.trialEnd || draft.trialEndDate || '').trim(),
    purchaseNeeds: normalizeTextList(item.purchaseNeeds, []),
    renewalIntent: item.renewalIntent || draft.renewalIntent || 'unknown',
    feedback: String(item.feedback || '').trim(),
  })).filter((item) => item.productId)
  const products = [...new Set([
    ...(draft.products || []).filter(Boolean),
    ...productRelations.map((item) => item.productId),
  ])]
  return {
    ...draft,
    name: String(draft.name || '').trim(),
    contact: String(draft.contact || '').trim(),
    phone: String(draft.phone || '').trim(),
    email: String(draft.email || '').trim(),
    owner: String(draft.owner || '').trim(),
    contactName: String(draft.contactName || draft.contact || '').trim(),
    contactPhone: String(draft.contactPhone || draft.phone || '').trim(),
    status: draft.status || (draft.isTrial ? 'trial' : 'pending'),
    renewalIntent: draft.renewalIntent || 'unknown',
    products,
    productRelations,
    contracts: (draft.contracts || []).map((item) => ({
      id: item.id || `contract-${nowStamp()}`,
      productIds: [...new Set((item.productIds || []).filter(Boolean))],
      periodType: item.periodType || 'year',
      startDate: String(item.startDate || '').trim(),
      endDate: String(item.endDate || '').trim(),
      amount: String(item.amount ?? '').trim() === '' ? null : Number(item.amount),
      serviceItems: normalizeTextList(item.serviceItems, []),
      paymentStatus: item.paymentStatus || '',
    })).filter((item) => item.productIds.length || item.startDate || item.endDate || item.amount !== null || item.serviceItems.length),
    followUpRecords: (draft.followUpRecords || []).map((item) => ({
      id: item.id || `follow-${nowStamp()}`,
      date: String(item.date || '').trim(),
      contactDate: String(item.contactDate || item.date || '').trim(),
      result: String(item.result || '').trim(),
      feedback: String(item.feedback || item.result || '').trim(),
      nextStep: String(item.nextStep || '').trim(),
      nextAction: String(item.nextAction || item.nextStep || '').trim(),
      notes: String(item.notes || '').trim(),
      owner: String(item.owner || '').trim(),
      status: item.status || 'planned',
      intent: item.intent || '',
      productId: item.productId || '',
    })).filter((item) => item.date || item.result || item.nextStep || item.notes || item.owner || item.feedback || item.nextAction),
  }
}

function normalizeStaffPayload() {
  const draft = cloneDeep(drafts.staff)
  return {
    ...draft,
    name: String(draft.name || '').trim(),
    position: String(draft.position || '').trim(),
    department: String(draft.department || '').trim(),
    directManager: String(draft.directManager || '').trim(),
    probationDate: String(draft.probationDate || '').trim(),
    status: draft.status || 'active',
    roleTemplateId: String(draft.roleTemplateId || '').trim(),
    strengths: normalizeTextList(draft.strengths, []),
    focusAreas: normalizeTextList(draft.focusAreas, []),
    capableModules: normalizeTextList(draft.capableModules, []),
    tags: normalizeTextList(draft.tags, []),
    coreResponsibilities: normalizeTextList(draft.coreResponsibilities, []),
    compensationFactors: normalizeTextList(draft.compensationFactors, []),
    careerPath: normalizeTextList(draft.careerPath, []),
    trainingChecklist: normalizeTrainingChecklist(draft.trainingChecklist, []),
    workStatus: {
      currentFocus: String(draft.workStatus?.currentFocus || '').trim(),
      currentProjects: normalizeTextList(draft.workStatus?.currentProjects, []),
      progressSummary: String(draft.workStatus?.progressSummary || '').trim(),
      blockers: String(draft.workStatus?.blockers || '').trim(),
      priority: draft.workStatus?.priority || 'medium',
    },
    performance: {
      month: draft.performance?.month || currentMonthString(),
      score: Number(draft.performance?.score || 0),
      metrics: {
        reportCount: Number(draft.performance?.metrics?.reportCount || 0),
        alertAccuracy: Number(draft.performance?.metrics?.alertAccuracy || 0),
        responseTime: String(draft.performance?.metrics?.responseTime || '').trim(),
      },
      notes: String(draft.performance?.notes || '').trim(),
    },
    attendance: {
      month: draft.attendance?.month || currentMonthString(),
      workDays: Number(draft.attendance?.workDays || 0),
      actualDays: Number(draft.attendance?.actualDays || 0),
      lateCount: Number(draft.attendance?.lateCount || 0),
      absenceCount: Number(draft.attendance?.absenceCount || 0),
      leaveDays: Number(draft.attendance?.leaveDays || 0),
    },
    direction: {
      personalWish: String(draft.direction?.personalWish || '').trim(),
      managerExpectation: String(draft.direction?.managerExpectation || '').trim(),
      nextReviewDate: String(draft.direction?.nextReviewDate || '').trim(),
    },
    onboarding: {
      trainingStatus: String(draft.onboarding?.trainingStatus || '').trim(),
      adaptationStatus: String(draft.onboarding?.adaptationStatus || '').trim(),
      abilityMatch: String(draft.onboarding?.abilityMatch || '').trim(),
      proposedRole: String(draft.onboarding?.proposedRole || '').trim(),
    },
    issues: (draft.issues || []).map((issue) => ({
      id: issue.id || `staff-issue-${nowStamp()}`,
      date: String(issue.date || '').trim(),
      type: issue.type || 'other',
      description: String(issue.description || '').trim(),
      impact: String(issue.impact || '').trim(),
      resolution: String(issue.resolution || '').trim(),
      performanceImpact: String(issue.performanceImpact || '').trim(),
    })).filter((issue) => issue.date || issue.description || issue.impact || issue.resolution || issue.performanceImpact),
    promotion: {
      currentLevel: String(draft.promotion?.currentLevel || '').trim(),
      targetLevel: String(draft.promotion?.targetLevel || '').trim(),
      progress: Number(draft.promotion?.progress || 0),
      nextReview: String(draft.promotion?.nextReview || '').trim(),
      requirements: normalizeTextList(draft.promotion?.requirements, []),
    },
  }
}

function normalizeAttendancePayload() {
  const draft = normalizeAttendanceReportForDraft(drafts.attendanceReport, attendanceControls.month)
  return {
    ...draft,
    legalWorkDays: Number(draft.legalWorkDays || 0),
    rows: (draft.rows || []).map((row, index) => ({
      id: row.id || `attendance-row-${index}-${nowStamp()}`,
      staffId: row.staffId || '',
      name: String(row.name || '').trim(),
      position: String(row.position || '').trim(),
      scheduledDays: Number(row.scheduledDays || 0),
      scheduledShifts: Number(row.scheduledShifts || 0),
      actualDays: Number(row.actualDays || 0),
      restDays: Number(row.restDays || 0),
      legalWorkDays: Number(row.legalWorkDays || draft.legalWorkDays || 0),
      lateCount: Number(row.lateCount || 0),
      absenceCount: Number(row.absenceCount || 0),
      leaveDays: Number(row.leaveDays || 0),
      notes: String(row.notes || '').trim(),
    })),
  }
}

function normalizeSchedulePayload(kind) {
  const draftKey = kind === 'monitoring' ? 'monitoringSchedule' : 'operationsSchedule'
  const draft = cloneDeep(drafts[draftKey])
  const weekStart = String(draft.weekStart || '').trim() || getThisWeekRange().weekStart
  const weekEnd = String(draft.weekEnd || '').trim() || addDays(weekStart, 6)
  const sourceDays = Array.isArray(draft.days) && draft.days.length ? draft.days : draft.shifts || []
  const templates = getShiftTemplates()
  const days = sourceDays.map((day, index) => ({
    id: day.id || `day-${index}-${nowStamp()}`,
    date: String(day.date || addDays(weekStart, index) || '').trim(),
    dayName: String(day.dayName || '').trim() || getWeekdayLabel(day.date || addDays(weekStart, index)),
    handoverNotes: String(day.handoverNotes || '').trim(),
    shifts: (day.shifts || []).map((shift, shiftIndex) => {
      const staffName = String(shift.staffName || shift.staff || '').trim()
      return {
        id: shift.id || `shift-${shiftIndex}-${nowStamp()}`,
        name: String(shift.name || templates[shiftIndex]?.name || `班次 ${shiftIndex + 1}`).trim(),
        shiftType: String(shift.shiftType || templates[shiftIndex]?.shiftType || 'custom').trim(),
        time: String(shift.time || '').trim(),
        staff: staffName,
        staffId: String(shift.staffId || '').trim(),
        staffName,
        role: String(shift.role || '').trim(),
        notes: String(shift.notes || '').trim(),
        description: String(shift.description || '').trim(),
      }
    }),
  }))
  return {
    ...draft,
    scheduleType: kind,
    summary: String(draft.summary || '').trim(),
    weekStart,
    weekEnd,
    days,
    shifts: days,
    warnings: validateSchedule(days, store.staff),
  }
}

async function saveProduct() {
  pending.products = true
  try {
    const payload = normalizeProductPayload()
    const isEdit = Boolean(payload.id)
    if (!payload.name) throw new Error('请先填写产品名称')
    await requestJson(isEdit ? `/api/pr/products/${encodeURIComponent(payload.id)}` : '/api/pr/products', {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    })
    await loadResource('products')
    ensureSelections()
    if (payload.id) selectProduct(payload.id)
    showFeedback('success', '产品信息已保存')
  } catch (error) {
    showFeedback('error', error.message || '产品保存失败')
  } finally {
    pending.products = false
  }
}

async function deleteProduct() {
  if (!drafts.product.id) return createNewProduct()
  pending.products = true
  try {
    await requestJson(`/api/pr/products/${encodeURIComponent(drafts.product.id)}`, { method: 'DELETE' })
    await loadResource('products')
    ensureSelections()
    showFeedback('success', '产品已删除')
  } catch (error) {
    showFeedback('error', error.message || '产品删除失败')
  } finally {
    pending.products = false
  }
}

async function saveCustomer() {
  pending.customers = true
  try {
    const payload = normalizeCustomerPayload()
    const isEdit = Boolean(payload.id)
    if (!payload.name) throw new Error('请先填写客户名称')
    await requestJson(isEdit ? `/api/pr/customers/${encodeURIComponent(payload.id)}` : '/api/pr/customers', {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    })
    await loadResource('customers')
    ensureSelections()
    if (payload.id) selectCustomer(payload.id)
    showFeedback('success', '客户信息已保存')
  } catch (error) {
    showFeedback('error', error.message || '客户保存失败')
  } finally {
    pending.customers = false
  }
}

async function deleteCustomer() {
  if (!drafts.customer.id) return createNewCustomer()
  pending.customers = true
  try {
    await requestJson(`/api/pr/customers/${encodeURIComponent(drafts.customer.id)}`, { method: 'DELETE' })
    await loadResource('customers')
    ensureSelections()
    showFeedback('success', '客户已删除')
  } catch (error) {
    showFeedback('error', error.message || '客户删除失败')
  } finally {
    pending.customers = false
  }
}

async function saveStaff() {
  pending.staff = true
  try {
    const payload = normalizeStaffPayload()
    const isEdit = Boolean(payload.id)
    if (!payload.name) throw new Error('请先填写成员姓名')
    await requestJson(isEdit ? `/api/pr/staff/${encodeURIComponent(payload.id)}` : '/api/pr/staff', {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    })
    await loadResource('staff')
    ensureSelections()
    if (payload.id) selectStaff(payload.id)
    showFeedback('success', '运营成员信息已保存')
  } catch (error) {
    showFeedback('error', error.message || '运营成员保存失败')
  } finally {
    pending.staff = false
  }
}

async function deleteStaff() {
  if (!drafts.staff.id) return createNewStaff()
  pending.staff = true
  try {
    await requestJson(`/api/pr/staff/${encodeURIComponent(drafts.staff.id)}`, { method: 'DELETE' })
    await loadResource('staff')
    ensureSelections()
    showFeedback('success', '运营成员已删除')
  } catch (error) {
    showFeedback('error', error.message || '运营成员删除失败')
  } finally {
    pending.staff = false
  }
}

async function loadAttendanceReport() {
  attendanceControls.loading = true
  try {
    await loadResource('attendance')
    showFeedback('success', '考勤报表已加载')
  } catch (error) {
    showFeedback('error', error.message || '考勤报表加载失败')
  } finally {
    attendanceControls.loading = false
  }
}

async function generateAttendanceReport() {
  attendanceControls.loading = true
  try {
    const payload = await requestJson('/api/pr/attendance/generate', {
      method: 'POST',
      body: JSON.stringify({ month: attendanceControls.month }),
    })
    drafts.attendanceReport = normalizeAttendanceReportForDraft(payload?.data?.report || payload?.report || null, attendanceControls.month)
    store.lastUpdated.attendance = payload?.data?.lastUpdated || payload?.lastUpdated || null
    showFeedback('success', '考勤报表已根据排班生成')
  } catch (error) {
    showFeedback('error', error.message || '考勤报表生成失败')
  } finally {
    attendanceControls.loading = false
  }
}

async function saveAttendanceReport() {
  attendanceControls.saving = true
  try {
    const payload = await requestJson('/api/pr/attendance', {
      method: 'POST',
      body: JSON.stringify({ report: normalizeAttendancePayload() }),
    })
    drafts.attendanceReport = normalizeAttendanceReportForDraft(payload?.data?.report || payload?.report || null, attendanceControls.month)
    store.lastUpdated.attendance = payload?.data?.lastUpdated || payload?.lastUpdated || null
    showFeedback('success', '考勤报表已保存')
  } catch (error) {
    showFeedback('error', error.message || '考勤报表保存失败')
  } finally {
    attendanceControls.saving = false
  }
}

async function saveSchedule(kind) {
  const flag = kind === 'monitoring' ? 'monitoring' : 'operations'
  pending[flag] = true
  try {
    const payload = normalizeSchedulePayload(kind)
    if (!payload.weekStart) throw new Error('请先填写排班开始日期')
    const nextSchedules = payload.id
      ? [payload, ...store.schedules.filter((item) => item.id !== payload.id)]
      : [payload, ...store.schedules]
    await requestJson('/api/pr/schedule', {
      method: 'PUT',
      body: JSON.stringify({ schedules: nextSchedules }),
    })
    await loadResource('schedule')
    ensureSelections()
    showFeedback('success', payload.warnings.length
      ? `${scheduleDisplayName(kind)}已保存，发现 ${payload.warnings.length} 条规则预警`
      : `${scheduleDisplayName(kind)}已保存`)
  } catch (error) {
    showFeedback('error', error.message || '排班保存失败')
  } finally {
    pending[flag] = false
  }
}

function scheduleRowsForClipboard(kind) {
  const payload = normalizeSchedulePayload(kind)
  const rows = [['日期', '班次名称', '班次类型', '值班人', '职责', '备注']]
  for (const day of payload.days || []) {
    for (const shift of day.shifts || []) {
      rows.push([
        day.date,
        shift.name || shift.time,
        shift.shiftType,
        shift.staffName || shift.staff,
        shift.role,
        shift.notes || day.handoverNotes,
      ])
    }
  }
  return rows
}

function scheduleRowsToTsv(rows) {
  return rows.map((row) => row.map((cell) => String(cell || '').replace(/\t/g, ' ').replace(/\r?\n/g, ' ')).join('\t')).join('\n')
}

function escapeCsvCell(value) {
  const text = String(value ?? '').replace(/\r?\n/g, ' ')
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function downloadCsv(filename, rows) {
  const csv = `\ufeff${rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n')}`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

async function copyScheduleForFeishu(kind) {
  try {
    const text = scheduleRowsToTsv(scheduleRowsForClipboard(kind))
    await navigator.clipboard.writeText(text)
    showFeedback('success', '已复制为飞书表格格式，可直接粘贴到飞书表格或文档')
  } catch (error) {
    showFeedback('error', error.message || '复制失败，请检查浏览器剪贴板权限')
  }
}

function copyPreviousWeekSchedule(kind) {
  const draftKey = kind === 'monitoring' ? 'monitoringSchedule' : 'operationsSchedule'
  const draft = drafts[draftKey]
  const weekStart = String(draft.weekStart || getThisWeekRange().weekStart)
  const previousWeekStart = addDays(weekStart, -7)
  const candidates = store.schedules
    .filter((item) => item.scheduleType === kind && item.weekStart && item.weekStart < weekStart)
    .sort((a, b) => String(b.weekStart || '').localeCompare(String(a.weekStart || '')))
  const source = candidates.find((item) => item.weekStart === previousWeekStart) || candidates[0]
  if (!source) {
    showFeedback('error', '没有找到可复制的历史排班，请先保存一条上周或更早排班')
    return
  }
  const cloned = normalizeScheduleForDraft(source, kind)
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index)
    const sourceDay = cloned.days[index] || createEmptyScheduleDay(date, index)
    return {
      ...sourceDay,
      id: `day-${index}-${nowStamp()}`,
      date,
      dayName: getWeekdayLabel(date),
      shifts: (sourceDay.shifts || []).map((shift, shiftIndex) => ({
        ...shift,
        id: `shift-${shiftIndex}-${nowStamp()}`,
      })),
    }
  })
  Object.assign(draft, {
    ...cloned,
    id: '',
    weekStart,
    weekEnd: addDays(weekStart, 6),
    days,
    shifts: days,
    warnings: validateSchedule(days, store.staff),
  })
  showFeedback('success', `已复制 ${source.weekStart} 排班，当前只更新为本周日期`)
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', 'readonly')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
}

function buildCustomerProductIntro(product) {
  const name = String(product?.name || '').trim() || '未命名产品'
  const description = String(product?.description || '').trim()
  const functions = normalizeTextList(product?.mainFunctions, [])
  const price = product?.price || {}
  const version = String(price.version || '').trim() || '待确认'
  const notes = String(price.notes || '').trim() || '待补充'
  const lines = [
    `# ${name}`,
    '',
    '## 产品定位',
    description || '待补充产品定位与适用场景。',
    '',
    '## 主要功能',
    ...(functions.length ? functions.map((item, index) => `${index + 1}. ${item}`) : ['1. 待补充核心功能']),
    '',
    '## 报价信息',
    `- 当前报价：${formatPrice(price)}`,
    `- 报价版本：${version}`,
    `- 报价说明：${notes}`,
  ]
  return lines.join('\n')
}

async function exportCustomerProductIntro() {
  try {
    await copyTextToClipboard(buildCustomerProductIntro(drafts.product))
    showFeedback('success', '已复制到剪贴板，可直接粘贴给客户或放入飞书文档')
  } catch (error) {
    showFeedback('error', error.message || '复制失败，请检查浏览器剪贴板权限')
  }
}

async function exportScheduleCsv(kind) {
  const payload = normalizeSchedulePayload(kind)
  if (!payload.weekStart) {
    showFeedback('error', '请先填写周起始日')
    return
  }
  try {
    const params = new URLSearchParams({ weekStart: payload.weekStart, type: kind })
    const response = await fetch(`/api/pr/schedule/export?${params.toString()}`, { credentials: 'include' })
    if (!response.ok) {
      const errorPayload = await response.json().catch(() => ({}))
      throw new Error(errorPayload?.error || '请先保存当前排班后再导出')
    }
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${kind}-schedule-${payload.weekStart}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    showFeedback('success', '排班 CSV 已生成下载')
  } catch (error) {
    showFeedback('error', error.message || '导出失败，请先保存排班')
  }
}

function persistShiftTemplates() {
  const templates = shiftTemplateDrafts.value
    .map((item, index) => normalizeShiftTemplate(item, index))
    .filter((item) => item.name)
  shiftTemplateDrafts.value = templates.length ? templates : fallbackShiftTemplates.map((item, index) => normalizeShiftTemplate(item, index))
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(SHIFT_TEMPLATE_STORAGE_KEY, JSON.stringify(shiftTemplateDrafts.value))
  }
}

function saveShiftTemplates() {
  persistShiftTemplates()
  showFeedback('success', '默认班次模板已保存，后续新建排班会自动套用')
}

function resetShiftTemplates() {
  shiftTemplateDrafts.value = fallbackShiftTemplates.map((item, index) => normalizeShiftTemplate(item, index))
  persistShiftTemplates()
  showFeedback('success', '默认班次模板已恢复')
}

function addShiftTemplate() {
  const nextIndex = shiftTemplateDrafts.value.length
  shiftTemplateDrafts.value = [
    ...shiftTemplateDrafts.value,
    normalizeShiftTemplate({
      id: `custom-template-${nextIndex + 1}-${nowStamp()}`,
      name: `自定义班次 ${nextIndex + 1}`,
      shiftType: 'custom',
      time: '',
      description: '',
    }, nextIndex),
  ]
}

function removeShiftTemplate(index) {
  if (shiftTemplateDrafts.value.length <= 1) return
  shiftTemplateDrafts.value = shiftTemplateDrafts.value.filter((_, itemIndex) => itemIndex !== index)
}

function applyShiftTemplatesToSchedule(kind) {
  persistShiftTemplates()
  const draftKey = kind === 'monitoring' ? 'monitoringSchedule' : 'operationsSchedule'
  const days = drafts[draftKey].days || drafts[draftKey].shifts || createWeeklyScheduleDays(drafts[draftKey].weekStart)
  const templates = getShiftTemplates()
  const nextDays = days.map((day) => {
    const existingShifts = Array.isArray(day.shifts) ? day.shifts : []
    return {
      ...day,
      shifts: templates.map((template, shiftIndex) => {
        const existing = existingShifts[shiftIndex] || {}
        return {
          ...createEmptyShift(shiftIndex),
          ...existing,
          name: template.name,
          shiftType: template.shiftType,
          time: template.time,
          description: template.description,
        }
      }),
    }
  })
  drafts[draftKey].days = nextDays
  drafts[draftKey].shifts = nextDays
  drafts[draftKey].warnings = validateSchedule(nextDays, store.staff)
  showFeedback('success', '已把默认班次模板应用到当前周，原成员安排按行保留')
}

function collectMonthlyScheduleStats(kind, month) {
  const normalizedDraft = normalizeSchedulePayload(kind)
  const schedules = [
    normalizedDraft,
    ...store.schedules.filter((item) => item.scheduleType === kind && item.id !== normalizedDraft.id),
  ]
  const rowsByStaff = new Map()
  schedules.forEach((schedule) => {
    ;(schedule.days || schedule.shifts || []).forEach((day) => {
      const date = String(day.date || '').trim()
      if (!date.startsWith(month)) return
      ;(day.shifts || []).forEach((shift) => {
        const name = String(shift.staffName || shift.staff || '').trim()
        if (!name) return
        const key = String(shift.staffId || name).trim()
        if (!rowsByStaff.has(key)) {
          rowsByStaff.set(key, {
            staffId: String(shift.staffId || '').trim(),
            name,
            role: String(shift.role || '').trim(),
            total: 0,
            earlyLate: 0,
            day: 0,
            custom: 0,
            dates: new Set(),
            shiftNames: new Set(),
          })
        }
        const row = rowsByStaff.get(key)
        row.name = row.name || name
        row.role = row.role || String(shift.role || '').trim()
        row.total += 1
        if (shift.shiftType === 'earlyLate') row.earlyLate += 1
        else if (shift.shiftType === 'day') row.day += 1
        else row.custom += 1
        row.dates.add(date)
        if (shift.name) row.shiftNames.add(shift.name)
      })
    })
  })
  return [...rowsByStaff.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'zh-CN'))
}

function exportMonthlyScheduleStats(kind) {
  const month = attendanceControls.month || currentMonthString()
  const stats = collectMonthlyScheduleStats(kind, month)
  if (!stats.length) {
    showFeedback('error', `${month} 暂无可导出的成员排班记录`)
    return
  }
  const rows = [
    ['成员', '成员ID', '岗位', '总班次', '早晚班', '白班', '自定义', '覆盖日期数', '覆盖日期', '班次类型'],
    ...stats.map((item) => [
      item.name,
      item.staffId,
      item.role,
      item.total,
      item.earlyLate,
      item.day,
      item.custom,
      item.dates.size,
      [...item.dates].sort().join(' / '),
      [...item.shiftNames].join(' / '),
    ]),
  ]
  downloadCsv(`${kind}-monthly-stats-${month}.csv`, rows)
  showFeedback('success', `已导出 ${month} 成员排班统计 CSV`)
}

async function generateHolidayRotation(kind) {
  const target = holidayRotation[kind]
  const draftKey = kind === 'monitoring' ? 'monitoringSchedule' : 'operationsSchedule'
  const dates = splitDateList(target.dates)
  if (!dates.length) {
    const days = drafts[draftKey].days || []
    target.dates = days
      .filter((day) => String(day.dayName || '').includes('六') || String(day.dayName || '').includes('日'))
      .map((day) => day.date)
      .filter(Boolean)
      .join('\n')
  }
  target.loading = true
  try {
    const payload = await requestJson('/api/pr/schedule/holiday-rotation', {
      method: 'POST',
      body: JSON.stringify({
        scheduleType: kind,
        holidayDates: splitDateList(target.dates),
      }),
    })
    target.result = payload?.data || payload?.recommendation || null
    showFeedback('success', '节假日轮换建议已生成')
  } catch (error) {
    showFeedback('error', error.message || '节假日轮换建议生成失败')
  } finally {
    target.loading = false
  }
}

async function deleteSchedule(kind) {
  const draftKey = kind === 'monitoring' ? 'monitoringSchedule' : 'operationsSchedule'
  if (!drafts[draftKey].id) return createNewSchedule(kind)
  pending[kind === 'monitoring' ? 'monitoring' : 'operations'] = true
  try {
    await requestJson('/api/pr/schedule', {
      method: 'PUT',
      body: JSON.stringify({ schedules: store.schedules.filter((item) => item.id !== drafts[draftKey].id) }),
    })
    await loadResource('schedule')
    ensureSelections()
    showFeedback('success', `${scheduleDisplayName(kind)}已删除`)
  } catch (error) {
    showFeedback('error', error.message || '排班删除失败')
  } finally {
    pending[kind === 'monitoring' ? 'monitoring' : 'operations'] = false
  }
}

function toggleCustomerProduct(productId) {
  const set = new Set(drafts.customer.products || [])
  if (set.has(productId)) {
    set.delete(productId)
    drafts.customer.productRelations = (drafts.customer.productRelations || []).filter((item) => item.productId !== productId)
    drafts.customer.contracts = (drafts.customer.contracts || []).map((contract) => ({
      ...contract,
      productIds: (contract.productIds || []).filter((id) => id !== productId),
    }))
  } else {
    set.add(productId)
    if (!(drafts.customer.productRelations || []).some((item) => item.productId === productId)) {
      drafts.customer.productRelations.push(createEmptyProductRelation(productId))
    }
  }
  drafts.customer.products = [...set]
}

function addListRow(target, key, factory = () => '') {
  if (!Array.isArray(target[key])) target[key] = []
  target[key].push(factory())
}

function removeListRow(target, key, index) {
  if (!Array.isArray(target[key])) return
  if (target[key].length === 1) {
    target[key] = [typeof target[key][0] === 'string' ? '' : createEmptyFollowUp()]
    return
  }
  target[key].splice(index, 1)
}

function addFollowUpRecord() {
  drafts.customer.followUpRecords.push(createEmptyFollowUp())
}

function removeFollowUpRecord(index) {
  if (drafts.customer.followUpRecords.length === 1) {
    drafts.customer.followUpRecords = [createEmptyFollowUp()]
    return
  }
  drafts.customer.followUpRecords.splice(index, 1)
}

function addSalesIssue() {
  drafts.product.salesIssues.push(createEmptySalesIssue())
}

function removeSalesIssue(index) {
  if (drafts.product.salesIssues.length === 1) {
    drafts.product.salesIssues = [createEmptySalesIssue()]
    return
  }
  drafts.product.salesIssues.splice(index, 1)
}

function archiveCurrentQuote() {
  if (!drafts.product) return
  if (!Array.isArray(drafts.product.quoteHistory)) drafts.product.quoteHistory = []
  drafts.product.quoteHistory.unshift(snapshotQuote(drafts.product.price))
  drafts.product.price = {
    amount: '',
    currency: drafts.product.price?.currency || 'CNY',
    billingCycle: drafts.product.price?.billingCycle || 'month',
    notes: '',
    version: '',
    validFrom: '',
    validUntil: '',
  }
}

function removeQuoteHistory(index) {
  if (!drafts.product?.quoteHistory) return
  drafts.product.quoteHistory.splice(index, 1)
}

function addStaffIssue() {
  drafts.staff.issues.push(createEmptyStaffIssue())
}

function removeStaffIssue(index) {
  if (drafts.staff.issues.length === 1) {
    drafts.staff.issues = [createEmptyStaffIssue()]
    return
  }
  drafts.staff.issues.splice(index, 1)
}

function addCustomerContract() {
  drafts.customer.contracts.push(createEmptyContract())
}

function removeCustomerContract(index) {
  if (drafts.customer.contracts.length === 1) {
    drafts.customer.contracts = [createEmptyContract()]
    return
  }
  drafts.customer.contracts.splice(index, 1)
}

function addContractServiceItem(contract) {
  if (!Array.isArray(contract.serviceItems) || !contract.serviceItems.length) {
    contract.serviceItems = ['']
  }
  contract.serviceItems.push('')
}

function removeContractServiceItem(contract, index) {
  if (!Array.isArray(contract.serviceItems) || !contract.serviceItems.length) {
    contract.serviceItems = ['']
    return
  }
  if (contract.serviceItems.length === 1) {
    contract.serviceItems = ['']
    return
  }
  contract.serviceItems.splice(index, 1)
}

function toggleContractProduct(contract, productId) {
  const set = new Set(contract.productIds || [])
  if (set.has(productId)) set.delete(productId)
  else set.add(productId)
  contract.productIds = [...set]
}

function addScheduleDay(kind) {
  const draftKey = kind === 'monitoring' ? 'monitoringSchedule' : 'operationsSchedule'
  const days = drafts[draftKey].days || drafts[draftKey].shifts || []
  const lastDate = days[days.length - 1]?.date || drafts[draftKey].weekStart
  days.push(createEmptyScheduleDay(lastDate ? addDays(lastDate, 1) : '', days.length))
  drafts[draftKey].days = days
  drafts[draftKey].shifts = days
}

function removeScheduleDay(kind, index) {
  const draftKey = kind === 'monitoring' ? 'monitoringSchedule' : 'operationsSchedule'
  const days = drafts[draftKey].days || drafts[draftKey].shifts || []
  if (days.length === 1) {
    const nextDays = [createEmptyScheduleDay(drafts[draftKey].weekStart, 0)]
    drafts[draftKey].days = nextDays
    drafts[draftKey].shifts = nextDays
    return
  }
  days.splice(index, 1)
  drafts[draftKey].days = days
  drafts[draftKey].shifts = days
}

function addScheduleShift(day) {
  day.shifts.push(createEmptyShift(day.shifts.length))
}

function removeScheduleShift(day, index) {
  if (day.shifts.length === 1) {
    day.shifts = [createEmptyShift(0)]
    return
  }
  day.shifts.splice(index, 1)
}

function addShiftAcrossWeek(kind) {
  const draftKey = kind === 'monitoring' ? 'monitoringSchedule' : 'operationsSchedule'
  const days = drafts[draftKey].days || drafts[draftKey].shifts || []
  const nextIndex = (days[0]?.shifts?.length) || 0
  days.forEach((day) => {
    if (!Array.isArray(day.shifts)) day.shifts = []
    day.shifts.push(createEmptyShift(nextIndex))
  })
  drafts[draftKey].days = days
  drafts[draftKey].shifts = days
  drafts[draftKey].warnings = validateSchedule(days, store.staff)
}

function removeShiftAcrossWeek(kind, shiftIndex) {
  const draftKey = kind === 'monitoring' ? 'monitoringSchedule' : 'operationsSchedule'
  const days = drafts[draftKey].days || drafts[draftKey].shifts || []
  const totalShifts = days[0]?.shifts?.length || 0
  if (totalShifts <= 1) return
  days.forEach((day) => {
    if (!Array.isArray(day.shifts)) return
    if (shiftIndex >= 0 && shiftIndex < day.shifts.length) day.shifts.splice(shiftIndex, 1)
  })
  drafts[draftKey].days = days
  drafts[draftKey].shifts = days
  drafts[draftKey].warnings = validateSchedule(days, store.staff)
}

function syncScheduleWeek(kind, source = 'start') {
  const draftKey = kind === 'monitoring' ? 'monitoringSchedule' : 'operationsSchedule'
  if (source === 'end') {
    if (!drafts[draftKey].weekEnd) return
    drafts[draftKey].weekStart = addDays(drafts[draftKey].weekEnd, -6)
  }
  if (!drafts[draftKey].weekStart) return
  drafts[draftKey].weekEnd = addDays(drafts[draftKey].weekStart, 6)
  const days = (drafts[draftKey].days || drafts[draftKey].shifts || createWeeklyScheduleDays(drafts[draftKey].weekStart)).map((day, index) => {
    const nextDate = addDays(drafts[draftKey].weekStart, index)
    return { ...day, date: nextDate, dayName: getWeekdayLabel(nextDate) }
  })
  drafts[draftKey].days = days
  drafts[draftKey].shifts = days
  drafts[draftKey].warnings = validateSchedule(days, store.staff)
}

function updateScheduleWarnings(kind, warnings) {
  const draftKey = kind === 'monitoring' ? 'monitoringSchedule' : 'operationsSchedule'
  drafts[draftKey].warnings = Array.isArray(warnings) ? warnings : []
}

function openReminder(reminder) {
  activeTab.value = reminder.tab
  if (reminder.tab === 'products') return selectProduct(reminder.targetId)
  if (reminder.tab === 'customers') return selectCustomer(reminder.targetId)
  if (reminder.tab === 'monitoring') return selectSchedule('monitoring', reminder.targetId)
  return selectStaff(reminder.targetId)
}

onMounted(() => {
  loadAllData()
})
</script>

<template>
  <div class="pr-workbench anim-fade-up">
    <section
      v-if="isSingleTab"
      class="pr-workbench__compact-overview"
      :class="`pr-workbench__compact-overview--${activeTab}`"
    >
      <div class="pr-workbench__compact-head">
        <div>
          <p class="pr-workbench__eyebrow">{{ activeTabMeta.eyebrow }}</p>
          <h1>{{ activeTabMeta.label }}</h1>
          <p>{{ activeTabMeta.desc }}</p>
        </div>
        <div class="pr-workbench__compact-actions">
          <button
            type="button"
            class="pr-button pr-button--primary"
            @click="createActiveTabRecord"
          >
            {{ activeTabActionLabel }}
          </button>
          <button type="button" class="pr-button" :disabled="loading" @click="loadAllData">刷新</button>
        </div>
      </div>

      <div class="pr-workbench__flow-strip" aria-label="当前工作流状态">
        <article
          v-for="item in workbenchFlow"
          :key="`compact-flow-${item.key}`"
          class="pr-flow-step"
          :class="[`tone-${item.tone}`, { 'is-active': activeTab === item.key }]"
        >
          <span>{{ item.label }}</span>
          <strong>{{ item.value }}</strong>
          <small>{{ item.desc }}</small>
        </article>
      </div>

      <div class="pr-workbench__compact-grid">
        <article
          v-for="stat in currentStats"
          :key="`compact-${activeTab}-${stat.label}`"
          class="pr-compact-metric"
          :class="`tone-${stat.tone}`"
        >
          <span>{{ stat.label }}</span>
          <strong>{{ stat.value }}</strong>
        </article>
      </div>

      <div class="pr-workbench__chart-row">
        <article class="pr-chart-card pr-chart-card--wide">
          <div class="pr-chart-card__head">
            <div>
              <p class="pr-section-kicker">图表概览</p>
              <h2>{{ managementOverview.insightTitle }}</h2>
            </div>
            <span class="pr-section-tag">{{ activeTabMeta.label }}</span>
          </div>
          <p class="pr-chart-card__desc">{{ managementOverview.insightDesc }}</p>
          <div class="pr-bars">
            <div
              v-for="item in managementOverview.chartItems"
              :key="`chart-${activeTab}-${item.label}`"
              class="pr-bar"
              :class="`tone-${item.tone}`"
            >
              <div class="pr-bar__meta">
                <span>{{ item.label }}</span>
                <strong>{{ item.value }}</strong>
              </div>
              <div class="pr-bar__track"><span :style="{ width: `${Math.max(item.percent, item.value ? 8 : 0)}%` }" /></div>
              <small>{{ item.hint || `${item.percent}%` }}</small>
            </div>
          </div>
        </article>

        <article class="pr-chart-card">
          <div class="pr-chart-card__head">
            <div>
              <p class="pr-section-kicker">行动信号</p>
              <h2>优先处理</h2>
            </div>
          </div>
          <div class="pr-signal-grid">
            <div
              v-for="item in managementOverview.actionItems"
              :key="`signal-${activeTab}-${item.label}`"
              class="pr-signal"
              :class="`tone-${item.tone}`"
            >
              <span>{{ item.label }}</span>
              <strong>{{ item.value }}</strong>
            </div>
          </div>
          <div class="pr-focus-list">
            <div
              v-for="item in managementOverview.focusItems"
              :key="`focus-${activeTab}-${item.label}`"
              class="pr-focus-item"
              :class="`tone-${item.tone}`"
            >
              <span>{{ item.label }}</span>
              <div class="pr-focus-item__line"><i :style="{ width: `${Math.max(item.percent, item.value ? 8 : 0)}%` }" /></div>
              <strong>{{ item.value }}</strong>
            </div>
          </div>
        </article>
      </div>
    </section>

    <section v-else class="pr-workbench__hero glass-card">
      <div class="pr-workbench__hero-copy">
        <p class="pr-workbench__eyebrow">业务资料中台</p>
        <h1>业务协同工作台</h1>
        <p class="pr-workbench__hero-text">
          产品、客户、运营工作、监测排班统一管理；先维护人员池，再进行排班。
        </p>
        <div class="pr-workbench__hero-actions">
          <button type="button" class="pr-button pr-button--primary" @click="createNewProduct">新建产品</button>
          <button type="button" class="pr-button" @click="createNewCustomer">新增客户</button>
          <button type="button" class="pr-button" @click="createNewStaff">新增运营人员</button>
          <button type="button" class="pr-button" @click="createNewSchedule('monitoring')">新增监测排班</button>
          <button type="button" class="pr-button" :disabled="loading" @click="loadAllData">刷新数据</button>
        </div>
      </div>
      <div class="pr-workbench__hero-console">
        <div class="pr-workbench__hero-status">
          <span>当前工作域</span>
          <strong>{{ activeTabMeta.label }}</strong>
          <small>{{ activeTabRecordCount }} 条匹配记录</small>
        </div>
        <div class="pr-workbench__flow-strip" aria-label="业务工作流状态">
          <button
            v-for="item in workbenchFlow"
            :key="`hero-flow-${item.key}`"
            type="button"
            class="pr-flow-step"
            :class="[`tone-${item.tone}`, { 'is-active': activeTab === item.key }]"
            @click="activeTab = item.key"
          >
            <span>{{ item.label }}</span>
            <strong>{{ item.value }}</strong>
            <small>{{ item.desc }}</small>
          </button>
        </div>
      </div>
    </section>

    <section class="pr-workbench__toolbar">
      <div class="pr-workbench__sync">
        <span class="pr-workbench__sync-dot" />
        <span>最近同步：{{ lastUpdatedText }}</span>
      </div>
      <div
        v-if="feedback.text"
        class="pr-workbench__feedback"
        :class="feedback.type === 'error' ? 'is-error' : 'is-success'"
      >
        {{ feedback.text }}
      </div>
    </section>

    <section v-if="false" class="pr-reminders">
      <div class="pr-section-head">
        <div>
          <p class="pr-section-kicker">Reminder Board</p>
          <h2>提醒看板</h2>
        </div>
        <span class="pr-section-tag">{{ reminderCards.length }} 条提醒</span>
      </div>
      <div class="pr-reminders__grid">
        <button
          v-for="reminder in reminderCards"
          :key="reminder.id"
          type="button"
          class="pr-reminder"
          :class="`tone-${reminder.tone}`"
          @click="openReminder(reminder)"
        >
          <span class="pr-reminder__title">{{ reminder.title }}</span>
          <span class="pr-reminder__desc">{{ reminder.description }}</span>
        </button>
        <div v-if="!reminderCards.length" class="pr-reminders__empty">当前没有待处理提醒。</div>
      </div>
    </section>

    <nav v-if="!isSingleTab" class="pr-tabs" aria-label="业务管理模块">
      <button
        v-for="tab in workbenchTabs"
        :key="tab.key"
        type="button"
        class="pr-tabs__item"
        :class="{ 'is-active': activeTab === tab.key }"
        @click="activeTab = tab.key"
      >
        <span>{{ tab.label }}</span>
        <strong>{{ tab.count }}</strong>
        <small>{{ tab.status }}</small>
      </button>
    </nav>

    <section class="pr-stats">
      <article
        v-for="stat in currentStats"
        :key="`${activeTab}-${stat.label}`"
        class="pr-stat-card"
        :class="`tone-${stat.tone}`"
      >
        <span>{{ stat.label }}</span>
        <strong>{{ stat.value }}</strong>
      </article>
    </section>

    <div class="pr-layout" :class="{ 'pr-layout--schedule-focus': activeTab === 'monitoring' }">
      <aside class="pr-panel pr-list-panel" :class="{ 'pr-list-panel--schedule': activeTab === 'monitoring' }">
        <div class="pr-section-head">
          <div>
            <p class="pr-section-kicker">列表筛选</p>
            <h2>{{ tabOptions.find((item) => item.key === activeTab)?.label }}</h2>
          </div>
          <button
            type="button"
            class="pr-link-btn"
            @click="createActiveTabRecord"
          >
            {{ activeTabActionLabel }}
          </button>
        </div>

        <template v-if="activeTab === 'products'">
          <div class="pr-filter-grid">
            <label class="pr-field">
              <span>关键词</span>
              <input v-model="filters.products.keyword" class="pr-input" type="text" placeholder="搜索产品名或功能" />
            </label>
            <label class="pr-field">
              <span>状态</span>
              <select v-model="filters.products.status" class="pr-input">
                <option value="">全部</option>
                <option v-for="item in productStatusOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
              </select>
            </label>
            <label class="pr-field">
              <span>类型</span>
              <select v-model="filters.products.type" class="pr-input">
                <option value="">全部</option>
                <option v-for="item in productTypeOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
              </select>
            </label>
          </div>
          <div class="pr-list">
            <button
              v-for="item in filteredProducts"
              :key="item.id"
              type="button"
              class="pr-list-item"
              :class="{ 'is-active': selections.productId === item.id }"
              @click="selectProduct(item.id)"
            >
              <div class="pr-list-item__top">
                <strong>{{ item.name }}</strong>
                <span class="pr-pill">{{ item.status }}</span>
              </div>
              <p>{{ formatPrice(item.price) }}</p>
              <small>{{ (item.mainFunctions || []).slice(0, 2).join(' / ') || '待补充功能描述' }}</small>
            </button>
            <div v-if="!filteredProducts.length" class="pr-empty">暂无匹配的产品记录。</div>
          </div>
        </template>

        <template v-else-if="activeTab === 'customers'">
          <div class="pr-filter-grid">
            <label class="pr-field">
              <span>关键词</span>
              <input v-model="filters.customers.keyword" class="pr-input" type="text" placeholder="搜索客户、联系人、邮箱" />
            </label>
            <label class="pr-field">
              <span>合作状态</span>
              <select v-model="filters.customers.status" class="pr-input">
                <option value="">全部</option>
                <option v-for="item in customerStatusOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
              </select>
            </label>
            <label class="pr-field">
              <span>续费意向</span>
              <select v-model="filters.customers.renewalIntent" class="pr-input">
                <option value="">全部</option>
                <option v-for="item in renewalIntentOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
              </select>
            </label>
            <label class="pr-toggle">
              <input v-model="filters.customers.trialOnly" type="checkbox" />
              <span>只看试用客户</span>
            </label>
          </div>
          <div class="pr-list">
            <button
              v-for="item in filteredCustomers"
              :key="item.id"
              type="button"
              class="pr-list-item"
              :class="{ 'is-active': selections.customerId === item.id }"
              @click="selectCustomer(item.id)"
            >
              <div class="pr-list-item__top">
                <strong>{{ item.name }}</strong>
                <span class="pr-pill">{{ item.isTrial ? '试用' : item.status }}</span>
              </div>
              <p>{{ item.contact || '未填写联系人' }}</p>
              <small>{{ customerProductNames(item).join(' / ') || '未关联产品' }}</small>
            </button>
            <div v-if="!filteredCustomers.length" class="pr-empty">暂无匹配的客户记录。</div>
          </div>
        </template>

        <template v-else-if="activeTab === 'monitoring'">
          <div class="pr-filter-grid">
            <label class="pr-field">
              <span>搜索排班</span>
              <input v-model="filters.monitoring.keyword" class="pr-input" type="text" placeholder="按周次或摘要搜索" />
            </label>
          </div>
          <div class="pr-sequence-note">
            <strong>流程顺序</strong>
            <span>先在运营工作维护人员池，再回到这里进行监测排班。</span>
          </div>
          <div class="pr-list">
            <button
              v-for="item in filteredMonitoringSchedules"
              :key="item.id"
              type="button"
              class="pr-list-item"
              :class="{ 'is-active': selections.monitoringScheduleId === item.id }"
              @click="selectSchedule('monitoring', item.id)"
            >
              <div class="pr-list-item__top">
                <strong>{{ formatDateLabel(item.weekStart) }}</strong>
                <span class="pr-pill">监测</span>
              </div>
              <p>{{ item.summary || '未填写排班摘要' }}</p>
              <small>{{ sumScheduleShifts([item]) }} 个班次</small>
            </button>
            <div v-if="!filteredMonitoringSchedules.length" class="pr-empty">暂无监测排班记录。</div>
          </div>
        </template>

        <template v-else>
          <div class="pr-filter-grid">
            <label class="pr-field">
              <span>关键词</span>
              <input v-model="filters.operations.keyword" class="pr-input" type="text" placeholder="搜索姓名、岗位、能力或重点工作" />
            </label>
            <label class="pr-field">
              <span>在岗状态</span>
              <select v-model="filters.operations.status" class="pr-input">
                <option value="">全部</option>
                <option v-for="item in staffStatusOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
              </select>
            </label>
            <label class="pr-field">
              <span>优先级</span>
              <select v-model="filters.operations.priority" class="pr-input">
                <option value="">全部</option>
                <option v-for="item in priorityOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
              </select>
            </label>
          </div>
          <div class="pr-list pr-list--staff">
            <button
              v-for="item in filteredStaff"
              :key="item.id"
              type="button"
              class="pr-list-item pr-list-item--staff"
              :class="{ 'is-active': selections.staffId === item.id }"
              @click="selectStaff(item.id)"
            >
              <div class="pr-list-item__top">
                <strong>{{ item.name || item.position || `成员 ${String(item.id || '').slice(-6) || '未命名'}` }}</strong>
                <span class="pr-pill">{{ item.status || '未设状态' }}</span>
              </div>
              <div class="pr-list-item__meta">
                <span v-if="item.position" class="pr-list-item__role">{{ item.position }}</span>
                <span v-if="(item.issues || []).length" class="pr-list-item__badge pr-list-item__badge--warn">问题 {{ item.issues.length }}</span>
                <span v-if="item.workStatus?.currentFocus" class="pr-list-item__focus" :title="item.workStatus.currentFocus">{{ item.workStatus.currentFocus }}</span>
              </div>
            </button>
            <div v-if="!filteredStaff.length" class="pr-empty">暂无匹配的运营人员，请先新增人员再进入监测排班。</div>
          </div>
        </template>
      </aside>

      <section class="pr-panel pr-detail-panel" :class="{ 'pr-detail-panel--schedule': activeTab === 'monitoring' }">
        <template v-if="activeTab === 'products'">
          <section class="pr-matrix">
            <div class="pr-block__head">
              <div>
                <p class="pr-section-kicker">Product Customer Matrix</p>
                <h3>产品客户矩阵</h3>
              </div>
              <span class="pr-section-tag">{{ productCustomerMatrix.length }} 个产品</span>
            </div>
            <div class="pr-matrix__table">
              <div class="pr-matrix__row pr-matrix__row--head">
                <span>产品</span>
                <span>客户</span>
                <span>签约</span>
                <span>试用</span>
                <span>意向</span>
                <span>待联系</span>
                <span>实际使用</span>
              </div>
              <div v-for="row in productCustomerMatrix" :key="row.product.id" class="pr-matrix__row">
                <strong>{{ row.product.name }}</strong>
                <span>{{ row.total }}</span>
                <span>{{ row.signed }}</span>
                <span>{{ row.trial }}</span>
                <span>{{ row.intent }}</span>
                <span>{{ row.pendingContact }}</span>
                <span>{{ row.actualUsage }}</span>
              </div>
              <div v-if="!productCustomerMatrix.length" class="pr-empty pr-empty--compact">创建产品后自动生成矩阵。</div>
            </div>
          </section>

          <div class="pr-detail-head">
            <div>
              <p class="pr-section-kicker">Structured Form</p>
              <h2>{{ drafts.product.id ? '编辑产品' : '新建产品' }}</h2>
            </div>
            <div class="pr-detail-head__actions">
              <button type="button" class="pr-button" @click="exportCustomerProductIntro">导出客户版介绍</button>
              <button type="button" class="pr-button" :disabled="pending.products" @click="deleteProduct">删除</button>
              <button type="button" class="pr-button pr-button--primary" :disabled="pending.products" @click="saveProduct">
                {{ pending.products ? '保存中...' : '保存产品' }}
              </button>
            </div>
          </div>

          <div class="pr-form-grid">
            <label class="pr-field"><span>产品名称</span><input v-model="drafts.product.name" class="pr-input" type="text" placeholder="例如：产品A" /></label>
            <label class="pr-field">
              <span>产品类型</span>
              <select v-model="drafts.product.type" class="pr-input"><option v-for="item in productTypeOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
            </label>
            <label class="pr-field">
              <span>销售状态</span>
              <select v-model="drafts.product.status" class="pr-input"><option v-for="item in productStatusOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
            </label>
            <label class="pr-field"><span>报价编码</span><input v-model="drafts.product.priceCode" class="pr-input" type="text" placeholder="例如：PR-A1" /></label>
          </div>

          <label class="pr-field">
            <span>产品描述</span>
            <textarea v-model="drafts.product.description" class="pr-input pr-textarea" rows="3" placeholder="简要描述产品定位与适用场景" />
          </label>

          <div class="pr-block">
            <div class="pr-block__head">
              <h3>主要功能</h3>
              <button type="button" class="pr-link-btn" @click="addListRow(drafts.product, 'mainFunctions')">新增功能</button>
            </div>
            <div class="pr-repeater">
              <div v-for="(item, index) in drafts.product.mainFunctions" :key="`product-func-${index}`" class="pr-inline-row">
                <input v-model="drafts.product.mainFunctions[index]" class="pr-input" type="text" placeholder="输入一条核心功能" />
                <button type="button" class="pr-icon-btn" @click="removeListRow(drafts.product, 'mainFunctions', index)">移除</button>
              </div>
            </div>
          </div>

          <div class="pr-block">
            <div class="pr-block__head">
              <h3>价格配置</h3>
              <span class="pr-section-tag">{{ formatPrice(drafts.product.price) }}</span>
            </div>
            <div class="pr-form-grid">
              <label class="pr-field"><span>金额</span><input v-model="drafts.product.price.amount" class="pr-input" type="number" min="0" placeholder="9800" /></label>
              <label class="pr-field">
                <span>币种</span>
                <select v-model="drafts.product.price.currency" class="pr-input"><option v-for="item in currencyOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
              </label>
              <label class="pr-field">
                <span>计费周期</span>
                <select v-model="drafts.product.price.billingCycle" class="pr-input"><option v-for="item in billingCycleOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
              </label>
              <label class="pr-field"><span>价格备注</span><input v-model="drafts.product.price.notes" class="pr-input" type="text" placeholder="例如：含基础服务包" /></label>
              <label class="pr-field"><span>报价单版本</span><input v-model="drafts.product.price.version" class="pr-input" type="text" placeholder="例如：v2026-05" /></label>
              <label class="pr-field"><span>生效日期</span><input v-model="drafts.product.price.validFrom" class="pr-input" type="date" /></label>
              <label class="pr-field"><span>失效日期</span><input v-model="drafts.product.price.validUntil" class="pr-input" type="date" /></label>
            </div>
            <div class="pr-quote-history">
              <div class="pr-block__head">
                <div>
                  <h4>报价历史</h4>
                  <p class="pr-block__hint">归档当前价格后会落到此清单，方便回查历史报价。</p>
                </div>
                <button type="button" class="pr-btn pr-btn--ghost" @click="archiveCurrentQuote">归档当前为历史版本</button>
              </div>
              <p v-if="!drafts.product.quoteHistory?.length" class="pr-empty-hint">暂无历史版本。</p>
              <ul v-else class="pr-quote-history__list">
                <li v-for="(entry, index) in drafts.product.quoteHistory" :key="entry.id" class="pr-quote-history__item">
                  <div class="pr-quote-history__main">
                    <strong>{{ entry.version || '未命名版本' }}</strong>
                    <span class="pr-quote-history__amount">{{ formatQuoteHistoryAmount(entry) }}</span>
                  </div>
                  <div class="pr-quote-history__meta">
                    <span v-if="entry.validFrom || entry.validUntil">有效期 {{ entry.validFrom || '—' }} ~ {{ entry.validUntil || '—' }}</span>
                    <span v-if="entry.archivedAt">归档于 {{ entry.archivedAt }}</span>
                    <span v-if="entry.notes">备注：{{ entry.notes }}</span>
                  </div>
                  <button type="button" class="pr-btn pr-btn--ghost pr-btn--sm" @click="removeQuoteHistory(index)">删除</button>
                </li>
              </ul>
            </div>
          </div>

          <div class="pr-block">
            <div class="pr-block__head">
              <div>
                <h3>产品资料库</h3>
                <p class="pr-block__hint">先用文件 ID / 文件链接占位，后续可接上传与档案库。</p>
              </div>
              <span class="pr-section-tag">4 类资料</span>
            </div>
            <div class="pr-material-grid">
              <article v-for="section in productLibrarySections" :key="section.key" class="pr-material-card">
                <div class="pr-block__head">
                  <div>
                    <strong>{{ section.title }}</strong>
                    <p>{{ section.desc }}</p>
                  </div>
                  <span class="pr-section-tag">{{ normalizeTextList(drafts.product.library?.[section.key], []).length }}</span>
                </div>
                <div class="pr-repeater">
                  <div v-for="(fileId, index) in drafts.product.library[section.key]" :key="`${section.key}-${index}`" class="pr-inline-row">
                    <input v-model="drafts.product.library[section.key][index]" class="pr-input" type="text" placeholder="填写文件 ID 或链接" />
                    <button type="button" class="pr-icon-btn" @click="removeListRow(drafts.product.library, section.key, index)">移除</button>
                  </div>
                </div>
                <button type="button" class="pr-link-btn" @click="addListRow(drafts.product.library, section.key)">新增资料</button>
              </article>
            </div>
          </div>

          <div class="pr-block">
            <div class="pr-block__head">
              <h3>销售问题与解决方案</h3>
              <button type="button" class="pr-link-btn" @click="addSalesIssue">新增问题</button>
            </div>
            <div class="pr-stack">
              <article v-for="(issue, index) in drafts.product.salesIssues" :key="issue.id || index" class="pr-card-sub">
                <div class="pr-block__head">
                  <strong>问题 {{ index + 1 }}</strong>
                  <button type="button" class="pr-icon-btn" @click="removeSalesIssue(index)">移除</button>
                </div>
                <div class="pr-form-grid">
                  <label class="pr-field"><span>问题标题</span><input v-model="issue.title" class="pr-input" type="text" placeholder="客户常问的问题或异议" /></label>
                  <label class="pr-field"><span>关联客户</span><input v-model="issue.customerId" class="pr-input" type="text" placeholder="客户 ID / 名称" /></label>
                  <label class="pr-field"><span>负责人</span><input v-model="issue.owner" class="pr-input" type="text" placeholder="负责人" /></label>
                  <label class="pr-field">
                    <span>状态</span>
                    <select v-model="issue.status" class="pr-input"><option v-for="item in salesIssueStatusOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
                  </label>
                </div>
                <label class="pr-field"><span>场景</span><input v-model="issue.scenario" class="pr-input" type="text" placeholder="出现在哪类客户/哪类沟通场景" /></label>
                <label class="pr-field"><span>解决方案</span><textarea v-model="issue.solution" class="pr-input pr-textarea" rows="2" placeholder="沉淀可复用的解决口径、材料或动作" /></label>
              </article>
            </div>
          </div>
        </template>

        <template v-else-if="activeTab === 'customers'">
          <div class="pr-detail-head">
            <div>
              <p class="pr-section-kicker">Customer 360</p>
              <h2>{{ drafts.customer.id ? '编辑客户' : '新建客户' }}</h2>
            </div>
            <div class="pr-detail-head__actions">
              <button type="button" class="pr-button" :disabled="pending.customers" @click="deleteCustomer">删除</button>
              <button type="button" class="pr-button pr-button--primary" :disabled="pending.customers" @click="saveCustomer">
                {{ pending.customers ? '保存中...' : '保存客户' }}
              </button>
            </div>
          </div>

          <div class="pr-form-grid">
            <label class="pr-field"><span>客户名称</span><input v-model="drafts.customer.name" class="pr-input" type="text" placeholder="输入客户名称" /></label>
            <label class="pr-field"><span>联系人</span><input v-model="drafts.customer.contact" class="pr-input" type="text" placeholder="联系人姓名" /></label>
            <label class="pr-field"><span>联系电话</span><input v-model="drafts.customer.phone" class="pr-input" type="text" placeholder="联系电话" /></label>
            <label class="pr-field"><span>联系邮箱</span><input v-model="drafts.customer.email" class="pr-input" type="email" placeholder="联系人邮箱" /></label>
            <label class="pr-field"><span>客户负责人</span><input v-model="drafts.customer.owner" class="pr-input" type="text" placeholder="内部负责人" /></label>
            <label class="pr-field"><span>下单日期</span><input v-model="drafts.customer.orderDate" class="pr-input" type="date" /></label>
            <label class="pr-field">
              <span>合作状态</span>
              <select v-model="drafts.customer.status" class="pr-input"><option v-for="item in customerStatusOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
            </label>
            <label class="pr-field">
              <span>续费意向</span>
              <select v-model="drafts.customer.renewalIntent" class="pr-input"><option v-for="item in renewalIntentOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
            </label>
            <label class="pr-field"><span>试用开始</span><input v-model="drafts.customer.trialStartDate" class="pr-input" type="date" /></label>
            <label class="pr-field"><span>试用到期</span><input v-model="drafts.customer.trialEndDate" class="pr-input" type="date" /></label>
          </div>

          <label class="pr-toggle pr-toggle--inline">
            <input v-model="drafts.customer.isTrial" type="checkbox" />
            <span>当前处于系统试用期</span>
          </label>

          <div class="pr-block">
            <div class="pr-block__head">
              <h3>关联产品</h3>
              <span class="pr-section-tag">{{ drafts.customer.products.length }} 项</span>
            </div>
            <div class="pr-chip-grid">
              <button
                v-for="product in store.products"
                :key="product.id"
                type="button"
                class="pr-chip"
                :class="{ 'is-active': drafts.customer.products.includes(product.id) }"
                @click="toggleCustomerProduct(product.id)"
              >
                {{ product.name }}
              </button>
              <div v-if="!store.products.length" class="pr-empty pr-empty--compact">请先创建产品后再关联客户。</div>
            </div>
          </div>

          <div class="pr-block" v-if="drafts.customer.productRelations.length">
            <div class="pr-block__head">
              <h3>产品生命周期</h3>
              <span class="pr-section-tag">{{ drafts.customer.productRelations.length }} 条关系</span>
            </div>
            <div class="pr-stack">
              <article v-for="relation in drafts.customer.productRelations" :key="relation.id || relation.productId" class="pr-card-sub">
                <div class="pr-block__head">
                  <strong>{{ productMap.get(relation.productId)?.name || relation.productId || '未选择产品' }}</strong>
                  <span class="pr-section-tag">{{ relation.usageStatus || 'unknown' }}</span>
                </div>
                <div class="pr-form-grid">
                  <label class="pr-field">
                    <span>生命周期</span>
                    <select v-model="relation.lifecycleStatus" class="pr-input"><option v-for="item in lifecycleStatusOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
                  </label>
                  <label class="pr-field">
                    <span>使用状态</span>
                    <select v-model="relation.usageStatus" class="pr-input"><option v-for="item in usageStatusOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
                  </label>
                  <label class="pr-field"><span>试用开始</span><input v-model="relation.trialStart" class="pr-input" type="date" /></label>
                  <label class="pr-field"><span>试用结束</span><input v-model="relation.trialEnd" class="pr-input" type="date" /></label>
                  <label class="pr-field">
                    <span>续费意向</span>
                    <select v-model="relation.renewalIntent" class="pr-input"><option v-for="item in renewalIntentOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
                  </label>
                  <label class="pr-field"><span>购买诉求</span><input v-model="relation.purchaseNeeds[0]" class="pr-input" type="text" placeholder="例如：产品、服务、续费、增购" /></label>
                </div>
                <label class="pr-field"><span>客户反馈</span><textarea v-model="relation.feedback" class="pr-input pr-textarea" rows="2" placeholder="记录实际使用反馈、意向或阻碍" /></label>
              </article>
            </div>
          </div>

          <div class="pr-block">
            <div class="pr-block__head">
              <h3>合同与服务项</h3>
              <button type="button" class="pr-link-btn" @click="addCustomerContract">新增合同</button>
            </div>
            <div class="pr-stack">
              <article v-for="(contract, index) in drafts.customer.contracts" :key="contract.id || index" class="pr-card-sub">
                <div class="pr-block__head">
                  <strong>合同 {{ index + 1 }}</strong>
                  <button type="button" class="pr-icon-btn" @click="removeCustomerContract(index)">移除</button>
                </div>
                <div class="pr-chip-grid pr-chip-grid--dense">
                  <button
                    v-for="product in store.products"
                    :key="`${contract.id}-${product.id}`"
                    type="button"
                    class="pr-chip"
                    :class="{ 'is-active': contract.productIds.includes(product.id) }"
                    @click="toggleContractProduct(contract, product.id)"
                  >
                    {{ product.name }}
                  </button>
                </div>
                <div class="pr-form-grid">
                  <label class="pr-field">
                    <span>周期类型</span>
                    <select v-model="contract.periodType" class="pr-input"><option v-for="item in contractPeriodOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
                  </label>
                  <label class="pr-field"><span>合同金额</span><input v-model="contract.amount" class="pr-input" type="number" min="0" placeholder="金额" /></label>
                  <label class="pr-field"><span>开始日期</span><input v-model="contract.startDate" class="pr-input" type="date" /></label>
                  <label class="pr-field"><span>结束日期</span><input v-model="contract.endDate" class="pr-input" type="date" /></label>
                  <label class="pr-field">
                    <span>回款状态</span>
                    <select v-model="contract.paymentStatus" class="pr-input"><option v-for="item in paymentStatusOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
                  </label>
                  <div class="pr-field pr-field--full">
                    <div class="pr-field__label-row">
                      <span>服务项</span>
                      <button type="button" class="pr-link-btn" @click="addContractServiceItem(contract)">新增服务项</button>
                    </div>
                    <div class="pr-repeater">
                      <div v-for="(item, serviceIndex) in contract.serviceItems" :key="`${contract.id || index}-service-${serviceIndex}`" class="pr-inline-row">
                        <input v-model="contract.serviceItems[serviceIndex]" class="pr-input" type="text" placeholder="例如：系统使用、舆情服务、培训支持" />
                        <button type="button" class="pr-icon-btn" @click="removeContractServiceItem(contract, serviceIndex)">移除</button>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>

          <div class="pr-block">
            <div class="pr-block__head">
              <div>
                <h3>跟进记录</h3>
                <p class="pr-block__hint">记录“响应速度、处理状态、群内同步、下一步承诺”，让客户需求能闭环，也能回到舆情监测岗位复盘。</p>
              </div>
              <button type="button" class="pr-link-btn" @click="addFollowUpRecord">新增跟进</button>
            </div>
            <div class="pr-response-loop">
              <article>
                <strong>响应速度</strong>
                <span>客户需求先记录首次响应时间和负责人，避免只留下结果。</span>
              </article>
              <article>
                <strong>处理状态</strong>
                <span>用现有“跟进状态 + 下一步计划”标明待处理、处理中或已闭环。</span>
              </article>
              <article>
                <strong>群内同步</strong>
                <span>涉及风险、投诉、交付变更时，在备注里写清同步对象和升级条件。</span>
              </article>
            </div>
            <div class="pr-liaison-rule-panel">
              <div class="pr-liaison-rule-panel__head">
                <div>
                  <p class="pr-section-kicker">Liaison Rules</p>
                  <h3>外联沟通规则</h3>
                </div>
                <span class="pr-section-tag">{{ externalLiaisonRules.length }} 条</span>
              </div>
              <div class="pr-liaison-rule-grid">
                <article v-for="rule in externalLiaisonRules" :key="rule.title">
                  <span>{{ rule.scope }}</span>
                  <strong>{{ rule.title }}</strong>
                  <p>{{ rule.desc }}</p>
                </article>
              </div>
            </div>
            <div class="pr-stack">
              <article v-for="(record, index) in drafts.customer.followUpRecords" :key="record.id || index" class="pr-card-sub">
                <div class="pr-block__head">
                  <strong>跟进 {{ index + 1 }}</strong>
                  <button type="button" class="pr-icon-btn" @click="removeFollowUpRecord(index)">移除</button>
                </div>
                <div class="pr-form-grid">
                  <label class="pr-field"><span>日期</span><input v-model="record.date" class="pr-input" type="date" /></label>
                  <label class="pr-field"><span>负责人</span><input v-model="record.owner" class="pr-input" type="text" placeholder="负责人" /></label>
                  <label class="pr-field">
                    <span>跟进状态</span>
                    <select v-model="record.status" class="pr-input"><option v-for="item in followStatusOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
                  </label>
                  <label class="pr-field">
                    <span>关联产品</span>
                    <select v-model="record.productId" class="pr-input">
                      <option value="">不指定</option>
                      <option v-for="product in store.products" :key="product.id" :value="product.id">{{ product.name }}</option>
                    </select>
                  </label>
                  <label class="pr-field">
                    <span>意向判断</span>
                    <select v-model="record.intent" class="pr-input"><option v-for="item in renewalIntentOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
                  </label>
                  <label class="pr-field"><span>跟进结果</span><input v-model="record.result" class="pr-input" type="text" placeholder="本次响应结果、是否已解决" /></label>
                </div>
                <label class="pr-field"><span>下一步计划</span><input v-model="record.nextStep" class="pr-input" type="text" placeholder="下一步动作、承诺时间和处理责任人" /></label>
                <label class="pr-field"><span>客户反馈</span><input v-model="record.feedback" class="pr-input" type="text" placeholder="客户原话、顾虑或需求" /></label>
                <label class="pr-field"><span>备注</span><textarea v-model="record.notes" class="pr-input pr-textarea" rows="2" placeholder="补充响应时长、群内同步、风险升级条件和机会点" /></label>
              </article>
            </div>
          </div>
        </template>

        <template v-else-if="activeTab === 'monitoring'">
          <div class="pr-detail-head">
            <div>
              <p class="pr-section-kicker">Monitoring Schedule</p>
              <h2>{{ drafts.monitoringSchedule.id ? '编辑监测排班' : '新建监测排班' }}</h2>
            </div>
            <div class="pr-detail-head__actions">
              <button type="button" class="pr-button" :disabled="pending.monitoring" @click="deleteSchedule('monitoring')">删除</button>
              <button type="button" class="pr-button" @click="copyPreviousWeekSchedule('monitoring')">复制上周</button>
              <button type="button" class="pr-button" @click="copyScheduleForFeishu('monitoring')">复制到飞书</button>
              <button type="button" class="pr-button" @click="exportScheduleCsv('monitoring')">导出 Excel/CSV</button>
              <button type="button" class="pr-button" @click="exportMonthlyScheduleStats('monitoring')">导出月度统计</button>
              <button type="button" class="pr-button pr-button--primary" :disabled="pending.monitoring" @click="saveSchedule('monitoring')">
                {{ pending.monitoring ? '保存中...' : '保存排班' }}
              </button>
            </div>
          </div>

          <div class="pr-form-grid">
            <label class="pr-field">
              <span>排班类型</span>
              <select v-model="drafts.monitoringSchedule.scheduleType" class="pr-input" disabled><option v-for="item in scheduleTypeOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
            </label>
            <label class="pr-field"><span>周起始日</span><input v-model="drafts.monitoringSchedule.weekStart" class="pr-input" type="date" @change="syncScheduleWeek('monitoring')" /></label>
            <label class="pr-field"><span>周结束日</span><input v-model="drafts.monitoringSchedule.weekEnd" class="pr-input" type="date" @change="syncScheduleWeek('monitoring', 'end')" /></label>
          </div>

          <label class="pr-field">
            <span>排班摘要</span>
            <textarea v-model="drafts.monitoringSchedule.summary" class="pr-input pr-textarea" rows="3" placeholder="写明本周监测重点、重点品牌和风险窗口" />
          </label>

          <details class="pr-block pr-collapsible-panel pr-attendance-report">
            <summary class="pr-block__head pr-collapsible-panel__summary">
              <div>
                <h3>月度考勤报表</h3>
                <p class="pr-block__hint">根据已保存排班和成员名单生成，实出勤和异常项可人工修正后保存。</p>
              </div>
              <span class="pr-section-tag">{{ drafts.attendanceReport.rows.length }} 人</span>
            </summary>
            <div class="pr-collapsible-panel__body">
            <div class="pr-attendance-toolbar">
              <label class="pr-field">
                <span>统计月份</span>
                <input v-model="attendanceControls.month" class="pr-input" type="month" />
              </label>
              <div class="pr-detail-head__actions">
                <button type="button" class="pr-button" :disabled="attendanceControls.loading" @click="loadAttendanceReport">
                  {{ attendanceControls.loading ? '加载中...' : '读取报表' }}
                </button>
                <button type="button" class="pr-button" :disabled="attendanceControls.loading" @click="generateAttendanceReport">
                  {{ attendanceControls.loading ? '生成中...' : '按排班生成' }}
                </button>
                <button type="button" class="pr-button pr-button--primary" :disabled="attendanceControls.saving" @click="saveAttendanceReport">
                  {{ attendanceControls.saving ? '保存中...' : '保存考勤' }}
                </button>
              </div>
            </div>
            <div class="pr-attendance-summary">
              <article><span>法定工作日</span><strong>{{ drafts.attendanceReport.legalWorkDays || 0 }}</strong></article>
              <article><span>生成时间</span><strong>{{ formatDateTime(drafts.attendanceReport.generatedAt) }}</strong></article>
              <article><span>最近保存</span><strong>{{ formatDateTime(store.lastUpdated.attendance || drafts.attendanceReport.updatedAt) }}</strong></article>
            </div>
            <div class="pr-attendance-table" v-if="drafts.attendanceReport.rows.length">
              <div class="pr-attendance-row pr-attendance-row--head">
                <span>成员</span>
                <span>应排天</span>
                <span>班次</span>
                <span>实出勤</span>
                <span>休息</span>
                <span>迟到</span>
                <span>缺勤</span>
                <span>请假</span>
                <span>备注</span>
              </div>
              <div v-for="row in drafts.attendanceReport.rows" :key="row.id" class="pr-attendance-row">
                <div>
                  <strong>{{ row.name || '未命名成员' }}</strong>
                  <small>{{ row.position || '未填写岗位' }}</small>
                </div>
                <span>{{ row.scheduledDays }}</span>
                <span>{{ row.scheduledShifts }}</span>
                <input v-model.number="row.actualDays" class="pr-input" type="number" min="0" />
                <input v-model.number="row.restDays" class="pr-input" type="number" min="0" />
                <input v-model.number="row.lateCount" class="pr-input" type="number" min="0" />
                <input v-model.number="row.absenceCount" class="pr-input" type="number" min="0" />
                <input v-model.number="row.leaveDays" class="pr-input" type="number" min="0" />
                <input v-model="row.notes" class="pr-input" type="text" placeholder="补充说明" />
              </div>
            </div>
            <div v-else class="pr-empty pr-empty--compact">选择月份后点击“按排班生成”，系统会把本月排班转换成考勤初稿。</div>
            </div>
          </details>

          <div class="pr-block pr-schedule-matrix-block">
            <div class="pr-block__head">
              <div>
                <h3>周排班矩阵</h3>
                <p class="pr-block__hint">先看覆盖率、负载和预警，再在矩阵格里选择、拖入或手动补录成员。</p>
              </div>
              <span class="pr-section-tag" :class="{ 'pr-section-tag--ok': !monitoringScheduleWarnings.length }">
                {{ monitoringScheduleWarnings.length ? `${monitoringScheduleWarnings.length} 条预警` : '当前规则正常' }}
              </span>
            </div>
            <details
              v-if="monitoringScheduleWarnings.length"
              class="pr-warning-collapsible pr-collapsible-panel"
              :open="monitoringScheduleWarnings.length <= 5"
            >
              <summary class="pr-warning-collapsible__summary pr-collapsible-panel__summary">
                <strong>规则预警 · {{ monitoringScheduleWarnings.length }} 条</strong>
                <span>{{ monitoringScheduleWarnings.length > 5 ? '默认折叠，点击查看全部' : '已展开' }}</span>
              </summary>
              <div class="pr-warning-panel pr-warning-panel--scroll">
                <article v-for="warning in monitoringScheduleWarnings" :key="warning.id || warning.message" :class="`is-${warning.severity}`">
                  <strong>{{ warning.staffName || '成员' }}</strong>
                  <span>{{ warning.message }}</span>
                </article>
              </div>
            </details>
            <p v-else class="pr-warning-empty">当前周排班无规则冲突。</p>
            <details class="pr-shift-template-panel pr-collapsible-panel">
              <summary class="pr-shift-template-panel__summary pr-collapsible-panel__summary">
                <div>
                  <strong>班次模板管理</strong>
                  <span>默认 {{ shiftTemplateDrafts.length }} 个班次，新建排班和当前周应用都会读取这里。</span>
                </div>
              </summary>
              <div class="pr-shift-template-panel__body">
                <div class="pr-shift-template-actions">
                  <button type="button" class="pr-button" @click="addShiftTemplate">新增模板</button>
                  <button type="button" class="pr-button" @click="resetShiftTemplates">重置默认</button>
                  <button type="button" class="pr-button" @click="applyShiftTemplatesToSchedule('monitoring')">应用到当前周</button>
                  <button type="button" class="pr-button pr-button--primary" @click="saveShiftTemplates">保存模板</button>
                </div>
                <div class="pr-shift-template-list">
                  <article
                    v-for="(template, templateIndex) in shiftTemplateDrafts"
                    :key="template.id || `shift-template-${templateIndex}`"
                    class="pr-shift-template-item"
                  >
                    <label class="pr-field">
                      <span>名称</span>
                      <input v-model="template.name" class="pr-input" type="text" placeholder="例如：早晚班 1" />
                    </label>
                    <label class="pr-field">
                      <span>类型</span>
                      <select v-model="template.shiftType" class="pr-input">
                        <option value="earlyLate">早晚班</option>
                        <option value="day">白班</option>
                        <option value="custom">自定义</option>
                      </select>
                    </label>
                    <label class="pr-field">
                      <span>时段</span>
                      <input v-model="template.time" class="pr-input" type="text" placeholder="例如：09:00-18:00" />
                    </label>
                    <label class="pr-field pr-shift-template-desc">
                      <span>说明</span>
                      <input v-model="template.description" class="pr-input" type="text" placeholder="该班次的监测重点、交接口径或注意事项" />
                    </label>
                    <button
                      type="button"
                      class="pr-icon-btn"
                      :disabled="shiftTemplateDrafts.length <= 1"
                      @click="removeShiftTemplate(templateIndex)"
                    >
                      移除
                    </button>
                  </article>
                </div>
              </div>
            </details>
            <details class="pr-holiday-rotation pr-collapsible-panel">
              <summary class="pr-holiday-rotation__summary">
                <strong>节假日轮换建议</strong>
                <span>{{ holidayRotation.monitoring.result ? '已有建议' : '按需展开' }}</span>
              </summary>
              <div class="pr-holiday-rotation__body">
              <div>
                <p class="pr-block__hint">节假日轮换建议</p>
                <textarea v-model="holidayRotation.monitoring.dates" class="pr-input" rows="2" placeholder="输入节假日日期，如 2026-10-01，留空则自动取本周周末" />
              </div>
              <button type="button" class="pr-button" :disabled="holidayRotation.monitoring.loading" @click="generateHolidayRotation('monitoring')">
                {{ holidayRotation.monitoring.loading ? '计算中...' : '生成轮换建议' }}
              </button>
              <div v-if="holidayRotation.monitoring.result" class="pr-rotation-result">
                <p>{{ holidayRotation.monitoring.result.summary }}</p>
                <article v-for="item in (holidayRotation.monitoring.result.candidates || []).slice(0, 4)" :key="`monitoring-rotation-${item.staffId || item.staffName}`">
                  <strong>{{ item.staffName }}</strong>
                  <span>值班 {{ item.dutyCount }} 次 / 休息 {{ item.restCount }} 次</span>
                  <small>{{ item.reason }}</small>
                </article>
              </div>
              </div>
            </details>
            <ScheduleBoard
              v-model="drafts.monitoringSchedule.days"
              :staff="store.staff"
              :warnings="monitoringScheduleWarnings"
              view="matrix"
              @warnings-change="updateScheduleWarnings('monitoring', $event)"
              @add-shift="addShiftAcrossWeek('monitoring')"
              @remove-shift="removeShiftAcrossWeek('monitoring', $event)"
            />
          </div>
        </template>

        <template v-else>
          <div class="pr-operations-layout">
            <section class="pr-card-sub pr-card-sub--large">
              <div class="pr-detail-head">
                <div>
                  <p class="pr-section-kicker">Team Status</p>
                  <h2>{{ drafts.staff.id ? '编辑成员' : '新增成员' }}</h2>
                </div>
                <div class="pr-detail-head__actions">
                  <button type="button" class="pr-button pr-button--role" @click="applyStaffRoleTemplate()">
                    应用舆情监测专员模板
                  </button>
                  <button type="button" class="pr-button" :disabled="pending.staff" @click="deleteStaff">删除</button>
                  <button type="button" class="pr-button pr-button--primary" :disabled="pending.staff" @click="saveStaff">
                    {{ pending.staff ? '保存中...' : '保存成员' }}
                  </button>
                </div>
              </div>

              <div class="pr-role-template-card" :class="{ 'is-applied': drafts.staff.roleTemplateId === SENTIMENT_MONITOR_ROLE_TEMPLATE_ID }">
                <div>
                  <span>岗位模板</span>
                  <strong>{{ getStaffRoleTemplate(drafts.staff.roleTemplateId)?.label || '未应用模板' }}</strong>
                  <p>内置“舆情监测专员”会自动带出部门、上级、职责、绩效影响因素、晋升路径和新人培训进度，后续可直接服务排班和 AI 策略。</p>
                </div>
                <span class="pr-section-tag">{{ drafts.staff.roleTemplateId === SENTIMENT_MONITOR_ROLE_TEMPLATE_ID ? '已应用' : '可一键套用' }}</span>
              </div>

              <div class="pr-form-grid">
                <label class="pr-field"><span>姓名</span><input v-model="drafts.staff.name" class="pr-input" type="text" placeholder="成员姓名" /></label>
                <label class="pr-field"><span>岗位</span><input v-model="drafts.staff.position" class="pr-input" type="text" placeholder="岗位名称" /></label>
                <label class="pr-field"><span>部门</span><input v-model="drafts.staff.department" class="pr-input" type="text" placeholder="所属部门" /></label>
                <label class="pr-field"><span>直接上级</span><input v-model="drafts.staff.directManager" class="pr-input" type="text" placeholder="例如：侯英" /></label>
                <label class="pr-field"><span>入职日期</span><input v-model="drafts.staff.entryDate" class="pr-input" type="date" /></label>
                <label class="pr-field"><span>转正日期</span><input v-model="drafts.staff.probationDate" class="pr-input" type="date" /></label>
                <label class="pr-field">
                  <span>在岗状态</span>
                  <select v-model="drafts.staff.status" class="pr-input"><option v-for="item in staffStatusOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
                </label>
                <label class="pr-field">
                  <span>优先级</span>
                  <select v-model="drafts.staff.workStatus.priority" class="pr-input"><option v-for="item in priorityOptions" :key="item.value" :value="item.value">{{ item.label }}</option></select>
                </label>
              </div>

              <div class="pr-block">
                <div class="pr-block__head">
                  <div>
                    <h3>成员画像</h3>
                    <p class="pr-block__hint">沉淀优势、待提升方向和可承担模块，后续可用于排班、绩效和培养建议。</p>
                  </div>
                  <span class="pr-section-tag">Profile</span>
                </div>
                <div class="pr-profile-grid">
                  <article class="pr-card-sub pr-card-sub--nested">
                    <div class="pr-block__head pr-block__head--compact">
                      <h3>个人优势</h3>
                      <button type="button" class="pr-link-btn" @click="addListRow(drafts.staff, 'strengths')">新增</button>
                    </div>
                    <div class="pr-repeater">
                      <div v-for="(item, index) in drafts.staff.strengths" :key="`staff-strength-${index}`" class="pr-inline-row">
                        <input v-model="drafts.staff.strengths[index]" class="pr-input" type="text" placeholder="例如：响应快、数据敏感、沟通稳定" />
                        <button type="button" class="pr-icon-btn" @click="removeListRow(drafts.staff, 'strengths', index)">移除</button>
                      </div>
                    </div>
                  </article>
                  <article class="pr-card-sub pr-card-sub--nested">
                    <div class="pr-block__head pr-block__head--compact">
                      <h3>重点提升</h3>
                      <button type="button" class="pr-link-btn" @click="addListRow(drafts.staff, 'focusAreas')">新增</button>
                    </div>
                    <div class="pr-repeater">
                      <div v-for="(item, index) in drafts.staff.focusAreas" :key="`staff-focus-${index}`" class="pr-inline-row">
                        <input v-model="drafts.staff.focusAreas[index]" class="pr-input" type="text" placeholder="例如：复盘深度、文档规范、风险预判" />
                        <button type="button" class="pr-icon-btn" @click="removeListRow(drafts.staff, 'focusAreas', index)">移除</button>
                      </div>
                    </div>
                  </article>
                  <article class="pr-card-sub pr-card-sub--nested">
                    <div class="pr-block__head pr-block__head--compact">
                      <h3>可承担模块</h3>
                      <button type="button" class="pr-link-btn" @click="addListRow(drafts.staff, 'capableModules')">新增</button>
                    </div>
                    <div class="pr-repeater">
                      <div v-for="(item, index) in drafts.staff.capableModules" :key="`staff-module-${index}`" class="pr-inline-row">
                        <input v-model="drafts.staff.capableModules[index]" class="pr-input" type="text" placeholder="例如：监测早班、客户复盘、SOP 整理" />
                        <button type="button" class="pr-icon-btn" @click="removeListRow(drafts.staff, 'capableModules', index)">移除</button>
                      </div>
                    </div>
                  </article>
                </div>
              </div>

              <div class="pr-block">
                <div class="pr-block__head">
                  <div>
                    <h3>岗位职责与成长路径</h3>
                    <p class="pr-block__hint">把岗位说明变成可复用的人员能力模型，排班、复盘和 AI 策略都会优先读取这些内容。</p>
                  </div>
                  <span class="pr-section-tag">{{ drafts.staff.coreResponsibilities.filter(Boolean).length }} 项职责</span>
                </div>
                <div class="pr-profile-grid pr-role-profile-grid">
                  <article class="pr-card-sub pr-card-sub--nested pr-role-profile-card">
                    <div class="pr-block__head pr-block__head--compact">
                      <h3>核心职责</h3>
                      <button type="button" class="pr-link-btn" @click="addListRow(drafts.staff, 'coreResponsibilities')">新增</button>
                    </div>
                    <div class="pr-repeater">
                      <div v-for="(item, index) in drafts.staff.coreResponsibilities" :key="`staff-duty-${index}`" class="pr-inline-row">
                        <input v-model="drafts.staff.coreResponsibilities[index]" class="pr-input" type="text" placeholder="例如：实时监测客户风险信息并群内预警" />
                        <button type="button" class="pr-icon-btn" @click="removeListRow(drafts.staff, 'coreResponsibilities', index)">移除</button>
                      </div>
                    </div>
                  </article>
                  <article class="pr-card-sub pr-card-sub--nested pr-role-profile-card">
                    <div class="pr-block__head pr-block__head--compact">
                      <h3>绩效影响因素</h3>
                      <button type="button" class="pr-link-btn" @click="addListRow(drafts.staff, 'compensationFactors')">新增</button>
                    </div>
                    <div class="pr-repeater">
                      <div v-for="(item, index) in drafts.staff.compensationFactors" :key="`staff-factor-${index}`" class="pr-inline-row">
                        <input v-model="drafts.staff.compensationFactors[index]" class="pr-input" type="text" placeholder="例如：客户需求响应速度" />
                        <button type="button" class="pr-icon-btn" @click="removeListRow(drafts.staff, 'compensationFactors', index)">移除</button>
                      </div>
                    </div>
                  </article>
                  <article class="pr-card-sub pr-card-sub--nested pr-role-profile-card">
                    <div class="pr-block__head pr-block__head--compact">
                      <h3>晋升路径</h3>
                      <button type="button" class="pr-link-btn" @click="addListRow(drafts.staff, 'careerPath')">新增</button>
                    </div>
                    <div class="pr-career-path">
                      <span v-for="(item, index) in normalizeTextList(drafts.staff.careerPath, [])" :key="`career-path-view-${index}`">{{ item }}</span>
                    </div>
                    <div class="pr-repeater">
                      <div v-for="(item, index) in drafts.staff.careerPath" :key="`staff-career-${index}`" class="pr-inline-row">
                        <input v-model="drafts.staff.careerPath[index]" class="pr-input" type="text" placeholder="例如：监测分析师" />
                        <button type="button" class="pr-icon-btn" @click="removeListRow(drafts.staff, 'careerPath', index)">移除</button>
                      </div>
                    </div>
                  </article>
                  <article class="pr-card-sub pr-card-sub--nested">
                    <div class="pr-block__head pr-block__head--compact">
                      <div>
                        <h3>排班标签</h3>
                        <p class="pr-block__hint">用于监测排班和智能调班匹配，例如班次偏好、专项能力、新人状态。</p>
                      </div>
                      <button type="button" class="pr-link-btn" @click="addListRow(drafts.staff, 'tags')">新增</button>
                    </div>
                    <div class="pr-repeater">
                      <div v-for="(item, index) in drafts.staff.tags" :key="`staff-tag-${index}`" class="pr-inline-row">
                        <input
                          v-model="drafts.staff.tags[index]"
                          class="pr-input"
                          type="text"
                          list="staff-tag-suggestions"
                          placeholder="例如：早班OK、危机处置、客户对接、新人"
                        />
                        <button type="button" class="pr-icon-btn" @click="removeListRow(drafts.staff, 'tags', index)">移除</button>
                      </div>
                      <datalist id="staff-tag-suggestions">
                        <option value="早班OK" />
                        <option value="夜班OK" />
                        <option value="危机处置" />
                        <option value="客户对接" />
                        <option value="数据敏感" />
                        <option value="文档规范" />
                        <option value="新人" />
                        <option value="资深" />
                        <option value="带教" />
                        <option value="专项汇报" />
                      </datalist>
                    </div>
                  </article>
                </div>
              </div>

              <div class="pr-block">
                <div class="pr-block__head">
                  <h3>发展方向与入职适配</h3>
                  <span class="pr-section-tag">Growth</span>
                </div>
                <div class="pr-form-grid">
                  <label class="pr-field"><span>个人发展意愿</span><input v-model="drafts.staff.direction.personalWish" class="pr-input" type="text" placeholder="成员希望发展的方向" /></label>
                  <label class="pr-field"><span>负责人期待</span><input v-model="drafts.staff.direction.managerExpectation" class="pr-input" type="text" placeholder="负责人对其下一步期待" /></label>
                  <label class="pr-field"><span>方向复盘日期</span><input v-model="drafts.staff.direction.nextReviewDate" class="pr-input" type="date" /></label>
                  <label class="pr-field"><span>建议角色</span><input v-model="drafts.staff.onboarding.proposedRole" class="pr-input" type="text" placeholder="例如：监测主责、客户跟进、流程整理" /></label>
                  <label class="pr-field"><span>培训状态</span><input v-model="drafts.staff.onboarding.trainingStatus" class="pr-input" type="text" placeholder="已培训 / 需补课 / 跟练中" /></label>
                  <label class="pr-field"><span>适应状态</span><input v-model="drafts.staff.onboarding.adaptationStatus" class="pr-input" type="text" placeholder="适应良好 / 需要帮扶 / 观察中" /></label>
                  <label class="pr-field"><span>能力匹配</span><input v-model="drafts.staff.onboarding.abilityMatch" class="pr-input" type="text" placeholder="能力与当前岗位匹配情况" /></label>
                </div>
              </div>

              <div class="pr-block">
                <div class="pr-block__head pr-training-head">
                  <div>
                    <h3>新人培训进度</h3>
                    <p class="pr-block__hint">来源于舆情监测岗培训流程，按 5-10 天节奏跟踪岗前准备、岗位技能、练习、考核和上岗。</p>
                  </div>
                  <span class="pr-section-tag pr-training-total">{{ staffTrainingProgress.done }} / {{ staffTrainingProgress.total }}</span>
                </div>
                <div class="pr-training-progress" :style="{ '--training-progress': `${staffTrainingProgress.percent}%` }">
                  <div class="pr-training-progress__meta">
                    <span>整体完成度</span>
                    <strong>{{ staffTrainingProgress.percent }}%</strong>
                  </div>
                  <div class="pr-training-progress__bar" aria-hidden="true">
                    <span></span>
                  </div>
                </div>
                <div class="pr-training-grid">
                  <article
                    v-for="stage in staffTrainingStages"
                    :key="stage.key"
                    class="pr-training-stage"
                    :class="{ 'is-complete': stage.total && stage.done === stage.total, 'is-started': stage.done > 0 && stage.done < stage.total }"
                  >
                    <div class="pr-training-stage__head">
                      <span class="pr-training-stage__index">{{ stage.index + 1 }}</span>
                      <div>
                        <strong>{{ stage.label }}</strong>
                        <p>{{ stage.desc }}</p>
                      </div>
                      <span class="pr-training-stage__count">{{ stage.statusLabel }} · {{ stage.done }}/{{ stage.total }}</span>
                    </div>
                    <div class="pr-training-stage__meter" aria-hidden="true">
                      <span :style="{ width: `${stage.percent}%` }"></span>
                    </div>
                    <label v-for="item in stage.items" :key="item.id" class="pr-training-check" :class="{ 'is-done': item.done }">
                      <input v-model="item.done" type="checkbox" />
                      <span class="pr-training-check__box"></span>
                      <span class="pr-training-check__text">{{ item.item }}</span>
                    </label>
                  </article>
                </div>
              </div>

              <div class="pr-block">
                <div class="pr-block__head"><h3>工作状态</h3><span class="pr-section-tag">{{ drafts.staff.workStatus.priority || '未设置' }}</span></div>
                <label class="pr-field"><span>当前重点</span><input v-model="drafts.staff.workStatus.currentFocus" class="pr-input" type="text" placeholder="当前最重要的推进事项" /></label>
                <div class="pr-block__head pr-block__head--compact">
                  <h3>当前项目</h3>
                  <button type="button" class="pr-link-btn" @click="addListRow(drafts.staff.workStatus, 'currentProjects')">新增项目</button>
                </div>
                <div class="pr-repeater">
                  <div v-for="(item, index) in drafts.staff.workStatus.currentProjects" :key="`staff-project-${index}`" class="pr-inline-row">
                    <input v-model="drafts.staff.workStatus.currentProjects[index]" class="pr-input" type="text" placeholder="项目名称或专题" />
                    <button type="button" class="pr-icon-btn" @click="removeListRow(drafts.staff.workStatus, 'currentProjects', index)">移除</button>
                  </div>
                </div>
                <label class="pr-field"><span>进展概述</span><textarea v-model="drafts.staff.workStatus.progressSummary" class="pr-input pr-textarea" rows="2" placeholder="概述本周推进进度与产出" /></label>
                <label class="pr-field"><span>阻塞项</span><textarea v-model="drafts.staff.workStatus.blockers" class="pr-input pr-textarea" rows="2" placeholder="记录需要协调的阻塞、风险和支持事项" /></label>
              </div>

              <div class="pr-block">
                <div class="pr-block__head"><h3>绩效与考勤</h3><span class="pr-section-tag">绩效 {{ drafts.staff.performance.score }}</span></div>
                <div class="pr-form-grid">
                  <label class="pr-field"><span>绩效月份</span><input v-model="drafts.staff.performance.month" class="pr-input" type="month" /></label>
                  <label class="pr-field"><span>绩效得分</span><input v-model="drafts.staff.performance.score" class="pr-input" type="number" min="0" max="100" /></label>
                  <label class="pr-field"><span>报告产出</span><input v-model="drafts.staff.performance.metrics.reportCount" class="pr-input" type="number" min="0" /></label>
                  <label class="pr-field"><span>预警准确率</span><input v-model="drafts.staff.performance.metrics.alertAccuracy" class="pr-input" type="number" min="0" max="100" /></label>
                  <label class="pr-field"><span>平均响应时长</span><input v-model="drafts.staff.performance.metrics.responseTime" class="pr-input" type="text" placeholder="例如：18 分钟" /></label>
                  <label class="pr-field"><span>考勤月份</span><input v-model="drafts.staff.attendance.month" class="pr-input" type="month" /></label>
                  <label class="pr-field"><span>应出勤天数</span><input v-model="drafts.staff.attendance.workDays" class="pr-input" type="number" min="0" /></label>
                  <label class="pr-field"><span>实出勤天数</span><input v-model="drafts.staff.attendance.actualDays" class="pr-input" type="number" min="0" /></label>
                  <label class="pr-field"><span>迟到次数</span><input v-model="drafts.staff.attendance.lateCount" class="pr-input" type="number" min="0" /></label>
                  <label class="pr-field"><span>缺勤次数</span><input v-model="drafts.staff.attendance.absenceCount" class="pr-input" type="number" min="0" /></label>
                  <label class="pr-field"><span>请假天数</span><input v-model="drafts.staff.attendance.leaveDays" class="pr-input" type="number" min="0" /></label>
                </div>
                <label class="pr-field"><span>绩效备注</span><textarea v-model="drafts.staff.performance.notes" class="pr-input pr-textarea" rows="2" placeholder="记录本月亮点、问题和建议" /></label>
              </div>

              <div class="pr-block">
                <div class="pr-block__head"><h3>晋升管理</h3><span class="pr-section-tag">{{ formatPercent(drafts.staff.promotion.progress) }}</span></div>
                <div class="pr-form-grid">
                  <label class="pr-field"><span>当前等级</span><input v-model="drafts.staff.promotion.currentLevel" class="pr-input" type="text" placeholder="例如：L2" /></label>
                  <label class="pr-field"><span>目标等级</span><input v-model="drafts.staff.promotion.targetLevel" class="pr-input" type="text" placeholder="例如：L3" /></label>
                  <label class="pr-field"><span>完成进度</span><input v-model="drafts.staff.promotion.progress" class="pr-input" type="number" min="0" max="100" /></label>
                  <label class="pr-field"><span>下次复盘</span><input v-model="drafts.staff.promotion.nextReview" class="pr-input" type="date" /></label>
                </div>
                <div class="pr-block__head pr-block__head--compact">
                  <h3>晋升要求</h3>
                  <button type="button" class="pr-link-btn" @click="addListRow(drafts.staff.promotion, 'requirements')">新增要求</button>
                </div>
                <div class="pr-repeater">
                  <div v-for="(item, index) in drafts.staff.promotion.requirements" :key="`promotion-${index}`" class="pr-inline-row">
                    <input v-model="drafts.staff.promotion.requirements[index]" class="pr-input" type="text" placeholder="填写晋升要求或达成条件" />
                    <button type="button" class="pr-icon-btn" @click="removeListRow(drafts.staff.promotion, 'requirements', index)">移除</button>
                  </div>
                </div>
              </div>

              <div class="pr-block">
                <div class="pr-block__head">
                  <div>
                    <h3>问题统计与绩效影响</h3>
                    <p class="pr-block__hint">只记录问题、影响和改进建议，不做薪资计算，便于复盘和辅导。</p>
                  </div>
                  <button type="button" class="pr-link-btn" @click="addStaffIssue">新增问题</button>
                </div>
                <div class="pr-stack">
                  <article v-for="(issue, index) in drafts.staff.issues" :key="issue.id || index" class="pr-card-sub pr-card-sub--nested">
                    <div class="pr-block__head">
                      <strong>问题 {{ index + 1 }}</strong>
                      <button type="button" class="pr-icon-btn" @click="removeStaffIssue(index)">移除</button>
                    </div>
                    <div class="pr-form-grid">
                      <label class="pr-field"><span>发生日期</span><input v-model="issue.date" class="pr-input" type="date" /></label>
                      <label class="pr-field">
                        <span>问题类型</span>
                        <select v-model="issue.type" class="pr-input">
                          <option v-for="item in staffIssueTypeOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
                        </select>
                      </label>
                    </div>
                    <label class="pr-field"><span>问题描述</span><textarea v-model="issue.description" class="pr-input pr-textarea" rows="2" placeholder="发生了什么，涉及哪个流程或交付" /></label>
                    <label class="pr-field"><span>影响范围</span><input v-model="issue.impact" class="pr-input" type="text" placeholder="影响客户、排班、交付、数据或团队协作的范围" /></label>
                    <label class="pr-field"><span>处理方案</span><input v-model="issue.resolution" class="pr-input" type="text" placeholder="已经处理或计划如何处理" /></label>
                    <label class="pr-field"><span>绩效影响说明</span><textarea v-model="issue.performanceImpact" class="pr-input pr-textarea" rows="2" placeholder="记录是否影响月度复盘，避免直接做薪资计算" /></label>
                  </article>
                </div>
              </div>
            </section>
          </div>
        </template>
      </section>
    </div>
  </div>
</template>

<style scoped>
.pr-workbench {
  --pr-mint: #0f9f6e;
  --pr-mint-strong: #0a8f62;
  --pr-line: rgba(15, 23, 42, 0.08);
  --pr-soft-line: rgba(14, 203, 129, 0.14);
  --pr-surface: rgba(255, 255, 255, 0.96);
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--text-primary, #1e2329);
}

.pr-workbench__compact-overview {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  border: 1px solid var(--pr-soft-line);
  border-radius: 18px;
  background:
    radial-gradient(circle at 88% 8%, rgba(14, 203, 129, 0.12), transparent 28%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(246, 254, 250, 0.94));
  box-shadow:
    0 14px 32px rgba(15, 23, 42, 0.055),
    inset 0 1px 0 rgba(255, 255, 255, 0.85);
  animation: prWorkbenchRise 0.42s ease both;
}

.pr-workbench__compact-overview::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(14, 203, 129, 0.04) 1px, transparent 1px),
    linear-gradient(90deg, rgba(14, 203, 129, 0.035) 1px, transparent 1px);
  background-size: 28px 28px;
  mask-image: linear-gradient(90deg, rgba(0, 0, 0, 0.65), transparent 75%);
  pointer-events: none;
}

.pr-workbench__compact-head,
.pr-workbench__compact-grid,
.pr-workbench__chart-row {
  position: relative;
  z-index: 1;
}

.pr-workbench__compact-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
}

.pr-workbench__compact-head h1 {
  margin: 6px 0 0;
  color: #101827;
  font-size: 28px;
  font-weight: 700;
  line-height: 1.12;
  letter-spacing: 0;
}

.pr-workbench__compact-head p:not(.pr-workbench__eyebrow) {
  max-width: 720px;
  margin-top: 8px;
  color: rgba(30, 35, 41, 0.68);
  font-size: 14px;
  line-height: 1.65;
}

.pr-workbench__compact-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
}

.pr-workbench__compact-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.pr-workbench__flow-strip {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.pr-flow-step {
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    "label value"
    "desc value";
  align-items: center;
  gap: 2px 10px;
  min-height: 76px;
  padding: 13px 14px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.78);
  color: inherit;
  font: inherit;
  text-align: left;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.74);
}

button.pr-flow-step {
  cursor: pointer;
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
}

button.pr-flow-step:hover {
  transform: translateY(-1px);
  border-color: rgba(15, 159, 110, 0.22);
  box-shadow: 0 10px 22px rgba(15, 23, 42, 0.07);
}

.pr-flow-step::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 4px;
  background: var(--chart-color, var(--pr-mint));
  opacity: 0.72;
}

.pr-flow-step.is-active {
  border-color: rgba(15, 159, 110, 0.28);
  background: linear-gradient(135deg, rgba(14, 203, 129, 0.11), rgba(255, 255, 255, 0.92));
  box-shadow: 0 12px 24px rgba(15, 159, 110, 0.11);
}

.pr-flow-step span {
  grid-area: label;
  color: rgba(30, 35, 41, 0.78);
  font-size: 12px;
  font-weight: 700;
}

.pr-flow-step strong {
  grid-area: value;
  color: #101827;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: 0;
}

.pr-flow-step small {
  grid-area: desc;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.pr-compact-metric {
  position: relative;
  overflow: hidden;
  min-height: 82px;
  padding: 14px 16px;
  border: 1px solid rgba(14, 203, 129, 0.12);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: 0 8px 22px rgba(15, 23, 42, 0.045);
}

.pr-compact-metric::after {
  content: '';
  position: absolute;
  right: -22px;
  bottom: -30px;
  width: 82px;
  height: 82px;
  border-radius: 999px;
  background: var(--metric-glow, rgba(14, 203, 129, 0.12));
  filter: blur(16px);
}

.pr-compact-metric span,
.pr-compact-metric strong {
  position: relative;
  z-index: 1;
  display: block;
}

.pr-compact-metric span {
  color: rgba(94, 102, 115, 0.82);
  font-size: 12px;
  font-weight: 700;
}

.pr-compact-metric strong {
  margin-top: 6px;
  color: #101827;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: 0;
}

.pr-workbench__chart-row {
  display: grid;
  grid-template-columns: minmax(0, 1.32fr) minmax(300px, 0.88fr);
  gap: 12px;
}

.pr-chart-card {
  padding: 16px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.92);
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.045);
}

.pr-chart-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.pr-chart-card__head h2 {
  margin: 4px 0 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0;
}

.pr-chart-card__desc {
  margin: 8px 0 0;
  color: var(--text-secondary, #5e6673);
  font-size: 13px;
  line-height: 1.65;
}

.pr-bars {
  display: grid;
  gap: 10px;
  margin-top: 14px;
}

.pr-bar {
  display: grid;
  grid-template-columns: minmax(110px, 0.34fr) minmax(0, 1fr) minmax(58px, auto);
  align-items: center;
  gap: 10px;
}

.pr-bar__meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.pr-bar__meta span,
.pr-focus-item span,
.pr-signal span {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  font-weight: 700;
}

.pr-bar__meta strong,
.pr-signal strong,
.pr-focus-item strong {
  color: #101827;
  font-size: 16px;
  font-weight: 700;
}

.pr-bar__track,
.pr-focus-item__line {
  overflow: hidden;
  height: 9px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
}

.pr-bar__track span,
.pr-focus-item__line i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--chart-color, #0f9f6e);
  box-shadow: 0 0 18px var(--chart-glow, rgba(15, 159, 110, 0.18));
}

.pr-bar small {
  color: rgba(94, 102, 115, 0.72);
  font-size: 12px;
}

.pr-signal-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 14px;
}

.pr-signal {
  min-height: 70px;
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  border-radius: 14px;
  background: rgba(248, 250, 252, 0.9);
}

.pr-signal strong {
  display: block;
  margin-top: 6px;
  font-size: 23px;
  letter-spacing: 0;
}

.pr-focus-list {
  display: grid;
  gap: 9px;
  margin-top: 14px;
}

.pr-focus-item {
  display: grid;
  grid-template-columns: minmax(96px, 0.36fr) minmax(0, 1fr) minmax(36px, auto);
  align-items: center;
  gap: 10px;
}

.pr-workbench__hero {
  display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(480px, 1.08fr);
  gap: 16px;
  align-items: stretch;
  padding: 18px;
  border-radius: 18px;
  border: 1px solid rgba(11, 151, 108, 0.12);
  background:
    radial-gradient(circle at top right, rgba(15, 159, 110, 0.1), transparent 34%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(240, 251, 247, 0.92));
  box-shadow: 0 12px 30px rgba(15, 159, 110, 0.065);
  animation: prWorkbenchRise 0.42s ease both;
}
.pr-workbench__hero.glass-card {
  background:
    radial-gradient(circle at top right, rgba(15, 159, 110, 0.1), transparent 34%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(240, 251, 247, 0.92)) !important;
  backdrop-filter: blur(10px) saturate(120%) !important;
  -webkit-backdrop-filter: blur(10px) saturate(120%) !important;
}

.pr-workbench__eyebrow,
.pr-section-kicker {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0;
  color: #0f9f6e;
}

.pr-workbench__hero h1,
.pr-section-head h2,
.pr-detail-head h2 {
  margin: 6px 0 0;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: 0;
  line-height: 1.15;
}

.pr-workbench__hero-text {
  max-width: 720px;
  margin-top: 10px;
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-secondary, #5e6673);
}

.pr-workbench__hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}

.pr-workbench__hero-console {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 12px;
}

.pr-workbench__hero-console .pr-workbench__flow-strip {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.pr-workbench__hero-status {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid rgba(15, 159, 110, 0.12);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.78);
}

.pr-workbench__hero-status span,
.pr-workbench__hero-status small {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  font-weight: 700;
}

.pr-workbench__hero-status strong {
  color: #101827;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0;
}

.pr-mini-metric,
.pr-stat-card,
.pr-panel,
.pr-reminders,
.pr-card-sub {
  border: 1px solid rgba(0, 0, 0, 0.06);
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 12px 28px rgba(17, 24, 39, 0.05);
}

.pr-mini-metric {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px;
  border-radius: 16px;
}

.pr-mini-metric span {
  font-size: 12px;
  color: var(--text-secondary, #5e6673);
}

.pr-mini-metric strong {
  font-size: 28px;
  font-weight: 700;
  letter-spacing: 0;
}

.pr-workbench__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.pr-workbench__sync {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 999px;
  background: rgba(15, 159, 110, 0.08);
  color: #0f9f6e;
  font-size: 13px;
  font-weight: 700;
}

.pr-workbench__sync-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: currentColor;
  box-shadow: 0 0 0 6px rgba(15, 159, 110, 0.12);
}

.pr-workbench__feedback {
  padding: 9px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 700;
}

.pr-workbench__feedback.is-success {
  background: rgba(15, 159, 110, 0.1);
  color: #0f9f6e;
}

.pr-workbench__feedback.is-error {
  background: rgba(239, 68, 68, 0.1);
  color: #dc2626;
}

.pr-reminders {
  padding: 22px;
  border-radius: 24px;
}

.pr-section-head,
.pr-detail-head,
.pr-block__head,
.pr-inline-head,
.pr-list-item__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.pr-section-head h2,
.pr-detail-head h2 {
  font-size: 20px;
}

.pr-section-tag,
.pr-pill {
  display: inline-flex;
  align-items: center;
  padding: 6px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-secondary, #5e6673);
  background: rgba(15, 23, 42, 0.05);
}

.pr-reminders__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 18px;
}

.pr-reminder {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border: 1px solid transparent;
  border-radius: 18px;
  background: linear-gradient(180deg, rgba(248, 250, 252, 0.95), rgba(255, 255, 255, 0.92));
  text-align: left;
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.pr-reminder:hover,
.pr-list-item:hover,
.pr-chip:hover,
.pr-button:hover,
.pr-link-btn:hover,
.pr-icon-btn:hover,
.pr-tabs__item:hover {
  transform: translateY(-1px);
}

.pr-reminder__title {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary, #1e2329);
}

.pr-reminder__desc {
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-secondary, #5e6673);
}

.tone-mint { --chart-color: #0f9f6e; border-color: rgba(15, 159, 110, 0.14); }
.tone-green { --chart-color: #22c55e; border-color: rgba(34, 197, 94, 0.14); }
.tone-gold { --chart-color: #f59e0b; border-color: rgba(234, 179, 8, 0.18); }
.tone-blue { --chart-color: #3b82f6; border-color: rgba(59, 130, 246, 0.16); }
.tone-danger { --chart-color: #ef4444; border-color: rgba(239, 68, 68, 0.18); }

.pr-compact-metric.tone-mint { --metric-glow: rgba(14, 203, 129, 0.14); }
.pr-compact-metric.tone-green { --metric-glow: rgba(34, 197, 94, 0.14); }
.pr-compact-metric.tone-gold { --metric-glow: rgba(245, 158, 11, 0.13); }
.pr-compact-metric.tone-blue { --metric-glow: rgba(59, 130, 246, 0.12); }
.pr-compact-metric.tone-danger { --metric-glow: rgba(239, 68, 68, 0.12); }

.pr-bar.tone-mint,
.pr-focus-item.tone-mint { --chart-color: #0f9f6e; --chart-glow: rgba(15, 159, 110, 0.18); }
.pr-bar.tone-green,
.pr-focus-item.tone-green { --chart-color: #22c55e; --chart-glow: rgba(34, 197, 94, 0.18); }
.pr-bar.tone-gold,
.pr-focus-item.tone-gold { --chart-color: #f59e0b; --chart-glow: rgba(245, 158, 11, 0.18); }
.pr-bar.tone-blue,
.pr-focus-item.tone-blue { --chart-color: #3b82f6; --chart-glow: rgba(59, 130, 246, 0.18); }
.pr-bar.tone-danger,
.pr-focus-item.tone-danger { --chart-color: #ef4444; --chart-glow: rgba(239, 68, 68, 0.18); }

.pr-signal.tone-mint { background: rgba(15, 159, 110, 0.08); border-color: rgba(15, 159, 110, 0.16); }
.pr-signal.tone-green { background: rgba(34, 197, 94, 0.08); border-color: rgba(34, 197, 94, 0.16); }
.pr-signal.tone-gold { background: rgba(245, 158, 11, 0.08); border-color: rgba(245, 158, 11, 0.18); }
.pr-signal.tone-blue { background: rgba(59, 130, 246, 0.08); border-color: rgba(59, 130, 246, 0.16); }
.pr-signal.tone-danger { background: rgba(239, 68, 68, 0.08); border-color: rgba(239, 68, 68, 0.16); }

.pr-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.pr-tabs__item {
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    "label count"
    "status count";
  align-items: center;
  gap: 3px 10px;
  min-height: 68px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 14px;
  padding: 12px 14px;
  background: rgba(255, 255, 255, 0.82);
  color: var(--text-secondary, #5e6673);
  font: inherit;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.04);
  transition: background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease, transform 0.18s ease;
}

.pr-tabs__item::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  background: rgba(15, 159, 110, 0.2);
}

.pr-tabs__item span {
  grid-area: label;
  color: #1e2329;
  font-size: 14px;
  font-weight: 700;
}

.pr-tabs__item strong {
  grid-area: count;
  color: #101827;
  font-size: 23px;
  font-weight: 700;
  letter-spacing: 0;
}

.pr-tabs__item small {
  grid-area: status;
  color: rgba(94, 102, 115, 0.78);
  font-size: 12px;
  font-weight: 700;
}

.pr-tabs__item.is-active {
  border-color: rgba(15, 159, 110, 0.28);
  background: linear-gradient(135deg, rgba(14, 203, 129, 0.14), rgba(255, 255, 255, 0.94));
  box-shadow: 0 12px 24px rgba(15, 159, 110, 0.12);
}

.pr-tabs__item.is-active::before {
  background: #0f9f6e;
}

.pr-button:focus-visible,
.pr-link-btn:focus-visible,
.pr-icon-btn:focus-visible,
.pr-tabs__item:focus-visible,
button.pr-flow-step:focus-visible,
.pr-list-item:focus-visible {
  outline: 3px solid rgba(15, 159, 110, 0.22);
  outline-offset: 3px;
}

.pr-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.pr-stat-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px;
  border-radius: 14px;
  animation: prWorkbenchRise 0.36s ease both;
}

.pr-stat-card span {
  font-size: 12px;
  color: var(--text-secondary, #5e6673);
}

.pr-stat-card strong {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: 0;
}

.pr-layout {
  display: grid;
  grid-template-columns: minmax(320px, 0.36fr) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.pr-layout--schedule-focus {
  --schedule-list-width: 340px;
  grid-template-columns: var(--schedule-list-width) minmax(0, 1fr);
}

.pr-panel {
  padding: 18px;
  border-radius: 18px;
}

.pr-list-panel {
  position: sticky;
  top: 72px;
  border-color: rgba(15, 159, 110, 0.12);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(247, 254, 251, 0.94));
}

.pr-list-panel--schedule {
  position: static;
  align-self: start;
}

.pr-filter-grid,
.pr-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.pr-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
  max-height: calc(100vh - 230px);
  overflow-y: auto;
  padding-right: 4px;
}

.pr-list-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  padding: 12px;
  border: 1px solid rgba(0, 0, 0, 0.06);
  border-radius: 14px;
  background: rgba(248, 250, 252, 0.92);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease, background 0.18s ease;
}

.pr-list-item.is-active {
  border-color: rgba(15, 159, 110, 0.36);
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 0 0 4px rgba(15, 159, 110, 0.08);
}

.pr-list-item strong {
  font-size: 15px;
}

.pr-list-item p,
.pr-list-item small,
.pr-empty,
.pr-reminders__empty {
  color: var(--text-secondary, #5e6673);
}

.pr-list-item p {
  font-size: 13px;
}

.pr-list-item small {
  font-size: 12px;
  line-height: 1.5;
}

/* 运营成员列表卡片瘦身（限定 staff 列表，不影响其他 tab 的 pr-list-item） */
.pr-list--staff {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pr-list-item--staff {
  gap: 4px;
  padding: 8px 12px;
  border-radius: 12px;
  min-height: 0;
}

.pr-list-item--staff .pr-list-item__top {
  align-items: center;
  gap: 8px;
}

.pr-list-item--staff strong {
  font-size: 14px;
  line-height: 1.3;
}

.pr-list-item--staff .pr-pill {
  font-size: 11px;
  padding: 2px 8px;
}

.pr-list-item__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;
  overflow: hidden;
  font-size: 12px;
  color: var(--text-secondary, #5e6673);
  line-height: 1.4;
}

.pr-list-item__role {
  flex-shrink: 0;
  font-weight: 600;
  color: var(--text-primary, #1e2329);
}

.pr-list-item__badge {
  flex-shrink: 0;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 1.6;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.pr-list-item__badge--warn {
  background: rgba(245, 158, 11, 0.14);
  color: #b45309;
}

.pr-list-item__focus {
  min-width: 0;
  flex: 1 1 auto;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  opacity: 0.85;
}

.pr-empty,
.pr-reminders__empty {
  padding: 24px 12px;
  text-align: center;
  font-size: 13px;
}

.pr-empty--compact {
  padding: 10px 0;
  text-align: left;
}

.pr-detail-panel {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.pr-detail-panel--schedule {
  overflow: visible;
}

.pr-detail-panel--schedule > .pr-schedule-matrix-block {
  width: calc(100% + var(--schedule-list-width) + 14px);
  margin-left: calc((var(--schedule-list-width) + 14px) * -1);
}

.pr-detail-panel--schedule > .pr-form-grid {
  grid-template-columns: minmax(160px, 0.8fr) repeat(2, minmax(150px, 1fr));
}

.pr-detail-panel--schedule > .pr-field .pr-textarea {
  min-height: 82px;
}

.pr-detail-head__actions,
.pr-button,
.pr-inline-row,
.pr-chip-grid,
.pr-toggle,
.pr-toggle--inline {
  display: flex;
  align-items: center;
  gap: 10px;
}

.pr-detail-head__actions {
  flex-wrap: wrap;
  justify-content: flex-end;
  row-gap: 8px;
}

.pr-detail-head__actions .pr-button {
  white-space: nowrap;
  flex-shrink: 0;
}

.pr-button,
.pr-link-btn,
.pr-icon-btn,
.pr-chip {
  border: none;
  cursor: pointer;
  transition: all 0.18s ease;
}

.pr-button {
  padding: 10px 14px;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.06);
  color: var(--text-primary, #1e2329);
  font-size: 13px;
  font-weight: 700;
}

.pr-button--primary {
  background: linear-gradient(135deg, #0f9f6e, #22c55e);
  color: white;
}

.pr-button--role {
  border: 1px solid rgba(15, 159, 110, 0.18);
  background:
    radial-gradient(circle at 0% 0%, rgba(56, 189, 248, 0.12), transparent 32%),
    rgba(15, 159, 110, 0.09);
  color: #047857;
}

.pr-button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.pr-link-btn {
  padding: 6px 10px;
  border-radius: 12px;
  background: rgba(15, 159, 110, 0.08);
  color: #0f9f6e;
  font-size: 13px;
  font-weight: 700;
}

.pr-icon-btn {
  padding: 8px 10px;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.06);
  color: var(--text-secondary, #5e6673);
  font-size: 13px;
  font-weight: 700;
}

.pr-field {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.pr-field--full {
  grid-column: 1 / -1;
}

.pr-field__label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.pr-field span {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-secondary, #5e6673);
}

.pr-input {
  width: 100%;
  padding: 12px 14px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 16px;
  background: rgba(248, 250, 252, 0.9);
  color: var(--text-primary, #1e2329);
  font-size: 14px;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
}

.pr-input:focus {
  outline: none;
  border-color: rgba(15, 159, 110, 0.34);
  box-shadow: 0 0 0 4px rgba(15, 159, 110, 0.08);
  background: white;
}

.pr-textarea {
  min-height: 92px;
  resize: vertical;
}

.pr-block,
.pr-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.pr-block {
  margin-top: 18px;
}

.pr-block__head h3,
.pr-inline-head h4 {
  font-size: 16px;
  font-weight: 800;
  color: var(--text-primary, #1e2329);
}

.pr-block__hint,
.pr-material-card p {
  margin: 4px 0 0;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  line-height: 1.6;
}

.pr-block__head--compact {
  margin-top: 2px;
}

.pr-repeater,
.pr-stack {
  gap: 10px;
}

.pr-inline-row {
  align-items: stretch;
}

.pr-inline-row .pr-input {
  flex: 1;
}

.pr-chip-grid {
  flex-wrap: wrap;
}

.pr-chip-grid--dense {
  margin-bottom: 12px;
}

.pr-chip {
  padding: 10px 14px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  color: var(--text-secondary, #5e6673);
  font-size: 13px;
  font-weight: 700;
}

.pr-chip.is-active,
.pr-chip--ghost {
  background: rgba(15, 159, 110, 0.12);
  color: #0f9f6e;
}

.pr-matrix {
  padding: 18px;
  border-radius: 22px;
  border: 1px solid rgba(15, 159, 110, 0.12);
  background:
    radial-gradient(circle at top right, rgba(15, 159, 110, 0.12), transparent 34%),
    rgba(255, 255, 255, 0.74);
}

.pr-matrix__table {
  display: grid;
  gap: 8px;
  margin-top: 12px;
  overflow-x: auto;
}

.pr-matrix__row {
  display: grid;
  grid-template-columns: minmax(180px, 1.6fr) repeat(6, minmax(70px, 0.7fr));
  min-width: 760px;
  gap: 8px;
  align-items: center;
  padding: 11px 12px;
  border-radius: 16px;
  background: rgba(248, 250, 252, 0.88);
  color: var(--text-secondary, #5e6673);
  font-size: 13px;
}

.pr-matrix__row strong {
  color: var(--text-primary, #1e2329);
}

.pr-matrix__row--head {
  background: rgba(15, 159, 110, 0.1);
  color: #0f766e;
  font-weight: 800;
}

.pr-material-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.pr-material-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: 20px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: rgba(248, 250, 252, 0.82);
}

.pr-quote-history {
  margin-top: 12px;
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: rgba(248, 250, 252, 0.6);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pr-quote-history__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  list-style: none;
  margin: 0;
  padding: 0;
}

.pr-quote-history__item {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px 12px;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.85);
  border: 1px solid rgba(15, 23, 42, 0.06);
}

.pr-quote-history__main {
  grid-column: 1 / 2;
  display: flex;
  align-items: baseline;
  gap: 12px;
  font-size: 13px;
}

.pr-quote-history__amount {
  color: rgba(15, 23, 42, 0.7);
}

.pr-quote-history__meta {
  grid-column: 1 / 2;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.6);
}

.pr-empty-hint {
  font-size: 12px;
  color: rgba(15, 23, 42, 0.55);
  margin: 0;
}

.pr-btn--sm {
  padding: 4px 10px;
  font-size: 12px;
}

.pr-profile-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.pr-role-template-card,
.pr-response-loop {
  display: grid;
  gap: 12px;
}

.pr-role-template-card {
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  padding: 16px;
  border: 1px solid rgba(15, 159, 110, 0.14);
  border-radius: 20px;
  background:
    radial-gradient(circle at 100% 0%, rgba(14, 203, 129, 0.12), transparent 32%),
    linear-gradient(135deg, rgba(240, 253, 244, 0.88), rgba(255, 255, 255, 0.9));
}

.pr-role-template-card.is-applied {
  border-color: rgba(15, 159, 110, 0.32);
  box-shadow: 0 12px 28px rgba(15, 159, 110, 0.08);
}

.pr-role-template-card span,
.pr-role-profile-card h3,
.pr-response-loop strong {
  color: #047857;
}

.pr-role-template-card strong {
  display: block;
  margin-top: 4px;
  color: var(--text-primary, #1e2329);
  font-size: 18px;
}

.pr-role-template-card p,
.pr-response-loop span {
  margin: 4px 0 0;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  line-height: 1.6;
}

.pr-role-profile-grid {
  align-items: stretch;
}

.pr-role-profile-card {
  border: 1px solid rgba(15, 159, 110, 0.1);
  background: rgba(248, 250, 252, 0.74);
}

.pr-career-path {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.pr-career-path span {
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 6px 10px;
  border-radius: 999px;
  background: rgba(14, 203, 129, 0.12);
  color: #047857;
  font-size: 12px;
  font-weight: 800;
}

.pr-career-path span:not(:last-child)::after {
  content: '→';
  margin-left: 8px;
  color: rgba(15, 23, 42, 0.35);
}

.pr-training-head {
  align-items: center;
}

.pr-training-total {
  background: rgba(14, 203, 129, 0.12);
  color: #047857;
}

.pr-training-progress {
  display: grid;
  gap: 9px;
  padding: 14px;
  border: 1px solid rgba(14, 203, 129, 0.16);
  border-radius: 18px;
  background:
    radial-gradient(circle at 100% 0%, rgba(14, 203, 129, 0.14), transparent 34%),
    linear-gradient(135deg, rgba(240, 253, 244, 0.86), rgba(255, 255, 255, 0.94));
}

.pr-training-progress__meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.pr-training-progress__meta span,
.pr-training-stage__count {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  font-weight: 700;
}

.pr-training-progress__meta strong {
  color: #047857;
  font-size: 24px;
  font-weight: 850;
  letter-spacing: -0.04em;
}

.pr-training-progress__bar,
.pr-training-stage__meter {
  overflow: hidden;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.07);
}

.pr-training-progress__bar {
  height: 10px;
}

.pr-training-progress__bar span,
.pr-training-stage__meter span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #0ecb81, #38bdf8);
  transition: width 0.28s ease;
}

.pr-training-progress__bar span {
  width: var(--training-progress, 0%);
}

.pr-training-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.pr-training-stage {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 18px;
  background:
    radial-gradient(circle at 100% 0%, rgba(56, 189, 248, 0.08), transparent 30%),
    rgba(248, 250, 252, 0.78);
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease, background 0.18s ease;
}

.pr-training-stage.is-started {
  border-color: rgba(14, 203, 129, 0.2);
  background:
    radial-gradient(circle at 100% 0%, rgba(14, 203, 129, 0.11), transparent 32%),
    rgba(240, 253, 244, 0.74);
}

.pr-training-stage.is-complete {
  border-color: rgba(14, 203, 129, 0.34);
  background:
    radial-gradient(circle at 100% 0%, rgba(14, 203, 129, 0.16), transparent 34%),
    rgba(236, 253, 245, 0.9);
  box-shadow: 0 12px 26px rgba(14, 203, 129, 0.08);
}

.pr-training-stage:hover {
  transform: translateY(-1px);
  box-shadow: 0 14px 28px rgba(15, 23, 42, 0.06);
}

.pr-training-stage__head {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto;
  align-items: start;
  gap: 10px;
}

.pr-training-stage__index {
  display: inline-flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: rgba(14, 203, 129, 0.13);
  color: #047857;
  font-size: 13px;
  font-weight: 850;
}

.pr-training-stage__head strong {
  display: block;
  color: var(--text-primary, #1e2329);
  font-size: 14px;
  font-weight: 850;
}

.pr-training-stage__head p {
  margin: 3px 0 0;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  line-height: 1.5;
}

.pr-training-stage__meter {
  height: 5px;
}

.pr-training-check {
  position: relative;
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  min-height: 34px;
  padding: 7px 9px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.82);
  color: var(--text-primary, #1e2329);
  cursor: pointer;
  transition: border-color 0.16s ease, background 0.16s ease, transform 0.16s ease, color 0.16s ease;
}

.pr-training-check:hover {
  border-color: rgba(14, 203, 129, 0.24);
  background: rgba(255, 255, 255, 0.98);
  transform: translateX(1px);
}

.pr-training-check input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.pr-training-check__box {
  display: inline-flex;
  width: 18px;
  height: 18px;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(15, 23, 42, 0.18);
  border-radius: 7px;
  background: #fff;
  transition: background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}

.pr-training-check__box::after {
  content: '';
  width: 8px;
  height: 5px;
  border-left: 2px solid white;
  border-bottom: 2px solid white;
  opacity: 0;
  transform: rotate(-45deg) scale(0.7);
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.pr-training-check__text {
  min-width: 0;
  color: inherit;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.45;
}

.pr-training-check.is-done {
  border-color: rgba(14, 203, 129, 0.2);
  background: rgba(236, 253, 245, 0.9);
  color: #047857;
}

.pr-training-check.is-done .pr-training-check__box {
  border-color: #0ecb81;
  background: #0ecb81;
  box-shadow: 0 0 0 4px rgba(14, 203, 129, 0.1);
}

.pr-training-check.is-done .pr-training-check__box::after {
  opacity: 1;
  transform: rotate(-45deg) scale(1);
}

.pr-response-loop {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.pr-response-loop article {
  padding: 13px 14px;
  border: 1px solid rgba(15, 159, 110, 0.12);
  border-radius: 16px;
  background: rgba(240, 253, 244, 0.62);
}

.pr-response-loop strong {
  display: block;
  font-size: 13px;
}

.pr-liaison-rule-panel {
  margin-top: 12px;
  padding: 14px;
  border: 1px solid rgba(15, 159, 110, 0.12);
  border-radius: 18px;
  background:
    radial-gradient(circle at 0% 0%, rgba(14, 203, 129, 0.12), transparent 34%),
    rgba(255, 255, 255, 0.72);
}

.pr-liaison-rule-panel__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.pr-liaison-rule-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.pr-liaison-rule-grid article {
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  border-radius: 15px;
  background: rgba(255, 255, 255, 0.76);
}

.pr-liaison-rule-grid span {
  display: inline-flex;
  margin-bottom: 5px;
  color: #047857;
  font-size: 11px;
  font-weight: 800;
}

.pr-liaison-rule-grid strong {
  display: block;
  color: var(--text-primary, #1e2329);
  font-size: 13px;
}

.pr-liaison-rule-grid p {
  margin: 5px 0 0;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  line-height: 1.6;
}

.pr-attendance-report {
  padding: 18px;
  border: 1px solid rgba(15, 159, 110, 0.12);
  border-radius: 24px;
  background:
    radial-gradient(circle at top left, rgba(15, 159, 110, 0.1), transparent 32%),
    rgba(255, 255, 255, 0.74);
}

.pr-collapsible-panel {
  overflow: hidden;
}

.pr-collapsible-panel__summary,
.pr-holiday-rotation__summary {
  cursor: pointer;
  list-style: none;
}

.pr-collapsible-panel__summary::-webkit-details-marker,
.pr-holiday-rotation__summary::-webkit-details-marker {
  display: none;
}

.pr-collapsible-panel__summary::after,
.pr-holiday-rotation__summary::after {
  content: '展开';
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 42px;
  min-height: 26px;
  border-radius: 999px;
  background: rgba(14, 203, 129, 0.1);
  color: #0f9f6e;
  font-size: 12px;
  font-weight: 800;
}

.pr-collapsible-panel[open] .pr-collapsible-panel__summary::after,
.pr-holiday-rotation[open] .pr-holiday-rotation__summary::after {
  content: '收起';
}

.pr-collapsible-panel__body {
  margin-top: 14px;
}

.pr-shift-template-panel {
  padding: 14px;
  border: 1px solid rgba(15, 159, 110, 0.16);
  border-radius: 18px;
  background: rgba(248, 250, 252, 0.82);
}

.pr-shift-template-panel__summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.pr-shift-template-panel__summary div {
  display: grid;
  gap: 3px;
}

.pr-shift-template-panel__summary strong {
  color: var(--text-primary, #1e2329);
  font-size: 14px;
  font-weight: 800;
}

.pr-shift-template-panel__summary span {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.pr-shift-template-panel__body {
  display: grid;
  gap: 12px;
  margin-top: 12px;
}

.pr-shift-template-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.pr-shift-template-list {
  display: grid;
  gap: 8px;
  max-height: 300px;
  overflow-y: auto;
  padding-right: 4px;
}

.pr-shift-template-item {
  display: grid;
  grid-template-columns: minmax(120px, 0.9fr) minmax(98px, 0.55fr) minmax(160px, 0.9fr) minmax(220px, 1.25fr) auto;
  gap: 8px;
  align-items: end;
  padding: 10px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.92);
}

.pr-shift-template-item .pr-field {
  gap: 5px;
}

.pr-shift-template-item .pr-input {
  min-height: 34px;
  border-radius: 11px;
  padding: 8px 10px;
}

.pr-schedule-matrix-block {
  padding: 14px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.05);
}

.pr-schedule-matrix-block > .pr-block__head {
  align-items: center;
  padding: 0 2px 10px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.06);
}

.pr-attendance-toolbar {
  display: grid;
  grid-template-columns: minmax(180px, 240px) minmax(0, 1fr);
  gap: 12px;
  align-items: end;
}

.pr-attendance-toolbar .pr-detail-head__actions {
  justify-content: flex-end;
  flex-wrap: wrap;
}

.pr-attendance-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.pr-attendance-summary article {
  padding: 12px 14px;
  border-radius: 16px;
  background: rgba(248, 250, 252, 0.86);
  border: 1px solid rgba(15, 23, 42, 0.06);
}

.pr-attendance-summary span,
.pr-attendance-row small {
  display: block;
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.pr-attendance-summary strong {
  display: block;
  margin-top: 4px;
  color: var(--text-primary, #1e2329);
  font-size: 15px;
}

.pr-attendance-table {
  display: grid;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.pr-attendance-row {
  display: grid;
  grid-template-columns: minmax(150px, 1.4fr) repeat(7, minmax(70px, 0.62fr)) minmax(160px, 1.3fr);
  min-width: 960px;
  gap: 8px;
  align-items: center;
  padding: 10px;
  border-radius: 18px;
  background: rgba(248, 250, 252, 0.88);
  border: 1px solid rgba(15, 23, 42, 0.05);
}

.pr-attendance-row--head {
  background: rgba(15, 159, 110, 0.1);
  color: #0f766e;
  font-size: 12px;
  font-weight: 800;
}

.pr-attendance-row .pr-input {
  padding: 9px 10px;
  border-radius: 12px;
}

.pr-warning-panel {
  display: grid;
  gap: 8px;
}

.pr-warning-panel--scroll {
  max-height: 240px;
  overflow-y: auto;
  margin-top: 12px;
  padding-right: 4px;
}

.pr-warning-collapsible {
  border: 1px solid rgba(245, 158, 11, 0.22);
  border-radius: 16px;
  padding: 12px 14px;
  background: rgba(255, 251, 235, 0.5);
}

.pr-warning-collapsible__summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
}

.pr-warning-collapsible__summary strong {
  color: #92400e;
  font-weight: 800;
}

.pr-warning-collapsible__summary span {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.pr-warning-empty {
  margin: 0;
  padding: 10px 14px;
  border: 1px dashed rgba(14, 203, 129, 0.32);
  border-radius: 14px;
  background: rgba(240, 253, 244, 0.55);
  color: #0f766e;
  font-size: 12px;
  font-weight: 600;
}

.pr-section-tag--ok {
  background: rgba(14, 203, 129, 0.12) !important;
  color: #0f9f6e !important;
}

.pr-warning-panel article {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid rgba(245, 158, 11, 0.2);
  border-radius: 14px;
  background: rgba(255, 251, 235, 0.8);
  color: #92400e;
  font-size: 12px;
  line-height: 1.5;
}

.pr-warning-panel article.is-danger {
  border-color: rgba(225, 29, 72, 0.2);
  background: rgba(255, 241, 242, 0.82);
  color: #be123c;
}

.pr-warning-panel strong {
  flex: 0 0 auto;
  min-width: 52px;
  font-weight: 800;
}

.pr-holiday-rotation {
  padding: 14px;
  border: 1px solid rgba(14, 203, 129, 0.18);
  border-radius: 18px;
  background:
    radial-gradient(circle at top right, rgba(14, 203, 129, 0.12), transparent 42%),
    rgba(248, 250, 252, 0.82);
}

.pr-holiday-rotation__summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.pr-holiday-rotation__summary strong {
  color: var(--text-primary, #1e2329);
  font-size: 14px;
}

.pr-holiday-rotation__summary span {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.pr-holiday-rotation__body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  align-items: start;
  margin-top: 12px;
}

.pr-rotation-result {
  grid-column: 1 / -1;
  display: grid;
  gap: 8px;
}

.pr-rotation-result p {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
  line-height: 1.6;
}

.pr-rotation-result article {
  display: grid;
  grid-template-columns: minmax(90px, auto) minmax(120px, auto) minmax(0, 1fr);
  gap: 10px;
  align-items: center;
  padding: 9px 10px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  border-radius: 14px;
  background: rgba(var(--bg-panel-rgb, 255, 255, 255), 0.82);
}

.pr-rotation-result strong {
  color: var(--text-primary, #1e2329);
  font-size: 13px;
}

.pr-rotation-result span,
.pr-rotation-result small {
  color: var(--text-secondary, #5e6673);
  font-size: 12px;
}

.pr-toggle {
  margin-top: 12px;
  padding: 10px 14px;
  border-radius: 16px;
  background: rgba(15, 159, 110, 0.06);
  font-size: 13px;
  font-weight: 700;
  color: #0f9f6e;
}

.pr-toggle--inline {
  width: fit-content;
}

.pr-card-sub {
  padding: 14px;
  border-radius: 18px;
}

.pr-card-sub--large {
  padding: 18px;
}

.pr-card-sub--nested {
  box-shadow: none;
}

/* 运营工作详情面板间距优化 */
.pr-operations-layout .pr-card-sub--large {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.pr-operations-layout .pr-card-sub--large .pr-block {
  margin-top: 0;
}
.pr-operations-layout .pr-card-sub--large .pr-block__head {
  margin-bottom: 4px;
}
.pr-operations-layout .pr-form-grid {
  gap: 14px 16px;
}
.pr-operations-layout .pr-field {
  gap: 8px;
}
.pr-operations-layout .pr-field span {
  letter-spacing: 0.02em;
}
.pr-operations-layout .pr-detail-head h2 {
  letter-spacing: 0.01em;
}

.pr-shift-row {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 18px;
  background: rgba(248, 250, 252, 0.88);
  border: 1px solid rgba(0, 0, 0, 0.05);
}

.pr-operations-layout {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

@media (max-width: 1023px) {
  .pr-workbench__chart-row,
  .pr-workbench__hero,
  .pr-layout {
    grid-template-columns: 1fr;
  }

  .pr-workbench__hero-console .pr-workbench__flow-strip {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .pr-layout--schedule-focus {
    --schedule-list-width: 0px;
  }

  .pr-detail-panel--schedule > .pr-schedule-matrix-block {
    width: 100%;
    margin-left: 0;
  }

  .pr-list-panel {
    position: static;
  }

  .pr-material-grid {
    grid-template-columns: 1fr;
  }

  .pr-response-loop,
  .pr-liaison-rule-grid,
  .pr-role-template-card,
  .pr-shift-template-item,
  .pr-training-grid {
    grid-template-columns: 1fr;
  }

  .pr-training-stage__head {
    grid-template-columns: 30px minmax(0, 1fr);
  }

  .pr-training-stage__count {
    grid-column: 2;
  }
}

@media (max-width: 767px) {
  .pr-reminders__grid,
  .pr-stats,
  .pr-tabs,
  .pr-workbench__compact-grid,
  .pr-workbench__flow-strip,
  .pr-workbench__hero-console .pr-workbench__flow-strip,
  .pr-signal-grid,
  .pr-form-grid,
  .pr-filter-grid {
    grid-template-columns: 1fr 1fr;
  }

  .pr-workbench__toolbar,
  .pr-detail-head,
  .pr-workbench__compact-head,
  .pr-workbench__hero-actions {
    flex-direction: column;
    align-items: flex-start;
  }

  .pr-panel,
  .pr-reminders,
  .pr-workbench__compact-overview,
  .pr-workbench__hero {
    padding: 14px;
    border-radius: 16px;
  }

  .pr-mini-metric strong {
    font-size: 24px;
  }

  .pr-stat-card strong {
    font-size: 21px;
  }

  .pr-workbench__hero h1 {
    font-size: 21px;
  }

  .pr-training-progress,
  .pr-training-stage {
    padding: 12px;
  }

  .pr-workbench__compact-head h1 {
    font-size: 24px;
  }

  .pr-flow-step {
    min-height: 68px;
  }

  .pr-bar,
  .pr-focus-item {
    grid-template-columns: 1fr;
    gap: 6px;
  }

  .pr-matrix__row {
    min-width: 680px;
  }
}

@keyframes prWorkbenchRise {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .pr-workbench__compact-overview,
  .pr-workbench__hero,
  .pr-stat-card {
    animation: none;
  }

  .pr-reminder,
  .pr-list-item,
  .pr-chip,
  .pr-button,
  .pr-link-btn,
  .pr-icon-btn,
  .pr-tabs__item,
  button.pr-flow-step {
    transition: none;
  }
}
</style>
