<script setup>
/**
 * ImmersivePreview.vue
 * 全屏沉浸式预览组件（毛玻璃背景）
 * 支持图片预览 + PDF 在线查看（iframe）
 */
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'

const props = defineProps({
  show: { type: Boolean, default: false },
  /** 预览文件列表 { name, url, type }  type: 'image' | 'pdf' */
  files: { type: Array, default: () => [] },
  /** 当前激活索引 */
  currentIndex: { type: Number, default: 0 },
})

const emit = defineEmits(['close'])

const localIndex = ref(0)
const zoom = ref(1)

// 当外部 currentIndex 变化时同步
watch(() => props.currentIndex, (v) => { localIndex.value = v })
watch(() => props.show, (v) => { if (v) { localIndex.value = props.currentIndex; zoom.value = 1 } })

const currentFile = computed(() => props.files[localIndex.value] ?? null)
const isImage = computed(() => currentFile.value?.type === 'image')
const isPdf = computed(() => currentFile.value?.type === 'pdf')

const canPrev = computed(() => localIndex.value > 0)
const canNext = computed(() => localIndex.value < props.files.length - 1)

function close(e) {
  if (e.target === e.currentTarget) emit('close')
}

function prev() { if (canPrev.value) { localIndex.value--; zoom.value = 1 } }
function next() { if (canNext.value) { localIndex.value++; zoom.value = 1 } }

function zoomIn()  { zoom.value = Math.min(zoom.value + 0.25, 4) }
function zoomOut() { zoom.value = Math.max(zoom.value - 0.25, 0.5) }
function zoomReset() { zoom.value = 1 }

function onKeydown(e) {
  if (!props.show) return
  if (e.key === 'Escape')      emit('close')
  if (e.key === 'ArrowLeft')   prev()
  if (e.key === 'ArrowRight')  next()
  if (e.key === '+' || e.key === '=') zoomIn()
  if (e.key === '-')           zoomOut()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="preview-fade">
      <div v-if="show && files.length" class="preview-overlay" @click.self="close">
        <!-- 顶部工具栏 -->
        <div class="preview-toolbar">
          <div class="flex items-center gap-2">
            <span class="preview-toolbar__filename">{{ currentFile?.name ?? '' }}</span>
            <span class="preview-toolbar__counter">{{ localIndex + 1 }} / {{ files.length }}</span>
          </div>
          <div class="flex items-center gap-1.5">
            <!-- 缩放控制 -->
            <button v-if="isImage" class="preview-toolbar__btn" @click="zoomOut" title="缩小">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4"/></svg>
            </button>
            <button v-if="isImage" class="preview-toolbar__btn" style="min-width: 52px; font-size: 12px;" @click="zoomReset">
              {{ Math.round(zoom * 100) }}%
            </button>
            <button v-if="isImage" class="preview-toolbar__btn" @click="zoomIn" title="放大">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
            </button>
            <div class="w-px h-5 mx-1" style="background: rgba(255,255,255,0.1);" />
            <button class="preview-toolbar__btn" @click="emit('close')" title="关闭 (Esc)">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>
        </div>

        <!-- 内容区 -->
        <div class="preview-content">
          <!-- 图片预览 -->
          <img
            v-if="isImage && currentFile"
            :src="currentFile.url"
            :alt="currentFile.name"
            class="preview-image"
            :style="{ transform: `scale(${zoom})` }"
            draggable="false"
          />

          <!-- PDF 预览 -->
          <iframe
            v-else-if="isPdf && currentFile"
            :src="currentFile.url"
            class="preview-pdf"
            frameborder="0"
          />

          <!-- 不支持 -->
          <div v-else class="preview-empty">
            <svg class="w-12 h-12" style="color: rgba(148,163,184,0.3);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
            </svg>
            <p class="text-sm mt-2" style="color: rgba(148,163,184,0.5);">不支持预览此文件类型</p>
          </div>
        </div>

        <!-- 左右翻页 -->
        <button
          v-if="canPrev"
          class="preview-nav preview-nav--prev"
          @click="prev"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/></svg>
        </button>
        <button
          v-if="canNext"
          class="preview-nav preview-nav--next"
          @click="next"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
        </button>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.preview-overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}

/* 工具栏 */
.preview-toolbar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  background: rgba(10, 10, 15, 0.6);
  backdrop-filter: blur(20px);
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}
.preview-toolbar__filename {
  font-size: 13px;
  font-weight: 500;
  color: #e2e8f0;
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.preview-toolbar__counter {
  font-size: 11px;
  color: rgba(148, 163, 184, 0.5);
  margin-left: 10px;
  flex-shrink: 0;
}
.preview-toolbar__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.04);
  color: #94a3b8;
  cursor: pointer;
  transition: all 0.15s ease;
}
.preview-toolbar__btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #e2e8f0;
  border-color: rgba(255, 255, 255, 0.15);
  box-shadow: 0 0 16px rgba(240, 185, 11, 0.12);
}

/* 内容 */
.preview-content {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: 60px 80px;
  overflow: hidden;
}
.preview-image {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: 8px;
  transition: transform 0.2s ease;
  user-select: none;
}
.preview-pdf {
  width: 100%;
  height: 100%;
  border-radius: 8px;
  background: #1a1a2e;
}
.preview-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
}

/* 翻页按钮 */
.preview-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 44px;
  height: 44px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(10, 10, 15, 0.5);
  backdrop-filter: blur(12px);
  color: #94a3b8;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}
.preview-nav:hover {
  background: rgba(240, 185, 11, 0.15);
  border-color: rgba(240, 185, 11, 0.3);
  color: #e2e8f0;
  box-shadow: 0 0 20px rgba(240, 185, 11, 0.2);
}
.preview-nav--prev { left: 20px; }
.preview-nav--next { right: 20px; }

/* 动画 */
.preview-fade-enter-active,
.preview-fade-leave-active {
  transition: opacity 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}
.preview-fade-enter-active .preview-content,
.preview-fade-leave-active .preview-content {
  transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.3s;
}
.preview-fade-enter-from,
.preview-fade-leave-to { opacity: 0; }
.preview-fade-enter-from .preview-content,
.preview-fade-leave-to .preview-content {
  transform: scale(0.95);
  opacity: 0;
}
</style>
