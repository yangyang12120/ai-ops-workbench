<script setup>
/**
 * BottomNavBar.vue
 * 移动端底部导航栏 — MD3 Navigation Bar 风格
 *
 * 特性：
 *   - 固定底部，玻璃拟态背景 + 品牌色激活指示条
 *   - 仅移动端显示（<768px）
 *   - 使用 state-layer + elevation-3
 *   - 安全区适配（iPhone 刘海屏）
 */
import { computed } from 'vue'
import { useWorkspaceStore } from '../../stores/workspace.js'

const ws = useWorkspaceStore()

/** 当前场景的导航项（最多显示 5 个，避免拥挤） */
const navItems = computed(() => {
  const items = ws.sceneNav || []
  return items.slice(0, 5)
})

/** 判断是否激活 */
function isActive(key) {
  return ws.activePage === key
}

/** 点击导航项 */
function onNavClick(key) {
  ws.setPage(key)
}
</script>

<template>
  <nav
    v-if="navItems.length"
    class="bottom-nav-bar elevation-3"
    role="navigation"
    aria-label="底部导航"
  >
    <button
      v-for="item in navItems"
      :key="item.key"
      class="bottom-nav-bar__item state-layer state-layer--brand"
      :class="{ 'bottom-nav-bar__item--active': isActive(item.key) }"
      @click="onNavClick(item.key)"
    >
      <!-- 激活指示条 -->
      <span class="bottom-nav-bar__indicator" />
      <!-- 图标区 -->
      <span class="bottom-nav-bar__icon">
        <!-- Dashboard -->
        <svg v-if="item.icon === 'dashboard'" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 5a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM14 5a1 1 0 011-1h4a1 1 0 011 1v2a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zM14 12a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1h-4a1 1 0 01-1-1v-7z"/>
        </svg>
        <!-- Pipeline -->
        <svg v-else-if="item.icon === 'pipeline'" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2"/>
        </svg>
        <!-- Cover -->
        <svg v-else-if="item.icon === 'cover'" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
        </svg>
        <!-- Files -->
        <svg v-else-if="item.icon === 'files'" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/>
        </svg>
        <!-- 公众号排版 -->
        <svg v-else-if="item.icon === 'wechat-publish'" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M2.25 12.76c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.184-4.183a1.14 1.14 0 01.778-.332 48.294 48.294 0 005.83-.498c1.585-.233 2.708-1.626 2.708-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z"/>
        </svg>
        <!-- 任务看板 -->
        <svg v-else-if="item.icon === 'kanban'" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z"/>
        </svg>
        <!-- 业务管理类 -->
        <svg v-else-if="item.icon === 'pr-management'" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4.5 6.75A2.25 2.25 0 016.75 4.5h10.5A2.25 2.25 0 0119.5 6.75v10.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 17.25V6.75z"/>
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M8.25 9h7.5M8.25 12h7.5M8.25 15h4.5"/>
        </svg>
        <!-- 个人文档库 -->
        <svg v-else-if="item.icon === 'doc-editor'" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"/>
        </svg>
        <!-- AI 流程引擎 -->
        <svg v-else-if="item.icon === 'sop-engine'" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.25 2.25 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z"/>
        </svg>
        <!-- 档案库 -->
        <svg v-else-if="item.icon === 'training-vault'" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25"/>
        </svg>
        <!-- 危机雷达 -->
        <svg v-else-if="item.icon === 'crisis-radar'" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/>
        </svg>
        <!-- Fallback -->
        <svg v-else class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"/>
        </svg>
      </span>
      <!-- 标签 -->
      <span class="bottom-nav-bar__label">{{ item.shortLabel || item.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.bottom-nav-bar {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: var(--z-header, 100);
  height: var(--bottom-nav-height, 56px);
  display: flex;
  align-items: stretch;
  justify-content: space-around;
  padding: 0 8px;
  background: rgba(10, 10, 15, 0.7);
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  /* 安全区适配 */
  padding-bottom: env(safe-area-inset-bottom, 0px);
}

.bottom-nav-bar__item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 6px 0;
  color: var(--text-tertiary);
  background: transparent;
  border: none;
  cursor: pointer;
  position: relative;
  min-width: 48px; /* 触控友好 */
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: color var(--duration-short, 0.15s) var(--ease-standard, ease);
}

.bottom-nav-bar__label {
  font-size: var(--text-xs, 11px);
  font-weight: var(--weight-medium, 500);
  line-height: 1.2;
  transition: color var(--duration-short, 0.15s) var(--ease-standard, ease);
}

/* ── 激活指示条 ── */
.bottom-nav-bar__indicator {
  position: absolute;
  top: 4px;
  left: 50%;
  transform: translateX(-50%);
  width: 0;
  height: 3px;
  border-radius: 0 0 3px 3px;
  background: var(--brand);
  transition: width var(--duration-standard, 0.25s) var(--ease-emphasis, ease);
}

.bottom-nav-bar__item--active .bottom-nav-bar__indicator {
  width: 32px;
}

.bottom-nav-bar__item--active {
  color: var(--brand);
}

.bottom-nav-bar__item--active .bottom-nav-bar__icon {
  transform: scale(1.08);
  transition: transform var(--duration-standard, 0.25s) var(--ease-spring, ease);
}

.bottom-nav-bar__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform var(--duration-short, 0.15s) var(--ease-standard, ease);
}

/* ══════════════════════════════════════════════════
   亮色模式（舆情公关）
   ══════════════════════════════════════════════════ */
body.scene-operation .bottom-nav-bar {
  background: rgba(255, 255, 255, 0.88);
  border-top-color: rgba(0, 0, 0, 0.08);
}

body.scene-operation .bottom-nav-bar__item {
  color: var(--text-tertiary);
}

body.scene-operation .bottom-nav-bar__item--active {
  color: var(--brand);
}

/* ── 仅移动端显示 ── */
@media (min-width: 768px) {
  .bottom-nav-bar {
    display: none;
  }
}
</style>
