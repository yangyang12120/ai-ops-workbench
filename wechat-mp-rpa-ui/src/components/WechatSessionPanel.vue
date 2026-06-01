<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { useAppStore } from '../stores/app.js'
import { authorizedFetch } from '../services/http.js'

const WECHAT_MP_HOME_URL = 'https://mp.weixin.qq.com/'

const props = defineProps({
  compact: { type: Boolean, default: false },
})

const store = useAppStore()
const loginLoading = ref(false)
const loginTask = ref(null)
const loginPreviewVersion = ref(0)
const loginImageError = ref(false)
const useFullPreviewFallback = ref(false)
const loginError = ref('')
let previewPollTimer = null

const activeWechatLoginTask = computed(() => {
  const task = store.activeTask
  return ['login', 'wechat-login'].includes(task?.kind) && task?.status === 'running' ? task : null
})

const sessionReady = computed(() => store.sessionStatus === '已就绪' && !activeWechatLoginTask.value)
const loginTaskId = computed(() => loginTask.value?.id || activeWechatLoginTask.value?.id || '')
const qrcodePreviewRawUrl = computed(() =>
  loginTask.value?.qrcodePreviewUrl ||
  activeWechatLoginTask.value?.qrcodePreviewUrl ||
  (loginTaskId.value ? `/logs/${encodeURIComponent(loginTaskId.value)}/login-qrcode.png` : '')
)
const fullPreviewRawUrl = computed(() =>
  loginTask.value?.previewUrl ||
  activeWechatLoginTask.value?.previewUrl ||
  (loginTaskId.value ? `/logs/${encodeURIComponent(loginTaskId.value)}/login-page.png` : '')
)
const loginPreviewUrl = computed(() => {
  const rawUrl = useFullPreviewFallback.value ? fullPreviewRawUrl.value : qrcodePreviewRawUrl.value
  if (!rawUrl) return ''
  const separator = rawUrl.includes('?') ? '&' : '?'
  return `${rawUrl}${separator}v=${loginPreviewVersion.value}`
})
const statusLabel = computed(() => {
  if (sessionReady.value) return '已就绪'
  if (activeWechatLoginTask.value || loginLoading.value) return '扫码中'
  return '未登录'
})
const statusClass = computed(() => ({
  'wechat-session__status--ready': sessionReady.value,
  'wechat-session__status--running': activeWechatLoginTask.value || loginLoading.value,
}))
const helperText = computed(() => {
  if (sessionReady.value) return '一次登录会复用于公众号抓取、发布流水线和排版交付。'
  if (activeWechatLoginTask.value) return '登录任务正在运行，二维码会自动刷新；请用微信扫码确认。'
  if (loginTask.value?.id) return '登录任务已启动，二维码截图会自动刷新。'
  return '点击登录后扫描二维码，后续功能共享同一公众号会话。'
})
const previewPolling = computed(() => Boolean(loginTaskId.value && !sessionReady.value))

async function refreshRuntimeState() {
  await Promise.allSettled([store.fetchState(), store.fetchHistory()])
}

function stopPreviewPolling() {
  if (previewPollTimer) {
    clearInterval(previewPollTimer)
    previewPollTimer = null
  }
}

function bumpLoginPreview() {
  loginImageError.value = false
  useFullPreviewFallback.value = false
  loginPreviewVersion.value += 1
  refreshRuntimeState()
}

async function startLogin() {
  loginLoading.value = true
  loginImageError.value = false
  loginError.value = ''
  try {
    const res = await authorizedFetch('/api/login', { method: 'POST' })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || `HTTP ${res.status}`)
    }
    loginTask.value = {
      ...(json.task || {}),
      previewUrl: json.previewUrl || json.task?.previewUrl || '',
      qrcodePreviewUrl: json.qrcodePreviewUrl || json.task?.qrcodePreviewUrl || '',
      readyPreviewUrl: json.readyPreviewUrl || json.task?.readyPreviewUrl || '',
    }
    bumpLoginPreview()
  } catch (error) {
    loginError.value = `无法打开公众号登录：${error.message || error}`
  } finally {
    loginLoading.value = false
    await refreshRuntimeState()
  }
}

function refreshLoginPreview() {
  bumpLoginPreview()
}

function handleLoginImageError() {
  if (!useFullPreviewFallback.value && fullPreviewRawUrl.value) {
    useFullPreviewFallback.value = true
    loginImageError.value = false
    return
  }
  loginImageError.value = true
}

watch(previewPolling, (shouldPoll) => {
  stopPreviewPolling()
  if (!shouldPoll) return
  previewPollTimer = setInterval(bumpLoginPreview, 2500)
}, { immediate: true })

onUnmounted(stopPreviewPolling)
</script>

<template>
  <section class="wechat-session" :class="{ 'wechat-session--compact': props.compact }">
    <div class="wechat-session__head">
      <div>
        <p class="kicker">WeChat Session</p>
        <h2>{{ props.compact ? '公众号会话' : '公众号统一登录态' }}</h2>
      </div>
      <span class="wechat-session__status" :class="statusClass">{{ statusLabel }}</span>
    </div>

    <p class="wechat-session__copy">{{ helperText }}</p>

    <div class="wechat-session__actions">
      <button class="btn-primary" type="button" :disabled="loginLoading || Boolean(activeWechatLoginTask)" @click="startLogin">
        {{ loginLoading || activeWechatLoginTask ? '等待扫码' : sessionReady ? '重新登录' : '公众号登录' }}
      </button>
      <button class="btn-ghost-sm" type="button" @click="refreshLoginPreview">刷新状态</button>
      <a
        class="wechat-session__official-link"
        :href="WECHAT_MP_HOME_URL"
        target="_blank"
        rel="noreferrer"
        title="辅助打开公众号官网；后端抓取仍以本卡片的服务端登录态为准。"
      >
        打开官网
      </a>
    </div>

    <p v-if="loginError" class="wechat-session__error">{{ loginError }}</p>

    <div v-if="loginTaskId && !sessionReady" class="wechat-session__preview-card">
      <div class="wechat-session__preview-head">
        <strong>扫码登录截图</strong>
        <span>{{ loginTaskId }}</span>
      </div>
      <div class="wechat-session__preview">
        <img
          v-if="loginPreviewUrl && !loginImageError"
          :src="loginPreviewUrl"
          alt="公众号登录二维码预览"
          @error="handleLoginImageError"
        />
        <div v-else>
          <strong>二维码截图生成中</strong>
          <span>保持本页打开，系统会自动刷新；也可以点“刷新状态”。</span>
        </div>
      </div>
      <a v-if="loginPreviewUrl" :href="loginPreviewUrl" target="_blank" rel="noreferrer">
        新窗口打开登录截图
      </a>
    </div>
  </section>
</template>

<style scoped>
.wechat-session {
  display: grid;
  gap: 12px;
  padding: 16px;
  border: 1px solid rgba(20, 184, 166, 0.18);
  border-radius: 22px;
  background:
    radial-gradient(circle at 0% 0%, rgba(45, 212, 191, 0.16), transparent 38%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.94), rgba(255, 251, 235, 0.78));
  box-shadow: 0 14px 34px rgba(15, 23, 42, 0.06);
}

.wechat-session--compact {
  padding: 14px;
  border-radius: 18px;
  box-shadow: none;
}

.wechat-session__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.wechat-session__head h2 {
  margin-top: 3px;
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 950;
  letter-spacing: -0.03em;
}

.wechat-session__status {
  padding: 4px 10px;
  border: 1px solid rgba(244, 63, 94, 0.16);
  border-radius: 999px;
  background: rgba(255, 241, 242, 0.9);
  color: #be123c;
  font-size: 12px;
  font-weight: 900;
  white-space: nowrap;
}

.wechat-session__status--ready {
  border-color: rgba(16, 185, 129, 0.18);
  background: rgba(209, 250, 229, 0.82);
  color: #047857;
}

.wechat-session__status--running {
  border-color: rgba(245, 158, 11, 0.22);
  background: rgba(254, 243, 199, 0.9);
  color: #b45309;
}

.wechat-session__copy {
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 760;
  line-height: 1.6;
}

.wechat-session__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.wechat-session__actions .btn-primary,
.wechat-session__actions .btn-ghost-sm,
.wechat-session__official-link {
  flex: 1;
  min-width: 104px;
}

.wechat-session__official-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  padding: 7px 11px;
  border: 1px solid rgba(15, 118, 110, 0.18);
  border-radius: 999px;
  background: rgba(240, 253, 250, 0.72);
  color: #0f766e;
  font-size: 12px;
  font-weight: 900;
  text-decoration: none;
}

.wechat-session__official-link:hover {
  border-color: rgba(15, 118, 110, 0.32);
  background: rgba(204, 251, 241, 0.72);
}

.wechat-session__error {
  color: #be123c;
  font-size: 12px;
  font-weight: 850;
  line-height: 1.5;
}

.wechat-session__preview-card {
  display: grid;
  gap: 10px;
  padding: 12px;
  border: 1px dashed rgba(20, 184, 166, 0.26);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.72);
}

.wechat-session__preview-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.wechat-session__preview-head strong,
.wechat-session__preview-head span {
  display: block;
}

.wechat-session__preview-head strong {
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 950;
}

.wechat-session__preview-head span {
  color: var(--text-tertiary);
  font-size: 11px;
  word-break: break-all;
}

.wechat-session__preview {
  overflow: hidden;
  display: grid;
  place-items: center;
  min-height: 172px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.86);
}

.wechat-session--compact .wechat-session__preview {
  min-height: 142px;
}

.wechat-session__preview img {
  display: block;
  width: 100%;
  max-height: 252px;
  object-fit: contain;
}

.wechat-session__preview div {
  padding: 16px;
  text-align: center;
}

.wechat-session__preview strong,
.wechat-session__preview span {
  display: block;
}

.wechat-session__preview strong {
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 950;
}

.wechat-session__preview span {
  margin-top: 7px;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.wechat-session a {
  color: #0f766e;
  font-size: 12px;
  font-weight: 850;
  text-decoration: none;
}

.wechat-session a:hover {
  text-decoration: underline;
}
</style>
