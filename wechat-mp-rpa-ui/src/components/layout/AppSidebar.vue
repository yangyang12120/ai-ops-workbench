<script setup>
/**
 * AppSidebar.vue
 * 左侧导航边栏 — 响应式三模式
 *
 * Mobile  (<768px):  隐藏 → 汉堡菜单触发从左侧滑出 + 遮罩
 * Tablet  (768-1023px): 56px 图标模式，hover 展开 200px
 * Desktop (>=1024px):  固定 200px
 */
import { computed, ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useWorkspaceStore } from '../../stores/workspace.js'
import { useBreakpoint } from '../../composables/useBreakpoint.js'

const ws = useWorkspaceStore()
const { isMobile, isTablet, isDesktop } = useBreakpoint()
/** Props: 移动端抽屉是否打开（由 App.vue 控制） */
const props = defineProps({
  mobileOpen: { type: Boolean, default: false },
  collapsed: { type: Boolean, default: false },
})

const emit = defineEmits(['update:mobileOpen', 'open-ai-panel'])

/** 当前场景的导航项 */
const navItems = computed(() =>
  (ws.sceneNav || []).map(p => ({
    ...p,
    active: ws.activePage === p.key,
  }))
)

/** 平板端 hover 展开状态 */
const tabletExpanded = ref(false)

/** 侧栏 DOM 引用 */
const sidebarRef = ref(null)
/** 导航列表 DOM 引用 */
const navRef = ref(null)
/** 滑动指示条位置 */
const indicatorTop = ref(0)
const indicatorHeight = ref(0)

/** 更新指示条位置 — 跟随 active item */
function updateIndicator() {
  nextTick(() => {
    if (!navRef.value) return
    const activeBtn = navRef.value.querySelector('.app-sidebar__item--active')
    if (!activeBtn) return
    const navRect = navRef.value.getBoundingClientRect()
    const btnRect = activeBtn.getBoundingClientRect()
    indicatorTop.value = btnRect.top - navRect.top
    indicatorHeight.value = btnRect.height
  })
}

// 监听 activePage 变化，更新指示条
watch(() => ws.activePage, updateIndicator)
onMounted(updateIndicator)

// ── 移动端抽屉关闭 ──
function closeMobileDrawer() {
  emit('update:mobileOpen', false)
}

// ── 点击导航项后移动端自动关闭抽屉 ──
function onNavClick(key) {
  ws.setPage(key)
  if (isMobile.value) {
    closeMobileDrawer()
  }
}

// ── ESC 键关闭移动端抽屉 ──
function onKeydown(e) {
  if (e.key === 'Escape' && props.mobileOpen) {
    closeMobileDrawer()
  }
}

// ── focus trap: 移动端抽屉打开时捕获焦点 ──
watch(() => props.mobileOpen, (open) => {
  if (open) {
    document.addEventListener('keydown', onKeydown)
    nextTick(() => {
      const firstFocusable = sidebarRef.value?.querySelector('button, [tabindex]')
      firstFocusable?.focus()
    })
  } else {
    document.removeEventListener('keydown', onKeydown)
  }
})

onUnmounted(() => {
  document.removeEventListener('keydown', onKeydown)
})

// ── 移动端切换场景时自动关闭抽屉 ──
watch(() => ws.activeScene, () => {
  if (isMobile.value && props.mobileOpen) {
    closeMobileDrawer()
  }
})

// ── 平板端 hover 展开控制 ──
function onTabletMouseEnter() {
  if (isTablet.value) tabletExpanded.value = true
}
function onTabletMouseLeave() {
  if (isTablet.value) tabletExpanded.value = false
}
</script>

<template>
  <aside
    ref="sidebarRef"
    class="app-sidebar"
    :class="{
      'app-sidebar--mobile-open': isMobile && mobileOpen,
      'app-sidebar--tablet': isTablet,
      'app-sidebar--tablet-expanded': isTablet && tabletExpanded,
      'app-sidebar--desktop': isDesktop,
      'app-sidebar--collapsed': !isMobile && collapsed,
    }"
    role="navigation"
    :aria-label="`${ws.sceneConfig?.label || '新媒体运营'}导航`"
    :aria-hidden="isMobile && !mobileOpen"
    @mouseenter="onTabletMouseEnter"
    @mouseleave="onTabletMouseLeave"
  >
    <!-- 场景在登录页选择，进入系统后锁定，避免跨板块串场。 -->
    <div v-if="false" class="scene-switcher">
      <button
        v-for="scene in [ws.SCENES.investment, ws.SCENES.operation]"
        :key="scene.key"
        class="scene-switcher__btn state-layer state-layer--brand"
        :class="[
          `scene-switcher__btn--${scene.key}`,
          { 'scene-switcher__btn--active': ws.activeScene === scene.key }
        ]"
        @click="ws.setScene(scene.key)"
      >
        <span class="scene-switcher__icon">
          <svg v-if="scene.key === 'investment'" class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z"/>
          </svg>
          <svg v-else class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"/>
          </svg>
        </span>
        <span class="scene-switcher__label">{{ scene.label }}</span>
      </button>
    </div>

    <!-- 场景隔离导航列表 -->
    <nav :key="ws.activeScene" ref="navRef" class="app-sidebar__nav anim-stagger">
        <!-- 滑动指示条 -->
        <div
          class="app-sidebar__indicator"
          :style="{ transform: `translateY(${indicatorTop}px)`, height: indicatorHeight + 'px' }"
        />
        <button
        v-for="item in navItems"
        :key="item.key"
        v-ripple
        class="app-sidebar__item list-item-hover state-layer state-layer--brand"
        :class="{ 'app-sidebar__item--active': item.active }"
        :title="item.label"
        @click="onNavClick(item.key)"
      >
          <!-- 危机雷达 -->
          <svg v-if="item.icon === 'crisis-radar'" class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/>
          </svg>
          <!-- 在线文档 -->
          <svg v-else-if="item.icon === 'doc-editor'" class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"/>
          </svg>
          <!-- 业务管理 -->
          <svg v-else-if="item.icon === 'pr-management'" class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4.5 6.75A2.25 2.25 0 016.75 4.5h10.5A2.25 2.25 0 0119.5 6.75v10.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 17.25V6.75z"/>
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M8.25 9h7.5M8.25 12h7.5M8.25 15h4.5"/>
          </svg>
          <!-- SOP 引擎 -->
          <svg v-else-if="item.icon === 'sop-engine'" class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.25 2.25 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z"/>
          </svg>
          <!-- 任务看板 -->
          <svg v-else-if="item.icon === 'kanban'" class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z"/>
          </svg>
          <!-- 培训文档库 -->
          <svg v-else-if="item.icon === 'training-vault'" class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25"/>
          </svg>
          <!-- Dashboard -->
          <svg v-else-if="item.icon === 'dashboard'" class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 5a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM14 5a1 1 0 011-1h4a1 1 0 011 1v2a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zM14 12a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1h-4a1 1 0 01-1-1v-7z"/>
          </svg>
          <!-- Pipeline -->
          <svg v-else-if="item.icon === 'pipeline'" class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2"/>
          </svg>
          <!-- Cover -->
          <svg v-else-if="item.icon === 'cover'" class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
          </svg>
          <!-- Files -->
          <svg v-else-if="item.icon === 'files'" class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/>
          </svg>
          <!-- Shared -->
          <svg v-else class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"/>
          </svg>
          <span class="app-sidebar__label">{{ item.label }}</span>
        </button>
      </nav>

    <!-- 底部：AI 助理 + 系统状态 -->
    <div class="app-sidebar__footer">
      <!-- AI 助理常驻入口 -->
      <button class="app-sidebar__ai-entry state-layer state-layer--brand" @click="emit('open-ai-panel')">
        <svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"/>
        </svg>
        <span class="app-sidebar__ai-label">AI 助理</span>
        <svg class="w-3.5 h-3.5 app-sidebar__ai-arrow" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
        </svg>
      </button>
      <!-- 系统状态 -->
      <div class="app-sidebar__status-row">
        <div class="app-sidebar__status">
          <span class="app-sidebar__status-dot" />
          <span class="app-sidebar__status-text">系统就绪</span>
        </div>
        <span class="app-sidebar__version">v1.0</span>
      </div>
    </div>
  </aside>
</template>

<style scoped>
/* ══════════════════════════════════════════════════
   侧边栏基础样式 — 三模式共用
   ══════════════════════════════════════════════════ */
.app-sidebar {
  position: fixed;
  top: 56px;
  left: 0;
  bottom: 0;
  z-index: 50;
  display: flex;
  flex-direction: column;
  padding: 16px 12px;
  background: rgba(10, 10, 20, 0.75);
  backdrop-filter: blur(24px) saturate(160%);
  -webkit-backdrop-filter: blur(24px) saturate(160%);
  border-right: 1px solid rgba(255, 255, 255, 0.06);
  transition: width 0.3s cubic-bezier(0.16, 1, 0.3, 1),
              transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

/* ── 投资场景（深蓝+金色）── */
body.scene-investment .app-sidebar {
  background:
    linear-gradient(180deg, rgba(255, 251, 241, 0.92) 0%, rgba(248, 252, 246, 0.88) 100%),
    rgba(255, 255, 255, 0.84);
  border-right-color: rgba(154, 104, 21, 0.12);
  box-shadow: 8px 0 32px rgba(154, 104, 21, 0.07);
}

/* ── 场景切换器 ── */
.scene-switcher {
  display: flex;
  gap: 4px;
  padding: 3px;
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.06);
  margin-bottom: 16px;
}

.scene-switcher__btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 7px 6px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
  color: rgba(148, 163, 184, 0.5);
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  transition: all 0.25s ease;
  user-select: none;
}
.scene-switcher__btn:hover {
  color: rgba(226, 232, 240, 0.8);
  background: rgba(255, 255, 255, 0.03);
}
/* 新媒体运营（金色） */
.scene-switcher__btn--investment.scene-switcher__btn--active {
  color: #fcd535;
  background: rgba(252, 213, 53, 0.12);
  border-color: rgba(252, 213, 53, 0.2);
  box-shadow: 0 0 16px rgba(252, 213, 53, 0.08);
}
/* 舆情公关（绿色） */
.scene-switcher__btn--operation.scene-switcher__btn--active {
  color: var(--color-success);
  background: rgba(14, 203, 129, 0.12);
  border-color: rgba(14, 203, 129, 0.2);
  box-shadow: 0 0 16px rgba(14, 203, 129, 0.08);
}
.scene-switcher__icon { display: flex; align-items: center; }
.scene-switcher__label { letter-spacing: 0.02em; }

/* ── 导航列表 ── */
.app-sidebar__nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow-y: auto;
  overflow-x: hidden;
  flex: 1;
  justify-content: center;
}

.app-sidebar__item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 500;
  color: rgba(148, 163, 184, 0.6);
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
  width: 100%;
  user-select: none;
  white-space: nowrap;
}
.app-sidebar__item:hover {
  color: rgba(226, 232, 240, 0.9);
  background: rgba(255, 255, 255, 0.04);
}

/* 通用 active（跟随 CSS 变量） */
.app-sidebar__item--active {
  color: var(--text-primary, #eaecef) !important;
  background: var(--brand-dim, rgba(252, 213, 53, 0.1)) !important;
  border-color: var(--brand-border, rgba(252, 213, 53, 0.15)) !important;
  box-shadow: 0 0 20px rgba(252, 213, 53, 0.04) !important;
}
.app-sidebar__item--active svg {
  color: var(--brand, #fcd535);
}
.app-sidebar__item:hover svg {
  transform: scale(1.1);
  transition: transform 0.2s var(--ease-spring);
}

/* ── 滑动指示条（替代 scaleY 伪元素） ── */
.app-sidebar__nav {
  position: relative;
}
.app-sidebar__indicator {
  position: absolute;
  left: 0;
  top: 0;
  width: 3px;
  border-radius: 0 2px 2px 0;
  background: var(--brand);
  transition: transform var(--duration-standard, 0.25s) var(--ease-emphasis, cubic-bezier(0.2, 0, 0, 1)),
              height var(--duration-short, 0.15s) var(--ease-standard, ease);
  pointer-events: none;
  z-index: 1;
}

.app-sidebar__label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ── 底部 ── */
.app-sidebar__footer {
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.04);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* AI 助理入口 */
.app-sidebar__ai-entry {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 500;
  color: var(--brand, #fcd535);
  background: var(--brand-dim, rgba(252, 213, 53, 0.08));
  border: 1px solid var(--brand-border, rgba(252, 213, 53, 0.15));
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
  width: 100%;
  user-select: none;
  white-space: nowrap;
}
.app-sidebar__ai-entry:hover {
  background: rgba(252, 213, 53, 0.15);
  border-color: rgba(252, 213, 53, 0.25);
  box-shadow: 0 0 20px rgba(252, 213, 53, 0.08);
}
.app-sidebar__ai-label {
  flex: 1;
}
.app-sidebar__ai-arrow {
  color: var(--brand, #fcd535);
  opacity: 0.5;
}

.app-sidebar__status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.app-sidebar__status {
  display: flex;
  align-items: center;
  gap: 6px;
}
.app-sidebar__status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-success);
  box-shadow: 0 0 6px rgba(14, 203, 129, 0.5);
}
.app-sidebar__status-text {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-primary, #eaecef);
}
.app-sidebar__version {
  display: block;
  margin-top: 4px;
  font-size: 10px;
  color: var(--text-secondary, #848e9c);
  opacity: 0.5;
}


/* ══════════════════════════════════════════════════
   模式一：Mobile (<768px) — 抽屉侧滑
   ══════════════════════════════════════════════════ */
.app-sidebar {
  width: 240px;
  transform: translateX(-100%);
  z-index: 850; /* 高于遮罩(800)，低于 toast(900) */
}

.app-sidebar--mobile-open {
  transform: translateX(0);
  box-shadow: 8px 0 40px rgba(0, 0, 0, 0.3);
}


/* ══════════════════════════════════════════════════
   模式二：Tablet (768-1023px) — 图标折叠 + hover 展开
   ══════════════════════════════════════════════════ */
@media (min-width: 768px) {
  .app-sidebar--tablet {
    width: 56px;
    transform: translateX(0);
    padding: 12px 6px;
    overflow: hidden;
  }

  /* 平板端图标模式隐藏文字 */
  .app-sidebar--tablet .scene-switcher__label,
  .app-sidebar--tablet .app-sidebar__label,
  .app-sidebar--tablet .app-sidebar__ai-label,
  .app-sidebar--tablet .app-sidebar__ai-arrow,
  .app-sidebar--tablet .app-sidebar__status-text,
  .app-sidebar--tablet .app-sidebar__version {
    display: none;
  }

  /* 平板端导航项居中图标 */
  .app-sidebar--tablet .app-sidebar__item,
  .app-sidebar--tablet .app-sidebar__ai-entry {
    justify-content: center;
    padding: 10px 0;
    gap: 0;
  }

  /* 平板端场景切换器紧凑模式 */
  .app-sidebar--tablet .scene-switcher {
    flex-direction: column;
    gap: 4px;
    padding: 3px;
  }

  .app-sidebar--tablet .scene-switcher__btn {
    padding: 7px;
    justify-content: center;
  }

  /* 平板端 hover 展开 */
  .app-sidebar--tablet-expanded {
    width: 200px;
    padding: 16px 12px;
    box-shadow: 8px 0 40px rgba(0, 0, 0, 0.3);
    z-index: 55;
  }

  /* hover 展开时恢复文字 */
  .app-sidebar--tablet-expanded .scene-switcher__label,
  .app-sidebar--tablet-expanded .app-sidebar__label,
  .app-sidebar--tablet-expanded .app-sidebar__ai-label,
  .app-sidebar--tablet-expanded .app-sidebar__ai-arrow,
  .app-sidebar--tablet-expanded .app-sidebar__status-text,
  .app-sidebar--tablet-expanded .app-sidebar__version {
    display: revert;
  }

  .app-sidebar--tablet-expanded .app-sidebar__item,
  .app-sidebar--tablet-expanded .app-sidebar__ai-entry {
    justify-content: flex-start;
    padding: 10px 14px;
    gap: 10px;
  }

  .app-sidebar--tablet-expanded .scene-switcher {
    flex-direction: row;
  }

  .app-sidebar--tablet-expanded .scene-switcher__btn {
    padding: 7px 6px;
  }
}


/* ══════════════════════════════════════════════════
   模式三：Desktop (>=1024px) — 固定 200px
   ══════════════════════════════════════════════════ */
@media (min-width: 1024px) {
  .app-sidebar--desktop {
    width: 200px;
    transform: translateX(0);
    padding: 16px 12px;
  }

  /* 桌面端收起模式 — 图标折叠 */
  .app-sidebar--collapsed {
    width: 56px;
    padding: 12px 6px;
    overflow: hidden;
  }
  .app-sidebar--collapsed .scene-switcher__label,
  .app-sidebar--collapsed .app-sidebar__label,
  .app-sidebar--collapsed .app-sidebar__ai-label,
  .app-sidebar--collapsed .app-sidebar__ai-arrow,
  .app-sidebar--collapsed .app-sidebar__status-text,
  .app-sidebar--collapsed .app-sidebar__version {
    display: none;
  }
  .app-sidebar--collapsed .app-sidebar__item,
  .app-sidebar--collapsed .app-sidebar__ai-entry {
    justify-content: center;
    padding: 10px 0;
    gap: 0;
  }
  .app-sidebar--collapsed .scene-switcher {
    flex-direction: column;
    gap: 4px;
    padding: 3px;
  }
  .app-sidebar--collapsed .scene-switcher__btn {
    padding: 7px;
    justify-content: center;
  }
}


/* ══════════════════════════════════════════════════
   亮色模式（舆情公关）
   ══════════════════════════════════════════════════ */
body.scene-operation .app-sidebar {
  background: rgba(255, 255, 255, 0.85);
  border-right-color: rgba(0, 0, 0, 0.06);
}

body.scene-operation .scene-switcher {
  background: rgba(0, 0, 0, 0.04);
  border-color: rgba(0, 0, 0, 0.06);
}
body.scene-operation .scene-switcher__btn {
  color: var(--text-secondary, #5e6673);
}
body.scene-operation .scene-switcher__btn:hover {
  color: var(--text-primary, #1e2329);
  background: rgba(0, 0, 0, 0.03);
}
body.scene-operation .scene-switcher__btn--investment.scene-switcher__btn--active {
  color: #c9a400;
  background: rgba(252, 213, 53, 0.08);
  border-color: rgba(252, 213, 53, 0.12);
  box-shadow: none;
}
body.scene-operation .scene-switcher__btn--operation.scene-switcher__btn--active {
  color: #0ab874;
  background: rgba(14, 203, 129, 0.08);
  border-color: rgba(14, 203, 129, 0.12);
  box-shadow: none;
}
body.scene-operation .app-sidebar__item {
  color: var(--text-secondary);
}
body.scene-operation .app-sidebar__item:hover {
  color: var(--text-primary);
  background: rgba(0, 0, 0, 0.04);
}
body.scene-operation .app-sidebar__item--active {
  color: var(--text-primary) !important;
  background: rgba(14, 203, 129, 0.08) !important;
  border-color: rgba(14, 203, 129, 0.12) !important;
  box-shadow: 0 0 16px rgba(14, 203, 129, 0.06) !important;
}
body.scene-operation .app-sidebar__footer {
  border-top-color: rgba(0, 0, 0, 0.06);
}
body.scene-operation .app-sidebar__ai-entry {
  color: #0ab874;
  background: rgba(14, 203, 129, 0.06);
  border-color: rgba(14, 203, 129, 0.12);
}
body.scene-operation .app-sidebar__ai-entry:hover {
  background: rgba(14, 203, 129, 0.12);
  border-color: rgba(14, 203, 129, 0.2);
  box-shadow: none;
}
body.scene-operation .app-sidebar__ai-arrow {
  color: #0ab874;
}

/* 亮色模式 - 移动端抽屉阴影 */
body.scene-operation .app-sidebar--mobile-open {
  box-shadow: 4px 0 24px rgba(0, 0, 0, 0.1);
}

/* 亮色模式 - 平板端 hover 展开阴影 */
body.scene-operation .app-sidebar--tablet-expanded {
  box-shadow: 4px 0 24px rgba(0, 0, 0, 0.1);
}

body.scene-investment .app-sidebar__item {
  color: #6b7280;
}
body.scene-investment .app-sidebar__item:hover {
  color: #1f2937;
  background: rgba(250, 176, 5, 0.08);
}
body.scene-investment .app-sidebar__item--active {
  color: #1f2937 !important;
  background: linear-gradient(135deg, rgba(250, 176, 5, 0.18), rgba(20, 184, 166, 0.08)) !important;
  border-color: rgba(250, 176, 5, 0.22) !important;
  box-shadow: 0 10px 24px rgba(250, 176, 5, 0.12) !important;
}
body.scene-investment .app-sidebar__footer {
  border-top-color: rgba(154, 104, 21, 0.1);
}
body.scene-investment .app-sidebar__ai-entry {
  color: #986400;
  background: rgba(250, 176, 5, 0.12);
  border-color: rgba(250, 176, 5, 0.22);
}
body.scene-investment .app-sidebar__ai-entry:hover {
  background: rgba(250, 176, 5, 0.18);
  border-color: rgba(250, 176, 5, 0.32);
  box-shadow: 0 12px 28px rgba(250, 176, 5, 0.12);
}
body.scene-investment .app-sidebar__status-text {
  color: #374151;
}
body.scene-investment .app-sidebar__version {
  color: #8a7244;
}
</style>
