/**
 * @file composables/useBreakpoint.js
 * @description 响应式断点检测 composable
 *
 * 基于 window.matchMedia 实现零延迟断点切换，
 * 仅在需要 JS 控制行为的场景使用（如侧栏开关状态）。
 * 布局适配优先使用 CSS @media + Tailwind 响应式类。
 *
 * 断点策略：
 *   Mobile  : < 768px
 *   Tablet  : 768px - 1023px
 *   Desktop : >= 1024px
 */

import { ref, readonly, onMounted, onUnmounted } from 'vue'

// ── 单例状态（跨组件共享同一组 matchMedia 监听） ──
const isMobile = ref(false)
const isTablet = ref(false)
const isDesktop = ref(true)
const windowWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1440)

let listenersAttached = false
let refCount = 0

/** 移动端断点: max-width: 767px */
const mobileQuery = typeof window !== 'undefined'
  ? window.matchMedia('(max-width: 767px)')
  : null

/** 平板端断点: min-width: 768px and max-width: 1023px */
const tabletQuery = typeof window !== 'undefined'
  ? window.matchMedia('(min-width: 768px) and (max-width: 1023px)')
  : null

/** 桌面端断点: min-width: 1024px */
const desktopQuery = typeof window !== 'undefined'
  ? window.matchMedia('(min-width: 1024px)')
  : null

function updateBreakpoints() {
  isMobile.value = mobileQuery?.matches ?? false
  isTablet.value = tabletQuery?.matches ?? false
  isDesktop.value = desktopQuery?.matches ?? true
  windowWidth.value = window.innerWidth
}

function attachListeners() {
  if (listenersAttached) return

  // 初始化一次
  updateBreakpoints()

  // matchMedia.addEventListener 比 resize 事件高效得多
  if (mobileQuery) {
    mobileQuery.addEventListener('change', updateBreakpoints)
  }
  if (tabletQuery) {
    tabletQuery.addEventListener('change', updateBreakpoints)
  }
  if (desktopQuery) {
    desktopQuery.addEventListener('change', updateBreakpoints)
  }

  listenersAttached = true
}

function detachListeners() {
  if (mobileQuery) {
    mobileQuery.removeEventListener('change', updateBreakpoints)
  }
  if (tabletQuery) {
    tabletQuery.removeEventListener('change', updateBreakpoints)
  }
  if (desktopQuery) {
    desktopQuery.removeEventListener('change', updateBreakpoints)
  }
  listenersAttached = false
}

/**
 * useBreakpoint()
 *
 * @returns {{
 *   isMobile: import('vue').Readonly<import('vue').Ref<boolean>>,
 *   isTablet: import('vue').Readonly<import('vue').Ref<boolean>>,
 *   isDesktop: import('vue').Readonly<import('vue').Ref<boolean>>,
 *   windowWidth: import('vue').Readonly<import('vue').Ref<number>>,
 * }}
 *
 * @example
 * const { isMobile, isTablet, isDesktop } = useBreakpoint()
 * watch(isMobile, (v) => { if (v) sidebarOpen.value = false })
 */
export function useBreakpoint() {
  refCount++

  onMounted(() => {
    attachListeners()
  })

  onUnmounted(() => {
    refCount--
    if (refCount <= 0) {
      refCount = 0
      detachListeners()
    }
  })

  return {
    isMobile: readonly(isMobile),
    isTablet: readonly(isTablet),
    isDesktop: readonly(isDesktop),
    windowWidth: readonly(windowWidth),
  }
}
