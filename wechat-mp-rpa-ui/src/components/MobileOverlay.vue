<script setup>
/**
 * MobileOverlay.vue
 * 移动端侧滑抽屉遮罩层
 *
 * - 半透明遮罩，点击关闭抽屉
 * - 支持 v-model:visible
 * - 带渐入渐出动画
 * - 打开时锁定 body 滚动
 */
import { watch, onUnmounted } from 'vue'

const props = defineProps({
  visible: { type: Boolean, default: false },
})

const emit = defineEmits(['update:visible'])

function close() {
  emit('update:visible', false)
}

function onKeydown(e) {
  if (e.key === 'Escape' && props.visible) {
    close()
  }
}

// 打开时锁定 body 滚动，关闭时恢复
watch(() => props.visible, (v) => {
  if (v) {
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeydown)
  } else {
    document.body.style.overflow = ''
    document.removeEventListener('keydown', onKeydown)
  }
}, { immediate: true })

onUnmounted(() => {
  document.body.style.overflow = ''
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Transition name="overlay-fade">
    <div
      v-if="visible"
      class="mobile-overlay"
      @click="close"
      aria-hidden="true"
    />
  </Transition>
</template>

<style scoped>
.mobile-overlay {
  position: fixed;
  inset: 0;
  z-index: 800; /* --z-drawer */
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  cursor: pointer;
}

/* 亮色模式遮罩 */
body.scene-operation .mobile-overlay {
  background: rgba(0, 0, 0, 0.3);
}

/* 遮罩渐入渐出 */
.overlay-fade-enter-active {
  transition: opacity 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}
.overlay-fade-leave-active {
  transition: opacity 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}
.overlay-fade-enter-from,
.overlay-fade-leave-to {
  opacity: 0;
}
</style>
