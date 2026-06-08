<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import GlassCard from '../ui/GlassCard.vue'
import ActivityFeed from '../ui/widgets/ActivityFeed.vue'
import ParticleField from './ParticleField.vue'
import CustomerForceGraph from './CustomerForceGraph.vue'
import SentimentTerrain from './SentimentTerrain.vue'
import OpsBarField from './OpsBarField.vue'
import { useAppStore } from '../../stores/app.js'
import { useWorkspaceStore } from '../../stores/workspace.js'
import { loadOperationTaskSync, OPERATION_TASK_SYNC_EVENT } from '../../services/operationTaskSync.js'

const store = useAppStore()
const ws = useWorkspaceStore()
const taskSyncPayload = ref(loadOperationTaskSync())
const threeFoldOpen = ref(false)

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 12) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})

const operationStats = computed(() => {
  const runs = store.history || []
  const failed = runs.filter(run => run.status && run.status !== 'completed').length
  const completed = runs.filter(run => run.status === 'completed').length
  const successRate = runs.length ? Math.round((completed / runs.length) * 100) : 86
  return {
    active: store.isRunning ? 1 : 0,
    tasks: Math.max(4, runs.length || 0),
    files: ws.files.length,
    risk: Math.min(100, 26 + failed * 11),
    successRate,
    alertLevel: failed > 2 ? '高' : failed > 0 ? '中' : '低',
  }
})

const weeklyOpsData = computed(() => {
  const base = (store.history || []).length
  return [2, 4, 3, 7, 5, 6, Math.max(4, base)]
})

const taskSnapshot = computed(() => taskSyncPayload.value?.snapshot || {})

const riskSegments = computed(() => [
  { label: '客户续费', value: Math.max(1, Number(taskSnapshot.value.customers?.renewalRisk || taskSnapshot.value.customers?.trialEndingSoon || 42)), color: 'green' },
  { label: '监测排班', value: Math.max(1, Number(taskSnapshot.value.monitoring?.warningCount || taskSnapshot.value.monitoring?.scheduleCount || 31)), color: 'blue' },
  { label: '舆情节点', value: Math.max(1, Number(taskSnapshot.value.monitoring?.reminderCount || taskSnapshot.value.monitoring?.handoverCount || 18)), color: 'amber' },
  { label: 'SOP 缺口', value: Math.max(1, Number(taskSnapshot.value.products?.missingFunctions || taskSnapshot.value.products?.missingPrice || 9)), color: 'rose' },
])

const compactFocusItems = computed(() => [
  { label: '客户续费', value: taskSnapshot.value.customers?.renewalRisk || taskSnapshot.value.customers?.trialEndingSoon || 0, detail: '续费风险 / 试用到期', page: 'customers', tone: 'blue' },
  { label: '监测预警', value: Number(taskSnapshot.value.monitoring?.warningCount || 0), detail: '核对本周监测排班', page: 'monitoring', tone: 'amber' },
  { label: '资料缺口', value: Number(taskSnapshot.value.products?.missingPrice || 0) + Number(taskSnapshot.value.products?.missingFunctions || 0), detail: '补齐报价和主功能', page: 'products', tone: 'rose' },
  { label: '运营阻塞', value: Number(taskSnapshot.value.operations?.blockerCount || 0), detail: '人员状态 / 晋升复盘', page: 'operations', tone: 'green' },
])

const commandStatusSteps = computed(() => [
  { label: '捕获', value: operationStats.value.active ? '运行中' : '待触发', tone: operationStats.value.active ? 'green' : 'blue' },
  { label: '研判', value: `${operationStats.value.risk} 风险分`, tone: operationStats.value.risk > 60 ? 'rose' : operationStats.value.risk > 40 ? 'amber' : 'green' },
  { label: '分派', value: `${compactFocusItems.value.reduce((sum, item) => sum + Number(item.value || 0), 0)} 待处理`, tone: 'amber' },
  { label: '闭环', value: `${operationStats.value.successRate}%`, tone: 'green' },
])

const dashboardMetrics = computed(() => {
  const renewalCount = Number(taskSnapshot.value.customers?.renewalRisk || taskSnapshot.value.customers?.trialEndingSoon || 0)
  const warningCount = Number(taskSnapshot.value.monitoring?.warningCount || 0)
  const materialGap = Number(taskSnapshot.value.products?.missingPrice || 0) + Number(taskSnapshot.value.products?.missingFunctions || 0)
  const blockerCount = Number(taskSnapshot.value.operations?.blockerCount || 0)
  const pendingTotal = compactFocusItems.value.reduce((sum, item) => sum + Number(item.value || 0), 0)
  return [
    { label: '待接收', value: Math.max(3, operationStats.value.tasks - operationStats.value.active), detail: '待处理线索', page: 'kanban', tone: 'blue', icon: 'M12 3v10m0 0l4-4m-4 4L8 9M4 17.5A2.5 2.5 0 006.5 20h11a2.5 2.5 0 002.5-2.5V16' },
    { label: '研判', value: operationStats.value.risk, detail: '风险分', page: 'kanban', tone: 'green', icon: 'M12 3l7 3v5c0 4.6-3 8.2-7 10-4-1.8-7-5.4-7-10V6l7-3z' },
    { label: '分派', value: Math.max(2, pendingTotal), detail: '待处理', page: 'kanban', tone: 'amber', icon: 'M16 11a4 4 0 10-8 0m8 0c0 2.5-1.5 4.5-4 4.5S8 13.5 8 11m8 0c2.3.5 4 2.2 4 4.5V18H4v-2.5c0-2.3 1.7-4 4-4.5' },
    { label: '闭环', value: `${operationStats.value.successRate}%`, detail: '闭环率', page: 'kanban', tone: 'green', icon: 'M20 6L9 17l-5-5' },
    { label: '客户续费', value: Math.max(2, renewalCount), detail: '续费风险 / 试用到期', page: 'customers', tone: 'blue', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zm-7 8a7 7 0 0114 0' },
    { label: '监测预警', value: warningCount, detail: '核对本周监测排班', page: 'monitoring', tone: 'amber', icon: 'M12 4l8 14H4L12 4zm0 5v4m0 3h.01' },
    { label: '资料缺口', value: materialGap, detail: '补齐报价和主功能', page: 'products', tone: 'violet', icon: 'M4 6.5A2.5 2.5 0 016.5 4H10l2 2h5.5A2.5 2.5 0 0120 8.5v9A2.5 2.5 0 0117.5 20h-11A2.5 2.5 0 014 17.5v-11z' },
    { label: '运营阻塞', value: blockerCount, detail: '人员状态 / 晋升复盘', page: 'operations', tone: 'rose', icon: 'M5 12h14M12 5v14' },
  ]
})

const pipelineCards = computed(() => [
  { label: '运行中', value: operationStats.value.active, page: 'kanban', tone: 'green', icon: 'M8 5v14l11-7L8 5z' },
  { label: '历史任务', value: store.history?.length || operationStats.value.tasks, page: 'kanban', tone: 'mint', icon: 'M12 8v5l3 2m5-3a8 8 0 11-16 0 8 8 0 0116 0z' },
  { label: '资料库', value: operationStats.value.files, page: 'training-vault', tone: 'blue', icon: 'M7 4h6l4 4v12H7V4zm6 0v5h5' },
])

const radarNodes = computed(() => [
  { label: '客户', value: '续费跟进', x: 48, y: 18, tone: 'green' },
  { label: '舆情', value: `${operationStats.value.risk} 风险分`, x: 78, y: 44, tone: 'amber' },
  { label: '运营', value: '人员池就绪', x: 52, y: 76, tone: 'blue' },
  { label: 'SOP', value: '流程补齐', x: 18, y: 50, tone: 'mint' },
])

const phase3Highlights = [
  { title: '3D 关系节点图', desc: '客户 / 舆情 / 运营 / SOP 联动成一张态势网', tone: 'green' },
  { title: 'WebGL 运营地形', desc: '把本周事项强弱做成可旋转的 3D 时间地形', tone: 'blue' },
  { title: '3D 风险柱阵', desc: '续费、监测排班、舆情、SOP 分布直接立体化呈现', tone: 'amber' },
]

const commandCards = [
  { page: 'products', title: '产品管理', desc: '产品、价格、主功能', icon: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10', tone: 'blue' },
  { page: 'customers', title: '客户管理', desc: '续费意向和跟进记录', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M9 20H4v-2a3 3 0 015.356-1.857M15 7a3 3 0 11-6 0 3 3 0 016 0z', tone: 'amber' },
  { page: 'monitoring', title: '监测排班', desc: '周表、节点与异常波动', icon: 'M3 13h2l2-6 4 12 3-9 2 3h5', tone: 'rose' },
  { page: 'operations', title: '运营工作', desc: '人员、绩效、考勤、晋升', icon: 'M9 17v-6h6v6m2 4H7a2 2 0 01-2-2V7a2 2 0 012-2h3l2-2h4l2 2h3a2 2 0 012 2v12a2 2 0 01-2 2z', tone: 'mint' },
  { page: 'sop-engine', title: 'AI 流程引擎', desc: '文件转流程和标准动作', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z', tone: 'green' },
]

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
    { label: '监测排班检查', detail: '本周监测排班已同步，等待值班复核', time: '10:15', icon: 'check', color: 'info' },
    { label: 'SOP 补齐', detail: '新增文件可转成流程草案', time: '11:20', icon: 'doc', color: 'warning' },
  ]
})

function onOperationTaskSync(event) {
  taskSyncPayload.value = event.detail || loadOperationTaskSync()
}

onMounted(() => {
  window.addEventListener(OPERATION_TASK_SYNC_EVENT, onOperationTaskSync)
})

onBeforeUnmount(() => {
  window.removeEventListener(OPERATION_TASK_SYNC_EVENT, onOperationTaskSync)
})
</script>

<template>
  <div class="dashboard-op anim-fade-up">
    <section class="dashboard-op__top-grid">
      <div class="dashboard-op__hero">
        <div class="dashboard-op__hero-copy">
          <div class="dashboard-op__phase-label">
            <span>公关运营</span>
            <b>{{ greeting }} · 今日重点</b>
          </div>
          <h1>公关运营工作台</h1>
          <p>
            客户、排班、资料与 SOP，一屏处理今日重点。
          </p>
          <div class="dashboard-op__hero-actions">
            <button class="btn-primary" @click="ws.setPage('kanban')">处理今日任务</button>
            <button class="btn-secondary dashboard-op__link-btn" @click="ws.setPage('monitoring')">监测排班</button>
            <button class="btn-secondary dashboard-op__link-btn" @click="ws.setPage('customers')">客户跟进</button>
          </div>
        </div>
        <div class="dashboard-op__hero-visual" aria-hidden="true">
          <div class="dashboard-op__iso-board">
            <span class="dashboard-op__iso-node dashboard-op__iso-node--one"></span>
            <span class="dashboard-op__iso-node dashboard-op__iso-node--two"></span>
            <span class="dashboard-op__iso-node dashboard-op__iso-node--three"></span>
            <span class="dashboard-op__iso-pillar dashboard-op__iso-pillar--one"></span>
            <span class="dashboard-op__iso-pillar dashboard-op__iso-pillar--two"></span>
            <span class="dashboard-op__iso-pillar dashboard-op__iso-pillar--three"></span>
          </div>
        </div>
      </div>

      <div class="dashboard-op__metric-stack" aria-label="运营总览指标">
        <button
          v-for="metric in dashboardMetrics"
          :key="metric.label"
          class="dashboard-op__metric-card"
          :class="`dashboard-op__metric-card--${metric.tone}`"
          type="button"
          @click="ws.setPage(metric.page)"
        >
          <span class="dashboard-op__metric-icon">
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path :d="metric.icon" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" />
            </svg>
          </span>
          <span class="dashboard-op__metric-copy">
            <span>{{ metric.label }}</span>
            <strong>{{ metric.value }}</strong>
            <small>{{ metric.detail }}</small>
          </span>
        </button>
      </div>
    </section>

    <section class="dashboard-op__pipeline">
      <button
        v-for="item in pipelineCards"
        :key="item.label"
        class="dashboard-op__pipeline-card"
        :class="[
          `dashboard-op__pipeline-card--${item.tone}`,
          { 'breathing-highlight': item.label === '运行中' && store.isRunning },
        ]"
        type="button"
        @click="ws.setPage(item.page)"
      >
        <span class="dashboard-op__pipeline-icon">
          <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path :d="item.icon" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" />
          </svg>
        </span>
        <span>
          <small>{{ item.label }}</small>
          <strong>{{ item.value }}</strong>
        </span>
      </button>
    </section>

    <section class="dashboard-op__quick">
      <div class="dashboard-op__section-title">快捷入口</div>
      <div class="dashboard-op__command-grid anim-stagger">
        <button
          v-for="card in commandCards"
          :key="card.page"
          class="dashboard-op__command-card"
          :class="`dashboard-op__command-card--${card.tone}`"
          type="button"
          @click="ws.setPage(card.page)"
        >
          <span class="dashboard-op__command-icon">
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path :d="card.icon" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.55" />
            </svg>
          </span>
          <span>
            <b>{{ card.title }}</b>
            <small>{{ card.desc }}</small>
          </span>
        </button>
      </div>
    </section>

    <section class="dashboard-op__situation">
      <div class="dashboard-op__situation-copy">
        <p class="kicker">态势视图</p>
        <h2>3D 态势</h2>
        <p>关系、地形、风险图已折叠，需要时展开查看。</p>
      </div>
      <div class="dashboard-op__situation-visual" aria-hidden="true">
        <div class="dashboard-op__city-plane">
          <i class="dashboard-op__city-block dashboard-op__city-block--one"></i>
          <i class="dashboard-op__city-block dashboard-op__city-block--two"></i>
          <i class="dashboard-op__city-block dashboard-op__city-block--three"></i>
          <i class="dashboard-op__city-block dashboard-op__city-block--four"></i>
          <i class="dashboard-op__city-dot dashboard-op__city-dot--one"></i>
          <i class="dashboard-op__city-dot dashboard-op__city-dot--two"></i>
        </div>
      </div>
      <button type="button" class="dashboard-op__fold-btn" @click="threeFoldOpen = !threeFoldOpen">
        {{ threeFoldOpen ? '收起 3D 态势' : '查看 3D 态势' }}
      </button>
    </section>

    <section v-if="threeFoldOpen" class="dashboard-op__situation-grid">
        <GlassCard class="dashboard-op__force-card" :tilt="true">
          <ParticleField />
          <CustomerForceGraph
            class="dashboard-op__force-graph"
            :nodes="radarNodes"
            :score="operationStats.alertLevel"
          />
        </GlassCard>
        <div class="dashboard-op__phase-cards dashboard-op__phase-cards--compact">
          <span
            v-for="item in phase3Highlights"
            :key="item.title"
            class="dashboard-op__phase-card"
            :class="`dashboard-op__phase-card--${item.tone}`"
          >
            <b>{{ item.title }}</b>
            <small>{{ item.desc }}</small>
          </span>
        </div>
    </section>

    <section v-if="threeFoldOpen" class="dashboard-op__analytics">
      <GlassCard class="dashboard-op__terrain-card" :tilt="true">
        <div class="dashboard-op__section-head">
          <div>
            <p class="kicker">运营地形</p>
            <h2>本周运营地形</h2>
          </div>
          <span class="meta-pill">WebGL 3D / 7 天</span>
        </div>
        <SentimentTerrain :data="weeklyOpsData" :labels="['一','二','三','四','五','六','日']" />
      </GlassCard>

      <GlassCard class="dashboard-op__chart-card breathing-highlight operation-alert-surface alert-ripple" :tilt="true">
        <div class="dashboard-op__section-head">
          <div>
            <p class="kicker">风险分布</p>
            <h2>事项分布</h2>
          </div>
          <span class="meta-pill">3D 柱阵 / {{ operationStats.risk }} 风险分</span>
        </div>
        <OpsBarField :segments="riskSegments" />
      </GlassCard>
    </section>

    <section class="dashboard-op__bottom-grid">
      <GlassCard class="dashboard-op__activity-card">
        <div class="dashboard-op__section-head">
          <div>
            <p class="kicker">实时动态</p>
            <h2>实时动态</h2>
          </div>
          <span class="meta-pill">{{ activityItems.length }} 条</span>
        </div>
        <ActivityFeed :items="activityItems" :max-items="6" />
      </GlassCard>

      <GlassCard class="dashboard-op__strategy-card" :tilt="true">
        <p class="kicker">下一步建议</p>
        <h2>AI 建议动作</h2>
        <div class="dashboard-op__next-list">
          <button @click="ws.setPage('customers')">
            <span>跟进续费风险客户</span>
            <small>2 个客户需要确认下一步</small>
          </button>
          <button @click="ws.setPage('monitoring')">
            <span>复核本周监测排班</span>
            <small>同步值班变化和交接摘要</small>
          </button>
          <button @click="ws.setPage('sop-engine')">
            <span>沉淀高频问题 SOP</span>
            <small>生成可复用处理动作</small>
          </button>
        </div>
      </GlassCard>
    </section>
  </div>
</template>

<style scoped>
.dashboard-op {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-height: 100%;
}

.dashboard-op__hero {
  position: relative;
  overflow: hidden;
  border: 1px solid rgba(14, 203, 129, 0.2);
  border-radius: 24px;
  padding: 34px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(240, 253, 250, 0.88)),
    radial-gradient(circle at 90% 0%, rgba(59, 130, 246, 0.12), transparent 30%);
  box-shadow:
    0 18px 44px rgba(15, 23, 42, 0.06),
    inset 0 1px 0 rgba(255, 255, 255, 0.85);
}

.dashboard-op__hero.op-compact-surface {
  padding: 16px 18px;
  border-radius: 22px;
  box-shadow:
    0 14px 34px rgba(15, 23, 42, 0.055),
    inset 0 1px 0 rgba(255, 255, 255, 0.85);
}

.dashboard-op__hero::before {
  content: '';
  position: absolute;
  inset: 12px;
  border-radius: 28px;
  background-image:
    linear-gradient(rgba(14, 203, 129, 0.06) 1px, transparent 1px),
    linear-gradient(90deg, rgba(14, 203, 129, 0.06) 1px, transparent 1px);
  background-size: 38px 38px;
  mask-image: linear-gradient(135deg, #000, transparent 72%);
  pointer-events: none;
}

.dashboard-op__hero-grid {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 420px;
  align-items: center;
  gap: 26px;
}

.dashboard-op__hero-grid--compact {
  grid-template-columns: minmax(0, 0.72fr) minmax(520px, 1.28fr);
  align-items: stretch;
  gap: 18px;
}

.dashboard-op__hero-copy h1 {
  max-width: 760px;
  margin-top: 8px;
  color: #101827;
  font-size: 34px;
  font-weight: 700;
  line-height: 0.98;
  letter-spacing: 0;
}

.dashboard-op__hero-grid--compact .dashboard-op__hero-copy h1 {
  max-width: 500px;
  margin-top: 8px;
  font-size: 30px;
  line-height: 1.12;
  letter-spacing: 0;
}

.dashboard-op__hero-copy p:not(.kicker) {
  max-width: 670px;
  margin-top: 18px;
  color: rgba(30, 35, 41, 0.68);
  font-size: 16px;
  line-height: 1.78;
}

.dashboard-op__hero-grid--compact .dashboard-op__hero-copy p:not(.kicker) {
  max-width: 560px;
  margin-top: 8px;
  font-size: 14px;
  line-height: 1.5;
}

.dashboard-op__hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 24px;
}

.dashboard-op__hero-grid--compact .dashboard-op__hero-actions {
  margin-top: 12px;
}

.dashboard-op__phase-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border: 1px solid rgba(14, 203, 129, 0.24);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.74);
  box-shadow: 0 8px 18px rgba(14, 203, 129, 0.07);
}

.dashboard-op__phase-label span {
  padding: 4px 8px;
  border-radius: 999px;
  background: linear-gradient(135deg, #0ecb81, #14b8a6);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.dashboard-op__phase-label b {
  color: #0f766e;
  font-size: 12px;
  font-weight: 700;
}

.dashboard-op__phase-cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  max-width: 760px;
  margin-top: 18px;
}

.dashboard-op__phase-cards--compact {
  grid-template-columns: 1fr;
  gap: 8px;
  margin-top: 0;
}

.dashboard-op__phase-card {
  display: block;
  min-height: 96px;
  padding: 14px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 22px;
  background:
    radial-gradient(circle at 100% 0%, var(--phase-glow, rgba(14, 203, 129, 0.18)), transparent 52%),
    rgba(255, 255, 255, 0.72);
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.045);
}

.dashboard-op__phase-cards--compact .dashboard-op__phase-card {
  min-height: auto;
  padding: 12px;
  border-radius: 16px;
}

.dashboard-op__focus-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.dashboard-op__command-surface {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 10px;
  min-width: 0;
}

.dashboard-op__status-rail {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.dashboard-op__status-step {
  position: relative;
  display: grid;
  gap: 4px;
  min-height: 56px;
  padding: 10px 12px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.82);
  overflow: hidden;
  animation: command-step-in 0.36s var(--ease-out-expo, ease) both;
}

.dashboard-op__status-step::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  background: var(--status-color, #0ecb81);
}

.dashboard-op__status-step b {
  color: rgba(94, 102, 115, 0.82);
  font-size: 11px;
  font-weight: 700;
}

.dashboard-op__status-step strong {
  overflow: hidden;
  color: var(--text-primary, #1e2329);
  font-size: 13px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dashboard-op__status-step--green { --status-color: #0ecb81; }
.dashboard-op__status-step--blue { --status-color: #3b82f6; }
.dashboard-op__status-step--amber { --status-color: #f59e0b; }
.dashboard-op__status-step--rose { --status-color: #e11d48; }

.dashboard-op__status-step:nth-child(2) { animation-delay: 45ms; }
.dashboard-op__status-step:nth-child(3) { animation-delay: 90ms; }
.dashboard-op__status-step:nth-child(4) { animation-delay: 135ms; }

.dashboard-op__focus-card {
  position: relative;
  overflow: hidden;
  min-height: 86px;
  padding: 12px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 16px;
  background:
    radial-gradient(circle at 100% 0%, var(--focus-glow, rgba(14, 203, 129, 0.16)), transparent 54%),
    rgba(255, 255, 255, 0.78);
  box-shadow: 0 8px 18px rgba(15, 23, 42, 0.04);
  text-align: left;
  cursor: pointer;
  animation: focus-card-in 0.34s var(--ease-out-expo, ease) both;
  transition: transform 0.18s var(--ease-out-expo, ease), box-shadow 0.18s ease, border-color 0.18s ease;
}

.dashboard-op__focus-card:nth-child(2) { animation-delay: 45ms; }
.dashboard-op__focus-card:nth-child(3) { animation-delay: 90ms; }
.dashboard-op__focus-card:nth-child(4) { animation-delay: 135ms; }

.dashboard-op__focus-card:hover {
  transform: translateY(-1px);
  border-color: rgba(14, 203, 129, 0.24);
  box-shadow: 0 12px 24px rgba(14, 203, 129, 0.08);
}

.dashboard-op__focus-card span,
.dashboard-op__focus-card strong,
.dashboard-op__focus-card small {
  display: block;
  position: relative;
  z-index: 1;
}

.dashboard-op__focus-card span {
  color: rgba(94, 102, 115, 0.78);
  font-size: 12px;
  font-weight: 700;
}

.dashboard-op__focus-card strong {
  margin-top: 6px;
  color: #101827;
  font-size: 24px;
  font-weight: 700;
  line-height: 1;
}

.dashboard-op__focus-card small {
  margin-top: 7px;
  color: rgba(94, 102, 115, 0.72);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.45;
}

.dashboard-op__focus-card--green { --focus-glow: rgba(14, 203, 129, 0.18); }
.dashboard-op__focus-card--blue { --focus-glow: rgba(59, 130, 246, 0.16); }
.dashboard-op__focus-card--amber { --focus-glow: rgba(245, 158, 11, 0.18); }
.dashboard-op__focus-card--rose { --focus-glow: rgba(225, 29, 72, 0.12); }

.dashboard-op__phase-card b,
.dashboard-op__phase-card small {
  display: block;
}

.dashboard-op__phase-card b {
  color: #111827;
  font-size: 13px;
  font-weight: 700;
}

.dashboard-op__phase-card small {
  margin-top: 6px;
  color: rgba(94, 102, 115, 0.72);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.5;
}

.dashboard-op__phase-card--green { --phase-glow: rgba(14, 203, 129, 0.22); }
.dashboard-op__phase-card--blue { --phase-glow: rgba(59, 130, 246, 0.18); }
.dashboard-op__phase-card--amber { --phase-glow: rgba(245, 158, 11, 0.18); }

.dashboard-op__radar {
  position: relative;
  height: 360px;
  border-radius: 34px;
  background:
    radial-gradient(circle at 50% 50%, rgba(14, 203, 129, 0.24), transparent 20%),
    radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.78), rgba(255, 255, 255, 0.24) 56%, transparent 72%);
  transform: perspective(780px) rotateX(60deg) rotateZ(-8deg);
  transform-style: preserve-3d;
}

.dashboard-op__radar::after {
  content: '';
  position: absolute;
  inset: 52px;
  border-radius: 999px;
  background: conic-gradient(from 90deg, rgba(14, 203, 129, 0.04), rgba(14, 203, 129, 0.32), rgba(59, 130, 246, 0.16), rgba(14, 203, 129, 0.04));
  animation: radar-sweep 8s linear infinite;
}

.dashboard-op__radar-core {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 118px;
  height: 118px;
  border: 1px solid rgba(14, 203, 129, 0.38);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: 0 20px 50px rgba(14, 203, 129, 0.22);
  transform: translate(-50%, -50%) translateZ(46px) rotateZ(8deg) rotateX(-60deg);
}

.dashboard-op__radar-core strong {
  color: #0ab874;
  font-size: 34px;
  font-weight: 700;
  line-height: 1;
}

.dashboard-op__radar-core span {
  color: rgba(30, 35, 41, 0.58);
  font-size: 12px;
  font-weight: 500;
}

.dashboard-op__radar-orbit {
  position: absolute;
  inset: 56px;
  border: 1px solid rgba(14, 203, 129, 0.22);
  border-radius: 999px;
}

.dashboard-op__radar-orbit--two {
  inset: 104px;
  border-style: dashed;
}

.dashboard-op__radar-node {
  position: absolute;
  z-index: 3;
  min-width: 112px;
  padding: 10px 12px;
  border: 1px solid rgba(14, 203, 129, 0.2);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.9);
  box-shadow: 0 18px 34px rgba(15, 23, 42, 0.1);
  transform: translate(-50%, -50%) translateZ(60px) rotateZ(8deg) rotateX(-60deg);
}

.dashboard-op__radar-node b,
.dashboard-op__radar-node small {
  display: block;
}

.dashboard-op__radar-node b {
  color: #111827;
  font-size: 13px;
  font-weight: 700;
}

.dashboard-op__radar-node small {
  margin-top: 2px;
  color: rgba(94, 102, 115, 0.78);
  font-size: 11px;
  font-weight: 500;
}

.dashboard-op__radar-node--green { border-color: rgba(14, 203, 129, 0.28); }
.dashboard-op__radar-node--blue { border-color: rgba(59, 130, 246, 0.26); }
.dashboard-op__radar-node--amber { border-color: rgba(245, 158, 11, 0.28); }
.dashboard-op__radar-node--mint { border-color: rgba(20, 184, 166, 0.28); }

.dashboard-op__hero-stats {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  max-width: 680px;
  margin-top: 24px;
}

.dashboard-op__hero .dashboard-op__hero-stats {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  max-width: none;
  margin-top: 14px;
}

.dashboard-op__stat-chip {
  padding: 15px 18px;
  border: 1px solid rgba(14, 203, 129, 0.16);
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.76);
  box-shadow: 0 12px 30px rgba(14, 203, 129, 0.08);
}

.dashboard-op__hero .dashboard-op__stat-chip {
  padding: 9px 12px;
  border-radius: 14px;
}

.dashboard-op__stat-chip span,
.dashboard-op__stat-chip strong {
  display: block;
}

.dashboard-op__hero .dashboard-op__stat-chip strong {
  font-size: 24px;
}

.dashboard-op__stat-chip span {
  color: rgba(94, 102, 115, 0.82);
  font-size: 12px;
  font-weight: 500;
}

.dashboard-op__stat-chip strong {
  margin-top: 4px;
  color: #101827;
  font-size: 30px;
  font-weight: 700;
}

.dashboard-op__overview,
.dashboard-op__command-grid {
  display: grid;
  gap: 12px;
}

.dashboard-op__overview {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.dashboard-op__ring-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px !important;
  border-radius: 20px !important;
}

.dashboard-op__ring-card p {
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 500;
}

.dashboard-op__ring-card strong {
  color: var(--text-primary);
  font-size: 24px;
  font-weight: 700;
}

.dashboard-op__command-grid {
  grid-template-columns: repeat(6, minmax(0, 1fr));
}

.dashboard-op__command-card {
  position: relative;
  display: flex;
  min-height: 138px;
  flex-direction: column;
  justify-content: space-between;
  gap: 18px;
  padding: 18px;
  overflow: hidden;
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 26px;
  text-align: left;
  cursor: pointer;
}

.dashboard-op__command-grid .dashboard-op__command-card {
  min-height: 96px;
  gap: 12px;
  padding: 13px;
  border-radius: 20px;
}

.dashboard-op__command-grid .dashboard-op__command-icon {
  width: 36px;
  height: 36px;
  border-radius: 14px;
}

.dashboard-op__situation {
  padding: 14px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 24px;
  background: rgba(255, 255, 255, 0.72);
}

.dashboard-op__fold-btn {
  padding: 9px 14px;
  border: 1px solid rgba(14, 203, 129, 0.2);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.82);
  color: #0f766e;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 10px 22px rgba(14, 203, 129, 0.08);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.dashboard-op__fold-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 14px 26px rgba(14, 203, 129, 0.12);
}

.dashboard-op__fold-hint {
  margin: 0;
  padding: 12px 14px;
  border: 1px dashed rgba(14, 203, 129, 0.18);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.68);
  color: rgba(94, 102, 115, 0.82);
  font-size: 13px;
  line-height: 1.6;
}

.dashboard-op__situation-grid {
  display: grid;
  grid-template-columns: minmax(360px, 0.86fr) minmax(0, 1fr);
  gap: 14px;
  align-items: stretch;
}

.dashboard-op__force-card {
  min-height: 280px;
  padding: 12px !important;
}

.dashboard-op__force-graph {
  min-height: 260px;
}

.dashboard-op__command-card::before {
  content: '';
  position: absolute;
  inset: auto -35% -45% 22%;
  height: 120px;
  border-radius: 999px;
  background: var(--command-glow, rgba(14, 203, 129, 0.16));
  filter: blur(28px);
}

.dashboard-op__command-icon {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.72);
  color: var(--command-color, #0ab874);
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.06);
}

.dashboard-op__command-icon svg {
  width: 21px;
  height: 21px;
}

.dashboard-op__command-card b,
.dashboard-op__command-card small {
  position: relative;
  z-index: 1;
  display: block;
}

.dashboard-op__command-card b {
  color: #111827;
  font-size: 15px;
  font-weight: 700;
}

.dashboard-op__command-card small {
  margin-top: 4px;
  color: rgba(94, 102, 115, 0.74);
  font-size: 12px;
  line-height: 1.45;
}

.dashboard-op__command-card--green { --command-color: #0ab874; --command-glow: rgba(14, 203, 129, 0.16); }
.dashboard-op__command-card--blue { --command-color: #2563eb; --command-glow: rgba(59, 130, 246, 0.15); }
.dashboard-op__command-card--amber { --command-color: #d97706; --command-glow: rgba(245, 158, 11, 0.16); }
.dashboard-op__command-card--rose { --command-color: #e11d48; --command-glow: rgba(225, 29, 72, 0.12); }
.dashboard-op__command-card--mint { --command-color: #0f766e; --command-glow: rgba(20, 184, 166, 0.16); }

.dashboard-op__analytics,
.dashboard-op__bottom-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.dashboard-op__terrain-card,
.dashboard-op__chart-card,
.dashboard-op__activity-card,
.dashboard-op__strategy-card {
  padding: 20px !important;
}

.dashboard-op__section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.dashboard-op__section-head h2,
.dashboard-op__strategy-card h2 {
  color: #111827;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0;
}

.dashboard-op__terrain {
  display: flex;
  align-items: end;
  justify-content: space-between;
  height: 150px;
  margin: 8px 0 16px;
  padding: 18px 16px 12px;
  border: 1px solid rgba(14, 203, 129, 0.12);
  border-radius: 26px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.84), rgba(240, 253, 250, 0.58)),
    linear-gradient(rgba(14, 203, 129, 0.07) 1px, transparent 1px);
  background-size: auto, 100% 34px;
  perspective: 620px;
}

.dashboard-op__terrain-bar {
  position: relative;
  display: grid;
  width: 11%;
  min-width: 30px;
  align-items: end;
  justify-items: center;
  border-radius: 16px 16px 8px 8px;
  background: linear-gradient(180deg, rgba(14, 203, 129, 0.86), rgba(10, 184, 116, 0.34));
  box-shadow: 0 18px 30px rgba(14, 203, 129, 0.18);
  transform: rotateX(12deg);
  animation: terrain-rise 0.72s var(--ease-emphasis) both;
}

.dashboard-op__terrain-bar i {
  position: absolute;
  top: -24px;
  color: #0f766e;
  font-size: 12px;
  font-style: normal;
  font-weight: 700;
}

.dashboard-op__terrain-bar b {
  position: absolute;
  bottom: -22px;
  color: rgba(94, 102, 115, 0.82);
  font-size: 12px;
}

.dashboard-op__risk-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dashboard-op__risk-row {
  display: grid;
  grid-template-columns: 84px 1fr 44px;
  align-items: center;
  gap: 10px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 500;
}

.dashboard-op__risk-row strong {
  color: var(--text-primary);
  text-align: right;
}

.dashboard-op__risk-meter {
  overflow: hidden;
  height: 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
}

.dashboard-op__risk-meter i {
  display: block;
  height: 100%;
  border-radius: inherit;
  animation: risk-grow 0.75s var(--ease-emphasis) both;
}

.dashboard-op__risk-fill--green { background: linear-gradient(90deg, #10b981, #0ecb81); }
.dashboard-op__risk-fill--blue { background: linear-gradient(90deg, #60a5fa, #2563eb); }
.dashboard-op__risk-fill--amber { background: linear-gradient(90deg, #f59e0b, #f97316); }
.dashboard-op__risk-fill--rose { background: linear-gradient(90deg, #fb7185, #e11d48); }

.dashboard-op__strategy-card {
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.96), rgba(240, 253, 250, 0.86)),
    radial-gradient(circle at 100% 100%, rgba(14, 203, 129, 0.2), transparent 34%) !important;
}

.dashboard-op__next-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 16px;
}

.dashboard-op__next-list button {
  width: 100%;
  padding: 14px 16px;
  border: 1px solid rgba(14, 203, 129, 0.16);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.8);
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: transform 0.22s var(--ease-emphasis), box-shadow 0.22s var(--ease-emphasis);
}

.dashboard-op__next-list button:hover {
  transform: translateX(4px);
  box-shadow: 0 12px 26px rgba(14, 203, 129, 0.1);
}

@keyframes radar-sweep {
  to { transform: rotate(360deg); }
}

@keyframes terrain-rise {
  from {
    height: 0;
    opacity: 0;
  }
}

@keyframes risk-grow {
  from { width: 0; }
}

@keyframes command-step-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}

@keyframes focus-card-in {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.985);
  }
}

@media (max-width: 1180px) {
  .dashboard-op__hero-grid,
  .dashboard-op__hero-grid--compact,
  .dashboard-op__analytics,
  .dashboard-op__bottom-grid,
  .dashboard-op__situation-grid {
    grid-template-columns: 1fr;
  }

  .dashboard-op__focus-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dashboard-op__status-rail {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dashboard-op__radar {
    max-width: 520px;
    width: 100%;
    justify-self: center;
  }

  .dashboard-op__overview {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dashboard-op__command-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 767px) {
  .dashboard-op__hero {
    padding: 24px 18px;
    border-radius: 26px;
  }

  .dashboard-op__hero.op-compact-surface {
    padding: 18px;
  }

  .dashboard-op__hero-copy h1 {
    font-size: 34px;
  }

  .dashboard-op__hero-actions,
  .dashboard-op__phase-cards,
  .dashboard-op__hero-stats {
    grid-template-columns: 1fr;
  }

  .dashboard-op__hero-stats,
  .dashboard-op__status-rail,
  .dashboard-op__focus-grid,
  .dashboard-op__overview,
  .dashboard-op__command-grid {
    grid-template-columns: 1fr;
  }

  .dashboard-op__radar {
    height: 280px;
    transform: none;
  }

  .dashboard-op__radar-core,
  .dashboard-op__radar-node {
    transform: translate(-50%, -50%);
  }

  .dashboard-op__radar-core {
    left: 50%;
    top: 50%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dashboard-op__radar::after,
  .dashboard-op__terrain-bar,
  .dashboard-op__status-step,
  .dashboard-op__focus-card,
  .dashboard-op__risk-meter i {
    animation: none !important;
  }
}

/* Reference layout pass: light command desk matching the provided operations mock */
.dashboard-op {
  --op-brand: #0ecb81;
  --op-brand-strong: #0ab874;
  --op-ink: #111827;
  --op-muted: #6b7280;
  --op-line: rgba(15, 23, 42, 0.08);
  --op-card: rgba(255, 255, 255, 0.94);
  --op-shadow: 0 18px 46px rgba(15, 23, 42, 0.055);
  gap: 16px;
  width: min(100%, 1480px);
  min-height: 100%;
  padding: 10px 0 22px;
  color: var(--op-ink);
}

.dashboard-op__top-grid {
  display: grid;
  grid-template-columns: minmax(400px, 0.52fr) minmax(560px, 1fr);
  gap: 18px;
  align-items: stretch;
}

.dashboard-op__hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 190px;
  align-items: center;
  min-height: 236px;
  padding: 26px 26px 22px;
  border: 1px solid rgba(14, 203, 129, 0.12);
  border-radius: 16px;
  background:
    radial-gradient(circle at 92% 30%, rgba(14, 203, 129, 0.12), transparent 34%),
    linear-gradient(135deg, rgba(241, 253, 248, 0.98), rgba(255, 255, 255, 0.94) 62%);
  box-shadow: var(--op-shadow);
}

.dashboard-op__hero::before {
  inset: auto;
  display: none;
}

.dashboard-op__phase-label {
  gap: 10px;
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
}

.dashboard-op__phase-label span {
  padding: 7px 12px;
  border-radius: 999px;
  background: linear-gradient(135deg, #08b978, #0ecb81);
  box-shadow: 0 8px 16px rgba(14, 203, 129, 0.18);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0;
}

.dashboard-op__phase-label b {
  color: #0a9f6c;
  font-size: 12px;
  font-weight: 600;
}

.dashboard-op__hero-copy h1,
.dashboard-op__hero-grid--compact .dashboard-op__hero-copy h1 {
  max-width: 420px;
  margin: 20px 0 0;
  color: #0f172a;
  font-size: 29px;
  line-height: 1.14;
  font-weight: 700;
  letter-spacing: 0;
}

.dashboard-op__hero-copy p:not(.kicker),
.dashboard-op__hero-grid--compact .dashboard-op__hero-copy p:not(.kicker) {
  max-width: 510px;
  margin: 12px 0 0;
  color: #667085;
  font-size: 14px;
  line-height: 1.58;
}

.dashboard-op__hero-actions,
.dashboard-op__hero-grid--compact .dashboard-op__hero-actions {
  gap: 10px;
  margin-top: 26px;
}

.dashboard-op__hero-actions .btn-primary,
.dashboard-op__hero-actions .btn-secondary {
  min-height: 42px;
  padding: 0 20px;
  border-radius: 999px;
  font-weight: 700;
}

.dashboard-op__hero-actions .btn-primary {
  background: linear-gradient(135deg, #08b978, #0ecb81);
  box-shadow: 0 14px 24px rgba(14, 203, 129, 0.24);
}

.dashboard-op__hero-actions .btn-secondary {
  border-color: rgba(14, 203, 129, 0.36);
  background: rgba(255, 255, 255, 0.66);
  color: #0a9f6c;
}

.dashboard-op__hero-actions .dashboard-op__link-btn {
  min-height: 38px;
  padding: 0 16px;
  font-size: 13px;
  font-weight: 600;
  box-shadow: none;
}

.dashboard-op__hero-visual {
  position: relative;
  min-height: 172px;
  perspective: 900px;
}

.dashboard-op__iso-board {
  position: absolute;
  right: -12px;
  bottom: 16px;
  width: 196px;
  height: 134px;
  transform: rotateX(58deg) rotateZ(-35deg);
  transform-style: preserve-3d;
  border: 1px solid rgba(14, 203, 129, 0.22);
  border-radius: 28px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.94), rgba(218, 252, 238, 0.82)),
    linear-gradient(90deg, rgba(14, 203, 129, 0.08) 1px, transparent 1px);
  background-size: auto, 32px 32px;
  box-shadow: 0 28px 42px rgba(14, 203, 129, 0.12);
}

.dashboard-op__iso-board::before {
  content: "";
  position: absolute;
  inset: 22px;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.58);
  box-shadow: inset 0 0 0 1px rgba(14, 203, 129, 0.16);
  transform: translateZ(12px);
}

.dashboard-op__iso-pillar,
.dashboard-op__iso-node {
  position: absolute;
  display: block;
  border-radius: 10px;
  background: linear-gradient(180deg, rgba(111, 244, 190, 0.94), rgba(14, 203, 129, 0.56));
  box-shadow: 0 14px 24px rgba(14, 203, 129, 0.22);
  transform-style: preserve-3d;
}

.dashboard-op__iso-pillar {
  width: 34px;
  height: 62px;
  transform: translateZ(58px);
  animation: op-pillar-float 3.8s ease-in-out infinite;
}

.dashboard-op__iso-pillar--one { left: 82px; top: 52px; }
.dashboard-op__iso-pillar--two { left: 124px; top: 34px; height: 86px; animation-delay: 0.3s; }
.dashboard-op__iso-pillar--three { left: 146px; top: 72px; height: 44px; animation-delay: 0.6s; }

.dashboard-op__iso-node {
  width: 24px;
  height: 24px;
  transform: translateZ(24px);
}

.dashboard-op__iso-node--one { left: 32px; top: 48px; }
.dashboard-op__iso-node--two { left: 68px; top: 100px; }
.dashboard-op__iso-node--three { left: 178px; top: 42px; }

.dashboard-op__metric-stack {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.dashboard-op__metric-card {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  min-height: 88px;
  padding: 16px 18px;
  border: 1px solid var(--op-line);
  border-radius: 10px;
  background: var(--op-card);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.035);
  text-align: left;
  cursor: pointer;
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.dashboard-op__metric-card:hover {
  transform: translateY(-2px);
  border-color: rgba(14, 203, 129, 0.28);
  box-shadow: 0 14px 30px rgba(15, 23, 42, 0.06);
}

.dashboard-op__metric-icon,
.dashboard-op__pipeline-icon,
.dashboard-op__command-icon {
  display: grid;
  place-items: center;
  color: var(--metric-color, #0ecb81);
  background: var(--metric-bg, rgba(14, 203, 129, 0.12));
}

.dashboard-op__metric-icon {
  width: 40px;
  height: 40px;
  border-radius: 50%;
}

.dashboard-op__metric-icon svg {
  width: 19px;
  height: 19px;
}

.dashboard-op__metric-copy span,
.dashboard-op__metric-copy strong,
.dashboard-op__metric-copy small {
  display: block;
}

.dashboard-op__metric-copy span {
  color: #475467;
  font-size: 12px;
  font-weight: 600;
}

.dashboard-op__metric-copy strong {
  margin-top: 4px;
  color: #0f172a;
  font-size: 23px;
  line-height: 1;
  font-weight: 700;
}

.dashboard-op__metric-copy small {
  margin-top: 6px;
  color: #7b8494;
  font-size: 12px;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dashboard-op__metric-card--green,
.dashboard-op__pipeline-card--green,
.dashboard-op__command-card--green { --metric-color: #0ab874; --metric-bg: rgba(14, 203, 129, 0.13); }
.dashboard-op__metric-card--blue,
.dashboard-op__pipeline-card--blue,
.dashboard-op__command-card--blue { --metric-color: #2f80ed; --metric-bg: rgba(47, 128, 237, 0.11); }
.dashboard-op__metric-card--amber,
.dashboard-op__command-card--amber { --metric-color: #f59e0b; --metric-bg: rgba(245, 158, 11, 0.14); }
.dashboard-op__metric-card--rose,
.dashboard-op__command-card--rose { --metric-color: #ef4444; --metric-bg: rgba(239, 68, 68, 0.12); }
.dashboard-op__metric-card--violet { --metric-color: #8b5cf6; --metric-bg: rgba(139, 92, 246, 0.12); }
.dashboard-op__pipeline-card--mint,
.dashboard-op__command-card--mint { --metric-color: #10b981; --metric-bg: rgba(16, 185, 129, 0.12); }

.dashboard-op__pipeline {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border: 1px solid var(--op-line);
  border-radius: 12px;
  background: var(--op-card);
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.035);
  overflow: hidden;
}

.dashboard-op__pipeline-card {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  min-height: 66px;
  border: 0;
  border-right: 1px solid rgba(15, 23, 42, 0.07);
  background: transparent;
  cursor: pointer;
}

.dashboard-op__pipeline-card:last-child {
  border-right: 0;
}

.dashboard-op__pipeline-icon {
  width: 38px;
  height: 38px;
  border-radius: 50%;
}

.dashboard-op__pipeline-icon svg {
  width: 18px;
  height: 18px;
}

.dashboard-op__pipeline-card small,
.dashboard-op__pipeline-card strong {
  display: block;
}

.dashboard-op__pipeline-card small {
  color: #667085;
  font-size: 13px;
}

.dashboard-op__pipeline-card strong {
  margin-top: 4px;
  color: #0f172a;
  font-size: 22px;
  line-height: 1;
  font-weight: 700;
}

.dashboard-op__quick {
  padding: 14px 18px;
  border: 1px solid var(--op-line);
  border-radius: 14px;
  background: var(--op-card);
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.035);
}

.dashboard-op__section-title {
  margin-bottom: 12px;
  color: #0f172a;
  font-size: 15px;
  font-weight: 700;
}

.dashboard-op__command-grid {
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.dashboard-op__command-card,
.dashboard-op__command-grid .dashboard-op__command-card {
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr);
  align-items: center;
  min-height: 76px;
  gap: 13px;
  padding: 14px;
  border: 1px solid var(--op-line);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.9);
  box-shadow: none;
}

.dashboard-op__command-card::before {
  display: none;
}

.dashboard-op__command-card:hover {
  transform: translateY(-2px);
  border-color: rgba(14, 203, 129, 0.24);
  box-shadow: 0 16px 30px rgba(15, 23, 42, 0.06);
}

.dashboard-op__command-icon,
.dashboard-op__command-grid .dashboard-op__command-icon {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  box-shadow: 0 10px 18px rgba(14, 203, 129, 0.1);
}

.dashboard-op__command-icon svg {
  width: 22px;
  height: 22px;
}

.dashboard-op__command-card b {
  color: #0f172a;
  font-size: 14px;
  font-weight: 700;
}

.dashboard-op__command-card small {
  color: #667085;
  font-size: 12px;
  line-height: 1.35;
}

.dashboard-op__situation {
  position: relative;
  display: grid;
  grid-template-columns: minmax(240px, 0.46fr) minmax(300px, 1fr) auto;
  align-items: center;
  gap: 18px;
  min-height: 104px;
  padding: 18px 40px 18px 22px;
  overflow: hidden;
  border: 1px solid var(--op-line);
  border-radius: 14px;
  background:
    radial-gradient(circle at 74% 38%, rgba(14, 203, 129, 0.1), transparent 28%),
    linear-gradient(90deg, rgba(255, 255, 255, 0.98), rgba(245, 255, 250, 0.94));
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.035);
}

.dashboard-op__situation-copy .kicker {
  margin: 0 0 5px;
  color: #0ab874;
  font-size: 12px;
  font-weight: 700;
}

.dashboard-op__situation-copy h2 {
  margin: 0;
  color: #0f172a;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0;
}

.dashboard-op__situation-copy p:not(.kicker) {
  max-width: 520px;
  margin: 6px 0 0;
  color: #667085;
  font-size: 13px;
  line-height: 1.52;
}

.dashboard-op__situation-visual {
  min-height: 82px;
  perspective: 900px;
}

.dashboard-op__city-plane {
  position: relative;
  width: min(100%, 460px);
  height: 84px;
  margin: 0 auto;
  transform: rotateX(58deg) rotateZ(-24deg);
  transform-style: preserve-3d;
  border: 1px solid rgba(14, 203, 129, 0.22);
  border-radius: 28px;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.92), rgba(220, 252, 238, 0.74));
  box-shadow: 0 22px 34px rgba(14, 203, 129, 0.09);
}

.dashboard-op__city-block,
.dashboard-op__city-dot {
  position: absolute;
  display: block;
  background: linear-gradient(180deg, rgba(104, 244, 188, 0.94), rgba(14, 203, 129, 0.48));
  box-shadow: 0 16px 26px rgba(14, 203, 129, 0.2);
  transform-style: preserve-3d;
}

.dashboard-op__city-block {
  width: 22px;
  border-radius: 8px;
  transform: translateZ(44px);
}

.dashboard-op__city-block--one { left: 188px; top: 28px; height: 54px; }
.dashboard-op__city-block--two { left: 226px; top: 14px; height: 78px; }
.dashboard-op__city-block--three { left: 266px; top: 36px; height: 44px; }
.dashboard-op__city-block--four { left: 332px; top: 26px; height: 48px; }

.dashboard-op__city-dot {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  transform: translateZ(18px);
}

.dashboard-op__city-dot--one { left: 88px; top: 48px; }
.dashboard-op__city-dot--two { right: 68px; top: 18px; }

.dashboard-op__fold-btn {
  min-width: 116px;
  min-height: 38px;
  padding: 0 15px;
  border: 1px solid rgba(14, 203, 129, 0.28);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
  color: #0ab874;
  font-size: 12px;
  font-weight: 700;
  box-shadow: none;
}

.dashboard-op__bottom-grid {
  grid-template-columns: minmax(0, 0.88fr) minmax(0, 1fr);
  gap: 16px;
}

.dashboard-op__activity-card,
.dashboard-op__strategy-card {
  min-height: 196px;
  padding: 18px 22px !important;
  border-radius: 14px !important;
  border-color: var(--op-line) !important;
  background: var(--op-card) !important;
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.035) !important;
}

.dashboard-op__strategy-card {
  background:
    radial-gradient(circle at 100% 0%, rgba(14, 203, 129, 0.12), transparent 32%),
    rgba(255, 255, 255, 0.94) !important;
}

.dashboard-op__section-head h2,
.dashboard-op__strategy-card h2 {
  letter-spacing: 0;
}

.dashboard-op__next-list button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 14px 16px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.86);
}

.dashboard-op__next-list button span,
.dashboard-op__next-list button small {
  display: block;
}

.dashboard-op__next-list button span {
  color: #0f172a;
  font-size: 14px;
  font-weight: 700;
}

.dashboard-op__next-list button small {
  margin-top: 3px;
  color: #667085;
  font-size: 12px;
  line-height: 1.35;
}

.dashboard-op__hero-actions .btn-primary,
.dashboard-op__hero-actions .btn-secondary,
.dashboard-op__metric-card,
.dashboard-op__pipeline-card,
.dashboard-op__command-card,
.dashboard-op__fold-btn,
.dashboard-op__next-list button {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  transform: translateZ(0);
  will-change: transform, border-color, box-shadow;
  transition:
    transform 0.22s cubic-bezier(0.16, 1, 0.3, 1),
    border-color 0.22s cubic-bezier(0.16, 1, 0.3, 1),
    background 0.22s cubic-bezier(0.16, 1, 0.3, 1),
    box-shadow 0.22s cubic-bezier(0.16, 1, 0.3, 1);
}

.dashboard-op__metric-card::after,
.dashboard-op__pipeline-card::after,
.dashboard-op__command-card::after,
.dashboard-op__next-list button::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    linear-gradient(115deg, transparent 0%, rgba(255, 255, 255, 0.76) 48%, transparent 70%),
    radial-gradient(circle at 20% 0%, rgba(14, 203, 129, 0.08), transparent 34%);
  opacity: 0;
  transform: translateX(-120%);
  transition:
    opacity 0.18s cubic-bezier(0.16, 1, 0.3, 1),
    transform 0.46s cubic-bezier(0.16, 1, 0.3, 1);
}

.dashboard-op__metric-card > *,
.dashboard-op__pipeline-card > *,
.dashboard-op__command-card > *,
.dashboard-op__fold-btn > *,
.dashboard-op__next-list button > * {
  position: relative;
  z-index: 1;
}

.dashboard-op__metric-card:hover,
.dashboard-op__pipeline-card:hover,
.dashboard-op__command-card:hover,
.dashboard-op__fold-btn:hover,
.dashboard-op__next-list button:hover {
  transform: translateY(-3px);
}

.dashboard-op__metric-card:hover::after,
.dashboard-op__pipeline-card:hover::after,
.dashboard-op__command-card:hover::after,
.dashboard-op__next-list button:hover::after {
  opacity: 1;
  transform: translateX(120%);
}

.dashboard-op__metric-card:active,
.dashboard-op__pipeline-card:active,
.dashboard-op__command-card:active,
.dashboard-op__fold-btn:active,
.dashboard-op__next-list button:active {
  transform: translateY(0) scale(0.986);
}

.dashboard-op__metric-card:focus-visible,
.dashboard-op__pipeline-card:focus-visible,
.dashboard-op__command-card:focus-visible,
.dashboard-op__fold-btn:focus-visible,
.dashboard-op__next-list button:focus-visible {
  outline: none;
  border-color: rgba(14, 203, 129, 0.44);
  box-shadow: 0 0 0 4px rgba(14, 203, 129, 0.14), 0 16px 36px rgba(15, 23, 42, 0.08);
}

.dashboard-op__metric-card:hover .dashboard-op__metric-icon,
.dashboard-op__pipeline-card:hover .dashboard-op__pipeline-icon,
.dashboard-op__command-card:hover .dashboard-op__command-icon {
  transform: translateY(-1px) scale(1.06);
}

.dashboard-op__metric-icon,
.dashboard-op__pipeline-icon,
.dashboard-op__command-icon {
  transition:
    transform 0.22s cubic-bezier(0.16, 1, 0.3, 1),
    box-shadow 0.22s cubic-bezier(0.16, 1, 0.3, 1);
}

.dashboard-op__metric-card {
  animation: op-soft-rise 0.34s cubic-bezier(0.16, 1, 0.3, 1) both;
}

.dashboard-op__metric-card:nth-child(2) { animation-delay: 0.03s; }
.dashboard-op__metric-card:nth-child(3) { animation-delay: 0.06s; }
.dashboard-op__metric-card:nth-child(4) { animation-delay: 0.09s; }
.dashboard-op__metric-card:nth-child(5) { animation-delay: 0.12s; }
.dashboard-op__metric-card:nth-child(6) { animation-delay: 0.15s; }
.dashboard-op__metric-card:nth-child(7) { animation-delay: 0.18s; }
.dashboard-op__metric-card:nth-child(8) { animation-delay: 0.21s; }

@keyframes op-pillar-float {
  0%, 100% { transform: translateZ(58px) translateY(0); }
  50% { transform: translateZ(64px) translateY(-4px); }
}

@keyframes op-soft-rise {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.99);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@media (max-width: 1360px) {
  .dashboard-op__top-grid {
    grid-template-columns: 1fr;
  }

  .dashboard-op__metric-stack {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 1180px) {
  .dashboard-op__metric-stack {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dashboard-op__command-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dashboard-op__situation,
  .dashboard-op__bottom-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 767px) {
  .dashboard-op {
    padding: 8px 0 16px;
  }

  .dashboard-op__hero {
    grid-template-columns: 1fr;
    padding: 22px;
  }

  .dashboard-op__hero-copy h1,
  .dashboard-op__hero-grid--compact .dashboard-op__hero-copy h1 {
    font-size: 26px;
  }

  .dashboard-op__hero-visual {
    display: none;
  }

  .dashboard-op__metric-stack,
  .dashboard-op__pipeline,
  .dashboard-op__command-grid {
    grid-template-columns: 1fr;
  }

  .dashboard-op__pipeline-card {
    justify-content: flex-start;
    padding: 0 20px;
    border-right: 0;
    border-bottom: 1px solid rgba(15, 23, 42, 0.07);
  }

  .dashboard-op__pipeline-card:last-child {
    border-bottom: 0;
  }

  .dashboard-op__situation {
    padding: 20px;
  }

  .dashboard-op__situation-visual {
    display: none;
  }

  .dashboard-op__command-card,
  .dashboard-op__command-grid .dashboard-op__command-card {
    grid-template-columns: 56px minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .dashboard-op__iso-pillar,
  .dashboard-op__metric-card {
    animation: none !important;
  }
}
</style>
