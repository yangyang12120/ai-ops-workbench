<template>
  <div
    class="glass-card p-6 reveal"
    :class="[sizeClass, { visible: shown }]"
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
})

const el = ref(null)
const shown = ref(false)

const sizeClass = computed(() => {
  if (props.size === 'small')  return 'bento-small'
  if (props.size === 'medium') return 'bento-medium'
  if (props.size === 'large')  return 'bento-large'
  return ''
})

onMounted(() => {
  const observer = new IntersectionObserver(
    ([entry]) => { if (entry.isIntersecting) { shown.value = true; observer.disconnect() } },
    { threshold: 0.06 }
  )
  if (el.value) observer.observe(el.value)
})
</script>
