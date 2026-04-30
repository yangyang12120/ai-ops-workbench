<script setup>
/**
 * AppSidebar.vue
 * 左侧导航边栏 — 场景隔离式导航 + AI 助理常驻入口
 * 切换场景 = 切换整棵导航树
 */
import { computed } from 'vue'
import { useWorkspaceStore } from '../stores/workspace.js'

const ws = useWorkspaceStore()
const emit = defineEmits(['open-ai-panel'])

/** 当前场景的导航项 */
const navItems = computed(() =>
  (ws.sceneNav || []).map(p => ({
    ...p,
    active: ws.activePage === p.key,
  }))
)
</script>

<template>
  <aside class="app-sidebar">
    <!-- 场景切换器 -->
    <div v-if="!ws.lockedScene" class="scene-switcher">
      <button
        v-for="scene in [ws.SCENES.investment, ws.SCENES.operation]"
        :key="scene.key"
        class="scene-switcher__btn"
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
    <nav :key="ws.activeScene" class="app-sidebar__nav">
      <button
        v-for="item in navItems"
        :key="item.key"
        class="app-sidebar__item"
        :class="{ 'app-sidebar__item--active': item.active }"
        @click="ws.setPage(item.key)"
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
          <!-- LRC -->
          <svg v-else-if="item.icon === 'lrc'" class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 9l10.5-3m0 0v10.5M19.5 6L9 9m0 0v8.25A2.25 2.25 0 016.75 19.5h0A2.25 2.25 0 014.5 17.25h0A2.25 2.25 0 016.75 15h.75A1.5 1.5 0 009 13.5V9z"/>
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
      <button class="app-sidebar__ai-entry" @click="emit('open-ai-panel')">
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
  font-size: 11px;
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
  color: #0ecb81;
  background: rgba(14, 203, 129, 0.12);
  border-color: rgba(14, 203, 129, 0.2);
  box-shadow: 0 0 16px rgba(14, 203, 129, 0.08);
}
.scene-switcher__icon { display: flex; align-items: center; }
.scene-switcher__label { letter-spacing: 0.02em; }

/* ── 侧边栏容器 ── */
.app-sidebar {
  position: fixed;
  top: 56px;
  left: 0;
  bottom: 0;
  width: 200px;
  z-index: 50;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 16px 12px;
  background: rgba(0, 0, 0, 0.25);
  backdrop-filter: blur(20px) saturate(140%);
  -webkit-backdrop-filter: blur(20px) saturate(140%);
  border-right: 1px solid rgba(255, 255, 255, 0.06);
}

/* ── 导航列表 ── */
.app-sidebar__nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.app-sidebar__item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 500;
  color: rgba(148, 163, 184, 0.6);
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
  width: 100%;
  user-select: none;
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

.app-sidebar__label { flex: 1; }

/* ── 导航切换过渡 ── */
.nav-switch-enter-active { transition: opacity 0.15s ease, transform 0.15s ease; }
.nav-switch-leave-active { transition: opacity 0.1s ease, transform 0.1s ease; }
.nav-switch-enter-from { opacity: 0; transform: translateX(-6px); }
.nav-switch-leave-to { opacity: 0; transform: translateX(6px); }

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
  font-size: 13px;
  font-weight: 500;
  color: var(--brand, #fcd535);
  background: var(--brand-dim, rgba(252, 213, 53, 0.08));
  border: 1px solid var(--brand-border, rgba(252, 213, 53, 0.15));
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
  width: 100%;
  user-select: none;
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
  background: #0ecb81;
  box-shadow: 0 0 6px rgba(14, 203, 129, 0.5);
}
.app-sidebar__status-text {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-primary, #eaecef);
}
.app-sidebar__version {
  display: block;
  margin-top: 4px;
  font-size: 9px;
  color: var(--text-secondary, #848e9c);
  opacity: 0.5;
}

/* ══════════════════════════════════════════════════
   亮色模式（舆情公关）
   ══════════════════════════════════════════════════ */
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
</style>
