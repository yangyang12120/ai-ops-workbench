/**
 * useToast.js
 * 全局 Toast 提示 composable
 *
 * 用法:
 *   const toast = useToast()
 *   toast.success('操作成功')
 *   toast.error('出错了')
 *   toast.info('提示信息')
 *   toast.warning('请注意')
 */
import { ref } from 'vue'

const toasts = ref([])
let nextId = 0

const DEFAULT_DURATION = 3000

function addToast(type, message, options = {}) {
  const id = ++nextId
  const duration = options.duration ?? DEFAULT_DURATION
  const toast = { id, type, message, duration, visible: true, action: options.action || null }
  toasts.value.push(toast)

  if (duration > 0) {
    setTimeout(() => removeToast(id), duration)
  }

  return id
}

function removeToast(id) {
  const idx = toasts.value.findIndex(t => t.id === id)
  if (idx !== -1) {
    toasts.value[idx].visible = false
    // 等动画完成后移除
    setTimeout(() => {
      const i = toasts.value.findIndex(t => t.id === id)
      if (i !== -1) toasts.value.splice(i, 1)
    }, 300)
  }
}

export function useToast() {
  return {
    toasts,
    success: (msg, opts) => addToast('success', msg, opts),
    error: (msg, opts) => addToast('error', msg, opts),
    info: (msg, opts) => addToast('info', msg, opts),
    warning: (msg, opts) => addToast('warning', msg, opts),
    remove: removeToast,
  }
}
