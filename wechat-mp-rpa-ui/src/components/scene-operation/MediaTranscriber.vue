<script setup>
/**
 * MediaTranscriber.vue
 * Audio/video -> LRC queue. Backend still handles one file at a time; the UI
 * controls the queue to keep memory use predictable.
 */
import { computed, ref } from 'vue'
import GlassCard from '../ui/GlassCard.vue'

const fileInputRef = ref(null)
const dragover = ref(false)
const running = ref(false)
const queue = ref([])

const acceptTypes = '.mp3,.wav,.m4a,.aac,.ogg,.flac,.wma,.mp4,.avi,.mov,.mkv,.webm,.3gp'
const statusText = {
  waiting: '等待处理',
  running: 'AI 识别中',
  done: '已完成',
  failed: '失败',
}

const stats = computed(() => ({
  total: queue.value.length,
  waiting: queue.value.filter(item => item.status === 'waiting').length,
  done: queue.value.filter(item => item.status === 'done').length,
  failed: queue.value.filter(item => item.status === 'failed').length,
}))

const canDownloadAny = computed(() => queue.value.some(item => item.status === 'done' && item.lrc))

function triggerSelect() {
  fileInputRef.value?.click()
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

function addFiles(fileList) {
  const files = Array.from(fileList || [])
  for (const file of files) {
    queue.value.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      file,
      name: file.name,
      size: file.size,
      status: 'waiting',
      message: '已加入队列，等待逐个处理',
      text: '',
      lrc: '',
      model: '',
      sourceType: '',
    })
  }
}

function clearQueue() {
  if (running.value) return
  queue.value = []
}

async function runQueue() {
  if (running.value || !queue.value.length) return
  running.value = true
  try {
    for (const item of queue.value) {
      if (item.status === 'done' || item.status === 'running') continue
      await transcribeItem(item)
    }
  } finally {
    running.value = false
  }
}

async function transcribeItem(item) {
  item.status = 'running'
  item.message = '正在上传并识别，视频会先抽取音频'
  item.error = ''

  try {
    const formData = new FormData()
    formData.append('file', item.file)
    const res = await fetch('/api/v1/media/lrc', { method: 'POST', body: formData })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`)

    item.status = 'done'
    item.message = '识别完成，可即时导出 LRC / SRT / VTT'
    item.text = data.text || ''
    item.lrc = data.lrc || ''
    item.model = data.model || ''
    item.sourceType = data.sourceType || ''
  } catch (err) {
    item.status = 'failed'
    item.message = err.message || '处理失败'
    item.error = item.message
  }
}

function retryItem(item) {
  if (running.value) return
  item.status = 'waiting'
  item.message = '等待重新处理'
  item.error = ''
}

function removeItem(id) {
  if (running.value) return
  queue.value = queue.value.filter(item => item.id !== id)
}

function downloadItem(item, format = 'lrc') {
  const content = buildExportContent(item, format)
  if (!content) return
  downloadText(content, buildFilename(item.name, format))
}

function downloadAll(format = 'lrc') {
  const doneItems = queue.value.filter(item => item.status === 'done' && item.lrc)
  for (const item of doneItems) downloadItem(item, format)
}

function buildExportContent(item, format) {
  if (!item?.lrc) return ''
  if (format === 'srt') return buildSrt(item)
  if (format === 'vtt') return buildVtt(item)
  return item.lrc
}

function buildSrt(item) {
  const segments = parseLrcSegments(item.lrc)
  return segments.map((seg, index) => {
    const next = segments[index + 1]
    const end = next ? Math.max(next.time - 0.01, seg.time + 1.2) : seg.time + 3
    return `${index + 1}\n${formatSrtTime(seg.time)} --> ${formatSrtTime(end)}\n${seg.text}\n`
  }).join('\n')
}

function buildVtt(item) {
  const segments = parseLrcSegments(item.lrc)
  const body = segments.map((seg, index) => {
    const next = segments[index + 1]
    const end = next ? Math.max(next.time - 0.01, seg.time + 1.2) : seg.time + 3
    return `${formatVttTime(seg.time)} --> ${formatVttTime(end)}\n${seg.text}`
  }).join('\n\n')
  return `WEBVTT\n\n${body}\n`
}

function parseLrcSegments(lrc) {
  return String(lrc || '')
    .split(/\r?\n/)
    .map(line => {
      const match = line.match(/^\[(\d{1,2}):(\d{2}(?:\.\d{1,3})?)\](.*)$/)
      if (!match) return null
      const minutes = Number(match[1])
      const seconds = Number(match[2])
      const text = match[3].trim()
      if (!text) return null
      return { time: minutes * 60 + seconds, text }
    })
    .filter(Boolean)
}

function formatSrtTime(seconds) {
  const safe = Math.max(0, seconds)
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = Math.floor(safe % 60)
  const ms = Math.floor((safe % 1) * 1000)
  return `${pad(h)}:${pad(m)}:${pad(s)},${String(ms).padStart(3, '0')}`
}

function formatVttTime(seconds) {
  return formatSrtTime(seconds).replace(',', '.')
}

function pad(value) {
  return String(value).padStart(2, '0')
}

function buildFilename(name, format) {
  const base = String(name || 'transcription').replace(/\.[^.]+$/, '')
  return `${base}.${format}`
}

function downloadText(content, filename) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function formatSize(bytes) {
  if (bytes == null || isNaN(bytes)) return '未知大小'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}
</script>

<template>
  <div class="media-lrc-workbench anim-fade-up">
    <GlassCard class="media-hero card-accent-top card-accent-warning">
      <div>
        <p class="kicker">Batch LRC Studio</p>
        <h2 class="section-title">视频 / 音频转 LRC</h2>
        <p class="section-copy mt-2">
          批量选择文件，前端逐个排队发送给 AI。识别一次后可即时导出 LRC、SRT、VTT，不重复消耗模型。
        </p>
      </div>
      <div class="media-hero__stats">
        <span>总数 <b>{{ stats.total }}</b></span>
        <span>待处理 <b>{{ stats.waiting }}</b></span>
        <span>完成 <b>{{ stats.done }}</b></span>
      </div>
    </GlassCard>

    <section class="media-grid">
      <GlassCard class="!p-5 card-accent-top">
        <div
          class="lrc-dropzone"
          :class="{ 'lrc-dropzone--active': dragover }"
          @dragover.prevent="dragover = true"
          @dragleave="dragover = false"
          @drop="onDrop"
          @click="triggerSelect"
        >
          <input
            ref="fileInputRef"
            type="file"
            multiple
            :accept="acceptTypes"
            class="hidden"
            @change="onFileChange"
          />
          <div class="lrc-dropzone__icon">LRC</div>
          <h3>选择音频或视频文件</h3>
          <p>支持 MP3、WAV、M4A、MP4、MOV、MKV 等格式；多个文件会排队逐一处理。</p>
          <button class="btn-primary mt-4" type="button">添加文件</button>
        </div>

        <div class="lrc-actions">
          <button class="btn-primary" :disabled="running || !queue.length" @click="runQueue">
            {{ running ? '队列运行中…' : '开始批量处理' }}
          </button>
          <button class="btn-ghost" :disabled="running || !queue.length" @click="clearQueue">清空队列</button>
        </div>

        <div class="lrc-export-bar" :class="{ 'lrc-export-bar--disabled': !canDownloadAny }">
          <span>批量导出</span>
          <button :disabled="!canDownloadAny" @click="downloadAll('lrc')">全部 LRC</button>
          <button :disabled="!canDownloadAny" @click="downloadAll('srt')">全部 SRT</button>
          <button :disabled="!canDownloadAny" @click="downloadAll('vtt')">全部 VTT</button>
        </div>
      </GlassCard>

      <GlassCard class="!p-5 card-accent-top card-accent-info">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Queue</p>
            <h3 class="section-title text-base">处理队列</h3>
          </div>
          <span class="meta-pill">{{ stats.done }}/{{ stats.total }}</span>
        </div>

        <div v-if="!queue.length" class="lrc-empty">
          <p>还没有文件。把视频拖进来，我们一条一条稳稳跑。</p>
        </div>

        <div v-else class="lrc-task-list">
          <article v-for="item in queue" :key="item.id" class="lrc-task" :class="`lrc-task--${item.status}`">
            <div class="lrc-task__top">
              <div class="min-w-0">
                <h4>{{ item.name }}</h4>
                <p>{{ formatSize(item.size) }} · {{ statusText[item.status] }}</p>
              </div>
              <span class="lrc-status">{{ statusText[item.status] }}</span>
            </div>
            <p class="lrc-task__message">{{ item.message }}</p>

            <div v-if="item.status === 'done'" class="lrc-task__exports">
              <button @click="downloadItem(item, 'lrc')">LRC</button>
              <button @click="downloadItem(item, 'srt')">SRT</button>
              <button @click="downloadItem(item, 'vtt')">VTT</button>
            </div>
            <div v-else-if="item.status === 'failed'" class="lrc-task__exports">
              <button @click="retryItem(item)">重试</button>
              <button @click="removeItem(item.id)">移除</button>
            </div>
          </article>
        </div>
      </GlassCard>
    </section>
  </div>
</template>

<style scoped>
.media-lrc-workbench {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.media-hero {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  padding: 28px !important;
  background:
    radial-gradient(circle at 15% 10%, rgba(250, 204, 21, 0.15), transparent 32%),
    linear-gradient(135deg, rgba(15, 23, 42, 0.9), rgba(30, 41, 59, 0.72)) !important;
}
.media-hero__stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(86px, 1fr));
  gap: 10px;
  min-width: 300px;
}
.media-hero__stats span {
  border: 1px solid var(--border-subtle);
  border-radius: 18px;
  padding: 12px;
  color: var(--text-tertiary);
  background: rgba(0, 0, 0, 0.2);
  font-size: 12px;
}
.media-hero__stats b {
  display: block;
  margin-top: 4px;
  color: #fff;
  font-size: 24px;
}
.media-grid {
  display: grid;
  grid-template-columns: minmax(320px, 420px) 1fr;
  gap: 16px;
}
.lrc-dropzone {
  min-height: 260px;
  border: 1px dashed var(--brand-border);
  border-radius: 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 28px;
  cursor: pointer;
  background:
    radial-gradient(circle at 50% 0%, rgba(250, 204, 21, 0.13), transparent 38%),
    rgba(0, 0, 0, 0.12);
  transition: all 0.2s ease;
}
.lrc-dropzone:hover,
.lrc-dropzone--active {
  transform: translateY(-2px);
  border-color: var(--brand);
  background: var(--brand-dim);
}
.lrc-dropzone__icon {
  width: 70px;
  height: 70px;
  border-radius: 24px;
  display: grid;
  place-items: center;
  margin-bottom: 18px;
  color: var(--brand);
  font-weight: 900;
  letter-spacing: 0.08em;
  background: var(--brand-dim);
  border: 1px solid var(--brand-border);
}
.lrc-dropzone h3 {
  color: #fff;
  font-size: 18px;
  font-weight: 800;
}
.lrc-dropzone p {
  margin-top: 8px;
  color: var(--text-tertiary);
  font-size: 13px;
  max-width: 300px;
}
.lrc-actions,
.lrc-export-bar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 14px;
}
.lrc-export-bar {
  align-items: center;
  padding: 10px;
  border-radius: 16px;
  border: 1px solid var(--border-subtle);
  background: rgba(0, 0, 0, 0.12);
}
.lrc-export-bar span {
  margin-right: auto;
  color: var(--text-tertiary);
  font-size: 12px;
  font-weight: 700;
}
.lrc-export-bar button,
.lrc-task__exports button {
  border: 1px solid var(--brand-border);
  border-radius: 999px;
  padding: 6px 12px;
  color: var(--brand);
  background: var(--brand-dim);
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}
.lrc-export-bar button:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.lrc-empty {
  min-height: 220px;
  display: grid;
  place-items: center;
  color: var(--text-tertiary);
  border: 1px dashed var(--border-subtle);
  border-radius: 20px;
  text-align: center;
}
.lrc-task-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 560px;
  overflow-y: auto;
  padding-right: 4px;
}
.lrc-task {
  border: 1px solid var(--border-subtle);
  border-radius: 18px;
  padding: 14px;
  background: rgba(15, 23, 42, 0.42);
}
.lrc-task--done {
  border-color: rgba(16, 185, 129, 0.25);
}
.lrc-task--failed {
  border-color: rgba(244, 63, 94, 0.25);
}
.lrc-task__top {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.lrc-task h4 {
  color: #fff;
  font-weight: 800;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lrc-task p {
  color: var(--text-tertiary);
  font-size: 12px;
}
.lrc-task__message {
  margin-top: 8px;
}
.lrc-status {
  flex-shrink: 0;
  align-self: flex-start;
  border-radius: 999px;
  padding: 4px 9px;
  color: var(--brand);
  background: var(--brand-dim);
  border: 1px solid var(--brand-border);
  font-size: 11px;
  font-weight: 800;
}
.lrc-task__exports {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}
@media (max-width: 1023px) {
  .media-hero,
  .media-grid {
    grid-template-columns: 1fr;
    flex-direction: column;
  }
  .media-hero__stats {
    min-width: 0;
  }
}
</style>
