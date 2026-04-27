<script setup>
/**
 * AiCockpit.vue
 * AI 提问舱 — 右侧滑出面板，支持 SSE 流式打字机输出
 * 触发条件：FilesView 中勾选文件后自动/手动打开
 */
import { ref, watch, nextTick, onBeforeUnmount, computed } from 'vue'
import { useWorkspaceStore } from '../stores/workspace.js'
import { marked } from 'marked'

const store = useWorkspaceStore()
const inputRef = ref(null)
const outputRef = ref(null)
const inputText = ref('')
const abortController = ref(null)

// 快捷指令 — 根据场景动态加载（store.sceneConfig.quickActions）

// 当前选中的文件列表（响应式）
const selectedFiles = computed(() => store.selectedFiles)

// 检测选中文件中是否有 Excel 文件
const hasExcelFiles = computed(() =>
  selectedFiles.value.some(f => {
    const ext = (f.name || '').split('.').pop()?.toLowerCase()
    return ['xlsx', 'xls', 'csv'].includes(ext)
  })
)

// 将流式原始文本实时解析为 Markdown HTML
const renderedHtml = computed(() => {
  const raw = store.aiStreamText
  if (!raw) return ''
  return marked.parse(raw, { breaks: true, gfm: true })
})

// 监听面板打开，自动聚焦
watch(() => store.aiCockpitOpen, async (open) => {
  if (open) {
    await nextTick()
    inputRef.value?.focus()
  }
})

// 流式文本更新时自动滚动到底部
watch(() => store.aiStreamText, async () => {
  if (outputRef.value) {
    await nextTick()
    outputRef.value.scrollTop = outputRef.value.scrollHeight
  }
})

/** 执行发送 */
async function send() {
  const text = inputText.value.trim()
  if (!text || store.aiStreaming) return

  inputText.value = ''
  if (inputRef.value) {
    inputRef.value.style.height = 'auto'
  }

  abortController.value = new AbortController()
  await store.callAiChat(text, abortController.value.signal)
}

/** 快捷指令 */
async function onQuickAction(action) {
  if (store.aiStreaming) return
  inputText.value = action.prompt
  await nextTick()
  await send()
}

/** 键盘事件 */
function onKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    send()
  }
}

/** 中止当前流 */
function stopStream() {
  abortController.value?.abort()
}

/** 关闭面板 */
function close() {
  if (store.aiStreaming) {
    stopStream()
  }
  store.toggleAiCockpit(false)
}

/** Textarea 自适应高度 */
function autoResize(e) {
  if (e.target) {
    e.target.style.height = 'auto'
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'
  }
}

onBeforeUnmount(() => {
  abortController.value?.abort()
})
</script>

<template>
  <Teleport to="body">
    <Transition name="cockpit-slide">
      <div v-if="store.aiCockpitOpen" class="ai-cockpit">
        <!-- 遮罩 -->
        <div class="ai-cockpit__backdrop" @click="close" />

        <!-- 主面板 -->
        <div class="ai-cockpit__panel">
          <!-- 顶部栏 -->
          <div class="ai-cockpit__header">
            <div class="flex items-center gap-3">
              <div class="ai-cockpit__icon">
                <svg class="w-5 h-5 text-yellow-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
                    d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456z"/>
                </svg>
              </div>
              <div>
                <p class="text-sm font-semibold text-white">AI 提问舱</p>
                <p class="text-[11px]" style="color: rgba(148,163,184,0.5);">
                  <span class="text-yellow-400">{{ selectedFiles.length }}</span> 个文件已就绪
                </p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <!-- 停止按钮 -->
              <button
                v-if="store.aiStreaming"
                class="cockpit-btn cockpit-btn--stop"
                @click="stopStream"
                title="停止生成"
              >
                <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>
              </button>
              <!-- 清除对话 -->
              <button
                v-if="store.aiStreamText && !store.aiStreaming"
                class="cockpit-btn"
                @click="store.clearAiChat()"
                title="清除对话"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                </svg>
              </button>
              <!-- 关闭 -->
              <button class="cockpit-btn" @click="close" title="关闭">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
          </div>

          <!-- 已选文件标签 -->
          <div v-if="selectedFiles.length > 0" class="ai-cockpit__files">
            <div
              v-for="file in selectedFiles.slice(0, 8)"
              :key="file.id"
              class="cockpit-file-tag"
            >
              <span class="cockpit-file-tag__dot" :class="{
                'bg-yellow-400': file.type === 'image',
                'bg-rose-400': file.type === 'pdf',
                'bg-emerald-400': file.type === 'markdown',
                'bg-amber-400': file.type === 'code',
                'bg-slate-400': !['image','pdf','markdown','code'].includes(file.type)
              }" />
              <span class="truncate">{{ file.name }}</span>
            </div>
            <div v-if="selectedFiles.length > 8" class="cockpit-file-tag cockpit-file-tag--more">
              +{{ selectedFiles.length - 8 }}
            </div>
          </div>

          <!-- 输出区域（流式打字机） -->
          <div class="ai-cockpit__output">
            <!-- 空态 -->
            <div v-if="!store.aiStreamText && !store.aiStreaming" class="ai-cockpit__empty">
              <div class="ai-cockpit__empty-icon">
                <svg class="w-8 h-8" style="color: rgba(240,185,11,0.3);" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1"
                    d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"/>
                </svg>
              </div>
              <p v-if="selectedFiles.length > 0" style="color: rgba(148,163,184,0.4);" class="text-xs">{{ selectedFiles.length }} 个文件已就绪，输入问题或使用快捷指令</p>
              <p v-else class="ai-cockpit__empty-hint">💡 勾选左侧文件后，AI 可直接读取内容并回答问题</p>
            </div>

            <!-- 流式输出（Markdown 渲染） -->
            <div
              v-show="store.aiStreamText || store.aiStreaming"
              ref="outputRef"
              class="ai-cockpit__stream-output"
            >
              <div class="ai-cockpit__markdown" v-html="renderedHtml"></div>
              <span v-if="store.aiStreaming" class="ai-cockpit__cursor">▊</span>
            </div>
          </div>

          <!-- 快捷指令按钮（按场景动态加载） -->
          <div v-if="!store.aiStreaming && !store.aiStreamText" class="ai-cockpit__quick">
            <button
              v-for="action in store.sceneConfig.quickActions"
              :key="action.key"
              class="cockpit-quick-btn"
              :class="`accent-${store.sceneConfig.accentClass}`"
              @click="onQuickAction(action)"
            >
              <span>{{ action.icon }}</span>
              <span>{{ action.label }}</span>
            </button>
          </div>

          <!-- Excel 专属：解析表格并生成 SOP -->
          <div
            v-if="hasExcelFiles && !store.aiStreaming && !store.aiStreamText"
            class="ai-cockpit__excel-sop"
          >
            <button
              class="cockpit-excel-btn"
              @click="onQuickAction({
                key: 'excel-sop',
                label: '解析表格并生成 SOP',
                icon: '📊',
                prompt: '请解析选中的表格文件（Excel/CSV），提取关键数据结构，并基于表格内容生成一份标准操作流程（SOP）。要求：1) 按步骤编号呈现；2) 每步标注涉及的字段/列；3) 标注数据流转方向和关键决策点。'
              })"
            >
              <span class="cockpit-excel-btn__icon">📊</span>
              <span class="cockpit-excel-btn__text">解析表格并生成 SOP</span>
              <svg class="cockpit-excel-btn__arrow w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7l5 5m0 0l-5 5m5-5H6"/>
              </svg>
            </button>
          </div>

          <!-- 输入区 -->
          <div class="ai-cockpit__input-area">
            <div class="ai-cockpit__input-wrap">
              <textarea
                ref="inputRef"
                v-model="inputText"
                class="ai-cockpit__input"
                :placeholder="store.aiStreaming ? '正在生成中...' : '输入你的问题...'"
                :disabled="store.aiStreaming"
                rows="1"
                @keydown="onKeydown"
                @input="autoResize"
              />
              <button
                class="ai-cockpit__send"
                :class="{ 'ai-cockpit__send--active': inputText.trim().length > 0 && !store.aiStreaming }"
                :disabled="!inputText.trim() || store.aiStreaming"
                @click="send"
              >
                <svg v-if="store.aiStreaming" class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
                <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* ── 容器 ── */
.ai-cockpit {
  position: fixed;
  inset: 0;
  z-index: 9500;
  pointer-events: none;
}

.ai-cockpit__backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  pointer-events: auto;
  opacity: 0.6;
}

/* ── 面板 ── */
.ai-cockpit__panel {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 420px;
  max-width: 90vw;
  display: flex;
  flex-direction: column;
  background: rgba(12, 12, 20, 0.96);
  border-left: 1px solid rgba(240, 185, 11, 0.12);
  box-shadow: -8px 0 40px rgba(0, 0, 0, 0.5), 0 0 80px rgba(240, 185, 11, 0.04);
  backdrop-filter: blur(32px) saturate(180%);
  -webkit-backdrop-filter: blur(32px) saturate(180%);
  pointer-events: auto;
}

/* ── Header ── */
.ai-cockpit__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  flex-shrink: 0;
}

.ai-cockpit__icon {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, rgba(240, 185, 11, 0.15), rgba(212, 162, 10, 0.08));
  border: 1px solid rgba(240, 185, 11, 0.2);
  box-shadow: 0 0 24px rgba(240, 185, 11, 0.12);
}

.cockpit-btn {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(0, 0, 0, 0.2);
  color: rgba(148, 163, 184, 0.5);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}
.cockpit-btn:hover {
  background: rgba(0, 0, 0, 0.3);
  color: rgba(255, 255, 255, 0.7);
  border-color: rgba(255, 255, 255, 0.1);
}
.cockpit-btn--stop {
  border-color: rgba(244, 63, 94, 0.3);
  color: #fb7185;
  background: rgba(244, 63, 94, 0.08);
}
.cockpit-btn--stop:hover {
  background: rgba(244, 63, 94, 0.15);
  border-color: rgba(244, 63, 94, 0.4);
}

/* ── 已选文件标签 ── */
.ai-cockpit__files {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 12px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.04);
  flex-shrink: 0;
}

.cockpit-file-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 8px;
  font-size: 11px;
  color: rgba(148, 163, 184, 0.7);
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.06);
  max-width: 180px;
}
.cockpit-file-tag span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cockpit-file-tag__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}
.cockpit-file-tag--more {
  color: rgba(148, 163, 184, 0.4);
}

/* ── 输出区域 ── */
.ai-cockpit__output {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
}

.ai-cockpit__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  gap: 12px;
}

.ai-cockpit__empty-icon {
  width: 64px;
  height: 64px;
  border-radius: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(240, 185, 11, 0.04);
  border: 1px solid rgba(240, 185, 11, 0.08);
}

.ai-cockpit__empty-hint {
  font-size: 13px;
  font-weight: 500;
  color: #fcd535;
  background: rgba(240, 185, 11, 0.06);
  border: 1px solid rgba(240, 185, 11, 0.12);
  border-radius: 10px;
  padding: 12px 20px;
  text-align: center;
  line-height: 1.5;
}

.ai-cockpit__stream-output {
  min-height: 60px;
}

/* ── Markdown 渲染样式（暗色主题适配） ── */
.ai-cockpit__markdown {
  font-size: 13px;
  line-height: 1.75;
  color: rgba(226, 232, 240, 0.9);
  word-break: break-word;
}

.ai-cockpit__markdown p {
  margin: 0 0 12px 0;
}

.ai-cockpit__markdown p:last-child {
  margin-bottom: 0;
}

.ai-cockpit__markdown h1,
.ai-cockpit__markdown h2,
.ai-cockpit__markdown h3,
.ai-cockpit__markdown h4 {
  color: rgba(255, 255, 255, 0.95);
  font-weight: 600;
  margin: 20px 0 8px 0;
  line-height: 1.3;
}

.ai-cockpit__markdown h1 { font-size: 1.35em; }
.ai-cockpit__markdown h2 { font-size: 1.2em; }
.ai-cockpit__markdown h3 { font-size: 1.08em; }

.ai-cockpit__markdown strong {
  color: rgba(252, 213, 53, 0.95);
  font-weight: 600;
}

.ai-cockpit__markdown em {
  color: rgba(196, 181, 253, 0.85);
  font-style: italic;
}

.ai-cockpit__markdown a {
  color: #fcd535;
  text-decoration: none;
  border-bottom: 1px solid rgba(252, 213, 53, 0.3);
  transition: border-color 0.15s;
}

.ai-cockpit__markdown a:hover {
  border-bottom-color: #fcd535;
}

.ai-cockpit__markdown code {
  font-family: 'SF Mono', 'Cascadia Code', 'Fira Code', 'JetBrains Mono', monospace;
  font-size: 0.88em;
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(240, 185, 11, 0.08);
  color: #fcd535;
  border: 1px solid rgba(240, 185, 11, 0.12);
}

.ai-cockpit__markdown pre {
  margin: 12px 0;
  padding: 14px 16px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.06);
  overflow-x: auto;
  scrollbar-width: thin;
  scrollbar-color: rgba(255,255,255,0.08) transparent;
}

.ai-cockpit__markdown pre code {
  padding: 0;
  background: none;
  border: none;
  color: rgba(226, 232, 240, 0.85);
  font-size: 12px;
  line-height: 1.6;
}

.ai-cockpit__markdown ul,
.ai-cockpit__markdown ol {
  margin: 8px 0;
  padding-left: 20px;
}

.ai-cockpit__markdown li {
  margin: 4px 0;
  line-height: 1.7;
}

.ai-cockpit__markdown li::marker {
  color: rgba(240, 185, 11, 0.6);
}

.ai-cockpit__markdown blockquote {
  margin: 12px 0;
  padding: 8px 14px;
  border-left: 3px solid rgba(240, 185, 11, 0.4);
  background: rgba(240, 185, 11, 0.04);
  border-radius: 0 8px 8px 0;
  color: rgba(226, 232, 240, 0.75);
}

.ai-cockpit__markdown blockquote p {
  margin: 0;
}

.ai-cockpit__markdown hr {
  border: none;
  height: 1px;
  background: rgba(255, 255, 255, 0.08);
  margin: 16px 0;
}

.ai-cockpit__markdown table {
  width: 100%;
  border-collapse: collapse;
  margin: 12px 0;
  font-size: 12px;
}

.ai-cockpit__markdown th,
.ai-cockpit__markdown td {
  padding: 8px 10px;
  text-align: left;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.ai-cockpit__markdown th {
  background: rgba(240, 185, 11, 0.08);
  color: #fcd535;
  font-weight: 600;
}

.ai-cockpit__markdown tr:nth-child(even) {
  background: rgba(255, 255, 255, 0.02);
}

/* 打字机光标 */
.ai-cockpit__cursor {
  display: inline;
  color: #F0B90B;
  animation: blink-cursor 0.8s ease-in-out infinite;
  font-weight: 400;
}

@keyframes blink-cursor {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

/* 输出区滚动条 */
.ai-cockpit__output::-webkit-scrollbar {
  width: 5px;
}
.ai-cockpit__output::-webkit-scrollbar-track {
  background: transparent;
}
.ai-cockpit__output::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.06);
  border-radius: 3px;
}
.ai-cockpit__output::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.12);
}

/* ── 快捷指令 ── */
.ai-cockpit__quick {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  padding: 0 20px 16px;
  flex-shrink: 0;
}

.cockpit-quick-btn {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 10px 14px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
  color: rgba(148, 163, 184, 0.7);
  background: rgba(0, 0, 0, 0.15);
  border: 1px solid rgba(255, 255, 255, 0.06);
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
}
.cockpit-quick-btn:hover,
.cockpit-quick-btn.accent-scene-gold:hover {
  color: #fcd535;
  background: rgba(240, 185, 11, 0.08);
  border-color: rgba(240, 185, 11, 0.2);
  box-shadow: 0 0 16px rgba(240, 185, 11, 0.06);
  transform: translateY(-1px);
}

.cockpit-quick-btn.accent-scene-blue:hover {
  color: #93c5fd;
  background: rgba(96, 165, 250, 0.08);
  border-color: rgba(96, 165, 250, 0.2);
  box-shadow: 0 0 16px rgba(96, 165, 250, 0.06);
}
.cockpit-quick-btn:active {
  transform: translateY(0);
}

/* ── Excel SOP 专属按钮 ── */
.ai-cockpit__excel-sop {
  padding: 0 20px 12px;
  flex-shrink: 0;
}

.cockpit-excel-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 11px 14px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 500;
  color: #e2e8f0;
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.08), rgba(5, 150, 105, 0.04));
  border: 1px solid rgba(16, 185, 129, 0.2);
  cursor: pointer;
  transition: all 0.2s ease;
  text-align: left;
}
.cockpit-excel-btn:hover {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(5, 150, 105, 0.08));
  border-color: rgba(16, 185, 129, 0.35);
  box-shadow: 0 0 20px rgba(16, 185, 129, 0.1);
  transform: translateY(-1px);
}
.cockpit-excel-btn:active {
  transform: translateY(0);
}
.cockpit-excel-btn__icon {
  font-size: 15px;
}
.cockpit-excel-btn__text {
  flex: 1;
}
.cockpit-excel-btn__arrow {
  color: rgba(16, 185, 129, 0.5);
  transition: transform 0.15s;
}
.cockpit-excel-btn:hover .cockpit-excel-btn__arrow {
  transform: translateX(3px);
  color: rgba(16, 185, 129, 0.8);
}

/* ── 输入区 ── */
.ai-cockpit__input-area {
  padding: 12px 20px 20px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  flex-shrink: 0;
}

.ai-cockpit__input-wrap {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 16px;
  background: rgba(0, 0, 0, 0.25);
  border: 1px solid rgba(255, 255, 255, 0.06);
  box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.2);
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}
.ai-cockpit__input-wrap:focus-within {
  border-color: rgba(240, 185, 11, 0.3);
  box-shadow: 0 0 24px rgba(240, 185, 11, 0.08);
}

.ai-cockpit__input {
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  color: #e2e8f0;
  font-size: 13px;
  line-height: 1.5;
  resize: none;
  font-family: inherit;
  max-height: 120px;
  overflow-y: auto;
}
.ai-cockpit__input::placeholder {
  color: rgba(148, 163, 184, 0.3);
}
.ai-cockpit__input:disabled {
  opacity: 0.5;
}

.ai-cockpit__send {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(255, 255, 255, 0.04);
  color: rgba(148, 163, 184, 0.4);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all 0.2s ease;
}
.ai-cockpit__send--active {
  background: linear-gradient(135deg, #F0B90B, #D4A20A);
  border-color: #F0B90B;
  color: #fff;
  box-shadow: 0 0 24px rgba(240, 185, 11, 0.4);
}
.ai-cockpit__send--active:hover {
  box-shadow: 0 0 32px rgba(240, 185, 11, 0.5);
  transform: scale(1.05);
}
.ai-cockpit__send:disabled {
  opacity: 0.3;
  cursor: not-allowed;
  transform: none !important;
}

/* ── 滑入动画 ── */
.cockpit-slide-enter-active {
  transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
}
.cockpit-slide-leave-active {
  transition: all 0.25s cubic-bezier(0.4, 0, 1, 1);
}
.cockpit-slide-enter-from .ai-cockpit__panel {
  transform: translateX(100%);
  opacity: 0;
}
.cockpit-slide-leave-to .ai-cockpit__panel {
  transform: translateX(100%);
  opacity: 0;
}
.cockpit-slide-enter-from .ai-cockpit__backdrop,
.cockpit-slide-leave-to .ai-cockpit__backdrop {
  opacity: 0;
}
</style>
