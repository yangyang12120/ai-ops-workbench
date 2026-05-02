<script setup>
/**
 * ActivityFeed.vue — Flutter 风格活动流组件
 *
 * 用法:
 *   <ActivityFeed :items="activities" />
 *
 * items: [{ label, detail, time, icon, color }]
 */
defineProps({
  items: { type: Array, default: () => [] },
  maxItems: { type: Number, default: 8 },
})

const colorMap = {
  brand:   { bg: 'var(--brand-dim)', fg: 'var(--brand)' },
  success: { bg: 'var(--color-success-dim)', fg: 'var(--color-success)' },
  info:    { bg: 'var(--color-info-dim)', fg: 'var(--color-info)' },
  danger:  { bg: 'var(--color-danger-dim)', fg: 'var(--color-danger)' },
  warning: { bg: 'var(--color-warning-dim)', fg: 'var(--color-warning)' },
}

function getColor(key) { return colorMap[key] || colorMap.brand }
</script>

<template>
  <div class="activity-feed">
    <div
      v-for="(item, i) in items.slice(0, maxItems)"
      :key="i"
      class="activity-feed__item anim-fade-up"
      :style="{ animationDelay: (i * 0.06) + 's' }"
    >
      <div
        class="activity-feed__dot"
        :style="{ background: getColor(item.color).bg }"
      >
        <svg v-if="item.icon === 'doc'" class="w-3 h-3" :style="{ color: getColor(item.color).fg }" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
        </svg>
        <svg v-else-if="item.icon === 'check'" class="w-3 h-3" :style="{ color: getColor(item.color).fg }" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/>
        </svg>
        <svg v-else-if="item.icon === 'upload'" class="w-3 h-3" :style="{ color: getColor(item.color).fg }" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/>
        </svg>
        <svg v-else-if="item.icon === 'alert'" class="w-3 h-3" :style="{ color: getColor(item.color).fg }" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
        </svg>
        <svg v-else class="w-3 h-3" :style="{ color: getColor(item.color).fg }" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
        </svg>
      </div>
      <div class="activity-feed__content">
        <p class="activity-feed__label">{{ item.label }}</p>
        <p v-if="item.detail" class="activity-feed__detail">{{ item.detail }}</p>
      </div>
      <span v-if="item.time" class="activity-feed__time">{{ item.time }}</span>
    </div>
    <p v-if="!items.length" class="activity-feed__empty">暂无活动记录</p>
  </div>
</template>

<style scoped>
.activity-feed {
  display: flex;
  flex-direction: column;
  gap: 0;
}
.activity-feed__item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-subtle, rgba(0,0,0,0.05));
}
.activity-feed__item:last-child { border-bottom: none; }

.activity-feed__dot {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.activity-feed__content {
  flex: 1;
  min-width: 0;
}
.activity-feed__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  line-height: 1.3;
}
.activity-feed__detail {
  font-size: 12px;
  color: var(--text-tertiary);
  margin-top: 2px;
}
.activity-feed__time {
  font-size: 11px;
  color: var(--text-tertiary);
  flex-shrink: 0;
  margin-top: 2px;
}
.activity-feed__empty {
  text-align: center;
  font-size: 13px;
  color: var(--text-tertiary);
  padding: 24px 0;
}
</style>
