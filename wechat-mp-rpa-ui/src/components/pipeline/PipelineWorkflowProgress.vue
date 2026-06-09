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
</script>

<style scoped>
.workflow-progress-card {
  overflow: hidden;
  padding: 18px;
  border: 1px solid rgba(20, 184, 166, 0.18);
  border-radius: 28px;
  background:
    radial-gradient(circle at 8% 0%, rgba(20, 184, 166, 0.16), transparent 34%),
    radial-gradient(circle at 94% 18%, rgba(245, 158, 11, 0.18), transparent 34%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.94), rgba(240, 253, 250, 0.8));
  box-shadow: 0 18px 44px rgba(15, 23, 42, 0.08);
}

.workflow-progress-card__head {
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
  height: 3px;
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
  padding: 11px;
  text-align: left;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 20px;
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
  }

  .workflow-progress-step {
    flex: 0 0 154px;
    scroll-snap-align: start;
  }
}
</style>
