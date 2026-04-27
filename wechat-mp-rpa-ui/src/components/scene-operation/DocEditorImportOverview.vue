<script setup>
import { computed } from 'vue'

const props = defineProps({
  doc: { type: Object, default: null },
  content: { type: Object, default: null },
  syncing: { type: Boolean, default: false },
})

const emit = defineEmits(['sync', 'open-raw'])

function cleanText(value = '') {
  return String(value || '').replace(/\s+/g, ' ').trim()
}

function formatTime(ts) {
  if (!ts) return '未同步'
  const date = new Date(ts)
  if (Number.isNaN(date.getTime())) return '未同步'
  return date.toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function kindLabel(kind) {
  const normalized = String(kind || '').toLowerCase()
  const labels = {
    folder: '文件夹',
    file: '文件',
    sheets: '表格',
    sheet: '表格',
    doc: '文档',
    wiki: '知识库',
    external: '外部链接',
    link: '链接',
  }
  return labels[normalized] || kind || '条目'
}

function parseFolderHtml(html) {
  if (!html) return { title: '', intro: '', items: [], sections: [] }
  const parser = new DOMParser()
  const documentNode = parser.parseFromString(html, 'text/html')
  const root = documentNode.body.querySelector('section') || documentNode.body

  const title = cleanText(root.querySelector('h1')?.textContent) || ''
  const paragraphs = Array.from(root.querySelectorAll('p'))
    .map((node) => cleanText(node.textContent))
    .filter(Boolean)

  const intro = paragraphs.find((text) => (
    !/^Imported from Feishu shared folder\.?$/i.test(text)
    && !/^Only the first \d+ importable items were processed\.?$/i.test(text)
    && !/^No importable files were detected in this folder view\.?$/i.test(text)
  )) || '目录概览'

  const listNode = Array.from(root.children).find((node) => node.tagName === 'UL') || root.querySelector('ul')
  const items = listNode
    ? Array.from(listNode.children)
      .filter((node) => node.tagName === 'LI')
      .map((node, index) => {
        const link = node.querySelector('a')
        const text = cleanText(node.textContent)
        const kindMatch = text.match(/\(([^)]+)\)\s*$/)
        const titleText = cleanText(link?.textContent || text.replace(/\s*\([^)]+\)\s*$/, '')) || `条目 ${index + 1}`
        return {
          title: titleText,
          href: link?.getAttribute('href') || '',
          kind: kindMatch?.[1] || 'item',
          text,
        }
      })
    : []

  const sections = Array.from(root.children)
    .filter((node) => node.tagName === 'SECTION')
    .map((section, index) => {
      const titleText = cleanText(section.querySelector(':scope > h2')?.textContent || section.querySelector('h2')?.textContent || '')
      const firstParagraph = cleanText(section.querySelector('p')?.textContent || '')
      const fallbackText = cleanText(section.textContent || '')
      const excerpt = firstParagraph || fallbackText.replace(titleText, '').trim() || ''
      return {
        key: `${titleText || 'section'}-${index}`,
        title: titleText || `内容块 ${index + 1}`,
        excerpt: excerpt || '暂无摘要',
      }
    })
    .filter((section) => section.title)

  return {
    title,
    intro,
    items,
    sections,
  }
}

const overview = computed(() => {
  const importSource = props.content?.importSource ?? {}
  const html = props.content?.html || ''
  const parsed = parseFolderHtml(html)
  const summary = importSource.summary ?? {}
  const items = Array.isArray(importSource.items) && importSource.items.length
    ? importSource.items
    : parsed.items

  return {
    title: parsed.title || props.doc?.title || 'Feishu Shared Link',
    intro: parsed.intro,
    items,
    sections: parsed.sections,
    summary: {
      totalEntries: summary.totalEntries ?? items.length ?? 0,
      importableEntries: summary.importableEntries ?? items.length ?? 0,
      processedEntries: summary.processedEntries ?? items.length ?? 0,
      truncated: Boolean(summary.truncated) || /Only the first \d+ importable items were processed/i.test(props.content?.text || ''),
    },
    sourceUrl: importSource.sourceUrl || props.doc?.feishuUrl || '',
    fileName: importSource.fileName || '',
    fileUrl: importSource.fileUrl || '',
    method: importSource.method || 'browser-folder',
    parser: importSource.parser || 'feishu-folder',
    lastSyncAt: props.doc?.lastSync || props.content?.lastSyncAt || props.content?.savedAt || '',
  }
})

const visibleItems = computed(() => overview.value.items.slice(0, 12))
const visibleSections = computed(() => overview.value.sections.slice(0, 6))
const sourceLabel = computed(() => {
  if (overview.value.method === 'browser-folder-download') return '下载导入'
  if (overview.value.method === 'browser-folder') return '页面导入'
  if (overview.value.method === 'browser-folder-snapshot') return '快照导入'
  return overview.value.method || '导入'
})
</script>

<template>
  <section class="feishu-folder-overview">
    <header class="feishu-folder-overview__hero">
      <div class="feishu-folder-overview__hero-main">
        <p class="feishu-folder-overview__kicker">Feishu Folder Import</p>
        <h2 class="feishu-folder-overview__title">{{ overview.title }}</h2>
        <p class="feishu-folder-overview__copy">
          {{ overview.intro }}
          <span v-if="overview.summary.truncated">已截断显示前 {{ overview.summary.importableEntries }} 项可导入内容。</span>
        </p>

        <div class="feishu-folder-overview__chips">
          <span class="feishu-folder-overview__chip">总条目 {{ overview.summary.totalEntries }}</span>
          <span class="feishu-folder-overview__chip">可导入 {{ overview.summary.importableEntries }}</span>
          <span class="feishu-folder-overview__chip">已处理 {{ overview.summary.processedEntries }}</span>
          <span class="feishu-folder-overview__chip">{{ sourceLabel }}</span>
        </div>
      </div>

      <div class="feishu-folder-overview__actions">
        <button class="feishu-folder-overview__primary-btn" type="button" :disabled="syncing" @click="emit('sync')">
          {{ syncing ? '同步中...' : '立即同步' }}
        </button>
        <button class="feishu-folder-overview__ghost-btn" type="button" @click="emit('open-raw')">
          查看原文
        </button>
      </div>
    </header>

    <div class="feishu-folder-overview__meta-grid">
      <article class="feishu-folder-overview__meta-card">
        <span>来源链接</span>
        <strong :title="overview.sourceUrl">{{ overview.sourceUrl || 'Feishu shared folder' }}</strong>
      </article>
      <article class="feishu-folder-overview__meta-card">
        <span>文件名</span>
        <strong>{{ overview.fileName || '目录导入' }}</strong>
      </article>
      <article class="feishu-folder-overview__meta-card">
        <span>解析器</span>
        <strong>{{ overview.parser }}</strong>
      </article>
      <article class="feishu-folder-overview__meta-card">
        <span>最近同步</span>
        <strong>{{ formatTime(overview.lastSyncAt) }}</strong>
      </article>
    </div>

    <section class="feishu-folder-overview__section">
      <div class="feishu-folder-overview__section-head">
        <h3>目录项</h3>
        <span>{{ visibleItems.length }} / {{ overview.summary.importableEntries }}</span>
      </div>

      <div v-if="visibleItems.length" class="feishu-folder-overview__item-grid">
        <article v-for="item in visibleItems" :key="`${item.title}-${item.href}`" class="feishu-folder-overview__item-card">
          <div class="feishu-folder-overview__item-top">
            <h4>{{ item.title }}</h4>
            <span class="feishu-folder-overview__item-kind">{{ kindLabel(item.kind) }}</span>
          </div>
          <p class="feishu-folder-overview__item-text">{{ item.text }}</p>
          <a
            v-if="item.href"
            :href="item.href"
            target="_blank"
            rel="noopener noreferrer"
            class="feishu-folder-overview__item-link"
          >
            打开原链接
          </a>
        </article>
      </div>

      <div v-else class="feishu-folder-overview__empty">
        当前没有可展示的目录项。
      </div>
    </section>

    <section v-if="visibleSections.length" class="feishu-folder-overview__section">
      <div class="feishu-folder-overview__section-head">
        <h3>内容块</h3>
        <span>{{ visibleSections.length }}</span>
      </div>

      <div class="feishu-folder-overview__block-list">
        <article v-for="block in visibleSections" :key="block.key" class="feishu-folder-overview__block-card">
          <strong>{{ block.title }}</strong>
          <p>{{ block.excerpt }}</p>
        </article>
      </div>
    </section>
  </section>
</template>

<style scoped>
.feishu-folder-overview {
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
  min-height: 0;
  padding: 18px 20px 24px;
  overflow: auto;
  background:
    radial-gradient(circle at top left, rgba(14, 203, 129, 0.08), transparent 34%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(248, 252, 250, 0.98));
}

.feishu-folder-overview__hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 18px;
  padding: 22px;
  border-radius: 24px;
  border: 1px solid rgba(14, 203, 129, 0.14);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(240, 251, 247, 0.94));
  box-shadow: 0 18px 42px rgba(15, 159, 110, 0.08);
}

.feishu-folder-overview__kicker {
  margin: 0 0 8px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #0f9f6e;
}

.feishu-folder-overview__title {
  margin: 0;
  font-size: 28px;
  line-height: 1.15;
  letter-spacing: -0.04em;
  color: #101828;
}

.feishu-folder-overview__copy {
  margin: 10px 0 0;
  max-width: 840px;
  font-size: 13px;
  line-height: 1.75;
  color: #667085;
}

.feishu-folder-overview__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}

.feishu-folder-overview__chip {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  background: rgba(14, 203, 129, 0.08);
  border: 1px solid rgba(14, 203, 129, 0.14);
  color: #0d7a53;
  font-size: 11px;
  font-weight: 700;
}

.feishu-folder-overview__actions {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
}

.feishu-folder-overview__primary-btn,
.feishu-folder-overview__ghost-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 122px;
  min-height: 40px;
  padding: 0 16px;
  border-radius: 12px;
  border: 1px solid transparent;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.feishu-folder-overview__primary-btn {
  color: #fff;
  background: linear-gradient(135deg, #0f9f6e, #22c55e);
  box-shadow: 0 12px 24px rgba(15, 159, 110, 0.18);
}

.feishu-folder-overview__ghost-btn {
  color: #0f9f6e;
  background: rgba(14, 203, 129, 0.08);
  border-color: rgba(14, 203, 129, 0.14);
}

.feishu-folder-overview__primary-btn:hover:not(:disabled),
.feishu-folder-overview__ghost-btn:hover:not(:disabled) {
  transform: translateY(-1px);
}

.feishu-folder-overview__primary-btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
  transform: none;
}

.feishu-folder-overview__meta-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.feishu-folder-overview__meta-card,
.feishu-folder-overview__item-card,
.feishu-folder-overview__block-card {
  border-radius: 18px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  background: rgba(255, 255, 255, 0.94);
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.04);
}

.feishu-folder-overview__meta-card {
  padding: 14px 15px;
}

.feishu-folder-overview__meta-card span {
  display: block;
  font-size: 11px;
  color: #667085;
}

.feishu-folder-overview__meta-card strong {
  display: block;
  margin-top: 5px;
  font-size: 13px;
  line-height: 1.55;
  color: #101828;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.feishu-folder-overview__section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.feishu-folder-overview__section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.feishu-folder-overview__section-head h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  color: #101828;
}

.feishu-folder-overview__section-head span {
  font-size: 11px;
  color: #667085;
}

.feishu-folder-overview__item-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.feishu-folder-overview__item-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 15px;
}

.feishu-folder-overview__item-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.feishu-folder-overview__item-top h4 {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #101828;
}

.feishu-folder-overview__item-kind {
  flex: none;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(14, 203, 129, 0.08);
  color: #0d7a53;
  font-size: 10px;
  font-weight: 700;
}

.feishu-folder-overview__item-text {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: #667085;
  word-break: break-word;
}

.feishu-folder-overview__item-link {
  font-size: 11px;
  font-weight: 700;
  color: #0f9f6e;
  text-decoration: none;
}

.feishu-folder-overview__item-link:hover {
  text-decoration: underline;
}

.feishu-folder-overview__empty {
  padding: 18px;
  border-radius: 18px;
  border: 1px dashed rgba(15, 159, 110, 0.18);
  color: #667085;
  font-size: 13px;
  background: rgba(255, 255, 255, 0.92);
}

.feishu-folder-overview__block-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.feishu-folder-overview__block-card {
  padding: 15px;
}

.feishu-folder-overview__block-card strong {
  display: block;
  margin-bottom: 8px;
  font-size: 13px;
  color: #101828;
}

.feishu-folder-overview__block-card p {
  margin: 0;
  font-size: 12px;
  line-height: 1.65;
  color: #667085;
}

@media (max-width: 1180px) {
  .feishu-folder-overview__hero {
    grid-template-columns: 1fr;
  }

  .feishu-folder-overview__actions {
    align-items: flex-start;
  }

  .feishu-folder-overview__meta-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .feishu-folder-overview {
    padding: 14px;
  }

  .feishu-folder-overview__hero {
    padding: 18px;
  }

  .feishu-folder-overview__meta-grid {
    grid-template-columns: 1fr;
  }
}
</style>
