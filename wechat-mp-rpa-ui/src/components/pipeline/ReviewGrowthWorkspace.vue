<template>
  <div class="second-topic-card">
    <template v-if="candidates.length">
      <div class="second-topic-card__head">
        <div>
          <strong>复盘自动生成二次选题</strong>
          <span>根据已发布内容的表现分、复用判断和复盘备注，自动生成下一轮选题素材</span>
        </div>
        <em>{{ candidates.length }} 条候选</em>
      </div>
      <div class="second-topic-list">
        <article
          v-for="candidate in candidates"
          :key="candidate.id"
          :class="scoreClass(candidate.reviewScore)"
        >
          <div>
            <span class="second-topic-meta">{{ candidate.platform }} · {{ pillarLabel(candidate.pillar) }} · {{ candidate.reviewScore }}/100</span>
            <strong>{{ candidate.title }}</strong>
            <div class="second-topic-lineage" aria-label="二次选题来源链路">
              <span>
                <b>来源</b>
                {{ sourceLabel(candidate) }}
              </span>
              <i />
              <span>
                <b>复盘</b>
                {{ candidate.reviewScore }}/100
              </span>
              <i />
              <span>
                <b>互动</b>
                {{ engagementLabel(candidate.engagementRate) }}
              </span>
              <i />
              <span>
                <b>去向</b>
                {{ destinationLabel(candidate) }}
              </span>
            </div>
            <p>{{ candidate.reason }}</p>
          </div>
          <div class="second-topic-score">
            <span>复用度</span>
            <strong>{{ candidate.reviewScore }}</strong>
          </div>
          <div class="second-topic-actions">
            <button type="button" @click="$emit('create', candidate, false)">加入素材</button>
            <button type="button" @click="$emit('create', candidate, true)">生成 Brief</button>
          </div>
        </article>
      </div>
    </template>
    <EmptyState
      v-else
      compact
      title="还没有二次选题候选"
      description="先在发布排期里填写表现数据和复用判断，系统会从复盘里长出下一轮选题。"
    >
      <template #action>
        <div class="second-topic-empty-guide">
          <span>1. 标记已发布</span>
          <span>2. 补阅读和互动</span>
          <span>3. 选择复用动作</span>
        </div>
      </template>
    </EmptyState>
  </div>
</template>

<script setup>
import EmptyState from '../ui/EmptyState.vue'

defineProps({
  candidates: { type: Array, required: true },
  pillarLabel: { type: Function, required: true },
})

defineEmits(['create'])

function sourceLabel(candidate) {
  return candidate.source || `${candidate.platform || '内容'} 复盘`
}

function destinationLabel(candidate) {
  return candidate.platform || '下一轮内容'
}

function engagementLabel(value) {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? `${numeric}%` : '待补'
}

function scoreClass(score) {
  const numeric = Number(score)
  if (numeric >= 75) return 'is-strong'
  if (numeric >= 55) return 'is-steady'
  return 'is-explore'
}
</script>

<style scoped>
.second-topic-card {
  display: grid;
  gap: 14px;
  margin-top: 14px;
  margin-bottom: 0;
  padding: 18px;
  border: 1px solid rgba(245, 158, 11, 0.2);
  border-radius: 24px;
  background:
    radial-gradient(circle at 12% 0%, rgba(245, 158, 11, 0.16), transparent 32%),
    linear-gradient(135deg, rgba(255, 247, 237, 0.9), rgba(255, 255, 255, 0.82));
}

.second-topic-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.second-topic-card__head strong {
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 950;
}

.second-topic-card__head span {
  display: block;
  margin-top: 4px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.45;
}

.second-topic-card__head em {
  flex-shrink: 0;
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.82);
  color: #0f766e;
  font-size: 11px;
  font-style: normal;
  font-weight: 950;
}

.second-topic-list {
  display: grid;
  gap: 8px;
}

.second-topic-list article {
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 12px;
  align-items: center;
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.78);
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.second-topic-list article::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 4px;
  background: linear-gradient(180deg, #14b8a6, #f59e0b);
  opacity: 0.62;
}

.second-topic-list article:hover {
  transform: translateY(-1px);
  border-color: rgba(245, 158, 11, 0.22);
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.07);
}

.second-topic-list article.is-strong::before {
  background: linear-gradient(180deg, #f59e0b, #14b8a6);
}

.second-topic-list article.is-explore::before {
  background: linear-gradient(180deg, #94a3b8, #14b8a6);
}

.second-topic-meta {
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.second-topic-list strong {
  display: block;
  margin-top: 4px;
  overflow: hidden;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 950;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.second-topic-list p {
  display: -webkit-box;
  margin-top: 4px;
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.45;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.second-topic-score {
  display: grid;
  place-items: center;
  min-width: 58px;
  min-height: 58px;
  border: 1px solid rgba(20, 184, 166, 0.16);
  border-radius: 18px;
  background:
    radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.18), transparent 55%),
    rgba(240, 253, 250, 0.78);
}

.second-topic-score span {
  color: rgba(15, 118, 110, 0.72);
  font-size: 10px;
  font-weight: 950;
}

.second-topic-score strong {
  margin-top: 0;
  color: #0f766e;
  font-size: 18px;
  line-height: 1;
}

.second-topic-lineage {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
  color: var(--text-tertiary);
  font-size: 11px;
  font-weight: 850;
}

.second-topic-lineage span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  padding: 4px 7px;
  border-radius: 999px;
  background: rgba(240, 253, 250, 0.88);
  color: #0f766e;
}

.second-topic-lineage b {
  color: rgba(15, 23, 42, 0.52);
  font-size: 10px;
  font-weight: 950;
}

.second-topic-lineage i {
  width: 12px;
  height: 1px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(20, 184, 166, 0.3), rgba(245, 158, 11, 0.4));
}

.second-topic-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.second-topic-actions button {
  width: max-content;
  min-height: 36px;
  padding: 0 12px;
  border: 1px solid rgba(20, 184, 166, 0.22);
  border-radius: 999px;
  background: rgba(240, 253, 250, 0.92);
  color: #0f766e;
  font-size: 12px;
  font-weight: 950;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.second-topic-actions button:last-child {
  border-color: transparent;
  background: linear-gradient(135deg, #14b8a6, #f59e0b);
  color: #fff;
  box-shadow: 0 12px 24px rgba(20, 184, 166, 0.14);
}

.second-topic-actions button:hover {
  transform: translateY(-1px);
}

.second-topic-empty-guide {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.second-topic-empty-guide span {
  padding: 6px 10px;
  border: 1px solid rgba(20, 184, 166, 0.18);
  border-radius: 999px;
  background: rgba(240, 253, 250, 0.9);
  color: #0f766e;
  font-size: 12px;
  font-weight: 900;
}

@media (prefers-reduced-motion: reduce) {
  .second-topic-list article,
  .second-topic-actions button {
    transition: none;
  }

  .second-topic-list article:hover,
  .second-topic-actions button:hover {
    transform: none;
  }
}

@media (max-width: 767px) {
  .second-topic-list article {
    grid-template-columns: 1fr;
    padding: 12px 12px 14px;
  }

  .second-topic-score {
    display: flex;
    justify-content: space-between;
    min-width: 0;
    min-height: 44px;
    padding: 0 12px;
  }

  .second-topic-lineage {
    align-items: stretch;
    flex-direction: column;
  }

  .second-topic-lineage span {
    justify-content: space-between;
    width: 100%;
  }

  .second-topic-lineage i {
    display: none;
  }

  .second-topic-actions {
    align-items: stretch;
    flex-direction: column;
  }

  .second-topic-actions button {
    width: 100%;
    min-height: 44px;
  }
}
</style>
