<script setup>
import { computed, ref, watch } from 'vue'
import GlassCard from './ui/GlassCard.vue'
import ActionIcon from './ui/ActionIcon.vue'
import FileListPanel from './FileListPanel.vue'
import ImmersivePreview from './ImmersivePreview.vue'
import AiCockpit from './ai/AiCockpit.vue'
import { useWorkspaceStore } from '../stores/workspace.js'

const ws = useWorkspaceStore()
const pageTitle = computed(() => {
  if (ws.activeScene === 'operation' && ws.activePage === 'training-vault') return '档案库'
  if (ws.activeScene === 'operation' && ws.activePage === 'doc-editor') return '个人文档库'
  return '个人库'
})
const pageKicker = computed(() => (ws.activeScene === 'operation' && ws.activePage === 'training-vault' ? 'Archive Library' : 'My Files'))

const previewOpen = ref(false)
const previewFiles = ref([])
const previewIndex = ref(0)

const viewerOpen = ref(false)
const viewerUrl = ref('')
const viewerTitle = ref('')

const uploading = ref(false)
const uploadResult = ref(null)
const fileInputRef = ref(null)

function triggerUpload() {
  fileInputRef.value?.click()
}

async function onFilesSelected(event) {
  const files = event.target.files
  if (!files || files.length === 0) return

  uploading.value = true
  uploadResult.value = null

  try {
    const { success, fail } = await ws.uploadFiles(files)
    if (success > 0 && fail === 0) {
      uploadResult.value = { type: 'success', text: `${success} 个文件上传成功` }
    } else if (success > 0 && fail > 0) {
      uploadResult.value = { type: 'warn', text: `${success} 个成功，${fail} 个失败` }
    } else {
      uploadResult.value = { type: 'error', text: `${fail} 个文件上传失败` }
    }
    setTimeout(() => {
      uploadResult.value = null
    }, 3000)
  } catch {
    uploadResult.value = { type: 'error', text: '上传异常' }
  } finally {
    uploading.value = false
    if (fileInputRef.value) fileInputRef.value.value = ''
  }
}

function openFilePreview(file) {
  const typeMap = { image: 'image', pdf: 'pdf' }
  previewFiles.value = [{ name: file.name, url: file.url, type: typeMap[file.type] || 'other' }]
  previewIndex.value = 0
  previewOpen.value = true
}

function openFileViewer(file) {
  const url = file.viewUrl || `/api/v1/files/view?url=${encodeURIComponent(file.url || file.id)}`
  viewerUrl.value = url
  viewerTitle.value = file.name || '文件查看'
  viewerOpen.value = true
}

function openAiCockpit() {
  if (!ws.hasSelection) return
  ws.toggleAiCockpit(true)
}

watch(
  () => ws.selectedCount,
  (count) => {
    if (count === 0 && ws.aiCockpitOpen) {
      ws.toggleAiCockpit(false)
    }
  },
)
</script>

<template>
  <div class="files-view anim-fade-up">
    <GlassCard class="!p-6 card-accent-top card-accent-info">
      <div class="flex items-center justify-between mb-4">
        <div>
          <p class="kicker">{{ pageKicker }}</p>
          <h2 class="section-title">{{ pageTitle }}</h2>
        </div>
        <div class="flex items-center gap-2">
          <span
            v-if="ws.hasSelection"
            class="meta-pill !bg-yellow-500/10 !text-yellow-400 !border-yellow-500/20"
          >
            {{ ws.selectedCount }} 已选
          </span>

          <button
            class="upload-btn"
            :class="{ 'upload-btn--loading': uploading }"
            :disabled="uploading"
            @click="triggerUpload"
          >
            <svg
              v-if="!uploading"
              class="w-3.5 h-3.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
              />
            </svg>
            <svg v-else class="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            {{ uploading ? '上传中...' : '上传' }}
          </button>

          <input
            ref="fileInputRef"
            type="file"
            multiple
            class="hidden"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.jpg,.jpeg,.png,.gif,.webp"
            @change="onFilesSelected"
          />

          <button v-if="ws.hasSelection" class="ai-trigger-btn" @click="openAiCockpit">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"
              />
            </svg>
            AI 分析
          </button>

          <ActionIcon v-if="ws.hasSelection" tip="取消全选" size="sm" @click="ws.clearSelection()">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </ActionIcon>

          <ActionIcon
            v-if="ws.hasDeletableSelection"
            tip="删除选中"
            size="sm"
            variant="danger"
            @click="ws.deleteSelected()"
          >
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
              />
            </svg>
          </ActionIcon>

          <button class="btn-ghost-sm" @click="ws.fetchFiles()">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </button>
        </div>
      </div>

      <FileListPanel @preview="openFilePreview" @view="openFileViewer" />
    </GlassCard>

    <ImmersivePreview
      :show="previewOpen"
      :files="previewFiles"
      :current-index="previewIndex"
      @close="previewOpen = false"
    />

    <!-- 文档在线查看器 -->
    <Teleport to="body">
      <Transition name="preview-fade">
        <div v-if="viewerOpen" class="preview-overlay" @click.self="viewerOpen = false">
          <div class="preview-toolbar">
            <div class="flex items-center gap-2">
              <span class="preview-toolbar__filename">{{ viewerTitle }}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <a :href="viewerUrl" target="_blank" class="preview-toolbar__btn" title="新窗口打开">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>
              </a>
              <button class="preview-toolbar__btn" @click="viewerOpen = false" title="关闭">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
          </div>
          <div class="preview-content">
            <iframe :src="viewerUrl" class="preview-pdf" frameborder="0" />
          </div>
        </div>
      </Transition>
    </Teleport>

    <AiCockpit />

    <Transition name="upload-toast">
      <div v-if="uploadResult" class="upload-toast" :class="`upload-toast--${uploadResult.type}`">
        {{ uploadResult.text }}
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.files-view {
  max-width: 1000px;
}

/* ── 平板端 (768-1023px) ── */
@media (max-width: 1023px) {
  .files-view {
    max-width: 100%;
  }
}

/* ── 移动端 (<768px) ── */
@media (max-width: 767px) {
  .files-view {
    max-width: 100%;
  }
  /* 工具栏按钮换行 */
  .files-view .flex.items-center.gap-2 {
    flex-wrap: wrap;
    gap: 6px;
  }
  /* 上传 toast 位置调整 */
  .upload-toast {
    bottom: 16px;
    right: 16px;
    left: 16px;
  }
}

.upload-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  color: #fff;
  background: var(--brand, #f0b90b);
  border: 1px solid rgba(240, 185, 11, 0.3);
  cursor: pointer;
  transition: all 0.2s ease;
}

.upload-btn:hover:not(:disabled) {
  background: #e5ac00;
  transform: translateY(-1px);
  box-shadow: 0 4px 16px rgba(240, 185, 11, 0.25);
}

.upload-btn:active:not(:disabled) {
  transform: translateY(0);
}

.upload-btn--loading {
  opacity: 0.7;
  cursor: wait;
}

body.scene-operation .upload-btn {
  background: var(--color-success);
  border-color: rgba(14, 203, 129, 0.3);
}

body.scene-operation .upload-btn:hover:not(:disabled) {
  background: #0ab874;
  box-shadow: 0 4px 16px rgba(14, 203, 129, 0.2);
}

.upload-toast {
  position: fixed;
  bottom: 32px;
  right: 32px;
  z-index: 100;
  padding: 10px 20px;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 600;
  backdrop-filter: blur(12px);
}

.upload-toast--success {
  background: rgba(14, 203, 129, 0.15);
  color: var(--color-success);
  border: 1px solid rgba(14, 203, 129, 0.25);
}

.upload-toast--warn {
  background: rgba(240, 185, 11, 0.15);
  color: var(--brand);
  border: 1px solid rgba(240, 185, 11, 0.25);
}

.upload-toast--error {
  background: rgba(246, 70, 93, 0.15);
  color: var(--color-error);
  border: 1px solid rgba(246, 70, 93, 0.25);
}

.upload-toast-enter-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.upload-toast-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}

.upload-toast-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.upload-toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

.ai-trigger-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  color: #e2e8f0;
  background: linear-gradient(135deg, rgba(240, 185, 11, 0.2), rgba(212, 162, 10, 0.12));
  border: 1px solid rgba(240, 185, 11, 0.3);
  cursor: pointer;
  transition: all 0.2s ease;
  box-shadow: 0 0 20px rgba(240, 185, 11, 0.1);
}

.ai-trigger-btn:hover {
  background: linear-gradient(135deg, rgba(240, 185, 11, 0.3), rgba(212, 162, 10, 0.2));
  border-color: rgba(240, 185, 11, 0.5);
  box-shadow: 0 0 28px rgba(240, 185, 11, 0.2);
  transform: translateY(-1px);
}

.ai-trigger-btn:active {
  transform: translateY(0);
}

.ai-trigger-btn svg {
  color: var(--brand);
}
</style>
