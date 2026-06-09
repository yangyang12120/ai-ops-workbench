<template>
  <div class="pipeline-overview-grid">
    <article class="is-primary">
      <i aria-hidden="true" />
      <span>素材研究</span>
      <strong>{{ materialSummary.total }} 条素材</strong>
      <p>{{ materialSummary.highValue }} 条高价值，{{ materialSummary.readyBriefs }} 条可成稿线索。</p>
      <button type="button" @click="$emit('select', 'research')">进入素材台</button>
    </article>
    <article>
      <i aria-hidden="true" />
      <span>排期发布</span>
      <strong>{{ scheduleStats.total }} 个计划</strong>
      <p>{{ scheduleStats.ready }} 个质检完成，{{ scheduleStats.needsReview }} 个待复盘。</p>
      <button type="button" @click="$emit('select', 'schedule')">查看周视图</button>
    </article>
    <article>
      <i aria-hidden="true" />
      <span>复盘增长</span>
      <strong>{{ secondTopicCount }} 条二次选题</strong>
      <p>从发布表现回流到新选题，减少从零开始找角度。</p>
      <button type="button" @click="$emit('select', 'growth')">看复盘候选</button>
    </article>
    <article>
      <i aria-hidden="true" />
      <span>创作生产</span>
      <strong>{{ platformDraftCount }} 个拆稿</strong>
      <p>选题 Brief、模板、批量队列和多平台拆稿集中处理。</p>
      <button type="button" @click="$emit('select', 'compose')">进入创作台</button>
    </article>
    <article>
      <i aria-hidden="true" />
      <span>资产分发</span>
      <strong>{{ coverReady ? '封面已就绪' : '待封面' }}</strong>
      <p>封面、社交卡片、交付文件和后续增强独立处理，发布前再回到排期。</p>
      <button type="button" @click="$emit('select', 'assets')">进入资产台</button>
    </article>
  </div>
</template>

<script setup>
defineProps({
  materialSummary: { type: Object, required: true },
  scheduleStats: { type: Object, required: true },
  secondTopicCount: { type: Number, required: true },
  platformDraftCount: { type: Number, required: true },
  coverReady: { type: Boolean, required: true },
})

defineEmits(['select'])
</script>

<style scoped>
.pipeline-overview-grid {
  display: grid;
  grid-template-columns: minmax(240px, 1.35fr) repeat(2, minmax(170px, 1fr));
  gap: 12px;
  margin-top: 14px;
}

.pipeline-overview-grid article {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 158px;
  padding: 16px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 22px;
  background:
    radial-gradient(circle at 10% 0%, rgba(20, 184, 166, 0.12), transparent 36%),
    rgba(255, 255, 255, 0.76);
  box-shadow: 0 14px 34px rgba(15, 23, 42, 0.06);
  animation: pipelineOverviewRise 0.34s ease both;
}

.pipeline-overview-grid article::after {
  content: '';
  position: absolute;
  inset: 0;
  opacity: 0;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.44), transparent 42%, rgba(245, 158, 11, 0.12));
  transition: opacity 0.18s ease;
  pointer-events: none;
}

.pipeline-overview-grid article:hover::after {
  opacity: 1;
}

.pipeline-overview-grid article.is-primary {
  grid-row: span 2;
  min-height: 100%;
  padding: 18px;
  background:
    radial-gradient(circle at 8% 0%, rgba(245, 158, 11, 0.2), transparent 38%),
    radial-gradient(circle at 96% 20%, rgba(20, 184, 166, 0.18), transparent 32%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.92), rgba(240, 253, 250, 0.8));
}

.pipeline-overview-grid i {
  width: 28px;
  height: 3px;
  border-radius: 999px;
  background: linear-gradient(90deg, #14b8a6, #f59e0b);
  box-shadow: 0 8px 18px rgba(20, 184, 166, 0.16);
}

.pipeline-overview-grid article:nth-child(2) { animation-delay: 0.04s; }
.pipeline-overview-grid article:nth-child(3) { animation-delay: 0.08s; }
.pipeline-overview-grid article:nth-child(4) { animation-delay: 0.12s; }
.pipeline-overview-grid article:nth-child(5) { animation-delay: 0.16s; }

.pipeline-overview-grid span {
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.pipeline-overview-grid strong {
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 950;
  letter-spacing: -0.03em;
}

.pipeline-overview-grid p {
  flex: 1;
  margin: 0;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.55;
}

.pipeline-overview-grid button {
  position: relative;
  z-index: 1;
  width: max-content;
  padding: 7px 12px;
  border: 1px solid rgba(245, 158, 11, 0.34);
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.1);
  color: #b45309;
  font-size: 12px;
  font-weight: 950;
  transition: transform 0.18s ease, background 0.18s ease;
}

.pipeline-overview-grid button:hover {
  transform: translateY(-1px);
  background: rgba(245, 158, 11, 0.17);
}

@media (prefers-reduced-motion: reduce) {
  .pipeline-overview-grid article {
    animation: none;
  }

  .pipeline-overview-grid article::after,
  .pipeline-overview-grid button {
    transition: none;
  }

  .pipeline-overview-grid button:hover {
    transform: none;
  }
}

@keyframes pipelineOverviewRise {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@media (max-width: 1023px) {
  .pipeline-overview-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .pipeline-overview-grid article.is-primary {
    grid-row: auto;
    grid-column: 1 / -1;
    min-height: 156px;
  }
}

@media (max-width: 767px) {
  .pipeline-overview-grid {
    grid-template-columns: 1fr;
  }

  .pipeline-overview-grid article,
  .pipeline-overview-grid article.is-primary {
    min-height: 0;
    padding: 14px;
  }

  .pipeline-overview-grid button {
    width: 100%;
    min-height: 44px;
  }
}
</style>
