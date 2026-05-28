<script setup>
/**
 * WechatPublishView.vue
 * 公众号一键排版 — 投资 scene 独立页
 *
 * 输入源(三选一):粘贴 / 上传 .md / 示范模板
 * 中间:block 列表(下拉切换类型,未识别块高亮)
 * 右侧:iframe srcdoc 实时预览
 * 顶部:复制 HTML(Clipboard API)
 *
 * 视觉:页面 UI 用投资 scene 琥珀色板(var(--brand))
 *      输出 HTML 锁死原 skill 橙黑(#FF5722 / #0A0A0A)
 */
import { computed, ref, watch } from 'vue'
import { renderBlocks, detectBlocks, BLOCK_TYPES, BLOCK_LABELS } from '../composables/useWechatRenderer.js'
import { useToast } from '../composables/useToast.js'

const toast = useToast()

const SAMPLE_MD = `# 让排版不再吃掉你的下午
**一个 Skill 减少 30 分钟排版**

把 Markdown 草稿一键转成可直接粘贴进微信公众号编辑器的 HTML,统一个人技术风视觉系统。

## 为什么做这个

写文章的时间不该花在调字号、对齐、改颜色上。结论:把视觉规范封装成可复用的 block,机器干活,人干创作。

> 优秀的内容不是把复杂的东西讲得很难,而是把复杂的东西讲得很简单。

## 怎么用

1. 写完 Markdown 草稿,标题 / 段落 / 引用 / 代码块按平时习惯写
2. 一键转成公众号 HTML,浏览器预览
3. 全选复制粘贴到公众号编辑器,图片重新上传

\`\`\`js
function render(md) {
  return parse(md).map(applyTemplate).join('')
}
\`\`\`

## 总结

一个好的模板,不只是好看,更要好用。希望这套能成为你稳定输出的加速器。
`

const inputSource = ref('paste')
const markdown = ref('')
const fileName = ref('')

const blocks = ref([])
const html = ref('')
const renderError = ref('')

watch(markdown, (val) => {
  if (!val.trim()) {
    blocks.value = []
    html.value = ''
    renderError.value = ''
    return
  }
  try {
    blocks.value = detectBlocks(val)
    html.value = renderBlocks(blocks.value)
    renderError.value = ''
  } catch (err) {
    renderError.value = err?.message || '解析失败'
  }
}, { immediate: true })

const unrecognizedCount = computed(() => blocks.value.filter((b) => b.unrecognized).length)
const blockCount = computed(() => blocks.value.length)

const previewSrcdoc = computed(() => {
  if (!html.value) return ''
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>body{margin:0;background:#f5f5f5;}</style></head><body>${html.value}</body></html>`
})

function changeBlockType(blockId, nextType) {
  const idx = blocks.value.findIndex((b) => b.id === blockId)
  if (idx < 0) return
  const target = blocks.value[idx]
  blocks.value[idx] = {
    ...target,
    type: nextType,
    label: BLOCK_LABELS[nextType] || nextType,
    unrecognized: false,
  }
  html.value = renderBlocks(blocks.value)
}

function loadSample() {
  inputSource.value = 'paste'
  markdown.value = SAMPLE_MD
  fileName.value = ''
}

function clearAll() {
  markdown.value = ''
  fileName.value = ''
}

async function onFilePicked(event) {
  const file = event.target.files?.[0]
  if (!file) return
  if (!/\.(md|markdown|txt)$/i.test(file.name)) {
    toast.error('仅支持 .md / .markdown / .txt 文件')
    event.target.value = ''
    return
  }
  if (file.size > 1024 * 1024) {
    toast.error('文件超过 1MB,建议拆分')
    event.target.value = ''
    return
  }
  fileName.value = file.name
  markdown.value = await file.text()
  event.target.value = ''
}

async function copyHtml() {
  if (!html.value) {
    toast.warning('当前没有可复制的内容')
    return
  }
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      const blobHtml = new Blob([html.value], { type: 'text/html' })
      const blobText = new Blob([html.value], { type: 'text/plain' })
      await navigator.clipboard.write([
        new window.ClipboardItem({ 'text/html': blobHtml, 'text/plain': blobText }),
      ])
      toast.success('已复制(含富文本格式),粘贴到公众号编辑器即可')
      return
    }
    await navigator.clipboard.writeText(html.value)
    toast.success('已复制 HTML 文本,粘贴到公众号编辑器即可')
  } catch (err) {
    toast.error(`复制失败:${err?.message || '请手动选择预览区复制'}`)
  }
}
</script>

<template>
  <section class="wechat-publish">
    <header class="wechat-publish__header glass-card">
      <div class="wechat-publish__title">
        <h2>公众号一键排版</h2>
        <span class="kicker">Markdown · 个人技术风 · 橙黑赛博朋克</span>
      </div>
      <div class="wechat-publish__stats">
        <span class="meta-pill">
          <strong>{{ blockCount }}</strong> 个 block
        </span>
        <span
          v-if="unrecognizedCount"
          class="meta-pill meta-pill--warn"
          :title="`${unrecognizedCount} 个 block 未匹配规则,默认走正文段落,可在下方下拉切换`"
        >
          <strong>{{ unrecognizedCount }}</strong> 未识别
        </span>
      </div>
      <div class="wechat-publish__actions">
        <button
          type="button"
          class="btn-ghost"
          @click="loadSample"
        >示范模板</button>
        <button
          type="button"
          class="btn-ghost"
          :disabled="!markdown"
          @click="clearAll"
        >清空</button>
        <button
          type="button"
          class="btn-primary"
          :disabled="!html"
          @click="copyHtml"
        >复制 HTML</button>
      </div>
    </header>

    <div class="wechat-publish__body">
      <section class="wechat-publish__panel glass-card">
        <div class="wechat-publish__panel-head">
          <h3>① Markdown 输入</h3>
          <div class="wechat-publish__source-tabs">
            <button
              type="button"
              :class="['wechat-publish__tab', { 'is-active': inputSource === 'paste' }]"
              @click="inputSource = 'paste'"
            >粘贴</button>
            <button
              type="button"
              :class="['wechat-publish__tab', { 'is-active': inputSource === 'upload' }]"
              @click="inputSource = 'upload'"
            >上传 .md</button>
          </div>
        </div>

        <div v-if="inputSource === 'upload'" class="wechat-publish__upload">
          <label class="wechat-publish__file-pick">
            <input
              type="file"
              accept=".md,.markdown,.txt,text/markdown,text/plain"
              @change="onFilePicked"
            />
            <span>{{ fileName ? `已加载:${fileName}` : '点击选择 .md / .markdown / .txt 文件(≤1MB)' }}</span>
          </label>
        </div>

        <textarea
          v-model="markdown"
          class="wechat-publish__editor glass-input"
          spellcheck="false"
          placeholder="把 Markdown 粘贴到这里 — 第一个 # 标题会做封面,## 是编号小节,> 是引用,代码块 / 任务列表 / 数字列表都会自动识别"
        />

        <p v-if="renderError" class="wechat-publish__error">{{ renderError }}</p>
      </section>

      <section class="wechat-publish__panel glass-card">
        <div class="wechat-publish__panel-head">
          <h3>② Block 识别</h3>
          <span class="wechat-publish__hint">未识别的块会高亮,可下拉改类型</span>
        </div>
        <div v-if="!blocks.length" class="wechat-publish__empty">
          先在左边粘贴 Markdown,这里会列出识别到的 block
        </div>
        <ul v-else class="wechat-publish__block-list">
          <li
            v-for="(b, idx) in blocks"
            :key="b.id"
            :class="['wechat-publish__block', { 'is-warn': b.unrecognized, 'is-auto': b.autoAppended }]"
          >
            <span class="wechat-publish__block-idx">{{ String(idx + 1).padStart(2, '0') }}</span>
            <select
              :value="b.type"
              class="wechat-publish__block-select glass-input"
              @change="changeBlockType(b.id, $event.target.value)"
            >
              <option v-for="opt in BLOCK_TYPES" :key="opt" :value="opt">
                {{ BLOCK_LABELS[opt] }}
              </option>
            </select>
            <span class="wechat-publish__block-meta">
              <em v-if="b.autoAppended">自动追加</em>
              <em v-else-if="b.unrecognized">未识别 · 已兜底</em>
              <em v-else-if="b.type !== b.auto">手动改 · 原 {{ BLOCK_LABELS[b.auto] }}</em>
              <em v-else>规则匹配</em>
            </span>
          </li>
        </ul>
      </section>

      <section class="wechat-publish__panel glass-card wechat-publish__panel--preview">
        <div class="wechat-publish__panel-head">
          <h3>③ 实时预览</h3>
          <span class="wechat-publish__hint">公众号宽度 677px · 全 inline style</span>
        </div>
        <iframe
          v-if="previewSrcdoc"
          class="wechat-publish__preview"
          :srcdoc="previewSrcdoc"
          sandbox=""
          title="公众号预览"
        />
        <div v-else class="wechat-publish__empty wechat-publish__empty--preview">
          预览会出现在这里
        </div>
      </section>
    </div>

    <footer class="wechat-publish__footer">
      <span>发布流程:复制 HTML → 浏览器粘贴公众号编辑器 → 图片在编辑器内重新上传(HTML 里只是占位)</span>
    </footer>
  </section>
</template>

<style scoped>
.wechat-publish {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
}

.wechat-publish__header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 18px;
  flex-wrap: wrap;
}

.wechat-publish__title {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-right: auto;
}

.wechat-publish__title h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: var(--text-primary);
}

.wechat-publish__stats {
  display: flex;
  gap: 8px;
}

.wechat-publish__stats .meta-pill strong {
  color: var(--brand);
  margin-right: 4px;
}

.meta-pill--warn {
  background: rgba(217, 119, 6, 0.12) !important;
  border-color: rgba(217, 119, 6, 0.3) !important;
  color: var(--brand) !important;
}

.wechat-publish__actions {
  display: flex;
  gap: 8px;
}

.wechat-publish__body {
  display: grid;
  grid-template-columns: 1fr 280px 1fr;
  gap: 14px;
  min-height: 520px;
}

@media (max-width: 1280px) {
  .wechat-publish__body {
    grid-template-columns: 1fr 1fr;
  }
  .wechat-publish__panel:nth-child(2) {
    grid-column: span 2;
    min-height: auto;
  }
}

@media (max-width: 768px) {
  .wechat-publish__body {
    grid-template-columns: 1fr;
  }
  .wechat-publish__panel:nth-child(2) {
    grid-column: span 1;
  }
}

.wechat-publish__panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  min-height: 420px;
}

.wechat-publish__panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.wechat-publish__panel-head h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.wechat-publish__hint {
  font-size: 11px;
  color: var(--text-tertiary);
}

.wechat-publish__source-tabs {
  display: inline-flex;
  gap: 4px;
  padding: 2px;
  border-radius: 8px;
  background: var(--brand-dim);
  border: 1px solid var(--brand-border);
}

.wechat-publish__tab {
  padding: 4px 10px;
  border: 0;
  border-radius: 6px;
  font-size: 12px;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.wechat-publish__tab.is-active {
  background: var(--brand);
  color: #fff;
}

.wechat-publish__upload {
  display: flex;
  align-items: center;
}

.wechat-publish__file-pick {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
  border: 1.5px dashed var(--brand-border);
  border-radius: 8px;
  background: var(--brand-dim);
  cursor: pointer;
  font-size: 13px;
  color: var(--text-secondary);
  transition: background 0.15s ease;
}

.wechat-publish__file-pick:hover {
  background: rgba(217, 119, 6, 0.16);
}

.wechat-publish__file-pick input[type="file"] {
  display: none;
}

.wechat-publish__editor {
  flex: 1;
  min-height: 320px;
  font-family: 'SF Mono', Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.7;
  resize: vertical;
}

.wechat-publish__error {
  margin: 0;
  padding: 8px 10px;
  border-radius: 6px;
  background: rgba(190, 18, 60, 0.08);
  color: #be123c;
  font-size: 12px;
}

.wechat-publish__empty {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: 24px;
  color: var(--text-tertiary);
  font-size: 13px;
  text-align: center;
}

.wechat-publish__empty--preview {
  border: 1px dashed var(--brand-border);
  border-radius: 8px;
}

.wechat-publish__block-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
  max-height: 480px;
}

.wechat-publish__block {
  display: grid;
  grid-template-columns: 28px 1fr;
  grid-template-rows: auto auto;
  column-gap: 8px;
  align-items: center;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--surface-1, rgba(255, 255, 255, 0.55));
  border: 1px solid transparent;
}

.wechat-publish__block.is-warn {
  background: rgba(217, 119, 6, 0.08);
  border-color: rgba(217, 119, 6, 0.4);
}

.wechat-publish__block.is-auto {
  border-style: dashed;
  border-color: var(--brand-border);
}

.wechat-publish__block-idx {
  grid-row: 1 / span 2;
  font-family: 'SF Mono', Menlo, monospace;
  font-size: 11px;
  color: var(--text-tertiary);
  text-align: center;
}

.wechat-publish__block-select {
  font-size: 12px;
  padding: 4px 8px;
  height: auto;
}

.wechat-publish__block-meta {
  grid-column: 2;
  font-size: 10px;
  color: var(--text-tertiary);
}

.wechat-publish__block.is-warn .wechat-publish__block-meta em {
  color: var(--brand);
  font-weight: 600;
  font-style: normal;
}

.wechat-publish__panel--preview {
  padding-bottom: 14px;
}

.wechat-publish__preview {
  flex: 1;
  width: 100%;
  min-height: 480px;
  border: 1px solid var(--brand-border);
  border-radius: 8px;
  background: #f5f5f5;
}

.wechat-publish__footer {
  padding: 10px 14px;
  font-size: 12px;
  color: var(--text-tertiary);
  text-align: center;
}
</style>
