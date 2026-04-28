<template>
  <!-- Mesh Gradient 背景光源 -->
  <div class="mesh-gradient" :class="`scene-${ws.activeScene}`">
    <div class="mesh-orb mesh-orb--yellow" />
    <div class="mesh-orb mesh-orb--blue" />
    <div class="mesh-orb mesh-orb--teal" />
  </div>

  <!-- 登录弹窗 -->
  <LoginModal
    :show="showLoginModal"
    @success="onLoginSuccess"
  />

  <!-- 顶部导航 -->
  <AppHeader
    v-if="isAuthenticated"
    @logout="doLogout"
  />

  <!-- 左侧边栏 -->
  <AppSidebar v-if="isAuthenticated" @open-ai-panel="aiPanelOpen = true" />

  <!-- 主内容区 -->
  <div
    v-if="isAuthenticated"
    :key="`${ws.activeScene}-${ws.activePage}`"
    class="app-workspace"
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
    </div>

  <!-- 悬浮 AI 任务条（全局） -->
  <AiTaskBar />

  <!-- AI 助理侧滑对话面板（全局） -->
  <AiAssistantFloat v-if="isAuthenticated" v-model="aiPanelOpen" />
</template>

<script setup>
import { computed, defineAsyncComponent, ref, onMounted, onUnmounted, watch, getCurrentInstance } from 'vue'
import { onUnauthorized, tokenStorage } from './services/http.js'
import { useAppStore } from './stores/app.js'
import { useWorkspaceStore } from './stores/workspace.js'
import AppHeader from './components/AppHeader.vue'
import AppSidebar from './components/AppSidebar.vue'
import LoginModal from './components/LoginModal.vue'
import AiTaskBar from './components/AiTaskBar.vue'

const DashboardView = defineAsyncComponent(() => import('./components/DashboardView.vue'))
const PipelineView = defineAsyncComponent(() => import('./components/PipelineView.vue'))
const CoverView = defineAsyncComponent(() => import('./components/CoverView.vue'))
const FilesView = defineAsyncComponent(() => import('./components/FilesView.vue'))
const AiAssistantFloat = defineAsyncComponent(() => import('./components/AiAssistantFloat.vue'))
const DocEditor = defineAsyncComponent(() => import('./components/scene-operation/DocEditor.vue'))
const PrManagementWorkbench = defineAsyncComponent(() => import('./components/scene-operation/PrManagementWorkbench.vue'))
const SopEngine = defineAsyncComponent(() => import('./components/scene-operation/SopEngine.vue'))
const SopKanban = defineAsyncComponent(() => import('./components/scene-operation/SopKanban.vue'))
const DashboardOperation = defineAsyncComponent(() => import('./components/scene-operation/DashboardOperation.vue'))

const store = useAppStore()
const ws = useWorkspaceStore()
const isAuthenticated = ref(false)
const aiPanelOpen = ref(false)

const needsLogin = getCurrentInstance()?.appContext?.config?.globalProperties?.$needsLogin
isAuthenticated.value = !needsLogin

const showLoginModal = computed(() => !isAuthenticated.value)

const unsub401 = onUnauthorized(() => {
  isAuthenticated.value = false
  aiPanelOpen.value = false
})

function onForceLogin() {
  isAuthenticated.value = false
  aiPanelOpen.value = false
}
window.addEventListener('app:force-login', onForceLogin)

function onLoginSuccess() {
  isAuthenticated.value = true
  store.loadSettings()
}

async function doLogout() {
  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
  tokenStorage.clear()
  window.dispatchEvent(new CustomEvent('app:force-login'))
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
  padding: 72px 20px 0 220px;
  min-height: calc(100vh - 56px); /* 扣掉顶部导航 56px */
  display: flex;
  flex-direction: column;
  transition: padding-left 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}


</style>

<!-- ═══ 全局样式（非 scoped）— body 级场景覆盖 ═══ -->
<style>
/* 公关模式侧边栏：保持 200px，不再收窄 */
body.scene-operation .app-sidebar {
  width: 200px !important;
  padding: 16px 12px !important;
  background: rgba(255, 255, 255, 0.85) !important;
  backdrop-filter: blur(20px) saturate(140%) !important;
  -webkit-backdrop-filter: blur(20px) saturate(140%) !important;
  border-right: 1px solid rgba(0, 0, 0, 0.08) !important;
  transition: width 0.3s cubic-bezier(0.16, 1, 0.3, 1), padding 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

/* 公关模式导航项适配 */
body.scene-operation .app-sidebar__item {
  padding: 9px 14px !important;
  gap: 10px !important;
  font-size: 13px !important;
}

/* 公关模式 AI 助理入口同步适配 */
body.scene-operation .app-sidebar__ai-entry {
  padding: 9px 14px !important;
  gap: 10px !important;
  font-size: 13px !important;
}

/* 公关模式工作区同步释放空间 */
body.scene-operation .app-workspace {
  padding-left: 220px !important;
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
