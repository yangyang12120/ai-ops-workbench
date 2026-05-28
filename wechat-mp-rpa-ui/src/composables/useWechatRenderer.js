/**
 * useWechatRenderer.js
 * Markdown -> 微信公众号 inline-HTML 渲染器
 *
 * 1:1 复刻 Min Li / wechat-publish-template skill (橙黑赛博朋克)
 * 色板锁死:#FF5722 主橙 / #0A0A0A 深黑 / #F5F5F5 浅灰 / #1A1A1A 文字
 * 输出全 inline style,无 class / script / 伪元素 / transform
 */

import { marked } from 'marked'

export const BLOCK_TYPES = [
  'cover', 'meta', 'intro', 'numbered-heading', 'paragraph',
  'callout-key', 'code', 'quote', 'steps', 'figure',
  'checklist', 'summary', 'cta-follow',
]

export const BLOCK_LABELS = {
  cover: '封面',
  meta: '作者信息',
  intro: '导语',
  'numbered-heading': '编号大标题',
  paragraph: '正文段落',
  'callout-key': '重点结论',
  code: '代码块',
  quote: '引用',
  steps: '操作步骤',
  figure: '配图',
  checklist: '清单',
  summary: '总结',
  'cta-follow': '关注 CTA',
}

function escapeHtml(s = '') {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** 把 marked 行内 token 序列渲染成 inline HTML(只支持 strong / em / codespan / link / br) */
function renderInline(tokens = []) {
  if (!Array.isArray(tokens)) return escapeHtml(tokens || '')
  return tokens.map((t) => {
    switch (t.type) {
      case 'text':
        return escapeHtml(t.text)
      case 'strong':
        return `<strong style="color:#ff5722;">${renderInline(t.tokens || [])}</strong>`
      case 'em':
        return `<em style="font-style:italic;">${renderInline(t.tokens || [])}</em>`
      case 'codespan':
        return `<code style="background:#0a0a0a;color:#ff5722;padding:1px 6px;font-family:'SF Mono',Menlo,Consolas,monospace;font-size:13px;">${escapeHtml(t.text)}</code>`
      case 'link':
        return `<a href="${escapeHtml(t.href)}" style="color:#ff5722;text-decoration:underline;">${renderInline(t.tokens || [])}</a>`
      case 'br':
        return '<br>'
      case 'del':
        return `<del>${renderInline(t.tokens || [])}</del>`
      default:
        return t.raw ? escapeHtml(t.raw) : ''
    }
  }).join('')
}

const SUMMARY_TITLE_RE = /^(总结|最后|写在最后|结语)$/
const CTA_TITLE_RE = /关注|公众号|follow/i
const CALLOUT_PREFIX_RE = /^(结论|重点|核心|一句话|关键)[:：]/

const codeLineColors = ['#ff8a65', '#ffd166', '#9ae66e', '#e6e6e6']

/** 12 + 1 渲染器,每个吃归一化的 data,返回 inline HTML 字符串 */
export const renderers = {
  cover({ title = '', subtitle = '', tagline = '' }) {
    return `<section data-block="cover" style="background:#0a0a0a;padding:48px 24px 36px;color:#fff;position:relative;">
  <section style="display:inline-block;background:#ff5722;color:#fff;font-size:11px;font-weight:bold;letter-spacing:2px;padding:4px 10px;margin-bottom:18px;">TECH · NOTES</section>
  <h1 style="margin:0 0 8px;font-size:34px;font-weight:900;line-height:1.15;color:#fff;letter-spacing:1px;">
    ${escapeHtml(title)}${subtitle ? `<br><span style="color:#ff5722;">${escapeHtml(subtitle)}</span>` : ''}
  </h1>${tagline ? `
  <section style="margin-top:18px;display:inline-block;background:#1a1a1a;border-left:4px solid #ff5722;padding:8px 14px;color:#f5f5f5;font-size:14px;">${escapeHtml(tagline)}</section>` : ''}
</section>`
  },

  meta({ author = '', category = '', readTime = '' }) {
    const parts = []
    if (author) parts.push(`<span style="color:#0a0a0a;font-weight:bold;">${escapeHtml(author)}</span>`)
    if (category) parts.push(`<span>${escapeHtml(category)}</span>`)
    if (readTime) parts.push(`<span>${escapeHtml(readTime)}</span>`)
    const sep = '<span style="color:#ccc;margin:0 10px;">/</span>'
    return `<section data-block="meta" style="background:#fff;padding:14px 24px;border-bottom:2px solid #ff5722;font-size:13px;color:#555;">${parts.join(sep)}</section>`
  },

  intro({ text = '', tokens = null }) {
    const inner = tokens ? renderInline(tokens) : escapeHtml(text)
    return `<section data-block="intro" style="padding:28px 24px 8px;">
  <section style="display:inline-block;background:#0a0a0a;color:#ff5722;font-weight:bold;font-size:13px;letter-spacing:2px;padding:6px 14px;margin-bottom:12px;">◎ 导 语</section>
  <p style="margin:0;font-size:15px;line-height:1.85;color:#333;">${inner}</p>
</section>`
  },

  'numbered-heading'({ num = 1, title = '' }) {
    const numStr = String(num).padStart(2, '0')
    return `<section data-block="numbered-heading" style="margin:36px 24px 16px;">
  <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
    <tr>
      <td style="background:#ff5722;color:#fff;font-size:32px;font-weight:900;padding:4px 16px;letter-spacing:2px;font-family:'Helvetica Neue',Arial,sans-serif;">${numStr}</td>
      <td style="padding-left:14px;font-size:22px;font-weight:bold;color:#0a0a0a;white-space:nowrap;">
        <span style="color:#ff5722;">/</span> ${escapeHtml(title)}
      </td>
    </tr>
  </table>
  <section style="height:2px;background:#0a0a0a;margin-top:10px;width:100%;"></section>
</section>`
  },

  paragraph({ text = '', tokens = null }) {
    const inner = tokens ? renderInline(tokens) : escapeHtml(text)
    return `<section data-block="paragraph" style="padding:0 24px;">
  <p style="margin:0 0 16px;font-size:15px;line-height:1.85;color:#333;">${inner}</p>
</section>`
  },

  'callout-key'({ text = '', tokens = null }) {
    const inner = tokens ? renderInline(tokens) : escapeHtml(text)
    return `<section data-block="callout-key" style="margin:18px 24px;">
  <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;">
    <tr>
      <td style="background:#0a0a0a;color:#ff5722;font-weight:bold;font-size:13px;padding:10px 14px;white-space:nowrap;letter-spacing:1px;vertical-align:top;">⚡ 重点结论</td>
      <td style="background:#fff;border:1px solid #0a0a0a;border-left:none;padding:12px 16px;font-size:14px;line-height:1.8;color:#1a1a1a;">${inner}</td>
    </tr>
  </table>
</section>`
  },

  code({ text = '' }) {
    const lines = String(text).split(/\r?\n/)
    const rendered = lines.map((line, idx) => {
      const num = String(idx + 1).padStart(2, '0')
      const color = codeLineColors[idx % codeLineColors.length]
      return `    <p style="margin:0;"><span style="color:#666;display:inline-block;width:24px;">${num}</span><span style="color:${color};">${escapeHtml(line)}</span></p>`
    }).join('\n')
    return `<section data-block="code" style="margin:18px 24px;">
  <section style="display:inline-block;background:#0a0a0a;color:#ff5722;font-weight:bold;font-size:13px;padding:6px 12px;letter-spacing:1px;margin-bottom:-1px;">&lt;/&gt; 代码块</section>
  <section style="background:#0f0f10;border:1px solid #ff5722;padding:18px 16px;font-family:'SF Mono',Menlo,Consolas,monospace;font-size:13px;line-height:1.7;color:#e6e6e6;overflow-x:auto;">
${rendered}
  </section>
</section>`
  },

  quote({ text = '', source = '' }) {
    return `<section data-block="quote" style="margin:24px 24px;">
  <section style="display:inline-block;background:#0a0a0a;color:#ff5722;font-weight:bold;font-size:13px;padding:6px 12px;letter-spacing:1px;margin-bottom:-1px;">❝ 引用块</section>
  <section style="background:#fff;border:1px solid #0a0a0a;padding:20px 24px 16px;position:relative;">
    <section style="font-size:38px;color:#ff5722;font-family:Georgia,serif;line-height:1;margin-bottom:6px;">"</section>
    <p style="margin:0 0 6px;font-size:15px;line-height:1.85;color:#1a1a1a;font-style:italic;">${escapeHtml(text)}</p>${source ? `
    <p style="margin:0;text-align:right;font-size:13px;color:#888;">—— ${escapeHtml(source)}</p>` : ''}
  </section>
</section>`
  },

  steps({ items = [] }) {
    const padded = items.slice(0, 3)
    while (padded.length < 3) padded.push({ title: '', desc: '' })
    const cells = padded.map((it, idx) => {
      const empty = !it.title && !it.desc
      return `      <td style="width:33%;background:${empty ? 'transparent' : '#fff'};${empty ? '' : 'border:1px solid #0a0a0a;'}padding:14px 12px;vertical-align:top;">${empty ? '' : `
        <section style="display:inline-block;width:24px;height:24px;background:#ff5722;color:#fff;font-weight:bold;text-align:center;line-height:24px;border-radius:50%;font-size:13px;margin-bottom:8px;">${idx + 1}</section>
        <p style="margin:0 0 6px;font-size:14px;font-weight:bold;color:#0a0a0a;">${escapeHtml(it.title || '')}</p>
        <p style="margin:0;font-size:12px;color:#666;line-height:1.7;">${escapeHtml(it.desc || '')}</p>
      `}</td>`
    }).join('\n      <td style="width:8px;"></td>\n')
    return `<section data-block="steps" style="margin:24px 24px;">
  <section style="display:inline-block;background:#0a0a0a;color:#ff5722;font-weight:bold;font-size:13px;padding:6px 12px;letter-spacing:1px;margin-bottom:8px;">▶ 操作步骤</section>
  <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;">
    <tr>
${cells}
    </tr>
  </table>
</section>`
  },

  figure({ alt = '' }) {
    return `<section data-block="figure" style="margin:24px 24px;">
  <section style="display:inline-block;background:#0a0a0a;color:#ff5722;font-weight:bold;font-size:13px;padding:6px 12px;letter-spacing:1px;margin-bottom:8px;">▦ 配图区域</section>
  <section style="border:2px solid #0a0a0a;padding:0;position:relative;background:#1a1a1a;">
    <img src="REPLACE_IN_WECHAT_EDITOR" alt="${escapeHtml(alt || '在公众号编辑器里替换成上传后的图片 URL')}" style="display:block;width:100%;height:auto;"/>
    <p style="margin:0;padding:10px 14px;background:#0a0a0a;color:#888;font-size:12px;text-align:center;">图注:${escapeHtml(alt || '一句话讲清楚这张图说什么')}</p>
  </section>
</section>`
  },

  checklist({ items = [] }) {
    const safe = items.length ? items : ['']
    const rows = []
    for (let i = 0; i < safe.length; i += 2) {
      const left = safe[i] || ''
      const right = safe[i + 1] || ''
      rows.push(`      <tr>
        <td style="width:50%;padding:6px 0;font-size:14px;color:#1a1a1a;vertical-align:top;"><span style="color:#ff5722;font-weight:bold;">✔</span>&nbsp;&nbsp;${escapeHtml(left)}</td>
        <td style="width:50%;padding:6px 0;font-size:14px;color:#1a1a1a;vertical-align:top;">${right ? `<span style="color:#ff5722;font-weight:bold;">✔</span>&nbsp;&nbsp;${escapeHtml(right)}` : ''}</td>
      </tr>`)
    }
    return `<section data-block="checklist" style="margin:18px 24px;">
  <section style="background:#fff;border:1px solid #0a0a0a;padding:18px 20px;">
    <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;">
${rows.join('\n')}
    </table>
  </section>
</section>`
  },

  summary({ text = '', tokens = null }) {
    const inner = tokens ? renderInline(tokens) : escapeHtml(text)
    return `<section data-block="summary" style="margin:24px 24px;">
  <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;">
    <tr>
      <td style="background:#0a0a0a;color:#ff5722;font-weight:bold;font-size:13px;padding:10px 14px;white-space:nowrap;letter-spacing:1px;vertical-align:top;">★ 总 结</td>
      <td style="background:#fff;border:1px solid #0a0a0a;border-left:none;padding:12px 16px;font-size:14px;line-height:1.8;color:#1a1a1a;">${inner}</td>
    </tr>
  </table>
</section>`
  },

  'cta-follow'({ tagline = '持续分享技术与创作 >>>' } = {}) {
    return `<section data-block="cta-follow" style="margin:32px 0 0;background:#0a0a0a;padding:24px;">
  <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;">
    <tr>
      <td style="vertical-align:middle;">
        <section style="display:inline-block;background:#ff5722;color:#fff;font-size:20px;font-weight:900;padding:8px 18px;letter-spacing:2px;margin-bottom:8px;">★ 关注我</section>
        <p style="margin:6px 0 0;color:#fff;font-size:14px;">${escapeHtml(tagline)}</p>
      </td>
      <td style="vertical-align:middle;text-align:right;width:90px;">
        <section style="display:inline-block;width:80px;height:80px;background:#fff;color:#0a0a0a;font-size:10px;text-align:center;line-height:80px;">QR 占位</section>
      </td>
    </tr>
  </table>
</section>`
  },
}

/** 把第一行段落里出现的 strong 拿来当 cover 副标题(原 skill 的 H1 把第二段标红就是这意思) */
function splitTitleSubtitle(headingTokens = []) {
  const strong = headingTokens.find((t) => t.type === 'strong')
  if (!strong) return { title: headingTokens.map((t) => t.text || t.raw || '').join(''), subtitle: '' }
  const before = []
  let captured = false
  for (const t of headingTokens) {
    if (t === strong) { captured = true; continue }
    if (!captured) before.push(t.text || t.raw || '')
  }
  return {
    title: before.join('').trim(),
    subtitle: (strong.text || '').trim(),
  }
}

/** 取 ordered list item 的"标题/描述"切分:第一个句号 / 冒号前是标题,后是描述 */
function splitStepItem(text = '') {
  const m = text.match(/^([^,。:：]+)[,。:：]\s*(.+)$/s)
  if (m) return { title: m[1].trim(), desc: m[2].trim() }
  return { title: text.trim(), desc: '' }
}

/**
 * detectBlocks(markdown) -> blocks[]
 * 每个 block: { id, type, auto, label, data, raw, unrecognized }
 * - type: 当前选中的渲染类型(可被用户改)
 * - auto: 启发式识别出的类型
 * - unrecognized: true 表示没匹配任何规则,默认走 paragraph 兜底,UI 应高亮
 */
export function detectBlocks(markdown = '') {
  const tokens = marked.lexer(String(markdown || ''))
  const blocks = []
  let h2Counter = 0
  let coverFound = false
  let introCandidate = false
  let ctaSeen = false
  let uid = 0
  const nextId = () => `blk-${++uid}`

  const totalH2 = tokens.filter((t) => t.type === 'heading' && t.depth === 2).length
  let h2Seen = 0

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (t.type === 'space') continue

    if (t.type === 'heading' && t.depth === 1 && !coverFound) {
      coverFound = true
      introCandidate = true
      const { title, subtitle } = splitTitleSubtitle(t.tokens || [])
      const fallbackTitle = title || (t.text || '').trim()
      blocks.push({ id: nextId(), type: 'cover', auto: 'cover', label: BLOCK_LABELS.cover, data: { title: fallbackTitle, subtitle }, raw: t.raw })
      continue
    }

    if (t.type === 'heading' && t.depth === 2) {
      h2Seen++
      const text = (t.text || '').trim()
      const isLastH2 = h2Seen === totalH2
      if (isLastH2 && SUMMARY_TITLE_RE.test(text)) {
        // 收集到下个 heading 之前的所有段落作为 summary 内容
        const collected = []
        for (let j = i + 1; j < tokens.length; j++) {
          const n = tokens[j]
          if (n.type === 'heading') break
          if (n.type === 'paragraph') collected.push(n.tokens || [])
        }
        const flat = collected.flat()
        blocks.push({ id: nextId(), type: 'summary', auto: 'summary', label: BLOCK_LABELS.summary, data: { tokens: flat }, raw: t.raw })
        // 跳过已纳入 summary 的段落
        while (i + 1 < tokens.length && tokens[i + 1].type !== 'heading') i++
        continue
      }
      if (isLastH2 && CTA_TITLE_RE.test(text)) {
        ctaSeen = true
        blocks.push({ id: nextId(), type: 'cta-follow', auto: 'cta-follow', label: BLOCK_LABELS['cta-follow'], data: {}, raw: t.raw })
        while (i + 1 < tokens.length && tokens[i + 1].type !== 'heading') i++
        continue
      }
      h2Counter++
      blocks.push({ id: nextId(), type: 'numbered-heading', auto: 'numbered-heading', label: BLOCK_LABELS['numbered-heading'], data: { num: h2Counter, title: text }, raw: t.raw })
      continue
    }

    if (t.type === 'paragraph') {
      const text = (t.text || '').trim()
      // 整段是单图 -> figure
      if (t.tokens && t.tokens.length === 1 && t.tokens[0].type === 'image') {
        const img = t.tokens[0]
        blocks.push({ id: nextId(), type: 'figure', auto: 'figure', label: BLOCK_LABELS.figure, data: { alt: img.text || '' }, raw: t.raw })
        introCandidate = false
        continue
      }
      if (introCandidate && text.length <= 200) {
        blocks.push({ id: nextId(), type: 'intro', auto: 'intro', label: BLOCK_LABELS.intro, data: { tokens: t.tokens || [] }, raw: t.raw })
        introCandidate = false
        continue
      }
      introCandidate = false
      if (CALLOUT_PREFIX_RE.test(text)) {
        blocks.push({ id: nextId(), type: 'callout-key', auto: 'callout-key', label: BLOCK_LABELS['callout-key'], data: { tokens: t.tokens || [] }, raw: t.raw })
        continue
      }
      blocks.push({ id: nextId(), type: 'paragraph', auto: 'paragraph', label: BLOCK_LABELS.paragraph, data: { tokens: t.tokens || [] }, raw: t.raw })
      continue
    }

    if (t.type === 'blockquote') {
      blocks.push({ id: nextId(), type: 'quote', auto: 'quote', label: BLOCK_LABELS.quote, data: { text: (t.text || '').trim() }, raw: t.raw })
      continue
    }

    if (t.type === 'code') {
      blocks.push({ id: nextId(), type: 'code', auto: 'code', label: BLOCK_LABELS.code, data: { text: t.text || '' }, raw: t.raw })
      continue
    }

    if (t.type === 'list') {
      const isTask = t.items && t.items.every((it) => it.task !== undefined)
      if (isTask) {
        blocks.push({
          id: nextId(),
          type: 'checklist',
          auto: 'checklist',
          label: BLOCK_LABELS.checklist,
          data: { items: t.items.map((it) => (it.text || '').replace(/^\[[ xX]\]\s*/, '')) },
          raw: t.raw,
        })
        continue
      }
      if (t.ordered && t.items && t.items.length <= 3) {
        blocks.push({
          id: nextId(),
          type: 'steps',
          auto: 'steps',
          label: BLOCK_LABELS.steps,
          data: { items: t.items.map((it) => splitStepItem(it.text || '')) },
          raw: t.raw,
        })
        continue
      }
      // 普通无序 / 长有序列表 -> 当 paragraph 兜底,但标记未识别
      const flatText = t.items.map((it) => `· ${it.text}`).join('\n')
      blocks.push({
        id: nextId(),
        type: 'paragraph',
        auto: 'paragraph',
        label: BLOCK_LABELS.paragraph,
        data: { text: flatText },
        raw: t.raw,
        unrecognized: true,
      })
      continue
    }

    if (t.type === 'hr') continue

    // 其他 token(table / html 等)默认 paragraph 兜底 + 未识别
    blocks.push({
      id: nextId(),
      type: 'paragraph',
      auto: 'paragraph',
      label: BLOCK_LABELS.paragraph,
      data: { text: (t.raw || '').trim() },
      raw: t.raw,
      unrecognized: true,
    })
  }

  // 自动追加 cta-follow(若用户在文末没明示)
  if (!ctaSeen && blocks.length > 0) {
    blocks.push({
      id: nextId(),
      type: 'cta-follow',
      auto: 'cta-follow',
      label: BLOCK_LABELS['cta-follow'],
      data: {},
      raw: '',
      autoAppended: true,
    })
  }

  return blocks
}

/** 把 blocks 按类型 + data 串成最终 HTML */
export function renderBlocks(blocks = []) {
  const inner = blocks.map((b) => {
    const fn = renderers[b.type] || renderers.paragraph
    return fn(b.data || {})
  }).join('\n')
  return `<section style="max-width:677px;margin:0 auto;background:#f5f5f5;padding:0;color:#1a1a1a;font-size:16px;line-height:1.75;font-family:-apple-system,'PingFang SC','Helvetica Neue',sans-serif;">
${inner}
<section style="height:24px;background:#0a0a0a;"></section>
</section>`
}

/** 一站式:markdown -> { blocks, html } */
export function renderWechat(markdown = '') {
  const blocks = detectBlocks(markdown)
  return { blocks, html: renderBlocks(blocks) }
}
