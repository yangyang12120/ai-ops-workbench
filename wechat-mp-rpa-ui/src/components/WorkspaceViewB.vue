<template>
  <div class="workspace-b anim-fade-up">
    <GlassCard class="!p-8 text-center hover-lift card-accent-top card-accent-info" size="medium">
      <div class="inline-flex items-center gap-2 rounded-full px-4 py-1.5 mb-4"
           style="background: rgba(59,130,246,0.1); border: 1px solid rgba(59,130,246,0.2);">
        <svg class="w-4 h-4" style="color: #60a5fa;" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"/>
        </svg>
        <span class="text-xs font-semibold tracking-wider uppercase" style="color: #60a5fa;">Shared Workspace</span>
      </div>
      <h2 class="text-xl font-semibold text-white mb-2" style="letter-spacing: -0.02em;">共享工作区</h2>
      <p class="text-sm leading-relaxed max-w-md mx-auto text-secondary">
        这里是与团队成员协作的空间。共享资源、联合发布和跨账号管理功能即将上线。
      </p>

      <!-- 占位功能卡片 -->
      <div class="grid grid-cols-3 gap-4 mt-8 max-w-lg mx-auto">
        <div v-for="feature in features" :key="feature.label" class="glass-inset glass-inset-hover p-4 rounded-xl text-center">
          <div class="w-10 h-10 rounded-xl mx-auto mb-2 flex items-center justify-center" :style="{ background: feature.bg }">
            <span v-html="feature.icon" />
          </div>
          <p class="text-xs font-semibold text-white">{{ feature.label }}</p>
          <p class="text-[11px] mt-0.5 text-secondary">{{ feature.sub }}</p>
        </div>
      </div>
    </GlassCard>
  </div>
</template>

<script setup>
import GlassCard from './ui/GlassCard.vue'

const features = [
  { label: '共享资源库', sub: '多人共用素材', bg: 'rgba(59,130,246,0.1)', icon: '<svg class="w-5 h-5" style="color:#60a5fa" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/></svg>' },
  { label: '联合发布', sub: '跨账号编排', bg: 'var(--brand-glow)', icon: '<svg class="w-5 h-5" style="color:var(--brand)" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/></svg>' },
  { label: '权限管理', sub: '角色与审批', bg: 'rgba(16,185,129,0.1)', icon: '<svg class="w-5 h-5" style="color:#34d399" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>' },
]
</script>

<style scoped>
.workspace-b {
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding-top: 40px;
}
</style>
