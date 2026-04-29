/**
 * useCountUp.js
 * 数字滚动动画 composable — 基于 rAF + ease-out-expo 曲线
 *
 * 用法：
 *   const { displayValue, start } = useCountUp(targetValue, { duration: 800 })
 *   // 模板中：{{ displayValue }}
 *   // 需要触发时调用 start()
 */

import { ref, watch, onUnmounted } from 'vue'

/**
 * 检测用户是否偏好减少动画
 */
function prefersReducedMotion() {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * ease-out-expo 缓动函数
 * @param {number} t - 0~1 进度
 */
function easeOutExpo(t) {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t)
}

/**
 * @param {import('vue').Ref<number>|number} target - 目标数值（响应式或静态）
 * @param {object} options
 * @param {number} [options.duration=800] - 动画时长(ms)
 * @param {number} [options.decimals=0]   - 小数位数
 * @param {string} [options.prefix='']    - 前缀（如 ¥）
 * @param {string} [options.suffix='']    - 后缀（如 %）
 * @param {boolean} [options.autostart=true] - target 变化时自动开始
 */
export function useCountUp(target, options = {}) {
  const {
    duration = 800,
    decimals = 0,
    prefix = '',
    suffix = '',
    autostart = true,
  } = options

  const displayValue = ref('')
  let rafId = null
  let startVal = 0
  let startTime = null

  function format(num) {
    const fixed = Number(num).toFixed(decimals)
    return `${prefix}${fixed}${suffix}`
  }

  function step(timestamp) {
    if (!startTime) startTime = timestamp
    const elapsed = timestamp - startTime
    const progress = Math.min(elapsed / duration, 1)
    const easedProgress = easeOutExpo(progress)
    const currentVal = startVal + (getTarget() - startVal) * easedProgress

    displayValue.value = format(currentVal)

    if (progress < 1) {
      rafId = requestAnimationFrame(step)
    } else {
      displayValue.value = format(getTarget())
      rafId = null
    }
  }

  function getTarget() {
    return typeof target === 'object' && 'value' in target ? target.value : target
  }

  function start() {
    if (prefersReducedMotion()) {
      displayValue.value = format(getTarget())
      return
    }
    // 取消上一次动画
    if (rafId) cancelAnimationFrame(rafId)
    startTime = null
    rafId = requestAnimationFrame(step)
  }

  // 自动监听 target 变化
  if (autostart && typeof target === 'object' && 'value' in target) {
    watch(target, () => {
      startVal = parseFloat(displayValue.value.replace(/[^\d.-]/g, '')) || 0
      start()
    })
  }

  // 初始化
  displayValue.value = format(getTarget())
  if (autostart) {
    // 首次触发动画（从0开始）
    startVal = 0
    start()
  }

  onUnmounted(() => {
    if (rafId) cancelAnimationFrame(rafId)
  })

  return { displayValue, start }
}
