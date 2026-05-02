<script setup>
/**
 * AppHeader.vue
 * 顶部毛玻璃导航栏 + 品牌标识 + 移动端汉堡菜单
 * + MD3 滚动联动阴影（elevation-0 ↔ elevation-2）
 */

import { useScrollElevation } from '../../composables/useScrollElevation.js'

defineEmits(['logout', 'toggle-sidebar'])

const { elevationClass, bindWindowScroll } = useScrollElevation()
bindWindowScroll()
</script>

<template>
  <header class="app-header anim-fade-in" :class="elevationClass">
    <div class="app-header__inner">
      <!-- 左：汉堡菜单（移动端）+ 品牌 -->
      <div class="flex items-center gap-3">
        <div class="app-header__brand">
          <span class="brand-pulse">
            <span class="brand-pulse__core" />
            <span class="brand-pulse__ring brand-pulse__ring--1" />
            <span class="brand-pulse__ring brand-pulse__ring--2" />
          </span>
          <span class="app-header__brand-text">XY Workspace</span>
        </div>
        <span class="hidden sm:block text-xs font-medium app-header__subtitle">个人智控中心</span>
      </div>

      <div class="app-header__actions">
        <button
          class="app-header__hamburger state-layer"
          @click="$emit('toggle-sidebar')"
          aria-label="切换导航菜单"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"/>
          </svg>
        </button>

        <!-- 右：退出 -->
        <button class="app-header__logout state-layer" @click="$emit('logout')">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/>
          </svg>
          <span class="hidden sm:inline">退出</span>
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.app-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 100;
  height: 56px;
  background: rgba(12, 26, 46, 0.7);
  backdrop-filter: blur(24px) saturate(200%);
  -webkit-backdrop-filter: blur(24px) saturate(200%);
  border-bottom: 1px solid rgba(240, 185, 11, 0.08);
  /* 阴影由 useScrollElevation 动态控制 */
  transition: box-shadow var(--duration-standard, 0.25s) var(--ease-standard, ease);
}

.app-header__inner {
  max-width: 1600px;
  margin: 0 auto;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  height: 100%;
}

.app-header__actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

/* 平板端增大内边距 */
@media (min-width: 768px) {
  .app-header__inner {
    padding: 0 20px;
  }
}

/* 桌面端恢复原始间距 */
@media (min-width: 1024px) {
  .app-header__inner {
    padding: 0 24px;
  }
}

/* ── 汉堡菜单按钮 ── */
.app-header__hamburger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 999px;
  color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid var(--border-subtle);
  cursor: pointer;
  transition: all 0.2s ease;
  flex-shrink: 0;
}
.app-header__hamburger:hover {
  color: var(--brand);
  background: rgba(240, 185, 11, 0.08);
  border-color: rgba(240, 185, 11, 0.2);
}
.app-header__hamburger:active {
  transform: scale(0.94);
}

.app-header__brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--brand-dim);
  border: 1px solid var(--brand-border);
}
.app-header__brand-text {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--brand);
}

/* ── 品牌脉冲光圈 ── */
.brand-pulse {
  position: relative;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.brand-pulse__core {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--brand);
  box-shadow: 0 0 8px var(--brand-glow);
  position: relative;
  z-index: 2;
}
.brand-pulse__ring {
  position: absolute;
  border-radius: 50%;
  border: 1.5px solid var(--brand-glow);
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
}
.brand-pulse__ring--1 {
  width: 16px;
  height: 16px;
  animation: pulse-ring 2.5s cubic-bezier(0.215, 0.61, 0.355, 1) infinite;
}
.brand-pulse__ring--2 {
  width: 20px;
  height: 20px;
  animation: pulse-ring 2.5s cubic-bezier(0.215, 0.61, 0.355, 1) 0.5s infinite;
  border-color: var(--brand-border);
}
@keyframes pulse-ring {
  0% { opacity: 1; transform: translate(-50%, -50%) scale(0.7); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.3); }
}

/* ── 退出按钮 ── */
.app-header__logout {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 10px;
  font-size: 14px;
  color: var(--text-secondary);
  background: transparent;
  border: 1px solid rgba(240, 185, 11, 0.1);
  cursor: pointer;
  transition: all 0.2s ease;
}
.app-header__logout:hover {
  color: var(--brand);
  background: rgba(240, 185, 11, 0.06);
  border-color: rgba(240, 185, 11, 0.18);
}

.app-header__subtitle {
  color: var(--text-tertiary);
}

/* ══════════════════════════════════════════════════
   亮色模式（舆情公关）
   ══════════════════════════════════════════════════ */
body.scene-operation .app-header {
  background: rgba(255, 255, 255, 0.88);
  border-bottom-color: rgba(0, 0, 0, 0.08);
}
body.scene-operation .app-header__brand {
  background: rgba(14, 203, 129, 0.06);
  border-color: rgba(14, 203, 129, 0.1);
}
body.scene-operation .app-header__brand-text {
  color: var(--color-success);
}
body.scene-operation .app-header__brand-pulse-core {
  background: var(--color-success);
  box-shadow: 0 0 8px rgba(14, 203, 129, 0.5);
}
body.scene-operation .app-header__subtitle {
  color: #2b3139;
  font-weight: 500;
}
body.scene-operation .app-header__logout {
  color: var(--text-secondary);
  border-color: rgba(0, 0, 0, 0.1);
  font-weight: 500;
}
body.scene-operation .app-header__logout:hover {
  color: var(--text-primary);
  background: rgba(0, 0, 0, 0.04);
  border-color: rgba(0, 0, 0, 0.15);
}

/* 亮色模式汉堡按钮 */
body.scene-operation .app-header__hamburger {
  color: var(--text-secondary);
  border-color: rgba(0, 0, 0, 0.1);
}
body.scene-operation .app-header__hamburger:hover {
  color: var(--text-primary);
  background: rgba(0, 0, 0, 0.04);
  border-color: rgba(0, 0, 0, 0.15);
}

body.scene-investment .app-header {
  background: rgba(255, 251, 241, 0.84);
  border-bottom-color: rgba(154, 104, 21, 0.12);
}
body.scene-investment .app-header__brand {
  background: rgba(250, 176, 5, 0.12);
  border-color: rgba(250, 176, 5, 0.22);
}
body.scene-investment .app-header__subtitle,
body.scene-investment .app-header__logout,
body.scene-investment .app-header__hamburger {
  color: #6f5a30;
}
body.scene-investment .app-header__logout,
body.scene-investment .app-header__hamburger {
  border-color: rgba(154, 104, 21, 0.14);
}
body.scene-investment .app-header__logout:hover,
body.scene-investment .app-header__hamburger:hover {
  color: #9a6b00;
  background: rgba(250, 176, 5, 0.12);
  border-color: rgba(250, 176, 5, 0.28);
}
</style>
