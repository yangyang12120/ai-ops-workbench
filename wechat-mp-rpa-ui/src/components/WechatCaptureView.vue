<script setup>
import { computed, ref } from 'vue'
import GlassCard from './ui/GlassCard.vue'
import EmptyState from './ui/EmptyState.vue'
import SkeletonLoader from './ui/SkeletonLoader.vue'
import WechatSessionPanel from './WechatSessionPanel.vue'
import { useAppStore } from '../stores/app.js'
import { useToast } from '../composables/useToast.js'
import { authorizedFetch } from '../services/http.js'

const store = useAppStore()
const toast = useToast()

const crawlerKeyword = ref('')
const crawlerSelectedFakeid = ref('')
const crawlerAccountLimit = ref(6)
const crawlerArticleLimit = ref(10)
const crawlerIncludeContent = ref(false)
const crawlerLoading = ref(false)
const crawlerResult = ref(null)
const crawlerError = ref('')

const crawlerAccounts = computed(() => crawlerResult.value?.accounts ?? [])
const crawlerArticles = computed(() => crawlerResult.value?.articles ?? [])
const crawlerSelectedAccount = computed(() => crawlerResult.value?.selectedAccount ?? null)
const crawlerExport = computed(() => crawlerResult.value?.export ?? null)
const crawlerHasResult = computed(() => crawlerAccounts.value.length > 0 || crawlerArticles.value.length > 0)
const activeWechatLoginTask = computed(() => {
  const task = store.activeTask
  return ['login', 'wechat-login'].includes(task?.kind) && task?.status === 'running' ? task : null
})
const wechatSessionReady = computed(() => store.sessionStatus === '已就绪' && !activeWechatLoginTask.value)
const crawlButtonText = computed(() => {
  if (activeWechatLoginTask.value) return '等待扫码'
  if (store.isRunning) return '任务运行中'
  if (crawlerLoading.value) return '抓取中...'
  return '开始抓取'
})
const canRunCrawler = computed(() =>
  Boolean(crawlerKeyword.value.trim()) &&
  !crawlerLoading.value &&
  !store.isRunning &&
  wechatSessionReady.value
)

async function refreshRuntimeState() {
  await Promise.allSettled([store.fetchState(), store.fetchHistory()])
}

async function runCrawler(selectedFakeid = crawlerSelectedFakeid.value) {
  const keyword = crawlerKeyword.value.trim()
  if (!keyword) {
    toast.warning('先输入目标公众号名称或关键词。')
    return
  }

  if (!wechatSessionReady.value) {
    toast.warning('先在左侧完成一次公众号登录，抓取和发布会复用同一会话。')
    return
  }

  crawlerLoading.value = true
  crawlerError.value = ''

  try {
    const res = await authorizedFetch('/api/v1/wechat/crawl', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        keyword,
        selectedFakeid,
        accountLimit: crawlerAccountLimit.value,
        articleLimit: crawlerArticleLimit.value,
        includeContent: crawlerIncludeContent.value,
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || `HTTP ${res.status}`)
    }

    crawlerResult.value = json.data || null
    crawlerSelectedFakeid.value = json.data?.selectedFakeid || ''

    if (json.data?.articles?.length) {
      toast.success(`已抓取 ${json.data.articles.length} 篇文章。`)
    } else if (json.data?.accounts?.length) {
      toast.info('已找到匹配账号，但最近文章列表为空。')
    } else {
      toast.warning('没有检索到匹配的公众号。')
    }
  } catch (error) {
    crawlerError.value = error.message || String(error)
    toast.error(`抓取失败：${crawlerError.value}`)
  } finally {
    crawlerLoading.value = false
    await refreshRuntimeState()
  }
}

function pickCrawlerAccount(fakeid) {
  if (!fakeid || crawlerLoading.value) return
  crawlerSelectedFakeid.value = fakeid
  runCrawler(fakeid)
}

function openCrawlerExport() {
  const exportUrl = crawlerExport.value?.url
  if (!exportUrl) {
    toast.warning('当前没有可导出的抓取结果。')
    return
  }
  window.open(exportUrl, '_blank', 'noopener,noreferrer')
}

function formatPublishTime(ts) {
  if (!ts) return '未知时间'
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return String(ts)
  }
}

function shortenText(value, max = 180) {
  const text = String(value ?? '').trim()
  if (!text) return ''
  return text.length > max ? `${text.slice(0, max)}...` : text
}
</script>

<template>
  <div class="wechat-capture anim-fade-up">
    <section class="wechat-capture__hero">
      <div>
        <p class="kicker">WeChat Capture</p>
        <h1>公众号文章抓取</h1>
        <p>登录态统一放在左侧，本页只做账号检索、文章抓取和结果导出，避免每个功能各自要求登录。</p>
      </div>
      <span class="wechat-capture__badge" :class="{ 'wechat-capture__badge--ready': wechatSessionReady }">
        {{ wechatSessionReady ? '会话已就绪' : activeWechatLoginTask ? '等待扫码' : '未登录' }}
      </span>
    </section>

    <div class="wechat-capture__grid">
      <aside class="wechat-capture__side">
        <WechatSessionPanel />

        <GlassCard class="!p-5 hover-lift">
          <p class="kicker">Shared Login</p>
          <h2 class="section-title text-base mb-2">统一会话说明</h2>
          <p class="wechat-capture__note">
            这里启动的公众号登录会写入同一个浏览器 profile。发布流水线、文章抓取和公众号排版都读取这份会话，不需要切换功能后重复扫码。
          </p>
        </GlassCard>
      </aside>

      <section class="wechat-capture__main">
        <GlassCard class="!p-6 hover-lift card-accent-top">
          <div class="wechat-capture__section-head">
            <div>
              <p class="kicker">Search</p>
              <h2 class="section-title">抓取设置</h2>
            </div>
            <button class="btn-ghost-sm" type="button" @click="refreshRuntimeState">刷新状态</button>
          </div>

          <div class="wechat-capture__form">
            <label class="wechat-capture__field wechat-capture__field--wide">
              <span>目标公众号</span>
              <input
                v-model="crawlerKeyword"
                class="glass-input"
                type="text"
                placeholder="例如：新华社、36氪、差评"
                @keydown.enter.prevent="runCrawler()"
              />
            </label>

            <label class="wechat-capture__field">
              <span>匹配账号数</span>
              <select v-model="crawlerAccountLimit" class="glass-input">
                <option :value="3">3</option>
                <option :value="6">6</option>
                <option :value="10">10</option>
              </select>
            </label>

            <label class="wechat-capture__field">
              <span>文章数</span>
              <select v-model="crawlerArticleLimit" class="glass-input">
                <option :value="5">5</option>
                <option :value="10">10</option>
                <option :value="15">15</option>
              </select>
            </label>
          </div>

          <div class="wechat-capture__toolbar">
            <label class="wechat-capture__toggle">
              <input v-model="crawlerIncludeContent" type="checkbox" />
              <span>同步提取正文文本</span>
            </label>
            <button class="btn-primary" type="button" :disabled="!canRunCrawler" @click="runCrawler()">
              {{ crawlButtonText }}
            </button>
          </div>

          <p v-if="!wechatSessionReady" class="wechat-capture__hint">
            先完成左侧公众号登录，再开始抓取。登录成功后本页、发布流水线和排版页共用同一会话。
          </p>
        </GlassCard>

        <GlassCard class="!p-6 hover-lift card-accent-top card-accent-info">
          <div class="wechat-capture__section-head">
            <div>
              <p class="kicker">Results</p>
              <h2 class="section-title">抓取结果</h2>
            </div>
            <button v-if="crawlerExport" class="btn-ghost-sm" type="button" @click="openCrawlerExport">导出 JSON</button>
          </div>

          <div v-if="crawlerError" class="wechat-capture__error">{{ crawlerError }}</div>

          <div v-if="crawlerAccounts.length" class="wechat-capture__accounts">
            <button
              v-for="account in crawlerAccounts"
              :key="account.fakeid"
              class="wechat-capture__account"
              :class="{ 'is-active': crawlerSelectedFakeid === account.fakeid }"
              type="button"
              @click="pickCrawlerAccount(account.fakeid)"
            >
              <strong>{{ account.nickname || account.alias }}</strong>
              <span>{{ account.alias || '未提供别名' }}</span>
            </button>
          </div>

          <div v-if="crawlerHasResult" class="wechat-capture__summary">
            <div>
              <span>匹配账号</span>
              <strong>{{ crawlerAccounts.length }}</strong>
            </div>
            <div>
              <span>抓取文章</span>
              <strong>{{ crawlerArticles.length }}</strong>
            </div>
            <div>
              <span>当前账号</span>
              <strong>{{ crawlerSelectedAccount?.nickname || '-' }}</strong>
            </div>
          </div>

          <Transition name="fade-slide" mode="out-in">
            <SkeletonLoader v-if="crawlerLoading" key="loading" variant="row" :count="4" />
            <div v-else-if="crawlerArticles.length" key="articles" class="wechat-capture__articles">
              <article v-for="article in crawlerArticles" :key="article.url" class="wechat-capture__article">
                <div>
                  <a :href="article.url" target="_blank" rel="noreferrer">{{ article.title }}</a>
                  <span>{{ formatPublishTime(article.publishTime) }}</span>
                </div>
                <p v-if="article.digest">{{ article.digest }}</p>
                <p v-if="article.contentText" class="wechat-capture__content">{{ shortenText(article.contentText) }}</p>
              </article>
            </div>
            <EmptyState
              v-else
              key="empty"
              title="输入目标公众号后开始抓取"
              description="匹配账号、最近文章和导出 JSON 会显示在这里。"
            />
          </Transition>
        </GlassCard>
      </section>
    </div>
  </div>
</template>

<style scoped>
.wechat-capture {
  display: grid;
  gap: 16px;
}

.wechat-capture__hero {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  padding: 28px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 30px;
  background:
    radial-gradient(circle at 16% 0%, rgba(251, 191, 36, 0.30), transparent 34%),
    radial-gradient(circle at 100% 10%, rgba(45, 212, 191, 0.24), transparent 36%),
    rgba(255, 255, 255, 0.86);
  box-shadow: 0 20px 54px rgba(120, 53, 15, 0.08);
}

.wechat-capture__hero h1 {
  margin-top: 6px;
  color: #111827;
  font-size: clamp(28px, 4vw, 44px);
  font-weight: 950;
  letter-spacing: -0.05em;
}

.wechat-capture__hero p:not(.kicker) {
  max-width: 720px;
  margin-top: 10px;
  color: rgba(71, 85, 105, 0.78);
  font-size: 14px;
  line-height: 1.75;
}

.wechat-capture__badge {
  flex-shrink: 0;
  padding: 8px 12px;
  border: 1px solid rgba(245, 158, 11, 0.22);
  border-radius: 999px;
  background: rgba(254, 243, 199, 0.82);
  color: #b45309;
  font-size: 12px;
  font-weight: 950;
}

.wechat-capture__badge--ready {
  border-color: rgba(16, 185, 129, 0.18);
  background: rgba(209, 250, 229, 0.82);
  color: #047857;
}

.wechat-capture__grid {
  display: grid;
  grid-template-columns: 330px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.wechat-capture__side,
.wechat-capture__main {
  display: grid;
  gap: 16px;
  min-width: 0;
}

.wechat-capture__note,
.wechat-capture__hint {
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.7;
}

.wechat-capture__hint {
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid rgba(245, 158, 11, 0.16);
  border-radius: 16px;
  background: rgba(255, 251, 235, 0.78);
}

.wechat-capture__section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 16px;
}

.wechat-capture__form {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 150px 150px;
  gap: 12px;
}

.wechat-capture__field {
  display: grid;
  gap: 7px;
}

.wechat-capture__field span,
.wechat-capture__toggle span {
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 850;
}

.wechat-capture__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
}

.wechat-capture__toggle {
  display: flex;
  align-items: center;
  gap: 8px;
}

.wechat-capture__error {
  margin-bottom: 14px;
  padding: 12px 14px;
  border: 1px solid rgba(239, 68, 68, 0.16);
  border-radius: 16px;
  background: rgba(254, 242, 242, 0.94);
  color: #991b1b;
  font-size: 13px;
  line-height: 1.6;
}

.wechat-capture__accounts {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 2px;
  margin-bottom: 14px;
}

.wechat-capture__account {
  min-width: 172px;
  padding: 12px;
  text-align: left;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.76);
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.wechat-capture__account:hover {
  transform: translateY(-2px);
  border-color: rgba(20, 184, 166, 0.32);
  box-shadow: 0 16px 32px rgba(20, 184, 166, 0.10);
}

.wechat-capture__account.is-active {
  border-color: rgba(20, 184, 166, 0.38);
  background: rgba(204, 251, 241, 0.58);
}

.wechat-capture__account strong,
.wechat-capture__account span {
  display: block;
}

.wechat-capture__account strong {
  color: #111827;
  font-size: 13px;
  font-weight: 950;
}

.wechat-capture__account span {
  margin-top: 4px;
  color: rgba(71, 85, 105, 0.66);
  font-size: 12px;
}

.wechat-capture__summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 14px;
}

.wechat-capture__summary div {
  padding: 12px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.76);
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.06);
}

.wechat-capture__summary span,
.wechat-capture__summary strong {
  display: block;
}

.wechat-capture__summary span {
  color: rgba(71, 85, 105, 0.70);
  font-size: 12px;
  font-weight: 800;
}

.wechat-capture__summary strong {
  margin-top: 5px;
  color: #111827;
  font-size: 15px;
  font-weight: 950;
  word-break: break-word;
}

.wechat-capture__articles {
  display: grid;
  gap: 10px;
}

.wechat-capture__article {
  padding: 14px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.78);
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.06);
}

.wechat-capture__article div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.wechat-capture__article a {
  color: #111827;
  font-size: 14px;
  font-weight: 950;
  line-height: 1.5;
  text-decoration: none;
}

.wechat-capture__article a:hover {
  color: #0f766e;
}

.wechat-capture__article span {
  flex-shrink: 0;
  color: rgba(71, 85, 105, 0.62);
  font-size: 12px;
  font-weight: 760;
}

.wechat-capture__article p {
  margin-top: 8px;
  color: rgba(71, 85, 105, 0.76);
  font-size: 13px;
  line-height: 1.7;
}

.wechat-capture__content {
  color: rgba(71, 85, 105, 0.64) !important;
}

@media (max-width: 1023px) {
  .wechat-capture__grid,
  .wechat-capture__form {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 767px) {
  .wechat-capture__hero,
  .wechat-capture__section-head,
  .wechat-capture__toolbar,
  .wechat-capture__article div {
    display: grid;
  }

  .wechat-capture__summary {
    grid-template-columns: 1fr;
  }
}
</style>
