<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { marked } from 'marked'
import { openAiExtractStream } from '../../services/aiStream.js'
import { loadAiMemory, saveAiMemory } from '../../services/aiMemory.js'
import { loadDocumentIntel, saveDocumentIntel } from '../../services/documentIntel.js'
import { upsertSopDraft } from '../../services/sopLibrary.js'
import { useWorkspaceStore } from '../../stores/workspace.js'

const props = defineProps({
  doc: { type: Object, default: null },
  content: { type: Object, default: null },
  syncing: { type: Boolean, default: false },
})

const emit = defineEmits(['sync', 'open-raw'])
const DOCUMENT_INTEL_SCOPE = 'document-intel'
const DOCUMENT_INTEL_MODEL = 'gpt-5.4'
const ws = useWorkspaceStore()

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

function normalizeKind(kind = '') {
  const normalized = String(kind || '').toLowerCase().trim()
  if (!normalized) return 'item'
  if (normalized.includes('folder')) return 'folder'
  if (normalized.includes('sheet')) return 'sheet'
  if (normalized.includes('wiki')) return 'wiki'
  if (normalized.includes('doc')) return 'doc'
  if (normalized.includes('external')) return 'external'
  if (normalized.includes('link')) return 'link'
  if (normalized.includes('file')) return 'file'
  return normalized
}

function kindLabel(kind = '') {
  const labels = {
    folder: '文件夹',
    file: '文件',
    sheet: '表格',
    doc: '文档',
    wiki: '知识库',
    external: '外部链接',
    link: '链接',
    item: '条目',
  }
  return labels[normalizeKind(kind)] || kind || '条目'
}

function kindGlyph(kind = '') {
  const glyphs = {
    folder: '夹',
    file: '文',
    sheet: '表',
    doc: '稿',
    wiki: '知',
    external: '外',
    link: '链',
    item: '项',
  }
  return glyphs[normalizeKind(kind)] || '项'
}

function kindTone(kind = '') {
  const tones = {
    folder: 'emerald',
    file: 'slate',
    sheet: 'amber',
    doc: 'sky',
    wiki: 'violet',
    external: 'rose',
    link: 'teal',
    item: 'neutral',
  }
  return tones[normalizeKind(kind)] || 'neutral'
}

function clampText(value = '', max = 220) {
  const normalized = cleanText(value)
  if (!normalized) return ''
  return normalized.length > max ? `${normalized.slice(0, max)}...` : normalized
}

function simpleHash(value = '') {
  const text = String(value || '')
  let hash = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

function normalizeStoredFileUrl(value = '', mode = 'download', title = '') {
  const raw = String(value || '').trim()
  if (!raw) return ''

  let pathname = raw.replace(/\\/g, '/')
  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw)
      pathname = parsed.pathname || raw
    } catch {
      return raw
    }
  }

  if (/^[a-z]:\//i.test(pathname) || pathname.startsWith('//')) {
    return ''
  }

  if (/^\/?(uploads|generated)\//i.test(pathname)) {
    const normalizedPath = pathname.replace(/^\/?(uploads|generated)\//i, (_, segment) => `/${segment.toLowerCase()}/`)
    const localPath = normalizedPath.startsWith('/') ? normalizedPath : `/${normalizedPath}`
    if (mode === 'view') {
      const params = new URLSearchParams({ url: localPath })
      if (title) params.set('title', title)
      return `/archive-reader?${params.toString()}`
    }
    return `/api/v1/files/open?download=1&url=${encodeURIComponent(localPath)}`
  }

  return raw
}

function displayStoredFileName(value = '', fallback = '留存附件') {
  const normalized = cleanText(value)
    .replace(/^\d{10,14}-/, '')
    .replace(/-[0-9a-f]{8,}(?=\.[^.]+$)/i, '')
  return normalized || fallback
}

function isSnapshotFile(fileName = '', fileUrl = '', parser = '', method = '') {
  const normalizedName = cleanText(fileName).toLowerCase()
  const normalizedUrl = cleanText(fileUrl).toLowerCase()
  const normalizedParser = cleanText(parser).toLowerCase()
  const normalizedMethod = cleanText(method).toLowerCase()
  if (!normalizedName && !normalizedUrl && !normalizedParser && !normalizedMethod) return false
  if (normalizedParser === 'html') return true
  if (normalizedMethod.includes('snapshot')) return true
  if (normalizedMethod.includes('browser-folder')) return true
  if (normalizedName.endsWith('.html') || normalizedName.endsWith('.htm')) return true
  return normalizedUrl.endsWith('.html') || normalizedUrl.endsWith('.htm')
}

function isNoisyDocumentLine(value = '') {
  const normalized = cleanText(String(value || '').replace(/[□☐✓✔]/g, ''))
  if (!normalized) return true
  if (/^[\d.、\-\s]+$/.test(normalized)) return true
  if (/^\[[^\]]+\]$/.test(normalized)) return true
  return /^(上传|上传本地文件|添加|添加云文档的快捷方式|模板库|选择模板快速新建|名称|所有者|修改时间|描述|暂无描述|分享|协作者|返回主页|飞书云文档)$/i.test(normalized)
}

function filterUsefulLines(lines = []) {
  return lines.filter((line) => {
    const normalized = cleanText(line)
    if (!normalized || isNoisyDocumentLine(normalized)) return false
    return normalized !== '[object Object]'
  })
}

function isHttpUrl(value = '') {
  return /^https?:\/\//i.test(String(value || '').trim())
}

function htmlToPlainTextLines(html = '') {
  if (!html) return []
  const parser = new DOMParser()
  const documentNode = parser.parseFromString(html, 'text/html')
  documentNode.querySelectorAll('script, style, svg').forEach((node) => node.remove())

  const blockNodes = Array.from(documentNode.body.querySelectorAll('h1,h2,h3,h4,p,li,td,th,figcaption'))
  const lines = blockNodes
    .map((node) => cleanText(node.textContent))
    .filter(Boolean)

  if (lines.length) return lines

  return cleanText(documentNode.body.textContent)
    .replace(/([。！？!?；;])\s*/g, '$1\n')
    .split(/\n+/)
    .map((line) => cleanText(line))
    .filter(Boolean)
}

function uniqueLines(lines = []) {
  const seen = new Set()
  const nextLines = []
  lines.forEach((line) => {
    const key = line.toLowerCase()
    if (!key || seen.has(key)) return
    seen.add(key)
    nextLines.push(line)
  })
  return nextLines
}

function extractHighlights(item, limit = 5) {
  if (!item) return []
  const textLines = cleanText(item.contentText)
    .replace(/([。！？!?；;])\s*/g, '$1\n')
    .split(/\n+/)
    .map((line) => cleanText(line))
    .filter(Boolean)
  const htmlLines = htmlToPlainTextLines(item.contentHtml)
  const lines = uniqueLines([
    item.summary,
    ...textLines,
    ...htmlLines,
  ])
    .filter((line) => !isNoisyDocumentLine(line))
    .filter((line) => line && line !== item.title)
    .map((line) => (line.length > 96 ? `${line.slice(0, 96)}...` : line))

  return lines.slice(0, limit)
}

function sanitizePreviewHtml(html = '') {
  if (!html) return ''
  const parser = new DOMParser()
  const documentNode = parser.parseFromString(html, 'text/html')
  documentNode.querySelectorAll('script, style, iframe, object, embed, svg').forEach((node) => node.remove())
  documentNode.querySelectorAll('a[href]').forEach((link) => {
    const href = link.getAttribute('href') || ''
    const localHref = normalizeStoredFileUrl(href)
    if (localHref) link.setAttribute('href', localHref)
    link.setAttribute('target', '_blank')
    link.setAttribute('rel', 'noopener noreferrer')
  })
  documentNode.querySelectorAll('img[src]').forEach((image) => {
    const src = image.getAttribute('src') || ''
    const localSrc = normalizeStoredFileUrl(src)
    if (localSrc) image.setAttribute('src', localSrc)
    image.setAttribute('loading', 'lazy')
  })
  return documentNode.body.innerHTML.trim()
}

function normalizeAiTextChunk(value) {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
}

function stripMarkdownCodeFence(value = '') {
  return String(value || '').replace(/```[\s\S]*?```/g, ' ')
}

function renderMarkdown(content = '') {
  const normalized = normalizeAiTextChunk(content)
  if (!normalized.trim()) return ''
  return marked.parse(normalized, { breaks: true, gfm: true })
}

function extractMarkdownSection(markdown = '', heading = '') {
  const lines = String(markdown || '').split(/\r?\n/)
  const normalizedHeading = heading.toLowerCase()
  let start = -1
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim().toLowerCase()
    if (/^#{2,3}\s+/.test(line) && line.includes(normalizedHeading)) {
      start = i + 1
      break
    }
  }
  if (start < 0) return ''

  const end = lines.findIndex((line, index) => index >= start && /^##\s+/.test(line.trim()))
  return lines.slice(start, end < 0 ? lines.length : end).join('\n').trim()
}

function splitMarkdownTableRow(row = '') {
  return row
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cleanText(cell.replace(/<br\s*\/?>/gi, ' ')))
}

function parseMarkdownTable(section = '') {
  const rows = String(section || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('|') && line.endsWith('|'))

  if (rows.length < 2) return []

  return rows
    .filter((line) => !/^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line))
    .slice(1)
    .map(splitMarkdownTableRow)
    .filter((cells) => cells.some(Boolean))
}

function extractMermaidFlow(markdown = '') {
  const match = String(markdown || '').match(/```mermaid\s*([\s\S]*?)```/i)
  return cleanText(match?.[1] || '')
}

function extractNumberedSteps(section = '') {
  return String(section || '')
    .split(/\r?\n/)
    .map((line) => cleanText(line.replace(/^\d{1,2}[\.\、\)\]]\s*/, '')))
    .filter(Boolean)
    .slice(0, 8)
}

function extractDocumentIntelStructure(markdown = '') {
  const summarySection = stripMarkdownCodeFence(extractMarkdownSection(markdown, '一句话判断'))
  const workflowSection = stripMarkdownCodeFence(extractMarkdownSection(markdown, '处理工作流'))
  const sopSection = stripMarkdownCodeFence(extractMarkdownSection(markdown, 'SOP'))
  const sopRows = parseMarkdownTable(sopSection)
  const workflowSteps = parseMarkdownTable(workflowSection)
  const fallbackSteps = workflowSteps.length ? [] : extractNumberedSteps(workflowSection)

  return {
    summary: cleanText(summarySection).slice(0, 260),
    workflowRows: workflowSteps.slice(0, 8),
    workflowSteps: fallbackSteps,
    sopRows: sopRows.slice(0, 12),
    flowchart: extractMermaidFlow(markdown),
  }
}

function buildDocumentIntelText(item) {
  if (!item) return ''
  const htmlLines = htmlToPlainTextLines(item.contentHtml)
  const textLines = cleanText(item.contentText)
    .replace(/([。！？!?；;])\s*/g, '$1\n')
    .split(/\n+/)
    .map((line) => cleanText(line))
    .filter(Boolean)

  return filterUsefulLines(uniqueLines([
    item.title,
    item.summary,
    item.note,
    item.text,
    ...textLines,
    ...htmlLines,
  ]))
    .join('\n')
    .slice(0, 12000)
}

function buildDocumentIntelPrompt(item, contentText) {
  const title = item?.title || overview.value.title || '飞书导入文档'
  const fileName = item?.fileName || title
  return [
    '你是一个嵌入在在线文档页面里的「AI 文档情报官」。',
    `请使用模型 ${DOCUMENT_INTEL_MODEL} 的能力，只基于下面这份飞书留存内容做工作化提取，不要复述原文，不要把目录壳、按钮文案、飞书导航文字当作有价值内容。`,
    '',
    `文档标题：${title}`,
    `本地文件名：${fileName}`,
    `类型：${item?.kindLabel || item?.kind || '未知'}`,
    '',
    '请输出 Markdown，必须包含这些小节：',
    '## 一句话判断',
    '用 1-2 句话说明这个文件最可能用于什么工作、是否值得优先处理。',
    '',
    '## 有用信息提取',
    '提取真正可用的信息点，优先找地点、对象、时间、数据、问题、风险、责任关系、待确认事项。不要只摘抄开头。',
    '',
    '## 待处理任务',
    '用表格输出：任务 | 优先级 | 处理动作 | 需要谁确认 | 产出物。',
    '',
    '## 处理工作流',
    '用表格输出：步骤 | 输入 | 动作 | 输出。把这份文件的处理动作流程化，控制在 5-8 步。',
    '',
    '## SOP 快速版',
    '输出一份可以直接照着做的 SOP 表格：步骤 | 操作 | 检查标准 | 风险处理。',
    '',
    '## 流程图',
    '输出 Mermaid flowchart TD 代码块，节点要短，体现「接收文件 -> 识别信息 -> 分派处理 -> 复核 -> 归档/回传」的业务流。',
    '',
    '如果正文里出现表头、序号、列名、按钮文案、[object Object] 或飞书目录壳，请先过滤，不要原样抄进任务和 SOP。',
    '',
    '文档内容如下：',
    '```text',
    contentText || '没有提取到可用正文，请根据标题和元信息给出最小可行处理流程，并标明缺少正文。',
    '```',
  ].join('\n')
}

function collectLinks(node) {
  return Array.from(node.querySelectorAll('a'))
    .map((link, index) => {
      const title = cleanText(link.textContent) || `链接 ${index + 1}`
      const href = link.getAttribute('href') || ''
      return href ? { title, href } : null
    })
    .filter(Boolean)
}

function pushSection(sections, currentSection) {
  if (!currentSection?.title) return
  const excerpt = cleanText(currentSection.excerpt)
  sections.push({
    key: currentSection.key,
    title: currentSection.title,
    excerpt: excerpt || '暂未提取到更完整的内容摘要，可以切换到原始长文查看。',
    links: currentSection.links.slice(0, 3),
    html: (currentSection.htmlParts || []).join('').trim(),
  })
}

function parseFolderHtml(html) {
  if (!html) return { title: '', intro: '', items: [], sections: [] }

  const parser = new DOMParser()
  const documentNode = parser.parseFromString(html, 'text/html')
  const root = documentNode.body.querySelector('section') || documentNode.body
  const children = Array.from(root.children)

  const title = cleanText(root.querySelector('h1')?.textContent) || ''
  const paragraphs = Array.from(root.querySelectorAll('p'))
    .map((node) => cleanText(node.textContent))
    .filter(Boolean)

  const intro = paragraphs.find((text) => (
    !/^Imported from Feishu shared folder\.?$/i.test(text)
    && !/^Only the first \d+ importable items were processed\.?$/i.test(text)
    && !/^No importable files were detected in this folder view\.?$/i.test(text)
  )) || '已将飞书共享目录整理为可浏览的导入概览。'

  const listNode = children.find((node) => node.tagName === 'UL') || root.querySelector('ul')
  const items = listNode
    ? Array.from(listNode.children)
      .filter((node) => node.tagName === 'LI')
      .map((node, index) => {
        const link = node.querySelector('a')
        const rawText = cleanText(node.textContent)
        const kindMatch = rawText.match(/\(([^)]+)\)\s*$/)
        const titleText = cleanText(link?.textContent || rawText.replace(/\s*\([^)]+\)\s*$/, '')) || `条目 ${index + 1}`
        const note = cleanText(
          rawText
            .replace(titleText, '')
            .replace(/\s*\([^)]+\)\s*$/, ''),
        )

        return {
          title: titleText,
          href: link?.getAttribute('href') || '',
          kind: kindMatch?.[1] || 'item',
          note,
          text: rawText,
        }
      })
    : []

  const sections = []
  let currentSection = null
  let afterCatalog = !listNode

  children.forEach((node, index) => {
    if (node === listNode) {
      afterCatalog = true
      return
    }
    if (!afterCatalog) return

    const tag = node.tagName?.toUpperCase()
    if (tag === 'H1') return

    if (tag === 'H2' || tag === 'H3') {
      pushSection(sections, currentSection)
      currentSection = {
        key: `section-${index}`,
        title: cleanText(node.textContent) || `内容块 ${sections.length + 1}`,
        excerpt: '',
        links: [],
        htmlParts: [],
      }
      return
    }

    if (!currentSection) return

    const nodeText = cleanText(node.textContent)
    if (nodeText) {
      currentSection.excerpt = currentSection.excerpt
        ? `${currentSection.excerpt} ${nodeText}`
        : nodeText
    }

    const links = collectLinks(node)
    if (links.length) {
      currentSection.links.push(...links)
    }

    if (typeof node.outerHTML === 'string') {
      currentSection.htmlParts.push(node.outerHTML)
    }
  })

  pushSection(sections, currentSection)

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
  const rawItems = Array.isArray(importSource.items) && importSource.items.length
    ? importSource.items
    : parsed.items

  const sections = parsed.sections.map((section, index) => ({
    key: section.key || `section-${index + 1}`,
    title: cleanText(section.title) || `内容摘要 ${index + 1}`,
    excerpt: cleanText(section.excerpt),
    links: Array.isArray(section.links) ? section.links : [],
    html: String(section.html || ''),
  }))

  const titleBuckets = new Map()
  sections.forEach((section) => {
    const key = cleanText(section.title).toLowerCase()
    const bucket = titleBuckets.get(key) || []
    bucket.push(section)
    titleBuckets.set(key, bucket)
  })

  const items = rawItems.map((item, index) => {
    const title = cleanText(item.title || item.name || item.text || '') || `条目 ${index + 1}`
    const kind = normalizeKind(item.kind)
    const titleKey = title.toLowerCase()
    const bucket = titleBuckets.get(titleKey) || []
    const matchedSection = bucket.shift() || sections[index] || null
    if (bucket.length) {
      titleBuckets.set(titleKey, bucket)
    } else if (titleBuckets.has(titleKey)) {
      titleBuckets.delete(titleKey)
    }
    const note = cleanText(
      item.note
      || item.description
      || String(item.text || '')
        .replace(title, '')
        .replace(/\s*\([^)]+\)\s*$/, ''),
    )
    const parser = cleanText(item.parser || '')
    const method = cleanText(item.method || '')
    const fileName = cleanText(item.fileName || '')
    const rawFileUrl = item.fileUrl || ''

    return {
      key: `${title}-${item.href || item.url || index}`,
      index: index + 1,
      title,
      href: item.href || item.url || '',
      kind,
      kindLabel: kindLabel(kind),
      kindGlyph: kindGlyph(kind),
      tone: kindTone(kind),
      note,
      text: cleanText(item.text || title),
      summary: clampText(item.summary || matchedSection?.excerpt || note || item.text || title, 240),
      contentHtml: String(item.html || matchedSection?.html || ''),
      contentText: cleanText(item.text || matchedSection?.excerpt || ''),
      fileName,
      fileUrl: normalizeStoredFileUrl(item.fileUrl || '', 'download', title),
      fileViewUrl: normalizeStoredFileUrl(item.fileUrl || '', 'view', title),
      rawFileUrl,
      isSnapshotFile: isSnapshotFile(fileName, rawFileUrl, parser, method),
      parser,
      method,
      linkType: cleanText(item.linkType || kind),
      hasLocalContent: Boolean(item.hasLocalContent || item.html || matchedSection?.html || item.text || matchedSection?.excerpt || item.fileUrl),
      error: cleanText(item.error || ''),
      importedAt: cleanText(item.importedAt || ''),
    }
  })

  return {
    title: parsed.title || props.doc?.title || 'Feishu Shared Link',
    intro: parsed.intro,
    items,
    sections,
    summary: {
      totalEntries: summary.totalEntries ?? items.length ?? 0,
      importableEntries: summary.importableEntries ?? items.length ?? 0,
      processedEntries: summary.processedEntries ?? items.length ?? 0,
      truncated: Boolean(summary.truncated) || /Only the first \d+ importable items were processed/i.test(props.content?.text || ''),
    },
    sourceUrl: importSource.sourceUrl || props.doc?.feishuUrl || '',
    fileName: importSource.fileName || '',
    fileUrl: normalizeStoredFileUrl(importSource.fileUrl || '', 'download', importSource.fileName || parsed.title || props.doc?.title || ''),
    fileViewUrl: normalizeStoredFileUrl(importSource.fileUrl || '', 'view', importSource.fileName || parsed.title || props.doc?.title || ''),
    rawFileUrl: importSource.fileUrl || '',
    isSnapshotFile: isSnapshotFile(importSource.fileName || '', importSource.fileUrl || '', importSource.parser || '', importSource.method || ''),
    method: importSource.method || 'browser-folder',
    parser: importSource.parser || 'feishu-folder',
    lastSyncAt: props.doc?.lastSync || props.content?.lastSyncAt || props.content?.savedAt || '',
  }
})

const visibleItems = computed(() => overview.value.items.slice(0, 12))
const visibleSections = computed(() => overview.value.sections.slice(0, 5))
const remainingItemCount = computed(() => Math.max(overview.value.items.length - visibleItems.value.length, 0))
const selectedItemKey = ref('')

watch(
  visibleItems,
  (items) => {
    if (!items.length) {
      selectedItemKey.value = ''
      return
    }

    if (!items.some((item) => item.key === selectedItemKey.value)) {
      const preferred = items.find((item) => item.hasLocalContent) || items[0]
      selectedItemKey.value = preferred.key
    }
  },
  { immediate: true },
)

const selectedItem = computed(() => (
  visibleItems.value.find((item) => item.key === selectedItemKey.value)
  || visibleItems.value[0]
  || null
))
const selectedHighlights = computed(() => extractHighlights(selectedItem.value))
const selectedPreviewHtml = computed(() => sanitizePreviewHtml(selectedItem.value?.contentHtml || ''))
const selectedAttachmentLabel = computed(() => displayStoredFileName(
  selectedItem.value?.fileName || selectedItem.value?.title || '留存附件',
))
const selectedDownloadLabel = computed(() => (
  selectedItem.value?.isSnapshotFile ? '下载留存快照' : '下载原文件'
))
const selectedCanOpenOriginal = computed(() => isHttpUrl(selectedItem.value?.href))
const selectedDocumentText = computed(() => buildDocumentIntelText(selectedItem.value))
const selectedIntelKey = computed(() => (
  selectedItem.value
    ? `${props.doc?.id || overview.value.sourceUrl || 'doc'}::${selectedItem.value.key}::${simpleHash(selectedDocumentText.value)}`
    : ''
))
const documentIntel = ref('')
const documentIntelLoading = ref(false)
const documentIntelError = ref('')
const documentIntelGeneratedKey = ref('')
const documentIntelCache = ref({})
const documentIntelStatus = ref('')
const documentIntelSavedAt = ref('')
const documentIntelSopImportedAt = ref('')
const documentIntelCacheLoading = ref(false)
let documentIntelAbortCtrl = null
let documentIntelTimer = null
let documentIntelTimeoutTimer = null
const DOCUMENT_INTEL_TIMEOUT_MS = 95000

const sourceLabel = computed(() => {
  if (overview.value.method === 'browser-folder-download') return '下载导入'
  if (overview.value.method === 'browser-folder') return '页面导入'
  if (overview.value.method === 'browser-folder-snapshot') return '快照导入'
  return overview.value.method || '目录导入'
})

const kindBreakdown = computed(() => {
  const counter = new Map()
  overview.value.items.forEach((item) => {
    const current = counter.get(item.kind) || 0
    counter.set(item.kind, current + 1)
  })

  return Array.from(counter.entries())
    .map(([kind, count]) => ({
      key: kind,
      label: kindLabel(kind),
      count,
      tone: kindTone(kind),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4)
})

const primaryItem = computed(() => visibleItems.value[0] || null)

const digestText = computed(() => {
  const total = overview.value.summary.importableEntries
  if (!total) return '当前目录已同步，但还没有识别出可展示的导入条目。'

  const leadKinds = kindBreakdown.value.slice(0, 2)
  if (!leadKinds.length) return `本次同步整理出 ${total} 条可导入内容。`

  const kindSentence = leadKinds
    .map((entry) => `${entry.label}${entry.count}项`)
    .join('，')

  return `本次同步共整理出 ${total} 条可导入资料，当前以 ${kindSentence} 为主。`
})

const sourceMeta = computed(() => [
  { label: '导入方式', value: sourceLabel.value },
  { label: '解析器', value: overview.value.parser || 'feishu-folder' },
  { label: '文件名', value: overview.value.fileName || '共享目录导入' },
  { label: '最近同步', value: formatTime(overview.value.lastSyncAt) },
])

const documentIntelHtml = computed(() => renderMarkdown(documentIntel.value))
const documentIntelStructure = computed(() => extractDocumentIntelStructure(documentIntel.value))
const documentIntelSummary = computed(() => documentIntelStructure.value.summary)
const documentIntelWorkflowRows = computed(() => documentIntelStructure.value.workflowRows)
const documentIntelWorkflowSteps = computed(() => documentIntelStructure.value.workflowSteps)
const documentIntelSopRows = computed(() => documentIntelStructure.value.sopRows)
const documentIntelFlowchart = computed(() => documentIntelStructure.value.flowchart)
const documentIntelSavedLabel = computed(() => (documentIntelSavedAt.value ? formatTime(documentIntelSavedAt.value) : ''))
const documentIntelSopSavedLabel = computed(() => (
  documentIntelSopImportedAt.value ? formatTime(documentIntelSopImportedAt.value) : ''
))
const documentIntelBadge = computed(() => {
  if (documentIntelLoading.value) return 'AI 分析中'
  if (documentIntelCacheLoading.value) return '读取留存'
  if (documentIntelStatus.value === 'partial') return '已保存半成品'
  if (documentIntelSavedAt.value) return '已留存'
  return 'AI 自动提取'
})

function normalizeCachedDocumentIntel(record, fallbackKey = '') {
  if (typeof record === 'string') {
    const content = record.trim()
    return content
      ? {
        key: fallbackKey,
        content,
        status: 'completed',
        updatedAt: '',
        createdAt: '',
        sop: [],
        flowchart: '',
      }
      : null
  }

  if (!record || typeof record !== 'object') return null
  const content = String(record.content || record.answer || '').trim()
  if (!content) return null

  return {
    key: record.key || fallbackKey,
    title: record.title || '',
    itemTitle: record.itemTitle || '',
    fileName: record.fileName || '',
    model: record.model || DOCUMENT_INTEL_MODEL,
    content,
    sop: Array.isArray(record.sop) ? record.sop : [],
    flowchart: record.flowchart || '',
    status: record.status || 'completed',
    createdAt: record.createdAt || '',
    updatedAt: record.updatedAt || '',
  }
}

function applyDocumentIntelRecord(record, targetKey) {
  const normalized = normalizeCachedDocumentIntel(record, targetKey)
  if (!normalized) return false

  documentIntel.value = normalized.content
  documentIntelGeneratedKey.value = targetKey || normalized.key
  documentIntelStatus.value = normalized.status || 'completed'
  documentIntelSavedAt.value = normalized.updatedAt || normalized.createdAt || ''
  documentIntelError.value = ''
  documentIntelCache.value = {
    ...documentIntelCache.value,
    [targetKey || normalized.key]: normalized,
  }
  if (selectedIntelKey.value === (targetKey || normalized.key) && documentIntelSopRows.value.length) {
    void importDocumentIntelSopToLibrary()
  }
  return true
}

function clearDocumentIntelTimeout() {
  if (documentIntelTimeoutTimer) {
    clearTimeout(documentIntelTimeoutTimer)
    documentIntelTimeoutTimer = null
  }
}

function stopDocumentIntel() {
  clearDocumentIntelTimeout()
  if (documentIntelAbortCtrl) {
    documentIntelAbortCtrl.abort()
    documentIntelAbortCtrl = null
  }
}

function buildDocumentIntelRecord(item, targetKey, status = 'completed') {
  const structure = extractDocumentIntelStructure(documentIntel.value)
  return {
    key: targetKey,
    title: overview.value.title || props.doc?.title || '飞书导入文档',
    itemTitle: item?.title || '',
    fileName: item?.fileName || '',
    model: DOCUMENT_INTEL_MODEL,
    content: documentIntel.value,
    sop: structure.sopRows,
    flowchart: structure.flowchart,
    status,
  }
}

function buildSopDraftFromDocumentIntel(item, targetKey) {
  const sopRows = documentIntelSopRows.value
  if (!sopRows.length) return null

  return {
    id: `doc-intel-${simpleHash(`${targetKey}-${item?.title || overview.value.title || 'sop'}`)}`,
    name: `${item?.title || overview.value.title || '飞书文档'} SOP`,
    status: 'draft',
    updated: '刚刚',
    area: 'operations',
    tag: '文档情报',
    summary: documentIntelSummary.value || '根据飞书留存内容自动生成的 SOP 草案。',
    sourceFiles: [displayStoredFileName(item?.fileName || overview.value.fileName || item?.title || '飞书留存附件')],
    analysisMode: 'document-intel',
    flowchart: documentIntelFlowchart.value || '',
    stepsList: sopRows.map((row, index) => ({
      n: Number.parseInt(row?.[0], 10) || index + 1,
      text: cleanText(row?.[1] || `步骤 ${index + 1}`),
      owner: '待分配',
      check: cleanText(row?.[2] || ''),
      risk: cleanText(row?.[3] || ''),
    })),
  }
}

async function importDocumentIntelSopToLibrary({ navigate = false } = {}) {
  const item = selectedItem.value
  const targetKey = selectedIntelKey.value
  const draft = buildSopDraftFromDocumentIntel(item, targetKey)
  if (!draft) return false

  const saved = upsertSopDraft(draft)
  documentIntelSopImportedAt.value = new Date().toISOString()
  if (navigate) {
    ws.setPage('sop-engine')
  }
  return Boolean(saved)
}

async function persistDocumentIntelRecord(item, targetKey, status = 'completed') {
  if (!targetKey || !documentIntel.value.trim()) return null

  const localRecord = {
    ...buildDocumentIntelRecord(item, targetKey, status),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  applyDocumentIntelRecord(localRecord, targetKey)

  const saved = await saveDocumentIntel(localRecord).catch(() => null)
  if (saved && selectedIntelKey.value === targetKey) {
    applyDocumentIntelRecord(saved, targetKey)
  }
  if (documentIntelSopRows.value.length && selectedIntelKey.value === targetKey) {
    await importDocumentIntelSopToLibrary()
  }
  return saved || localRecord
}

async function loadStoredDocumentIntel(targetKey) {
  if (!targetKey) return false
  documentIntelCacheLoading.value = true
  try {
    const stored = await loadDocumentIntel(targetKey)
    if (selectedIntelKey.value !== targetKey) return false
    return applyDocumentIntelRecord(stored, targetKey)
  } catch {
    return false
  } finally {
    if (selectedIntelKey.value === targetKey) {
      documentIntelCacheLoading.value = false
    }
  }
}

async function persistDocumentIntelMemory(item, answer) {
  if (!item || !answer?.trim()) return
  const title = item.title || '飞书导入文档'
  const promptSummary = [
    `请分析飞书留存文档：${title}`,
    item.fileName ? `文件名：${item.fileName}` : '',
    item.kindLabel ? `类型：${item.kindLabel}` : '',
    '记忆域：document-intel',
  ].filter(Boolean).join('\n')

  const existing = await loadAiMemory(DOCUMENT_INTEL_SCOPE).catch(() => [])
  const nextMessages = [
    ...existing,
    { role: 'user', content: promptSummary, createdAt: new Date().toISOString() },
    { role: 'assistant', content: answer, createdAt: new Date().toISOString() },
  ].slice(-40)
  await saveAiMemory(DOCUMENT_INTEL_SCOPE, nextMessages)
}

async function readDocumentIntelStream(res, targetKey) {
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      if (trimmed === 'data: [DONE]') return
      if (!trimmed.startsWith('data: ')) continue

      let json = null
      try {
        json = JSON.parse(trimmed.slice(6))
      } catch {
        continue
      }

      if (json.error) {
        throw new Error(json.error)
      }
      const chunk = normalizeAiTextChunk(json.text ?? json.content ?? '')
      if (!chunk || selectedIntelKey.value !== targetKey) continue
      documentIntel.value += chunk
    }
  }
}

async function generateDocumentIntel({ force = false } = {}) {
  const item = selectedItem.value
  const targetKey = selectedIntelKey.value
  if (!item || !targetKey || documentIntelLoading.value) return

  const cached = normalizeCachedDocumentIntel(documentIntelCache.value[targetKey], targetKey)
  if (!force && cached) {
    applyDocumentIntelRecord(cached, targetKey)
    return
  }

  const contentText = selectedDocumentText.value
  if (!contentText && !item.title) {
    documentIntel.value = ''
    documentIntelError.value = '当前条目缺少可分析的正文和标题，建议先重新同步。'
    documentIntelGeneratedKey.value = targetKey
    return
  }

  stopDocumentIntel()
  documentIntelAbortCtrl = new AbortController()
  documentIntelLoading.value = true
  documentIntelError.value = ''
  documentIntel.value = ''
  documentIntelGeneratedKey.value = targetKey
  documentIntelStatus.value = ''
  documentIntelSavedAt.value = ''
  let timedOut = false

  try {
    documentIntelTimeoutTimer = setTimeout(() => {
      timedOut = true
      if (documentIntelAbortCtrl) {
        documentIntelAbortCtrl.abort()
      }
      if (selectedIntelKey.value === targetKey && documentIntel.value.trim()) {
        documentIntelError.value = 'AI 生成耗时较长，已先保存当前生成内容。稍后可点击“重新生成 AI 情报”补全。'
        void persistDocumentIntelRecord(item, targetKey, 'partial')
      } else if (selectedIntelKey.value === targetKey) {
        documentIntelError.value = 'AI 生成超时，暂未拿到可保存内容。请稍后重新生成。'
      }
    }, DOCUMENT_INTEL_TIMEOUT_MS)

    const prompt = buildDocumentIntelPrompt(item, contentText)
    const res = await openAiExtractStream({
      prompt,
      model: DOCUMENT_INTEL_MODEL,
      files: item.rawFileUrl ? [{ name: item.fileName || item.title, url: item.rawFileUrl }] : [],
      context: {
        scene: 'operation',
        activePage: 'doc-editor',
        memoryScope: DOCUMENT_INTEL_SCOPE,
        mode: 'feishu-document-intel',
        docId: props.doc?.id || '',
        itemTitle: item.title,
      },
      signal: documentIntelAbortCtrl.signal,
    })

    await readDocumentIntelStream(res, targetKey)
    if (selectedIntelKey.value === targetKey && documentIntel.value.trim()) {
      await persistDocumentIntelRecord(item, targetKey, 'completed')
      await persistDocumentIntelMemory(item, documentIntel.value)
    }
  } catch (error) {
    if (error?.name !== 'AbortError') {
      documentIntelError.value = error?.message || 'AI 文档情报生成失败'
    } else if (timedOut && documentIntel.value.trim()) {
      documentIntelStatus.value = 'partial'
    }
  } finally {
    clearDocumentIntelTimeout()
    if (selectedIntelKey.value === targetKey) {
      documentIntelLoading.value = false
    }
    documentIntelAbortCtrl = null
  }
}

watch(
  selectedIntelKey,
  async (key) => {
    stopDocumentIntel()
    documentIntelLoading.value = false
    documentIntelError.value = ''
    documentIntelStatus.value = ''
    documentIntelSavedAt.value = ''
    documentIntelSopImportedAt.value = ''
    documentIntelCacheLoading.value = false
    documentIntel.value = ''
    documentIntelGeneratedKey.value = key
    if (documentIntelTimer) clearTimeout(documentIntelTimer)
    if (!key) return

    const localCached = normalizeCachedDocumentIntel(documentIntelCache.value[key], key)
    if (localCached) {
      applyDocumentIntelRecord(localCached, key)
      return
    }

    const loaded = await loadStoredDocumentIntel(key)
    if (selectedIntelKey.value !== key || loaded) return

    documentIntelTimer = setTimeout(() => {
      if (selectedIntelKey.value === key) {
        generateDocumentIntel()
      }
    }, 450)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (documentIntelTimer) clearTimeout(documentIntelTimer)
  clearDocumentIntelTimeout()
  stopDocumentIntel()
})
</script>

<template>
  <section class="feishu-folder-overview anim-fade-up">
    <header class="feishu-folder-overview__hero glass-card hover-lift card-accent-left card-gradient-overlay">
      <div class="feishu-folder-overview__hero-copy">
        <p class="feishu-folder-overview__eyebrow">Feishu Folder Digest</p>
        <h2 class="feishu-folder-overview__title">{{ overview.title }}</h2>
        <p class="feishu-folder-overview__intro">
          {{ overview.intro }}
        </p>
        <p class="feishu-folder-overview__digest">
          {{ digestText }}
        </p>

        <div class="feishu-folder-overview__chip-row">
          <span class="feishu-folder-overview__chip">总条目 {{ overview.summary.totalEntries }}</span>
          <span class="feishu-folder-overview__chip">可导入 {{ overview.summary.importableEntries }}</span>
          <span class="feishu-folder-overview__chip">已处理 {{ overview.summary.processedEntries }}</span>
          <span class="feishu-folder-overview__chip">{{ sourceLabel }}</span>
        </div>
      </div>

      <aside class="feishu-folder-overview__hero-side">
        <article class="feishu-folder-overview__hero-stat">
          <span>目录已整理</span>
          <strong>{{ overview.summary.importableEntries }}</strong>
          <p>按可导入资料视图重组，适合快速浏览和筛选。</p>
        </article>

        <div class="feishu-folder-overview__hero-meta">
          <div v-for="item in sourceMeta" :key="item.label" class="feishu-folder-overview__hero-meta-item">
            <span>{{ item.label }}</span>
            <strong>{{ item.value }}</strong>
          </div>
        </div>

        <div class="feishu-folder-overview__hero-actions">
          <button class="feishu-folder-overview__primary-btn" type="button" :disabled="syncing" @click="emit('sync')">
            {{ syncing ? '同步中...' : '重新同步' }}
          </button>
          <button class="feishu-folder-overview__ghost-btn" type="button" @click="emit('open-raw')">
            查看原始长文
          </button>
        </div>
      </aside>
    </header>

    <div class="feishu-folder-overview__dashboard">
      <section class="feishu-folder-overview__panel feishu-folder-overview__panel--catalog">
        <div class="feishu-folder-overview__panel-head">
          <div>
            <p>Catalog</p>
            <h3>目录清单</h3>
          </div>
          <span>{{ visibleItems.length }} / {{ overview.summary.importableEntries }}</span>
        </div>

        <div v-if="visibleItems.length" class="feishu-folder-overview__catalog-list">
          <article
            v-for="item in visibleItems"
            :key="item.key"
            class="feishu-folder-overview__catalog-item"
            :class="[
              `feishu-folder-overview__catalog-item--${item.tone}`,
              { 'feishu-folder-overview__catalog-item--active': selectedItem?.key === item.key },
            ]"
            role="button"
            tabindex="0"
            @click="selectedItemKey = item.key"
            @keydown.enter.prevent="selectedItemKey = item.key"
            @keydown.space.prevent="selectedItemKey = item.key"
          >
            <div class="feishu-folder-overview__catalog-index">{{ item.index }}</div>
            <div class="feishu-folder-overview__catalog-main">
              <div class="feishu-folder-overview__catalog-top">
                <div>
                  <h4>{{ item.title }}</h4>
                  <p>{{ item.summary || item.note || '来自飞书共享目录的导入条目，可直接查看本地留存内容。' }}</p>
                </div>
                <span class="feishu-folder-overview__catalog-kind">
                  <i>{{ item.kindGlyph }}</i>
                  {{ item.kindLabel }}
                </span>
              </div>

              <div class="feishu-folder-overview__catalog-foot">
                <span class="feishu-folder-overview__catalog-text">
                  {{ item.hasLocalContent ? '已生成本地留存，可直接在右侧查看。' : (item.error || '暂未留存本地内容。') }}
                </span>
                <a
                  v-if="isHttpUrl(item.href)"
                  :href="item.href"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="feishu-folder-overview__catalog-link"
                  @click.stop
                >
                  打开原链
                </a>
              </div>
            </div>
          </article>
        </div>

        <div v-else class="feishu-folder-overview__empty">
          当前目录已经同步，但没有识别出可展示的目录条目。
        </div>

        <p v-if="overview.summary.truncated || remainingItemCount > 0" class="feishu-folder-overview__footnote">
          <span v-if="overview.summary.truncated">
            当前只优先展示可导入条目中的前 {{ visibleItems.length }} 项。
          </span>
          <span v-if="remainingItemCount > 0">
            还有 {{ remainingItemCount }} 项已折叠，可切换到原始长文继续查看。
          </span>
        </p>
      </section>

      <aside class="feishu-folder-overview__panel feishu-folder-overview__panel--intel">
        <div class="feishu-folder-overview__panel-head">
          <div>
            <p>Import Intel</p>
            <h3>导入情报</h3>
          </div>
          <span>{{ documentIntelBadge }}</span>
        </div>

        <div class="feishu-folder-overview__intel-stack">
          <article v-if="selectedItem" class="feishu-folder-overview__intel-card feishu-folder-overview__ai-card">
            <div class="feishu-folder-overview__intel-title">
              <div>
                <span class="feishu-folder-overview__intel-label">AI Document Intel</span>
                <h4>AI 文档情报</h4>
              </div>
              <span>{{ DOCUMENT_INTEL_MODEL }} · {{ DOCUMENT_INTEL_SCOPE }}</span>
            </div>

            <p class="feishu-folder-overview__ai-intro">
              自动从当前留存内容中提取有用信息、待办、处理工作流、SOP 和 Mermaid 流程图，不再只截取原文片段。
            </p>

            <div class="feishu-folder-overview__ai-actions">
              <button
                type="button"
                class="feishu-folder-overview__primary-btn feishu-folder-overview__primary-btn--compact"
                :disabled="documentIntelLoading || documentIntelCacheLoading"
                @click="generateDocumentIntel({ force: true })"
              >
                {{ documentIntelLoading ? 'AI 生成中...' : (documentIntel ? '重新生成 AI 情报' : '生成 AI 情报') }}
              </button>
              <button
                v-if="documentIntelSopRows.length"
                type="button"
                class="feishu-folder-overview__ghost-btn feishu-folder-overview__primary-btn--compact"
                :disabled="documentIntelLoading || documentIntelCacheLoading"
                @click="importDocumentIntelSopToLibrary({ navigate: true })"
              >
                查看 SOP 引擎
              </button>
              <span v-if="documentIntelLoading" class="feishu-folder-overview__ai-pulse">正在读取文档并流程化，超时会自动保存半成品...</span>
              <span v-else-if="documentIntelCacheLoading" class="feishu-folder-overview__ai-pulse">正在读取已留存情报...</span>
            </div>

            <div
              v-if="documentIntel || documentIntelCacheLoading || documentIntelStatus"
              class="feishu-folder-overview__ai-cache-strip"
            >
              <span :class="{ 'is-partial': documentIntelStatus === 'partial' }">
                {{ documentIntelStatus === 'partial' ? '已保存半成品' : (documentIntelSavedAt ? '已保存到文档情报库' : '等待生成') }}
              </span>
              <span v-if="documentIntelSavedLabel">更新时间：{{ documentIntelSavedLabel }}</span>
              <span v-if="documentIntelSopSavedLabel">SOP 已同步：{{ documentIntelSopSavedLabel }}</span>
              <span v-if="documentIntel">刷新页面会直接读取这份留存，不会重复消耗模型。</span>
            </div>

            <div v-if="documentIntelError" class="feishu-folder-overview__detail-error">
              {{ documentIntelError }}
            </div>

            <div v-if="documentIntel" class="feishu-folder-overview__structured-intel">
              <article v-if="documentIntelSummary" class="feishu-folder-overview__intel-module feishu-folder-overview__intel-module--summary">
                <span>Key Judgement</span>
                <h5>关键判断</h5>
                <p>{{ documentIntelSummary }}</p>
              </article>

              <article
                v-if="documentIntelWorkflowRows.length || documentIntelWorkflowSteps.length"
                class="feishu-folder-overview__intel-module"
              >
                <span>Workflow</span>
                <h5>处理工作流</h5>
                <div v-if="documentIntelWorkflowRows.length" class="feishu-folder-overview__intel-table-wrap">
                  <table class="feishu-folder-overview__intel-table">
                    <thead>
                      <tr>
                        <th>步骤</th>
                        <th>输入/动作</th>
                        <th>产出</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(row, index) in documentIntelWorkflowRows" :key="`workflow-${index}`">
                        <td>{{ row[0] || `步骤 ${index + 1}` }}</td>
                        <td>{{ [row[1], row[2]].filter(Boolean).join(' / ') || '待补充' }}</td>
                        <td>{{ row[3] || row[2] || '待补充' }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <ol v-else class="feishu-folder-overview__workflow-list">
                  <li v-for="step in documentIntelWorkflowSteps" :key="step">{{ step }}</li>
                </ol>
              </article>

              <article v-if="documentIntelSopRows.length" class="feishu-folder-overview__intel-module">
                <span>SOP</span>
                <h5>SOP 快速处理表</h5>
                <div class="feishu-folder-overview__intel-table-wrap">
                  <table class="feishu-folder-overview__intel-table">
                    <thead>
                      <tr>
                        <th>步骤</th>
                        <th>操作</th>
                        <th>检查标准</th>
                        <th>风险处理</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(row, index) in documentIntelSopRows" :key="`sop-${index}`">
                        <td>{{ row[0] || `S${index + 1}` }}</td>
                        <td>{{ row[1] || '待补充' }}</td>
                        <td>{{ row[2] || '待补充' }}</td>
                        <td>{{ row[3] || '无' }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p class="feishu-folder-overview__detail-summary">这份 SOP 会自动同步到 SOP 引擎，可继续拆任务、补责任人和流程图。</p>
              </article>

              <article v-if="documentIntelFlowchart" class="feishu-folder-overview__intel-module">
                <span>Flowchart</span>
                <h5>流程图代码</h5>
                <pre class="feishu-folder-overview__flowchart-code"><code>{{ documentIntelFlowchart }}</code></pre>
              </article>

              <details v-if="documentIntelHtml" class="feishu-folder-overview__ai-raw">
                <summary>查看完整 AI 输出</summary>
                <div class="feishu-folder-overview__ai-output" v-html="documentIntelHtml" />
              </details>
            </div>

            <div v-else-if="!documentIntelError && !documentIntelCacheLoading" class="feishu-folder-overview__detail-empty">
              AI 会在选中目录项后自动分析；如果正文不足，会给出最小可行处理 SOP 并标明缺口。
            </div>
          </article>

          <article v-if="selectedItem" class="feishu-folder-overview__intel-card feishu-folder-overview__detail-card">
            <div class="feishu-folder-overview__intel-title">
              <div>
                <span class="feishu-folder-overview__intel-label">Local Snapshot</span>
                <h4 class="feishu-folder-overview__detail-title">本地留存快照</h4>
              </div>
              <span>{{ selectedItem.kindLabel }}</span>
            </div>

            <strong class="feishu-folder-overview__snapshot-title">{{ selectedItem.title }}</strong>

            <p class="feishu-folder-overview__detail-summary">
              {{ selectedItem.summary || '当前目录项没有额外摘要，建议查看原始长文或重新同步。' }}
            </p>

            <div class="feishu-folder-overview__detail-actions">
              <a
                v-if="selectedCanOpenOriginal"
                :href="selectedItem.href"
                target="_blank"
                rel="noopener noreferrer"
                class="feishu-folder-overview__download-link"
              >
                打开原链
              </a>
              <a
                v-if="selectedItem.fileViewUrl"
                :href="selectedItem.fileViewUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="feishu-folder-overview__download-link"
              >
                打开阅读子页
              </a>
              <a
                v-if="selectedItem.fileUrl"
                :href="selectedItem.fileUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="feishu-folder-overview__download-link"
              >
                {{ selectedDownloadLabel }}
              </a>
            </div>

            <div v-if="selectedItem.fileUrl" class="feishu-folder-overview__attachment-card">
              <div>
                <span>本地留存附件</span>
                <strong>{{ selectedAttachmentLabel }}</strong>
              </div>
              <a
                :href="selectedItem.fileViewUrl || selectedItem.fileUrl"
                target="_blank"
                rel="noopener noreferrer"
              >
                打开阅读器
              </a>
            </div>

            <p v-if="selectedItem.isSnapshotFile" class="feishu-folder-overview__detail-summary">
              当前条目留存的是本地快照，用于稳定阅读和 AI 提取；如果需要进入飞书真实页面，请优先使用“打开原链”。
            </p>

            <div v-if="selectedItem.error" class="feishu-folder-overview__detail-error">
              {{ selectedItem.error }}
            </div>

            <div v-else-if="selectedHighlights.length" class="feishu-folder-overview__detail-highlights">
              <span class="feishu-folder-overview__intel-label">内容快照</span>
              <ul>
                <li v-for="line in selectedHighlights" :key="line">{{ line }}</li>
              </ul>
            </div>

            <div v-else-if="selectedItem.contentText" class="feishu-folder-overview__detail-plain">
              {{ selectedItem.contentText }}
            </div>

            <div v-else class="feishu-folder-overview__detail-empty">
              这个目录项目前还没有完整本地留存内容，可以先保留当前目录概览，再按需重新同步。
            </div>

            <details v-if="selectedPreviewHtml" class="feishu-folder-overview__preview-toggle">
              <summary>展开原始留存片段</summary>
              <div class="feishu-folder-overview__detail-body" v-html="selectedPreviewHtml" />
            </details>
          </article>

          <article v-if="primaryItem" class="feishu-folder-overview__intel-card feishu-folder-overview__intel-card--lead">
            <span class="feishu-folder-overview__intel-label">优先关注</span>
            <strong>{{ primaryItem.title }}</strong>
            <p>{{ primaryItem.note || '这是当前目录中的首个可导入条目，适合作为快速切入点。' }}</p>
          </article>

          <article class="feishu-folder-overview__intel-card">
            <div class="feishu-folder-overview__intel-title">
              <h4>类型分布</h4>
              <span>{{ kindBreakdown.length }} 类</span>
            </div>
            <div class="feishu-folder-overview__intel-tags">
              <span
                v-for="entry in kindBreakdown"
                :key="entry.key"
                class="feishu-folder-overview__intel-tag"
                :class="`feishu-folder-overview__intel-tag--${entry.tone}`"
              >
                {{ entry.label }} {{ entry.count }}
              </span>
            </div>
          </article>

          <article v-if="visibleSections.length" class="feishu-folder-overview__intel-card">
            <div class="feishu-folder-overview__intel-title">
              <h4>内容提要</h4>
              <span>{{ visibleSections.length }} 段</span>
            </div>

            <div class="feishu-folder-overview__summary-list">
              <article v-for="section in visibleSections" :key="section.key" class="feishu-folder-overview__summary-card">
                <strong>{{ section.title }}</strong>
                <p>{{ section.excerpt }}</p>
                <div v-if="section.links.length" class="feishu-folder-overview__summary-links">
                  <a
                    v-for="link in section.links.filter((entry) => isHttpUrl(entry.href)).slice(0, 2)"
                    :key="`${section.key}-${link.href}`"
                    :href="link.href"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {{ link.title }}
                  </a>
                </div>
              </article>
            </div>
          </article>

          <article v-if="overview.fileUrl" class="feishu-folder-overview__intel-card">
            <div class="feishu-folder-overview__intel-title">
              <h4>导入附件</h4>
              <span>可直接访问</span>
            </div>
            <p>同步结果中包含附件或导出文件，阅读子页会优先展示整理后的留存视图。</p>
            <a
              :href="overview.fileViewUrl || overview.fileUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="feishu-folder-overview__download-link"
            >
              打开阅读子页 {{ displayStoredFileName(overview.fileName || '导入附件') }}
            </a>
          </article>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.feishu-folder-overview {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-height: 0;
  padding: 22px 24px 28px;
  overflow: auto;
  background:
    radial-gradient(circle at top left, rgba(18, 184, 134, 0.14), transparent 24%),
    radial-gradient(circle at bottom right, rgba(59, 130, 246, 0.12), transparent 26%),
    linear-gradient(180deg, #f6fbf8 0%, #f8fafc 100%);
}

.feishu-folder-overview__hero {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(300px, 0.75fr);
  gap: 18px;
  padding: 26px;
  border-radius: 28px;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.98), rgba(239, 251, 246, 0.96)),
    linear-gradient(135deg, rgba(18, 184, 134, 0.12), rgba(59, 130, 246, 0.08));
  border: 1px solid rgba(18, 184, 134, 0.16);
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.08);
}

.feishu-folder-overview__hero-copy,
.feishu-folder-overview__hero-side {
  min-width: 0;
}

.feishu-folder-overview__eyebrow {
  margin: 0 0 10px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: #0f9f6e;
}

.feishu-folder-overview__title {
  margin: 0;
  max-width: 12ch;
  font-size: clamp(30px, 4vw, 42px);
  line-height: 1.02;
  letter-spacing: -0.05em;
  color: #0f172a;
}

.feishu-folder-overview__intro {
  margin: 14px 0 0;
  max-width: 760px;
  font-size: 14px;
  line-height: 1.8;
  color: #475467;
}

.feishu-folder-overview__digest {
  margin: 14px 0 0;
  max-width: 700px;
  font-size: 13px;
  line-height: 1.75;
  color: #0d7a53;
}

.feishu-folder-overview__chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 18px;
}

.feishu-folder-overview__chip {
  display: inline-flex;
  align-items: center;
  min-height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  background: rgba(18, 184, 134, 0.08);
  border: 1px solid rgba(18, 184, 134, 0.14);
  color: #106c4b;
  font-size: 11px;
  font-weight: 700;
}

.feishu-folder-overview__hero-side {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.feishu-folder-overview__hero-stat,
.feishu-folder-overview__hero-meta,
.feishu-folder-overview__panel,
.feishu-folder-overview__intel-card {
  border-radius: 22px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(255, 255, 255, 0.88);
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.05);
}

.feishu-folder-overview__hero-stat {
  padding: 18px;
}

.feishu-folder-overview__hero-stat span,
.feishu-folder-overview__hero-meta-item span,
.feishu-folder-overview__panel-head p,
.feishu-folder-overview__intel-label,
.feishu-folder-overview__intel-title span {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #64748b;
}

.feishu-folder-overview__hero-stat strong {
  display: block;
  margin-top: 10px;
  font-size: 44px;
  line-height: 1;
  letter-spacing: -0.06em;
  color: #0f172a;
}

.feishu-folder-overview__hero-stat p {
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.7;
  color: #475467;
}

.feishu-folder-overview__hero-meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1px;
  padding: 1px;
  overflow: hidden;
  background: rgba(226, 232, 240, 0.8);
}

.feishu-folder-overview__hero-meta-item {
  padding: 14px 15px;
  background: rgba(255, 255, 255, 0.96);
}

.feishu-folder-overview__hero-meta-item strong {
  display: block;
  margin-top: 6px;
  font-size: 13px;
  line-height: 1.6;
  color: #0f172a;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.feishu-folder-overview__hero-actions {
  display: flex;
  gap: 10px;
}

.feishu-folder-overview__primary-btn,
.feishu-folder-overview__ghost-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 42px;
  padding: 0 16px;
  border-radius: 14px;
  border: 1px solid transparent;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.feishu-folder-overview__primary-btn {
  flex: 1;
  color: #fff;
  background: linear-gradient(135deg, #0f9f6e 0%, #2563eb 100%);
  box-shadow: 0 16px 30px rgba(37, 99, 235, 0.18);
}

.feishu-folder-overview__ghost-btn {
  color: #0f172a;
  background: rgba(248, 250, 252, 0.92);
  border-color: rgba(148, 163, 184, 0.24);
}

.feishu-folder-overview__primary-btn:hover:not(:disabled),
.feishu-folder-overview__ghost-btn:hover:not(:disabled) {
  transform: translateY(-1px);
}

.feishu-folder-overview__primary-btn:disabled {
  opacity: 0.68;
  cursor: not-allowed;
  transform: none;
}

.feishu-folder-overview__dashboard {
  display: grid;
  grid-template-columns: minmax(460px, 1.12fr) minmax(360px, 0.88fr);
  align-items: start;
  gap: 18px;
  min-height: 0;
}

.feishu-folder-overview__panel {
  padding: 18px;
}

.feishu-folder-overview__panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 16px;
}

.feishu-folder-overview__panel-head p {
  margin: 0 0 6px;
}

.feishu-folder-overview__panel-head h3 {
  margin: 0;
  font-size: 22px;
  line-height: 1.1;
  letter-spacing: -0.04em;
  color: #0f172a;
}

.feishu-folder-overview__panel-head > span {
  display: inline-flex;
  align-items: center;
  min-height: 30px;
  padding: 0 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.04);
  color: #475467;
  font-size: 11px;
  font-weight: 700;
}

.feishu-folder-overview__catalog-list,
.feishu-folder-overview__intel-stack,
.feishu-folder-overview__summary-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.feishu-folder-overview__catalog-item {
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr);
  gap: 14px;
  padding: 16px;
  border-radius: 20px;
  border: 1px solid rgba(226, 232, 240, 0.9);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(248, 250, 252, 0.94));
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.feishu-folder-overview__catalog-item:hover,
.feishu-folder-overview__catalog-item:focus-visible {
  transform: translateY(-1px);
  border-color: rgba(15, 159, 110, 0.2);
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.08);
  outline: none;
}

.feishu-folder-overview__catalog-item--active {
  border-color: rgba(15, 159, 110, 0.28);
  box-shadow: 0 18px 34px rgba(15, 159, 110, 0.12);
}

.feishu-folder-overview__catalog-item--emerald {
  box-shadow: inset 3px 0 0 #10b981;
}

.feishu-folder-overview__catalog-item--slate {
  box-shadow: inset 3px 0 0 #64748b;
}

.feishu-folder-overview__catalog-item--amber {
  box-shadow: inset 3px 0 0 #f59e0b;
}

.feishu-folder-overview__catalog-item--sky {
  box-shadow: inset 3px 0 0 #38bdf8;
}

.feishu-folder-overview__catalog-item--violet {
  box-shadow: inset 3px 0 0 #8b5cf6;
}

.feishu-folder-overview__catalog-item--rose {
  box-shadow: inset 3px 0 0 #f43f5e;
}

.feishu-folder-overview__catalog-item--teal {
  box-shadow: inset 3px 0 0 #14b8a6;
}

.feishu-folder-overview__catalog-index {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border-radius: 18px;
  background: linear-gradient(135deg, rgba(15, 159, 110, 0.12), rgba(37, 99, 235, 0.12));
  color: #0f172a;
  font-size: 15px;
  font-weight: 800;
}

.feishu-folder-overview__catalog-main {
  min-width: 0;
}

.feishu-folder-overview__catalog-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.feishu-folder-overview__catalog-top h4 {
  margin: 0;
  font-size: 16px;
  line-height: 1.45;
  color: #0f172a;
}

.feishu-folder-overview__catalog-top p {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.72;
  color: #475467;
}

.feishu-folder-overview__catalog-kind {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
  min-height: 30px;
  padding: 0 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.05);
  color: #334155;
  font-size: 11px;
  font-weight: 700;
}

.feishu-folder-overview__catalog-kind i {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: rgba(15, 159, 110, 0.12);
  color: #0d7a53;
  font-style: normal;
  font-size: 10px;
}

.feishu-folder-overview__catalog-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 14px;
}

.feishu-folder-overview__catalog-text {
  min-width: 0;
  font-size: 12px;
  line-height: 1.6;
  color: #64748b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.feishu-folder-overview__catalog-link,
.feishu-folder-overview__download-link,
.feishu-folder-overview__summary-links a {
  color: #0f9f6e;
  text-decoration: none;
  font-size: 12px;
  font-weight: 700;
}

.feishu-folder-overview__catalog-link:hover,
.feishu-folder-overview__download-link:hover,
.feishu-folder-overview__summary-links a:hover {
  text-decoration: underline;
}

.feishu-folder-overview__intel-card {
  padding: 16px;
}

.feishu-folder-overview__panel--intel {
  position: sticky;
  top: 16px;
  max-height: calc(100vh - 120px);
  overflow: auto;
}

.feishu-folder-overview__detail-card {
  overflow: hidden;
  background:
    radial-gradient(circle at 100% 0%, rgba(20, 184, 166, 0.12), transparent 28%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(247, 250, 252, 0.98));
}

.feishu-folder-overview__ai-card {
  overflow: hidden;
  background:
    radial-gradient(circle at 0% 0%, rgba(37, 99, 235, 0.13), transparent 30%),
    radial-gradient(circle at 100% 12%, rgba(16, 185, 129, 0.16), transparent 26%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(240, 253, 250, 0.88));
  border-color: rgba(20, 184, 166, 0.2);
}

.feishu-folder-overview__ai-intro {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.7;
  color: #475467;
}

.feishu-folder-overview__ai-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
}

.feishu-folder-overview__primary-btn--compact {
  flex: none;
  min-height: 36px;
  padding: 0 14px;
  border-radius: 12px;
  font-size: 12px;
}

.feishu-folder-overview__ai-pulse {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #0f766e;
  font-size: 12px;
  font-weight: 700;
}

.feishu-folder-overview__ai-pulse::before {
  content: "";
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: #10b981;
  box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.45);
  animation: feishu-intel-pulse 1.2s ease-out infinite;
}

.feishu-folder-overview__ai-cache-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}

.feishu-folder-overview__ai-cache-strip span {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  background: rgba(236, 253, 245, 0.92);
  border: 1px solid rgba(16, 185, 129, 0.14);
  color: #0f766e;
  font-size: 11px;
  font-weight: 700;
}

.feishu-folder-overview__ai-cache-strip span.is-partial {
  background: rgba(255, 251, 235, 0.96);
  border-color: rgba(245, 158, 11, 0.18);
  color: #b45309;
}

.feishu-folder-overview__structured-intel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 14px;
}

.feishu-folder-overview__intel-module {
  position: relative;
  padding: 15px;
  border-radius: 18px;
  border: 1px solid rgba(203, 213, 225, 0.72);
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.96), rgba(248, 250, 252, 0.92));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9);
}

.feishu-folder-overview__intel-module--summary {
  background:
    radial-gradient(circle at 100% 0%, rgba(37, 99, 235, 0.12), transparent 34%),
    linear-gradient(135deg, rgba(236, 253, 245, 0.98), rgba(255, 255, 255, 0.96));
  border-color: rgba(20, 184, 166, 0.22);
}

.feishu-folder-overview__intel-module > span {
  display: inline-flex;
  margin-bottom: 7px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #0f9f6e;
}

.feishu-folder-overview__intel-module h5 {
  margin: 0;
  font-size: 15px;
  line-height: 1.35;
  color: #0f172a;
}

.feishu-folder-overview__intel-module p {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.75;
  color: #334155;
}

.feishu-folder-overview__intel-table-wrap {
  max-width: 100%;
  margin-top: 11px;
  overflow: auto;
  border-radius: 14px;
  border: 1px solid rgba(226, 232, 240, 0.9);
  background: rgba(255, 255, 255, 0.88);
}

.feishu-folder-overview__intel-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  line-height: 1.6;
}

.feishu-folder-overview__intel-table th,
.feishu-folder-overview__intel-table td {
  padding: 10px 11px;
  text-align: left;
  vertical-align: top;
  border-bottom: 1px solid rgba(226, 232, 240, 0.86);
}

.feishu-folder-overview__intel-table th {
  background: rgba(15, 159, 110, 0.08);
  color: #0f766e;
  font-weight: 800;
  white-space: nowrap;
}

.feishu-folder-overview__intel-table tr:last-child td {
  border-bottom: none;
}

.feishu-folder-overview__workflow-list {
  margin: 10px 0 0;
  padding-left: 18px;
  color: #334155;
  font-size: 13px;
  line-height: 1.8;
}

.feishu-folder-overview__flowchart-code {
  margin: 11px 0 0;
  padding: 14px;
  max-height: 260px;
  overflow: auto;
  border-radius: 16px;
  background:
    linear-gradient(135deg, #0f172a, #132238);
  color: #d1fae5;
  font-family: "Cascadia Code", "JetBrains Mono", Consolas, monospace;
  font-size: 12px;
  line-height: 1.7;
}

.feishu-folder-overview__ai-raw {
  border-radius: 16px;
  border: 1px dashed rgba(148, 163, 184, 0.34);
  background: rgba(255, 255, 255, 0.76);
}

.feishu-folder-overview__ai-raw summary {
  padding: 12px 14px;
  cursor: pointer;
  color: #475467;
  font-size: 12px;
  font-weight: 800;
}

.feishu-folder-overview__ai-raw .feishu-folder-overview__ai-output {
  margin: 0 12px 12px;
}

.feishu-folder-overview__ai-output {
  margin-top: 14px;
  padding: 16px;
  max-height: 560px;
  overflow: auto;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid rgba(226, 232, 240, 0.86);
  color: #243042;
  font-size: 13px;
  line-height: 1.75;
}

.feishu-folder-overview__ai-output :deep(h1),
.feishu-folder-overview__ai-output :deep(h2),
.feishu-folder-overview__ai-output :deep(h3) {
  margin: 16px 0 8px;
  color: #0f172a;
  line-height: 1.25;
}

.feishu-folder-overview__ai-output :deep(h1:first-child),
.feishu-folder-overview__ai-output :deep(h2:first-child),
.feishu-folder-overview__ai-output :deep(h3:first-child) {
  margin-top: 0;
}

.feishu-folder-overview__ai-output :deep(h2) {
  font-size: 17px;
}

.feishu-folder-overview__ai-output :deep(h3) {
  font-size: 15px;
}

.feishu-folder-overview__ai-output :deep(p) {
  margin: 8px 0;
}

.feishu-folder-overview__ai-output :deep(ul),
.feishu-folder-overview__ai-output :deep(ol) {
  margin: 8px 0;
  padding-left: 20px;
}

.feishu-folder-overview__ai-output :deep(li) {
  margin: 5px 0;
}

.feishu-folder-overview__ai-output :deep(table) {
  width: 100%;
  margin: 12px 0;
  border-collapse: collapse;
  overflow: hidden;
  border-radius: 14px;
  font-size: 12px;
}

.feishu-folder-overview__ai-output :deep(th),
.feishu-folder-overview__ai-output :deep(td) {
  padding: 9px 10px;
  border: 1px solid rgba(203, 213, 225, 0.8);
  vertical-align: top;
}

.feishu-folder-overview__ai-output :deep(th) {
  background: rgba(15, 159, 110, 0.08);
  color: #0f766e;
  font-weight: 800;
}

.feishu-folder-overview__ai-output :deep(pre) {
  max-width: 100%;
  overflow: auto;
  margin: 12px 0;
  padding: 14px;
  border-radius: 16px;
  background: #0f172a;
  color: #d1fae5;
  font-size: 12px;
  line-height: 1.7;
}

.feishu-folder-overview__ai-output :deep(code) {
  font-family: "Cascadia Code", "JetBrains Mono", Consolas, monospace;
}

.feishu-folder-overview__detail-title {
  margin: 6px 0 0;
  font-size: 20px;
  line-height: 1.2;
  color: #0f172a;
}

.feishu-folder-overview__snapshot-title {
  display: block;
  margin-top: 8px;
  color: #0f172a;
  font-size: 15px;
  line-height: 1.45;
}

.feishu-folder-overview__detail-summary {
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.75;
  color: #475467;
}

.feishu-folder-overview__detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 12px;
}

.feishu-folder-overview__attachment-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 14px;
  padding: 14px;
  border-radius: 18px;
  background:
    linear-gradient(135deg, rgba(236, 253, 245, 0.96), rgba(239, 246, 255, 0.92));
  border: 1px solid rgba(20, 184, 166, 0.18);
}

.feishu-folder-overview__attachment-card span {
  display: block;
  margin-bottom: 4px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #0f766e;
}

.feishu-folder-overview__attachment-card strong {
  display: block;
  max-width: 260px;
  overflow: hidden;
  color: #0f172a;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.feishu-folder-overview__attachment-card a {
  flex: none;
  padding: 9px 12px;
  border-radius: 999px;
  color: #fff;
  background: #0f9f6e;
  font-size: 12px;
  font-weight: 800;
  text-decoration: none;
}

.feishu-folder-overview__detail-highlights {
  margin-top: 14px;
  padding: 16px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(226, 232, 240, 0.86);
}

.feishu-folder-overview__detail-highlights ul {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}

.feishu-folder-overview__detail-highlights li {
  position: relative;
  padding-left: 18px;
  font-size: 13px;
  line-height: 1.7;
  color: #334155;
}

.feishu-folder-overview__detail-highlights li::before {
  content: "";
  position: absolute;
  left: 0;
  top: 0.72em;
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: linear-gradient(135deg, #10b981, #2563eb);
}

.feishu-folder-overview__detail-error,
.feishu-folder-overview__detail-empty,
.feishu-folder-overview__detail-plain {
  margin-top: 14px;
  padding: 14px;
  border-radius: 16px;
  font-size: 13px;
  line-height: 1.8;
}

.feishu-folder-overview__detail-error {
  background: rgba(254, 242, 242, 0.96);
  border: 1px solid rgba(248, 113, 113, 0.18);
  color: #b42318;
}

.feishu-folder-overview__detail-empty {
  background: rgba(248, 250, 252, 0.96);
  border: 1px dashed rgba(148, 163, 184, 0.32);
  color: #64748b;
}

.feishu-folder-overview__detail-plain {
  background: rgba(248, 250, 252, 0.96);
  border: 1px solid rgba(226, 232, 240, 0.8);
  color: #334155;
  white-space: pre-wrap;
}

.feishu-folder-overview__detail-body {
  margin-top: 14px;
  padding: 16px 18px;
  max-height: 320px;
  overflow: auto;
  border-radius: 18px;
  border: 1px solid rgba(226, 232, 240, 0.86);
  background: rgba(255, 255, 255, 0.98);
}

.feishu-folder-overview__preview-toggle {
  margin-top: 14px;
  border-radius: 18px;
  background: rgba(248, 250, 252, 0.74);
  border: 1px solid rgba(226, 232, 240, 0.82);
}

.feishu-folder-overview__preview-toggle summary {
  padding: 13px 15px;
  color: #0f766e;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}

.feishu-folder-overview__preview-toggle .feishu-folder-overview__detail-body {
  margin: 0 12px 12px;
}

.feishu-folder-overview__detail-body :deep(h1),
.feishu-folder-overview__detail-body :deep(h2),
.feishu-folder-overview__detail-body :deep(h3) {
  color: #0f172a;
  line-height: 1.25;
}

.feishu-folder-overview__detail-body :deep(h1) {
  margin: 0 0 16px;
  font-size: 26px;
}

.feishu-folder-overview__detail-body :deep(h2) {
  margin: 18px 0 10px;
  font-size: 20px;
}

.feishu-folder-overview__detail-body :deep(h3) {
  margin: 14px 0 8px;
  font-size: 16px;
}

.feishu-folder-overview__detail-body :deep(p),
.feishu-folder-overview__detail-body :deep(li) {
  font-size: 13px;
  line-height: 1.8;
  color: #334155;
}

.feishu-folder-overview__detail-body :deep(ul),
.feishu-folder-overview__detail-body :deep(ol) {
  padding-left: 20px;
}

.feishu-folder-overview__detail-body :deep(img) {
  max-width: 100%;
  max-height: 220px;
  object-fit: contain;
  border-radius: 14px;
  margin: 10px 0;
}

.feishu-folder-overview__detail-body :deep(a) {
  color: #0f9f6e;
}

@keyframes feishu-intel-pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.45);
  }
  100% {
    box-shadow: 0 0 0 12px rgba(16, 185, 129, 0);
  }
}

.feishu-folder-overview__intel-card--lead {
  background: linear-gradient(135deg, rgba(15, 159, 110, 0.94), rgba(37, 99, 235, 0.94));
  color: #fff;
  border-color: transparent;
}

.feishu-folder-overview__intel-card--lead .feishu-folder-overview__intel-label,
.feishu-folder-overview__intel-card--lead p {
  color: rgba(255, 255, 255, 0.78);
}

.feishu-folder-overview__intel-card--lead strong {
  display: block;
  margin-top: 10px;
  font-size: 24px;
  line-height: 1.18;
}

.feishu-folder-overview__intel-card--lead p {
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.75;
}

.feishu-folder-overview__intel-title {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.feishu-folder-overview__intel-title h4 {
  margin: 0;
  font-size: 15px;
  color: #0f172a;
}

.feishu-folder-overview__intel-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.feishu-folder-overview__intel-tag {
  display: inline-flex;
  align-items: center;
  min-height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}

.feishu-folder-overview__intel-tag--emerald {
  background: rgba(16, 185, 129, 0.1);
  color: #047857;
}

.feishu-folder-overview__intel-tag--slate {
  background: rgba(100, 116, 139, 0.12);
  color: #334155;
}

.feishu-folder-overview__intel-tag--amber {
  background: rgba(245, 158, 11, 0.12);
  color: #b45309;
}

.feishu-folder-overview__intel-tag--sky {
  background: rgba(14, 165, 233, 0.12);
  color: #0369a1;
}

.feishu-folder-overview__intel-tag--violet {
  background: rgba(139, 92, 246, 0.12);
  color: #6d28d9;
}

.feishu-folder-overview__intel-tag--rose {
  background: rgba(244, 63, 94, 0.12);
  color: #be123c;
}

.feishu-folder-overview__intel-tag--teal {
  background: rgba(20, 184, 166, 0.12);
  color: #0f766e;
}

.feishu-folder-overview__intel-tag--neutral {
  background: rgba(15, 23, 42, 0.06);
  color: #334155;
}

.feishu-folder-overview__summary-card {
  padding: 14px;
  border-radius: 16px;
  background: rgba(248, 250, 252, 0.92);
  border: 1px solid rgba(226, 232, 240, 0.86);
}

.feishu-folder-overview__summary-card strong {
  display: block;
  font-size: 14px;
  color: #0f172a;
}

.feishu-folder-overview__summary-card p,
.feishu-folder-overview__intel-card p {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.72;
  color: #475467;
}

.feishu-folder-overview__summary-links {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 10px;
}

.feishu-folder-overview__download-link {
  display: inline-flex;
  margin-top: 12px;
}

.feishu-folder-overview__empty,
.feishu-folder-overview__footnote {
  font-size: 13px;
  line-height: 1.7;
  color: #64748b;
}

.feishu-folder-overview__empty {
  padding: 16px;
  border-radius: 18px;
  border: 1px dashed rgba(15, 159, 110, 0.24);
  background: rgba(255, 255, 255, 0.9);
}

.feishu-folder-overview__footnote {
  margin: 14px 0 0;
}

@media (max-width: 1280px) {
  .feishu-folder-overview__hero,
  .feishu-folder-overview__dashboard {
    grid-template-columns: 1fr;
  }

  .feishu-folder-overview__panel--intel {
    position: static;
    max-height: none;
  }
}

@media (max-width: 860px) {
  .feishu-folder-overview {
    padding: 16px;
  }

  .feishu-folder-overview__hero {
    padding: 20px;
  }

  .feishu-folder-overview__hero-meta {
    grid-template-columns: 1fr;
  }

  .feishu-folder-overview__hero-actions,
  .feishu-folder-overview__catalog-top,
  .feishu-folder-overview__catalog-foot {
    flex-direction: column;
    align-items: flex-start;
  }

  .feishu-folder-overview__catalog-item {
    grid-template-columns: 1fr;
  }

  .feishu-folder-overview__attachment-card {
    align-items: flex-start;
    flex-direction: column;
  }

  .feishu-folder-overview__catalog-index {
    width: 44px;
    height: 44px;
    border-radius: 14px;
  }
}
</style>
