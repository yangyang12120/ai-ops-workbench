<script setup>
/**
 * AppModal.vue
 * MD3 风格模态对话框 — 容器变换入场动画
 *
 * 用法：<AppModal v-model="show" title="确认删除" size="sm">
 *         <p>确定要删除吗？</p>
 *         <template #footer>
 *           <button @click="show = false">取消</button>
 *         </template>
 *       </AppModal>
 */
import { watch, onMounted, onUnmounted } from 'vue'

const props = defineProps({
  /** 是否显示 */
  modelValue: { type: Boolean, default: false },
  /** 标题 */
  title: { type: String, default: '' },
  /** 尺寸 sm | md | lg */
  size: { type: String, default: 'md', validator: v => ['sm', 'md', 'lg'].includes(v) },
  /** 点击遮罩关闭 */
  closeOnBackdrop: { type: Boolean, default: true },
})

const emit = defineEmits(['update:modelValue'])

function close() {
  emit('update:modelValue', false)
}

function onBackdropClick() {
  if (props.closeOnBackdrop) close()
}

function onKeydown(e) {
  if (e.key === 'Escape' && props.modelValue) close()
}

watch(() => props.modelValue, (open) => {
  if (open) {
    document.body.style.overflow = 'hidden'
  } else {
    document.body.style.overflow = ''
  }
})

onMounted(() => document.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <Transition name="modal-backdrop">
      <div v-if="modelValue" class="modal-backdrop" @click="onBackdropClick" />
    </Transition>
    <Transition name="modal-container">
      <div v-if="modelValue" class="modal-container">
        <div class="modal-surface" :class="[`modal-surface--${size}`]">
          <header v-if="title || $slots.header" class="modal-header">
            <slot name="header">
              <h2 class="modal-title">{{ title }}</h2>
            </slot>
            <button class="modal-close state-layer" @click="close" aria-label="关闭">
              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>
          </header>
          <div class="modal-body">
            <slot />
          </div>
          <footer v-if="$slots.footer" class="modal-footer">
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* 遮罩 */
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 500;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(4px);
}
body.scene-operation .modal-backdrop {
  background: rgba(0, 0, 0, 0.3);
}

/* 容器 */
.modal-container {
  position: fixed;
  inset: 0;
  z-index: 501;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4, 16px);
  pointer-events: none;
}

/* 内容面板 */
.modal-surface {
  position: relative;
  width: 100%;
  pointer-events: auto;
  background: var(--bg-panel, #0f0f19);
  backdrop-filter: blur(24px) saturate(160%);
  border: 1px solid var(--border-default, rgba(255,255,255,0.08));
  border-radius: var(--radius-2xl, 16px);
  box-shadow: var(--elevation-5);
  overflow: hidden;
}
body.scene-operation .modal-surface {
  background: #fff;
  border-color: rgba(0, 0, 0, 0.1);
}

.modal-surface--sm { max-width: 400px; }
.modal-surface--md { max-width: 560px; }
.modal-surface--lg { max-width: 720px; }

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-5, 20px) var(--space-6, 24px);
  border-bottom: 1px solid var(--border-subtle, rgba(255,255,255,0.06));
}

.modal-title {
  font-size: var(--text-lg, 16px);
  font-weight: var(--weight-semibold, 600);
  color: var(--text-primary);
  margin: 0;
}

.modal-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-md, 8px);
  border: none;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  flex-shrink: 0;
}

.modal-body {
  padding: var(--space-5, 20px) var(--space-6, 24px);
  color: var(--text-secondary);
  font-size: var(--text-md, 14px);
  line-height: var(--leading-relaxed, 1.75);
  max-height: 60vh;
  overflow-y: auto;
}

.modal-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-3, 12px);
  padding: var(--space-4, 16px) var(--space-6, 24px);
  border-top: 1px solid var(--border-subtle, rgba(255,255,255,0.06));
}

/* ── 遮罩过渡 ── */
.modal-backdrop-enter-active {
  transition: opacity var(--duration-emphasis-dec, 0.3s) var(--ease-standard-dec);
}
.modal-backdrop-leave-active {
  transition: opacity var(--duration-emphasis-dec, 0.2s) var(--ease-standard-acc);
}
.modal-backdrop-enter-from,
.modal-backdrop-leave-to { opacity: 0; }

/* ── 容器变换过渡 ── */
.modal-container-enter-active {
  transition: opacity var(--duration-emphasis, 0.5s) var(--ease-emphasis-dec),
              transform var(--duration-emphasis, 0.5s) var(--ease-emphasis-dec);
}
.modal-container-leave-active {
  transition: opacity var(--duration-emphasis-dec, 0.2s) var(--ease-emphasis-acc),
              transform var(--duration-emphasis-dec, 0.2s) var(--ease-emphasis-acc);
}
.modal-container-enter-from {
  opacity: 0;
  transform: scale(0.85);
}
.modal-container-leave-to {
  opacity: 0;
  transform: scale(0.95);
}

/* 移动端适配 */
@media (max-width: 767px) {
  .modal-container {
    align-items: flex-end;
    padding: 0;
  }
  .modal-surface {
    max-width: 100% !important;
    border-radius: var(--radius-2xl, 16px) var(--radius-2xl, 16px) 0 0;
    max-height: 90vh;
  }
  .modal-container-enter-from {
    transform: translateY(100%);
  }
  .modal-container-leave-to {
    transform: translateY(100%);
  }
}
</style>
