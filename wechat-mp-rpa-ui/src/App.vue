<template>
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
    @toggle-sidebar="toggleSidebar"
  />

  <!-- 移动端遮罩 -->
  <MobileOverlay v-model:visible="mobileSidebarOpen" />

  <!-- 左侧边栏 -->
  <AppSidebar
    v-if="isAuthenticated"
    v-model:mobile-open="mobileSidebarOpen"
    :collapsed="sidebarCollapsed"
    @open-ai-panel="aiPanelOpen = true"
  />

  <!-- 主内容区 -->
  <Transition name="shared-axis-x" mode="out-in">
    <div
      v-if="isAuthenticated"
      :key="`${ws.activeScene}-${ws.activePage}`"
      class="app-workspace"
      :class="{ 'app-workspace--sidebar-collapsed': sidebarCollapsed }"
    >
      <!-- 新媒体：Dashboard -->
      <DashboardView v-if="ws.activeScene === 'investment' && ws.isDashboard" />
      <!-- 新媒体：Pipeline (旧 WorkspaceViewA) -->
      <PipelineView v-else-if="ws.isPipeline" />
      <!-- Cover -->
      <CoverView v-else-if="ws.activePage === 'cover'" />
      <!-- Files（个人库 — 两个场景共用） -->
      <FilesView v-else-if="ws.activePage === 'files'" />
      <!-- 舆情公关：工作看板（独立组件） -->
      <DashboardOperation v-else-if="ws.activeScene === 'operation' && ws.isDashboard" />
      <!-- 舆情公关：运营日历已并入工作看板；保留旧状态兼容，避免刷新空白。 -->
      <DashboardOperation v-else-if="ws.activeScene === 'operation' && ws.activePage === 'ops-calendar'" />
      <!-- 舆情公关：危机雷达 -->
      <SopKanban v-else-if="ws.activePage === 'crisis-radar'" />
      <!-- 舆情公关：在线文档 -->
      <DocEditor v-else-if="ws.activePage === 'doc-editor'" />
      <PrManagementWorkbench v-else-if="ws.activePage === 'pr-management'" />
      <PrManagementWorkbench v-else-if="ws.activePage === 'products'" :initial-tab="'products'" />
      <PrManagementWorkbench v-else-if="ws.activePage === 'customers'" :initial-tab="'customers'" />
      <PrManagementWorkbench v-else-if="ws.activePage === 'monitoring'" :initial-tab="'monitoring'" />
      <PrManagementWorkbench v-else-if="ws.activePage === 'operations'" :initial-tab="'operations'" />
      <!-- 舆情公关：SOP 引擎（列表视图） -->
      <SopEngine v-else-if="ws.activePage === 'sop-engine'" />
      <!-- 舆情公关：任务看板（独立页面） -->
      <SopKanban v-else-if="ws.activePage === 'kanban'" />
      <!-- 舆情公关：培训文档库（复用 FilesView） -->
      <FilesView v-else-if="ws.activePage === 'training-vault'" />
      <!-- 舆情公关：媒体转写 -->
      <MediaTranscriber v-else-if="ws.activePage === 'media-transcribe'" />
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
</template>

<script setup>
import { defineAsyncComponent, ref, onMounted, onUnmounted, watch } from 'vue'
import { onUnauthorized, tokenStorage } from './services/http.js'
import { useAppStore } from './stores/app.js'
import { useWorkspaceStore } from './stores/workspace.js'
import { useBreakpoint } from './composables/useBreakpoint.js'
import { useAdaptiveScaffold } from './composables/useAdaptiveScaffold.js'
import AppHeader from './components/layout/AppHeader.vue'
import AppSidebar from './components/layout/AppSidebar.vue'
import MobileOverlay from './components/layout/MobileOverlay.vue'
import BottomNavBar from './components/layout/BottomNavBar.vue'
import ToastContainer from './components/ui/ToastContainer.vue'
import AiTaskBar from './components/ai/AiTaskBar.vue'

const DashboardView = defineAsyncComponent(() => import('./components/DashboardView.vue'))
const PipelineView = defineAsyncComponent(() => import('./components/PipelineView.vue'))
const CoverView = defineAsyncComponent(() => import('./components/CoverView.vue'))
const FilesView = defineAsyncComponent(() => import('./components/FilesView.vue'))
const AiAssistantFloat = defineAsyncComponent(() => import('./components/ai/AiAssistantFloat.vue'))
const DocEditor = defineAsyncComponent(() => import('./components/scene-operation/DocEditor.vue'))
const PrManagementWorkbench = defineAsyncComponent(() => import('./components/scene-operation/PrManagementWorkbench.vue'))
const SopEngine = defineAsyncComponent(() => import('./components/scene-operation/SopEngine.vue'))
const SopKanban = defineAsyncComponent(() => import('./components/scene-operation/SopKanban.vue'))
const DashboardOperation = defineAsyncComponent(() => import('./components/scene-operation/DashboardOperation.vue'))
const MediaTranscriber = defineAsyncComponent(() => import('./components/scene-operation/MediaTranscriber.vue'))

const store = useAppStore()
const ws = useWorkspaceStore()
const { isMobile } = useBreakpoint()
const { showBottomNav } = useAdaptiveScaffold()
// main.js 保证：只在已认证时才挂载此组件
// isAuthenticated 默认为 true，session 失效时通过 401 / force-login 事件跳转
const isAuthenticated = ref(true)
const aiPanelOpen = ref(false)

/** 移动端侧边栏打开状态 */
const mobileSidebarOpen = ref(false)

/** 桌面端侧边栏收起状态 */
const sidebarCollapsed = ref(false)

/** 切换移动端侧边栏 / 桌面端收起展开 */
function toggleSidebar() {
  if (isMobile.value) {
    mobileSidebarOpen.value = !mobileSidebarOpen.value
  } else {
    sidebarCollapsed.value = !sidebarCollapsed.value
  }
}

// 移动端切换页面后自动关闭侧边栏
watch(() => ws.activePage, () => {
  if (isMobile.value && mobileSidebarOpen.value) {
    mobileSidebarOpen.value = false
  }
})

// main.js 保证未认证时不会挂载此组件，此处为安全兜底
// 如果极端情况下组件被挂载但 session 已失效，立即跳转
;(async () => {
  try {
    const res = await fetch('/api/state', { credentials: 'include' })
    const json = await res.json().catch(() => ({}))
    if (!json?.data?.loggedIn) {
      window.location.replace('/login.html')
    }
  } catch {
    // 网络异常时保持当前状态
  }
})()

const unsub401 = onUnauthorized(() => {
  // 401 响应 → 跳转独立登录页
  window.location.href = '/login.html'
})

function onForceLogin() {
  // 被踢出或 session 失效时，跳转到独立登录页
  window.location.href = '/login.html'
}
window.addEventListener('app:force-login', onForceLogin)

async function doLogout() {
  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
  tokenStorage.clear()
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
  .app-workspace--sidebar-collapsed {
    padding-left: calc(56px + 20px);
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
  body.scene-operation .app-workspace.app-workspace--sidebar-collapsed {
    padding-left: calc(56px + 20px) !important;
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
  max-width: 1200px;
  margin: 0 auto;
}
</style>
