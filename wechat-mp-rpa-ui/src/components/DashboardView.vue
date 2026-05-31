<script setup>
import { computed } from 'vue'
import GlassCard from './ui/GlassCard.vue'
import EmptyState from './ui/EmptyState.vue'
import { useAppStore } from '../stores/app.js'
import { useWorkspaceStore } from '../stores/workspace.js'
import { useCountUp } from '../composables/useCountUp.js'

const store = useAppStore()
const ws = useWorkspaceStore()

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 12) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})

const activeWechatLoginTask = computed(() => {
  const task = store.activeTask
  return ['login', 'wechat-login'].includes(task?.kind) && task?.status === 'running' ? task : null
})
const wechatSessionReady = computed(() => store.sessionStatus === '已就绪' && !activeWechatLoginTask.value)
const recentRuns = computed(() => (store.history || []).slice(0, 5))
const recentFiles = computed(() => (ws.files || []).slice(0, 5))
const taskStats = computed(() => ({
  running: store.isRunning ? 1 : 0,
  pending: store.batchQueue?.filter(item => item.status === 'pending').length || 0,
  history: store.history?.length || 0,
}))
const runningCount = useCountUp(computed(() => taskStats.value.running))
const pendingCount = useCountUp(computed(() => taskStats.value.pending))
const historyCount = useCountUp(computed(() => taskStats.value.history))
const fileCount = useCountUp(computed(() => ws.files.length))

const materialStats = computed(() => {
  const stats = { doc: 0, image: 0, audio: 0, video: 0, other: 0 }
  for (const file of ws.files) {
    const name = String(file?.name || '').toLowerCase()
    const type = String(file?.type || '').toLowerCase()
    if (type.includes('image') || /\.(png|jpe?g|gif|webp|svg)$/.test(name)) stats.image += 1
    else if (type.includes('audio') || /\.(mp3|wav|m4a|aac|flac)$/.test(name)) stats.audio += 1
    else if (type.includes('video') || /\.(mp4|mov|avi|mkv|webm)$/.test(name)) stats.video += 1
    else if (type.includes('pdf') || type.includes('doc') || /\.(pdf|docx?|md|txt|wps)$/.test(name)) stats.doc += 1
    else stats.other += 1
  }
  return [
    { key: 'doc', label: '文档', value: stats.doc },
    { key: 'image', label: '图片', value: stats.image },
    { key: 'audio', label: '音频', value: stats.audio },
    { key: 'video', label: '视频', value: stats.video },
  ]
})

const publishingSlots = computed(() => [
  { label: '公众号', title: store.publishForm.title || store.composeForm.theme || '等待生成主推长文', state: store.publishForm.content ? '草稿已就绪' : '待写作' },
  { label: '素材', title: ws.files.length ? `${ws.files.length} 个素材可复用` : '素材库为空', state: ws.files.length ? '可整理' : '待上传' },
  { label: '登录', title: wechatSessionReady.value ? '公众号会话可复用' : activeWechatLoginTask.value ? '正在扫码登录' : '公众号未登录', state: wechatSessionReady.value ? '已就绪' : '需处理' },
])

function normalizeTimestamp(ts) {
  const text = String(ts || '').trim()
  const pathSafeMatch = text.match(/^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/)
  return pathSafeMatch
    ? `${pathSafeMatch[1]}T${pathSafeMatch[2]}:${pathSafeMatch[3]}:${pathSafeMatch[4]}.${pathSafeMatch[5]}Z`
    : text
}

function formatTime(ts) {
  if (!ts) return '-'
  const date = new Date(normalizeTimestamp(ts))
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function formatSize(bytes) {
  if (!bytes) return '-'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}
</script>

<template>
  <div class="dashboard dashboard--calm anim-fade-up">
    <section class="dashboard__hero">
      <div>
        <p class="kicker">Overview</p>
        <h1>{{ greeting }}，工作看板已精简</h1>
        <p>这里保留状态、登录态和下一步提示；选题写作、公众号抓取、素材库、媒体转写和排版都从左侧导航进入。</p>
      </div>
      <span class="dashboard__hero-note">操作入口已收纳到左侧</span>
    </section>

    <section class="dashboard__metrics">
      <article>
        <span>运行中</span>
        <strong>{{ runningCount.displayValue }}</strong>
      </article>
      <article>
        <span>待处理队列</span>
        <strong>{{ pendingCount.displayValue }}</strong>
      </article>
      <article>
        <span>历史任务</span>
        <strong>{{ historyCount.displayValue }}</strong>
      </article>
      <article>
        <span>素材文件</span>
        <strong>{{ fileCount.displayValue }}</strong>
      </article>
    </section>

    <section class="dashboard__layout">
      <GlassCard class="!p-6 hover-lift card-accent-top card-accent-success">
        <div class="dashboard__section-head">
          <div>
            <p class="kicker">Shared Session</p>
            <h2 class="section-title">公众号登录态</h2>
          </div>
          <span class="dashboard__session-pill" :class="{ 'is-ready': wechatSessionReady }">
            {{ wechatSessionReady ? '已就绪' : activeWechatLoginTask ? '扫码中' : '未登录' }}
          </span>
        </div>
        <p class="dashboard__copy">
          公众号文章抓取、发布流水线和公众号排版共用同一个后端浏览器会话。需要扫码时，从左侧进入“公众号抓取”完成一次登录即可。
        </p>
        <div class="dashboard__session-actions">
          <button class="btn-primary" type="button" @click="ws.setPage('wechat-capture')">打开公众号抓取</button>
          <button class="btn-ghost-sm" type="button" @click="store.fetchState()">刷新状态</button>
        </div>
      </GlassCard>

      <GlassCard class="!p-6 hover-lift">
        <div class="dashboard__section-head">
          <div>
            <p class="kicker">Next</p>
            <h2 class="section-title">下一步提示</h2>
          </div>
          <button class="btn-ghost-sm" type="button" @click="store.fetchHistory()">刷新</button>
        </div>
        <div class="dashboard__next-list">
          <article v-for="slot in publishingSlots" :key="slot.label">
            <span>{{ slot.label }}</span>
            <strong>{{ slot.title }}</strong>
            <em>{{ slot.state }}</em>
          </article>
        </div>
      </GlassCard>
    </section>

    <section class="dashboard__layout dashboard__layout--wide">
      <GlassCard class="!p-6 hover-lift">
        <div class="dashboard__section-head">
          <div>
            <p class="kicker">Materials</p>
            <h2 class="section-title">素材概览</h2>
          </div>
          <button class="btn-ghost-sm" type="button" @click="ws.setPage('files')">进入素材库</button>
        </div>
        <div class="dashboard__material-grid">
          <article v-for="item in materialStats" :key="item.key">
            <span>{{ item.label }}</span>
            <strong>{{ item.value }}</strong>
          </article>
        </div>
        <div v-if="recentFiles.length" class="dashboard__recent-files">
          <article v-for="file in recentFiles" :key="file.id || file.name">
            <strong>{{ file.name }}</strong>
            <span>{{ formatSize(file.size) }}</span>
          </article>
        </div>
        <EmptyState
          v-else
          compact
          title="素材库还没有文件"
          description="从左侧进入素材库，上传文档、图片或音视频。"
        />
      </GlassCard>

      <GlassCard class="!p-6 hover-lift">
        <div class="dashboard__section-head">
          <div>
            <p class="kicker">Recent</p>
            <h2 class="section-title">最近运行</h2>
          </div>
          <button class="btn-ghost-sm" type="button" @click="store.fetchHistory()">刷新</button>
        </div>
        <div class="dashboard__runs">
          <article v-for="run in recentRuns" :key="run.id">
            <div>
              <strong>{{ run.title || run.theme || run.command || run.kind || '-' }}</strong>
              <span>{{ formatTime(run.createdAt || run.startedAt || run.id) }}</span>
            </div>
            <em :class="{ 'is-ok': run.status === 'completed' || run.ok === true }">
              {{ run.status === 'completed' || run.ok === true ? '成功' : '失败' }}
            </em>
          </article>
        </div>
        <EmptyState
          v-if="!recentRuns.length"
          compact
          title="还没有运行记录"
          description="开始写作、抓取或转写后，记录会显示在这里。"
        />
      </GlassCard>
    </section>
  </div>
</template>

<style scoped>
.dashboard--calm {
  display: grid;
  gap: 16px;
}

.dashboard__hero {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  padding: 30px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 32px;
  background:
    radial-gradient(circle at 15% 0%, rgba(251, 191, 36, 0.36), transparent 34%),
    radial-gradient(circle at 100% 20%, rgba(45, 212, 191, 0.22), transparent 36%),
    rgba(255, 255, 255, 0.86);
  box-shadow: 0 20px 56px rgba(120, 53, 15, 0.08);
}

.dashboard__hero h1 {
  margin-top: 6px;
  max-width: 780px;
  color: #111827;
  font-size: clamp(30px, 4vw, 48px);
  font-weight: 950;
  letter-spacing: -0.055em;
  line-height: 1;
}

.dashboard__hero p:not(.kicker) {
  max-width: 720px;
  margin-top: 12px;
  color: rgba(71, 85, 105, 0.76);
  font-size: 15px;
  line-height: 1.7;
}

.dashboard__hero-note {
  flex-shrink: 0;
  padding: 12px 18px;
  border: 1px solid rgba(245, 158, 11, 0.16);
  border-radius: 999px;
  background: rgba(255, 247, 237, 0.82);
  color: #b45309;
  font-size: 14px;
  font-weight: 900;
}

.dashboard__metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.dashboard__metrics article,
.dashboard__material-grid article,
.dashboard__next-list article,
.dashboard__recent-files article,
.dashboard__runs article {
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.78);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.52);
}

.dashboard__metrics article {
  padding: 16px;
}

.dashboard__metrics span,
.dashboard__material-grid span,
.dashboard__next-list span,
.dashboard__recent-files span,
.dashboard__runs span {
  display: block;
  color: rgba(71, 85, 105, 0.66);
  font-size: 12px;
  font-weight: 850;
}

.dashboard__metrics strong {
  display: block;
  margin-top: 8px;
  color: #111827;
  font-size: 30px;
  font-weight: 950;
  letter-spacing: -0.05em;
}

.dashboard__layout {
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
  gap: 16px;
  align-items: start;
}

.dashboard__layout--wide {
  grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
}

.dashboard__section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 14px;
}

.dashboard__session-pill {
  padding: 5px 10px;
  border: 1px solid rgba(245, 158, 11, 0.20);
  border-radius: 999px;
  background: rgba(254, 243, 199, 0.84);
  color: #b45309;
  font-size: 12px;
  font-weight: 950;
}

.dashboard__session-pill.is-ready {
  border-color: rgba(16, 185, 129, 0.18);
  background: rgba(209, 250, 229, 0.82);
  color: #047857;
}

.dashboard__copy {
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.7;
}

.dashboard__session-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.dashboard__material-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.dashboard__material-grid article {
  padding: 14px;
}

.dashboard__material-grid strong {
  display: block;
  margin-top: 7px;
  color: #111827;
  font-size: 24px;
  font-weight: 950;
}

.dashboard__recent-files,
.dashboard__next-list,
.dashboard__runs {
  display: grid;
  gap: 8px;
  margin-top: 14px;
}

.dashboard__recent-files article,
.dashboard__next-list article,
.dashboard__runs article {
  padding: 12px;
}

.dashboard__recent-files strong,
.dashboard__next-list strong,
.dashboard__runs strong {
  display: block;
  overflow: hidden;
  color: #111827;
  font-size: 13px;
  font-weight: 920;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dashboard__next-list em,
.dashboard__runs em {
  display: inline-flex;
  width: max-content;
  margin-top: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(254, 243, 199, 0.86);
  color: #b45309;
  font-size: 11px;
  font-style: normal;
  font-weight: 900;
}

.dashboard__runs article {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dashboard__runs em {
  margin-top: 0;
  flex-shrink: 0;
  background: rgba(254, 226, 226, 0.86);
  color: #be123c;
}

.dashboard__runs em.is-ok {
  background: rgba(209, 250, 229, 0.86);
  color: #047857;
}

@media (max-width: 1023px) {
  .dashboard__layout,
  .dashboard__layout--wide,
  .dashboard__metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 767px) {
  .dashboard__hero,
  .dashboard__section-head,
  .dashboard__runs article {
    display: grid;
  }

  .dashboard__layout,
  .dashboard__layout--wide,
  .dashboard__metrics,
  .dashboard__material-grid {
    grid-template-columns: 1fr;
  }
}
</style>
