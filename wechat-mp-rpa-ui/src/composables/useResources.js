/**
 * @file composables/useResources.js
 * @description 组合式函数：封装资源列表的 UI 逻辑
 *
 * 组件只需：
 *   const { resources, loading, error, stats } = useResources()
 *
 * 切换工作空间时无需任何额外代码，Store 自动驱动。
 */

import { storeToRefs } from 'pinia'
import { onMounted } from 'vue'
import { useWorkspaceStore } from '../stores/workspace.js'

export function useResources() {
  const store = useWorkspaceStore()

  // storeToRefs 保持响应式，不解包成普通值
  const {
    resources,
    totalCount,
    stats,
    loading,
    statsLoading,
    error,
    activeProfile,
    pagination,
    filters,
  } = storeToRefs(store)

  // 首次挂载时初始化（若已有数据则跳过）
  onMounted(() => {
    if (resources.value.length === 0) {
      store.init()
    }
  })

  return {
    // 数据
    resources,
    totalCount,
    stats,
    activeProfile,
    pagination,
    filters,
    // 状态
    loading,
    statsLoading,
    error,
    // 方法（直接透传 store actions）
    switchWorkspace: store.switchWorkspace,
    applyFilters:    store.applyFilters,
    goToPage:        store.goToPage,
    reload:          store.loadResources,
  }
}
