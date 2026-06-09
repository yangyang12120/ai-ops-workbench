<template>
  <GlassCard class="!p-5 hover-lift pipeline-focus-map card-accent-top">
    <div class="pipeline-focus-map__beam" aria-hidden="true" />
    <div class="pipeline-focus-map__hero">
      <div>
        <p class="kicker">Creator Workspace</p>
        <span class="pipeline-focus-map__eyebrow">{{ activeMeta.kicker }}</span>
        <h2>{{ activeMeta.title }}</h2>
        <p>{{ activeMeta.description }}</p>
      </div>
      <div class="pipeline-focus-map__signal">
        <span>当前聚焦</span>
        <strong>{{ activeMeta.label }}</strong>
        <em>{{ activeMeta.badge }}</em>
      </div>
    </div>
    <div class="pipeline-focus-tabs" role="tablist" aria-label="新媒体工作区">
      <button
        v-for="workspace in tabs"
        :key="workspace.key"
        type="button"
        role="tab"
        :aria-selected="activeKey === workspace.key"
        :class="{ 'is-active': activeKey === workspace.key }"
        @click="$emit('select', workspace.key)"
      >
        <i aria-hidden="true" />
        <span>{{ workspace.kicker }}</span>
        <strong>{{ workspace.label }}</strong>
        <em>{{ workspace.badge }}</em>
      </button>
    </div>
  </GlassCard>
</template>

<script setup>
import GlassCard from '../ui/GlassCard.vue'

defineProps({
  tabs: { type: Array, required: true },
  activeKey: { type: String, required: true },
  activeMeta: { type: Object, required: true },
})

defineEmits(['select'])
</script>

<style scoped>
.pipeline-focus-map {
  overflow: hidden;
  position: sticky;
  top: 12px;
  z-index: 5;
  background:
    radial-gradient(circle at 6% 0%, rgba(245, 158, 11, 0.2), transparent 34%),
    radial-gradient(circle at 92% 16%, rgba(20, 184, 166, 0.18), transparent 32%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.94), rgba(240, 253, 250, 0.82));
}

.pipeline-focus-map::after {
  content: '';
  position: absolute;
  inset: auto 18px 0;
  height: 1px;
  border-radius: 999px;
  background: linear-gradient(90deg, transparent, rgba(20, 184, 166, 0.36), rgba(245, 158, 11, 0.38), transparent);
  pointer-events: none;
}

.pipeline-focus-map__beam {
  position: absolute;
  inset: 0;
  opacity: 0.64;
  background:
    linear-gradient(115deg, transparent 0%, rgba(255, 255, 255, 0.64) 38%, transparent 58%),
    repeating-linear-gradient(90deg, rgba(15, 118, 110, 0.05) 0 1px, transparent 1px 54px);
  mask-image: linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent);
  pointer-events: none;
}

.pipeline-focus-map__hero {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 18px;
  align-items: stretch;
  margin-bottom: 16px;
}

.pipeline-focus-map__eyebrow {
  display: inline-flex;
  width: max-content;
  margin-bottom: 6px;
  padding: 3px 9px;
  border: 1px solid rgba(20, 184, 166, 0.22);
  border-radius: 999px;
  background: rgba(20, 184, 166, 0.1);
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.pipeline-focus-map__hero h2 {
  margin: 0;
  color: var(--text-primary);
  font-size: clamp(20px, 2vw, 28px);
  font-weight: 950;
  letter-spacing: -0.04em;
}

.pipeline-focus-map__hero p {
  max-width: 720px;
  margin: 6px 0 0;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 800;
  line-height: 1.65;
}

.pipeline-focus-map__signal {
  position: relative;
  overflow: hidden;
  min-width: 172px;
  padding: 14px;
  border: 1px solid rgba(245, 158, 11, 0.24);
  border-radius: 22px;
  background:
    radial-gradient(circle at 80% 0%, rgba(245, 158, 11, 0.2), transparent 36%),
    rgba(255, 255, 255, 0.74);
  box-shadow: 0 16px 36px rgba(15, 23, 42, 0.08);
}

.pipeline-focus-map__signal::before {
  content: '';
  position: absolute;
  top: 12px;
  right: 12px;
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: #14b8a6;
  box-shadow: 0 0 0 6px rgba(20, 184, 166, 0.12);
}

.pipeline-focus-map__signal span,
.pipeline-focus-map__signal em {
  display: block;
  color: var(--text-tertiary);
  font-size: 11px;
  font-style: normal;
  font-weight: 900;
}

.pipeline-focus-map__signal strong {
  display: block;
  margin: 4px 0;
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 950;
}

.pipeline-focus-tabs {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}

.pipeline-focus-tabs button {
  position: relative;
  overflow: hidden;
  display: grid;
  gap: 2px;
  min-height: 86px;
  padding: 12px;
  text-align: left;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.72);
  color: var(--text-secondary);
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
}

.pipeline-focus-tabs button::before {
  content: '';
  position: absolute;
  inset: 0;
  opacity: 0;
  background: linear-gradient(135deg, rgba(20, 184, 166, 0.1), transparent 46%, rgba(245, 158, 11, 0.12));
  transition: opacity 0.18s ease;
}

.pipeline-focus-tabs button:hover,
.pipeline-focus-tabs button.is-active {
  transform: translateY(-2px);
  border-color: rgba(245, 158, 11, 0.42);
  background:
    radial-gradient(circle at 12% 0%, rgba(245, 158, 11, 0.18), transparent 40%),
    rgba(255, 255, 255, 0.94);
  box-shadow: 0 18px 36px rgba(245, 158, 11, 0.13);
}

.pipeline-focus-tabs button:hover::before,
.pipeline-focus-tabs button.is-active::before {
  opacity: 1;
}

.pipeline-focus-tabs button > * {
  position: relative;
  z-index: 1;
}

.pipeline-focus-tabs i {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.34);
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.76);
}

.pipeline-focus-tabs button.is-active i {
  background: linear-gradient(135deg, #14b8a6, #f59e0b);
  box-shadow: 0 0 0 6px rgba(20, 184, 166, 0.12);
}

.pipeline-focus-tabs span {
  color: #0f766e;
  font-size: 10px;
  font-weight: 950;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.pipeline-focus-tabs strong {
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 950;
}

.pipeline-focus-tabs em {
  align-self: end;
  color: var(--text-tertiary);
  font-size: 11px;
  font-style: normal;
  font-weight: 900;
}

@media (prefers-reduced-motion: reduce) {
  .pipeline-focus-tabs button {
    transition: none;
  }

  .pipeline-focus-tabs button:hover,
  .pipeline-focus-tabs button.is-active {
    transform: none;
  }
}

@media (max-width: 1023px) {
  .pipeline-focus-map {
    position: relative;
    top: auto;
  }

  .pipeline-focus-map__hero {
    grid-template-columns: 1fr;
  }

  .pipeline-focus-map__signal {
    min-width: 0;
  }

  .pipeline-focus-tabs {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 767px) {
  .pipeline-focus-map {
    position: relative;
    top: auto;
  }

  .pipeline-focus-map__hero {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .pipeline-focus-tabs {
    display: flex;
    gap: 8px;
    margin: 0 -4px;
    overflow-x: auto;
    padding: 0 4px 4px;
    scroll-snap-type: x proximity;
    scrollbar-width: none;
  }

  .pipeline-focus-tabs::-webkit-scrollbar {
    display: none;
  }

  .pipeline-focus-tabs button {
    flex: 0 0 156px;
    min-height: 82px;
    scroll-snap-align: start;
  }
}
</style>
