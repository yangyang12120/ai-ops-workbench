<script setup>
/**
 * ToastContainer.vue
 * 全局 Toast 提示容器
 *
 * 挂载在 App.vue 中，自动消费 useToast 的 toasts 队列
 */
import { useToast } from '../composables/useToast.js'

const { toasts, remove } = useToast()

const typeConfig = {
  success: {
    icon: 'M5 13l4 4L19 7',
    color: 'var(--color-success, #0ECB81)',
    bg: 'rgba(14, 203, 129, 0.12)',
    border: 'rgba(14, 203, 129, 0.25)',
  },
  error: {
    icon: 'M6 18L18 6M6 6l12 12',
    color: 'var(--color-error, #F6465D)',
    bg: 'rgba(246, 70, 93, 0.12)',
    border: 'rgba(246, 70, 93, 0.25)',
  },
  info: {
    icon: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
    color: 'var(--color-info, #1E90FF)',
    bg: 'rgba(30, 144, 255, 0.12)',
    border: 'rgba(30, 144, 255, 0.25)',
  },
  warning: {
    icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
    color: 'var(--color-warning, #F0B90B)',
    bg: 'rgba(240, 185, 11, 0.12)',
    border: 'rgba(240, 185, 11, 0.25)',
  },
}

function getConfig(type) {
  return typeConfig[type] || typeConfig.info
}
</script>

<template>
  <Teleport to="body">
    <div class="toast-container">
      <TransitionGroup name="toast-item">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          class="toast-item"
          :style="{
            '--toast-color': getConfig(toast.type).color,
            '--toast-bg': getConfig(toast.type).bg,
            '--toast-border': getConfig(toast.type).border,
          }"
          @click="remove(toast.id)"
        >
          <svg class="toast-icon" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" :d="getConfig(toast.type).icon" />
          </svg>
          <span class="toast-message">{{ toast.message }}</span>
          <button class="toast-close" @click.stop="remove(toast.id)">
            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-container {
  position: fixed;
  top: 80px;
  right: 24px;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
  max-width: 380px;
}

.toast-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-radius: 12px;
  background: var(--toast-bg);
  border: 1px solid var(--toast-border);
  backdrop-filter: blur(16px);
  color: var(--toast-color);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  pointer-events: auto;
  transition: all 0.2s ease;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
}

.toast-item:hover {
  transform: translateX(-2px);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.2);
}

.toast-icon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}

.toast-message {
  flex: 1;
  min-width: 0;
  color: var(--text-primary, #e2e8f0);
}

.toast-close {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--text-tertiary, #64748b);
  cursor: pointer;
  transition: all 0.15s;
}

.toast-close:hover {
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary, #e2e8f0);
}

/* 动画 */
.toast-item-enter-active {
  transition: all 0.3s cubic-bezier(0.21, 1.02, 0.73, 1);
}
.toast-item-leave-active {
  transition: all 0.2s ease-in;
}
.toast-item-enter-from {
  opacity: 0;
  transform: translateX(40px);
}
.toast-item-leave-to {
  opacity: 0;
  transform: translateX(40px);
}
.toast-item-move {
  transition: transform 0.3s ease;
}

/* 移动端 */
@media (max-width: 767px) {
  .toast-container {
    top: auto;
    bottom: 24px;
    right: 12px;
    left: 12px;
    max-width: 100%;
  }

  .toast-item {
    padding: 10px 14px;
    font-size: 13px;
  }
}
</style>
