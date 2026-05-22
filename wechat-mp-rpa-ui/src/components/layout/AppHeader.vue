<script setup>
/**
 * AppHeader.vue
 * 顶部毛玻璃导航栏 + 品牌标识
 * + MD3 滚动联动阴影（elevation-0 ↔ elevation-2）
 */

import { useScrollElevation } from '../../composables/useScrollElevation.js'
import { useWorkspaceStore } from '../../stores/workspace.js'
import { SCENE_OPTIONS } from '../../workspaceRegistry.js'

defineEmits(['logout'])

const ws = useWorkspaceStore()
const { elevationClass, bindWindowScroll } = useScrollElevation()
bindWindowScroll()
</script>

<template>
  <header class="app-header anim-fade-in" :class="elevationClass">
    <div class="app-header__inner">
      <!-- 左：品牌 -->
      <div class="app-header__leading">
        <div class="app-header__brand">
          <span class="brand-pulse">
            <span class="brand-pulse__core" />
            <span class="brand-pulse__ring brand-pulse__ring--1" />
            <span class="brand-pulse__ring brand-pulse__ring--2" />
          </span>
          <span class="app-header__brand-text">XY Workspace</span>
        </div>
        <div class="app-header__page">
          <span class="app-header__crumb">{{ ws.sceneConfig.label }}</span>
          <span class="app-header__crumb-divider">/</span>
          <span class="app-header__crumb app-header__crumb--strong">{{ ws.activePageConfig.label }}</span>
          <span class="app-header__subtitle">{{ ws.activePageConfig.subtitle || '个人智控中心' }}</span>
        </div>
      </div>

      <div class="app-header__scene-tabs" role="tablist" aria-label="工作场景切换">
        <button
          v-for="scene in SCENE_OPTIONS"
          :key="scene.key"
          type="button"
          class="app-header__scene-tab state-layer"
          :class="{ 'app-header__scene-tab--active': ws.activeScene === scene.key }"
          role="tab"
          :aria-selected="ws.activeScene === scene.key"
          @click="ws.setScene(scene.key)"
        >
          <span class="app-header__scene-eyebrow">{{ scene.eyebrow }}</span>
          <span class="app-header__scene-label">{{ scene.label }}</span>
        </button>
      </div>

      <!-- 右：退出 -->
      <button class="app-header__logout state-layer" @click="$emit('logout')">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/>
        </svg>
        <span class="hidden sm:inline">退出</span>
      </button>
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
  background: var(--bg-panel-glass, rgba(255, 251, 245, 0.88));
  backdrop-filter: blur(24px) saturate(200%);
  -webkit-backdrop-filter: blur(24px) saturate(200%);
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
  transition: box-shadow var(--duration-standard, 0.25s) var(--ease-standard, ease);
}

.app-header__inner {
  max-width: 1600px;
  margin: 0 auto;
  width: 100%;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 16px;
  height: 100%;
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

.app-header__leading {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1 1 360px;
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

.app-header__page {
  min-width: 0;
  display: grid;
  grid-template-columns: max-content max-content minmax(0, max-content);
  align-items: center;
  column-gap: 6px;
  row-gap: 1px;
}

.app-header__crumb,
.app-header__crumb-divider {
  color: var(--text-tertiary);
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
}

.app-header__crumb--strong {
  color: var(--text-primary);
}

.app-header__subtitle {
  grid-column: 1 / -1;
  min-width: 0;
  max-width: 520px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-tertiary);
  font-size: 12px;
  line-height: 1.3;
}

.app-header__scene-tabs {
  flex: 0 1 auto;
  display: none;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.44);
  border: 1px solid rgba(0, 0, 0, 0.06);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5);
}

.app-header__scene-tab {
  display: grid;
  gap: 1px;
  min-width: 112px;
  padding: 6px 12px;
  border: 1px solid transparent;
  border-radius: 12px;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  text-align: left;
  transition: color 0.2s ease, background 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
}

.app-header__scene-tab:hover {
  color: var(--text-primary);
  background: rgba(0, 0, 0, 0.04);
}

.app-header__scene-tab--active {
  color: var(--text-primary);
  background: var(--brand-dim, rgba(217, 119, 6, 0.08));
  border-color: var(--brand-border, rgba(217, 119, 6, 0.15));
}

.app-header__scene-eyebrow {
  color: var(--text-tertiary);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.12em;
  line-height: 1;
  text-transform: uppercase;
}

.app-header__scene-label {
  font-size: 13px;
  font-weight: 700;
  line-height: 1.15;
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
  border: 1px solid rgba(0, 0, 0, 0.08);
  cursor: pointer;
  transition: all 0.2s ease;
}
.app-header__logout:hover {
  color: var(--brand);
  background: var(--brand-dim);
  border-color: var(--brand-border);
}

/* ══════════════════════════════════════════════════
   亮色模式（舆情公关）
   ══════════════════════════════════════════════════ */
body.scene-operation .app-header {
  background: var(--bg-panel-glass, rgba(250, 251, 252, 0.9));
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
body.scene-operation .app-header__crumb--strong,
body.scene-operation .app-header__subtitle {
  color: #2b3139;
  font-weight: 500;
}
body.scene-operation .app-header__scene-tabs {
  background: rgba(255, 255, 255, 0.72);
  border-color: rgba(0, 0, 0, 0.08);
}
body.scene-operation .app-header__scene-tab--active {
  background: rgba(14, 203, 129, 0.08);
  border-color: rgba(14, 203, 129, 0.14);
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

@media (max-width: 900px) {
  .app-header__subtitle,
  .app-header__crumb,
  .app-header__crumb-divider {
    display: none;
  }

  .app-header__page {
    display: none;
  }

  .app-header__scene-tab {
    min-width: 84px;
    text-align: center;
  }

  .app-header__scene-eyebrow {
    display: none;
  }
}

@media (min-width: 1024px) {
  .app-header__scene-tabs {
    display: inline-flex;
  }
}

@media (max-width: 640px) {
  .app-header__inner {
    gap: 8px;
    padding: 0 10px;
  }

  .app-header__brand {
    padding: 4px 8px;
  }

  .app-header__brand-text {
    display: none;
  }

  .app-header__scene-tab {
    min-width: 0;
    flex: 1;
    padding: 7px 8px;
  }
}

</style>
