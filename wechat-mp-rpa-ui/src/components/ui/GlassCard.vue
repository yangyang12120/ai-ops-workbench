<template>
  <div
    ref="el"
    class="glass-card reveal hover-lift state-layer tonal-elevation"
    :class="[sizeClass, accentClass, paddingClass, { visible: shown, 'tilt-card': tiltEnabled }]"
  >
    <slot />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useTiltEffect } from '../../composables/useTiltEffect.js'

const props = defineProps({
  size: { type: String, default: null },
  accent: { type: String, default: null },
  accentColor: { type: String, default: null },
  hoverLift: { type: Boolean, default: true },
  padding: { type: [String, Number], default: 6 },
  tilt: { type: Boolean, default: false },
})

const el = ref(null)
const shown = ref(false)
const tiltEnabled = computed(() => props.tilt && props.hoverLift)
const tilt = useTiltEffect(el)

const sizeClass = computed(() => {
  if (props.size === 'small') return 'bento-small'
  if (props.size === 'medium') return 'bento-medium'
  if (props.size === 'large') return 'bento-large'
  return ''
})

const accentClass = computed(() => {
  const classes = []
  if (props.accent === 'top') classes.push('card-accent-top')
  else if (props.accent === 'left') classes.push('card-accent-left')
  if (props.accentColor) classes.push(`card-accent-${props.accentColor}`)
  if (!props.hoverLift) classes.push('!transform-none')
  return classes.join(' ')
})

const paddingClass = computed(() => {
  const p = String(props.padding)
  return ['3', '4', '5', '6', '8'].includes(p) ? `p-${p}` : 'p-6'
})

onMounted(() => {
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting) {
        shown.value = true
        observer.disconnect()
      }
    },
    { threshold: 0.06 },
  )
  if (el.value) observer.observe(el.value)
  if (tiltEnabled.value) tilt.mount()
})
</script>
