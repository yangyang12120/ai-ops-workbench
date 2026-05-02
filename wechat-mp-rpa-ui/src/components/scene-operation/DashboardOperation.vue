<script setup>
/**
 * DashboardOperation.vue
 * 舆情公关工作看板 — 独立于新媒体运营的工作看板
 *
 * 包含：欢迎区 + 公关快捷入口 + 危机预警摘要 + SOP 状态
 */
import { computed } from 'vue'
import GlassCard from '../ui/GlassCard.vue'
import { useAppStore } from '../../stores/app.js'
import { useWorkspaceStore } from '../../stores/workspace.js'
import { useCountUp } from '../../composables/useCountUp.js'
import { loadOperationTaskSync } from '../../services/operationTaskSync.js'

const store = useAppStore()
const ws = useWorkspaceStore()
const operationSync = computed(() => loadOperationTaskSync() || {})

// 时间问候语
const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 12) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})

// 最近运行记录（取前 5 条）
const recentRuns = computed(() => (store.history || []).slice(0, 5))

// count-up 动画
const runningCount = useCountUp(computed(() => store.isRunning ? 1 : 0))
const historyCount = useCountUp(computed(() => store.history?.length || 0))
const fileCount = useCountUp(computed(() => ws.files.length))

function addDays(date, days) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function dateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatDay(date) {
  return date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
}

function formatWeekday(date) {
  return date.toLocaleDateString('zh-CN', { weekday: 'short' })
}

const calendarDays = computed(() => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(today, index)
    return {
      key: dateKey(date),
      date,
      day: formatDay(date),
      weekday: formatWeekday(date),
      isToday: index === 0,
    }
  })
})

const calendarEvents = computed(() => {
  const tasks = Array.isArray(operationSync.value?.tasks) ? operationSync.value.tasks : []
  const ranking = Array.isArray(operationSync.value?.priorityRanking) ? operationSync.value.priorityRanking : []
  const snapshot = operationSync.value?.snapshot || {}
  const events = []

  tasks.slice(0, 8).forEach((task, index) => {
    const day = calendarDays.value[Math.min(index, calendarDays.value.length - 1)]
    events.push({
      id: task.id || task.externalId || `task-${index}`,
      date: day.key,
      type: task.area || 'operations',
      title: task.title || '待处理任务',
      desc: task.description || task.desc || task.owner || '',
      priority: task.priority || 'mid',
      targetPage: task.area === 'customers' ? 'customers'
        : task.area === 'products' ? 'products'
          : task.area === 'monitoring' ? 'monitoring'
            : 'kanban',
    })
  })

  ranking.slice(0, 3).forEach((item, index) => {
    const day = calendarDays.value[index]
    if (!day) return
    events.push({
      id: `rank-${item.key || index}`,
      date: day.key,
      type: item.key || 'strategy',
      title: `策略复盘：${item.label || item.key || '运营事项'}`,
      desc: item.reason || '根据当前业务优先级生成',
      priority: index === 0 ? 'high' : 'mid',
      targetPage: item.key === 'customers' ? 'customers'
        : item.key === 'products' ? 'products'
          : item.key === 'monitoring' ? 'monitoring'
            : 'operations',
    })
  })

  if (snapshot.customers?.trialEndingSoon) {
    events.push({
      id: 'trial-review',
      date: calendarDays.value[0].key,
      type: 'customers',
      title: '试用客户转化检查',
      desc: `${snapshot.customers.trialEndingSoon} 个试用客户临近到期`,
      priority: 'high',
      targetPage: 'customers',
    })
  }
  if (snapshot.operations?.blockerCount) {
    events.push({
      id: 'blocker-review',
      date: calendarDays.value[0].key,
      type: 'operations',
      title: '运营阻塞项清理',
      desc: `${snapshot.operations.blockerCount} 位同事存在阻塞`,
      priority: 'high',
      targetPage: 'operations',
    })
  }
  if (!snapshot.monitoring?.scheduleCount) {
    events.push({
      id: 'schedule-gap',
      date: calendarDays.value[1]?.key || calendarDays.value[0].key,
      type: 'monitoring',
      title: '补齐本周排班',
      desc: '避免运营/监测窗口空档',
      priority: 'mid',
      targetPage: 'monitoring',
    })
  }

  return events
})

function eventsForDay(dayKey) {
  return calendarEvents.value.filter((event) => event.date === dayKey).slice(0, 4)
}

const todayEvents = computed(() => eventsForDay(calendarDays.value[0]?.key).slice(0, 5))

function eventTone(type) {
  const map = {
    customers: 'customer',
    products: 'product',
    monitoring: 'monitoring',
    operations: 'operations',
    ai: 'ai',
  }
  return map[type] || 'strategy'
}

function openCalendarEvent(event) {
  ws.setPage(event.targetPage || 'kanban')
}
</script>

<template>
  <div class="dashboard-op anim-fade-up">
    <!-- ═══ 欢迎区 ═══ -->
    <div class="dashboard-op__hero glass-card hover-lift">
      <div class="dashboard-op__hero-content">
        <div>
          <p class="kicker">Dashboard</p>
          <h1 class="dashboard-op__greeting">{{ greeting }}，欢迎回来</h1>
          <p class="dashboard-op__subtitle">
            <template v-if="store.isRunning">
              <span class="inline-flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                系统运行中 — {{ store.taskLabelText(store.activeTask) }}
              </span>
            </template>
            <template v-else>
              一切就绪，舆情监控正常运行中。
            </template>
          </p>
        </div>
        <div class="dashboard-op__hero-stats">
          <div class="glass-inset p-3 rounded-xl text-center min-w-[80px]">
            <p class="dashboard-op__stat-label">运行中</p>
            <p class="dashboard-op__stat-value anim-count-pulse">{{ runningCount.displayValue }}</p>
          </div>
          <div class="glass-inset p-3 rounded-xl text-center min-w-[80px]">
            <p class="dashboard-op__stat-label">历史</p>
            <p class="dashboard-op__stat-value anim-count-pulse">{{ historyCount.displayValue }}</p>
          </div>
          <div class="glass-inset p-3 rounded-xl text-center min-w-[80px]">
            <p class="dashboard-op__stat-label">文件</p>
            <p class="dashboard-op__stat-value anim-count-pulse">{{ fileCount.displayValue }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ 公关快捷入口 ═══ -->
    <div class="dashboard-op__shortcuts anim-stagger">
      <button class="dashboard-op__shortcut glass-card hover-lift" @click="ws.setPage('kanban')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2 shortcut-icon shortcut-icon--danger">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">任务中枢</p>
        <p class="text-[12px] mt-0.5 text-secondary">AI、提醒与预警统一汇总</p>
      </button>
      <button class="dashboard-op__shortcut glass-card hover-lift" @click="ws.setPage('sop-engine')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2 shortcut-icon shortcut-icon--green">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.25 2.25 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">SOP 引擎</p>
        <p class="text-[12px] mt-0.5 text-secondary">标准操作流程</p>
      </button>
      <button class="dashboard-op__shortcut glass-card hover-lift" @click="ws.setPage('training-vault')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2 shortcut-icon shortcut-icon--blue">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">培训文档库</p>
        <p class="text-[12px] mt-0.5 text-secondary">团队知识沉淀</p>
      </button>
      <button class="dashboard-op__shortcut glass-card hover-lift" @click="ws.setPage('files')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2 shortcut-icon shortcut-icon--gold">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">个人库</p>
        <p class="text-[12px] mt-0.5 text-secondary">{{ ws.files.length }} 个文件</p>
      </button>
      <button class="dashboard-op__shortcut glass-card hover-lift" @click="ws.setPage('pr-management')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2 shortcut-icon shortcut-icon--mint">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4.5 6.75A2.25 2.25 0 016.75 4.5h10.5A2.25 2.25 0 0119.5 6.75v10.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 17.25V6.75z"/>
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M8.25 9h7.5M8.25 12h7.5M8.25 15h4.5"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">业务管理</p>
        <p class="text-[12px] mt-0.5 text-secondary">产品、客户、人员与排班</p>
      </button>
    </div>

    <section class="op-calendar glass-card hover-lift">
      <div class="op-calendar__head">
        <div>
          <p class="kicker">Operation Calendar</p>
          <h2 class="section-title text-base">运营日历</h2>
          <p class="op-calendar__subtitle">客户跟进、排班、SOP 复盘和策略优先级统一落到 7 天视图。</p>
        </div>
        <button class="op-calendar__btn" type="button" @click="ws.setPage('kanban')">进入任务看板</button>
      </div>

      <div class="op-calendar__grid">
        <article
          v-for="day in calendarDays"
          :key="day.key"
          class="op-day"
          :class="{ 'op-day--today': day.isToday }"
        >
          <div class="op-day__date">
            <strong>{{ day.day }}</strong>
            <span>{{ day.weekday }}</span>
          </div>
          <button
            v-for="event in eventsForDay(day.key)"
            :key="event.id"
            type="button"
            class="op-event"
            :class="`op-event--${eventTone(event.type)}`"
            @click="openCalendarEvent(event)"
          >
            <strong>{{ event.title }}</strong>
            <span>{{ event.desc || '点击进入处理' }}</span>
          </button>
          <p v-if="!eventsForDay(day.key).length" class="op-day__empty">暂无安排</p>
        </article>
      </div>

      <div class="op-calendar__today">
        <span>今日重点</span>
        <button
          v-for="event in todayEvents"
          :key="`today-${event.id}`"
          type="button"
          @click="openCalendarEvent(event)"
        >{{ event.title }}</button>
        <em v-if="!todayEvents.length">今天没有高优先级运营事项。</em>
      </div>
    </section>

    <!-- ═══ 最近运行 ═══ -->
    <GlassCard class="!p-5">
      <div class="flex items-center justify-between mb-3">
        <div>
          <p class="kicker">Recent Runs</p>
          <h2 class="section-title text-base">最近运行</h2>
        </div>
        <span class="meta-pill">{{ store.history?.length || 0 }} 条记录</span>
      </div>

      <div class="space-y-2 max-h-80 overflow-y-auto pr-1">
        <article v-for="run in recentRuns" :key="run.id" class="glass-inset p-3 rounded-xl">
          <div class="flex items-center justify-between gap-2 mb-1">
            <div class="min-w-0">
              <p class="capitalize text-xs text-secondary">{{ run.kind }}</p>
              <p class="text-sm font-semibold text-primary truncate">{{ run.title || run.theme || '-' }}</p>
            </div>
            <span class="px-2 py-0.5 rounded-full flex-shrink-0 font-semibold text-[11px]"
              :class="run.status === 'completed' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'">
              {{ run.status === 'completed' ? '成功' : '失败' }}
            </span>
          </div>
        </article>
        <p v-if="!recentRuns.length" class="text-xs text-center py-8 text-tertiary">暂无运行记录</p>
      </div>
    </GlassCard>
  </div>
</template>

<style scoped>
.dashboard-op {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 100%;
}

/* ── Hero ── */
.dashboard-op__hero {
  padding: 28px 32px !important;
}
.dashboard-op__hero-content {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 32px;
}
.dashboard-op__greeting {
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.02em;
  margin-bottom: 4px;
  color: var(--text-primary);
}
.dashboard-op__subtitle {
  font-size: 15px;
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-secondary);
}
.dashboard-op__hero-stats {
  display: flex;
  gap: 12px;
  flex-shrink: 0;
}

/* ── 统计卡片 ── */
.dashboard-op__stat-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 4px;
  letter-spacing: 0.02em;
}
.dashboard-op__stat-value {
  font-size: 30px;
  font-weight: 800;
  color: var(--text-primary);
  line-height: 1.1;
}

/* ── 语义化文字色（自动跟随亮/暗模式） ── */
.text-primary { color: var(--text-primary); }
.text-secondary { color: var(--text-secondary); }
.text-tertiary { color: var(--text-tertiary); }

/* ── 快捷入口 ── */
.dashboard-op__shortcuts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 12px;
}
.dashboard-op__shortcut {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 20px 12px !important;
  cursor: pointer;
  transition: all 0.2s ease;
  border: none;
  width: 100%;
  background: transparent;
}
.dashboard-op__shortcut:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
}

.shortcut-icon {
  border-radius: 12px;
}
.shortcut-icon--danger { background: var(--color-danger-dim); color: var(--color-danger); }
.shortcut-icon--green { background: var(--color-success-dim); color: var(--color-success); }
.shortcut-icon--blue { background: var(--color-info-dim); color: var(--color-info); }
.shortcut-icon--gold { background: var(--brand-dim); color: var(--brand); }
.shortcut-icon--mint { background: rgba(14, 203, 129, 0.12); color: #0f9f6e; }

.op-calendar {
  padding: 22px !important;
}
.op-calendar__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.op-calendar__subtitle {
  margin-top: 4px;
  color: var(--text-secondary);
  font-size: 13px;
}
.op-calendar__btn {
  flex-shrink: 0;
  padding: 8px 14px;
  border: 1px solid rgba(14, 203, 129, 0.22);
  border-radius: 999px;
  color: #0f9f6e;
  background: rgba(14, 203, 129, 0.08);
  font-size: 12px;
  font-weight: 800;
  transition: transform 0.18s ease, background 0.18s ease;
}
.op-calendar__btn:hover {
  transform: translateY(-1px);
  background: rgba(14, 203, 129, 0.14);
}
.op-calendar__grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 10px;
}
.op-day {
  min-height: 172px;
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background:
    linear-gradient(180deg, rgba(255,255,255,0.86), rgba(255,255,255,0.62)),
    rgba(255,255,255,0.7);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.8);
}
.op-day--today {
  border-color: rgba(14, 203, 129, 0.32);
  background:
    linear-gradient(180deg, rgba(14,203,129,0.16), rgba(255,255,255,0.72)),
    rgba(255,255,255,0.74);
}
.op-day__date {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.op-day__date strong {
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 900;
}
.op-day__date span {
  color: var(--text-tertiary);
  font-size: 11px;
  font-weight: 700;
}
.op-event {
  width: 100%;
  display: block;
  margin-top: 7px;
  padding: 8px;
  border: 1px solid transparent;
  border-radius: 12px;
  text-align: left;
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}
.op-event:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 18px rgba(15, 23, 42, 0.08);
}
.op-event strong {
  display: block;
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 850;
  line-height: 1.35;
}
.op-event span {
  display: block;
  margin-top: 3px;
  color: var(--text-secondary);
  font-size: 10px;
  line-height: 1.35;
}
.op-event--customer { background: rgba(59, 130, 246, 0.08); border-color: rgba(59, 130, 246, 0.16); }
.op-event--product { background: rgba(240, 185, 11, 0.1); border-color: rgba(240, 185, 11, 0.18); }
.op-event--monitoring { background: rgba(20, 184, 166, 0.1); border-color: rgba(20, 184, 166, 0.18); }
.op-event--operations { background: rgba(14, 203, 129, 0.1); border-color: rgba(14, 203, 129, 0.18); }
.op-event--ai { background: rgba(99, 102, 241, 0.09); border-color: rgba(99, 102, 241, 0.16); }
.op-event--strategy { background: rgba(100, 116, 139, 0.08); border-color: rgba(100, 116, 139, 0.14); }
.op-day__empty {
  margin-top: 28px;
  color: var(--text-tertiary);
  font-size: 12px;
  text-align: center;
}
.op-calendar__today {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid rgba(15, 23, 42, 0.08);
}
.op-calendar__today span {
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.08em;
}
.op-calendar__today button {
  padding: 6px 10px;
  border: 1px solid rgba(14, 203, 129, 0.2);
  border-radius: 999px;
  color: #0f9f6e;
  background: rgba(14, 203, 129, 0.08);
  font-size: 12px;
  font-weight: 800;
}
.op-calendar__today em {
  color: var(--text-tertiary);
  font-size: 12px;
  font-style: normal;
}

/* ── 响应式 ── */
@media (max-width: 1000px) {
  .dashboard-op__hero-content {
    flex-direction: column;
    gap: 16px;
  }
  .dashboard-op__shortcuts {
    grid-template-columns: repeat(2, 1fr);
  }
  .op-calendar__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .op-calendar__head {
    flex-direction: column;
  }
  .op-calendar__grid {
    grid-template-columns: 1fr;
  }
}
</style>
