<template>
  <div class="asset-distribution-rail">
    <GlassCard v-show="showVisual" class="!p-5 hover-lift card-accent-top visual-distribution-card" id="visualStudio">
      <div class="visual-distribution-card__head">
        <div>
          <p class="kicker">Visual Distribution</p>
          <h2 class="section-title text-base">视觉分发工作台</h2>
          <p class="section-copy">把封面、正文配图和社交卡片放到发布前同一条链路里处理。</p>
        </div>
        <span class="meta-pill">{{ generatedCoverPath ? '封面已绑定' : '待绑定封面' }}</span>
      </div>

      <div class="cover-preview-box" :class="{ 'cover-preview-box--ready': coverPreviewSrc }">
        <span class="cover-preview-box__state">{{ coverPreviewSrc ? 'Ready' : 'Draft' }}</span>
        <img v-if="coverPreviewSrc" :src="coverPreviewSrc" alt="封面预览" />
        <div v-else>
          <span>9:16</span>
          <strong>封面预览位</strong>
          <small>生成后会自动绑定到发布表单</small>
        </div>
      </div>

      <label class="visual-prompt-field">
        <span class="field-label">封面提示词</span>
        <textarea
          :value="imagePrompt"
          class="glass-input resize-none h-24 text-xs"
          placeholder="生成文章后会自动回填，也可以手动写封面视觉方向。"
          @input="$emit('update:imagePrompt', $event.target.value)"
        />
      </label>

      <div class="visual-actions-row">
        <label>
          <span>比例</span>
          <select
            :value="aspectRatio"
            class="glass-input"
            @change="updateAspectRatio($event.target.value)"
          >
            <option v-for="item in aspectOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
        </label>
        <button type="button" class="btn-primary" :disabled="coverBusy" @click="$emit('generate-cover')">
          {{ coverBusy ? '生成中…' : '生成封面' }}
        </button>
      </div>

      <p v-if="coverMessage" class="visual-feedback" :class="{ 'visual-feedback--error': coverError }">{{ coverMessage }}</p>

      <div class="visual-channel-list">
        <article v-for="item in visualChannelPlan" :key="item.key" :class="{ 'is-ready': item.ready }">
          <div>
            <strong>{{ item.label }}</strong>
            <span>{{ item.detail }}</span>
          </div>
          <button type="button" @click="runVisualAction(item)">
            {{ item.actionLabel }}
          </button>
        </article>
      </div>
    </GlassCard>

    <GlassCard v-show="showFollowup" class="!p-5 hover-lift card-accent-top followup-enhancer-card" id="followupStudio">
      <div class="followup-enhancer-card__head">
        <div>
          <p class="kicker">Follow-up</p>
          <h2 class="section-title text-base">后续增强</h2>
          <p class="section-copy">先导出可交付文件，再用 AI 策略继续拆分享稿、海报 brief 和深稿路径。</p>
        </div>
        <span class="meta-pill">产物 + 策略</span>
      </div>

      <div class="followup-product-list">
        <article v-for="workflow in followupProductWorkflows" :key="workflow.key" :class="{ 'is-ready': workflow.ready }">
          <div>
            <strong>{{ workflow.label }}</strong>
            <span>{{ workflow.detail }}</span>
          </div>
          <button
            type="button"
            :disabled="!workflow.ready"
            @click="$emit('run-followup-product', workflow.key)"
          >
            {{ workflow.actionLabel }}
          </button>
        </article>
      </div>

      <p v-if="followupMessage" class="followup-feedback" :class="{ 'followup-feedback--error': followupError }">{{ followupMessage }}</p>

      <div class="followup-enhancer-divider">AI 策略继续加工</div>

      <div class="followup-enhancer-list">
        <button
          v-for="tool in followupEnhancers"
          :key="tool.id"
          type="button"
          @click="$emit('run-enhancer', tool)"
        >
          <span>{{ tool.icon }}</span>
          <strong>{{ tool.label }}</strong>
          <small>{{ tool.desc }}</small>
        </button>
      </div>
    </GlassCard>
  </div>
</template>

<script setup>
import GlassCard from '../ui/GlassCard.vue'

defineProps({
  showVisual: { type: Boolean, default: false },
  showFollowup: { type: Boolean, default: false },
  generatedCoverPath: { type: String, default: '' },
  coverPreviewSrc: { type: String, default: '' },
  imagePrompt: { type: String, default: '' },
  aspectRatio: { type: String, required: true },
  aspectOptions: { type: Array, required: true },
  coverBusy: { type: Boolean, default: false },
  coverMessage: { type: String, default: '' },
  coverError: { type: Boolean, default: false },
  visualChannelPlan: { type: Array, required: true },
  followupProductWorkflows: { type: Array, required: true },
  followupMessage: { type: String, default: '' },
  followupError: { type: Boolean, default: false },
  followupEnhancers: { type: Array, required: true },
})

const emit = defineEmits([
  'update:imagePrompt',
  'update:aspectRatio',
  'save-settings',
  'generate-cover',
  'run-visual-strategy',
  'run-followup-product',
  'run-enhancer',
])

function updateAspectRatio(value) {
  emit('update:aspectRatio', value)
  emit('save-settings')
}

function runVisualAction(item) {
  if (item.strategyId) {
    emit('run-visual-strategy', item.strategyId)
  } else {
    emit('generate-cover')
  }
}
</script>

<style scoped>
.asset-distribution-rail {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.visual-distribution-card {
  position: relative;
  overflow: hidden;
  background:
    radial-gradient(circle at 12% 0%, rgba(6, 182, 212, 0.18), transparent 32%),
    radial-gradient(circle at 100% 18%, rgba(245, 158, 11, 0.20), transparent 34%),
    rgba(255, 255, 255, 0.9);
}

.visual-distribution-card::before,
.followup-enhancer-card::before {
  content: '';
  position: absolute;
  inset: 0;
  opacity: 0.44;
  background: linear-gradient(120deg, transparent, rgba(255, 255, 255, 0.54) 42%, transparent 58%);
  pointer-events: none;
}

.visual-distribution-card__head {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 10px;
  margin-bottom: 14px;
}

.cover-preview-box {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 280px;
  overflow: hidden;
  border: 1px solid rgba(245, 158, 11, 0.24);
  border-radius: 24px;
  background:
    linear-gradient(145deg, rgba(255, 247, 237, 0.92), rgba(236, 254, 255, 0.8)),
    repeating-linear-gradient(135deg, rgba(245, 158, 11, 0.08) 0 10px, transparent 10px 20px);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.7);
}

.cover-preview-box::after {
  content: '';
  position: absolute;
  inset: 14px;
  border: 1px solid rgba(255, 255, 255, 0.46);
  border-radius: 18px;
  pointer-events: none;
}

.cover-preview-box__state {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 2;
  padding: 4px 9px;
  border: 1px solid rgba(14, 116, 144, 0.14);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.82);
  color: #0e7490;
  font-size: 10px;
  font-weight: 950;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.cover-preview-box--ready .cover-preview-box__state {
  border-color: rgba(20, 184, 166, 0.2);
  color: #0f766e;
}

.cover-preview-box img {
  width: 100%;
  height: 100%;
  max-height: 360px;
  object-fit: cover;
}

.cover-preview-box div {
  display: grid;
  gap: 6px;
  justify-items: center;
  padding: 26px;
  text-align: center;
}

.cover-preview-box span {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(6, 182, 212, 0.12);
  color: #0e7490;
  font-size: 11px;
  font-weight: 950;
}

.cover-preview-box strong {
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 950;
}

.cover-preview-box small {
  color: var(--text-secondary);
  font-size: 12px;
}

.visual-prompt-field {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 7px;
  margin-top: 12px;
}

.visual-actions-row {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: end;
  margin-top: 10px;
}

.visual-actions-row label {
  display: grid;
  gap: 6px;
}

.visual-actions-row label span {
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 850;
}

.visual-feedback {
  margin-top: 10px;
  color: #047857;
  font-size: 12px;
  font-weight: 850;
}

.visual-feedback--error {
  color: #be123c;
}

.visual-channel-list {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 8px;
  margin-top: 14px;
}

.visual-channel-list article {
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  padding: 11px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.74);
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}

.visual-channel-list article::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  background: rgba(148, 163, 184, 0.46);
}

.visual-channel-list article.is-ready {
  border-color: rgba(16, 185, 129, 0.22);
  background: rgba(236, 253, 245, 0.78);
}

.visual-channel-list article.is-ready::before {
  background: linear-gradient(180deg, #14b8a6, #f59e0b);
}

.visual-channel-list article:hover {
  transform: translateY(-1px);
  border-color: rgba(245, 158, 11, 0.22);
  box-shadow: 0 12px 24px rgba(15, 23, 42, 0.06);
}

.visual-channel-list strong {
  display: block;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 950;
}

.visual-channel-list span {
  display: block;
  margin-top: 2px;
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.45;
}

.visual-channel-list button {
  position: relative;
  padding: 5px 9px;
  border: 1px solid rgba(245, 158, 11, 0.28);
  border-radius: 999px;
  background: rgba(255, 247, 237, 0.9);
  color: #b45309;
  font-size: 11px;
  font-weight: 900;
}

.followup-enhancer-card {
  position: relative;
  overflow: hidden;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.94), rgba(240, 253, 250, 0.78)),
    repeating-linear-gradient(90deg, rgba(20, 184, 166, 0.07) 0 1px, transparent 1px 18px);
}

.followup-enhancer-card__head {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.followup-product-list {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 9px;
  margin-bottom: 10px;
}

.followup-product-list article {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  overflow: hidden;
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background:
    linear-gradient(135deg, rgba(255, 251, 235, 0.92), rgba(236, 254, 255, 0.72)),
    rgba(255, 255, 255, 0.78);
}

.followup-product-list article::before {
  content: '';
  position: absolute;
  inset: auto auto 0 0;
  width: 72px;
  height: 72px;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.12);
  transform: translate(-32px, 34px);
}

.followup-product-list article.is-ready {
  border-color: rgba(20, 184, 166, 0.24);
  box-shadow: 0 14px 30px rgba(15, 118, 110, 0.08);
}

.followup-product-list article.is-ready::before {
  background: rgba(20, 184, 166, 0.14);
}

.followup-product-list strong {
  position: relative;
  display: block;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 950;
}

.followup-product-list span {
  position: relative;
  display: block;
  margin-top: 3px;
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.45;
}

.followup-product-list button {
  position: relative;
  padding: 6px 11px;
  border: 1px solid rgba(15, 118, 110, 0.22);
  border-radius: 999px;
  background: rgba(240, 253, 250, 0.94);
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
  transition: transform 0.16s ease, opacity 0.16s ease, box-shadow 0.16s ease;
}

.followup-product-list button:not(:disabled):hover {
  transform: translateY(-1px);
  box-shadow: 0 10px 20px rgba(15, 118, 110, 0.12);
}

.followup-product-list button:disabled {
  cursor: not-allowed;
  opacity: 0.48;
}

.followup-feedback {
  margin: 8px 0 10px;
  color: #047857;
  font-size: 12px;
  font-weight: 850;
}

.followup-feedback--error {
  color: #be123c;
}

.followup-enhancer-divider {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 12px 0 9px;
  color: var(--text-tertiary);
  font-size: 11px;
  font-weight: 950;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.followup-enhancer-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: rgba(15, 118, 110, 0.14);
}

.followup-enhancer-list {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 8px;
}

.followup-enhancer-list button {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  gap: 3px 10px;
  align-items: center;
  width: 100%;
  padding: 11px;
  border: 1px solid rgba(15, 118, 110, 0.14);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.78);
  text-align: left;
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}

.followup-enhancer-list button:hover {
  transform: translateY(-1px);
  border-color: rgba(15, 118, 110, 0.26);
  box-shadow: 0 12px 24px rgba(15, 118, 110, 0.09);
}

.followup-enhancer-list span {
  grid-row: span 2;
  display: inline-grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 12px;
  background: rgba(20, 184, 166, 0.12);
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.followup-enhancer-list strong {
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 950;
}

.followup-enhancer-list small {
  color: var(--text-secondary);
  font-size: 11px;
  line-height: 1.45;
}

@media (prefers-reduced-motion: reduce) {
  .visual-channel-list article,
  .followup-product-list button,
  .followup-enhancer-list button {
    transition: none;
  }

  .visual-channel-list article:hover,
  .followup-product-list button:not(:disabled):hover,
  .followup-enhancer-list button:hover {
    transform: none;
  }
}

@media (max-width: 767px) {
  .asset-distribution-rail {
    min-width: 0;
    max-width: 100%;
  }

  .cover-preview-box {
    min-height: 220px;
    border-radius: 18px;
  }

  .cover-preview-box::after {
    inset: 10px;
    border-radius: 14px;
  }

  .visual-actions-row,
  .visual-channel-list article,
  .followup-product-list article {
    grid-template-columns: 1fr;
  }

  .visual-channel-list article,
  .followup-product-list article {
    align-items: stretch;
  }

  .visual-channel-list button,
  .followup-product-list button {
    width: 100%;
    min-height: 44px;
  }

  .visual-actions-row .glass-input,
  .visual-actions-row .btn-primary,
  .visual-prompt-field textarea {
    min-height: 44px;
    font-size: 16px;
  }

  .followup-enhancer-card__head {
    align-items: stretch;
    flex-direction: column;
  }

  .followup-enhancer-list button {
    grid-template-columns: 34px minmax(0, 1fr);
    min-height: 64px;
  }
}
</style>
