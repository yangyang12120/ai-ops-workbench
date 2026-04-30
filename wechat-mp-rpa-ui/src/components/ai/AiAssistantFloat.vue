<script setup>
/**
 * AiAssistantFloat.vue v3 — Copilot Protocol 实现
 *
 * v3 改动（Chameleon 协议）：
 *  - 五态状态机：IDLE → GREETING → THINKING → STREAMING → COMPLETED
 *  - 场景感知开场白（5min 防重复、不打断流式）
 *  - 快捷动作库按场景分组（投资/公关/媒体）
 *  - 抽屉动画：阻尼曲线 cubic-bezier(0.16,1,0.3,1) 350ms
 *  - 首次打开回弹 2px 动效
 *  - 样式全面使用 design tokens 变量
 *  - 快速切换场景自动取消当前流式请求
 */
import { ref, computed, nextTick, watch, onBeforeUnmount } from 'vue'
import { marked } from 'marked'
import { useWorkspaceStore } from '../../stores/workspace.js'
import { openAiExtractStream } from '../../services/aiStream.js'
import { clearAiMemory, loadAiMemory, saveAiMemory } from '../../services/aiMemory.js'
import { queueKanbanCards } from '../../services/operationTaskSync.js'

const ws = useWorkspaceStore()

const props = defineProps({
  modelValue: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])

// ══════════════════════════════════════════════════════════
// 状态机 — Copilot Protocol §4
// ══════════════════════════════════════════════════════════

/** @type {'IDLE'|'GREETING'|'THINKING'|'STREAMING'|'COMPLETED'} */
const copilotState = ref('IDLE')

const panelOpen = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

const inputText = ref('')

const ASSISTANT_PROFILES = {
  investment: {
    title: 'AI 新媒体运营助理',
    intro: '你好，我是 AI 新媒体运营助理。可以帮你做选题策划、内容拆解、发布排期、复盘总结，也可以读取选中文件后输出结构化建议。',
    greeting: '📊 已切换到新媒体运营模式。我会优先关注选题、内容生产、发布节奏和复盘数据。',
    emoji: '📊',
  },
  operation: {
    title: 'AI 公关运营助理',
    intro: '你好，我是 AI 公关运营助理。可以帮你梳理产品、客户、舆情、运营任务，也可以把文档转成 SOP 和任务看板。',
    greeting: '👋 已切换到舆情公关模式。我会优先关注风险、客户跟进、运营排班和任务闭环。',
    emoji: '👋',
  },
}

const assistantProfile = computed(() => ASSISTANT_PROFILES[ws.activeScene] || ASSISTANT_PROFILES.operation)

function getAssistantIntro(scene = ws.activeScene) {
  return (ASSISTANT_PROFILES[scene] || ASSISTANT_PROFILES.operation).intro
}

const MEMORY_SCOPE = 'copilot'

function buildDefaultMessages(scene = ws.activeScene) {
  return [
    {
      role: 'assistant',
      content: getAssistantIntro(scene),
      strategyId: null,
      kanbanCards: null,
      pushed: false,
      createdAt: new Date().toISOString(),
    },
  ]
}

const messages = ref(buildDefaultMessages())
const isStreaming = ref(false)
const abortCtrl = ref(null)
const chatBody = ref(null)
const memoryLoaded = ref(false)
const memorySaving = ref(false)

// ── 首次打开标记（触发阻尼动画） ──
const hasOpenedOnce = ref(false)

// ── 开场白状态 — Copilot Protocol §3 ──
const greetingData = ref(null) // { message, emoji, quickActions }
const greetingDismissed = ref(false)
const lastGreetingKey = ref('')
const lastGreetingTime = ref(0)

// ══════════════════════════════════════════════════════════
// 场景感知 — Copilot Protocol §3 + §5
// ══════════════════════════════════════════════════════════

/** 监听场景切换，触发开场白 */
watch(() => ws.activeScene, (newScene, oldScene) => {
  if (!newScene || newScene === oldScene) return

  if (messages.value.length === 1 && messages.value[0]?.role === 'assistant') {
    messages.value[0].content = getAssistantIntro(newScene)
  }

  // 快速切换场景 → 取消当前流式请求，重置为 GREETING (Protocol §7)
  if (isStreaming.value && abortCtrl.value) {
    abortCtrl.value.abort()
    isStreaming.value = false
    abortCtrl.value = null
  }

  const triggerKey = `${newScene}_scene_enter`
  if (triggerKey === lastGreetingKey.value && Date.now() - lastGreetingTime.value < 5 * 60 * 1000) return

  const greeting = getSceneGreeting(newScene, 'scene_enter')
  if (greeting) {
    lastGreetingKey.value = triggerKey
    lastGreetingTime.value = Date.now()
    greetingDismissed.value = false
    greetingData.value = greeting
    // 自动打开面板
    if (!panelOpen.value) panelOpen.value = true
    copilotState.value = 'GREETING'
  }
})

/** 监听面板打开，触发首次回弹动画 */
watch(panelOpen, (open) => {
  if (open && !hasOpenedOnce.value) {
    hasOpenedOnce.value = true
  }
  if (open) {
    loadMemoryOnce()
  }
})

/** 获取场景开场白 — Copilot Protocol §3.1 */
function getSceneGreeting(scene, trigger) {
  const map = {
    operation: {
      scene_enter: {
        message: ASSISTANT_PROFILES.operation.greeting,
        emoji: ASSISTANT_PROFILES.operation.emoji,
        quickActions: getQuickActions('operation').slice(0, 3),
      },
    },
    investment: {
      scene_enter: {
        message: ASSISTANT_PROFILES.investment.greeting,
        emoji: ASSISTANT_PROFILES.investment.emoji,
        quickActions: getQuickActions('investment').slice(0, 3),
      },
    },
  }
  return map[scene]?.[trigger] || null
}

// ══════════════════════════════════════════════════════════
// 快捷动作库 — Copilot Protocol §6
// ══════════════════════════════════════════════════════════

function getQuickActions(scene) {
  const actions = {
    operation: [
      { id: 'pr_audit', label: '合规审计', icon: '🔍', prompt: '请对当前排班表进行合规性审计，检查是否存在法律风险或流程漏洞', style: 'gold' },
      { id: 'pr_crisis_plan', label: '生成预案', icon: '⚡', prompt: '基于当前危机预警，生成三级应对预案，包含声明模板和媒体口径', style: 'gold' },
      { id: 'pr_sentiment', label: '情绪概览', icon: '📊', prompt: '请总结过去24小时的舆情情绪走势，识别关键转折点', style: 'blue' },
      { id: 'pr_media_monitor', label: '媒体监控', icon: '📡', prompt: '分析当前媒体反馈分布，指出需要重点关注的平台和KOL', style: 'gold' },
    ],
    investment: [
      { id: 'media_topics', label: '选题策划', icon: '🧭', prompt: '请基于当前资料，生成一份新媒体选题策划：包含选题标题、目标用户、内容角度、发布平台和优先级。请用 Markdown 表格输出。', style: 'gold' },
      { id: 'media_copy', label: '文案拆解', icon: '✍️', prompt: '请把当前资料拆解成可发布的新媒体内容：包含标题、开头钩子、正文结构、金句、结尾引导和注意事项。', style: 'gold' },
      { id: 'media_schedule', label: '发布排期', icon: '🗓️', prompt: '请根据当前资料制定 7 天新媒体发布排期：包含每天主题、平台、素材准备、负责人和复盘指标。', style: 'blue' },
      { id: 'media_review', label: '复盘建议', icon: '📈', prompt: '请根据当前资料输出新媒体运营复盘：内容表现假设、可观察指标、问题判断和下一步优化动作。', style: 'gold' },
    ],
    media: [
      { id: 'media_transcribe', label: '开始转写', icon: '🎵', prompt: '请将选中的音频/视频文件转写为文字，标注时间戳和说话人', style: 'blue' },
      { id: 'media_summary', label: '内容摘要', icon: '📝', prompt: '请为选中的媒体文件生成内容摘要，包含关键信息和时间节点', style: 'gold' },
    ],
  }
  return actions[scene] || actions.operation
}

/** 当前场景的快捷动作 */
const currentQuickActions = computed(() => getQuickActions(ws.activeScene))

/** 是否显示快捷动作区 */
const showQuickActions = computed(() => {
  return (copilotState.value === 'GREETING' || copilotState.value === 'COMPLETED') && !isStreaming.value
})

// ══════════════════════════════════════════════════════════
// 策略投喂模式
// ══════════════════════════════════════════════════════════

const mode = ref('chat')

const STRATEGY_SETS = {
  operation: [
  {
    id: 'crisis-assess', icon: '🚨', label: '危机研判', desc: '快速评估舆情等级与传播风险', pushKanban: false,
    prompt: '请基于当前选中文件，对舆情事件进行研判：\n1. 事件性质（负面/中性/正面）\n2. 传播风险等级（高/中/低）及理由\n3. 可能的扩散路径\n4. 需要立即关注的核心问题\n请用结构化输出，简洁直接。',
  },
  {
    id: 'response-draft', icon: '✍️', label: '口径起草', desc: '生成官方回应初稿与话术', pushKanban: false,
    prompt: '请基于当前选中文件，起草一份官方回应口径：\n1. 第一反应声明（100字以内）\n2. 详细回应全文（300字以内）\n3. 发言人话术要点（3-5条）\n4. 需要规避的敏感表述\n语气要真诚、负责、专业。',
  },
  {
    id: 'sop-generate', icon: '📋', label: '生成 SOP', desc: '从文件内容自动生成处置流程', pushKanban: true,
    prompt: '请分析当前选中文件，生成一份标准化公关处置 SOP：\n- 按时间轴划分阶段（0-2h / 2-24h / 24-72h）\n- 每阶段包含：行动项、责任人、输出物\n- 标注关键决策节点\n- 末尾附风险提示\n输出为有编号的结构化流程。',
  },
  {
    id: 'action-plan', icon: '🎯', label: '行动方案', desc: '拆解为可执行的任务清单', pushKanban: true,
    prompt: '请基于当前选中文件，制定一份行动方案：\n- 按优先级排列任务（紧急/高/中/低）\n- 每个任务包含：具体行动、负责人、预期完成时间\n- 标注依赖关系\n- 共 5-8 个核心任务\n输出为编号列表，格式：序号. [优先级] 任务描述 | 负责人 | 时间',
  },
  {
    id: 'media-monitor', icon: '📡', label: '传播监测', desc: '分析舆情传播节点与关键媒体', pushKanban: false,
    prompt: '请基于当前选中文件，分析舆情传播情况：\n1. 主要传播平台与传播量级估算\n2. 关键KOL/媒体节点识别\n3. 用户情绪分布（正/负/中立 %）\n4. 二次传播风险点\n5. 建议介入时机与方式\n请给出可执行的监测建议。',
  },
  ],
  investment: [
  {
    id: 'media-content-plan', icon: '🧭', label: '内容策划', desc: '把资料转成可执行选题和内容框架', pushKanban: true,
    prompt: '请基于当前选中文件，生成一份新媒体内容策划：\n1. 核心主题与目标受众\n2. 3-5 个可发布选题\n3. 每个选题的标题、平台、内容结构、素材需求\n4. 按优先级给出本周执行顺序\n输出要结构化、可直接拆成任务。',
  },
  {
    id: 'media-copy-polish', icon: '✍️', label: '文案优化', desc: '提炼标题、钩子、金句和发布口径', pushKanban: false,
    prompt: '请基于当前选中文件，提炼一套新媒体发布文案：\n1. 5 个标题备选\n2. 3 个开头钩子\n3. 正文分段大纲\n4. 可直接使用的金句\n5. 结尾互动引导\n请保持表达清晰、有传播感。',
  },
  {
    id: 'media-schedule', icon: '🗓️', label: '发布排期', desc: '生成 7 天发布节奏与复盘指标', pushKanban: true,
    prompt: '请基于当前选中文件，制定 7 天新媒体发布排期：\n- 每天发布主题、平台、负责人、素材准备\n- 标注优先级和预计完成时间\n- 给出复盘指标：阅读、互动、转化或线索\n输出为编号列表或表格。',
  },
  {
    id: 'media-sop', icon: '📋', label: '生成 SOP', desc: '沉淀内容生产流程', pushKanban: true,
    prompt: '请基于当前选中文件，生成一份新媒体内容生产 SOP：\n- 选题确认\n- 素材收集\n- 文案撰写\n- 审核发布\n- 数据复盘\n每一步需要包含责任人、输入物、输出物和检查标准。',
  },
  ],
}

const currentStrategies = computed(() => STRATEGY_SETS[ws.activeScene] || STRATEGY_SETS.operation)

function findStrategyById(strategyId) {
  return Object.values(STRATEGY_SETS).flat().find((item) => item.id === strategyId)
}

const activeStrategy = ref(null)

function switchMode(m) {
  mode.value = m
  if (m === 'chat') activeStrategy.value = null
}

function feedStrategy(strategy) {
  activeStrategy.value = strategy.id
  const fileCtx = ws.selectedFiles.length
    ? `\n\n【已选文件】${ws.selectedFiles.map(f => f.name).join('、')}`
    : ''
  doSend(strategy.prompt + fileCtx, strategy.id)
  mode.value = 'chat'
}

// ══════════════════════════════════════════════════════════
// 核心发送逻辑 + 状态机驱动
// ══════════════════════════════════════════════════════════

async function doSend(text, strategyId = null) {
  if (!text || isStreaming.value) return
  panelOpen.value = true
  await loadMemoryOnce()

  // 关闭开场白，切换到 THINKING
  greetingDismissed.value = true
  copilotState.value = 'THINKING'

  messages.value.push({ role: 'user', content: text })
  const aiMsg = { role: 'assistant', content: '', strategyId, kanbanCards: null, pushed: false }
  messages.value.push(aiMsg)

  isStreaming.value = true
  abortCtrl.value = new AbortController()

  await nextTick()
  scrollToBottom()

  try {
    const res = await openAiExtractStream({
      prompt: text,
      files: ws.selectedFiles,
      context: {
        scene: ws.activeScene,
        activePage: ws.activePage,
        selectedFilesCount: ws.selectedFiles.length,
        memoryScope: MEMORY_SCOPE,
      },
      signal: abortCtrl.value.signal,
    })

    // 首 token 到达 → 切换到 STREAMING
    copilotState.value = 'STREAMING'

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        if (trimmed === 'data: [DONE]') return
        if (!trimmed.startsWith('data: ')) continue
        try {
          const json = JSON.parse(trimmed.slice(6))
          if (json.error) {
            aiMsg.content += `\n\n❌ ${json.error}`
          } else {
            const chunk = normalizeAiTextChunk(json.text ?? json.content ?? '')
            if (!chunk) continue
            aiMsg.content += chunk
            await nextTick()
            scrollToBottom()
          }
        } catch { /* skip */ }
      }
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      if (!aiMsg.content) aiMsg.content = '（已取消）'
    } else {
      aiMsg.content = `❌ ${err.message || '未知错误'}`
    }
  } finally {
    isStreaming.value = false
    abortCtrl.value = null
    copilotState.value = 'COMPLETED'
    if (!aiMsg.content) {
      const idx = messages.value.indexOf(aiMsg)
      if (idx > -1) messages.value.splice(idx, 1)
    } else if (strategyId) {
      const strategy = findStrategyById(strategyId)
      if (strategy?.pushKanban) {
        aiMsg.kanbanCards = parseKanbanCards(aiMsg.content, strategyId)
      }
    }
    persistMemory()
  }
}

function sendMessage() {
  const text = inputText.value.trim()
  if (!text) return
  inputText.value = ''
  doSend(text)
}

function stopStreaming() {
  if (abortCtrl.value) abortCtrl.value.abort()
}

/** 快捷动作点击 */
function onQuickAction(action) {
  const fileCtx = ws.selectedFiles.length
    ? `\n\n【已选文件】${ws.selectedFiles.map(f => f.name).join('、')}`
    : ''
  doSend(action.prompt + fileCtx)
}

/** 关闭开场白 */
function dismissGreeting() {
  greetingDismissed.value = true
  copilotState.value = 'IDLE'
}

function scrollToBottom() {
  if (chatBody.value) chatBody.value.scrollTop = chatBody.value.scrollHeight
}

function parseKanbanCards(text, strategyId) {
  const cards = []
  const lines = text.split('\n')
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const m = trimmed.match(/^\d{1,2}[\.\、\)\]]\s*(.+)/)
    if (m) {
      const content = m[1].trim()
      if (content.length < 4 || /^[一二三四五六七八九十]+[、\.\s]/.test(content)) continue
      let priority = 'mid'
      if (/\[紧急\]|\[高\]|\(紧急\)/.test(content)) priority = 'urgent'
      else if (/\[高\]/.test(content)) priority = 'high'
      else if (/\[中\]/.test(content)) priority = 'mid'
      else if (/\[低\]/.test(content)) priority = 'low'
      let owner = '待分配'
      const ownerMatch = content.match(/[|｜]\s*([^|｜\n]+)/g)
      if (ownerMatch && ownerMatch.length >= 2) owner = ownerMatch[0].replace(/^[|｜]\s*/, '').trim()
      let title = content.replace(/\[[^\]]+\]|\([^\)]+\)/g, '').replace(/[|｜][^|｜\n]+/g, '').trim()
      if (title.length < 3) title = content.slice(0, 50)
      cards.push({ title: title.slice(0, 80), priority, owner })
    }
  }
  return cards.length >= 2 ? cards : []
}

function pushToKanban(msg) {
  if (!msg.kanbanCards?.length) return
  queueKanbanCards(msg.kanbanCards, { source: 'ai' })
  msg.pushed = true
  persistMemory()
}

async function loadMemoryOnce(force = false) {
  if (memoryLoaded.value && !force) return
  try {
    const savedMessages = await loadAiMemory(MEMORY_SCOPE)
    if (savedMessages.length) {
      messages.value = savedMessages
    } else if (!messages.value.length) {
      messages.value = buildDefaultMessages()
    }
  } catch {
    if (!messages.value.length) messages.value = buildDefaultMessages()
  } finally {
    memoryLoaded.value = true
    await nextTick()
    scrollToBottom()
  }
}

async function persistMemory() {
  if (!memoryLoaded.value) memoryLoaded.value = true
  memorySaving.value = true
  try {
    await saveAiMemory(MEMORY_SCOPE, messages.value)
  } finally {
    memorySaving.value = false
  }
}

async function clearMemory() {
  if (isStreaming.value) return
  await clearAiMemory(MEMORY_SCOPE)
  messages.value = buildDefaultMessages()
  greetingData.value = null
  greetingDismissed.value = true
  copilotState.value = 'IDLE'
  memoryLoaded.value = true
}

function normalizeAiTextChunk(value) {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
}

function renderAssistantMessage(content) {
  const normalized = normalizeAiTextChunk(content)
  if (!normalized.trim()) return ''
  return marked.parse(normalized, { breaks: true, gfm: true })
}

function closePanel() {
  if (isStreaming.value && abortCtrl.value) abortCtrl.value.abort()
  panelOpen.value = false
  copilotState.value = 'IDLE'
}

function onKeydown(e) {
  if (e.key === 'Escape' && panelOpen.value) closePanel()
}
if (typeof window !== 'undefined') window.addEventListener('keydown', onKeydown)
onBeforeUnmount(() => {
  if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <!-- ═══ 右侧侧滑对话面板 ═══ -->
  <Teleport to="body">
    <!-- 遮罩层 -->
    <Transition name="copilot-backdrop">
      <div v-if="panelOpen" class="copilot-overlay" @click="closePanel" />
    </Transition>

    <!-- 面板主体 — Copilot Protocol §2 -->
    <Transition :name="hasOpenedOnce ? 'copilot-slide' : 'copilot-slide-first'">
      <div v-if="panelOpen" class="copilot-panel">
        <!-- 头部 -->
        <div class="copilot-panel__header">
          <div class="flex items-center gap-2">
            <span class="copilot-panel__dot" />
            <span class="copilot-panel__title">{{ assistantProfile.title }}</span>
            <span v-if="copilotState === 'THINKING'" class="copilot-panel__status copilot-panel__status--thinking">
              <span class="copilot-dot-pulse" />
              思考中
            </span>
            <span v-else-if="copilotState === 'STREAMING'" class="copilot-panel__status copilot-panel__status--streaming">
              <span class="copilot-dot-pulse" />
              输出中
            </span>
            <span v-else-if="copilotState === 'GREETING'" class="copilot-panel__status copilot-panel__status--greeting">
              {{ greetingData?.emoji || '👋' }} 场景已就绪
            </span>
          </div>
          <div class="copilot-panel__tools">
            <span class="copilot-panel__memory" :class="{ 'copilot-panel__memory--saving': memorySaving }">
              {{ memorySaving ? '记忆保存中' : '记忆已开启' }}
            </span>
            <button class="copilot-panel__tool-btn" :disabled="isStreaming" title="清空当前用户的 AI 对话记忆" @click="clearMemory">
              清空
            </button>
            <button class="copilot-panel__close" @click="closePanel">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>
          </div>
        </div>

        <!-- ── 开场白横幅 — Copilot Protocol §3 ── -->
        <div v-if="greetingData && !greetingDismissed && copilotState === 'GREETING'" class="copilot-greeting">
          <div class="copilot-greeting__text">
            <span class="copilot-greeting__emoji">{{ greetingData.emoji }}</span>
            {{ greetingData.message }}
          </div>
          <div v-if="greetingData.quickActions?.length" class="copilot-greeting__actions">
            <button
              v-for="action in greetingData.quickActions"
              :key="action.id"
              class="copilot-quick-btn"
              :class="`copilot-quick-btn--${action.style || 'gold'}`"
              @click="onQuickAction(action)"
            >
              <span class="copilot-quick-btn__icon">{{ action.icon }}</span>
              {{ action.label }}
            </button>
          </div>
          <button class="copilot-greeting__dismiss" @click="dismissGreeting">知道了</button>
        </div>

        <!-- 模式切换 Tab -->
        <div class="copilot-mode-tabs">
          <button
            class="copilot-mode-tab"
            :class="{ 'copilot-mode-tab--active': mode === 'chat' }"
            @click="switchMode('chat')"
          >💬 对话</button>
          <button
            class="copilot-mode-tab"
            :class="{ 'copilot-mode-tab--active': mode === 'strategy' }"
            @click="switchMode('strategy')"
          >🎯 策略投喂</button>
        </div>

        <!-- ── 对话模式 ── -->
        <template v-if="mode === 'chat'">
          <!-- 消息区 -->
          <div ref="chatBody" class="copilot-panel__body">
            <div
              v-for="(msg, i) in messages"
              :key="i"
              class="copilot-msg"
              :class="`copilot-msg--${msg.role}`"
            >
              <!-- AI 消息 -->
              <template v-if="msg.role === 'assistant'">
                <div class="copilot-msg__avatar copilot-msg__avatar--ai">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"/>
                  </svg>
                </div>
                <div class="copilot-msg__content">
                  <div class="copilot-msg__bubble copilot-msg__bubble--ai copilot-markdown" v-html="renderAssistantMessage(msg.content)" />
                  <!-- 推送到看板按钮 -->
                  <button
                    v-if="msg.kanbanCards?.length && !msg.pushed"
                    class="copilot-push-btn"
                    @click.stop="pushToKanban(msg)"
                  >
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/>
                    </svg>
                    推送 {{ msg.kanbanCards.length }} 个任务到看板
                  </button>
                  <span v-else-if="msg.pushed" class="copilot-push-done">✅ 已推送到看板</span>
                </div>
              </template>
              <!-- 用户消息 -->
              <template v-else>
                <div class="copilot-msg__bubble copilot-msg__bubble--user">{{ msg.content }}</div>
              </template>
            </div>
            <!-- 流式光标 -->
            <div v-if="isStreaming" class="copilot-msg copilot-msg--assistant">
              <div class="copilot-msg__avatar copilot-msg__avatar--ai">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"/>
                </svg>
              </div>
              <div class="copilot-msg__bubble copilot-msg__bubble--ai">
                <span class="copilot-cursor" />
              </div>
            </div>
          </div>

          <!-- 快捷动作栏 — 状态 GREETING/COMPLETED 时显示 -->
          <div v-if="showQuickActions && mode === 'chat' && !greetingData" class="copilot-quick-bar">
            <button
              v-for="action in currentQuickActions"
              :key="action.id"
              class="copilot-quick-btn"
              :class="`copilot-quick-btn--${action.style || 'gold'}`"
              @click="onQuickAction(action)"
            >
              <span class="copilot-quick-btn__icon">{{ action.icon }}</span>
              {{ action.label }}
            </button>
          </div>

          <!-- 底部输入 -->
          <div class="copilot-panel__footer">
            <div v-if="isStreaming" class="copilot-stop-bar">
              <button class="copilot-stop-btn" @click="stopStreaming">
                <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                  <rect x="6" y="6" width="12" height="12" rx="2"/>
                </svg>
                停止生成
              </button>
            </div>
            <div v-else class="copilot-input-bar">
              <input
                ref="inputRef"
                v-model="inputText"
                class="copilot-input"
                :placeholder="copilotState === 'GREETING' ? '输入问题或选择快捷动作...' : '输入问题，按 Enter 发送...'"
                @keyup.enter="sendMessage"
              />
              <button
                class="copilot-send-btn"
                :class="{ 'copilot-send-btn--active': inputText.trim() }"
                :disabled="!inputText.trim()"
                @click="sendMessage"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19V5m0 0l-7 7m7-7l7 7"/>
                </svg>
              </button>
            </div>
          </div>
        </template>

        <!-- ── 策略投喂模式 ── -->
        <template v-else>
          <div class="copilot-strategy-panel">
            <div class="copilot-strategy-ctx">
              <svg class="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
              </svg>
              <span v-if="ws.selectedFiles.length">
                已选 <strong>{{ ws.selectedFiles.length }}</strong> 个文件作为上下文
              </span>
              <span v-else class="copilot-strategy-ctx--warn">未选文件，策略将基于通用知识生成</span>
            </div>

            <div class="copilot-strategy-list">
              <button
                v-for="s in currentStrategies"
                :key="s.id"
                class="copilot-strategy-card"
                :class="{ 'copilot-strategy-card--active': activeStrategy === s.id }"
                :disabled="isStreaming"
                @click="feedStrategy(s)"
              >
                <span class="copilot-strategy-card__icon">{{ s.icon }}</span>
                <div class="copilot-strategy-card__body">
                  <span class="copilot-strategy-card__label">{{ s.label }}</span>
                  <span class="copilot-strategy-card__desc">{{ s.desc }}</span>
                </div>
                <svg class="copilot-strategy-card__arrow w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
                </svg>
              </button>
            </div>

            <p class="copilot-strategy-tip">点击策略卡片，AI 将自动注入文件上下文并生成分析报告</p>
          </div>
        </template>
      </div>
    </Transition>
  </Teleport>

  <!-- ═══ 侧栏常驻入口（通过 slot 暴露给 AppSidebar） ═══ -->
</template>

<style scoped>
/* ══════════════════════════════════════════════════════════
   Copilot Protocol v1.0.0 — 样式系统
   全部使用 design tokens 变量，禁止硬编码
   ══════════════════════════════════════════════════════════ */

/* ── 遮罩层 ── */
.copilot-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-drawer, 800);
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}
body.scene-operation .copilot-overlay {
  background: rgba(0, 0, 0, 0.4);
}

/* ── 遮罩过渡 — Copilot Protocol §2.1 ── */
.copilot-backdrop-enter-active { transition: opacity var(--duration-slower, 0.35s) var(--ease-out-expo, cubic-bezier(0.16, 1, 0.3, 1)); }
.copilot-backdrop-leave-active { transition: opacity var(--duration-normal, 0.2s) var(--ease-in-out, cubic-bezier(0.4, 0, 1, 1)); }
.copilot-backdrop-enter-from,
.copilot-backdrop-leave-to { opacity: 0; }

/* ── 面板入场（标准） — 350ms 阻尼曲线 ── */
.copilot-slide-enter-active {
  transition: transform var(--duration-slower, 0.35s) var(--ease-out-expo, cubic-bezier(0.16, 1, 0.3, 1));
}
.copilot-slide-leave-active {
  transition: transform var(--duration-normal, 0.2s) var(--ease-in-out, cubic-bezier(0.4, 0, 1, 1));
}
.copilot-slide-enter-from { transform: translateX(100%); }
.copilot-slide-leave-to { transform: translateX(100%); }

/* ── 面板入场（首次）— 带回弹 2px — Copilot Protocol §2.3 ── */
.copilot-slide-first-enter-active {
  animation: copilot-damping 400ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.copilot-slide-first-leave-active {
  transition: transform var(--duration-normal, 0.2s) var(--ease-in-out, cubic-bezier(0.4, 0, 1, 1));
}
.copilot-slide-first-enter-from { transform: translateX(100%); }
.copilot-slide-first-leave-to { transform: translateX(100%); }

@keyframes copilot-damping {
  0%   { transform: translateX(100%); }
  65%  { transform: translateX(-2px); }
  100% { transform: translateX(0); }
}

/* ── 面板主体 ── */
.copilot-panel {
  position: fixed;
  top: 56px;
  right: 0;
  bottom: 0;
  width: 420px;
  max-width: 100vw;
  z-index: calc(var(--z-drawer, 800) + 1);
  display: flex;
  flex-direction: column;
  background: var(--bg-base);
  border-left: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
  box-shadow: var(--shadow-panel, -8px 0 40px rgba(0, 0, 0, 0.5));
}

/* 头部 */
.copilot-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-4, 16px) var(--space-5, 20px);
  border-bottom: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
  flex-shrink: 0;
}
.copilot-panel__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--brand);
  box-shadow: var(--glow-brand, 0 0 8px rgba(240, 185, 11, 0.4));
}
.copilot-panel__title {
  font-size: var(--text-md, 14px);
  font-weight: var(--weight-bold, 700);
  color: var(--text-primary, #EAECEF);
  letter-spacing: -0.01em;
}
.copilot-panel__status {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1, 4px);
  font-size: var(--text-sm, 11px);
  color: var(--brand);
  font-weight: var(--weight-medium, 500);
}
.copilot-panel__tools {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2, 8px);
}
.copilot-panel__memory {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1, 4px);
  padding: 4px 8px;
  border-radius: var(--radius-full, 999px);
  background: var(--brand-dim, rgba(240, 185, 11, 0.08));
  color: var(--brand);
  border: 1px solid var(--brand-border, rgba(240, 185, 11, 0.16));
  font-size: var(--text-sm, 11px);
  font-weight: var(--weight-semibold, 600);
}
.copilot-panel__memory::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: currentColor;
  opacity: 0.86;
}
.copilot-panel__memory--saving::before {
  animation: dot-pulse 1.2s ease-in-out infinite;
}
.copilot-panel__tool-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-full, 999px);
  color: var(--text-secondary, #848E9C);
  background: var(--bg-surface, rgba(255, 255, 255, 0.04));
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
  cursor: pointer;
  font-size: var(--text-sm, 11px);
  font-weight: var(--weight-semibold, 600);
}
.copilot-panel__tool-btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}
.copilot-panel__close {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-md, 8px);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary, #848E9C);
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  transition: all var(--duration-fast, 0.15s) ease;
}
.copilot-panel__close:hover {
  background: var(--bg-surface, rgba(255, 255, 255, 0.04));
  border-color: var(--border-subtle, rgba(255, 255, 255, 0.06));
  color: var(--text-primary, #EAECEF);
}

/* 脉冲圆点 */
.copilot-dot-pulse {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--brand);
  animation: dot-pulse 1.2s ease-in-out infinite;
}
@keyframes dot-pulse {
  0%, 100% { opacity: 0.4; transform: scale(0.8); }
  50% { opacity: 1; transform: scale(1.2); }
}

/* ═══ 开场白横幅 — Copilot Protocol §3 ═══ */
.copilot-greeting {
  padding: var(--space-4, 16px) var(--space-5, 20px);
  background: var(--brand-dim, rgba(240, 185, 11, 0.08));
  border-bottom: 1px solid var(--brand-border, rgba(240, 185, 11, 0.15));
  flex-shrink: 0;
}
.copilot-greeting__text {
  font-size: var(--text-base, 13px);
  color: var(--text-primary, #EAECEF);
  line-height: var(--leading-normal, 1.5);
  margin-bottom: var(--space-3, 12px);
}
.copilot-greeting__emoji {
  font-size: var(--text-lg, 16px);
}
.copilot-greeting__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2, 8px);
  margin-bottom: var(--space-3, 12px);
}
.copilot-greeting__dismiss {
  font-size: var(--text-sm, 11px);
  color: var(--text-tertiary, rgba(148, 163, 184, 0.5));
  background: none;
  border: none;
  cursor: pointer;
  padding: var(--space-1, 4px) 0;
  transition: color var(--duration-fast, 0.15s);
}
.copilot-greeting__dismiss:hover {
  color: var(--text-secondary, #848E9C);
}

/* ═══ 快捷动作按钮 — Copilot Protocol §6 ═══ */
.copilot-quick-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1, 4px);
  padding: var(--space-1, 4px) var(--space-3, 12px);
  border-radius: var(--radius-full, 999px);
  font-size: var(--text-sm, 11px);
  font-weight: var(--weight-semibold, 600);
  border: 1px solid;
  cursor: pointer;
  transition: all var(--duration-fast, 0.15s) ease;
  flex-shrink: 0;
}
.copilot-quick-btn__icon {
  font-size: var(--text-base, 13px);
  line-height: 1;
}

/* gold 样式 */
.copilot-quick-btn--gold {
  background: rgba(240, 185, 11, 0.08);
  color: var(--brand);
  border-color: rgba(240, 185, 11, 0.2);
}
.copilot-quick-btn--gold:hover {
  background: rgba(240, 185, 11, 0.15);
  border-color: rgba(240, 185, 11, 0.35);
}
/* blue 样式 */
.copilot-quick-btn--blue {
  background: rgba(96, 165, 250, 0.08);
  color: #60A5FA;
  border-color: rgba(96, 165, 250, 0.2);
}
.copilot-quick-btn--blue:hover {
  background: rgba(96, 165, 250, 0.15);
  border-color: rgba(96, 165, 250, 0.35);
}

body.scene-operation .copilot-quick-btn--gold {
  background: rgba(14, 203, 129, 0.06);
  color: var(--crisis-green);
  border-color: rgba(14, 203, 129, 0.2);
}
body.scene-operation .copilot-quick-btn--gold:hover {
  background: rgba(14, 203, 129, 0.12);
  border-color: rgba(14, 203, 129, 0.35);
}
body.scene-operation .copilot-quick-btn--blue {
  background: rgba(96, 165, 250, 0.06);
  color: #3B82F6;
  border-color: rgba(96, 165, 250, 0.2);
}
body.scene-operation .copilot-greeting {
  background: rgba(14, 203, 129, 0.06);
  border-bottom-color: rgba(14, 203, 129, 0.15);
}

/* 快捷动作栏（对话底部） */
.copilot-quick-bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2, 8px);
  padding: var(--space-3, 12px) var(--space-5, 20px);
  border-top: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
  flex-shrink: 0;
}

/* ── 消息区 ── */
.copilot-panel__body {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-5, 20px);
  display: flex;
  flex-direction: column;
  gap: var(--space-4, 16px);
}

/* 消息行 */
.copilot-msg {
  display: flex;
  gap: var(--space-2, 8px);
  max-width: 100%;
}
.copilot-msg--user { justify-content: flex-end; }
.copilot-msg--assistant { justify-content: flex-start; }

/* 头像 */
.copilot-msg__avatar {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-md, 8px);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 2px;
}
.copilot-msg__avatar--ai {
  background: var(--brand-dim, rgba(240, 185, 11, 0.12));
  color: var(--brand);
  border: 1px solid var(--brand-border, rgba(240, 185, 11, 0.25));
}

/* 气泡 */
.copilot-msg__bubble {
  max-width: 320px;
  padding: var(--space-2, 8px) var(--space-3, 12px);
  border-radius: var(--radius-2xl, 16px);
  font-size: var(--text-base, 13px);
  line-height: var(--leading-normal, 1.6);
  word-break: break-word;
}
.copilot-msg__bubble--ai {
  background: var(--bg-surface, rgba(255, 255, 255, 0.04));
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
  color: var(--text-primary, #EAECEF);
  border-top-left-radius: var(--radius-xs, 4px);
}
.copilot-msg__bubble--user {
  background: var(--brand-dim, rgba(240, 185, 11, 0.12));
  border: 1px solid var(--brand-border, rgba(240, 185, 11, 0.25));
  color: var(--text-primary, #EAECEF);
  border-top-right-radius: var(--radius-xs, 4px);
}
.copilot-markdown :deep(p) {
  margin: 0 0 8px;
}
.copilot-markdown :deep(p:last-child) {
  margin-bottom: 0;
}
.copilot-markdown :deep(ul),
.copilot-markdown :deep(ol) {
  margin: 8px 0;
  padding-left: 18px;
}
.copilot-markdown :deep(li) {
  margin: 4px 0;
}
.copilot-markdown :deep(strong) {
  color: var(--text-primary, #fff);
}
.copilot-markdown :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 10px 0;
  font-size: 13px;
}
.copilot-markdown :deep(th),
.copilot-markdown :deep(td) {
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.08));
  padding: 6px 8px;
  text-align: left;
  vertical-align: top;
}
.copilot-markdown :deep(th) {
  color: var(--brand);
  background: var(--brand-dim, rgba(240, 185, 11, 0.08));
}

/* 流式光标 */
.copilot-cursor {
  display: inline-block;
  width: 6px;
  height: 14px;
  background: var(--brand);
  border-radius: 2px;
  animation: blink-cursor 0.8s ease-in-out infinite;
  vertical-align: text-bottom;
}
@keyframes blink-cursor {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

/* 底部 */
.copilot-panel__footer {
  padding: var(--space-3, 12px) var(--space-4, 16px);
  border-top: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
  flex-shrink: 0;
}

/* 输入栏 */
.copilot-input-bar {
  display: flex;
  align-items: center;
  gap: var(--space-2, 8px);
}
.copilot-input {
  flex: 1;
  padding: var(--space-2, 8px) var(--space-3, 12px);
  border-radius: var(--radius-xl, 12px);
  font-size: var(--text-base, 13px);
  background: var(--bg-input, rgba(0, 0, 0, 0.25));
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
  color: var(--text-primary, #EAECEF);
  outline: none;
  transition: all var(--duration-normal, 0.2s) ease;
}
.copilot-input::placeholder { color: var(--text-tertiary, rgba(148, 163, 184, 0.5)); }
.copilot-input:focus {
  border-color: var(--border-focus, rgba(240, 185, 11, 0.25));
  box-shadow: 0 0 0 3px var(--brand-dim, rgba(240, 185, 11, 0.08));
}

/* 发送按钮 */
.copilot-send-btn {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-xl, 12px);
  background: var(--bg-surface, rgba(255, 255, 255, 0.04));
  color: var(--text-secondary, #848E9C);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
  cursor: pointer;
  transition: all var(--duration-normal, 0.2s) ease;
  flex-shrink: 0;
}
.copilot-send-btn--active {
  background: var(--brand);
  color: var(--bg-base);
  border-color: var(--brand);
}
.copilot-send-btn:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

/* 停止按钮 */
.copilot-stop-bar {
  display: flex;
  justify-content: center;
}
.copilot-stop-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: var(--space-2, 8px) var(--space-4, 16px);
  border-radius: var(--radius-lg, 10px);
  font-size: var(--text-sm, 11px);
  font-weight: var(--weight-semibold, 600);
  color: var(--text-secondary, #848E9C);
  background: var(--bg-surface, rgba(255, 255, 255, 0.04));
  border: 1px solid var(--border-hover, rgba(255, 255, 255, 0.16));
  cursor: pointer;
  transition: all var(--duration-fast, 0.15s) ease;
}
.copilot-stop-btn:hover {
  background: var(--color-danger-dim, rgba(246, 70, 93, 0.12));
  color: var(--color-error);
  border-color: rgba(246, 70, 93, 0.2);
}

/* ═══ 模式 Tab ═══ */
.copilot-mode-tabs {
  display: flex;
  gap: var(--space-1, 4px);
  padding: var(--space-2, 8px) var(--space-4, 16px) 0;
  border-bottom: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
  flex-shrink: 0;
}
.copilot-mode-tab {
  flex: 1;
  padding: var(--space-2, 8px) 0;
  border-radius: var(--radius-md, 8px) var(--radius-md, 8px) 0 0;
  font-size: var(--text-sm, 11px);
  font-weight: var(--weight-semibold, 600);
  color: var(--text-secondary, #848E9C);
  background: transparent;
  border: 1px solid transparent;
  border-bottom: none;
  cursor: pointer;
  transition: all var(--duration-fast, 0.15s) ease;
  margin-bottom: -1px;
}
.copilot-mode-tab:hover {
  color: var(--text-primary, #EAECEF);
  background: var(--bg-surface, rgba(255, 255, 255, 0.04));
}
.copilot-mode-tab--active {
  color: var(--brand);
  background: var(--bg-base);
  border-color: var(--border-subtle, rgba(255, 255, 255, 0.06));
}

/* ═══ 策略投喂面板 ═══ */
.copilot-strategy-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0;
  overflow-y: auto;
  padding: var(--space-4, 16px);
}
.copilot-strategy-ctx {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: var(--text-sm, 11px);
  color: var(--text-secondary, #848E9C);
  background: var(--bg-surface, rgba(255, 255, 255, 0.04));
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
  border-radius: var(--radius-md, 8px);
  padding: var(--space-2, 8px) var(--space-3, 12px);
  margin-bottom: 14px;
}
.copilot-strategy-ctx strong { color: var(--brand); font-weight: var(--weight-bold, 700); }
.copilot-strategy-ctx--warn { color: var(--color-error); }

.copilot-strategy-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2, 8px);
}
.copilot-strategy-card {
  display: flex;
  align-items: center;
  gap: var(--space-3, 12px);
  padding: var(--space-3, 12px) var(--space-4, 16px);
  border-radius: var(--radius-xl, 12px);
  background: var(--bg-surface, rgba(255, 255, 255, 0.04));
  border: 1px solid var(--border-subtle, rgba(255, 255, 255, 0.06));
  cursor: pointer;
  text-align: left;
  transition: all var(--duration-fast, 0.15s) ease;
  width: 100%;
}
.copilot-strategy-card:hover {
  background: var(--brand-dim, rgba(240, 185, 11, 0.06));
  border-color: var(--brand-border, rgba(240, 185, 11, 0.25));
}
.copilot-strategy-card:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.copilot-strategy-card--active {
  border-color: var(--brand) !important;
  box-shadow: 0 0 0 2px var(--brand-dim, rgba(240, 185, 11, 0.12));
}

.copilot-strategy-card__icon {
  font-size: var(--text-2xl, 22px);
  flex-shrink: 0;
  line-height: 1;
}
.copilot-strategy-card__body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.copilot-strategy-card__label {
  font-size: var(--text-base, 13px);
  font-weight: var(--weight-bold, 700);
  color: var(--text-primary, #EAECEF);
}
.copilot-strategy-card__desc {
  font-size: var(--text-sm, 11px);
  color: var(--text-secondary, #848E9C);
  line-height: 1.4;
}
.copilot-strategy-card__arrow {
  color: var(--text-secondary, #848E9C);
  flex-shrink: 0;
  transition: transform var(--duration-fast, 0.15s) ease;
}
.copilot-strategy-card:hover .copilot-strategy-card__arrow {
  transform: translateX(3px);
  color: var(--brand);
}

.copilot-strategy-tip {
  font-size: var(--text-xs, 10px);
  color: var(--text-secondary, #848E9C);
  text-align: center;
  margin-top: var(--space-4, 16px);
  opacity: 0.6;
  line-height: var(--leading-normal, 1.5);
}

/* ── 推送到看板按钮 ── */
.copilot-msg__content { display: flex; flex-direction: column; gap: 6px; }
.copilot-push-btn {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 6px 12px; border-radius: var(--radius-md, 8px);
  font-size: var(--text-sm, 11px); font-weight: var(--weight-semibold, 600);
  background: var(--color-success-dim, rgba(14, 203, 129, 0.08));
  color: var(--color-success);
  border: 1px dashed var(--brand-border, rgba(14, 203, 129, 0.3));
  cursor: pointer; transition: all var(--duration-fast, 0.15s) ease; align-self: flex-start;
}
.copilot-push-btn:hover {
  background: var(--color-success);
  color: #fff; border-style: solid;
}
.copilot-push-done {
  font-size: var(--text-xs, 10px); font-weight: var(--weight-semibold, 600);
  color: var(--color-success); opacity: 0.7;
  align-self: flex-start;
}

/* ═══ 舆情公关亮色模式覆盖 ═══ */
body.scene-operation .copilot-panel {
  background: #fff;
  border-left-color: rgba(0, 0, 0, 0.06);
  box-shadow: var(--shadow-panel, -4px 0 24px rgba(0, 0, 0, 0.06));
}
body.scene-operation .copilot-msg__bubble--ai {
  background: rgba(0, 0, 0, 0.03);
  border-color: rgba(0, 0, 0, 0.08);
  color: var(--text-primary);
}
body.scene-operation .copilot-msg__bubble--user {
  background: rgba(14, 203, 129, 0.08);
  border-color: rgba(14, 203, 129, 0.15);
  color: var(--text-primary);
}
body.scene-operation .copilot-msg__avatar--ai {
  background: rgba(14, 203, 129, 0.1);
  color: var(--crisis-green);
  border-color: rgba(14, 203, 129, 0.2);
}
body.scene-operation .copilot-send-btn--active {
  background: var(--crisis-green);
  color: #fff;
  border-color: var(--crisis-green);
}
body.scene-operation .copilot-panel__dot {
  background: var(--crisis-green);
  box-shadow: 0 0 8px rgba(14, 203, 129, 0.4);
}
body.scene-operation .copilot-panel__title { color: var(--text-primary); }
body.scene-operation .copilot-panel__close { color: #5E6673; }
body.scene-operation .copilot-panel__close:hover { color: var(--text-primary); }
body.scene-operation .copilot-panel__memory {
  background: rgba(14, 203, 129, 0.08);
  color: #0f9f6e;
  border-color: rgba(14, 203, 129, 0.18);
}
body.scene-operation .copilot-panel__tool-btn {
  background: rgba(15, 23, 42, 0.04);
  color: #5E6673;
  border-color: rgba(15, 23, 42, 0.08);
}
body.scene-operation .copilot-panel__tool-btn:hover {
  color: var(--text-primary);
  background: rgba(15, 23, 42, 0.06);
}
body.scene-operation .copilot-mode-tabs { border-bottom-color: rgba(0, 0, 0, 0.07); }
body.scene-operation .copilot-mode-tab { color: #848E9C; }
body.scene-operation .copilot-mode-tab:hover { color: var(--text-primary); background: rgba(0, 0, 0, 0.03); }
body.scene-operation .copilot-mode-tab--active { color: var(--crisis-green); background: #fff; border-color: rgba(0, 0, 0, 0.07); }
body.scene-operation .copilot-input {
  background: rgba(0, 0, 0, 0.03);
  border-color: rgba(0, 0, 0, 0.1);
}
body.scene-operation .copilot-input:focus {
  border-color: var(--crisis-green);
  box-shadow: 0 0 0 3px rgba(14, 203, 129, 0.1);
}
body.scene-operation .copilot-strategy-ctx {
  background: rgba(0, 0, 0, 0.03);
  border-color: rgba(0, 0, 0, 0.08);
  color: #5E6673;
}
body.scene-operation .copilot-strategy-ctx strong { color: var(--crisis-green); }
body.scene-operation .copilot-strategy-card {
  background: rgba(0, 0, 0, 0.02);
  border-color: rgba(0, 0, 0, 0.08);
}
body.scene-operation .copilot-strategy-card:hover {
  background: rgba(14, 203, 129, 0.05);
  border-color: rgba(14, 203, 129, 0.25);
}
body.scene-operation .copilot-strategy-card--active {
  border-color: var(--crisis-green) !important;
  box-shadow: 0 0 0 2px rgba(14, 203, 129, 0.1);
}
body.scene-operation .copilot-strategy-card__label { color: var(--text-primary); }
body.scene-operation .copilot-strategy-card__desc { color: #5E6673; }
body.scene-operation .copilot-strategy-card:hover .copilot-strategy-card__arrow { color: var(--crisis-green); }
body.scene-operation .copilot-strategy-tip { color: #848E9C; }
body.scene-operation .copilot-push-btn {
  background: rgba(14, 203, 129, 0.06);
  color: var(--crisis-green); border-color: rgba(14, 203, 129, 0.25);
}
body.scene-operation .copilot-push-btn:hover {
  background: var(--crisis-green); color: #fff;
}
body.scene-operation .copilot-quick-bar {
  border-top-color: rgba(0, 0, 0, 0.07);
}
body.scene-operation .copilot-greeting__text { color: var(--text-primary); }
body.scene-operation .copilot-greeting__dismiss { color: #848E9C; }
body.scene-operation .copilot-greeting__dismiss:hover { color: var(--text-primary); }
body.scene-operation .copilot-dot-pulse { background: var(--crisis-green); }
body.scene-operation .copilot-cursor { background: var(--crisis-green); }

/* ── 响应式 ──────────────────────────────────────────── */
@media (max-width: 767px) {
  .copilot-panel {
    width: 100vw;
    max-width: 100vw;
    top: 0;
    border-radius: 0;
  }
  .copilot-msg__bubble {
    max-width: 85%;
  }
  .copilot-input {
    font-size: 17px; /* 防止 iOS 自动缩放 */
  }
  .copilot-header {
    padding: 12px 14px;
  }
  .copilot-body {
    padding: 12px 10px;
  }
  .copilot-quick-bar {
    padding: 8px 10px;
    gap: 4px;
  }
}
</style>
