<template>
  <section class="workflow-progress-card">
    <div class="workflow-progress-card__head">
      <div>
        <p class="kicker">Workflow Thread</p>
        <h2>内容链路进度</h2>
        <span>从素材到复盘复用，每一步都能直接跳到对应工作区。</span>
      </div>
      <strong>{{ completedCount }}/{{ steps.length }} 已就绪</strong>
    </div>

    <div class="workflow-progress-track" :style="{ '--progress': `${progressPercent}%` }">
      <button
        v-for="step in steps"
        :key="step.key"
        type="button"
        class="workflow-progress-step"
        :class="[`is-${step.state}`, { 'is-active': step.active }]"
        @click="$emit('select', step.workspace)"
      >
        <i>{{ step.index }}</i>
        <span>{{ step.label }}</span>
        <strong>{{ step.value }}</strong>
        <em>{{ step.hint }}</em>
      </button>
    </div>

    <div v-if="handoffStep" class="workflow-handoff" :class="`is-${handoffStep.state}`">
      <div class="workflow-handoff__copy">
        <span>{{ handoffEyebrow }}</span>
        <strong>{{ handoffTitle }}</strong>
        <p>{{ handoffSummary }}</p>
      </div>
      <button type="button" @click="$emit('select', handoffStep.workspace)">
        {{ handoffActionLabel }}
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  steps: { type: Array, required: true },
})

defineEmits(['select'])

const completedCount = computed(() => props.steps.filter(step => step.state === 'done').length)
const progressPercent = computed(() => {
  if (!props.steps.length) return 0
  return Math.round((completedCount.value / props.steps.length) * 100)
})
const handoffStep = computed(() => {
  if (!props.steps.length) return null
  return props.steps.find(step => step.state !== 'done') || props.steps[props.steps.length - 1]
})
const handoffSourceStep = computed(() => {
  if (!handoffStep.value) return null
  const index = props.steps.findIndex(step => step.key === handoffStep.value.key)
  return index > 0 ? props.steps[index - 1] : null
})
const isWorkflowComplete = computed(() => props.steps.length > 0 && completedCount.value === props.steps.length)
const handoffEyebrow = computed(() => {
  if (isWorkflowComplete.value) return '本轮链路已完整'
  return handoffStep.value?.state === 'working' ? '当前该推进' : '下一步准备'
})
const handoffTitle = computed(() => {
  if (!handoffStep.value) return '先建立内容链路'
  if (isWorkflowComplete.value) return '从复盘复用进入下一轮选题'
  return `${handoffStep.value.label} · ${handoffStep.value.value}`
})
const handoffSummary = computed(() => {
  if (!handoffStep.value) return '先收集素材或生成主题，系统会自动串起后续步骤。'
  if (isWorkflowComplete.value) return '挑出高表现内容继续生成二次选题，或回到素材区补充下一轮线索。'
  if (handoffSourceStep.value?.state === 'done') {
    return `${handoffSourceStep.value.label} 已就绪，现在把它交接到 ${handoffStep.value.label}。`
  }
  return handoffStep.value.hint
})
const handoffActionLabel = computed(() => {
  if (!handoffStep.value) return '查看工作区'
  if (isWorkflowComplete.value) return '进入复盘复用'
  return handoffStep.value.state === 'working' ? `继续${handoffStep.value.label}` : `准备${handoffStep.value.label}`
})
</script>

<style scoped>
.workflow-progress-card {
  overflow: hidden;
  position: relative;
  padding: 18px;
  border: 1px solid rgba(20, 184, 166, 0.18);
  border-radius: 28px;
  background:
    radial-gradient(circle at 8% 0%, rgba(20, 184, 166, 0.16), transparent 34%),
    radial-gradient(circle at 94% 18%, rgba(245, 158, 11, 0.18), transparent 34%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.94), rgba(240, 253, 250, 0.8));
  box-shadow: 0 18px 44px rgba(15, 23, 42, 0.08);
}

.workflow-progress-card::before {
  content: '';
  position: absolute;
  inset: 0;
  opacity: 0.58;
  background: repeating-linear-gradient(90deg, rgba(15, 118, 110, 0.045) 0 1px, transparent 1px 48px);
  mask-image: linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent);
  pointer-events: none;
}

.workflow-progress-card__head {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.workflow-progress-card__head h2 {
  margin: 0;
  color: var(--text-primary);
  font-size: 20px;
  font-weight: 950;
  letter-spacing: -0.04em;
}

.workflow-progress-card__head span {
  display: block;
  margin-top: 4px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 850;
}

.workflow-progress-card__head strong {
  flex-shrink: 0;
  padding: 6px 11px;
  border: 1px solid rgba(20, 184, 166, 0.2);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
  color: #0f766e;
  font-size: 12px;
  font-weight: 950;
}

.workflow-progress-track {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 9px;
}

.workflow-progress-track::before,
.workflow-progress-track::after {
  content: '';
  position: absolute;
  top: 21px;
  left: 22px;
  right: 22px;
  height: 2px;
  border-radius: 999px;
  background: rgba(15, 118, 110, 0.12);
}

.workflow-progress-track::after {
  right: auto;
  width: var(--progress);
  max-width: calc(100% - 44px);
  background: linear-gradient(90deg, #14b8a6, #f59e0b);
}

.workflow-progress-step {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 5px;
  justify-items: start;
  min-width: 0;
  padding: 10px;
  text-align: left;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.76);
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.workflow-progress-step:hover,
.workflow-progress-step.is-active {
  transform: translateY(-2px);
  border-color: rgba(245, 158, 11, 0.34);
  box-shadow: 0 14px 30px rgba(245, 158, 11, 0.12);
}

.workflow-progress-step i {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
  color: var(--text-tertiary);
  font-size: 11px;
  font-style: normal;
  font-weight: 950;
}

.workflow-progress-step.is-done i {
  background: linear-gradient(135deg, #14b8a6, #0f766e);
  color: #fff;
}

.workflow-progress-step.is-working i {
  background: linear-gradient(135deg, #f59e0b, #f97316);
  color: #fff;
}

.workflow-progress-step span {
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 950;
}

.workflow-progress-step strong {
  overflow: hidden;
  max-width: 100%;
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 950;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.workflow-progress-step em {
  display: -webkit-box;
  overflow: hidden;
  color: var(--text-tertiary);
  font-size: 11px;
  font-style: normal;
  font-weight: 800;
  line-height: 1.35;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.workflow-handoff {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 14px;
  padding: 12px 14px;
  border: 1px solid rgba(15, 118, 110, 0.12);
  border-radius: 20px;
  background:
    linear-gradient(135deg, rgba(20, 184, 166, 0.12), rgba(255, 255, 255, 0.8)),
    rgba(255, 255, 255, 0.72);
}

.workflow-handoff::before {
  content: '';
  width: 4px;
  align-self: stretch;
  border-radius: 999px;
  background: linear-gradient(180deg, #14b8a6, #f59e0b);
  box-shadow: 0 10px 20px rgba(20, 184, 166, 0.16);
}

.workflow-handoff.is-todo {
  border-color: rgba(148, 163, 184, 0.22);
  background:
    linear-gradient(135deg, rgba(148, 163, 184, 0.12), rgba(255, 255, 255, 0.82)),
    rgba(255, 255, 255, 0.74);
}

.workflow-handoff__copy {
  flex: 1;
  min-width: 0;
}

.workflow-handoff__copy span {
  display: block;
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
  letter-spacing: 0.12em;
}

.workflow-handoff__copy strong {
  display: block;
  overflow: hidden;
  margin-top: 3px;
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 950;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.workflow-handoff__copy p {
  margin: 3px 0 0;
  color: var(--text-tertiary);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.45;
}

.workflow-handoff button {
  flex-shrink: 0;
  min-height: 40px;
  padding: 0 15px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(135deg, #0f766e, #14b8a6);
  color: #fff;
  font-size: 12px;
  font-weight: 950;
  box-shadow: 0 12px 24px rgba(20, 184, 166, 0.2);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.workflow-handoff button:hover {
  transform: translateY(-1px);
  box-shadow: 0 16px 28px rgba(20, 184, 166, 0.26);
}

@media (prefers-reduced-motion: reduce) {
  .workflow-progress-step,
  .workflow-handoff button {
    transition: none;
  }

  .workflow-progress-step:hover,
  .workflow-progress-step.is-active,
  .workflow-handoff button:hover {
    transform: none;
  }
}

@media (max-width: 1023px) {
  .workflow-progress-track {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .workflow-progress-track::before,
  .workflow-progress-track::after {
    display: none;
  }
}

@media (max-width: 767px) {
  .workflow-progress-card__head {
    flex-direction: column;
  }

  .workflow-progress-track {
    display: flex;
    gap: 8px;
    margin: 0 -4px;
    overflow-x: auto;
    padding: 2px 4px 5px;
    scroll-snap-type: x proximity;
    scrollbar-width: none;
  }

  .workflow-progress-track::-webkit-scrollbar {
    display: none;
  }

  .workflow-progress-step {
    flex: 0 0 154px;
    scroll-snap-align: start;
  }

  .workflow-handoff {
    align-items: stretch;
    flex-direction: column;
  }

  .workflow-handoff::before {
    width: auto;
    height: 4px;
  }

  .workflow-handoff button {
    width: 100%;
    min-height: 44px;
  }
}
</style>
