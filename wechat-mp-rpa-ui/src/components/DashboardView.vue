<script setup>
/**
 * DashboardView.vue
 * 工作看板 — 个人智控中心的核心首屏
 *
 * 包含：欢迎区 + 待办摘要 + 最近运行 + 最近资料 + 快捷入口
 */
import { computed, onMounted } from 'vue'
import GlassCard from './GlassCard.vue'
import StatusBadge from './StatusBadge.vue'
import { useAppStore } from '../stores/app.js'
import { useWorkspaceStore } from '../stores/workspace.js'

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

// 最近文件（取前 6 个）
const recentFiles = computed(() => (ws.files || []).slice(0, 6))

// 待办任务统计
const taskStats = computed(() => {
  const pending = store.batchQueue?.filter(i => i.status === 'pending').length || 0
  const running = store.isRunning ? 1 : 0
  return { pending, running }
})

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
  <div class="dashboard">
    <!-- ═══ 欢迎区 ═══ -->
    <div class="dashboard__hero glass-card">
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
            <p class="text-[10px] text-tertiary">运行中</p>
            <p class="text-xl font-bold text-primary">{{ taskStats.running }}</p>
          </div>
          <div class="glass-inset p-3 rounded-xl text-center min-w-[80px]">
            <p class="text-[10px] text-tertiary">待处理</p>
            <p class="text-xl font-bold text-primary">{{ taskStats.pending }}</p>
          </div>
          <div class="glass-inset p-3 rounded-xl text-center min-w-[80px]">
            <p class="text-[10px] text-tertiary">历史</p>
            <p class="text-xl font-bold text-primary">{{ store.history?.length || 0 }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ 快捷入口 ═══ -->
    <div class="dashboard__shortcuts">
      <button class="dashboard__shortcut glass-card" @click="ws.setPage('pipeline')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: rgba(240,185,11,0.1);">
          <svg class="w-5 h-5" style="color: #F0B90B;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">开始写作</p>
        <p class="text-[11px] mt-0.5 text-secondary">选题 → 生成 → 发布</p>
      </button>
      <button class="dashboard__shortcut glass-card dashboard__shortcut--lrc" @click="ws.setPage('lrc-studio')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: rgba(34,211,238,0.1);">
          <svg class="w-5 h-5" style="color: #22d3ee;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 9l10.5-3m0 0v10.5M19.5 6L9 9m0 0v8.25A2.25 2.25 0 016.75 19.5h0A2.25 2.25 0 014.5 17.25h0A2.25 2.25 0 016.75 15h.75A1.5 1.5 0 009 13.5V9z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">LRC 转写</p>
        <p class="text-[11px] mt-0.5 text-secondary">视频/音频批量生成歌词</p>
      </button>
      <button class="dashboard__shortcut glass-card" @click="ws.setPage('cover')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: rgba(59,130,246,0.1);">
          <svg class="w-5 h-5" style="color: #60a5fa;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">生成封面</p>
        <p class="text-[11px] mt-0.5 text-secondary">Gemini AI 封面</p>
      </button>
      <button class="dashboard__shortcut glass-card" @click="ws.setPage('files')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: rgba(16,185,129,0.1);">
          <svg class="w-5 h-5" style="color: #34d399;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">个人库</p>
        <p class="text-[11px] mt-0.5 text-secondary">{{ ws.files.length }} 个文件</p>
      </button>
      <button class="dashboard__shortcut glass-card" @click="ws.setPage('shared')">
        <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: rgba(251,146,60,0.1);">
          <svg class="w-5 h-5" style="color: #fb923c;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/>
          </svg>
        </div>
        <p class="text-sm font-semibold text-primary">协作空间</p>
        <p class="text-[11px] mt-0.5 text-secondary">团队共享资源</p>
      </button>
    </div>

    <!-- ═══ 双栏：最近运行 + 最近资料 ═══ -->
    <div class="dashboard__grid">
      <!-- 最近运行 -->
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
              <span class="px-2 py-0.5 rounded-full flex-shrink-0 font-semibold text-[10px]"
                :class="run.status === 'completed' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'">
                {{ run.status === 'completed' ? '成功' : '失败' }}
              </span>
            </div>
            <p class="text-xs text-tertiary">{{ formatTime(run.createdAt) }}</p>
          </article>
          <p v-if="!recentRuns.length" class="text-xs text-center py-8 text-tertiary">暂无运行记录</p>
        </div>
      </GlassCard>

      <!-- 最近资料 -->
      <GlassCard class="!p-5">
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

        <div class="space-y-2 max-h-80 overflow-y-auto pr-1">
          <div v-for="file in recentFiles" :key="file.id" class="glass-inset p-3 rounded-xl flex items-center gap-3">
            <div class="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
              :style="{ background: file.type === 'image' ? 'rgba(59,130,246,0.1)' : file.type === 'pdf' ? 'rgba(239,68,68,0.1)' : 'rgba(240,185,11,0.1)' }">
              <svg v-if="file.type === 'image'" class="w-4 h-4" style="color: #60a5fa;" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
              <svg v-else-if="file.type === 'pdf'" class="w-4 h-4" style="color: #ef4444;" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>
              <svg v-else class="w-4 h-4" style="color: #F0B90B;" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-sm font-medium text-primary truncate">{{ file.name }}</p>
              <p class="text-[10px] text-tertiary">{{ formatSize(file.size) }}</p>
            </div>
          </div>
          <p v-if="!recentFiles.length" class="text-xs text-center py-8 text-tertiary">暂无文件</p>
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
.text-primary { color: var(--text-primary, #fff); }
.text-secondary { color: var(--text-secondary, rgba(148,163,184,0.7)); }
.text-tertiary { color: var(--text-secondary, rgba(148,163,184,0.5)); opacity: 0.6; }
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
  font-size: 22px;
  font-weight: 700;
  color: var(--text-primary, #fff);
  letter-spacing: -0.02em;
  margin-bottom: 4px;
}
.dashboard__subtitle {
  font-size: 14px;
  color: var(--text-secondary, rgba(148, 163, 184, 0.7));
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
.dashboard__shortcut--lrc {
  position: relative;
  overflow: hidden;
  border-color: rgba(34, 211, 238, 0.18) !important;
}
.dashboard__shortcut--lrc::after {
  content: "NEW";
  position: absolute;
  top: 10px;
  right: 10px;
  padding: 2px 7px;
  border-radius: 999px;
  color: #082f49;
  background: linear-gradient(135deg, #67e8f9, #fcd34d);
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0.08em;
}

/* ── 双栏网格 ── */
.dashboard__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

@media (max-width: 1000px) {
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
