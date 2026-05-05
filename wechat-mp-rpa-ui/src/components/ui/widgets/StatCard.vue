<script setup>
/**
 * StatCard.vue — Flutter 风格动画统计卡片
 *
 * 用法:
 *   <StatCard label="运行中" :value="12" icon="rocket" color="brand" />
 */
import { computed, ref, onMounted, watch } from 'vue'
import { useTiltEffect } from '../../../composables/useTiltEffect.js'

const props = defineProps({
  label: { type: String, required: true },
  value: { type: Number, default: 0 },
  icon: { type: String, default: 'chart' },
  color: { type: String, default: 'brand' }, // brand | success | info | danger | warning
  suffix: { type: String, default: '' },
  animated: { type: Boolean, default: true },
  tilt: { type: Boolean, default: false },
})

const el = ref(null)
const displayValue = ref(0)
let animFrame = null
const tiltEffect = useTiltEffect(el, { max: 4, lift: 8, glare: 0.18 })

function animateTo(target) {
  if (!props.animated) { displayValue.value = target; return }
  const start = displayValue.value
  const diff = target - start
  if (diff === 0) return
  const duration = 600
  const startTime = performance.now()
  function step(now) {
    const elapsed = now - startTime
    const t = Math.min(elapsed / duration, 1)
    // ease-out cubic
    const ease = 1 - Math.pow(1 - t, 3)
    displayValue.value = Math.round(start + diff * ease)
    if (t < 1) animFrame = requestAnimationFrame(step)
  }
  if (animFrame) cancelAnimationFrame(animFrame)
  animFrame = requestAnimationFrame(step)
}

onMounted(() => {
  animateTo(props.value)
  if (props.tilt) tiltEffect.mount()
})
watch(() => props.value, (v) => animateTo(v))

const colorMap = {
  brand:   { bg: 'var(--brand-dim)', fg: 'var(--brand)', glow: 'var(--brand-glow)' },
  success: { bg: 'var(--color-success-dim)', fg: 'var(--color-success)', glow: 'rgba(13,148,136,0.3)' },
  info:    { bg: 'var(--color-info-dim)', fg: 'var(--color-info)', glow: 'rgba(37,99,235,0.3)' },
  danger:  { bg: 'var(--color-danger-dim)', fg: 'var(--color-danger)', glow: 'rgba(220,38,38,0.3)' },
  warning: { bg: 'var(--color-warning-dim)', fg: 'var(--color-warning)', glow: 'rgba(217,119,6,0.3)' },
}
const c = computed(() => colorMap[props.color] || colorMap.brand)
</script>

<template>
  <div
    ref="el"
    class="stat-card glass-card hover-lift"
    :class="{ 'tilt-card': props.tilt }"
    :style="{ '--sc-bg': c.bg, '--sc-fg': c.fg, '--sc-glow': c.glow }"
  >
    <div class="stat-card__icon-wrap">
      <!-- Rocket -->
      <svg v-if="icon === 'rocket'" class="stat-card__icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15.59 14.37a6 6 0 01-5.84 7.38v-4.8m5.84-2.58a14.98 14.98 0 006.16-12.12A14.98 14.98 0 009.631 8.41m5.96 5.96a14.926 14.926 0 01-5.841 2.58m-.119-8.54a6 6 0 00-7.381 5.84h4.8m2.581-5.84a14.927 14.927 0 00-2.58 5.841m2.699 2.7c-.103.021-.207.041-.311.06a15.09 15.09 0 01-2.448-2.448 14.9 14.9 0 01.06-.312m-2.24 2.39a4.493 4.493 0 00-1.757 4.306 4.493 4.493 0 004.306-1.758M16.5 9a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z"/>
      </svg>
      <!-- Chart -->
      <svg v-else-if="icon === 'chart'" class="stat-card__icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z"/>
      </svg>
      <!-- Clock -->
      <svg v-else-if="icon === 'clock'" class="stat-card__icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"/>
      </svg>
      <!-- Document -->
      <svg v-else-if="icon === 'doc'" class="stat-card__icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/>
      </svg>
      <!-- Fallback -->
      <svg v-else class="stat-card__icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941"/>
      </svg>
    </div>
    <div class="stat-card__body">
      <p class="stat-card__label">{{ label }}</p>
      <p class="stat-card__value">{{ displayValue }}{{ suffix }}</p>
    </div>
  </div>
</template>

<style scoped>
.stat-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  border-radius: 16px;
  transition: transform 0.25s var(--ease-spring, cubic-bezier(0.34,1.56,0.64,1)), box-shadow 0.25s ease;
}
.stat-card:hover { transform: translateY(-3px); }

.stat-card__icon-wrap {
  width: 44px;
  height: 44px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--sc-bg);
  flex-shrink: 0;
}
.stat-card__icon {
  width: 22px;
  height: 22px;
  color: var(--sc-fg);
}
.stat-card__label {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
  margin-bottom: 2px;
}
.stat-card__value {
  font-size: 22px;
  font-weight: 800;
  color: var(--text-primary);
  letter-spacing: -0.5px;
  line-height: 1.1;
}
</style>
