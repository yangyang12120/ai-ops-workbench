<script setup>
/**
 * ActionIcon.vue
 * 大厂风格图标按钮，hover 显示 tooltip 气泡
 */
const props = defineProps({
  /** tooltip 提示文字 */
  tip: { type: String, default: '' },
  /** 尺寸 sm | md */
  size: { type: String, default: 'md' },
  /** 按钮变体 default | danger */
  variant: { type: String, default: 'default' },
  /** 是否禁用 */
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['click'])
</script>

<template>
  <div class="action-icon-wrap" :data-tip="tip">
    <button
      class="action-icon state-layer"
      :class="[
        `action-icon--${size}`,
        `action-icon--${variant}`,
        { 'action-icon--disabled': disabled },
      ]"
      :disabled="disabled"
      @click="emit('click', $event)"
    >
      <slot />
    </button>
    <!-- Tooltip -->
    <span v-if="tip" class="action-icon__tip">{{ tip }}</span>
  </div>
</template>

<style scoped>
.action-icon-wrap {
  position: relative;
  display: inline-flex;
}
.action-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.03);
  color: #94a3b8;
  cursor: pointer;
  transition: all 0.2s ease;
}
.action-icon:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.07);
  border-color: rgba(255, 255, 255, 0.15);
  color: #e2e8f0;
  box-shadow: 0 0 20px rgba(240, 185, 11, 0.15);
  transform: translateY(-1px);
}
.action-icon--sm { width: 30px; height: 30px; }
.action-icon--sm svg, .action-icon--sm :deep(svg) { width: 14px; height: 14px; }
.action-icon--md { width: 36px; height: 36px; }
.action-icon--md svg, .action-icon--md :deep(svg) { width: 16px; height: 16px; }

.action-icon--danger:hover:not(:disabled) {
  background: rgba(244, 63, 94, 0.08);
  border-color: rgba(244, 63, 94, 0.2);
  color: #fb7185;
  box-shadow: 0 0 20px rgba(244, 63, 94, 0.15);
}

.action-icon--disabled {
  opacity: 0.3;
  cursor: not-allowed;
  pointer-events: none;
}

/* ── Tooltip 气泡 ── */
.action-icon__tip {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%) scale(0.92);
  padding: 4px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  color: #e2e8f0;
  background: rgba(30, 30, 45, 0.95);
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(12px);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s ease, transform 0.15s ease;
}
.action-icon-wrap:hover .action-icon__tip {
  opacity: 1;
  transform: translateX(-50%) scale(1);
}
</style>
