<script setup>
import { computed } from 'vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  bindMode: { type: String, default: 'single' },
  bindGuideSteps: { type: Array, default: () => [] },
  feishuSessionPanelText: { type: String, default: '' },
  feishuSessionTagText: { type: String, default: '' },
  feishuSessionReady: { type: Boolean, default: false },
  feishuSessionLoading: { type: Boolean, default: false },
  feishuLoginStarting: { type: Boolean, default: false },
  shouldShowFeishuLoginPreview: { type: Boolean, default: false },
  feishuLoginTaskId: { type: String, default: '' },
  feishuLoginTaskState: { type: String, default: '' },
  feishuLoginTaskMessage: { type: String, default: '' },
  feishuLoginImageError: { type: String, default: '' },
  feishuLoginPreviewUrl: { type: String, default: '' },
  feishuDocUrl: { type: String, default: '' },
  binding: { type: Boolean, default: false },
  wikiError: { type: String, default: '' },
  wikiDocs: { type: Array, default: () => [] },
  wikiSelectedCount: { type: Number, default: 0 },
  wikiCheckedTokens: { type: Array, default: () => [] },
})

const emit = defineEmits([
  'close',
  'update:bindMode',
  'update:feishuDocUrl',
  'start-login',
  'refresh-session',
  'refresh-login-task',
  'bind',
  'bind-wiki',
  'toggle-wiki-select-all',
  'toggle-wiki-token',
  'preview-error',
  'preview-load',
])

const wikiCheckedTokenSet = computed(() => new Set(props.wikiCheckedTokens))
const allWikiSelected = computed(() =>
  props.wikiDocs.length > 0 && props.wikiSelectedCount === props.wikiDocs.length,
)

function updateFeishuDocUrl(event) {
  emit('update:feishuDocUrl', event?.target?.value ?? '')
}

function toggleWikiToken(token) {
  emit('toggle-wiki-token', token)
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="doc-editor__overlay" @click.self="emit('close')">
      <div class="doc-editor__modal doc-editor__modal--wide glass-card-strong">
        <div class="doc-editor__modal-shell">
          <aside class="doc-editor__bind-guide">
            <div class="doc-editor__bind-guide-header">
              <p class="doc-editor__sidebar-kicker">Feishu Import</p>
              <h3 class="doc-editor__modal-title">绑定飞书文档</h3>
              <p class="doc-editor__modal-hint">把登录状态、二维码、链接输入和导入动作收进同一块面板，减少来回找入口。</p>
            </div>

            <div class="doc-editor__bind-steps">
              <article
                v-for="step in bindGuideSteps"
                :key="step.key"
                class="doc-editor__bind-step"
                :class="['is-' + step.state]"
              >
                <span class="doc-editor__bind-step-index">{{ step.index }}</span>
                <div>
                  <strong>{{ step.title }}</strong>
                  <p>{{ step.description }}</p>
                </div>
              </article>
            </div>

            <div class="doc-editor__bind-note">
              <strong>支持导入</strong>
              <div class="doc-editor__bind-chip-row">
                <span class="doc-editor__bind-chip">Docx 文档</span>
                <span class="doc-editor__bind-chip">Wiki 知识库</span>
                <span class="doc-editor__bind-chip">Drive 文件夹</span>
              </div>
            </div>
          </aside>

          <div class="doc-editor__bind-body">
            <template v-if="bindMode === 'single'">
              <section class="doc-editor__bind-card">
                <div class="doc-editor__bind-card-head">
                  <div>
                    <div class="doc-editor__bind-card-title">1. 飞书共享盘登录</div>
                    <p class="doc-editor__bind-card-text">{{ feishuSessionPanelText }}</p>
                  </div>
                  <span class="doc-editor__status-pill" :class="{ 'is-ready': feishuSessionReady }">{{ feishuSessionTagText }}</span>
                </div>
                <div class="doc-editor__bind-card-actions">
                  <button
                    class="doc-editor__modal-btn doc-editor__modal-btn--primary"
                    type="button"
                    :disabled="feishuLoginStarting"
                    @click="emit('start-login')"
                  >
                    {{ feishuLoginStarting ? '启动中...' : (feishuSessionReady ? '重新登录' : '登录飞书') }}
                  </button>
                  <button class="doc-editor__modal-btn" type="button" :disabled="feishuSessionLoading" @click="emit('refresh-session')">
                    刷新状态
                  </button>
                </div>
              </section>

              <section v-if="shouldShowFeishuLoginPreview" class="doc-editor__bind-card">
                <div class="doc-editor__bind-card-head">
                  <div>
                    <div class="doc-editor__bind-card-title">服务端登录二维码</div>
                    <p class="doc-editor__bind-card-text">二维码失效后会自动刷新。如果几秒内没有变化，可以手动刷新任务状态。</p>
                  </div>
                  <span class="doc-editor__status-pill">任务 {{ feishuLoginTaskId || '未创建' }}</span>
                </div>
                <div class="doc-editor__bind-preview-status">
                  <span v-if="feishuLoginTaskState" class="doc-editor__bind-chip">状态：{{ feishuLoginTaskState }}</span>
                  <span v-if="feishuLoginTaskMessage" class="doc-editor__bind-chip">{{ feishuLoginTaskMessage }}</span>
                  <span v-if="feishuLoginImageError" class="doc-editor__bind-chip">{{ feishuLoginImageError }}</span>
                </div>
                <div class="doc-editor__bind-card-actions">
                  <button class="doc-editor__modal-btn" type="button" :disabled="!feishuLoginTaskId" @click="emit('refresh-login-task')">刷新二维码状态</button>
                </div>
                <img
                  v-if="feishuLoginPreviewUrl"
                  :src="feishuLoginPreviewUrl"
                  alt="飞书服务端登录二维码"
                  class="doc-editor__feishu-preview__image"
                  @error="emit('preview-error')"
                  @load="emit('preview-load')"
                />
              </section>

              <section class="doc-editor__bind-card">
                <div class="doc-editor__bind-card-head">
                  <div>
                    <div class="doc-editor__bind-card-title">2. 粘贴飞书链接</div>
                    <p class="doc-editor__bind-card-text">支持共享文档、知识库和共享文件夹，系统会自动识别导入方式。</p>
                  </div>
                </div>
                <textarea
                  :value="feishuDocUrl"
                  class="doc-editor__modal-input doc-editor__modal-input--large"
                  placeholder="https://xxx.feishu.cn/docx/... 或 wiki/... 或 drive/folder/..."
                  @input="updateFeishuDocUrl"
                  @keydown.enter.prevent="emit('bind')"
                ></textarea>
                <div class="doc-editor__bind-chip-row">
                  <span class="doc-editor__bind-chip">自动识别链接类型</span>
                  <span class="doc-editor__bind-chip">支持文件夹后台同步</span>
                  <span class="doc-editor__bind-chip">导入后进入左侧列表</span>
                </div>
                <p v-if="wikiError" class="doc-editor__bind-error">{{ wikiError }}</p>
              </section>

              <div class="doc-editor__modal-actions doc-editor__modal-actions--between">
                <button class="doc-editor__modal-btn doc-editor__modal-btn--cancel" :disabled="binding" @click="emit('close')">取消</button>
                <button class="doc-editor__modal-btn doc-editor__modal-btn--primary" :disabled="binding || !feishuDocUrl.trim()" @click="emit('bind')">
                  {{ binding ? '识别中...' : '开始导入' }}
                </button>
              </div>
            </template>

            <template v-else>
              <section class="doc-editor__bind-card doc-editor__bind-card--fill">
                <div class="doc-editor__bind-card-head">
                  <div>
                    <div class="doc-editor__bind-card-title">3. 选择要绑定的知识库文档</div>
                    <p class="doc-editor__bind-card-text">已解析出 {{ wikiDocs.length }} 篇文档，选中的内容会一次性导入到左侧列表。</p>
                  </div>
                  <span class="doc-editor__status-pill is-ready">已选 {{ wikiSelectedCount }}</span>
                </div>

                <label class="doc-editor__bind-select-all">
                  <input type="checkbox" :checked="allWikiSelected" @change="emit('toggle-wiki-select-all')" />
                  <span>全选当前知识库文档</span>
                </label>

                <div class="doc-editor__bind-doc-list">
                  <label
                    v-for="doc in wikiDocs"
                    :key="doc.objToken"
                    class="doc-editor__bind-doc-item"
                  >
                    <input
                      type="checkbox"
                      :checked="wikiCheckedTokenSet.has(doc.objToken)"
                      @change="toggleWikiToken(doc.objToken)"
                    />
                    <span>{{ doc.title }}</span>
                  </label>
                </div>
              </section>

              <div class="doc-editor__modal-actions doc-editor__modal-actions--between">
                <button class="doc-editor__modal-btn doc-editor__modal-btn--cancel" :disabled="binding" @click="emit('update:bindMode', 'single')">返回上一步</button>
                <button class="doc-editor__modal-btn doc-editor__modal-btn--primary" :disabled="binding || wikiSelectedCount === 0" @click="emit('bind-wiki')">
                  {{ binding ? '绑定中...' : ('绑定 ' + wikiSelectedCount + ' 篇文档') }}
                </button>
              </div>
            </template>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.doc-editor__overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
}

.doc-editor__modal {
  background: #fff;
  border-radius: 12px;
  padding: 24px;
  width: 400px;
  max-width: 90vw;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.15);
}

.doc-editor__modal--wide {
  width: min(1120px, calc(100vw - 64px));
  max-width: 1120px;
  padding: 0;
  overflow: hidden;
}

.doc-editor__modal-shell {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  min-height: min(720px, calc(100vh - 120px));
}

.doc-editor__bind-guide {
  padding: 28px 24px;
  background:
    radial-gradient(circle at top left, rgba(14, 203, 129, 0.15), transparent 40%),
    linear-gradient(180deg, rgba(244, 252, 248, 0.98), rgba(236, 248, 242, 0.94));
  border-right: 1px solid rgba(15, 159, 110, 0.12);
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.doc-editor__bind-guide-header .doc-editor__modal-title {
  margin-bottom: 10px;
}

.doc-editor__sidebar-kicker {
  margin: 0 0 8px;
  font-size: 12px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  font-weight: 800;
  color: #0f9f6e;
}

.doc-editor__modal-title {
  font-size: 17px;
  font-weight: 700;
  color: #1e2329;
  margin: 0 0 16px;
}

.doc-editor__modal-hint {
  font-size: 13px;
  color: #848e9c;
  margin: -8px 0 12px;
  line-height: 1.7;
}

.doc-editor__bind-steps {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.doc-editor__bind-step {
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr);
  gap: 12px;
  padding: 14px 14px 14px 12px;
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  background: rgba(255, 255, 255, 0.84);
  transition: all 0.18s ease;
}

.doc-editor__bind-step.is-active {
  border-color: rgba(15, 159, 110, 0.24);
  box-shadow: 0 10px 24px rgba(15, 159, 110, 0.12);
}

.doc-editor__bind-step.is-done {
  background: rgba(15, 159, 110, 0.08);
}

.doc-editor__bind-step-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.06);
  color: #344054;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.doc-editor__bind-step.is-active .doc-editor__bind-step-index,
.doc-editor__bind-step.is-done .doc-editor__bind-step-index {
  background: rgba(15, 159, 110, 0.14);
  color: #0f9f6e;
}

.doc-editor__bind-step strong {
  display: block;
  margin: 0;
  font-size: 14px;
  font-weight: 800;
  color: #101828;
}

.doc-editor__bind-step p {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.65;
  color: #667085;
}

.doc-editor__bind-note {
  margin-top: auto;
  padding: 16px;
  border-radius: 18px;
  border: 1px dashed rgba(15, 159, 110, 0.24);
  background: rgba(255, 255, 255, 0.7);
}

.doc-editor__bind-note strong {
  display: block;
  font-size: 14px;
  font-weight: 800;
  color: #0f172a;
  margin-bottom: 10px;
}

.doc-editor__bind-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 26px 28px 24px;
  overflow: auto;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(248, 250, 252, 0.98));
}

.doc-editor__bind-card {
  padding: 18px;
  border-radius: 20px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: rgba(255, 255, 255, 0.95);
  box-shadow: 0 16px 36px rgba(15, 23, 42, 0.06);
}

.doc-editor__bind-card--fill {
  flex: 1;
}

.doc-editor__bind-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.doc-editor__bind-card-title {
  font-size: 15px;
  font-weight: 800;
  color: #101828;
}

.doc-editor__bind-card-text {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.65;
  color: #667085;
}

.doc-editor__status-pill {
  display: inline-flex;
  align-items: center;
  padding: 6px 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  color: #475467;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.doc-editor__status-pill.is-ready {
  background: rgba(15, 159, 110, 0.12);
  color: #0f9f6e;
}

.doc-editor__bind-card-actions,
.doc-editor__bind-preview-status,
.doc-editor__bind-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.doc-editor__bind-card-actions {
  margin-top: 14px;
}

.doc-editor__bind-preview-status {
  margin-top: 14px;
}

.doc-editor__bind-chip {
  display: inline-flex;
  align-items: center;
  padding: 6px 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  color: #475467;
  font-size: 12px;
  font-weight: 700;
}

.doc-editor__feishu-preview__image {
  display: block;
  width: 100%;
  max-height: 520px;
  object-fit: contain;
  margin: 14px auto 0;
  padding: 10px;
  box-sizing: border-box;
  border-radius: 14px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: #fff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65);
}

.doc-editor__modal-input {
  width: 100%;
  padding: 10px 12px;
  font-size: 14px;
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 8px;
  outline: none;
  color: #1e2329;
  margin-bottom: 16px;
  transition: border-color 0.15s;
  box-sizing: border-box;
}

.doc-editor__modal-input:focus {
  border-color: var(--brand, #0ecb81);
}

.doc-editor__modal-input--large {
  min-height: 112px;
  resize: vertical;
}

.doc-editor__modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.doc-editor__modal-actions--between {
  justify-content: space-between;
}

.doc-editor__modal-btn {
  padding: 7px 16px;
  font-size: 13px;
  font-weight: 600;
  border-radius: 8px;
  border: none;
  cursor: pointer;
  transition: all 0.12s;
}

.doc-editor__modal-btn--cancel {
  background: rgba(0, 0, 0, 0.04);
  color: #474d56;
}

.doc-editor__modal-btn--cancel:hover {
  background: rgba(0, 0, 0, 0.08);
}

.doc-editor__modal-btn--primary {
  background: var(--brand, #0ecb81);
  color: #fff;
}

.doc-editor__modal-btn--primary:hover {
  opacity: 0.9;
}

.doc-editor__modal-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.doc-editor__bind-error {
  margin: 12px 0 0;
  color: #dc2626;
  font-size: 13px;
  line-height: 1.6;
}

.doc-editor__bind-select-all {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 16px;
  font-size: 13px;
  color: #344054;
}

.doc-editor__bind-doc-list {
  display: grid;
  gap: 10px;
  margin-top: 14px;
  max-height: 320px;
  overflow: auto;
  padding-right: 4px;
}

.doc-editor__bind-doc-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: rgba(248, 250, 252, 0.82);
  font-size: 14px;
  color: #101828;
}

.doc-editor__bind-doc-item input,
.doc-editor__bind-select-all input {
  margin-top: 2px;
  accent-color: var(--brand, #0ecb81);
}

@media (max-width: 980px) {
  .doc-editor__modal--wide {
    width: calc(100vw - 28px);
  }

  .doc-editor__modal-shell,
  .doc-editor__bind-body,
  .doc-editor__bind-guide {
    display: block;
  }

  .doc-editor__bind-guide {
    border-right: none;
    border-bottom: 1px solid rgba(15, 159, 110, 0.12);
  }

  .doc-editor__bind-body {
    padding: 20px;
  }

  .doc-editor__modal-actions--between {
    flex-direction: column-reverse;
  }
}
</style>
