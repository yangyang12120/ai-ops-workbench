<script setup>
/**
 * AppHeader.vue
 * 顶部毛玻璃导航栏 + 品牌标识
 */
</script>

<template>
  <header class="app-header">
    <div class="max-w-[1600px] mx-auto w-full flex items-center justify-between px-6 h-full">
      <!-- 左：品牌 -->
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

      <!-- 中：留空给边栏按钮（或可放搜索） -->

      <!-- 右：退出 -->
      <button class="app-header__logout" @click="$emit('logout')">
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
  background: rgba(10, 10, 15, 0.6);
  backdrop-filter: blur(24px) saturate(200%);
  -webkit-backdrop-filter: blur(24px) saturate(200%);
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.app-header__brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(240, 185, 11, 0.1);
  border: 1px solid rgba(240, 185, 11, 0.2);
}
.app-header__brand-text {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #F0B90B;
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
  background: #F0B90B;
  box-shadow: 0 0 8px rgba(240, 185, 11, 0.6);
  position: relative;
  z-index: 2;
}
.brand-pulse__ring {
  position: absolute;
  border-radius: 50%;
  border: 1.5px solid rgba(240, 185, 11, 0.4);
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
  border-color: rgba(240, 185, 11, 0.2);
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
  font-size: 13px;
  color: rgba(148, 163, 184, 0.7);
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: all 0.2s ease;
}
.app-header__logout:hover {
  color: #cbd5e1;
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.14);
}

.app-header__subtitle {
  color: rgba(148, 163, 184, 0.6);
}

/* ── 亮色模式 ── */
body.scene-operation .app-header {
  background: rgba(255, 255, 255, 0.88);
  border-bottom-color: rgba(0, 0, 0, 0.08);
}
body.scene-operation .app-header__brand {
  background: rgba(14, 203, 129, 0.06);
  border-color: rgba(14, 203, 129, 0.1);
}
body.scene-operation .app-header__brand-text {
  color: #0ecb81;
}
body.scene-operation .app-header__brand-pulse-core {
  background: #0ecb81;
  box-shadow: 0 0 8px rgba(14, 203, 129, 0.5);
}
body.scene-operation .app-header__subtitle {
  color: #2b3139;
  font-weight: 500;
}
body.scene-operation .app-header__logout {
  color: #474d56;
  border-color: rgba(0, 0, 0, 0.1);
  font-weight: 500;
}
body.scene-operation .app-header__logout:hover {
  color: #1e2329;
  background: rgba(0, 0, 0, 0.04);
  border-color: rgba(0, 0, 0, 0.15);
}
</style>
