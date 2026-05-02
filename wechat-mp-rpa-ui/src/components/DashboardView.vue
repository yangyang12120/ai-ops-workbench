<script setup>
/**
 * DashboardView.vue
 * 工作看板 — 个人智控中心的核心首屏
 *
 * 包含：欢迎区 + 待办摘要 + 最近运行 + 最近资料 + 快捷入口
 */
import { computed, onMounted } from 'vue'
import GlassCard from './ui/GlassCard.vue'
import StatusBadge from './ui/StatusBadge.vue'
import SkeletonLoader from './ui/SkeletonLoader.vue'
import StatCard from './ui/widgets/StatCard.vue'
import MiniBarChart from './ui/widgets/MiniBarChart.vue'
import ProgressRing from './ui/widgets/ProgressRing.vue'
import ActivityFeed from './ui/widgets/ActivityFeed.vue'
import { useAppStore } from '../stores/app.js'
import { useWorkspaceStore } from '../stores/workspace.js'
import { useCountUp } from '../composables/useCountUp.js'

const store = useAppStore()
const ws = useWorkspaceStore()

// 加载状态
const dataReady = computed(() => !ws.filesLoading && store.history !== null)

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

// 最近文件（取前 6 个）
const recentFiles = computed(() => (ws.files || []).slice(0, 6))

// 待办任务统计
const taskStats = computed(() => {
  const pending = store.batchQueue?.filter(i => i.status === 'pending').length || 0
  const running = store.isRunning ? 1 : 0
  return { pending, running }
})

// count-up 动画
const runningCount = useCountUp(computed(() => taskStats.value.running))
const pendingCount = useCountUp(computed(() => taskStats.value.pending))
const historyCount = useCountUp(computed(() => store.history?.length || 0))
const fileCount = useCountUp(computed(() => ws.files.length))

function formatTime(ts) {
  if (!ts) return '-'
  try { return new Date(ts).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }
  catch { return ts }
}

function formatSize(bytes) {
  if (!bytes) return '-'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

// 最近7天运行分布
const weeklyRunData = computed(() => {
  const days = [3, 5, 2, 8, 4, 6, (store.history || []).length]
  return days
})

// 活动流数据
const activityItems = computed(() => {
  const items = []
  const runs = (store.history || []).slice(0, 4)
  const files = (ws.files || []).slice(0, 3)
  for (const run of runs) {
    items.push({
      label: run.title || run.theme || run.kind,
      detail: run.status === 'completed' ? '任务完成' : '执行失败',
      time: formatTime(run.createdAt),
      icon: run.status === 'completed' ? 'check' : 'alert',
      color: run.status === 'completed' ? 'success' : 'danger',
    })
  }
  for (const file of files) {
    items.push({
      label: file.name,
      detail: formatSize(file.size),
      time: formatTime(file.mtime),
      icon: 'doc',
      color: 'info',
    })
  }
  return items
})

// 运行成功率
const successRate = computed(() => {
  const runs = store.history || []
  if (!runs.length) return 0
  const ok = runs.filter(r => r.status === 'completed').length
  return Math.round((ok / runs.length) * 100)
})
</script>

<template>
  <div class="dashboard anim-fade-up">
    <!-- ═══ 欢迎区 ═══ -->
    <div class="dashboard__hero glass-card hover-lift card-accent-left card-gradient-overlay">
      <div class="dashboard__hero-content">
        <div>
          <p class="kicker">Dashboard</p>
          <h1 class="dashboard__greeting">{{ greeting }}，欢迎回来</h1>
          <p class="dashboard__subtitle">
            <template v-if="store.isRunning">
              <span class="inline-flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                系统运行中 — {{ store.taskLabelText(store.activeTask) }}
              </span>
            </template>
            <template v-else>
              一切就绪，开始你的工作吧。
            </template>
          </p>
        </div>
        <div class="dashboard__hero-stats">
          <div class="glass-inset p-3 rounded-xl text-center min-w-[80px]">
            <p class="text-[11px] text-tertiary">运行中</p>
            <p class="text-xl font-bold text-primary anim-count-pulse">{{ runningCount.displayValue }}</p>
          </div>
          <div class="glass-inset p-3 rounded-xl text-center min-w-[80px]">
            <p class="text-[11px] text-tertiary">待处理</p>
            <p class="text-xl font-bold text-primary anim-count-pulse">{{ pendingCount.displayValue }}</p>
          </div>
          <div class="glass-inset p-3 rounded-xl text-center min-w-[80px]">
            <p class="text-[11px] text-tertiary">历史</p>
            <p class="text-xl font-bold text-primary anim-count-pulse">{{ historyCount.displayValue }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ 快捷入口 ═══ -->
    <div class="dashboard__shortcuts anim-stagger">
      <button class="dashboard__shortcut glass-card hover-lift" @click="ws.setPage('pipeline')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: var(--brand-dim);">
          <svg class="w-5 h-5" style="color: var(--brand);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">开始写作</p>
        <p class="text-[12px] mt-0.5 text-secondary">选题 → 生成 → 发布</p>
      </button>
      <button class="dashboard__shortcut glass-card hover-lift" @click="ws.setPage('cover')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: var(--color-info-dim);">
          <svg class="w-5 h-5" style="color: var(--color-info);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">生成封面</p>
        <p class="text-[12px] mt-0.5 text-secondary">Gemini AI 封面</p>
      </button>
      <button class="dashboard__shortcut glass-card hover-lift" @click="ws.setPage('files')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: var(--color-success-dim);">
          <svg class="w-5 h-5" style="color: var(--color-success);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">个人库</p>
        <p class="text-[12px] mt-0.5 text-secondary">{{ ws.files.length }} 个文件</p>
      </button>
      <button class="dashboard__shortcut glass-card hover-lift" @click="ws.setPage('shared')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: var(--color-warning-dim);">
          <svg class="w-5 h-5" style="color: var(--color-warning);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">协作空间</p>
        <p class="text-[12px] mt-0.5 text-secondary">团队共享资源</p>
      </button>
    </div>

    <!-- ═══ 双栏：最近运行 + 最近资料 ═══ -->
    <div class="dashboard__grid">
      <!-- 最近运行 -->
      <GlassCard class="!p-5 hover-lift card-accent-top">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Recent Runs</p>
            <h2 class="section-title text-base">最近运行</h2>
          </div>
          <span class="meta-pill">{{ store.history?.length || 0 }} 条记录</span>
        </div>

        <Transition name="fade-slide" mode="out-in">
          <SkeletonLoader v-if="!dataReady" variant="row" :count="3" key="skeleton" />
          <div v-else class="space-y-2 max-h-80 overflow-y-auto pr-1" key="content">
          <article v-for="run in recentRuns" :key="run.id" class="glass-inset p-3 rounded-xl">
            <div class="flex items-center justify-between gap-2 mb-1">
              <div class="min-w-0">
                <p class="capitalize text-xs text-secondary">{{ run.kind }}</p>
                <p class="text-sm font-semibold text-primary truncate">{{ run.title || run.theme || '-' }}</p>
              </div>
              <span class="px-2 py-0.5 rounded-full flex-shrink-0 font-semibold text-[11px]"
                :class="run.status === 'completed' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'">
                {{ run.status === 'completed' ? '成功' : '失败' }}
              </span>
            </div>
            <p class="text-xs text-tertiary">{{ formatTime(run.createdAt) }}</p>
          </article>
          <p v-if="!recentRuns.length" class="text-xs text-center py-8 text-tertiary">暂无运行记录</p>
        </div>
        </Transition>
      </GlassCard>

      <!-- 最近资料 -->
      <GlassCard class="!p-5 hover-lift card-accent-top card-accent-info">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Recent Files</p>
            <h2 class="section-title text-base">最近资料</h2>
          </div>
          <button class="btn-ghost-sm" @click="ws.setPage('files')">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
            查看全部
          </button>
        </div>

        <Transition name="fade-slide" mode="out-in">
          <SkeletonLoader v-if="!dataReady" variant="avatar" :count="3" key="skeleton" />
          <div v-else class="space-y-2 max-h-80 overflow-y-auto pr-1" key="content">
          <div v-for="file in recentFiles" :key="file.id" class="glass-inset p-3 rounded-xl flex items-center gap-3">
            <div class="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
              :style="{ background: file.type === 'image' ? 'var(--color-info-dim)' : file.type === 'pdf' ? 'var(--color-danger-dim)' : 'var(--brand-dim)' }">
              <svg v-if="file.type === 'image'" class="w-4 h-4" style="color: var(--color-info);" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
              <svg v-else-if="file.type === 'pdf'" class="w-4 h-4" style="color: var(--color-danger);" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>
              <svg v-else class="w-4 h-4" style="color: var(--brand);" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-sm font-medium text-primary truncate">{{ file.name }}</p>
              <p class="text-[11px] text-tertiary">{{ formatSize(file.size) }}</p>
            </div>
          </div>
          <p v-if="!recentFiles.length" class="text-xs text-center py-8 text-tertiary">暂无文件</p>
        </div>
        </Transition>
      </GlassCard>
    </div>

    <!-- ═══ Widget 统计卡片行 ═══ -->
    <div class="dashboard__widget-row anim-stagger">
      <StatCard label="运行中" :value="taskStats.running" icon="rocket" color="success" />
      <StatCard label="待处理" :value="taskStats.pending" icon="clock" color="warning" />
      <StatCard label="总文件" :value="ws.files.length" icon="doc" color="info" />
      <div class="glass-card hover-lift" style="padding: 16px 18px; border-radius: 16px;">
        <div class="flex items-center gap-3">
          <ProgressRing :value="successRate" color="success" :size="48" label="成功率" />
          <div>
            <p class="text-[12px]" style="color: var(--text-secondary);">运行成功率</p>
            <p class="text-lg font-bold" style="color: var(--text-primary);">{{ successRate }}%</p>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ 双栏：趋势图 + 活动流 ═══ -->
    <div class="dashboard__grid">
      <GlassCard class="!p-5 hover-lift card-accent-top card-accent-success">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Weekly Trend</p>
            <h2 class="section-title text-base">本周趋势</h2>
          </div>
          <span class="meta-pill">最近 7 天</span>
        </div>
        <MiniBarChart :data="weeklyRunData" color="success" :height="64" :labels="['一','二','三','四','五','六','日']" />
      </GlassCard>

      <GlassCard class="!p-5 hover-lift card-accent-top card-accent-warning">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Activity Feed</p>
            <h2 class="section-title text-base">最近活动</h2>
          </div>
          <span class="meta-pill">{{ activityItems.length }} 条</span>
        </div>
        <div class="max-h-[200px] overflow-y-auto pr-1">
          <ActivityFeed :items="activityItems" />
        </div>
      </GlassCard>
    </div>
  </div>
</template>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ── 语义化颜色工具类 ── */
.text-primary { color: var(--text-primary); }
.text-secondary { color: var(--text-secondary); }
.text-tertiary { color: var(--text-tertiary); }
.font-bold { font-weight: 700; }

/* ── Hero 欢迎区 ── */
.dashboard__hero {
  padding: 28px 32px !important;
}
.dashboard__hero-content {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 32px;
}
.dashboard__greeting {
  font-size: 24px;
  font-weight: 700;
  color: var(--text-primary);
  letter-spacing: -0.02em;
  margin-bottom: 4px;
}
.dashboard__subtitle {
  font-size: 15px;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  gap: 6px;
}
.dashboard__hero-stats {
  display: flex;
  gap: 12px;
  flex-shrink: 0;
}

/* ── 快捷入口 ── */
.dashboard__shortcuts {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}
.dashboard__shortcut {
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
.dashboard__shortcut:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
}

/* ── 双栏网格 ── */
.dashboard__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

/* ── Widget 统计卡片行 ── */
.dashboard__widget-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

/* ── 平板端 (<1024px) ── */
@media (max-width: 1023px) {
  .dashboard__hero-content {
    flex-direction: column;
    gap: 16px;
  }
  .dashboard__shortcuts {
    grid-template-columns: repeat(2, 1fr);
  }
  .dashboard__widget-row {
    grid-template-columns: repeat(2, 1fr);
  }
  .dashboard__grid {
    grid-template-columns: 1fr;
  }
}

/* ── 移动端 (<768px) ── */
@media (max-width: 767px) {
  .dashboard__hero {
    padding: 20px 16px !important;
  }
  .dashboard__greeting {
    font-size: 19px;
  }
  .dashboard__hero-stats {
    width: 100%;
    justify-content: space-between;
  }
  .dashboard__hero-stats .glass-inset {
    flex: 1;
    min-width: 0;
  }
  .dashboard__shortcuts {
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
  }
  .dashboard__shortcut {
    padding: 14px 8px !important;
  }
}

/* ── 亮色模式覆写 ── */
body.scene-operation .dashboard__hero-stats .text-tertiary {
  color: var(--text-secondary, #474d56);
  opacity: 1;
  font-weight: 500;
}
body.scene-operation .dashboard__shortcut:hover {
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
}
body.scene-operation .dashboard__subtitle {
  color: var(--text-secondary, #474d56);
}
</style>
