<script setup>
/**
 * MediaTranscriber.vue
 * 新媒体专用批量字幕工具：前端排队，后端保持单文件轻量处理。
 */
import { computed, ref } from 'vue'
import GlassCard from '../ui/GlassCard.vue'

const fileInputRef = ref(null)
const dragover = ref(false)
const running = ref(false)
const queue = ref([])
const activeId = ref(null)

const acceptTypes = '.mp3,.wav,.m4a,.aac,.ogg,.flac,.wma,.mp4,.avi,.mov,.mkv,.webm,.3gp'

const stats = computed(() => ({
  total: queue.value.length,
  pending: queue.value.filter(item => item.status === 'pending').length,
  done: queue.value.filter(item => item.status === 'done').length,
  failed: queue.value.filter(item => item.status === 'failed').length,
}))

const hasResults = computed(() => queue.value.some(item => item.result?.lrc))

function triggerSelect() {
  fileInputRef.value?.click()
}

function addFiles(fileList) {
  const files = Array.from(fileList || [])
  if (!files.length) return
  for (const file of files) {
    queue.value.push({
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      file,
      status: 'pending',
      progress: 0,
      message: '等待处理',
      result: null,
      error: '',
    })
  }
}

function onFileChange(e) {
  addFiles(e.target.files)
  if (fileInputRef.value) fileInputRef.value.value = ''
}

function onDrop(e) {
  e.preventDefault()
  dragover.value = false
  addFiles(e.dataTransfer.files)
}

function removeItem(id) {
  if (running.value && activeId.value === id) return
  queue.value = queue.value.filter(item => item.id !== id)
}

function clearFinished() {
  queue.value = queue.value.filter(item => item.status === 'pending' || item.status === 'running')
}

function resetQueue() {
  if (running.value) return
  queue.value = []
}

async function processOne(item) {
  item.status = 'running'
  item.progress = 35
  item.message = '上传并转写中'
  item.error = ''
  activeId.value = item.id

  const formData = new FormData()
  formData.append('file', item.file)

  try {
    const res = await fetch('/api/v1/media/lrc', {
      method: 'POST',
      body: formData,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `HTTP ${res.status}`)
    }
    item.result = data
    item.status = 'done'
    item.progress = 100
    item.message = '转写完成'
  } catch (err) {
    item.status = 'failed'
    item.progress = 100
    item.error = err.message || '转写失败'
    item.message = item.error
  } finally {
    if (activeId.value === item.id) activeId.value = null
  }
}

async function startQueue() {
  if (running.value) return
  running.value = true
  try {
    for (const item of queue.value) {
      if (item.status !== 'pending') continue
      await processOne(item)
    }
  } finally {
    running.value = false
  }
}

function retryItem(item) {
  item.status = 'pending'
  item.progress = 0
  item.message = '等待重试'
  item.error = ''
  item.result = null
  startQueue()
}

function formatSize(bytes) {
  if (!bytes) return '-'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function pad2(value) {
  return String(Math.floor(value)).padStart(2, '0')
}

function formatSrtTime(seconds = 0) {
  const safe = Math.max(0, Number(seconds) || 0)
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = Math.floor(safe % 60)
  const ms = Math.floor((safe - Math.floor(safe)) * 1000)
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${String(ms).padStart(3, '0')}`
}

function formatVttTime(seconds = 0) {
  return formatSrtTime(seconds).replace(',', '.')
}

function baseName(name = 'transcription') {
  return name.replace(/\.[^.]+$/, '') || 'transcription'
}

function buildTimedSegments(result) {
  const segments = Array.isArray(result?.segments) ? result.segments : []
  if (segments.length) {
    return segments.map((segment, index) => ({
      index: index + 1,
      start: Number(segment.start) || 0,
      end: Number(segment.end) || (Number(segment.start) || 0) + 3,
      text: String(segment.text || '').trim(),
    })).filter(item => item.text)
  }
  const text = String(result?.text || '').trim()
  return text ? [{ index: 1, start: 0, end: 3, text }] : []
}

function resultAs(item, format) {
  const result = item.result
  if (!result) return ''
  if (format === 'lrc') return result.lrc || ''
  const segments = buildTimedSegments(result)
  if (format === 'srt') {
    return segments.map((segment, idx) =>
      `${idx + 1}\n${formatSrtTime(segment.start)} --> ${formatSrtTime(segment.end)}\n${segment.text}\n`
    ).join('\n')
  }
  if (format === 'vtt') {
    return `WEBVTT\n\n${segments.map(segment =>
      `${formatVttTime(segment.start)} --> ${formatVttTime(segment.end)}\n${segment.text}\n`
    ).join('\n')}`
  }
  return result.text || ''
}

function downloadText(filename, content) {
  if (!content) return
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function downloadItem(item, format) {
  const name = `${baseName(item.file.name)}.${format}`
  downloadText(name, resultAs(item, format))
}

function downloadBatch(format) {
  const parts = queue.value
    .filter(item => item.result)
    .map(item => `# ${item.file.name}\n${resultAs(item, format)}`)
    .filter(Boolean)
  downloadText(`batch-subtitles.${format === 'lrc' ? 'lrc' : format}`, parts.join('\n\n'))
}

function copyText(item) {
  const text = item.result?.text || ''
  if (!text) return
  navigator.clipboard.writeText(text).catch(() => {})
}
</script>

<template>
  <div class="mt-page">
    <section class="mt-hero">
      <div>
        <p class="kicker">Subtitle Batch Studio</p>
        <h1>媒体批量转写</h1>
        <p>视频先由后端分离音频，再逐个提交 AI 识别，避免并发压垮机器。完成后可导出 LRC、SRT、VTT。</p>
      </div>
      <div class="mt-hero__stats">
        <span><strong>{{ stats.total }}</strong> 文件</span>
        <span><strong>{{ stats.done }}</strong> 完成</span>
        <span><strong>{{ stats.failed }}</strong> 异常</span>
      </div>
    </section>

    <GlassCard class="!p-6 card-accent-top card-accent-info">
      <div
        class="mt-dropzone"
        :class="{ 'mt-dropzone--active': dragover }"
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
          multiple
          @change="onFileChange"
        />
        <div class="mt-dropzone__icon">LRC</div>
        <div>
          <h2>拖入一批音频/视频，逐个生成字幕</h2>
          <p>支持 MP3、WAV、M4A、MP4、MOV、MKV、WEBM 等格式。建议一次 3-10 个文件。</p>
        </div>
        <button type="button">选择文件</button>
      </div>

      <div class="mt-actions">
        <button class="btn-primary" :disabled="!stats.pending || running" @click="startQueue">
          {{ running ? '队列处理中…' : `开始处理 ${stats.pending} 个文件` }}
        </button>
        <button class="btn-ghost" :disabled="running || !queue.length" @click="resetQueue">清空队列</button>
        <button class="btn-ghost" :disabled="!stats.done" @click="clearFinished">清除已完成</button>
        <div class="mt-batch-downloads">
          <button class="btn-ghost-sm" :disabled="!hasResults" @click="downloadBatch('lrc')">批量 LRC</button>
          <button class="btn-ghost-sm" :disabled="!hasResults" @click="downloadBatch('srt')">批量 SRT</button>
          <button class="btn-ghost-sm" :disabled="!hasResults" @click="downloadBatch('vtt')">批量 VTT</button>
        </div>
      </div>
    </GlassCard>

    <div class="mt-queue">
      <article
        v-for="item in queue"
        :key="item.id"
        class="mt-task"
        :class="`mt-task--${item.status}`"
      >
        <div class="mt-task__main">
          <div class="mt-task__badge">{{ item.file.type.startsWith('video') ? 'VID' : 'AUD' }}</div>
          <div class="mt-task__body">
            <div class="mt-task__title">
              <strong>{{ item.file.name }}</strong>
              <span>{{ formatSize(item.file.size) }}</span>
            </div>
            <div class="mt-task__progress">
              <i :style="{ width: `${item.progress}%` }" />
            </div>
            <p :class="{ 'text-danger': item.status === 'failed' }">{{ item.message }}</p>
          </div>
        </div>
        <div class="mt-task__actions">
          <template v-if="item.status === 'done'">
            <button class="btn-ghost-sm" @click="copyText(item)">复制文字</button>
            <button class="btn-ghost-sm" @click="downloadItem(item, 'lrc')">LRC</button>
            <button class="btn-ghost-sm" @click="downloadItem(item, 'srt')">SRT</button>
            <button class="btn-ghost-sm" @click="downloadItem(item, 'vtt')">VTT</button>
          </template>
          <button v-if="item.status === 'failed'" class="btn-ghost-sm" @click="retryItem(item)">重试</button>
          <button class="mt-remove" :disabled="running && activeId === item.id" @click="removeItem(item.id)">移除</button>
        </div>
        <div v-if="item.result?.text" class="mt-task__preview">
          {{ item.result.text }}
        </div>
      </article>

      <GlassCard v-if="!queue.length" class="!p-8 mt-empty">
        <h2>还没有字幕任务</h2>
        <p>上传一批素材后，队列会在这里显示每个文件的状态和下载按钮。</p>
      </GlassCard>
    </div>
  </div>
</template>

<style scoped>
.mt-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.mt-hero {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  padding: 34px;
  border-radius: 32px;
  background:
    radial-gradient(circle at 18% 8%, rgba(45, 212, 191, 0.32), transparent 32%),
    radial-gradient(circle at 88% 12%, rgba(251, 191, 36, 0.32), transparent 28%),
    linear-gradient(135deg, rgba(255,255,255,0.95), rgba(236,253,245,0.92));
  border: 1px solid rgba(13, 148, 136, 0.16);
  box-shadow: 0 22px 60px rgba(15, 23, 42, 0.08);
}
.mt-hero h1 {
  margin-top: 6px;
  color: var(--text-primary);
  font-size: clamp(34px, 5vw, 56px);
  font-weight: 950;
  letter-spacing: -0.055em;
  line-height: 0.98;
}
.mt-hero p {
  max-width: 680px;
  margin-top: 12px;
  color: var(--text-secondary);
  line-height: 1.75;
}
.mt-hero__stats {
  display: grid;
  grid-template-columns: repeat(3, 86px);
  gap: 10px;
  align-self: end;
}
.mt-hero__stats span {
  padding: 14px 10px;
  border-radius: 18px;
  background: rgba(255,255,255,0.68);
  text-align: center;
  color: var(--text-secondary);
  font-size: 12px;
}
.mt-hero__stats strong {
  display: block;
  color: var(--text-primary);
  font-size: 24px;
}
.mt-dropzone {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 18px;
  padding: 22px;
  border: 2px dashed rgba(13, 148, 136, 0.22);
  border-radius: 26px;
  background: linear-gradient(135deg, rgba(240,253,250,0.82), rgba(255,251,235,0.7));
  cursor: pointer;
  transition: all 0.22s ease;
}
.mt-dropzone:hover,
.mt-dropzone--active {
  border-color: rgba(13, 148, 136, 0.48);
  transform: translateY(-2px);
}
.mt-dropzone__icon {
  display: grid;
  width: 68px;
  height: 68px;
  place-items: center;
  border-radius: 22px;
  background: #0f766e;
  color: #fff;
  font-weight: 950;
  letter-spacing: 0.06em;
}
.mt-dropzone h2 {
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 900;
}
.mt-dropzone p {
  margin-top: 4px;
  color: var(--text-secondary);
  font-size: 13px;
}
.mt-dropzone button {
  padding: 11px 18px;
  border: 0;
  border-radius: 999px;
  background: #111827;
  color: #fff;
  font-weight: 850;
}
.mt-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 16px;
}
.mt-batch-downloads {
  display: flex;
  gap: 8px;
  margin-left: auto;
}
.mt-queue {
  display: grid;
  gap: 12px;
}
.mt-task {
  overflow: hidden;
  padding: 16px;
  border: 1px solid var(--border-subtle);
  border-radius: 24px;
  background: rgba(255,255,255,0.86);
  box-shadow: 0 12px 34px rgba(15, 23, 42, 0.06);
}
.mt-task--running {
  border-color: rgba(13, 148, 136, 0.32);
}
.mt-task--failed {
  border-color: rgba(220, 38, 38, 0.22);
}
.mt-task__main {
  display: flex;
  gap: 12px;
}
.mt-task__badge {
  display: grid;
  width: 46px;
  height: 46px;
  place-items: center;
  flex: 0 0 auto;
  border-radius: 16px;
  background: rgba(13, 148, 136, 0.10);
  color: #0f766e;
  font-size: 12px;
  font-weight: 950;
}
.mt-task__body {
  min-width: 0;
  flex: 1;
}
.mt-task__title {
  display: flex;
  justify-content: space-between;
  gap: 16px;
}
.mt-task__title strong {
  min-width: 0;
  overflow: hidden;
  color: var(--text-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mt-task__title span,
.mt-task__body p {
  color: var(--text-secondary);
  font-size: 12px;
}
.mt-task__progress {
  overflow: hidden;
  height: 7px;
  margin: 10px 0 7px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
}
.mt-task__progress i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #14b8a6, #facc15);
  transition: width 0.25s ease;
}
.mt-task__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 12px;
}
.mt-remove {
  padding: 6px 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--text-tertiary);
  cursor: pointer;
}
.mt-remove:hover {
  background: var(--color-danger-dim);
  color: var(--color-danger);
}
.mt-task__preview {
  display: -webkit-box;
  margin-top: 12px;
  padding: 12px 14px;
  overflow: hidden;
  border-radius: 16px;
  background: rgba(15, 23, 42, 0.035);
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.7;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}
.mt-empty {
  text-align: center;
}
.mt-empty h2 {
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 900;
}
.mt-empty p {
  margin-top: 6px;
  color: var(--text-secondary);
}
.text-danger {
  color: var(--color-danger) !important;
}
@media (max-width: 900px) {
  .mt-hero {
    flex-direction: column;
  }
  .mt-hero__stats {
    grid-template-columns: repeat(3, 1fr);
  }
  .mt-dropzone {
    grid-template-columns: 1fr;
    text-align: center;
  }
  .mt-dropzone__icon {
    margin: 0 auto;
  }
  .mt-batch-downloads {
    width: 100%;
    margin-left: 0;
  }
}
</style>
