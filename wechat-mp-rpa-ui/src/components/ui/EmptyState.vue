<script setup>
/**
 * EmptyState.vue
 * 空状态组件 — Vue 包装器，复用 style.css 中的 .empty-state CSS
 *
 * 用法：<EmptyState title="暂无数据" description="点击创建第一条记录">
 *         <template #action><button class="btn-primary">创建</button></template>
 *       </EmptyState>
 */
defineProps({
  /** 标题 */
  title: { type: String, required: true },
  /** 描述文字 */
  description: { type: String, default: '' },
  /** 是否紧凑模式 */
  compact: { type: Boolean, default: false },
})
</script>

<template>
  <div class="empty-state" :class="{ 'empty-state--compact': compact }">
    <slot name="icon" />
    <p class="empty-state__title">{{ title }}</p>
    <p v-if="description" class="empty-state__desc">{{ description }}</p>
    <div v-if="$slots.action" class="empty-state__action">
      <slot name="action" />
    </div>
  </div>
</template>

<style scoped>
.empty-state--compact {
  padding: var(--space-6, 24px) var(--space-4, 16px);
}
</style>
