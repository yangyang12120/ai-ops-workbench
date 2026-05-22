<script setup>
/**
 * VirtualScroller.vue
 * Lightweight virtual scrolling — zero dependencies.
 *
 * Usage:
 *   <VirtualScroller :items="list" :item-height="60">
 *     <template #default="{ item, index }">
 *       <div>{{ item.name }}</div>
 *     </template>
 *   </VirtualScroller>
 *
 * For lists < 20 items, falls back to normal rendering (no overhead).
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'

const props = defineProps({
  /** Array of items to render */
  items: { type: Array, required: true },
  /** Estimated row height in px (used for initial calculation) */
  itemHeight: { type: Number, default: 60 },
  /** Extra rows rendered above/below the visible area */
  overscan: { type: Number, default: 5 },
  /** Classes applied to the scrollable container */
  containerClass: { type: String, default: '' },
  /** Inline styles on the container */
  containerStyle: { type: Object, default: () => ({}) },
  /** Classes applied to the transformed content wrapper in virtual mode */
  contentClass: { type: String, default: '' },
  /** Minimum item count before virtual scrolling activates */
  threshold: { type: Number, default: 20 },
})

const scrollRef = ref(null)
const scrollTop = ref(0)
const containerHeight = ref(600)

const useVirtual = computed(() => props.items.length >= props.threshold)

const totalHeight = computed(() => props.items.length * props.itemHeight)

const startIndex = computed(() => {
  if (!useVirtual.value) return 0
  const raw = Math.floor(scrollTop.value / props.itemHeight) - props.overscan
  return Math.max(0, raw)
})

const endIndex = computed(() => {
  if (!useVirtual.value) return props.items.length
  const visible = Math.ceil(containerHeight.value / props.itemHeight)
  const raw = startIndex.value + visible + props.overscan * 2
  return Math.min(props.items.length, raw)
})

const visibleItems = computed(() => {
  const start = startIndex.value
  const end = endIndex.value
  const result = []
  for (let i = start; i < end; i++) {
    result.push({ item: props.items[i], index: i })
  }
  return result
})

const offsetY = computed(() => startIndex.value * props.itemHeight)

let rafId = null

function onScroll() {
  if (rafId) return
  rafId = requestAnimationFrame(() => {
    if (scrollRef.value) {
      scrollTop.value = scrollRef.value.scrollTop
    }
    rafId = null
  })
}

let resizeObserver = null

onMounted(() => {
  if (!scrollRef.value) return
  containerHeight.value = scrollRef.value.clientHeight

  resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      containerHeight.value = entry.contentRect.height
    }
  })
  resizeObserver.observe(scrollRef.value)
})

onUnmounted(() => {
  if (resizeObserver) resizeObserver.disconnect()
  if (rafId) cancelAnimationFrame(rafId)
})

// Reset scroll position when items change dramatically
watch(() => props.items.length, () => {
  if (scrollRef.value) {
    scrollTop.value = scrollRef.value.scrollTop
  }
})
</script>

<template>
  <!-- Virtual mode: spacer + transform offset -->
  <div
    v-if="useVirtual"
    ref="scrollRef"
    :class="containerClass"
    :style="containerStyle"
    @scroll="onScroll"
  >
    <div :style="{ height: totalHeight + 'px', position: 'relative' }">
      <div :class="contentClass" :style="{ transform: `translateY(${offsetY}px)` }">
        <slot
          v-for="{ item, index } in visibleItems"
          :key="item?.id ?? index"
          :item="item"
          :index="index"
        />
      </div>
    </div>
  </div>

  <!-- Fallback: normal rendering for small lists -->
  <div
    v-else
    ref="scrollRef"
    :class="containerClass"
    :style="containerStyle"
  >
    <slot
      v-for="(item, index) in items"
      :key="item?.id ?? index"
      :item="item"
      :index="index"
    />
  </div>
</template>
