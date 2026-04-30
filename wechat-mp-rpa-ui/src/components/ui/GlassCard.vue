<template>
  <div
    class="glass-card reveal hover-lift state-layer tonal-elevation"
    :class="[sizeClass, accentClass, paddingClass, { visible: shown }]"
    ref="el"
  >
    <slot />
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue'

const props = defineProps({
  /** Bento 尺寸: 'small' | 'medium' | 'large' */
  size: { type: String, default: null },
  /** Accent 边条位置: 'top' | 'left' | null */
  accent: { type: String, default: null },
  /** Accent 颜色: 'brand' | 'success' | 'info' | 'danger' | 'warning' | null */
  accentColor: { type: String, default: null },
  /** 是否启用 hover-lift (默认启用) */
  hoverLift: { type: Boolean, default: true },
  /** 内边距: 3 | 4 | 5 | 6 | 8 (对应 Tailwind spacing token) */
  padding: { type: [String, Number], default: 6 },
})

const el = ref(null)
const shown = ref(false)

const sizeClass = computed(() => {
  if (props.size === 'small')  return 'bento-small'
  if (props.size === 'medium') return 'bento-medium'
  if (props.size === 'large')  return 'bento-large'
  return ''
})

const accentClass = computed(() => {
  const classes = []
  if (props.accent === 'top')       classes.push('card-accent-top')
  else if (props.accent === 'left') classes.push('card-accent-left')
  if (props.accentColor)            classes.push(`card-accent-${props.accentColor}`)
  if (!props.hoverLift)             classes.push('!transform-none')
  return classes.join(' ')
})

/** 映射 padding prop 到 Tailwind 类 */
const paddingClass = computed(() => {
  const p = String(props.padding)
  const valid = ['3', '4', '5', '6', '8']
  if (valid.includes(p)) return `p-${p}`
  return 'p-6'
})

onMounted(() => {
  const observer = new IntersectionObserver(
    ([entry]) => { if (entry.isIntersecting) { shown.value = true; observer.disconnect() } },
    { threshold: 0.06 }
  )
  if (el.value) observer.observe(el.value)
})
</script>
