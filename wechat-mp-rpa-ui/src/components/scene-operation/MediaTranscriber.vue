<script setup>
/**
 * MediaTranscriber.vue
 * 媒体转写工具 — 音频/视频上传 → LRC 歌词 + 文字转写
 *
 * 后端接口: POST /api/v1/media/lrc
 * 支持: mp3, wav, m4a, mp4, avi, mov, mkv 等
 */
import { ref, computed } from 'vue'
import GlassCard from '../ui/GlassCard.vue'

const fileInputRef = ref(null)
const dragover = ref(false)
const uploading = ref(false)
const result = ref(null)
const error = ref('')
const selectedFile = ref(null)

const acceptTypes = '.mp3,.wav,.m4a,.aac,.ogg,.flac,.wma,.mp4,.avi,.mov,.mkv,.webm,.3gp'

function triggerSelect() {
  fileInputRef.value?.click()
}

function onFileChange(e) {
  const file = e.target.files?.[0]
  if (file) {
    selectedFile.value = file
    result.value = null
    error.value = ''
  }
}

function onDrop(e) {
  e.preventDefault()
  dragover.value = false
  const file = e.dataTransfer.files?.[0]
  if (file) {
    selectedFile.value = file
    result.value = null
    error.value = ''
  }
}

function clearFile() {
  selectedFile.value = null
  result.value = null
  error.value = ''
  if (fileInputRef.value) fileInputRef.value.value = ''
}

async function startTranscribe() {
  if (!selectedFile.value) return
  uploading.value = true
  error.value = ''
  result.value = null

  try {
    const formData = new FormData()
    formData.append('file', selectedFile.value)
    const res = await fetch('/api/v1/media/lrc', {
      method: 'POST',
      body: formData,
    })
    const data = await res.json()
    if (data.ok) {
      result.value = data
    } else {
      error.value = data.error || '转写失败'
    }
  } catch (err) {
    error.value = err.message || '网络错误'
  } finally {
    uploading.value = false
  }
}

function downloadLrc() {
  if (!result.value?.lrc) return
  const blob = new Blob([result.value.lrc], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = result.value.lrcFilename || 'transcription.lrc'
  a.click()
  URL.revokeObjectURL(url)
}

function copyText() {
  if (!result.value?.text) return
  navigator.clipboard.writeText(result.value.text).catch(() => {})
}

const fileSize = computed(() => {
  if (!selectedFile.value) return ''
  const bytes = selectedFile.value.size
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
})
</script>

<template>
  <GlassCard class="!p-6 card-accent-top card-accent-info">
    <div class="mb-4">
      <p class="kicker">Media Transcription</p>
      <h2 class="section-title">媒体转写</h2>
      <p class="section-copy mt-1">上传音频或视频文件，自动转写为文字并生成 LRC 歌词文件。</p>
    </div>

    <!-- 拖拽上传区 -->
    <div
      class="mt-dropzone"
      :class="{ 'mt-dropzone--active': dragover, 'mt-dropzone--has-file': selectedFile }"
      @dragover.prevent="dragover = true"
      @dragleave="dragover = false"
      @drop="onDrop"
      @click="triggerSelect"
    >
      <input
        ref="fileInputRef"
        type="file"
        :accept="acceptTypes"
        class="hidden"
        @change="onFileChange"
      />

      <template v-if="!selectedFile">
        <svg class="w-10 h-10 text-tertiary mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"/>
        </svg>
        <p class="text-sm font-medium text-secondary mb-1">点击或拖拽上传媒体文件</p>
        <p class="text-xs text-tertiary">支持 MP3、WAV、M4A、MP4、AVI、MOV 等格式</p>
      </template>

      <template v-else>
        <div class="mt-file-info">
          <svg class="w-8 h-8" :class="selectedFile.type.startsWith('video') ? 'text-purple-400' : 'text-cyan-400'" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path v-if="selectedFile.type.startsWith('video')" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/>
            <path v-else stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2z"/>
          </svg>
          <div>
            <p class="text-sm font-semibold text-primary truncate max-w-[240px]">{{ selectedFile.name }}</p>
            <p class="text-xs text-tertiary">{{ fileSize }}</p>
          </div>
          <button class="mt-clear-btn" @click.stop="clearFile" title="移除">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
      </template>
    </div>

    <!-- 操作按钮 -->
    <div class="mt-4 flex items-center gap-3">
      <button
        class="btn-primary"
        :disabled="!selectedFile || uploading"
        @click="startTranscribe"
      >
        <span v-if="uploading" class="flex items-center gap-2">
          <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
          转写中…
        </span>
        <span v-else>开始转写</span>
      </button>
      <button v-if="selectedFile && !uploading" class="btn-ghost" @click="clearFile">清除</button>
    </div>

    <!-- 错误提示 -->
    <Transition name="lv-err">
      <div v-if="error" class="mt-error mt-4">
        <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        {{ error }}
      </div>
    </Transition>

    <!-- 转写结果 -->
    <Transition name="fade-slide">
      <div v-if="result" class="mt-result mt-5">
        <!-- 结果头部 -->
        <div class="mt-result__header">
          <div>
            <p class="text-xs font-semibold text-tertiary uppercase tracking-wider mb-1">转写完成</p>
            <p class="text-sm font-medium text-primary">{{ result.filename }}</p>
            <p v-if="result.model" class="text-xs text-tertiary mt-0.5">模型: {{ result.model }} · 类型: {{ result.sourceType }}</p>
          </div>
          <div class="flex items-center gap-2">
            <button class="btn-ghost-sm" @click="copyText" title="复制文字">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
              复制文字
            </button>
            <button class="btn-primary-sm" @click="downloadLrc" v-if="result.lrc">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
              下载 LRC
            </button>
          </div>
        </div>

        <!-- 文字转写 -->
        <div class="mt-result__section">
          <p class="text-xs font-semibold text-secondary mb-2">转写文字</p>
          <div class="glass-inset p-4 max-h-[200px] overflow-y-auto">
            <pre class="text-sm text-primary whitespace-pre-wrap leading-relaxed">{{ result.text }}</pre>
          </div>
        </div>

        <!-- LRC 预览 -->
        <div v-if="result.lrc" class="mt-result__section">
          <p class="text-xs font-semibold text-secondary mb-2">LRC 歌词预览</p>
          <div class="glass-inset p-4 max-h-[200px] overflow-y-auto">
            <pre class="text-xs text-secondary whitespace-pre-wrap font-mono leading-relaxed">{{ result.lrc }}</pre>
          </div>
        </div>
      </div>
    </Transition>
  </GlassCard>
</template>

<style scoped>
.mt-dropzone {
  border: 2px dashed var(--border-subtle);
  border-radius: 16px;
  padding: 32px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  cursor: pointer;
  transition: all 0.25s ease;
  min-height: 140px;
}
.mt-dropzone:hover {
  border-color: var(--brand-border);
  background: var(--brand-dim);
}
.mt-dropzone--active {
  border-color: var(--brand);
  background: var(--brand-dim);
  transform: scale(1.01);
}
.mt-dropzone--has-file {
  border-style: solid;
  border-color: var(--border-subtle);
  padding: 16px 20px;
  min-height: auto;
}

.mt-file-info {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
}

.mt-clear-btn {
  margin-left: auto;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: none;
  background: transparent;
  color: var(--text-tertiary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}
.mt-clear-btn:hover {
  background: var(--color-danger-dim);
  color: var(--color-danger);
}

.btn-primary-sm {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  color: #fff;
  background: var(--brand);
  border: 1px solid var(--brand-border);
  cursor: pointer;
  transition: all 0.2s ease;
}
.btn-primary-sm:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 16px var(--brand-glow);
}

.mt-error {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--color-danger-dim);
  border: 1px solid rgba(246,70,93,0.2);
  color: var(--color-error);
  font-size: 14px;
}

.mt-result__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.mt-result__section {
  margin-top: 12px;
}

.lv-err-enter-active { animation: errShake 0.45s cubic-bezier(0.16, 1, 0.3, 1); }
.lv-err-leave-active { transition: opacity 0.2s ease, transform 0.2s ease; }
.lv-err-leave-to { opacity: 0; transform: translateY(-4px); }
@keyframes errShake {
  0%   { opacity: 0; transform: translateY(-6px); }
  40%  { opacity: 1; transform: translateY(3px); }
  70%  { transform: translateX(-4px); }
  85%  { transform: translateX(4px); }
  100% { transform: translateX(0); }
}
</style>
