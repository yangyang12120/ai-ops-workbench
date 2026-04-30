/**
 * @file composables/useAdaptiveScaffold.js
 * @description 自适应布局组合函数 — 类似 Flutter AdaptiveScaffold
 *
 * 基于 useBreakpoint 提供响应式布局计算属性：
 *   - sidebarWidth: 当前侧栏宽度
 *   - contentPaddingLeft: 工作区左内边距
 *   - showBottomNav: 是否显示底部导航栏
 *   - layoutMode: 当前布局模式 'mobile' | 'tablet' | 'desktop'
 */

import { computed } from 'vue'
import { useBreakpoint } from './useBreakpoint.js'

/**
 * useAdaptiveScaffold()
 *
 * @returns {{
 *   sidebarWidth: import('vue').ComputedRef<string>,
 *   contentPaddingLeft: import('vue').ComputedRef<string>,
 *   showBottomNav: import('vue').ComputedRef<boolean>,
 *   layoutMode: import('vue').ComputedRef<'mobile' | 'tablet' | 'desktop'>,
 * }}
 */
export function useAdaptiveScaffold() {
  const { isMobile, isTablet, isDesktop } = useBreakpoint()

  /** 当前布局模式 */
  const layoutMode = computed(() => {
    if (isMobile.value)  return 'mobile'
    if (isTablet.value)  return 'tablet'
    return 'desktop'
  })

  /** 侧栏宽度（移动端为 0，因为使用抽屉） */
  const sidebarWidth = computed(() => {
    if (isMobile.value)  return '0px'
    if (isTablet.value)  return 'var(--sidebar-width-tablet)'
    return 'var(--sidebar-width-desktop)'
  })

  /** 工作区左侧内边距 = 侧栏宽度 + 间隙 */
  const contentPaddingLeft = computed(() => {
    if (isMobile.value)  return '0px'
    if (isTablet.value)  return 'calc(var(--sidebar-width-tablet) + 8px)'
    return 'calc(var(--sidebar-width-desktop) + 20px)'
  })

  /** 是否显示底部导航栏（仅移动端） */
  const showBottomNav = computed(() => isMobile.value)

  return {
    sidebarWidth,
    contentPaddingLeft,
    showBottomNav,
    layoutMode,
  }
}
