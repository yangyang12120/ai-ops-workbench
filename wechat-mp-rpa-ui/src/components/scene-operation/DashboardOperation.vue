<script setup>
/**
 * DashboardOperation.vue
 * 舆情公关工作看板 — 独立于新媒体运营的工作看板
 *
 * 包含：欢迎区 + 公关快捷入口 + 危机预警摘要 + SOP 状态
 */
import { computed, onMounted } from 'vue'
import GlassCard from '../ui/GlassCard.vue'
import StatCard from '../ui/widgets/StatCard.vue'
import MiniBarChart from '../ui/widgets/MiniBarChart.vue'
import ProgressRing from '../ui/widgets/ProgressRing.vue'
import ActivityFeed from '../ui/widgets/ActivityFeed.vue'
import { useAppStore } from '../../stores/app.js'
import { useWorkspaceStore } from '../../stores/workspace.js'
import { useCountUp } from '../../composables/useCountUp.js'

const store = useAppStore()
const ws = useWorkspaceStore()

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

const operationStats = computed(() => {
  const runs = store.history || []
  const failed = runs.filter(run => run.status && run.status !== 'completed').length
  const completed = runs.filter(run => run.status === 'completed').length
  return {
    active: store.isRunning ? 1 : 0,
    tasks: Math.max(4, runs.length || 0),
    files: ws.files.length,
    risk: Math.min(100, 28 + failed * 9),
    successRate: runs.length ? Math.round((completed / runs.length) * 100) : 86,
  }
})

const weeklyOpsData = computed(() => {
  const base = (store.history || []).length
  return [2, 4, 3, 7, 5, 6, Math.max(4, base)]
})

const riskSegments = computed(() => [
  { label: '客户续费', value: 42, color: 'green' },
  { label: '运营排班', value: 31, color: 'blue' },
  { label: '舆情节点', value: 18, color: 'amber' },
  { label: 'SOP 缺口', value: 9, color: 'rose' },
])

const activityItems = computed(() => {
  const runs = (store.history || []).slice(0, 5)
  if (runs.length) {
    return runs.map(run => ({
      label: run.title || run.theme || run.kind || '运营任务',
      detail: run.status === 'completed' ? '任务完成，等待复盘' : '需要检查失败原因',
      time: run.createdAt ? new Date(run.createdAt).toLocaleString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '刚刚',
      icon: run.status === 'completed' ? 'check' : 'alert',
      color: run.status === 'completed' ? 'success' : 'warning',
    }))
  }
  return [
    { label: '续费跟进池', detail: '客户 A / 客户 B 进入本周重点沟通', time: '09:30', icon: 'info', color: 'success' },
    { label: '排班检查', detail: '运营同事周排班已同步到任务看板', time: '10:15', icon: 'check', color: 'info' },
    { label: 'SOP 补齐', detail: '新增文件可转成流程草案', time: '11:20', icon: 'doc', color: 'warning' },
  ]
})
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

    <section class="dashboard-op__overview">
      <StatCard label="进行中" :value="operationStats.active" icon="rocket" color="success" />
      <StatCard label="本周事项" :value="operationStats.tasks" icon="clock" color="warning" />
      <StatCard label="资料库" :value="operationStats.files" icon="doc" color="info" />
      <div class="dashboard-op__ring-card glass-card hover-lift">
        <ProgressRing :value="operationStats.successRate" color="success" :size="54" label="闭环率" />
        <div>
          <p>运营闭环率</p>
          <strong>{{ operationStats.successRate }}%</strong>
        </div>
      </div>
    </section>

    <!-- ═══ 最近运行 ═══ -->
    <section class="dashboard-op__analytics">
      <GlassCard class="!p-5 dashboard-op__chart-card">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Ops Trend</p>
            <h2 class="section-title text-base">本周运营趋势</h2>
          </div>
          <span class="meta-pill">7 天</span>
        </div>
        <MiniBarChart :data="weeklyOpsData" color="success" :height="72" :labels="['一','二','三','四','五','六','日']" />
      </GlassCard>

      <GlassCard class="!p-5 dashboard-op__chart-card">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Risk Map</p>
            <h2 class="section-title text-base">事项分布</h2>
          </div>
          <span class="meta-pill">{{ operationStats.risk }} 风险分</span>
        </div>
        <div class="dashboard-op__risk-list">
          <div v-for="item in riskSegments" :key="item.label" class="dashboard-op__risk-row">
            <span>{{ item.label }}</span>
            <div class="dashboard-op__risk-meter">
              <i :class="`dashboard-op__risk-fill--${item.color}`" :style="{ width: item.value + '%' }" />
            </div>
            <strong>{{ item.value }}%</strong>
          </div>
        </div>
      </GlassCard>
    </section>

    <section class="dashboard-op__bottom-grid">
      <GlassCard class="!p-5">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Activity Feed</p>
            <h2 class="section-title text-base">实时动态</h2>
          </div>
          <span class="meta-pill">{{ activityItems.length }} 条</span>
        </div>
        <ActivityFeed :items="activityItems" :max-items="6" />
      </GlassCard>

      <GlassCard class="!p-5 dashboard-op__strategy-card">
        <p class="kicker">Next Best Actions</p>
        <h2 class="section-title text-base mb-3">AI 建议动作</h2>
        <div class="dashboard-op__next-list">
          <button @click="ws.setPage('customers')">优先检查续费意向低的客户</button>
          <button @click="ws.setPage('operations')">同步本周排班和考勤异常</button>
          <button @click="ws.setPage('sop-engine')">把高频问题生成 SOP 草案</button>
        </div>
      </GlassCard>
    </section>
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
  position: relative;
  overflow: hidden;
  padding: 32px !important;
  background:
    radial-gradient(circle at 88% 20%, rgba(14, 203, 129, 0.18), transparent 26%),
    radial-gradient(circle at 10% 0%, rgba(59, 130, 246, 0.12), transparent 28%),
    linear-gradient(135deg, #ffffff 0%, #f4fffb 52%, #eef6ff 100%) !important;
  border-color: rgba(14, 203, 129, 0.18) !important;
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

.dashboard-op__overview {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.dashboard-op__ring-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px !important;
  border-radius: 18px !important;
}
.dashboard-op__ring-card p {
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 700;
}
.dashboard-op__ring-card strong {
  color: var(--text-primary);
  font-size: 22px;
  font-weight: 900;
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

.dashboard-op__analytics,
.dashboard-op__bottom-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.dashboard-op__chart-card {
  overflow: hidden;
}
.dashboard-op__risk-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dashboard-op__risk-row {
  display: grid;
  grid-template-columns: 84px 1fr 44px;
  align-items: center;
  gap: 10px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 800;
}
.dashboard-op__risk-row strong {
  color: var(--text-primary);
  text-align: right;
}
.dashboard-op__risk-meter {
  overflow: hidden;
  height: 9px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
}
.dashboard-op__risk-meter i {
  display: block;
  height: 100%;
  border-radius: inherit;
  animation: riskGrow 0.75s var(--ease-emphasis) both;
}
.dashboard-op__risk-fill--green { background: linear-gradient(90deg, #10b981, #0ecb81); }
.dashboard-op__risk-fill--blue { background: linear-gradient(90deg, #60a5fa, #2563eb); }
.dashboard-op__risk-fill--amber { background: linear-gradient(90deg, #f59e0b, #f97316); }
.dashboard-op__risk-fill--rose { background: linear-gradient(90deg, #fb7185, #e11d48); }
.dashboard-op__strategy-card {
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.95), rgba(240, 253, 250, 0.86)),
    radial-gradient(circle at 100% 100%, rgba(14, 203, 129, 0.18), transparent 32%) !important;
}
.dashboard-op__next-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dashboard-op__next-list button {
  width: 100%;
  padding: 14px 16px;
  border: 1px solid rgba(14, 203, 129, 0.16);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.78);
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 850;
  text-align: left;
  cursor: pointer;
  transition: transform 0.22s var(--ease-emphasis), box-shadow 0.22s var(--ease-emphasis);
}
.dashboard-op__next-list button:hover {
  transform: translateX(4px);
  box-shadow: 0 12px 26px rgba(14, 203, 129, 0.10);
}

@keyframes riskGrow {
  from { width: 0; }
}

.shortcut-icon {
  border-radius: 12px;
}
.shortcut-icon--danger { background: var(--color-danger-dim); color: var(--color-danger); }
.shortcut-icon--green { background: var(--color-success-dim); color: var(--color-success); }
.shortcut-icon--blue { background: var(--color-info-dim); color: var(--color-info); }
.shortcut-icon--gold { background: var(--brand-dim); color: var(--brand); }
.shortcut-icon--mint { background: rgba(14, 203, 129, 0.12); color: #0f9f6e; }

/* ── 响应式 ── */
@media (max-width: 1000px) {
  .dashboard-op__hero-content {
    flex-direction: column;
    gap: 16px;
  }
  .dashboard-op__shortcuts {
    grid-template-columns: repeat(2, 1fr);
  }
  .dashboard-op__overview,
  .dashboard-op__analytics,
  .dashboard-op__bottom-grid {
    grid-template-columns: 1fr;
  }
}
</style>
