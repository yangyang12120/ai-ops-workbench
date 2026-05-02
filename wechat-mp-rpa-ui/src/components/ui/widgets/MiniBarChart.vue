<script setup>
/**
 * MiniBarChart.vue — Flutter 风格迷你柱状图
 *
 * 用法:
 *   <MiniBarChart :data="[12, 8, 15, 20, 6, 18, 10]" color="brand" />
 */
import { computed } from 'vue'

const props = defineProps({
  data: { type: Array, default: () => [] },
  color: { type: String, default: 'brand' },
  height: { type: Number, default: 48 },
  barRadius: { type: Number, default: 3 },
  gap: { type: Number, default: 3 },
  labels: { type: Array, default: () => [] },
})

const maxVal = computed(() => Math.max(...props.data, 1))

const colorMap = {
  brand:   { bar: 'var(--brand)', bg: 'var(--brand-dim)' },
  success: { bar: 'var(--color-success)', bg: 'var(--color-success-dim)' },
  info:    { bar: 'var(--color-info)', bg: 'var(--color-info-dim)' },
  danger:  { bar: 'var(--color-danger)', bg: 'var(--color-danger-dim)' },
  warning: { bar: 'var(--color-warning)', bg: 'var(--color-warning-dim)' },
}

const c = computed(() => colorMap[props.color] || colorMap.brand)
</script>

<template>
  <div class="mini-bar-chart" :style="{ height: height + 'px' }">
    <div
      v-for="(val, i) in data"
      :key="i"
      class="mini-bar-chart__bar"
      :style="{
        height: ((val / maxVal) * 100) + '%',
        background: i === data.length - 1 ? c.bar : c.bg,
        borderRadius: barRadius + 'px',
        marginRight: i < data.length - 1 ? gap + 'px' : '0',
      }"
    >
      <span v-if="labels[i]" class="mini-bar-chart__label">{{ labels[i] }}</span>
    </div>
  </div>
</template>

<style scoped>
.mini-bar-chart {
  display: flex;
  align-items: flex-end;
  width: 100%;
}
.mini-bar-chart__bar {
  flex: 1;
  min-width: 4px;
  position: relative;
  transition: height 0.6s var(--ease-emphasis, cubic-bezier(0.2, 0, 0, 1));
  animation: bar-grow 0.7s var(--ease-emphasis, cubic-bezier(0.2, 0, 0, 1)) forwards;
  transform-origin: bottom;
}
@keyframes bar-grow {
  from { transform: scaleY(0); }
  to   { transform: scaleY(1); }
}
.mini-bar-chart__bar:nth-child(1) { animation-delay: 0s; }
.mini-bar-chart__bar:nth-child(2) { animation-delay: 0.04s; }
.mini-bar-chart__bar:nth-child(3) { animation-delay: 0.08s; }
.mini-bar-chart__bar:nth-child(4) { animation-delay: 0.12s; }
.mini-bar-chart__bar:nth-child(5) { animation-delay: 0.16s; }
.mini-bar-chart__bar:nth-child(6) { animation-delay: 0.20s; }
.mini-bar-chart__bar:nth-child(7) { animation-delay: 0.24s; }
.mini-bar-chart__bar:nth-child(8) { animation-delay: 0.28s; }
.mini-bar-chart__bar:nth-child(9) { animation-delay: 0.32s; }
.mini-bar-chart__bar:nth-child(10) { animation-delay: 0.36s; }

.mini-bar-chart__label {
  position: absolute;
  bottom: -16px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 9px;
  color: var(--text-tertiary);
  white-space: nowrap;
}
</style>
