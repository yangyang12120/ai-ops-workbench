<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { authorizedFetch } from '../../services/http.js'
import MOCK_DATA from '../../data/chameleon-pr-mock-data.json'

// ── 枚举映射 ──
const radarSnapshot = ref(MOCK_DATA)
const loading = ref(false)
const loadError = ref('')
const lastUpdated = ref('')

const crisisLevelMap = computed(() => radarSnapshot.value?.enums?.crisisLevel || MOCK_DATA.enums.crisisLevel)
const sentimentTrendMap = computed(() => radarSnapshot.value?.enums?.sentimentTrend || MOCK_DATA.enums.sentimentTrend)
const alertLevelMap = computed(() => radarSnapshot.value?.enums?.alertLevel || MOCK_DATA.enums.alertLevel)

// ── 数据源 ──
const crisisItems = computed(() => radarSnapshot.value?.crisisRadar?.items || [])
const sentimentPulse = computed(() => radarSnapshot.value?.sentimentPulse || MOCK_DATA.sentimentPulse)
const mediaSources = computed(() => radarSnapshot.value?.mediaWatch?.sources || [])
const alertItems = computed(() => radarSnapshot.value?.alertStream?.items || [])
const timelineNodes = ref(MOCK_DATA.crisisTimeline.nodes)

// ── 选中的危机事件（用于展示时间线） ──
const selectedCrisisId = ref(MOCK_DATA.crisisTimeline.eventId)
const alertStreamPaused = ref(false)

// ── 总览卡片计算 ──
const overviewStats = computed(() => {
  const redCount = crisisItems.value.filter(i => i.crisisLevel === 'RED').length
  const orangeCount = crisisItems.value.filter(i => i.crisisLevel === 'ORANGE').length
  const yellowCount = crisisItems.value.filter(i => i.crisisLevel === 'YELLOW').length
  const totalAlerts = redCount + orangeCount
  const totalMentions = mediaSources.value.reduce((sum, s) => sum + s.mentionCount, 0)
  return {
    sentimentIndex: Math.round(sentimentPulse.value?.overallSentiment?.index ?? 0),
    sentimentTrend: sentimentPulse.value?.overallSentiment?.trend || 'STABLE',
    delta24h: sentimentPulse.value?.overallSentiment?.delta24h ?? 0,
    totalAlerts,
    redCount,
    orangeCount,
    yellowCount,
    totalMentions,
    topCrisis: crisisItems.value.find(i => i.crisisLevel === 'RED') || crisisItems.value[0],
  }
})

const sourceSummary = computed(() => radarSnapshot.value?.meta?.sourceSummary || {})
const dataSourceLabel = computed(() => radarSnapshot.value?.meta?.dataSource === 'system' ? '系统数据' : '兜底数据')
const generatedAtText = computed(() => formatDateTime(lastUpdated.value || radarSnapshot.value?.lastUpdated || radarSnapshot.value?.meta?.generatedAt))

// ── 媒体监控排序 ──
const mediaSorted = computed(() =>
  [...mediaSources.value].sort((a, b) => b.mentionCount - a.mentionCount)
)

const maxMention = computed(() =>
  Math.max(...mediaSources.value.map(s => s.mentionCount), 1)
)

// ── 预警列表排序（RED 优先） ──
const sortedCrisisItems = computed(() =>
  [...crisisItems.value].sort((a, b) => {
    const pa = crisisLevelMap.value[a.crisisLevel]?.priority ?? 9
    const pb = crisisLevelMap.value[b.crisisLevel]?.priority ?? 9
    return pa - pb
  })
)

// ── 工具函数 ──
function formatTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  if (isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}

function formatDateTime(ts) {
  if (!ts) return '未同步'
  const d = new Date(ts)
  if (isNaN(d.getTime())) return String(ts)
  return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function formatNumber(n) {
  if (n == null) return '0'
  if (n >= 10000) return (n / 10000).toFixed(1) + '万'
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K'
  return String(n)
}

function getSentimentTrendLabel(trend) {
  return sentimentTrendMap.value[trend]?.label || trend
}

function getCrisisLevelColor(level) {
  return crisisLevelMap.value[level]?.color || '#848E9C'
}

function getCrisisLevelLabel(level) {
  return crisisLevelMap.value[level]?.label || level
}

function getAlertLevelStyle(level) {
  const cfg = alertLevelMap.value[level]
  return cfg ? { color: cfg.color } : {}
}

function getAlertLevelLabel(level) {
  return alertLevelMap.value[level]?.label || level
}

/** 选中危机事件查看时间线 */
function selectCrisis(item) {
  selectedCrisisId.value = item.id
  if (item.id === radarSnapshot.value?.crisisTimeline?.eventId) {
    timelineNodes.value = radarSnapshot.value?.crisisTimeline?.nodes || []
  } else {
    timelineNodes.value = [
      { time: item.firstSeenAt, type: 'TRIGGER', label: '事件触发', description: item.summary?.slice(0, 30) || '事件首次被发现', impact: 'LOW' },
      { time: item.lastUpdateAt, type: 'ONGOING', label: '持续监控中', description: `热度 ${formatNumber(item.hotness)}，${item.sourceCount} 个信源`, impact: item.crisisLevel === 'RED' ? 'CRITICAL' : 'MEDIUM' },
      { time: new Date().toISOString(), type: 'ACTION', label: '处置建议', description: item.suggestedAction || '请补充处置动作', impact: item.crisisLevel === 'RED' ? 'CRITICAL' : 'MEDIUM' },
    ]
  }
}

/** 展开的危机详情 */
const expandedCrisisId = ref(null)
function toggleExpand(id) {
  expandedCrisisId.value = expandedCrisisId.value === id ? null : id
}

function toggleAlertStream() {
  alertStreamPaused.value = !alertStreamPaused.value
}

async function fetchRadarSnapshot({ silent = false } = {}) {
  if (!silent) loading.value = true
  loadError.value = ''
  try {
    const response = await authorizedFetch('/api/pr/crisis-radar?limit=40')
    const json = await response.json()
    if (!response.ok || json?.ok === false) throw new Error(json?.error || `HTTP ${response.status}`)
    const nextSnapshot = json?.data || json?.snapshot
    if (!nextSnapshot?.crisisRadar) throw new Error('雷达数据结构异常')
    radarSnapshot.value = nextSnapshot
    lastUpdated.value = json?.lastUpdated || nextSnapshot.lastUpdated || nextSnapshot.meta?.generatedAt || new Date().toISOString()
    if (!selectedCrisisId.value || !nextSnapshot.crisisRadar.items?.some((item) => item.id === selectedCrisisId.value)) {
      const topItem = nextSnapshot.crisisRadar.items?.[0]
      selectedCrisisId.value = topItem?.id || ''
      timelineNodes.value = nextSnapshot.crisisTimeline?.nodes || []
    }
  } catch (error) {
    loadError.value = error?.message || '雷达数据同步失败'
    radarSnapshot.value = MOCK_DATA
    lastUpdated.value = MOCK_DATA.meta?.generatedAt || ''
  } finally {
    loading.value = false
  }
}

// ── 模拟实时预警流滚动 ──
let scrollTimer = null
const alertScrollRef = ref(null)
function startAlertScroll() {
  scrollTimer = setInterval(() => {
    if (alertStreamPaused.value) return
    if (!alertScrollRef.value) return
    const el = alertScrollRef.value
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) {
      el.scrollTop = 0
    } else {
      el.scrollTop += 1
    }
  }, 50)
}

onMounted(() => {
  fetchRadarSnapshot()
  startAlertScroll()
})

onBeforeUnmount(() => {
  if (scrollTimer) clearInterval(scrollTimer)
})
</script>

<template>
  <div class="crisis-radar anim-fade-up">
    <!-- ═══ 页面标题 ═══ -->
    <div class="crisis-radar__header">
      <div>
        <h1 class="crisis-radar__title">危机雷达</h1>
        <p class="crisis-radar__subtitle">{{ dataSourceLabel }} · {{ generatedAtText }}</p>
      </div>
      <div class="crisis-radar__header-actions">
        <span
          v-if="loadError"
          class="crisis-radar__sync-note crisis-radar__sync-note--warn"
          :title="loadError"
        >
          使用兜底
        </span>
        <div class="crisis-radar__header-badge" :class="`crisis-radar__header-badge--${overviewStats.totalAlerts > 0 ? 'alert' : 'safe'}`">
          <span class="crisis-radar__header-dot" />
          {{ overviewStats.totalAlerts > 0 ? `${overviewStats.totalAlerts} 条预警` : '平稳' }}
        </div>
        <button
          type="button"
          class="crisis-radar__refresh"
          :disabled="loading"
          @click="fetchRadarSnapshot()"
        >
          {{ loading ? '同步中' : '刷新' }}
        </button>
      </div>
    </div>

    <div class="crisis-radar__response-strip">
      <div>
        <span>当前重点</span>
        <strong>{{ overviewStats.topCrisis?.title || '暂无高优先级事件' }}</strong>
      </div>
      <ol aria-label="舆情危机响应步骤">
        <li>监测捕获</li>
        <li>风险研判</li>
        <li>口径同步</li>
        <li>处置复盘</li>
      </ol>
    </div>

    <!-- ═══ 总览卡片 ═══ -->
    <div class="crisis-radar__overview">
      <!-- 情绪指数 -->
      <div class="crisis-radar__stat-card operation-depth-surface">
        <div class="crisis-radar__stat-label">情绪指数</div>
        <div class="crisis-radar__stat-value" :style="{ color: overviewStats.sentimentIndex < 30 ? 'var(--crisis-red)' : overviewStats.sentimentIndex < 50 ? 'var(--crisis-orange)' : 'var(--crisis-green)' }">
          {{ overviewStats.sentimentIndex }}
        </div>
        <div class="crisis-radar__stat-trend" :class="overviewStats.sentimentTrend === 'FALLING' ? 'trend-down' : overviewStats.sentimentTrend === 'RISING' ? 'trend-up' : 'trend-volatile'">
          {{ getSentimentTrendLabel(overviewStats.sentimentTrend) }} 24h {{ overviewStats.delta24h > 0 ? '+' : '' }}{{ overviewStats.delta24h }}
        </div>
      </div>

      <!-- 活跃预警 -->
      <div class="crisis-radar__stat-card operation-alert-surface">
        <div class="crisis-radar__stat-label">活跃预警</div>
        <div class="crisis-radar__stat-value" :style="{ color: overviewStats.redCount > 0 ? 'var(--crisis-red)' : 'var(--crisis-green)' }">
          {{ overviewStats.totalAlerts }}
        </div>
        <div class="crisis-radar__stat-sub">红 {{ overviewStats.redCount }} · 橙 {{ overviewStats.orangeCount }} · 黄 {{ overviewStats.yellowCount }}</div>
      </div>

      <!-- 媒体声量 -->
      <div class="crisis-radar__stat-card operation-depth-surface">
        <div class="crisis-radar__stat-label">信号声量</div>
        <div class="crisis-radar__stat-value">{{ formatNumber(overviewStats.totalMentions) }}</div>
        <div class="crisis-radar__stat-sub">{{ mediaSources.length }} 个来源</div>
      </div>

      <!-- 最紧急事件 -->
      <div v-if="overviewStats.topCrisis" class="crisis-radar__stat-card crisis-radar__stat-card--wide operation-alert-surface">
        <div class="crisis-radar__stat-label">最紧急事件</div>
        <div class="crisis-radar__stat-crisis-title">{{ overviewStats.topCrisis.title }}</div>
        <div class="crisis-radar__stat-sub">{{ overviewStats.topCrisis.assignedTo }}</div>
      </div>
    </div>

    <!-- ═══ 主内容区 ═══ -->
    <div class="crisis-radar__grid">
      <!-- ━━ 左栏：危机预警列表 ━━ -->
      <section class="crisis-radar__section operation-alert-surface">
        <div class="crisis-radar__section-head">
          <h2 class="crisis-radar__section-title">
            <svg class="w-[18px] h-[18px]" style="color: var(--crisis-red);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"/>
            </svg>
            危机预警
          </h2>
          <span class="crisis-radar__badge crisis-radar__badge--danger">{{ crisisItems.length }} 条</span>
        </div>

        <TransitionGroup name="crisis-list" tag="div" class="crisis-radar__crisis-list">
          <article
            v-for="item in sortedCrisisItems"
            :key="item.id"
            class="crisis-radar__crisis-card operation-depth-surface"
            :class="{ 'crisis-radar__crisis-card--expanded': expandedCrisisId === item.id, 'crisis-radar__crisis-card--selected': selectedCrisisId === item.id }"
            :style="{ '--level-color': getCrisisLevelColor(item.crisisLevel), '--level-bg': getCrisisLevelColor(item.crisisLevel) + '12', '--level-border': getCrisisLevelColor(item.crisisLevel) + '38' }"
            role="button"
            tabindex="0"
            :aria-expanded="expandedCrisisId === item.id"
            @click="toggleExpand(item.id)"
            @keydown.enter.prevent="toggleExpand(item.id)"
            @keydown.space.prevent="toggleExpand(item.id)"
          >
            <!-- 卡片头部 -->
            <div class="crisis-radar__crisis-head">
              <div class="crisis-radar__crisis-level" :style="{ background: getCrisisLevelColor(item.crisisLevel) + '18', color: getCrisisLevelColor(item.crisisLevel), borderColor: getCrisisLevelColor(item.crisisLevel) + '30' }">
                <span class="crisis-radar__crisis-level-dot" />
                {{ getCrisisLevelLabel(item.crisisLevel) }}
              </div>
              <span class="crisis-radar__crisis-time">{{ formatTime(item.lastUpdateAt) }}</span>
            </div>

            <h3 class="crisis-radar__crisis-title">{{ item.title }}</h3>

            <!-- 指标行 -->
            <div class="crisis-radar__crisis-metrics">
              <span class="crisis-radar__crisis-metric" :class="item.sentimentTrend === 'FALLING' ? 'trend-down' : item.sentimentTrend === 'RISING' ? 'trend-up' : 'trend-volatile'">
                情绪 {{ item.sentimentIndex }} {{ getSentimentTrendLabel(item.sentimentTrend) }}
              </span>
              <span class="crisis-radar__crisis-metric">
                热度 {{ formatNumber(item.hotness) }}
                <span v-if="item.hotnessDelta1h > 0" class="trend-up">+{{ formatNumber(item.hotnessDelta1h) }}/h</span>
              </span>
              <span class="crisis-radar__crisis-metric">
                {{ item.sourceCount }} 个信源
              </span>
            </div>

            <!-- 平台标签 -->
            <div class="crisis-radar__crisis-platforms">
              <span v-for="p in item.keyPlatforms" :key="p" class="crisis-radar__crisis-platform-tag">{{ p }}</span>
            </div>

            <!-- 展开详情 -->
            <Transition name="crisis-detail">
              <div v-if="expandedCrisisId === item.id" class="crisis-radar__crisis-detail">
                <p class="crisis-radar__crisis-summary">{{ item.summary }}</p>
                <div class="crisis-radar__crisis-detail-row">
                  <span class="crisis-radar__crisis-detail-label">分类</span>
                  <span>{{ item.category }}</span>
                </div>
                <div class="crisis-radar__crisis-detail-row">
                  <span class="crisis-radar__crisis-detail-label">传播范围</span>
                  <span>{{ item.spreadScopeLabel }}</span>
                </div>
                <div class="crisis-radar__crisis-detail-row">
                  <span class="crisis-radar__crisis-detail-label">风险标签</span>
                  <div class="crisis-radar__crisis-tags">
                    <span v-for="tag in item.riskTags" :key="tag" class="crisis-radar__crisis-risk-tag">{{ tag }}</span>
                  </div>
                </div>
                <div class="crisis-radar__crisis-detail-row">
                  <span class="crisis-radar__crisis-detail-label">建议行动</span>
                  <span class="crisis-radar__crisis-action">{{ item.suggestedAction }}</span>
                </div>
                <div class="crisis-radar__crisis-detail-row">
                  <span class="crisis-radar__crisis-detail-label">处置组</span>
                  <span>{{ item.assignedTo }}</span>
                </div>
                <button
                  class="crisis-radar__crisis-timeline-btn"
                  @click.stop="selectCrisis(item)"
                >
                  查看事件时间线 →
                </button>
              </div>
            </Transition>
          </article>
        </TransitionGroup>
      </section>

      <!-- ━━ 右栏：媒体监控 + 预警流 ━━ -->
      <aside class="crisis-radar__aside">
        <!-- 媒体监控 -->
        <section class="crisis-radar__section operation-depth-surface">
          <div class="crisis-radar__section-head">
            <h2 class="crisis-radar__section-title">
              <svg class="w-[18px] h-[18px]" style="color: var(--brand);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5M9 11.25v1.5M12 9v3.75m3-6v6"/>
              </svg>
              信号来源
            </h2>
          </div>

          <div class="crisis-radar__media-list">
            <div v-for="source in mediaSorted" :key="source.name" class="crisis-radar__media-row">
              <div class="crisis-radar__media-head">
                <span class="crisis-radar__media-name">{{ source.name }}</span>
                <span class="crisis-radar__media-count">{{ formatNumber(source.mentionCount) }}</span>
              </div>
              <div class="crisis-radar__media-bar-wrap">
                <div
                  class="crisis-radar__media-bar"
                  :style="{ width: (source.mentionCount / maxMention * 100) + '%' }"
                  :class="source.trend === 'RISING' ? 'crisis-radar__media-bar--rising' : ''"
                />
              </div>
              <div class="crisis-radar__media-footer">
                <span>关键词: {{ source.topKeyword }}</span>
                <span class="crisis-radar__media-sentiment">
                  <span class="sentiment-pos">{{ source.sentimentPositive }}%</span>
                  <span class="sentiment-neg">{{ source.sentimentNegative }}%</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        <!-- 实时预警流 -->
        <section class="crisis-radar__section crisis-radar__section--alert operation-alert-surface">
          <div class="crisis-radar__section-head">
            <h2 class="crisis-radar__section-title">
              <svg class="w-[18px] h-[18px]" style="color: var(--crisis-orange);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/>
              </svg>
              实时预警
            </h2>
            <div class="crisis-radar__live-tools">
              <span class="crisis-radar__live-dot" :class="{ 'is-paused': alertStreamPaused }" />
              <button type="button" @click="toggleAlertStream">
                {{ alertStreamPaused ? '继续' : '暂停' }}
              </button>
            </div>
          </div>

          <div ref="alertScrollRef" class="crisis-radar__alert-list">
            <div
              v-for="alert in alertItems"
              :key="alert.id"
              class="crisis-radar__alert-item operation-depth-surface"
              :class="{ 'crisis-radar__alert-item--critical': alert.level === 'CRITICAL' }"
            >
              <span class="crisis-radar__alert-level" :style="getAlertLevelStyle(alert.level)">{{ getAlertLevelLabel(alert.level) }}</span>
              <div class="crisis-radar__alert-body">
                <span class="crisis-radar__alert-source">{{ alert.source }}</span>
                <p class="crisis-radar__alert-msg">{{ alert.message }}</p>
              </div>
              <span class="crisis-radar__alert-time">{{ formatTime(alert.timestamp) }}</span>
            </div>
          </div>
        </section>
      </aside>
    </div>

    <!-- ═══ 事件时间线（选中时展示） ═══ -->
    <Transition name="timeline-panel">
      <section v-if="selectedCrisisId" class="crisis-radar__timeline-section operation-depth-surface">
        <div class="crisis-radar__section-head">
          <h2 class="crisis-radar__section-title">
            <svg class="w-[18px] h-[18px]" style="color: var(--brand);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
            事件时间线
            <span class="crisis-radar__timeline-event-id">{{ selectedCrisisId }}</span>
          </h2>
          <button class="crisis-radar__timeline-close" @click="selectedCrisisId = null">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <div class="crisis-radar__timeline">
          <div v-for="(node, idx) in timelineNodes" :key="idx" class="crisis-radar__timeline-node" :class="`crisis-radar__timeline-node--${node.impact?.toLowerCase()}`">
            <div class="crisis-radar__timeline-dot" />
            <div class="crisis-radar__timeline-content">
              <div class="crisis-radar__timeline-head">
                <span class="crisis-radar__timeline-label">{{ node.label }}</span>
                <span class="crisis-radar__timeline-time">{{ formatTime(node.time) }}</span>
              </div>
              <p class="crisis-radar__timeline-desc">{{ node.description }}</p>
            </div>
          </div>
        </div>
      </section>
    </Transition>
  </div>
</template>

<style scoped>
/* ══════════════════════════════════════════════════════════
   CrisisRadar v2 — Chameleon 危机雷达样式
   全部使用 design tokens，禁止硬编码色值
   ══════════════════════════════════════════════════════════ */

.crisis-radar {
  padding: 4px 0;
  min-height: 100%;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* ═══ 标题 ═══ */
.crisis-radar__header {
  display: flex; align-items: center; justify-content: space-between;
  gap: 16px;
  margin-bottom: 0;
  padding: 2px 2px 0;
}
.crisis-radar__title {
  font-size: 24px; font-weight: var(--weight-bold, 700);
  color: var(--text-primary); letter-spacing: 0;
}
.crisis-radar__subtitle {
  margin-top: var(--space-1, 4px); font-size: var(--text-base, 13px);
  color: var(--text-secondary, #5E6673);
}
.crisis-radar__header-actions {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}
.crisis-radar__header-badge {
  display: inline-flex; align-items: center; gap: var(--space-2, 8px);
  min-height: 32px;
  padding: 6px 12px;
  border-radius: var(--radius-full, 999px);
  font-size: var(--text-sm, 11px); font-weight: var(--weight-semibold, 600);
  white-space: nowrap;
  box-shadow: 0 8px 18px rgba(15, 23, 42, 0.035);
}
.crisis-radar__header-badge--alert {
  background: var(--color-danger-dim);
  color: var(--color-danger);
  border: 1px solid var(--color-danger-dim);
}
.crisis-radar__header-badge--safe {
  background: var(--color-success-dim);
  color: var(--color-success);
  border: 1px solid var(--color-success-dim);
}
.crisis-radar__header-dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: currentColor;
  animation: dot-pulse 1.2s ease-in-out infinite;
}
.crisis-radar__sync-note,
.crisis-radar__refresh {
  min-height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  white-space: nowrap;
}
.crisis-radar__sync-note {
  padding: 6px 10px;
}
.crisis-radar__sync-note--warn {
  color: #b45309;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.22);
}
.crisis-radar__refresh {
  padding: 6px 12px;
  border: 1px solid rgba(14, 203, 129, 0.22);
  background: rgba(255, 255, 255, 0.84);
  color: #0f766e;
  cursor: pointer;
  transition:
    transform 0.18s cubic-bezier(0.16, 1, 0.3, 1),
    border-color 0.18s ease,
    box-shadow 0.18s ease,
    background 0.18s ease;
}
.crisis-radar__refresh:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: rgba(14, 203, 129, 0.42);
  box-shadow: 0 10px 22px rgba(14, 203, 129, 0.12);
}
.crisis-radar__refresh:disabled {
  cursor: wait;
  opacity: 0.62;
}
@keyframes dot-pulse {
  0%, 100% { opacity: 0.4; transform: scale(0.8); }
  50% { opacity: 1; transform: scale(1.2); }
}

.crisis-radar__response-strip {
  display: grid;
  grid-template-columns: minmax(220px, 0.55fr) minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  padding: 10px 12px;
  border: 1px solid rgba(14, 203, 129, 0.16);
  border-radius: 16px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.96), rgba(240, 253, 250, 0.84)),
    radial-gradient(circle at 100% 0%, rgba(59, 130, 246, 0.12), transparent 34%);
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.04);
}

.crisis-radar__response-strip div {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.crisis-radar__response-strip span {
  color: var(--text-secondary, #5E6673);
  font-size: 11px;
  font-weight: 700;
}

.crisis-radar__response-strip strong {
  overflow: hidden;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.crisis-radar__response-strip ol {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.crisis-radar__response-strip li {
  position: relative;
  min-height: 32px;
  padding: 7px 9px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.78);
  color: #0f766e;
  font-size: 12px;
  font-weight: 700;
  text-align: center;
}

/* ═══ 总览卡片 ═══ */
.crisis-radar__overview {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  margin-bottom: 0;
}
.crisis-radar__stat-card {
  position: relative;
  overflow: hidden;
  background: var(--bg-elevated, #fff);
  border: 1px solid var(--border-subtle, rgba(0, 0, 0, 0.06));
  border-radius: 14px;
  padding: 12px 13px;
  transition: transform 0.18s var(--ease-out-expo, ease), box-shadow 0.18s ease, border-color 0.18s ease;
}
/* glass-card 兼容：保留自定义背景色 */
.crisis-radar__stat-card.glass-card {
  background: var(--bg-elevated, #fff) !important;
  backdrop-filter: blur(12px) saturate(130%) !important;
  -webkit-backdrop-filter: blur(12px) saturate(130%) !important;
}
.crisis-radar__stat-card:hover {
  border-color: var(--border-hover, rgba(0, 0, 0, 0.15));
  box-shadow: 0 10px 22px rgba(15, 23, 42, 0.055);
}
.crisis-radar__stat-card--wide {
  grid-column: span 1;
}
.crisis-radar__stat-label {
  font-size: var(--text-sm, 11px); font-weight: var(--weight-medium, 500);
  color: var(--text-secondary, #5E6673); margin-bottom: var(--space-2, 8px);
}
.crisis-radar__stat-value {
  font-size: 23px; font-weight: var(--weight-bold, 700);
  color: var(--text-primary); line-height: 1;
  letter-spacing: 0;
}
.crisis-radar__stat-trend {
  font-size: var(--text-xs, 10px); font-weight: var(--weight-semibold, 600);
  margin-top: var(--space-2, 8px);
}
.crisis-radar__stat-sub {
  font-size: var(--text-sm, 11px); color: var(--text-tertiary, #848E9C);
  margin-top: var(--space-1, 4px);
}
.crisis-radar__stat-crisis-title {
  font-size: var(--text-sm, 11px); font-weight: var(--weight-medium, 500);
  color: var(--text-primary); line-height: 1.5;
  margin-bottom: var(--space-1, 4px);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}

/* 趋势颜色 */
.trend-down { color: var(--crisis-red); }
.trend-up { color: var(--crisis-green); }
.trend-volatile { color: var(--crisis-orange); }

/* ═══ 两栏网格 ═══ */
.crisis-radar__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 336px;
  gap: 14px;
  align-items: start;
  flex: 1;
}

/* ═══ 通用区块 ═══ */
.crisis-radar__section {
  background: var(--bg-elevated, #fff);
  border: 1px solid var(--border-subtle, rgba(0, 0, 0, 0.06));
  border-radius: 16px;
  padding: 14px;
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.045);
}
/* glass-card 兼容 section 区块 */
.crisis-radar__section.glass-card {
  background: var(--bg-elevated, #fff) !important;
  backdrop-filter: blur(12px) saturate(130%) !important;
  -webkit-backdrop-filter: blur(12px) saturate(130%) !important;
}
.crisis-radar__section--alert {
  margin-top: var(--space-4, 16px);
}
.crisis-radar__section-head {
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px;
  margin-bottom: var(--space-3, 12px);
}
.crisis-radar__section-title {
  display: flex; align-items: center; gap: var(--space-2, 8px);
  font-size: 16px; font-weight: var(--weight-semibold, 600);
  color: var(--text-primary);
}
.crisis-radar__badge {
  font-size: var(--text-sm, 11px); font-weight: var(--weight-semibold, 600);
  padding: 3px 10px; border-radius: var(--radius-sm, 6px);
}
.crisis-radar__badge--danger {
  background: var(--color-danger-dim);
  color: var(--color-danger);
}

/* ═══ 危机预警卡片 ═══ */
.crisis-radar__crisis-list {
  display: flex; flex-direction: column; gap: var(--space-2, 8px);
  max-height: 590px; overflow-y: auto; padding-right: var(--space-1, 4px);
}
.crisis-radar__crisis-list::-webkit-scrollbar { width: 4px; }
.crisis-radar__crisis-list::-webkit-scrollbar-track { background: transparent; }
.crisis-radar__crisis-list::-webkit-scrollbar-thumb { background: rgba(0, 0, 0, 0.08); border-radius: 2px; }

.crisis-radar__crisis-card {
  position: relative;
  overflow: hidden;
  padding: 11px 12px;
  border-radius: 12px;
  border: 1px solid var(--border-subtle, rgba(0, 0, 0, 0.06));
  background: var(--bg-elevated, #fff);
  cursor: pointer;
  transition:
    transform 0.18s var(--ease-out-expo, ease),
    box-shadow 0.18s ease,
    border-color 0.18s ease,
    background 0.18s ease;
}

.crisis-radar__crisis-card::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 4px;
  background: var(--level-color, var(--brand));
  opacity: 0.72;
}
.crisis-radar__crisis-card:hover {
  border-color: var(--border-hover, rgba(0, 0, 0, 0.15));
  box-shadow: 0 10px 20px rgba(15, 23, 42, 0.065);
  transform: translateY(-1px);
}
.crisis-radar__crisis-card--expanded {
  border-color: var(--level-border, rgba(14, 203, 129, 0.28));
  background:
    linear-gradient(90deg, var(--level-bg, rgba(14, 203, 129, 0.07)), #fff 58%);
  box-shadow: 0 12px 24px rgba(15, 23, 42, 0.065);
}

.crisis-radar__crisis-card--selected {
  box-shadow:
    inset 3px 0 0 var(--level-color, var(--brand)),
    0 12px 24px rgba(15, 23, 42, 0.07);
}

.crisis-radar__crisis-card:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}

.crisis-radar__crisis-head {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: var(--space-2, 8px);
}
.crisis-radar__crisis-level {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--text-xs, 10px); font-weight: var(--weight-semibold, 600);
  padding: 2px 8px; border-radius: var(--radius-sm, 6px);
  border: 1px solid;
}

.crisis-radar__crisis-level-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: currentColor;
}
.crisis-radar__crisis-time {
  font-size: var(--text-xs, 10px); color: var(--text-tertiary, #848E9C);
}
.crisis-radar__crisis-title {
  font-size: var(--text-md, 14px); font-weight: var(--weight-semibold, 600);
  color: var(--text-primary); line-height: 1.4;
  margin-bottom: 7px;
}
.crisis-radar__crisis-metrics {
  display: flex; gap: 12px;
  font-size: var(--text-xs, 10px); color: var(--text-secondary, #5E6673);
  margin-bottom: var(--space-2, 8px);
}
.crisis-radar__crisis-metric { display: inline-flex; align-items: center; gap: 2px; }

.crisis-radar__crisis-platforms {
  display: flex; flex-wrap: wrap; gap: var(--space-1, 4px);
}
.crisis-radar__crisis-platform-tag {
  font-size: var(--text-xs, 10px); padding: 1px 6px;
  border-radius: var(--radius-sm, 6px);
  background: rgba(0, 0, 0, 0.04); color: var(--text-secondary, #5E6673);
}

/* 展开详情 */
.crisis-radar__crisis-detail {
  margin-top: var(--space-3, 12px);
  padding-top: var(--space-3, 12px);
  border-top: 1px solid var(--border-subtle, rgba(0, 0, 0, 0.06));
}

.crisis-detail-enter-active,
.crisis-detail-leave-active {
  transition:
    opacity 0.18s var(--ease-out-expo, ease),
    transform 0.18s var(--ease-out-expo, ease),
    max-height 0.22s var(--ease-out-expo, ease);
  overflow: hidden;
}

.crisis-detail-enter-from,
.crisis-detail-leave-to {
  max-height: 0;
  opacity: 0;
  transform: translateY(-6px);
}

.crisis-detail-enter-to,
.crisis-detail-leave-from {
  max-height: 320px;
  opacity: 1;
  transform: translateY(0);
}
.crisis-radar__crisis-summary {
  font-size: var(--text-sm, 11px); color: var(--text-secondary, #5E6673);
  line-height: var(--leading-relaxed, 1.75);
  margin-bottom: var(--space-3, 12px);
}
.crisis-radar__crisis-detail-row {
  display: flex; gap: var(--space-4, 16px);
  font-size: var(--text-sm, 11px); color: var(--text-secondary, #5E6673);
  margin-bottom: var(--space-2, 8px);
}
.crisis-radar__crisis-detail-label {
  color: var(--text-tertiary, #848E9C); min-width: 60px; flex-shrink: 0;
}
.crisis-radar__crisis-tags {
  display: flex; flex-wrap: wrap; gap: var(--space-1, 4px);
}
.crisis-radar__crisis-risk-tag {
  font-size: 11px; padding: 1px 6px; border-radius: var(--radius-sm, 6px);
  background: var(--color-warning-dim);
  color: var(--color-warning);
  border: 1px solid var(--color-warning-dim);
}
.crisis-radar__crisis-action {
  color: var(--text-primary); font-weight: var(--weight-medium, 500);
}
.crisis-radar__crisis-timeline-btn {
  display: inline-flex; align-items: center; gap: 4px;
  font-size: var(--text-sm, 11px); font-weight: var(--weight-semibold, 600);
  color: var(--brand); background: none; border: none;
  cursor: pointer; padding: var(--space-2, 8px) 0; margin-top: var(--space-1, 4px);
  transition: opacity var(--duration-fast, 0.15s);
}
.crisis-radar__crisis-timeline-btn:hover { opacity: 0.7; }

/* ═══ 媒体监控 ═══ */
.crisis-radar__media-list {
  display: flex; flex-direction: column; gap: 9px;
}
.crisis-radar__media-row {
  padding: 8px 9px;
  border: 1px solid rgba(15, 23, 42, 0.05);
  border-radius: 12px;
  background: rgba(248, 250, 252, 0.72);
}
.crisis-radar__media-head {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: var(--space-1, 4px);
}
.crisis-radar__media-name {
  font-size: var(--text-sm, 11px); font-weight: var(--weight-semibold, 600);
  color: var(--text-primary);
}
.crisis-radar__media-count {
  font-size: var(--text-sm, 11px); font-weight: var(--weight-bold, 700);
  color: var(--text-primary);
}
.crisis-radar__media-bar-wrap {
  height: 6px; border-radius: 3px;
  background: rgba(0, 0, 0, 0.04);
  overflow: hidden;
  margin-bottom: var(--space-1, 4px);
}
.crisis-radar__media-bar {
  height: 100%; border-radius: 3px;
  background: var(--brand);
  transition: width var(--duration-slow, 0.3s) var(--ease-out-expo, cubic-bezier(0.16, 1, 0.3, 1));
}
.crisis-radar__media-bar--rising {
  background: linear-gradient(90deg, var(--brand), var(--crisis-orange));
}
.crisis-radar__media-footer {
  display: flex; align-items: center; justify-content: space-between;
  font-size: 11px; color: var(--text-tertiary, #848E9C);
}
.sentiment-pos { color: var(--crisis-green); margin-right: 6px; }
.sentiment-neg { color: var(--crisis-red); }

/* ═══ 实时预警流 ═══ */
.crisis-radar__live-dot {
  width: 8px; height: 8px; border-radius: 50%;
  background: var(--crisis-red);
  box-shadow: 0 0 8px var(--color-danger-dim);
  animation: dot-pulse 1s ease-in-out infinite;
}

.crisis-radar__live-dot.is-paused {
  background: var(--text-tertiary, #848E9C);
  animation: none;
  box-shadow: none;
}

.crisis-radar__live-tools {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.crisis-radar__live-tools button {
  min-height: 26px;
  padding: 4px 10px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
  color: var(--text-secondary, #5E6673);
  cursor: pointer;
  font-size: 11px;
  font-weight: 700;
  transition: border-color 0.18s ease, color 0.18s ease, transform 0.18s ease;
}

.crisis-radar__live-tools button:hover {
  border-color: rgba(14, 203, 129, 0.28);
  color: #0f766e;
  transform: translateY(-1px);
}
.crisis-radar__alert-list {
  max-height: 220px; overflow-y: auto;
  display: flex; flex-direction: column; gap: var(--space-2, 8px);
  padding-right: var(--space-1, 4px);
}
.crisis-radar__alert-list::-webkit-scrollbar { width: 3px; }
.crisis-radar__alert-list::-webkit-scrollbar-track { background: transparent; }
.crisis-radar__alert-list::-webkit-scrollbar-thumb { background: rgba(0, 0, 0, 0.06); border-radius: 2px; }

.crisis-radar__alert-item {
  display: flex; align-items: flex-start; gap: var(--space-2, 8px);
  padding: var(--space-2, 8px);
  border-radius: var(--radius-md, 8px);
  background: rgba(0, 0, 0, 0.02);
  border: 1px solid rgba(0, 0, 0, 0.04);
  transition: background var(--duration-fast, 0.15s), transform 0.18s var(--ease-out-expo, ease), border-color 0.18s ease;
}

.crisis-radar__alert-item:hover {
  border-color: rgba(14, 203, 129, 0.18);
  transform: translateX(2px);
}
.crisis-radar__alert-item--critical {
  background: var(--color-danger-dim);
  border-color: var(--color-danger-dim);
}
.crisis-radar__alert-level {
  font-size: 11px; font-weight: var(--weight-bold, 700);
  min-width: 24px; flex-shrink: 0; padding-top: 1px;
}
.crisis-radar__alert-body { flex: 1; min-width: 0; }
.crisis-radar__alert-source {
  font-size: 11px; font-weight: var(--weight-semibold, 600);
  color: var(--text-primary);
}
.crisis-radar__alert-msg {
  font-size: 12px; color: var(--text-secondary, #5E6673);
  line-height: 1.4; margin-top: 1px;
}
.crisis-radar__alert-time {
  font-size: 11px; color: var(--text-tertiary, #848E9C);
  flex-shrink: 0; padding-top: 1px;
}

/* ═══ 事件时间线 ═══ */
.crisis-radar__timeline-section {
  margin-top: var(--space-4, 16px);
  background: var(--bg-elevated, #fff);
  border: 1px solid var(--border-subtle, rgba(0, 0, 0, 0.06));
  border-radius: 16px;
  padding: 14px;
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.045);
}
.crisis-radar__timeline-section.glass-card {
  background: var(--bg-elevated, #fff) !important;
  backdrop-filter: blur(12px) saturate(130%) !important;
  -webkit-backdrop-filter: blur(12px) saturate(130%) !important;
}
.crisis-radar__timeline-event-id {
  font-size: var(--text-xs, 10px); font-weight: var(--weight-normal, 400);
  color: var(--text-tertiary, #848E9C); font-family: var(--font-mono, monospace);
}
.crisis-radar__timeline-close {
  width: 28px; height: 28px; border-radius: var(--radius-md, 8px);
  display: flex; align-items: center; justify-content: center;
  color: var(--text-secondary, #5E6673); background: transparent;
  border: 1px solid transparent; cursor: pointer;
  transition: all var(--duration-fast, 0.15s);
}
.crisis-radar__timeline-close:hover {
  background: rgba(0, 0, 0, 0.04); border-color: rgba(0, 0, 0, 0.08);
  color: var(--text-primary);
}

.crisis-radar__timeline {
  display: flex; flex-direction: column; gap: 0;
  position: relative; padding-left: 20px;
}
.crisis-radar__timeline::before {
  content: ''; position: absolute; left: 7px; top: 8px; bottom: 8px;
  width: 2px; background: var(--border-subtle, rgba(0, 0, 0, 0.06));
  border-radius: 1px;
}
.crisis-radar__timeline-node {
  position: relative; padding: var(--space-3, 12px) 0;
  padding-left: var(--space-4, 16px);
}
.crisis-radar__timeline-dot {
  position: absolute; left: -20px; top: 16px;
  width: 12px; height: 12px; border-radius: 50%;
  background: var(--bg-elevated, #fff);
  border: 2px solid var(--border-default, rgba(0, 0, 0, 0.08));
  z-index: 1;
}

.timeline-panel-enter-active,
.timeline-panel-leave-active {
  transition: opacity 0.22s var(--ease-out-expo, ease), transform 0.22s var(--ease-out-expo, ease);
}

.timeline-panel-enter-from,
.timeline-panel-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

.crisis-list-enter-active,
.crisis-list-leave-active {
  transition: opacity 0.2s var(--ease-out-expo, ease), transform 0.2s var(--ease-out-expo, ease);
}

.crisis-list-enter-from,
.crisis-list-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
.crisis-radar__timeline-node--high .crisis-radar__timeline-dot,
.crisis-radar__timeline-node--critical .crisis-radar__timeline-dot {
  border-color: var(--crisis-red);
  box-shadow: 0 0 0 3px var(--color-danger-dim);
}
.crisis-radar__timeline-node--medium .crisis-radar__timeline-dot {
  border-color: var(--crisis-orange);
}
.crisis-radar__timeline-head {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: 2px;
}
.crisis-radar__timeline-label {
  font-size: var(--text-sm, 11px); font-weight: var(--weight-semibold, 600);
  color: var(--text-primary);
}
.crisis-radar__timeline-time {
  font-size: var(--text-xs, 10px); color: var(--text-tertiary, #848E9C);
  font-family: var(--font-mono, monospace);
}
.crisis-radar__timeline-desc {
  font-size: var(--text-sm, 11px); color: var(--text-secondary, #5E6673);
  line-height: var(--leading-normal, 1.5);
}

/* ── 平板端 (768-1023px) ── */
@media (max-width: 1023px) {
  .crisis-radar__grid {
    grid-template-columns: 1fr;
  }
  .crisis-radar__overview {
    grid-template-columns: repeat(2, 1fr);
  }
}

/* ── 移动端 (<768px) ── */
@media (max-width: 767px) {
  .crisis-radar__header {
    flex-direction: column;
    gap: 12px;
    align-items: flex-start;
  }
  .crisis-radar__overview {
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .crisis-radar__grid {
    grid-template-columns: 1fr;
  }
  .crisis-radar__crisis-metrics {
    flex-wrap: wrap;
    gap: 8px;
  }
  .crisis-radar__crisis-list {
    max-height: 400px;
  }
  .crisis-radar__stat-value {
    font-size: 24px;
  }
}
</style>
