<template>
  <div class="compose-readiness-card" :class="`compose-readiness-card--${tone}`">
    <div class="compose-readiness-card__main">
      <span>Brief 准备度</span>
      <strong>{{ percent }}%</strong>
      <p>{{ nextGap }}</p>
      <div class="compose-readiness-card__bar" aria-hidden="true">
        <i :style="{ width: `${percent}%` }" />
      </div>
    </div>

    <div class="compose-readiness-steps">
      <article
        v-for="item in items"
        :key="item.key"
        :class="{ 'is-ready': item.ready }"
      >
        <span>{{ item.ready ? '已' : item.index }}</span>
        <div>
          <strong>{{ item.label }}</strong>
          <small>{{ item.value || item.hint }}</small>
        </div>
      </article>
    </div>

    <div class="compose-readiness-actions">
      <button type="button" class="btn-secondary text-xs" :disabled="!canApplyMaterial" @click="$emit('apply-material')">从当前素材补 Brief</button>
      <button type="button" class="btn-ghost-sm" @click="$emit('select-research')">回素材库</button>
    </div>
  </div>
</template>

<script setup>
defineProps({
  items: { type: Array, required: true },
  percent: { type: Number, required: true },
  tone: { type: String, default: 'draft' },
  nextGap: { type: String, required: true },
  canApplyMaterial: { type: Boolean, default: false },
})

defineEmits(['apply-material', 'select-research'])
</script>

<style scoped>
.compose-readiness-card {
  display: grid;
  grid-template-columns: minmax(210px, 0.86fr) minmax(0, 1.45fr) auto;
  gap: 14px;
  align-items: stretch;
  margin: 16px 0 18px;
  padding: 14px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 24px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.88), rgba(255, 251, 235, 0.72)),
    rgba(255, 255, 255, 0.72);
  box-shadow: 0 18px 46px rgba(15, 23, 42, 0.08);
}

.compose-readiness-card--working {
  border-color: rgba(20, 184, 166, 0.2);
  background:
    radial-gradient(circle at 4% 0%, rgba(20, 184, 166, 0.16), transparent 32%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.9), rgba(240, 253, 250, 0.76));
}

.compose-readiness-card--ready {
  border-color: rgba(34, 197, 94, 0.22);
  background:
    radial-gradient(circle at 4% 0%, rgba(34, 197, 94, 0.16), transparent 32%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.92), rgba(236, 253, 245, 0.78));
}

.compose-readiness-card__main {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
}

.compose-readiness-card__main span {
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 950;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.compose-readiness-card__main strong {
  margin-top: 5px;
  color: var(--text-primary);
  font-size: clamp(30px, 4vw, 46px);
  font-weight: 950;
  letter-spacing: -0.06em;
  line-height: 1;
}

.compose-readiness-card__main p {
  margin-top: 8px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.55;
}

.compose-readiness-card__bar {
  height: 7px;
  margin-top: 12px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.08);
}

.compose-readiness-card__bar i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #f59e0b, #14b8a6);
  transition: width 0.24s ease;
}

.compose-readiness-steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
}

.compose-readiness-steps article {
  display: flex;
  gap: 8px;
  min-width: 0;
  padding: 10px;
  border: 1px solid rgba(15, 23, 42, 0.07);
  border-radius: 17px;
  background: rgba(255, 255, 255, 0.7);
}

.compose-readiness-steps article > span {
  display: grid;
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  place-items: center;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.12);
  color: #b45309;
  font-size: 10px;
  font-weight: 950;
}

.compose-readiness-steps article.is-ready > span {
  background: rgba(20, 184, 166, 0.14);
  color: #0f766e;
}

.compose-readiness-steps div {
  min-width: 0;
}

.compose-readiness-steps strong,
.compose-readiness-steps small {
  display: block;
  min-width: 0;
}

.compose-readiness-steps strong {
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 950;
}

.compose-readiness-steps small {
  margin-top: 2px;
  overflow: hidden;
  color: var(--text-tertiary);
  font-size: 11px;
  font-weight: 750;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.compose-readiness-actions {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  min-width: 132px;
}

@media (prefers-reduced-motion: reduce) {
  .compose-readiness-card__bar i {
    transition: none;
  }
}

@media (max-width: 1023px) {
  .compose-readiness-card {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .compose-readiness-card__main,
  .compose-readiness-actions {
    grid-column: 1 / -1;
  }

  .compose-readiness-actions {
    flex-direction: row;
    justify-content: flex-start;
  }
}

@media (max-width: 767px) {
  .compose-readiness-card,
  .compose-readiness-steps {
    grid-template-columns: 1fr;
  }

  .compose-readiness-card {
    gap: 10px;
    margin-top: 14px;
    padding: 12px;
    border-radius: 20px;
  }

  .compose-readiness-card__main strong {
    font-size: 34px;
  }

  .compose-readiness-actions {
    min-width: 0;
  }

  .compose-readiness-actions button {
    width: 100%;
    min-height: 44px;
  }

  .compose-readiness-steps article {
    min-width: 0;
  }

  .compose-readiness-steps small {
    white-space: normal;
    word-break: break-word;
  }
}
</style>
