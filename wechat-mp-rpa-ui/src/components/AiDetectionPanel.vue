<script setup>
import { computed } from 'vue'

const props = defineProps({
  title: { type: String, default: '' },
  digest: { type: String, default: '' },
  content: { type: String, default: '' },
})

const sourceText = computed(() => [props.title, props.digest, props.content].filter(Boolean).join('\n\n').trim())

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value))
}

function countMatches(text, patterns) {
  return patterns.reduce((sum, pattern) => sum + (text.match(pattern) || []).length, 0)
}

const report = computed(() => {
  const text = sourceText.value
  const normalized = text.replace(/\s+/g, '')
  const sentences = text.split(/[。！？!?；;\n]+/).map((item) => item.trim()).filter(Boolean)
  const chars = normalized.length
  if (!chars) {
    return {
      score: 0,
      level: '待检测',
      tone: 'idle',
      metrics: [
        { label: '文本长度', value: '0 字', hint: '输入正文后自动检测' },
        { label: '模板化', value: '0%', hint: '未检测' },
        { label: '可读性', value: '0%', hint: '未检测' },
      ],
      suggestions: ['先生成或粘贴正文，再查看 AI 痕迹率。'],
    }
  }

  const aiPhrases = countMatches(text, [
    /综上所述/g,
    /值得注意的是/g,
    /总的来说/g,
    /在当今/g,
    /随着.+发展/g,
    /不仅.+而且/g,
    /首先|其次|最后/g,
    /本文将/g,
  ])
  const punctuationDensity = countMatches(text, /[，。；：、]/g) / Math.max(chars, 1)
  const avgSentence = sentences.length ? chars / sentences.length : chars
  const repeatedStarts = sentences.reduce((map, sentence) => {
    const key = sentence.slice(0, 2)
    if (key) map[key] = (map[key] || 0) + 1
    return map
  }, {})
  const repeatScore = Object.values(repeatedStarts).filter((count) => count > 1).length * 8
  const templateScore = clamp(aiPhrases * 10 + repeatScore + (avgSentence > 42 ? 12 : 0) + (punctuationDensity > 0.18 ? 8 : 0))
  const humanSignals = countMatches(text, [/我认为/g, /具体来看/g, /现场/g, /案例/g, /数据/g, /引用/g, /今天/g])
  const readability = clamp(100 - Math.abs(avgSentence - 26) * 1.8 - (punctuationDensity > 0.22 ? 10 : 0) + humanSignals * 2)
  const score = clamp(Math.round(templateScore * 0.72 + (100 - readability) * 0.28))
  const level = score >= 70 ? '高风险' : score >= 40 ? '中风险' : '低风险'
  const tone = score >= 70 ? 'high' : score >= 40 ? 'mid' : 'low'

  const suggestions = []
  if (aiPhrases) suggestions.push('减少“综上所述、值得注意的是、首先其次最后”等模板句。')
  if (avgSentence > 42) suggestions.push('把长句拆成 20-30 字的小句，增加口语停顿。')
  if (repeatScore) suggestions.push('调整段落开头，避免多段使用相同句式。')
  if (humanSignals < 2) suggestions.push('加入具体案例、数据或个人判断，让内容更像真实运营稿。')
  if (!suggestions.length) suggestions.push('当前文本自然度较好，可重点检查事实和标题吸引力。')

  return {
    score,
    level,
    tone,
    metrics: [
      { label: '文本长度', value: `${chars} 字`, hint: chars < 300 ? '偏短，检测仅作参考' : '可进入发布前检查' },
      { label: '模板化', value: `${templateScore}%`, hint: aiPhrases ? `发现 ${aiPhrases} 处常见模板表达` : '模板表达较少' },
      { label: '可读性', value: `${Math.round(readability)}%`, hint: `平均句长约 ${Math.round(avgSentence)} 字` },
    ],
    suggestions,
  }
})
</script>

<template>
  <section class="ai-detect">
    <div class="ai-detect__head">
      <div>
        <p class="kicker">AI Trace</p>
        <h2 class="section-title text-base">AI 检测率</h2>
        <p class="ai-detect__copy">轻量启发式检测，参考开源 AI 文本检测思路，适合发布前自查。</p>
      </div>
      <div class="ai-detect__score" :class="`is-${report.tone}`">
        <strong>{{ report.score }}%</strong>
        <span>{{ report.level }}</span>
      </div>
    </div>

    <div class="ai-detect__bar">
      <span :style="{ width: report.score + '%' }" :class="`is-${report.tone}`" />
    </div>

    <div class="ai-detect__metrics">
      <article v-for="metric in report.metrics" :key="metric.label">
        <span>{{ metric.label }}</span>
        <strong>{{ metric.value }}</strong>
        <em>{{ metric.hint }}</em>
      </article>
    </div>

    <div class="ai-detect__suggestions">
      <strong>优化建议</strong>
      <p v-for="item in report.suggestions" :key="item">{{ item }}</p>
    </div>
  </section>
</template>

<style scoped>
.ai-detect {
  padding: 18px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 24px;
  background:
    radial-gradient(circle at 90% 0%, rgba(20, 184, 166, 0.16), transparent 34%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.92), rgba(255, 249, 238, 0.88));
  box-shadow: 0 18px 42px rgba(92, 68, 25, 0.08);
}
.ai-detect__head {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
}
.ai-detect__copy {
  margin-top: 5px;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.65;
}
.ai-detect__score {
  min-width: 82px;
  padding: 10px;
  border-radius: 18px;
  text-align: center;
  background: rgba(15, 23, 42, 0.06);
}
.ai-detect__score strong {
  display: block;
  color: #111827;
  font-size: 24px;
  font-weight: 900;
}
.ai-detect__score span {
  color: #64748b;
  font-size: 12px;
  font-weight: 800;
}
.ai-detect__score.is-low { background: rgba(14, 203, 129, 0.14); }
.ai-detect__score.is-mid { background: rgba(250, 176, 5, 0.18); }
.ai-detect__score.is-high { background: rgba(246, 70, 93, 0.14); }
.ai-detect__bar {
  height: 9px;
  margin: 14px 0;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.08);
  overflow: hidden;
}
.ai-detect__bar span {
  display: block;
  height: 100%;
  min-width: 2%;
  border-radius: inherit;
  transition: width 0.3s ease;
}
.ai-detect__bar .is-idle { background: #cbd5e1; }
.ai-detect__bar .is-low { background: linear-gradient(90deg, #0ecb81, #14b8a6); }
.ai-detect__bar .is-mid { background: linear-gradient(90deg, #fab005, #f59e0b); }
.ai-detect__bar .is-high { background: linear-gradient(90deg, #fb7185, #f6465d); }
.ai-detect__metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.ai-detect__metrics article {
  padding: 10px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.76);
  border: 1px solid rgba(15, 23, 42, 0.06);
}
.ai-detect__metrics span,
.ai-detect__metrics em {
  display: block;
  color: var(--text-secondary);
  font-size: 11px;
  font-style: normal;
}
.ai-detect__metrics strong {
  display: block;
  margin: 4px 0 3px;
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 900;
}
.ai-detect__suggestions {
  margin-top: 12px;
  padding: 12px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.7);
  border: 1px dashed rgba(154, 104, 21, 0.18);
}
.ai-detect__suggestions strong {
  display: block;
  margin-bottom: 6px;
  color: var(--text-primary);
  font-size: 13px;
}
.ai-detect__suggestions p {
  margin: 4px 0 0;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.55;
}
@media (max-width: 767px) {
  .ai-detect__head,
  .ai-detect__metrics {
    grid-template-columns: 1fr;
  }
  .ai-detect__metrics {
    display: grid;
  }
}
</style>
