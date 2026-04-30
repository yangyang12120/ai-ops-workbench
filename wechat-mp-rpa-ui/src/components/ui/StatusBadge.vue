<template>
  <div class="glass-inset flex items-start gap-3 p-3 rounded-xl"
       :class="{
         'glass-inset--brand': status === 'running',
         'glass-inset--success': status === 'ok',
         'glass-inset--danger': status === 'error',
       }">
    <span
      class="mt-1 w-2 h-2 rounded-full flex-shrink-0"
      :class="dotClass"
    />
    <div class="min-w-0 flex-1">
      <p class="text-xs font-medium leading-none mb-1 text-secondary">{{ label }}</p>
      <p class="text-sm font-bold text-primary leading-tight truncate">{{ value || '-' }}</p>
      <p v-if="sub" class="text-xs mt-0.5 truncate text-tertiary">{{ sub }}</p>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  label: String,
  value: String,
  sub: String,
  status: { type: String, default: 'idle' }, // idle | running | error | ok
})

const dotClass = computed(() => ({
  'bg-emerald-400 animate-pulse': props.status === 'running',
  'bg-emerald-400': props.status === 'ok',
  'bg-rose-400': props.status === 'error',
  'bg-slate-600': props.status === 'idle',
}))
</script>

<style scoped>
.text-primary { color: var(--text-primary); }
.text-secondary { color: var(--text-secondary); }
.text-tertiary { color: var(--text-tertiary); }
</style>
