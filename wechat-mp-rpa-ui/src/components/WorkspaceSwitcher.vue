<script setup>
/**
 * WorkspaceSwitcher.vue
 * 顶部工作空间切换器
 *
 * 点击"切换到朋友板块"→ 调用 store.switchWorkspace()
 * → store 自动更新 activeUserId
 * → 所有用了 workspace store 的组件响应式更新
 */
import { useWorkspaceStore } from '../stores/workspace.js'

const store = useWorkspaceStore()
</script>

<template>
  <div class="workspace-switcher">
    <!-- 切换标签组 -->
    <div class="ws-tabs" role="tablist" aria-label="工作空间切换">
      <button
        v-for="profile in store.allProfiles"
        :key="profile.id"
        role="tab"
        :aria-selected="store.activeUserId === profile.id"
        :class="['ws-tab', { 'ws-tab--active': store.activeUserId === profile.id }]"
        :disabled="store.loading"
        @click="store.switchWorkspace(profile.id)"
      >
        <!-- 头像圈 -->
        <span
          class="ws-avatar"
          :style="{ background: `linear-gradient(135deg, ${profile.color}, #0ea5e9)` }"
        >{{ profile.avatar }}</span>

        <!-- 标签文字 -->
        <span class="ws-label">{{ profile.label }}</span>

        <!-- 活跃指示点 -->
        <span v-if="store.activeUserId === profile.id" class="ws-active-dot"></span>
      </button>
    </div>

    <!-- 加载遮罩提示（切换中） -->
    <Transition name="fade">
      <span v-if="store.loading" class="ws-loading">
        <svg class="spin" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3"
                  stroke-dasharray="31.4" stroke-dashoffset="10"/>
        </svg>
        切换中…
      </span>
    </Transition>
  </div>
</template>

<style scoped>
/* ── 容器 ── */
.workspace-switcher {
  display: flex;
  align-items: center;
  gap: 10px;
}

/* ── 标签组底盘 ── */
.ws-tabs {
  display: flex;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 12px;
  padding: 3px;
  gap: 2px;
}

/* ── 单个标签 ── */
.ws-tab {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 14px 5px 6px;
  border-radius: 9px;
  border: 1px solid transparent;
  font-size: 14px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.45);
  background: transparent;
  cursor: pointer;
  transition: all 0.22s ease;
  user-select: none;
  white-space: nowrap;
}

.ws-tab:hover:not(:disabled) {
  color: rgba(255, 255, 255, 0.75);
  background: rgba(255, 255, 255, 0.06);
}

.ws-tab:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* ── 活跃态 ── */
.ws-tab--active {
  background: rgba(240, 185, 11, 0.25);
  border-color: rgba(240, 185, 11, 0.35);
  color: #fcd535;
  box-shadow: 0 2px 12px rgba(240, 185, 11, 0.2);
}

/* ── 头像圈 ── */
.ws-avatar {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  color: #fff;
  flex-shrink: 0;
}

/* ── 活跃指示点 ── */
.ws-active-dot {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--brand);
  box-shadow: 0 0 6px var(--brand);
}

/* ── 切换中提示 ── */
.ws-loading {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.35);
}

.spin {
  width: 14px;
  height: 14px;
  color: var(--brand);
  animation: rotate 0.8s linear infinite;
}

@keyframes rotate {
  to { transform: rotate(360deg); }
}

/* ── 淡入淡出 ── */
.fade-enter-active,
.fade-leave-active { transition: opacity 0.2s; }
.fade-enter-from,
.fade-leave-to     { opacity: 0; }
</style>
