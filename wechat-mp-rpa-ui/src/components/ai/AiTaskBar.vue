<script setup>
/**
 * AiTaskBar.vue
 * 悬浮 AI 任务条：当有文件被选中时从底部弹出
 * 支持输入 Codx 指令并调用 process 接口
 */
import { computed, onMounted, ref, watch, nextTick } from 'vue'
import { useWorkspaceStore } from '../../stores/workspace'
import { authorizedFetch } from '../../services/http.js'

const store = useWorkspaceStore()
const inputRef = ref(null)
const showResult = ref(false)
const codxHealth = ref({
  checked: false,
  loading: false,
  ok: false,
  message: '正在检查 Codx 服务...',
})
const canSubmit = computed(() =>
  codxHealth.value.ok &&
  store.codxInstruction.trim().length > 0 &&
  store.selectedFiles.length > 0 &&
  !store.codxProcessing
)

function resolveCodxHealthMessage(payload, responseOk) {
  const data = payload?.data ?? payload
  if (responseOk && data?.healthEndpointMissing) return 'Codx 服务可达'
  if (responseOk && payload?.ok !== false) return 'Codx 服务已连接'
  if (data?.error) return data.error
  if (payload?.error) return payload.error
  return 'Codx 服务暂不可用'
}

async function checkCodxHealth() {
  if (codxHealth.value.loading) return codxHealth.value.ok

  codxHealth.value = {
    ...codxHealth.value,
    loading: true,
    message: '正在检查 Codx 服务...',
  }

  try {
    const res = await authorizedFetch('/api/codx/health', { cache: 'no-store' })
    const payload = await res.json().catch(() => ({}))
    const ok = res.ok && payload?.ok !== false && payload?.data?.ok !== false

    codxHealth.value = {
      checked: true,
      loading: false,
      ok,
      message: resolveCodxHealthMessage(payload, ok),
    }
    return ok
  } catch (error) {
    codxHealth.value = {
      checked: true,
      loading: false,
      ok: false,
      message: error.message || 'Codx 服务暂不可用',
    }
    return false
  }
}

// 当有选中文件时自动聚焦输入框
watch(() => store.hasSelection, async (val) => {
  if (val) {
    showResult.value = false
    if (!codxHealth.value.checked) checkCodxHealth()
    await nextTick()
    inputRef.value?.focus()
  }
})

onMounted(() => {
  checkCodxHealth()
})

async function onSubmit() {
  if (!store.codxInstruction.trim() || store.selectedFiles.length === 0) return
  if (!codxHealth.value.ok && !(await checkCodxHealth())) return
  store.callCodxProcess()
  showResult.value = true
}

function onKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    onSubmit()
  }
}

function clearAll() {
  store.clearSelection()
  store.clearCodxResult()
  store.codxInstruction = ''
  showResult.value = false
}
</script>

<template>
  <Teleport to="body">
    <Transition name="taskbar-slide">
      <div v-if="store.hasSelection && store.activePage !== 'training-vault'" class="ai-taskbar">
        <!-- 毛玻璃遮罩层 -->
        <div class="ai-taskbar__backdrop" @click="clearAll" />

        <!-- 主面板 -->
        <div class="ai-taskbar__panel">
          <!-- 选中信息栏 -->
          <div class="ai-taskbar__header">
            <div class="flex items-center gap-2.5">
              <div class="ai-taskbar__icon">
                <svg class="w-4 h-4 text-yellow-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
              </div>
              <div>
                <p class="text-sm font-semibold text-white">AI 任务处理</p>
                <p class="text-[12px] text-secondary">
                  已选中 <span class="text-yellow-400 font-semibold">{{ store.selectedCount }}</span> 个文件
                </p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <!-- 选中文件缩略提示 -->
              <div class="flex -space-x-1">
                <div
                  v-for="file in store.selectedFiles.slice(0, 5)"
                  :key="file.id"
                  class="w-6 h-6 rounded-md text-[10px] font-bold flex items-center justify-center border border-slate-700"
                  :style="{ background: file.type === 'image' ? 'rgba(140,124,240,0.15)' : file.type === 'pdf' ? 'rgba(244,63,94,0.15)' : 'var(--text-disabled)' }"
                  :class="file.type === 'image' ? 'text-yellow-300' : file.type === 'pdf' ? 'text-rose-300' : 'text-slate-400'"
                >{{ file.name.split('.').pop()?.toUpperCase()?.slice(0, 3) }}</div>
                <div
                  v-if="store.selectedFiles.length > 5"
                  class="w-6 h-6 rounded-md text-[10px] font-bold flex items-center justify-center border border-slate-700 bg-slate-800 text-slate-400"
                >+{{ store.selectedFiles.length - 5 }}</div>
              </div>
              <button class="ai-taskbar__close" @click="clearAll" title="取消选择">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
          </div>

          <div
            class="ai-taskbar__status"
            :class="{
              'ai-taskbar__status--ok': codxHealth.ok,
              'ai-taskbar__status--warn': codxHealth.checked && !codxHealth.ok,
            }"
          >
            <span class="ai-taskbar__status-dot" />
            <span>{{ codxHealth.message }}</span>
            <button
              v-if="codxHealth.checked && !codxHealth.ok"
              class="ai-taskbar__retry"
              :disabled="codxHealth.loading"
              @click="checkCodxHealth"
            >重试</button>
          </div>

          <!-- 指令输入区 -->
          <div class="ai-taskbar__input-wrap">
            <svg class="w-4 h-4 flex-shrink-0 text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"/></svg>
            <textarea
              ref="inputRef"
              v-model="store.codxInstruction"
              class="ai-taskbar__input"
              placeholder="输入 AI 指令，例如：总结这些文件的内容..."
              rows="1"
              @keydown="onKeydown"
              @input="if($event.target) $event.target.style.height='auto'; if($event.target) $event.target.style.height=$event.target.scrollHeight+'px'"
            />
            <button
              class="ai-taskbar__send"
              :class="{ 'ai-taskbar__send--active': canSubmit }"
              :disabled="!canSubmit"
              @click="onSubmit"
            >
              <svg v-if="store.codxProcessing" class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
              <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
            </button>
          </div>

          <!-- 处理结果 -->
          <Transition name="result-expand">
            <div v-if="showResult && store.codxResult" class="ai-taskbar__result">
              <!-- 成功 -->
              <div v-if="!store.codxResult.error" class="p-3 rounded-xl" style="background: rgba(16,185,129,0.06); border: 1px solid rgba(16,185,129,0.15);">
                <div class="flex items-center gap-2 mb-1.5">
                  <svg class="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                  <span class="text-xs font-semibold text-emerald-400">处理完成</span>
                </div>
                <pre class="text-xs text-slate-300 whitespace-pre-wrap max-h-32 overflow-y-auto leading-relaxed">{{ JSON.stringify(store.codxResult, null, 2) }}</pre>
              </div>
              <!-- 失败 -->
              <div v-else class="p-3 rounded-xl" style="background: rgba(244,63,94,0.06); border: 1px solid rgba(244,63,94,0.15);">
                <div class="flex items-center gap-2 mb-1.5">
                  <svg class="w-4 h-4 text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
                  <span class="text-xs font-semibold text-rose-400">处理失败</span>
                </div>
                <p class="text-xs text-rose-300/70">{{ store.codxResult.error }}</p>
              </div>
            </div>
          </Transition>

          <!-- 快捷指令 -->
          <div v-if="!showResult" class="flex items-center gap-2 mt-1">
            <span class="text-[11px] text-tertiary">快捷指令：</span>
            <button
              v-for="cmd in ['总结内容', '提取关键信息', '生成摘要']"
              :key="cmd"
              class="quick-cmd"
              @click="store.codxInstruction = cmd; nextTick(() => inputRef?.value?.focus())"
            >{{ cmd }}</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* 悬浮任务条容器 */
.ai-taskbar {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 9000;
  display: flex;
  justify-content: center;
  padding: 0 20px 24px;
  pointer-events: none;
}

.ai-taskbar__backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.3);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  pointer-events: auto;
}

.ai-taskbar__panel {
  position: relative;
  width: 100%;
  max-width: 640px;
  pointer-events: auto;
  padding: 16px 20px;
  border-radius: 20px;
  background: rgba(15, 15, 25, 0.92);
  border: 1px solid var(--brand-border);
  box-shadow: 0 -4px 40px rgba(0, 0, 0, 0.4), 0 0 60px var(--brand-glow);
  backdrop-filter: blur(24px) saturate(200%);
  -webkit-backdrop-filter: blur(24px) saturate(200%);
}

/* Header */
.ai-taskbar__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.ai-taskbar__icon {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--brand-glow);
  border: 1px solid var(--brand-border);
  box-shadow: 0 0 20px var(--brand-glow);
}

.ai-taskbar__status {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 24px;
  margin: -2px 0 10px;
  color: var(--text-tertiary);
  font-size: 12px;
  line-height: 1.4;
}
.ai-taskbar__status--ok {
  color: #34d399;
}
.ai-taskbar__status--warn {
  color: #fca5a5;
}
.ai-taskbar__status-dot {
  width: 7px;
  height: 7px;
  flex: 0 0 7px;
  border-radius: 999px;
  background: currentColor;
  opacity: 0.8;
}
.ai-taskbar__retry {
  margin-left: auto;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid rgba(252, 165, 165, 0.25);
  background: rgba(244, 63, 94, 0.08);
  color: #fecdd3;
  font-size: 12px;
  cursor: pointer;
}
.ai-taskbar__retry:disabled {
  opacity: 0.5;
  cursor: wait;
}

.ai-taskbar__close {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: rgba(0, 0, 0, 0.2);
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}
.ai-taskbar__close:hover {
  background: rgba(244, 63, 94, 0.1);
  border-color: rgba(244, 63, 94, 0.2);
  color: #fb7185;
}

/* 输入区 */
.ai-taskbar__input-wrap {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 14px;
  background: rgba(0, 0, 0, 0.2);
  border: 1px solid var(--border-subtle);
  box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.2);
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}
.ai-taskbar__input-wrap:focus-within {
  border-color: var(--brand-border);
  box-shadow: 0 0 20px var(--brand-glow);
}

.ai-taskbar__input {
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  color: #e2e8f0;
  font-size: 14px;
  line-height: 1.5;
  resize: none;
  font-family: inherit;
  max-height: 80px;
  overflow-y: auto;
}
.ai-taskbar__input::placeholder {
  color: var(--text-tertiary);
}

.ai-taskbar__send {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  border: 1px solid var(--border-subtle);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-tertiary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all 0.2s ease;
}
.ai-taskbar__send--active {
  background: var(--brand);
  border-color: var(--brand);
  color: #fff;
  box-shadow: 0 0 20px var(--brand-border);
}
.ai-taskbar__send--active:hover {
  background: #D4A20A;
  box-shadow: 0 0 28px var(--brand-border);
}
.ai-taskbar__send:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* 结果区 */
.ai-taskbar__result {
  margin-top: 12px;
}
.ai-taskbar__result pre {
  font-family: 'SF Mono', 'Cascadia Code', 'Fira Code', monospace;
  scrollbar-width: thin;
  scrollbar-color: var(--border-subtle) transparent;
}

/* 快捷指令 */
.quick-cmd {
  padding: 3px 10px;
  border-radius: 6px;
  font-size: 12px;
  color: var(--text-secondary);
  background: rgba(0, 0, 0, 0.15);
  border: 1px solid var(--border-subtle);
  cursor: pointer;
  transition: all 0.15s ease;
  white-space: nowrap;
}
.quick-cmd:hover {
  color: #fcd535;
  background: var(--brand-glow);
  border-color: var(--brand-border);
}

/* ── 动画 ── */
.taskbar-slide-enter-active {
  transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
}
.taskbar-slide-leave-active {
  transition: all 0.25s cubic-bezier(0.4, 0, 1, 1);
}
.taskbar-slide-enter-from .ai-taskbar__panel {
  transform: translateY(40px);
  opacity: 0;
}
.taskbar-slide-leave-to .ai-taskbar__panel {
  transform: translateY(40px);
  opacity: 0;
}
.taskbar-slide-enter-from .ai-taskbar__backdrop,
.taskbar-slide-leave-to .ai-taskbar__backdrop {
  opacity: 0;
}

.result-expand-enter-active {
  transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}
.result-expand-leave-active {
  transition: all 0.2s ease;
}
.result-expand-enter-from,
.result-expand-leave-to {
  opacity: 0;
  transform: translateY(8px);
  max-height: 0;
  margin-top: 0;
}

/* ── 响应式 ──────────────────────────────────────────── */
@media (max-width: 767px) {
  .ai-taskbar {
    padding: 0 12px 16px;
  }
  .ai-taskbar__panel {
    padding: 12px 14px;
    border-radius: 14px;
  }
  .ai-taskbar__input {
    font-size: 17px; /* 防止 iOS 自动缩放 */
  }
  .quick-cmd {
    font-size: 11px;
    padding: 4px 8px;
  }
}
</style>
