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
        <article v-for="candidate in candidates" :key="candidate.id">
          <div>
            <span>{{ candidate.platform }} · {{ pillarLabel(candidate.pillar) }} · {{ candidate.reviewScore }}/100</span>
            <strong>{{ candidate.title }}</strong>
            <p>{{ candidate.reason }}</p>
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
    />
  </div>
</template>

<script setup>
import EmptyState from '../ui/EmptyState.vue'

defineProps({
  candidates: { type: Array, required: true },
  pillarLabel: { type: Function, required: true },
})

defineEmits(['create'])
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
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  padding: 10px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.78);
}

.second-topic-list span {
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

.second-topic-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.second-topic-actions button {
  width: max-content;
  padding: 7px 11px;
  border: 1px solid rgba(20, 184, 166, 0.22);
  border-radius: 999px;
  background: rgba(240, 253, 250, 0.92);
  color: #0f766e;
  font-size: 12px;
  font-weight: 950;
}

.second-topic-actions button:last-child {
  border-color: transparent;
  background: linear-gradient(135deg, #14b8a6, #f59e0b);
  color: #fff;
  box-shadow: 0 12px 24px rgba(20, 184, 166, 0.14);
}

@media (max-width: 767px) {
  .second-topic-list article {
    grid-template-columns: 1fr;
  }
}
</style>
