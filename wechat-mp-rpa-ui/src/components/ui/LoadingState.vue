<script setup>
/**
 * LoadingState.vue
 * 统一加载状态 — 包装 SkeletonLoader，支持 overlay 模式
 *
 * 用法：<LoadingState variant="card" :count="3" />
 *       <LoadingState overlay />
 */
import SkeletonLoader from './SkeletonLoader.vue'

defineProps({
  /** 骨架屏变体（透传给 SkeletonLoader） */
  variant: { type: String, default: 'card' },
  /** 骨架屏数量 */
  count: { type: Number, default: 1 },
  /** 骨架屏行数 */
  rows: { type: Number, default: 3 },
  /** 是否覆盖模式（半透明遮罩） */
  overlay: { type: Boolean, default: false },
})
</script>

<template>
  <div class="loading-state" :class="{ 'loading-state--overlay': overlay }">
    <slot name="skeleton">
      <SkeletonLoader :variant="variant" :count="count" :rows="rows" />
    </slot>
  </div>
</template>

<style scoped>
.loading-state {
  width: 100%;
}

.loading-state--overlay {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(4px);
  border-radius: inherit;
}
body.scene-operation .loading-state--overlay {
  background: rgba(255, 255, 255, 0.7);
}
</style>
