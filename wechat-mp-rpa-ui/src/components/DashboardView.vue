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
  return (bytes / 1048576).toFixed(1) + ' MB'
}
</script>

<template>
  <div class="dashboard anim-fade-up">
    <section class="dashboard__command">
      <div>
        <p class="kicker">Morning Desk</p>
        <h1>新媒体运营工作台</h1>
        <p>把选题、脚本、字幕、封面和素材检查放在同一条生产线上，今天先把内容跑顺。</p>
      </div>
      <div class="dashboard__command-actions">
        <button @click="ws.setPage('pipeline')">进入创作流</button>
        <button @click="ws.setPage('media-transcribe')">批量转写</button>
      </div>
    </section>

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
      <button class="dashboard__shortcut glass-card hover-lift" @click="ws.setPage('media-transcribe')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: var(--color-info-dim);">
          <svg class="w-5 h-5" style="color: var(--color-info);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">媒体转写</p>
        <p class="text-[12px] mt-0.5 text-secondary">视频/音频 → LRC</p>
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
  </div>
</template>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.dashboard__command {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  padding: 30px 32px;
  border: 1px solid rgba(154, 104, 21, 0.14);
  border-radius: 30px;
  background:
    radial-gradient(circle at 12% 0%, rgba(250, 176, 5, 0.22), transparent 34%),
    radial-gradient(circle at 88% 20%, rgba(20, 184, 166, 0.16), transparent 30%),
    linear-gradient(135deg, rgba(255,255,255,0.94), rgba(255,249,236,0.86));
  box-shadow: 0 22px 54px rgba(92, 68, 25, 0.09);
}
.dashboard__command h1 {
  margin: 4px 0 8px;
  color: var(--text-primary);
  font-size: clamp(28px, 4vw, 52px);
  font-weight: 950;
  letter-spacing: -0.06em;
  line-height: 0.98;
}
.dashboard__command p:last-child {
  max-width: 620px;
  color: var(--text-secondary);
  font-size: 15px;
  line-height: 1.75;
}
.dashboard__command-actions {
  display: flex;
  gap: 10px;
  flex-shrink: 0;
}
.dashboard__command-actions button {
  border: 1px solid rgba(154, 104, 21, 0.16);
  border-radius: 999px;
  padding: 10px 16px;
  color: #8a5b00;
  background: rgba(255,255,255,0.72);
  font-size: 13px;
  font-weight: 850;
  cursor: pointer;
  transition: all 0.18s ease;
}
.dashboard__command-actions button:first-child {
  color: #fff;
  background: linear-gradient(135deg, #d98b00, #0f9f6e);
  border-color: transparent;
  box-shadow: 0 14px 26px rgba(217, 139, 0, 0.16);
}
.dashboard__command-actions button:hover {
  transform: translateY(-2px);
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

/* ── 平板端 (<1024px) ── */
@media (max-width: 1023px) {
  .dashboard__hero-content {
    flex-direction: column;
    gap: 16px;
  }
  .dashboard__shortcuts {
    grid-template-columns: repeat(2, 1fr);
  }
  .dashboard__grid {
    grid-template-columns: 1fr;
  }
  .dashboard__command {
    align-items: flex-start;
    flex-direction: column;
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
  .dashboard__command {
    padding: 22px;
    border-radius: 24px;
  }
  .dashboard__command-actions {
    width: 100%;
    flex-direction: column;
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
