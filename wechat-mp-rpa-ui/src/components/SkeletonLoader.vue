<script setup>
/**
 * SkeletonLoader.vue
 * 骨架屏加载占位组件
 *
 * Props:
 *   variant: 'card' | 'text' | 'avatar' | 'row' | 'grid'
 *   count:   重复数量（默认 1）
 *   rows:    文本行数（variant='text' 时，默认 3）
 */
const props = defineProps({
  variant: { type: String, default: 'card' },
  count: { type: Number, default: 1 },
  rows: { type: Number, default: 3 },
})
</script>

<template>
  <div class="skeleton-wrapper">
    <template v-for="i in count" :key="i">
      <!-- 卡片骨架 -->
      <div v-if="variant === 'card'" class="skeleton-card">
        <div class="skeleton-bar skeleton-shimmer" style="width: 40%; height: 12px; border-radius: 6px;" />
        <div class="skeleton-bar skeleton-shimmer" style="width: 70%; height: 16px; border-radius: 8px; margin-top: 12px;" />
        <div class="skeleton-bar skeleton-shimmer" style="width: 90%; height: 12px; border-radius: 6px; margin-top: 8px;" />
        <div class="skeleton-bar skeleton-shimmer" style="width: 60%; height: 12px; border-radius: 6px; margin-top: 6px;" />
      </div>

      <!-- 文本骨架 -->
      <div v-else-if="variant === 'text'" class="skeleton-text">
        <div v-for="r in rows" :key="r" class="skeleton-bar skeleton-shimmer"
          :style="{ width: r === rows ? '50%' : '100%', height: '12px', borderRadius: '6px', marginTop: r > 1 ? '8px' : '0' }" />
      </div>

      <!-- 头像骨架 -->
      <div v-else-if="variant === 'avatar'" class="skeleton-avatar">
        <div class="skeleton-circle skeleton-shimmer" style="width: 40px; height: 40px;" />
        <div style="flex: 1; display: flex; flex-direction: column; gap: 6px;">
          <div class="skeleton-bar skeleton-shimmer" style="width: 50%; height: 12px; border-radius: 6px;" />
          <div class="skeleton-bar skeleton-shimmer" style="width: 30%; height: 10px; border-radius: 5px;" />
        </div>
      </div>

      <!-- 行骨架 -->
      <div v-else-if="variant === 'row'" class="skeleton-row">
        <div class="skeleton-bar skeleton-shimmer" style="width: 100%; height: 40px; border-radius: 10px;" />
      </div>

      <!-- 网格骨架 -->
      <div v-else-if="variant === 'grid'" class="skeleton-grid-item">
        <div class="skeleton-square skeleton-shimmer" />
        <div class="skeleton-bar skeleton-shimmer" style="width: 70%; height: 10px; border-radius: 5px; margin-top: 8px;" />
      </div>
    </template>
  </div>
</template>

<style scoped>
.skeleton-wrapper {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* 骨架条 */
.skeleton-bar {
  background: var(--skeleton-bg, rgba(255, 255, 255, 0.06));
  position: relative;
  overflow: hidden;
}

/* 圆形骨架 */
.skeleton-circle {
  background: var(--skeleton-bg, rgba(255, 255, 255, 0.06));
  border-radius: 50%;
  flex-shrink: 0;
  position: relative;
  overflow: hidden;
}

/* 方形骨架 */
.skeleton-square {
  background: var(--skeleton-bg, rgba(255, 255, 255, 0.06));
  border-radius: 12px;
  aspect-ratio: 1;
  position: relative;
  overflow: hidden;
}

/* 闪光动画 */
.skeleton-shimmer::after {
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(255, 255, 255, 0.05) 50%,
    transparent 100%
  );
  animation: shimmer 1.8s ease-in-out infinite;
}

@keyframes shimmer {
  0% { left: -100%; }
  100% { left: 100%; }
}

/* 卡片骨架 */
.skeleton-card {
  padding: 20px;
  border-radius: 16px;
  background: var(--skeleton-card-bg, rgba(255, 255, 255, 0.03));
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
}

/* 文本骨架 */
.skeleton-text {
  padding: 4px 0;
}

/* 头像骨架 */
.skeleton-avatar {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* 行骨架 */
.skeleton-row {
  padding: 4px 0;
}

/* 网格项骨架 */
.skeleton-grid-item {
  padding: 12px;
  border-radius: 12px;
  background: var(--skeleton-card-bg, rgba(255, 255, 255, 0.03));
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
}

/* 亮色模式覆写 */
body.scene-operation .skeleton-bar,
body.scene-operation .skeleton-circle,
body.scene-operation .skeleton-square {
  --skeleton-bg: rgba(0, 0, 0, 0.06);
}
body.scene-operation .skeleton-card,
body.scene-operation .skeleton-grid-item {
  --skeleton-card-bg: rgba(0, 0, 0, 0.03);
}
body.scene-operation .skeleton-shimmer::after {
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(0, 0, 0, 0.03) 50%,
    transparent 100%
  );
}
</style>
