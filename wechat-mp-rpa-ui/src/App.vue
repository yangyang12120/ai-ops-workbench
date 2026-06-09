<template>
  <ErrorBoundary>
    <!-- Mesh Gradient 背景光源 -->
    <div class="mesh-gradient" :class="`scene-${ws.activeScene}`">
      <div class="mesh-orb mesh-orb--yellow" />
      <div class="mesh-orb mesh-orb--blue" />
      <div class="mesh-orb mesh-orb--teal" />
    </div>

    <!-- 顶部导航 -->
    <AppHeader
      v-if="isAuthenticated"
      @logout="doLogout"
    />

    <!-- 移动端遮罩 -->
    <MobileOverlay v-model:visible="mobileSidebarOpen" />

    <!-- 左侧边栏 -->
    <AppSidebar
      v-if="isAuthenticated"
      v-model:mobile-open="mobileSidebarOpen"
      @open-ai-panel="aiPanelOpen = true"
    />

    <!-- 主内容区 -->
    <Transition name="workspace-switch" mode="out-in">
      <div
        v-if="isAuthenticated"
        :key="`${ws.activeScene}-${ws.activePage}`"
        class="app-workspace"
      >
        <component
          :is="activeWorkspaceComponent"
          v-bind="activeWorkspaceProps"
        />
      </div>
    </Transition>

    <!-- 移动端底部导航栏 -->
    <BottomNavBar v-if="isAuthenticated" />

    <!-- 悬浮 AI 任务条（全局） -->
    <AiTaskBar />

    <!-- AI 助理侧滑对话面板（全局） -->
    <AiAssistantFloat v-if="isAuthenticated" v-model="aiPanelOpen" />

    <!-- 全局 Toast 提示 -->
    <ToastContainer />
  </ErrorBoundary>
</template>

<script setup>
import { computed, defineAsyncComponent, ref, onMounted, onUnmounted, watch } from 'vue'
import { onUnauthorized, tokenStorage } from './services/http.js'
import { clearRequestCache } from './services/requestCache.js'
import { useAppStore } from './stores/app.js'
import { useWorkspaceStore } from './stores/workspace.js'
import AppHeader from './components/layout/AppHeader.vue'
import AppSidebar from './components/layout/AppSidebar.vue'
import MobileOverlay from './components/layout/MobileOverlay.vue'
import BottomNavBar from './components/layout/BottomNavBar.vue'
import ToastContainer from './components/ui/ToastContainer.vue'
import AiTaskBar from './components/ai/AiTaskBar.vue'
import ErrorBoundary from './components/ui/ErrorBoundary.vue'
import PageSkeleton from './components/ui/PageSkeleton.vue'

function defineAsyncPage(loader) {
  return defineAsyncComponent({
    loader,
    loadingComponent: PageSkeleton,
    delay: 120,
  })
}

const DashboardView = defineAsyncPage(() => import('./components/DashboardView.vue'))
const PipelineView = defineAsyncPage(() => import('./components/PipelineView.vue'))
const FilesView = defineAsyncPage(() => import('./components/FilesView.vue'))
const AiAssistantFloat = defineAsyncComponent(() => import('./components/ai/AiAssistantFloat.vue'))
const DocEditor = defineAsyncPage(() => import('./components/scene-operation/DocEditor.vue'))
const PrManagementWorkbench = defineAsyncPage(() => import('./components/scene-operation/PrManagementWorkbench.vue'))
const SopEngine = defineAsyncPage(() => import('./components/scene-operation/SopEngine.vue'))
const SopKanban = defineAsyncPage(() => import('./components/scene-operation/SopKanban.vue'))
const CrisisRadar = defineAsyncPage(() => import('./components/scene-operation/CrisisRadar.vue'))
const DashboardOperation = defineAsyncPage(() => import('./components/scene-operation/DashboardOperation.vue'))
const MediaTranscriber = defineAsyncPage(() => import('./components/scene-operation/MediaTranscriber.vue'))
const WechatPublishView = defineAsyncPage(() => import('./components/WechatPublishView.vue'))
const WechatCaptureView = defineAsyncPage(() => import('./components/WechatCaptureView.vue'))

const pageRegistry = {
  DashboardView,
  PipelineView,
  FilesView,
  DocEditor,
  PrManagementWorkbench,
  SopEngine,
  SopKanban,
  CrisisRadar,
  DashboardOperation,
  MediaTranscriber,
  WechatPublishView,
  WechatCaptureView,
}

const store = useAppStore()
const ws = useWorkspaceStore()
// main.js 保证：只在已认证时才挂载此组件
// isAuthenticated 默认为 true，session 失效时通过 401 / force-login 事件跳转
const isAuthenticated = ref(true)
const aiPanelOpen = ref(false)

/** 移动端侧边栏打开状态 */
const mobileSidebarOpen = ref(false)
function resolveWorkspaceComponent(pageConfig) {
  return pageRegistry[pageConfig?.component] ?? DashboardView
}

const activeWorkspaceComponent = computed(() => resolveWorkspaceComponent(ws.activePageConfig))
const activeWorkspaceProps = computed(() => ws.activePageConfig?.componentProps ?? {})

// main.js 保证未认证时不会挂载此组件，此处为安全兜底
// 如果极端情况下组件被挂载但 session 已失效，立即跳转
;(async () => {
  try {
    const res = await fetch('/api/state', { credentials: 'include' })
    const json = await res.json().catch(() => ({}))
    if (!json?.data?.loggedIn) {
      clearRequestCache()
      window.location.replace('/login.html')
    }
  } catch {
    // 网络异常时保持当前状态
  }
})()

const unsub401 = onUnauthorized(() => {
  // 401 响应 → 跳转独立登录页
  clearRequestCache()
  window.location.href = '/login.html'
})

function onForceLogin() {
  // 被踢出或 session 失效时，跳转到独立登录页
  clearRequestCache()
  window.location.href = '/login.html'
}
window.addEventListener('app:force-login', onForceLogin)

async function doLogout() {
  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
  tokenStorage.clear()
  clearRequestCache()
  // 登出后跳转到独立登录页
  window.location.href = '/login.html'
}

onMounted(async () => {
  if (isAuthenticated.value) {
    store.startPolling(3000)
    await store.fetchTemplates()
    await store.fetchHistory()
  }
})

watch(isAuthenticated, async (authenticated) => {
  if (!authenticated) {
    store.stopPolling()
    clearRequestCache()
    // session 失效时跳转到独立登录页
    window.location.replace('/login.html')
    return
  }

  store.startPolling(3000)
  await store.fetchTemplates()
  await store.fetchHistory()
})

onUnmounted(() => {
  unsub401()
  window.removeEventListener('app:force-login', onForceLogin)
  store.stopPolling()
})
</script>

<style scoped>
.app-workspace {
  position: relative;
  z-index: 10;
  max-width: 1600px;
  margin: 0 auto;
  /* 使用 CSS 变量驱动 padding */
  padding: calc(var(--header-height, 56px) + 16px) 12px 0 0;
  min-height: calc(100vh - var(--header-height, 56px));
  display: flex;
  flex-direction: column;
  transition: padding var(--duration-standard, 0.25s) var(--ease-emphasis, cubic-bezier(0.2, 0, 0, 1));
}

.workspace-switch-enter-active {
  transition:
    opacity 0.26s cubic-bezier(0.16, 1, 0.3, 1),
    transform 0.26s cubic-bezier(0.16, 1, 0.3, 1),
    filter 0.26s cubic-bezier(0.16, 1, 0.3, 1);
  will-change: opacity, transform, filter;
}

.workspace-switch-leave-active {
  transition:
    opacity 0.1s cubic-bezier(0.4, 0, 1, 1),
    transform 0.1s cubic-bezier(0.4, 0, 1, 1),
    filter 0.1s cubic-bezier(0.4, 0, 1, 1);
  will-change: opacity, transform, filter;
}

.workspace-switch-enter-from {
  opacity: 0;
  transform: translate3d(14px, 0, 0) scale(0.996);
  filter: blur(2px);
}

.workspace-switch-leave-to {
  opacity: 0;
  transform: translate3d(-8px, 0, 0) scale(0.998);
  filter: blur(1px);
}

@media (prefers-reduced-motion: reduce) {
  .workspace-switch-enter-active,
  .workspace-switch-leave-active {
    transition: none !important;
  }

  .workspace-switch-enter-from,
  .workspace-switch-leave-to {
    opacity: 1 !important;
    transform: none !important;
    filter: none !important;
  }
}

/* 移动端：底部导航栏留白 */
@media (max-width: 767px) {
  .app-workspace {
    padding-bottom: var(--bottom-nav-height, 56px);
  }
}

/* 平板端：图标侧栏 56px + 间隙 */
@media (min-width: 768px) {
  .app-workspace {
    padding: calc(var(--header-height, 56px) + 16px) 16px 0 calc(var(--sidebar-width-tablet, 56px) + 8px);
  }
}

/* 桌面端：固定侧栏 200px + 间隙 */
@media (min-width: 1024px) {
  .app-workspace {
    padding: calc(var(--header-height, 56px) + 16px) 20px 0 calc(var(--sidebar-width-desktop, 200px) + 20px);
  }
}
</style>

<!-- ═══ 全局样式（非 scoped）— body 级场景覆盖 ═══ -->
<style>
/* 公关模式侧边栏：保持 200px，不再收窄 — 仅桌面端 */
@media (min-width: 1024px) {
  body.scene-operation .app-sidebar {
    width: 200px !important;
    padding: 16px 12px !important;
    background: rgba(255, 255, 255, 0.85) !important;
    backdrop-filter: blur(20px) saturate(140%) !important;
    -webkit-backdrop-filter: blur(20px) saturate(140%) !important;
    border-right: 1px solid rgba(0, 0, 0, 0.08) !important;
    transition: width 0.3s cubic-bezier(0.16, 1, 0.3, 1), padding 0.3s cubic-bezier(0.16, 1, 0.3, 1);
  }

  body.scene-operation .app-sidebar__item {
    padding: 9px 14px !important;
    gap: 10px !important;
    font-size: 14px !important;
  }

  body.scene-operation .app-sidebar__ai-entry {
    padding: 9px 14px !important;
    gap: 10px !important;
    font-size: 14px !important;
  }

  body.scene-operation .app-workspace {
    padding-left: calc(var(--sidebar-width-desktop, 200px) + 20px) !important;
  }
}

/* 公关模式子组件撑满工作区高度 */
body.scene-operation .app-workspace > * {
  flex: 1;
}

/* 公关模式内容居中，消除左倾 */
body.scene-operation .pr-dashboard__grid {
  max-width: 1200px;
  margin: 0 auto;
}
body.scene-operation .dashboard-op {
  max-width: 1480px;
  margin: 0 auto;
}
</style>
