/**
 * @file composables/useScrollElevation.js
 * @description 滚动联动阴影组合函数
 *
 * 根据页面滚动位置动态切换元素的 box-shadow：
 *   - scrollTop === 0 → elevation-0 (无阴影)
 *   - scrollTop > 0   → elevation-2 (浮起阴影)
 *
 * 用法：
 *   const { elevationClass, onScroll } = useScrollElevation()
 *   // 在元素上绑定 :class="elevationClass" @scroll="onScroll"
 */

import { ref, computed, onMounted, onUnmounted } from 'vue'

/**
 * @param {object} options
 * @param {number} [options.threshold=2] - 触发阴影的滚动阈值(px)
 * @returns {{ elevationClass: import('vue').ComputedRef<string>, onScroll: (e: Event) => void, isScrolled: import('vue').Ref<boolean> }}
 */
export function useScrollElevation(options = {}) {
  const { threshold = 2 } = options

  const isScrolled = ref(false)

  const elevationClass = computed(() =>
    isScrolled.value ? 'elevation-2' : 'elevation-0'
  )

  /** 绑定到滚动容器的 @scroll 事件 */
  function onScroll(e) {
    const el = e.target
    if (!el) return
    isScrolled.value = el.scrollTop > threshold
  }

  /** 绑定到 window 滚动（用于 fixed header 场景） */
  function onWindowScroll() {
    isScrolled.value = window.scrollY > threshold
  }

  /** 使用 window 滚动监听（默认自动绑定/解绑） */
  function bindWindowScroll() {
    onMounted(() => {
      window.addEventListener('scroll', onWindowScroll, { passive: true })
      // 初始检测
      onWindowScroll()
    })
    onUnmounted(() => {
      window.removeEventListener('scroll', onWindowScroll)
    })
  }

  return {
    elevationClass,
    onScroll,
    isScrolled,
    bindWindowScroll,
  }
}
