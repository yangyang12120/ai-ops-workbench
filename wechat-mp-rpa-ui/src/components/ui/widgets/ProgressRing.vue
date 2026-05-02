<script setup>
/**
 * ProgressRing.vue — Flutter 风格环形进度条
 *
 * 用法:
 *   <ProgressRing :value="72" color="success" :size="64" label="完成率" />
 */
import { computed, ref, onMounted, watch } from 'vue'

const props = defineProps({
  value: { type: Number, default: 0 },        // 0-100
  color: { type: String, default: 'brand' },
  size: { type: Number, default: 64 },
  strokeWidth: { type: Number, default: 6 },
  label: { type: String, default: '' },
  showValue: { type: Boolean, default: true },
})

const displayValue = ref(0)
let animFrame = null

function animateTo(target) {
  const start = displayValue.value
  const diff = target - start
  if (diff === 0) return
  const duration = 800
  const startTime = performance.now()
  function step(now) {
    const elapsed = now - startTime
    const t = Math.min(elapsed / duration, 1)
    const ease = 1 - Math.pow(1 - t, 3)
    displayValue.value = Math.round(start + diff * ease)
    if (t < 1) animFrame = requestAnimationFrame(step)
  }
  if (animFrame) cancelAnimationFrame(animFrame)
  animFrame = requestAnimationFrame(step)
}

onMounted(() => animateTo(props.value))
watch(() => props.value, (v) => animateTo(v))

const radius = computed(() => (props.size - props.strokeWidth) / 2)
const circumference = computed(() => 2 * Math.PI * radius.value)
const offset = computed(() => circumference.value - (displayValue.value / 100) * circumference.value)

const colorMap = {
  brand:   'var(--brand)',
  success: 'var(--color-success)',
  info:    'var(--color-info)',
  danger:  'var(--color-danger)',
  warning: 'var(--color-warning)',
}
const strokeColor = computed(() => colorMap[props.color] || colorMap.brand)
</script>

<template>
  <div class="progress-ring-wrap" :style="{ width: size + 'px', height: size + 'px' }">
    <svg :width="size" :height="size" class="progress-ring-svg">
      <!-- 背景圆环 -->
      <circle
        :cx="size / 2"
        :cy="size / 2"
        :r="radius"
        fill="none"
        :stroke-width="strokeWidth"
        class="progress-ring-bg"
      />
      <!-- 进度圆环 -->
      <circle
        :cx="size / 2"
        :cy="size / 2"
        :r="radius"
        fill="none"
        :stroke="strokeColor"
        :stroke-width="strokeWidth"
        stroke-linecap="round"
        :stroke-dasharray="circumference"
        :stroke-dashoffset="offset"
        class="progress-ring-bar"
        :transform="`rotate(-90 ${size/2} ${size/2})`"
      />
    </svg>
    <div v-if="showValue || label" class="progress-ring-center">
      <p v-if="showValue" class="progress-ring-value">{{ displayValue }}%</p>
      <p v-if="label" class="progress-ring-label">{{ label }}</p>
    </div>
  </div>
</template>

<style scoped>
.progress-ring-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.progress-ring-svg { display: block; }
.progress-ring-bg {
  stroke: var(--border-subtle, rgba(0,0,0,0.06));
}
.progress-ring-bar {
  transition: stroke-dashoffset 0.8s var(--ease-emphasis, cubic-bezier(0.2, 0, 0, 1));
}
.progress-ring-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.progress-ring-value {
  font-size: 13px;
  font-weight: 800;
  color: var(--text-primary);
  line-height: 1;
}
.progress-ring-label {
  font-size: 9px;
  color: var(--text-tertiary);
  margin-top: 2px;
}
</style>
