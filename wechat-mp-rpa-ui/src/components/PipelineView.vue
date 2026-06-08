<template>
  <div class="pipeline anim-fade-up" :class="{ 'pipeline--focus': !showPipelineRightRail }">
    <!-- ═══ 左栏：系统状态 + 配置 ═══ -->
    <aside class="pipeline__sidebar anim-stagger">
      <GlassCard class="!p-5 hover-lift card-accent-top">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Runtime</p>
            <h2 class="section-title text-base">系统状态</h2>
          </div>
          <span class="meta-pill" :class="store.isRunning ? '!bg-emerald-500/10 !text-emerald-400 !border-emerald-500/20' : ''">
            {{ store.isRunning ? '运行中' : '空闲' }}
          </span>
        </div>

        <div class="grid grid-cols-2 gap-2 mb-3">
          <StatusBadge label="当前任务" :value="store.taskLabelText(store.activeTask)" :sub="store.activeTask?.message ?? '等待操作'" :status="store.isRunning ? 'running' : 'idle'" />
          <StatusBadge label="浏览器通道" :value="store.browserChannel" sub="RPA 自动化" :status="store.browserChannel !== '-' ? 'ok' : 'idle'" />
          <StatusBadge label="平台会话" :value="store.sessionStatus" :status="store.sessionStatus === '已就绪' ? 'ok' : 'idle'" />
          <StatusBadge label="文字模型" :value="store.openaiStatus" :sub="store.openaiModelBadge" :status="store.openaiStatus === '已配置' ? 'ok' : 'idle'" />
          <StatusBadge label="GPT 图像" :value="store.gptImageStatus" :sub="store.providerLabel" :status="store.gptImageStatus === '已配置' ? 'ok' : 'idle'" />
          <StatusBadge label="服务端配置" :value="store.serverConfigStatus" sub="Key 仅保存在后端" :status="store.serverConfigStatus === '已就绪' ? 'ok' : 'idle'" />
        </div>

        <WechatSessionPanel compact />
      </GlassCard>

      <!-- 通道说明 -->
      <GlassCard class="!p-5 hover-lift">
        <div class="glass-inset p-3 rounded-xl" style="border-color: var(--brand-border);">
          <strong class="text-primary text-xs">当前 AI 通道</strong>
          <p class="text-xs mt-0.5 text-secondary">文本使用 {{ store.openaiModelBadge }}，封面使用 {{ store.providerLabel }}。</p>
          <p class="text-xs mt-2 text-tertiary">页面不再保存 API Key，统一读取服务器 `.env`，避免多电脑状态不一致。</p>
        </div>
      </GlassCard>
    </aside>

    <!-- ═══ 中栏：选题 + 模板 + 批量 + 排版 ═══ -->
    <section class="pipeline__main anim-stagger">
      <GlassCard class="!p-5 hover-lift pipeline-focus-map card-accent-top">
        <div class="pipeline-focus-map__hero">
          <div>
            <p class="kicker">Creator Workspace</p>
            <span class="pipeline-focus-map__eyebrow">{{ activePipelineWorkspaceMeta.kicker }}</span>
            <h2>{{ activePipelineWorkspaceMeta.title }}</h2>
            <p>{{ activePipelineWorkspaceMeta.description }}</p>
          </div>
          <div class="pipeline-focus-map__signal">
            <span>当前聚焦</span>
            <strong>{{ activePipelineWorkspaceMeta.label }}</strong>
            <em>{{ activePipelineWorkspaceMeta.badge }}</em>
          </div>
        </div>
        <div class="pipeline-focus-tabs" role="tablist" aria-label="新媒体工作区">
          <button
            v-for="workspace in pipelineWorkspaceTabs"
            :key="workspace.key"
            type="button"
            role="tab"
            :aria-selected="activePipelineWorkspace === workspace.key"
            :class="{ 'is-active': activePipelineWorkspace === workspace.key }"
            @click="setPipelineWorkspace(workspace.key)"
          >
            <span>{{ workspace.kicker }}</span>
            <strong>{{ workspace.label }}</strong>
            <em>{{ workspace.badge }}</em>
          </button>
        </div>
      </GlassCard>

      <GlassCard
        v-show="isPipelineWorkspaceVisible('overview', 'research', 'schedule', 'growth')"
        class="!p-6 hover-lift creator-flow-card card-accent-top"
      >
        <div class="creator-flow-card__head">
          <div>
            <p class="kicker">Hotdesk Workflow</p>
            <h2 class="section-title mb-1">热点素材 → 选题 Brief → 多平台拆稿</h2>
            <p class="section-copy">个人使用版：先把真实来源结构化入库，再用 AI 做推荐、排本周发布、复盘后自动生成下一轮选题。</p>
          </div>
          <span class="meta-pill">{{ materialLibrarySummary.total }} 条素材 · {{ materialLibrarySummary.highValue }} 条高价值</span>
        </div>

        <div v-if="isPipelineWorkspaceVisible('overview') && nextActionList.length" class="next-action-card">
          <div class="next-action-card__head">
            <div>
              <strong>下一步执行队列</strong>
              <span>按素材、Brief、拆稿、排期、质检、复盘和补位自动排序</span>
            </div>
            <em>{{ nextActionList.length }} 个动作</em>
          </div>
          <div class="next-action-list">
            <article v-for="action in nextActionList" :key="action.key">
              <span>{{ action.stage }}</span>
              <div>
                <strong>{{ action.title }}</strong>
                <p>{{ action.detail }}</p>
              </div>
              <button type="button" @click="runNextAction(action)">{{ action.actionLabel }}</button>
            </article>
          </div>
        </div>

        <div v-if="isPipelineWorkspaceVisible('overview') && recentActionLogs.length" class="action-log-card">
          <div class="action-log-card__head">
            <div>
              <strong>今日行动结果</strong>
              <span>记录从执行队列触发的动作，方便团队接手继续做</span>
            </div>
            <div class="action-log-card__actions">
              <button type="button" @click="copyHandoffText">复制交接单</button>
              <button type="button" @click="store.clearCreatorActionLogs()">清空记录</button>
            </div>
          </div>
          <div class="action-log-list">
            <article v-for="log in recentActionLogs" :key="log.id">
              <span>{{ log.stage }}</span>
              <div>
                <strong>{{ log.title }}</strong>
                <p>{{ log.detail }}</p>
              </div>
              <em>{{ formatTime(log.createdAt) }}</em>
            </article>
          </div>
        </div>

        <div v-show="isPipelineWorkspaceVisible('overview')" class="pipeline-overview-grid">
          <article>
            <span>素材研究</span>
            <strong>{{ materialLibrarySummary.total }} 条素材</strong>
            <p>{{ materialLibrarySummary.highValue }} 条高价值，{{ materialLibrarySummary.readyBriefs }} 条可成稿线索。</p>
            <button type="button" @click="setPipelineWorkspace('research')">进入素材台</button>
          </article>
          <article>
            <span>排期发布</span>
            <strong>{{ weeklyScheduleStats.total }} 个计划</strong>
            <p>{{ weeklyScheduleStats.ready }} 个质检完成，{{ weeklyScheduleStats.needsReview }} 个待复盘。</p>
            <button type="button" @click="setPipelineWorkspace('schedule')">查看周视图</button>
          </article>
          <article>
            <span>复盘增长</span>
            <strong>{{ secondTopicPreview.length }} 条二次选题</strong>
            <p>从发布表现回流到新选题，减少从零开始找角度。</p>
            <button type="button" @click="setPipelineWorkspace('growth')">看复盘候选</button>
          </article>
          <article>
            <span>创作生产</span>
            <strong>{{ store.platformDrafts.length }} 个拆稿</strong>
            <p>选题 Brief、模板、批量队列和多平台拆稿集中处理。</p>
            <button type="button" @click="setPipelineWorkspace('compose')">进入创作台</button>
          </article>
          <article>
            <span>资产分发</span>
            <strong>{{ store.coverPreviewSrc ? '封面已就绪' : '待封面' }}</strong>
            <p>封面、社交卡片、交付文件和后续增强独立处理，发布前再回到排期。</p>
            <button type="button" @click="setPipelineWorkspace('assets')">进入资产台</button>
          </article>
        </div>

        <div v-show="isPipelineWorkspaceVisible('research')" class="material-library-card">
          <div class="material-library-card__head">
            <div>
              <strong>内容素材库结构化</strong>
              <span>按来源类型、内容支柱、状态和值得写程度整理，不再只是临时粘贴板</span>
            </div>
            <em>{{ materialLibrarySummary.readyBriefs }} 条已成稿线索</em>
          </div>
          <div class="material-library-stats">
            <article v-for="category in materialLibrarySummary.categories" :key="category.key" :class="{ 'is-empty': category.count === 0 }">
              <span>{{ category.label }}</span>
              <strong>{{ category.count }}</strong>
            </article>
          </div>
          <div class="material-library-tools">
            <label class="material-search-field">
              <span>搜索素材</span>
              <input v-model="materialSearchQuery" type="search" class="glass-input" placeholder="标题、来源、正文、标签" />
            </label>
            <label>
              <span>来源类型</span>
              <select v-model="materialFilterCategory" class="glass-input">
                <option value="">全部来源</option>
                <option v-for="category in store.materialCategories" :key="category.key" :value="category.key">{{ category.label }}</option>
              </select>
            </label>
            <label>
              <span>内容支柱</span>
              <select v-model="materialFilterPillar" class="glass-input">
                <option value="">全部栏目</option>
                <option v-for="pillar in store.contentPillars" :key="pillar.key" :value="pillar.key">{{ pillar.label }}</option>
              </select>
            </label>
            <label>
              <span>状态</span>
              <select v-model="materialFilterStatus" class="glass-input">
                <option value="">全部状态</option>
                <option v-for="status in store.materialStatusOptions" :key="status.key" :value="status.key">{{ status.label }}</option>
              </select>
            </label>
            <label>
              <span>最低价值</span>
              <select v-model.number="materialFilterMinScore" class="glass-input">
                <option :value="0">全部价值</option>
                <option :value="3">可成稿以上</option>
                <option :value="4">优先写以上</option>
                <option :value="5">爆款种子</option>
              </select>
            </label>
            <label>
              <span>排序</span>
              <select v-model="materialSortMode" class="glass-input">
                <option value="value">价值优先</option>
                <option value="recent">最近更新</option>
                <option value="title">标题 A-Z</option>
              </select>
            </label>
          </div>
          <div class="material-batch-bar">
            <div>
              <strong>{{ filteredStructuredMaterials.length }} 条匹配</strong>
              <span>{{ selectedMaterials.length }} 条已选{{ materialActiveFilterCount ? ` · ${materialActiveFilterCount} 个筛选条件` : '' }}</span>
            </div>
            <button type="button" :disabled="!filteredStructuredMaterials.length" @click="selectFilteredMaterials">全选匹配</button>
            <button type="button" :disabled="!selectedMaterials.length" @click="clearMaterialSelection">取消选择</button>
            <button type="button" :disabled="!materialActiveFilterCount" @click="resetMaterialFilters">清空筛选</button>
          </div>
          <div v-if="selectedMaterials.length" class="material-batch-panel">
            <label>
              <span>批量来源</span>
              <select v-model="batchMaterialCategory" class="glass-input">
                <option value="">不修改</option>
                <option v-for="category in store.materialCategories" :key="category.key" :value="category.key">{{ category.label }}</option>
              </select>
            </label>
            <label>
              <span>批量栏目</span>
              <select v-model="batchMaterialPillar" class="glass-input">
                <option value="">不修改</option>
                <option v-for="pillar in store.contentPillars" :key="pillar.key" :value="pillar.key">{{ pillar.label }}</option>
              </select>
            </label>
            <label>
              <span>批量状态</span>
              <select v-model="batchMaterialStatus" class="glass-input">
                <option value="">不修改</option>
                <option v-for="status in store.materialStatusOptions" :key="status.key" :value="status.key">{{ status.label }}</option>
              </select>
            </label>
            <label>
              <span>批量价值</span>
              <select v-model="batchMaterialValueScore" class="glass-input">
                <option value="">不修改</option>
                <option v-for="level in store.materialValueLevels" :key="level.value" :value="level.value">{{ level.label }}</option>
              </select>
            </label>
            <div class="material-batch-panel__actions">
              <button type="button" :disabled="!hasMaterialBatchPatch" @click="applyMaterialBatchPatch">应用整理</button>
              <button type="button" @click="archiveSelectedMaterials">批量归档</button>
            </div>
          </div>
          <div v-if="structuredMaterialPreview.length" class="structured-material-list">
            <article
              v-for="item in structuredMaterialPreview"
              :key="item.id"
              :class="{ 'is-active': item.id === store.activeHotMaterialId, 'is-selected': isMaterialSelected(item.id) }"
              @click="store.selectHotMaterial(item.id)"
            >
              <label class="structured-material-check" @click.stop>
                <input type="checkbox" :checked="isMaterialSelected(item.id)" @change="toggleMaterialSelection(item.id)" />
              </label>
              <div>
                <span>{{ materialCategoryLabel(item.category) }} · {{ pillarLabel(item.pillar) }} · {{ materialStatusLabel(item.status) }}</span>
                <strong>{{ item.title }}</strong>
                <p>{{ item.source || item.rawText || '暂无来源说明' }}</p>
              </div>
              <em>{{ materialValueLabel(item.valueScore) }}</em>
            </article>
          </div>
          <EmptyState
            v-else
            compact
            title="没有匹配素材"
            description="换个关键词、降低价值门槛，或清空筛选后再整理。"
          />
        </div>

        <div v-show="isPipelineWorkspaceVisible('research')" class="hotspot-ai-card">
          <div class="hotspot-ai-card__head">
            <div>
              <strong>真实热点抓取 / AI 推荐</strong>
              <span>公众号抓取使用现有后端登录会话；AI 推荐使用当前素材库、周排期、栏目缺口和复盘数据</span>
            </div>
            <em>{{ wechatSessionReady ? '公众号会话已就绪' : '等待公众号登录' }}</em>
          </div>
          <div class="hotspot-ai-grid">
            <section>
              <div class="hotspot-source-title">
                <strong>公众号抓取</strong>
                <span>需要公众号登录态，适合盯固定账号</span>
              </div>
              <label>
                <span class="field-label">公众号/关键词</span>
                <input v-model="crawlerKeyword" type="text" class="glass-input" placeholder="例如：AI前线、期货日报、36氪 AI" @keydown.enter.prevent="runHotspotCrawler" />
              </label>
              <div class="hotspot-crawler-row">
                <label>
                  <span>文章数</span>
                  <select v-model="crawlerArticleLimit" class="glass-input">
                    <option :value="3">3</option>
                    <option :value="5">5</option>
                    <option :value="10">10</option>
                  </select>
                </label>
                <label class="hotspot-crawler-toggle">
                  <input v-model="crawlerIncludeContent" type="checkbox" />
                  <span>同步正文</span>
                </label>
                <button class="btn-secondary text-xs" type="button" :disabled="!canRunCrawler" @click="runHotspotCrawler">{{ crawlButtonText }}</button>
              </div>
              <p v-if="crawlerError" class="hotspot-crawler-error">{{ crawlerError }}</p>
              <div v-if="crawlerArticles.length" class="hotspot-crawler-results">
                <article v-for="article in crawlerArticles.slice(0, 3)" :key="article.url || article.title">
                  <strong>{{ article.title }}</strong>
                  <span>{{ article.digest || article.url || '已抓取文章' }}</span>
                </article>
                <button type="button" @click="importCrawlerArticles">抓取结果入库</button>
              </div>
            </section>
            <section>
              <div class="hotspot-source-title">
                <strong>全网热点源</strong>
                <span>复用后端 Bing/Google RSS 聚合，不需要公众号登录</span>
              </div>
              <label>
                <span class="field-label">关键词</span>
                <input v-model="hotspotQuery" type="text" class="glass-input" placeholder="例如：AI 视频工具、纯碱 供需、内容自动化" @keydown.enter.prevent="fetchHotspotSources" />
              </label>
              <div class="hotspot-crawler-row">
                <label>
                  <span>分类</span>
                  <select v-model="hotspotCategory" class="glass-input">
                    <option value="AI 工具">AI 工具</option>
                    <option value="市场热点">市场热点</option>
                    <option value="期货品种">期货品种</option>
                    <option value="运营方法">运营方法</option>
                    <option value="社群故事">社群故事</option>
                  </select>
                </label>
                <label>
                  <span>条数</span>
                  <select v-model="hotspotLimit" class="glass-input">
                    <option :value="5">5</option>
                    <option :value="8">8</option>
                    <option :value="12">12</option>
                  </select>
                </label>
                <button class="btn-secondary text-xs" type="button" :disabled="hotspotLoading" @click="fetchHotspotSources">
                  {{ hotspotLoading ? '聚合中...' : '聚合热点' }}
                </button>
              </div>
              <p v-if="hotspotError" class="hotspot-crawler-error">{{ hotspotError }}</p>
              <div v-if="hotspotItems.length" class="hotspot-crawler-results">
                <article v-for="item in hotspotItems.slice(0, 4)" :key="item.url || item.title">
                  <strong>{{ item.title }}</strong>
                  <span>{{ item.provider || 'news' }} · {{ item.summary || item.publishedAt || item.url }}</span>
                </article>
                <button type="button" @click="importHotspotSources">聚合结果入库</button>
              </div>
            </section>
            <section class="hotspot-ai-prompt">
              <strong>AI 推荐上下文</strong>
              <p>把素材库高价值条目、栏目缺口、本周排期和复盘二次选题一起发送给 AI，直接生成可入库的选题草案。</p>
              <div class="hotspot-ai-actions">
                <button type="button" :disabled="aiRecommendBusy" @click="generateAiRecommendations">
                  {{ aiRecommendBusy ? '生成中...' : '生成推荐草案' }}
                </button>
                <button type="button" @click="runHotspotAiRecommendation">打开 AI 推荐</button>
                <button type="button" @click="copyHotspotAiPrompt">复制提示词</button>
              </div>
              <p v-if="aiRecommendError" class="hotspot-crawler-error">{{ aiRecommendError }}</p>
              <div v-if="aiRecommendationPreview.length" class="ai-topic-draft-list">
                <article v-for="draft in aiRecommendationPreview" :key="draft.id">
                  <div>
                    <span>{{ pillarLabel(draft.pillar) }} · {{ draft.platform }} · {{ draft.sourceType }}</span>
                    <strong>{{ draft.title }}</strong>
                    <p>{{ draft.angle || draft.reason }}</p>
                  </div>
                  <div class="ai-topic-draft-actions">
                    <button type="button" @click="addAiRecommendationDraft(draft)">入库</button>
                    <button type="button" @click="addAiRecommendationDraft(draft, true)">Brief</button>
                  </div>
                </article>
                <button type="button" class="ai-topic-clear" @click="store.clearAiRecommendationDrafts()">清空草案</button>
              </div>
              <details v-if="aiRecommendRawText" class="ai-topic-raw">
                <summary>查看 AI 原始输出</summary>
                <pre>{{ aiRecommendRawText }}</pre>
              </details>
            </section>
          </div>
        </div>

        <div class="creator-flow-grid">
          <section class="creator-flow-panel">
            <div class="creator-flow-panel__title">
              <strong>热点素材箱</strong>
              <span>手动补充真实来源，也可以接上方公众号抓取结果</span>
            </div>
            <label>
              <span class="field-label">素材标题</span>
              <input v-model="hotMaterialTitle" type="text" class="glass-input" placeholder="例如：上周爆火的 AI 视频工具" />
            </label>
            <label>
              <span class="field-label">来源/链接</span>
              <input v-model="hotMaterialSource" type="text" class="glass-input" placeholder="可选：文章链接、项目地址、平台来源" />
            </label>
            <label>
              <span class="field-label">素材正文</span>
              <textarea v-model="hotMaterialText" class="glass-input resize-none h-24" placeholder="粘贴热点内容、项目说明、评论区观点或你自己的判断。" />
            </label>
            <div class="material-structure-row">
              <label>
                <span class="field-label">来源类型</span>
                <select v-model="hotMaterialCategory" class="glass-input">
                  <option v-for="category in store.materialCategories" :key="category.key" :value="category.key">{{ category.label }}</option>
                </select>
              </label>
              <label>
                <span class="field-label">内容支柱</span>
                <select v-model="hotMaterialPillar" class="glass-input">
                  <option v-for="pillar in store.contentPillars" :key="pillar.key" :value="pillar.key">{{ pillar.label }}</option>
                </select>
              </label>
              <label>
                <span class="field-label">值得写</span>
                <select v-model="hotMaterialValueScore" class="glass-input">
                  <option v-for="level in store.materialValueLevels" :key="level.value" :value="level.value">{{ level.label }}</option>
                </select>
              </label>
            </div>
            <div class="creator-flow-actions">
              <button class="btn-secondary text-xs" type="button" @click="addHotMaterial">加入素材箱</button>
              <button class="btn-ghost-sm" type="button" :disabled="!store.activeHotMaterial" @click="applyActiveMaterial">生成 Brief</button>
            </div>
            <div class="creator-material-list">
              <article
                v-for="item in store.hotMaterials.slice(0, 5)"
                :key="item.id"
                :class="{ 'is-active': item.id === store.activeHotMaterialId }"
                @click="store.selectHotMaterial(item.id)"
              >
                <div>
                  <strong>{{ item.title }}</strong>
                  <span>{{ materialCategoryLabel(item.category) }} · {{ pillarLabel(item.pillar) }} · {{ item.source || formatTime(item.createdAt) }}</span>
                </div>
                <button type="button" @click.stop="store.removeHotMaterial(item.id)">移除</button>
              </article>
              <EmptyState
                v-if="!store.hotMaterials.length"
                compact
                title="还没有热点素材"
                description="先粘贴一段素材，马上就能生成选题 Brief。"
              />
            </div>
          </section>

          <section class="creator-flow-panel">
            <div class="creator-flow-panel__title">
              <strong>选题 Brief</strong>
              <span>直接联动下方选题策划台</span>
            </div>
            <div class="creator-brief-preview">
              <span>当前主题</span>
              <strong>{{ store.composeForm.theme || '等待从素材生成 Brief' }}</strong>
              <p>{{ store.composeForm.angle || '生成 Brief 后会自动填入角度、受众、语气和资料要求。' }}</p>
            </div>
            <div class="creator-brief-checklist">
              <article v-for="item in briefChecklist" :key="item.label" :class="{ 'is-ready': item.ready }">
                <span>{{ item.ready ? 'OK' : 'TO DO' }}</span>
                <strong>{{ item.label }}</strong>
              </article>
            </div>
            <div class="creator-flow-actions">
              <button class="btn-primary text-xs" type="button" :disabled="!store.composeForm.theme" @click="scrollToComposeStudio">编辑并生成主稿</button>
              <button class="btn-ghost-sm" type="button" :disabled="!canSplitPlatforms" @click="generatePlatformDrafts">拆成多平台文案</button>
            </div>
          </section>
        </div>

        <div class="platform-draft-grid" v-if="store.platformDrafts.length">
          <article v-for="draft in store.platformDrafts" :key="draft.platform">
            <span>{{ draft.platform }}</span>
            <strong>{{ draft.title }}</strong>
            <p>{{ draft.body }}</p>
            <div class="platform-draft-actions">
              <button type="button" @click="copyPlatformDraft(draft)">复制</button>
              <button type="button" @click="schedulePlatformDraft(draft)">加入排期</button>
            </div>
          </article>
        </div>

        <div v-if="isPipelineWorkspaceVisible('research') && pillarGapPreview.length" class="pillar-gap-card">
          <div class="pillar-gap-card__head">
            <div>
              <strong>栏目缺口补位</strong>
              <span>根据发布排期的内容支柱覆盖率，补齐本周内容矩阵</span>
            </div>
            <em>{{ pillarGapPreview.length }} 个缺口</em>
          </div>
          <div class="pillar-gap-list">
            <article v-for="gap in pillarGapPreview" :key="gap.key">
              <div>
                <span>{{ gap.label }} · {{ gap.count }}/{{ gap.target }}</span>
                <strong>{{ gap.ideas[0]?.title || `${gap.label}补位选题` }}</strong>
                <p>{{ gap.ideas[0]?.angle || '补齐栏目覆盖，形成稳定内容矩阵' }}</p>
              </div>
              <div class="pillar-gap-actions">
                <button type="button" @click="createPillarGapMaterial(gap)">加入素材箱</button>
                <button type="button" @click="createPillarGapMaterial(gap, true)">生成补位 Brief</button>
              </div>
            </article>
          </div>
        </div>

        <div v-show="isPipelineWorkspaceVisible('schedule')" class="publish-schedule-card">
          <div class="publish-schedule-card__head">
            <div>
              <strong>发布排期周视图</strong>
              <span>一眼看本周哪天发、哪个平台发、是否已经质检，不再靠任务卡盯进度</span>
            </div>
            <em>{{ store.publishSchedule.length }} 个内容</em>
          </div>
          <div class="publish-week-summary">
            <article>
              <span>本周计划</span>
              <strong>{{ weeklyScheduleStats.total }}</strong>
            </article>
            <article>
              <span>质检完成</span>
              <strong>{{ weeklyScheduleStats.ready }}</strong>
            </article>
            <article>
              <span>已发布</span>
              <strong>{{ weeklyScheduleStats.published }}</strong>
            </article>
            <article>
              <span>待复盘</span>
              <strong>{{ weeklyScheduleStats.needsReview }}</strong>
            </article>
          </div>
          <div class="publish-quick-scheduler">
            <label class="publish-quick-source">
              <span>排期来源</span>
              <select v-model="selectedQuickScheduleSourceKey" class="glass-input">
                <option v-for="source in quickScheduleSources" :key="source.key" :value="source.key">{{ source.label }}</option>
              </select>
            </label>
            <label>
              <span>发布日</span>
              <select v-model="selectedQuickScheduleDay" class="glass-input">
                <option v-for="day in weekScheduleView" :key="day.key" :value="day.key">{{ formatWeekDay(day) }}</option>
              </select>
            </label>
            <label>
              <span>时间</span>
              <input v-model="quickScheduleTime" type="time" class="glass-input" />
            </label>
            <label>
              <span>平台</span>
              <select
                v-model="quickSchedulePlatform"
                class="glass-input"
                :disabled="selectedQuickScheduleSource?.type === 'draft'"
                @change="quickScheduleTime = getPlatformDefaultTime(quickSchedulePlatform)"
              >
                <option v-for="platform in quickPlatformOptions" :key="platform" :value="platform">{{ platform }}</option>
              </select>
            </label>
            <label>
              <span>栏目</span>
              <select v-model="quickSchedulePillar" class="glass-input">
                <option v-for="pillar in store.contentPillars" :key="pillar.key" :value="pillar.key">{{ pillar.label }}</option>
              </select>
            </label>
            <div class="publish-quick-actions">
              <button type="button" :disabled="!canQuickSchedule" @click="quickScheduleSelected">安排进周视图</button>
              <button type="button" :disabled="!unscheduledPlatformDrafts.length" @click="scheduleAllUnscheduledDrafts">
                一键排未排拆稿
              </button>
            </div>
          </div>
          <div class="publish-week-grid">
            <article v-for="day in weekScheduleView" :key="day.key" :class="{ 'is-today': day.isToday, 'is-empty': !day.items.length }">
              <header>
                <span>{{ formatWeekDay(day) }}</span>
                <strong>{{ day.ready }}/{{ day.items.length }}</strong>
              </header>
              <div v-if="day.items.length" class="publish-week-items">
                <div
                  v-for="item in day.items.slice(0, 3)"
                  :key="item.id"
                  :class="{ 'is-published': item.status === 'published' }"
                >
                  <span>{{ item.platform }} · {{ formatScheduleTimeInput(item.plannedFor) }}</span>
                  <strong>{{ item.title }}</strong>
                  <div class="publish-week-item-actions">
                    <button type="button" @click="toggleSchedulePublished(item)">
                      {{ item.status === 'published' ? '回待发' : '发布' }}
                    </button>
                    <select :value="day.key" @change="moveScheduleItemToDay(item, $event.target.value)">
                      <option v-for="target in weekScheduleView" :key="target.key" :value="target.key">{{ target.label }} {{ target.day }}日</option>
                    </select>
                  </div>
                </div>
              </div>
              <p v-else>留白</p>
            </article>
          </div>
          <div v-if="weekPrepublishQueue.length || weekReviewQueue.length" class="publish-week-lanes">
            <section>
              <div>
                <strong>发布前待补齐</strong>
                <span>{{ weekPrepublishQueue.length }} 个内容需要质检</span>
              </div>
              <article v-for="item in weekPrepublishQueue" :key="item.id">
                <span>{{ item.platform }} · {{ formatTime(item.plannedFor) }}</span>
                <strong>{{ item.title }}</strong>
                <button type="button" @click="markScheduleChecksDone(item)">一键完成质检</button>
              </article>
            </section>
            <section>
              <div>
                <strong>发布后待复盘</strong>
                <span>{{ weekReviewQueue.length }} 个内容等表现数据</span>
              </div>
              <article v-for="item in weekReviewQueue" :key="item.id">
                <span>{{ item.platform }} · {{ formatTime(item.plannedFor) }}</span>
                <strong>{{ item.title }}</strong>
                <button type="button" @click="copyReviewBrief(item)">复制复盘提纲</button>
              </article>
            </section>
          </div>
          <div v-if="publishSchedulePreview.length" class="publish-schedule-list">
            <article
              v-for="item in publishSchedulePreview"
              :key="item.id"
              :class="`is-${item.status}`"
            >
              <div>
                <span>{{ item.platform }} · {{ formatTime(item.plannedFor) }}</span>
                <strong>{{ item.title }}</strong>
                <em class="publish-pillar-chip">{{ pillarLabel(item.pillar) }}</em>
                <p>{{ item.body }}</p>
                <div class="publish-check-progress">
                  <i :style="{ width: `${store.getPublishChecklistProgress(item).percent}%` }" />
                </div>
                <div class="publish-date-row">
                  <label>
                    <span>日期</span>
                    <input
                      type="date"
                      :value="formatScheduleDateInput(item.plannedFor)"
                      @change="updateSchedulePlannedDate(item, $event.target.value)"
                    />
                  </label>
                  <label>
                    <span>时间</span>
                    <input
                      type="time"
                      :value="formatScheduleTimeInput(item.plannedFor)"
                      @change="updateSchedulePlannedTime(item, $event.target.value)"
                    />
                  </label>
                  <label>
                    <span>平台</span>
                    <select
                      :value="item.platform"
                      @change="store.updatePublishScheduleItem(item.id, { platform: $event.target.value })"
                    >
                      <option v-for="platform in quickPlatformOptions" :key="platform" :value="platform">{{ platform }}</option>
                    </select>
                  </label>
                </div>
                <select
                  class="publish-pillar-select"
                  :value="item.pillar"
                  @change="store.updatePublishScheduleItem(item.id, { pillar: $event.target.value })"
                >
                  <option v-for="pillar in store.contentPillars" :key="pillar.key" :value="pillar.key">
                    {{ pillar.label }} · 目标 {{ pillar.target }}
                  </option>
                </select>
                <div class="publish-checklist">
                  <label v-for="check in store.publishCheckItems" :key="check.key">
                    <input
                      type="checkbox"
                      :checked="item.checks?.[check.key]"
                      @change="store.updatePublishScheduleCheck(item.id, check.key, $event.target.checked)"
                    />
                    <span>{{ check.label }}</span>
                  </label>
                </div>
                <div class="post-review-panel">
                  <div class="post-review-panel__head">
                    <strong>发布后复盘</strong>
                    <span>表现 {{ store.getScheduleReviewScore(item).score }} · 互动率 {{ store.getScheduleReviewScore(item).engagementRate }}%</span>
                  </div>
                  <div class="post-review-metrics">
                    <label>
                      <span>阅读</span>
                      <input
                        type="number"
                        min="0"
                        :value="item.metrics?.views || ''"
                        @change="store.updatePublishScheduleMetric(item.id, 'views', $event.target.value)"
                      />
                    </label>
                    <label>
                      <span>互动</span>
                      <input
                        type="number"
                        min="0"
                        :value="item.metrics?.engagements || ''"
                        @change="store.updatePublishScheduleMetric(item.id, 'engagements', $event.target.value)"
                      />
                    </label>
                    <label>
                      <span>收藏</span>
                      <input
                        type="number"
                        min="0"
                        :value="item.metrics?.saves || ''"
                        @change="store.updatePublishScheduleMetric(item.id, 'saves', $event.target.value)"
                      />
                    </label>
                    <label>
                      <span>评论</span>
                      <input
                        type="number"
                        min="0"
                        :value="item.metrics?.comments || ''"
                        @change="store.updatePublishScheduleMetric(item.id, 'comments', $event.target.value)"
                      />
                    </label>
                  </div>
                  <textarea
                    class="post-review-note"
                    :value="item.reviewNote"
                    placeholder="记录为什么有效/没效果：标题、发布时间、选题角度、评论区反馈..."
                    @change="store.updatePublishScheduleItem(item.id, { reviewNote: $event.target.value })"
                  />
                  <select
                    class="post-review-select"
                    :value="item.reuseAction"
                    @change="store.updatePublishScheduleItem(item.id, { reuseAction: $event.target.value })"
                  >
                    <option value="">复用判断：待观察</option>
                    <option value="expand">扩写成长文/深度稿</option>
                    <option value="short-video">剪成短视频脚本</option>
                    <option value="series">做成系列选题</option>
                    <option value="archive">归档，不再复用</option>
                  </select>
                </div>
              </div>
              <div class="publish-schedule-actions">
                <button type="button" @click="copyScheduleItem(item)">复制</button>
                <button type="button" @click="copyPublishPackage(item)">复制发布包</button>
                <button type="button" @click="copyReviewBrief(item)">复制复盘</button>
                <button type="button" @click="createSecondTopic({ scheduleId: item.id }, true)">二次选题</button>
                <button type="button" @click="backflowScheduleItem(item)">回流素材</button>
                <button type="button" @click="backflowScheduleItem(item, true)">生成复用 Brief</button>
                <button
                  type="button"
                  @click="store.updatePublishScheduleItem(item.id, { status: item.status === 'published' ? 'planned' : 'published' })"
                >
                  {{ item.status === 'published' ? '回到待发' : '标记发布' }}
                </button>
                <button type="button" @click="store.removePublishScheduleItem(item.id)">移除</button>
              </div>
            </article>
          </div>
          <EmptyState
            v-else
            compact
            title="还没有发布排期"
            description="先拆成多平台文案，再把合适版本加入排期。"
          />
        </div>

        <div v-if="isPipelineWorkspaceVisible('growth') && secondTopicPreview.length" class="second-topic-card">
          <div class="second-topic-card__head">
            <div>
              <strong>复盘自动生成二次选题</strong>
              <span>根据已发布内容的表现分、复用判断和复盘备注，自动生成下一轮选题素材</span>
            </div>
            <em>{{ secondTopicPreview.length }} 条候选</em>
          </div>
          <div class="second-topic-list">
            <article v-for="candidate in secondTopicPreview" :key="candidate.id">
              <div>
                <span>{{ candidate.platform }} · {{ pillarLabel(candidate.pillar) }} · {{ candidate.reviewScore }}/100</span>
                <strong>{{ candidate.title }}</strong>
                <p>{{ candidate.reason }}</p>
              </div>
              <div class="second-topic-actions">
                <button type="button" @click="createSecondTopic(candidate)">加入素材</button>
                <button type="button" @click="createSecondTopic(candidate, true)">生成 Brief</button>
              </div>
            </article>
          </div>
        </div>
        <div v-if="isPipelineWorkspaceVisible('growth') && !secondTopicPreview.length" class="second-topic-card">
          <EmptyState
            compact
            title="还没有二次选题候选"
            description="先在发布排期里填写表现数据和复用判断，系统会从复盘里长出下一轮选题。"
          />
        </div>
      </GlassCard>

      <!-- 选题策划台 -->
      <GlassCard v-show="isPipelineWorkspaceVisible('compose')" class="!p-6 hover-lift card-accent-top" id="composeStudio">
        <p class="kicker">Compose</p>
        <h2 class="section-title mb-1">选题策划台</h2>
        <p class="section-copy mb-4">先确认内容类型，再固定资料要求、事实边界和写作角度。</p>

        <form @submit.prevent="doCompose" class="space-y-3">
          <div class="content-type-grid">
            <button
              v-for="type in contentTypes"
              :key="type.id"
              type="button"
              class="content-type-card"
              :class="{ 'content-type-card--active': store.composeForm.contentType === type.id }"
              @click="selectContentType(type)"
            >
              <span>{{ type.label }}</span>
              <strong>{{ type.title }}</strong>
              <small>{{ type.description }}</small>
            </button>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <template v-if="isCommodityAnalysis">
              <label>
                <span class="field-label">期货品种</span>
                <input v-model="store.composeForm.commodity" type="text" class="glass-input" placeholder="例如：纯碱 / 玻璃 / 螺纹钢" />
              </label>
              <label>
                <span class="field-label">时间范围</span>
                <select v-model="store.composeForm.commodityTimeRange" class="glass-input">
                  <option v-for="item in commodityTimeRanges" :key="item.value" :value="item.value">{{ item.label }}</option>
                </select>
              </label>
              <label>
                <span class="field-label">内容风格</span>
                <select v-model="store.composeForm.commodityStyle" class="glass-input">
                  <option v-for="item in commodityStyles" :key="item.value" :value="item.value">{{ item.label }}</option>
                </select>
              </label>
              <label>
                <span class="field-label">文章用途</span>
                <select v-model="store.composeForm.commodityUseCase" class="glass-input">
                  <option v-for="item in commodityUseCases" :key="item.value" :value="item.value">{{ item.label }}</option>
                </select>
              </label>
            </template>
            <label class="col-span-2">
              <span class="field-label">主题</span>
              <input v-model="store.composeForm.theme" type="text" class="glass-input" :placeholder="selectedContentType.themePlaceholder" />
            </label>
            <label>
              <span class="field-label">受众</span>
              <input v-model="store.composeForm.audience" type="text" class="glass-input" placeholder="短视频财经用户" />
            </label>
            <label>
              <span class="field-label">语气</span>
              <input v-model="store.composeForm.tone" type="text" class="glass-input" placeholder="清晰、专业、有判断力" />
            </label>
            <label>
              <span class="field-label">篇幅</span>
              <input v-model="store.composeForm.length" type="text" class="glass-input" placeholder="1200 字以内" />
            </label>
            <label>
              <span class="field-label">切入角度</span>
              <input v-model="store.composeForm.angle" type="text" class="glass-input" placeholder="盘面逻辑拆解" />
            </label>
            <label class="col-span-2">
              <span class="field-label">补充备注</span>
              <textarea v-model="store.composeForm.notes" class="glass-input resize-none h-14" placeholder="补充希望强调的数据、风险提示、风格禁忌等。" />
            </label>
          </div>

          <div class="research-options-grid">
            <label>
              <span class="field-label">资料来源</span>
              <select v-model="store.composeForm.sourceRequirement" class="glass-input">
                <option value="">按内容类型自动判断</option>
                <option value="latest-news">必须结合最新新闻</option>
                <option value="provided-materials">优先使用已给资料</option>
                <option value="framework-only">只生成研究框架</option>
              </select>
            </label>
            <label>
              <span class="field-label">事实要求</span>
              <select v-model="store.composeForm.factRequirement" class="glass-input">
                <option value="">标准核验</option>
                <option value="strict">严格区分事实/推断/观点</option>
                <option value="source-cited">尽量列出来源链接</option>
              </select>
            </label>
            <label>
              <span class="field-label">风险级别</span>
              <select v-model="store.composeForm.riskLevel" class="glass-input">
                <option value="low">低：常规内容</option>
                <option value="medium">中：涉及判断</option>
                <option value="high">高：财经/交易/政策</option>
              </select>
            </label>
          </div>

          <div class="compose-switch-row">
            <label class="inline-flex items-center gap-2.5 cursor-pointer select-none group">
              <div class="relative w-9 h-5 rounded-full transition-colors duration-200" :class="store.composeForm.needsLatestNews ? 'bg-cyan-500' : 'bg-slate-700'" @click="store.composeForm.needsLatestNews = !store.composeForm.needsLatestNews">
                <div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200" :class="store.composeForm.needsLatestNews ? 'translate-x-4' : 'translate-x-0.5'" />
              </div>
              <span class="text-sm text-secondary">抓取最新新闻资料</span>
            </label>
            <label class="inline-flex items-center gap-2.5 cursor-pointer select-none group">
              <div class="relative w-9 h-5 rounded-full transition-colors duration-200" :class="store.composeForm.needsFundamentalFramework ? 'bg-cyan-500' : 'bg-slate-700'" @click="store.composeForm.needsFundamentalFramework = !store.composeForm.needsFundamentalFramework">
                <div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200" :class="store.composeForm.needsFundamentalFramework ? 'translate-x-4' : 'translate-x-0.5'" />
              </div>
              <span class="text-sm text-secondary">加入基本面框架</span>
            </label>
            <label class="inline-flex items-center gap-2.5 cursor-pointer select-none group">
              <div class="relative w-9 h-5 rounded-full transition-colors duration-200" :class="store.composeForm.generateLayoutReady ? 'bg-cyan-500' : 'bg-slate-700'" @click="store.composeForm.generateLayoutReady = !store.composeForm.generateLayoutReady">
                <div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200" :class="store.composeForm.generateLayoutReady ? 'translate-x-4' : 'translate-x-0.5'" />
              </div>
              <span class="text-sm text-secondary">输出排版友好草稿</span>
            </label>
          </div>

          <!-- 自动生成封面开关 -->
          <label class="inline-flex items-center gap-2.5 cursor-pointer select-none group">
            <div class="relative w-9 h-5 rounded-full transition-colors duration-200" :class="store.composeForm.autoGenerateCover ? 'bg-yellow-500' : 'bg-slate-700'" @click="store.composeForm.autoGenerateCover = !store.composeForm.autoGenerateCover">
              <div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200" :class="store.composeForm.autoGenerateCover ? 'translate-x-4' : 'translate-x-0.5'" />
            </div>
            <span class="text-sm text-secondary">生成文章时同步生成封面</span>
          </label>

          <!-- API 配置 -->
          <div class="pipeline-config-grid pt-3" style="border-top: 1px solid var(--border-subtle);">
            <div class="pipeline-config-card">
              <span>文字端点</span>
              <strong>{{ store.serverState?.openaiBaseUrl || '等待服务端配置' }}</strong>
              <small>由服务端 `.env` 统一控制</small>
            </div>
            <div class="pipeline-config-card">
              <span>文字模型</span>
              <strong>{{ store.openaiModelBadge }}</strong>
              <small>固定使用 GPT-5.4</small>
            </div>
            <div class="pipeline-config-card">
              <span>图像模型</span>
              <strong>{{ store.providerLabel }}</strong>
              <small>统一走服务端 GPT 图像</small>
            </div>
          </div>

          <div class="flex justify-end">
            <p v-if="composeMessage" class="compose-feedback" :class="{ 'compose-feedback--error': composeError }">{{ composeMessage }}</p>
            <button type="submit" class="btn-primary px-5" :disabled="composeBusy || !canCompose">
              <span v-if="composeBusy" class="flex items-center gap-2">
                <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
                生成中…
              </span>
              <span v-else>{{ isCommodityAnalysis ? '生成品种解读' : '生成当前主题' }}</span>
            </button>
          </div>
        </form>
      </GlassCard>

      <!-- 创作增强器 -->
      <GlassCard v-show="isPipelineWorkspaceVisible('compose')" class="!p-5 hover-lift creator-enhancer card-accent-top">
        <div class="creator-enhancer__head">
          <div>
            <p class="kicker">Creator Skills</p>
            <h2 class="section-title text-base">创作增强器</h2>
            <p class="section-copy">先把外部 Codex Skills 变成平台内的安全工作流：不安装第三方代码，只投喂自有策略。</p>
          </div>
          <span class="meta-pill">第一批 6 个</span>
        </div>

        <div class="creator-enhancer__grid">
          <button
            v-for="tool in creatorEnhancers"
            :key="tool.id"
            type="button"
            class="creator-enhancer-card"
            @click="runCreatorEnhancer(tool)"
          >
            <span class="creator-enhancer-card__icon">{{ tool.icon }}</span>
            <strong>{{ tool.label }}</strong>
            <small>{{ tool.desc }}</small>
            <em>{{ tool.hint }}</em>
          </button>
        </div>
      </GlassCard>

      <!-- 模板库 + 生成摘要 -->
      <div v-show="isPipelineWorkspaceVisible('compose')" class="grid grid-cols-2 gap-4">
        <GlassCard class="!p-5 hover-lift" id="templateSection">
          <div class="flex items-center justify-between mb-3">
            <div>
              <p class="kicker">Templates</p>
              <h2 class="section-title text-base">选题模板库</h2>
            </div>
            <span class="meta-pill">{{ store.templates.length ? `${store.templates.length} 个` : '加载中' }}</span>
          </div>
          <div class="space-y-2 max-h-60 overflow-y-auto pr-1">
            <article v-for="tpl in store.templates" :key="tpl.id" class="glass-inset p-3 rounded-xl transition-all duration-150 cursor-pointer"
              :style="{ ...store.activeTemplateId === tpl.id && { background: 'var(--brand-dim)', borderColor: 'var(--brand-glow)' } }"
              @click="applyTemplate(tpl)">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <h3 class="text-sm font-semibold text-white truncate">{{ tpl.name }}</h3>
                  <p class="text-xs mt-0.5 line-clamp-2 text-tertiary">{{ tpl.summary }}</p>
                </div>
                <button class="btn-ghost-sm flex-shrink-0" @click.stop="applyTemplate(tpl)">套用</button>
              </div>
              <div class="flex gap-1.5 mt-2 flex-wrap">
                <span v-for="tag in [tpl.tone, tpl.audience, tpl.length].filter(Boolean)" :key="tag" class="text-[11px] rounded-full px-2 py-0.5" style="background: var(--brand-dim); color: var(--brand); border: 1px solid var(--brand-border);">{{ tag }}</span>
              </div>
            </article>
            <Transition name="fade">
              <EmptyState
                v-if="!store.templates.length"
                compact
                title="还没有标题模板"
                description="先输入主题并生成一次内容，后续可沉淀为可复用模板。"
              />
            </Transition>
          </div>
        </GlassCard>

        <GlassCard class="!p-5 hover-lift">
          <p class="kicker">Package</p>
          <h2 class="section-title text-base mb-3">生成结果摘要</h2>
          <div class="grid grid-cols-3 gap-2 mb-3">
            <div class="glass-inset p-3 rounded-xl">
              <p class="text-xs mb-1 text-tertiary">主题</p>
              <p class="text-sm font-semibold text-white truncate">{{ store.packageResult.theme || '未记录' }}</p>
            </div>
            <div class="glass-inset p-3 rounded-xl">
              <p class="text-xs mb-1 text-tertiary">类型</p>
              <p class="text-sm font-semibold text-white truncate">{{ packageContentTypeLabel }}</p>
            </div>
            <div class="glass-inset p-3 rounded-xl">
              <p class="text-xs mb-1 text-tertiary">模型</p>
              <p class="text-sm font-semibold text-white truncate">{{ store.packageResult.model || '-' }}</p>
            </div>
          </div>
          <div>
            <p class="text-xs mb-2 text-tertiary">关键词</p>
            <div class="flex flex-wrap gap-1.5">
              <span v-for="kw in store.packageResult.keywords" :key="kw" class="text-xs rounded-full px-2.5 py-0.5" style="background: var(--brand-dim); color: var(--brand); border: 1px solid var(--brand-border);">{{ kw }}</span>
              <span v-if="!store.packageResult.keywords.length" class="text-xs text-disabled">-</span>
            </div>
          </div>
          <div v-if="store.packageResult.researchBrief?.sources?.length" class="research-brief-box">
            <p class="text-xs mb-2 text-tertiary">最新资料</p>
            <article v-for="source in store.packageResult.researchBrief.sources.slice(0, 3)" :key="source.url || source.title" class="research-source-row">
              <a :href="source.url" target="_blank" rel="noreferrer">{{ source.title }}</a>
              <span>{{ source.provider || 'news' }}</span>
            </article>
          </div>
        </GlassCard>
      </div>

      <!-- 批量队列 -->
      <GlassCard v-show="isPipelineWorkspaceVisible('compose')" class="!p-6 hover-lift card-accent-top card-accent-warning" id="batchSection">
        <p class="kicker">Batch Queue</p>
        <h2 class="section-title mb-1">多主题批量生成队列</h2>
        <p class="section-copy mb-4">每行一个主题，入队时冻结当前模板和模型配置。</p>

        <div class="grid grid-cols-2 gap-4">
          <div class="space-y-3">
            <label>
              <span class="field-label">批量主题</span>
              <textarea v-model="batchThemesText" class="glass-input resize-none h-24" placeholder="每行输入一个主题" />
            </label>
            <div class="flex gap-2 flex-wrap">
              <button class="btn-secondary text-xs" @click="enqueueBatch">加入队列</button>
              <button class="btn-primary text-xs" :disabled="store.batchRunning" @click="runBatch">{{ store.batchRunning ? '运行中…' : '开始队列' }}</button>
              <button class="btn-ghost text-xs" @click="stopBatch">停止</button>
              <button class="btn-ghost text-xs" @click="clearBatch">清空</button>
            </div>
          </div>
          <div>
            <div class="grid grid-cols-3 gap-2 mb-2">
              <div v-for="s in batchStats" :key="s.label" class="glass-inset p-2 rounded-xl text-center">
                <p class="text-xs text-tertiary">{{ s.label }}</p>
                <p class="text-lg font-bold text-white">{{ s.value }}</p>
              </div>
            </div>
            <div class="flex items-center gap-2 mb-2">
              <span class="meta-pill" :class="store.batchRunning ? '!bg-emerald-500/10 !text-emerald-400 !border-emerald-500/20' : ''">
                {{ store.batchRunning ? '队列运行中' : '队列空闲' }}
              </span>
            </div>
            <div class="space-y-1.5 max-h-32 overflow-y-auto pr-1">
              <article v-for="item in store.batchQueue" :key="item.id" class="glass-inset p-2.5 rounded-xl text-xs">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-medium text-white truncate">{{ item.theme }}</span>
                  <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold flex-shrink-0" :class="{ 'bg-yellow-500/10 text-yellow-300': item.status === 'pending', 'bg-emerald-500/10 text-emerald-400': item.status === 'done', 'bg-rose-500/10 text-rose-400': item.status === 'failed', 'bg-amber-500/10 text-amber-400': item.status === 'running' }">{{ statusMap[item.status] || item.status }}</span>
                </div>
                <p v-if="item.message" class="mt-0.5 line-clamp-1 text-tertiary">{{ item.message }}</p>
              </article>
            </div>
          </div>
        </div>
      </GlassCard>

      <!-- 排版发布 -->
      <GlassCard v-show="isPipelineWorkspaceVisible('schedule')" class="!p-6 hover-lift card-accent-top card-accent-success" id="publishStudio">
        <p class="kicker">Publish</p>
        <h2 class="section-title mb-1">排版与发布</h2>
        <p class="section-copy mb-4">标题、摘要、正文和封面统一核对后提交。</p>

        <form @submit.prevent="doPublish" class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <label>
              <span class="field-label">标题 <span class="text-disabled font-normal">（{{ store.publishForm.title.length }} 字）</span></span>
              <input v-model="store.publishForm.title" type="text" class="glass-input" placeholder="生成后自动回填" />
            </label>
            <label>
              <span class="field-label">作者</span>
              <input v-model="store.publishForm.author" type="text" class="glass-input" placeholder="展示作者名" />
            </label>
            <label class="col-span-2">
              <span class="field-label">摘要 <span class="text-tertiary" style="font-weight: 400;">（{{ store.publishForm.digest.length }} 字）</span></span>
              <textarea v-model="store.publishForm.digest" class="glass-input resize-none h-14" placeholder="文章摘要" />
            </label>
          </div>
          <div class="grid grid-cols-3 gap-3 items-end pt-3" style="border-top: 1px solid var(--border-subtle);">
            <label>
              <span class="field-label">正文类型</span>
              <select v-model="store.publishForm.contentType" class="glass-input">
                <option value="markdown">Markdown</option>
                <option value="html">HTML</option>
              </select>
            </label>
            <label>
              <span class="field-label">正文文件</span>
              <input type="file" class="glass-input text-sm" @change="onContentFile" />
            </label>
            <label class="inline-flex items-center gap-2.5 cursor-pointer pb-2">
              <div class="relative w-9 h-5 rounded-full transition-colors duration-200" :class="store.publishForm.publishImmediately ? 'bg-yellow-500' : 'bg-slate-700'" @click="store.publishForm.publishImmediately = !store.publishForm.publishImmediately">
                <div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200" :class="store.publishForm.publishImmediately ? 'translate-x-4' : 'translate-x-0.5'" />
              </div>
              <span class="text-sm text-secondary">直接提交</span>
            </label>
          </div>
          <label>
            <span class="field-label">正文内容 <span class="text-disabled font-normal">（{{ store.publishForm.content.length }} 字）</span></span>
            <textarea v-model="store.publishForm.content" class="glass-input resize-none h-40 font-mono text-xs" placeholder="支持直接粘贴正文。" />
          </label>
          <div class="flex justify-end">
            <button type="button" class="btn-ghost px-4 mr-2" :disabled="!store.publishForm.content" @click="copyDraftToClipboard">复制 Markdown</button>
            <button type="button" class="btn-secondary px-4 mr-2" :disabled="!store.publishForm.content" @click="fillPublishFromPackage">标记为排版草稿</button>
            <p v-if="publishMessage || !publishCoverReady" class="compose-feedback" :class="{ 'compose-feedback--error': publishError || !publishCoverReady }">
              {{ publishMessage || '请先生成并绑定封面' }}
            </p>
            <button type="submit" class="btn-primary px-5" :disabled="publishBusy || !canPublish" :title="publishMissingReason || ''">
              <span v-if="publishBusy" class="flex items-center gap-2">
                <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
                提交中…
              </span>
              <span v-else>提交发布</span>
            </button>
          </div>
        </form>
      </GlassCard>
    </section>

    <!-- ═══ 右栏：运行追踪 ═══ -->
    <aside v-show="showPipelineRightRail" class="pipeline__right anim-stagger">
      <GlassCard v-show="isPipelineWorkspaceVisible('assets')" class="!p-5 hover-lift card-accent-top visual-distribution-card" id="visualStudio">
        <div class="visual-distribution-card__head">
          <div>
            <p class="kicker">Visual Distribution</p>
            <h2 class="section-title text-base">视觉分发工作台</h2>
            <p class="section-copy">把封面、正文配图和社交卡片放到发布前同一条链路里处理。</p>
          </div>
          <span class="meta-pill">{{ store.publishForm.generatedCoverPath ? '封面已绑定' : '待绑定封面' }}</span>
        </div>

        <div class="cover-preview-box" :class="{ 'cover-preview-box--ready': store.coverPreviewSrc }">
          <img v-if="store.coverPreviewSrc" :src="store.coverPreviewSrc" alt="封面预览" />
          <div v-else>
            <span>9:16</span>
            <strong>封面预览位</strong>
            <small>生成后会自动绑定到发布表单</small>
          </div>
        </div>

        <label class="visual-prompt-field">
          <span class="field-label">封面提示词</span>
          <textarea
            v-model="store.gptImagePrompt"
            class="glass-input resize-none h-24 text-xs"
            placeholder="生成文章后会自动回填，也可以手动写封面视觉方向。"
          />
        </label>

        <div class="visual-actions-row">
          <label>
            <span>比例</span>
            <select v-model="store.settings.gptImageAspectRatio" class="glass-input" @change="store.saveSettings()">
              <option v-for="item in visualAspectOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <button type="button" class="btn-primary" :disabled="coverBusy" @click="generateCover">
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
            <button type="button" @click="item.strategyId ? runVisualStrategy(item.strategyId) : generateCover()">
              {{ item.actionLabel }}
            </button>
          </article>
        </div>
      </GlassCard>

      <GlassCard v-show="isPipelineWorkspaceVisible('assets', 'growth')" class="!p-5 hover-lift card-accent-top followup-enhancer-card" id="followupStudio">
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
              @click="runFollowupProductWorkflow(workflow.key)"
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
            @click="runCreatorEnhancer(tool)"
          >
            <span>{{ tool.icon }}</span>
            <strong>{{ tool.label }}</strong>
            <small>{{ tool.desc }}</small>
          </button>
        </div>
      </GlassCard>

      <GlassCard v-show="isPipelineWorkspaceVisible('overview')" class="!p-5 hover-lift card-accent-top card-accent-info" id="opsStudio">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Operations</p>
            <h2 class="section-title text-base">运行追踪</h2>
          </div>
          <button class="btn-ghost-sm" @click="store.fetchHistory()">刷新</button>
        </div>

        <div v-if="store.activeTask" class="mb-3 p-3 rounded-xl glass-inset" :style="store.isRunning ? { background: 'var(--color-success-dim)', borderColor: 'var(--border-success)' } : undefined">
          <div class="flex items-center gap-2 mb-1">
            <span :class="store.isRunning ? 'status-dot-running' : 'status-dot-idle'" />
            <span class="text-xs font-semibold text-white">{{ store.taskLabelText(store.activeTask) }}</span>
            <span class="meta-pill ml-auto text-[11px]">{{ store.taskStatusLabel(store.activeTask.status) }}</span>
          </div>
          <p class="text-xs text-tertiary">{{ store.activeTask.message ?? '' }}</p>
        </div>

        <div class="space-y-2 max-h-96 overflow-y-auto pr-1">
          <article v-for="run in store.history" :key="run.id" class="glass-inset p-2.5 rounded-xl text-xs">
            <div class="flex items-start justify-between gap-2 mb-0.5">
              <div>
                <p class="capitalize text-tertiary">{{ run.kind || run.command || '任务' }}</p>
                <p class="font-semibold text-white">{{ run.title || run.theme || run.command || '-' }}</p>
              </div>
              <span class="px-2 py-0.5 rounded-full flex-shrink-0 font-semibold text-[11px]" :class="isRunSuccess(run) ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'">{{ isRunSuccess(run) ? '成功' : '失败' }}</span>
            </div>
            <p class="text-tertiary">{{ formatTime(run.createdAt || run.startedAt || run.id) }}</p>
            <p v-if="run.error" class="text-rose-400 mt-0.5 line-clamp-1">{{ run.error }}</p>
            <a v-if="run.screenshotPath" :href="run.screenshotPath" target="_blank" rel="noreferrer" class="text-yellow-400 mt-0.5 inline-block hover:underline">查看截图</a>
          </article>
          <Transition name="fade">
            <EmptyState
              v-if="!store.history.length"
              compact
              title="还没有运行追踪"
              description="完成选题生成或批量队列后，运行状态会自动留存在这里。"
            />
          </Transition>
        </div>
      </GlassCard>
    </aside>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick, watch } from 'vue'
import GlassCard from './ui/GlassCard.vue'
import EmptyState from './ui/EmptyState.vue'
import StatusBadge from './ui/StatusBadge.vue'
import WechatSessionPanel from './WechatSessionPanel.vue'
import { useAppStore } from '../stores/app.js'
import { findStrategyPreset } from '../services/aiStrategies.js'
import { authorizedFetch } from '../services/http.js'
import { openAiExtractStream } from '../services/aiStream.js'

const store = useAppStore()
onMounted(() => {
  store.loadCreatorWorkflow()
  nextTick(() => {
    const action = store.consumeQueuedCreatorAction()
    if (action) runNextAction(action)
  })
})

const composeBusy = ref(false)
const publishBusy = ref(false)
const batchThemesText = ref('')
const hotMaterialTitle = ref('')
const hotMaterialSource = ref('')
const hotMaterialText = ref('')
const hotMaterialCategory = ref('hotspot')
const hotMaterialPillar = ref('market-hotspot')
const hotMaterialValueScore = ref(3)
const materialSearchQuery = ref('')
const materialFilterCategory = ref('')
const materialFilterPillar = ref('')
const materialFilterStatus = ref('')
const materialFilterMinScore = ref(0)
const materialSortMode = ref('value')
const selectedMaterialIds = ref([])
const batchMaterialCategory = ref('')
const batchMaterialPillar = ref('')
const batchMaterialStatus = ref('')
const batchMaterialValueScore = ref('')
const selectedQuickScheduleSourceKey = ref('compose')
const selectedQuickScheduleDay = ref('')
const quickScheduleTime = ref('20:30')
const quickSchedulePlatform = ref('公众号摘要')
const quickSchedulePillar = ref('market-hotspot')
const crawlerKeyword = ref('')
const crawlerArticleLimit = ref(5)
const crawlerIncludeContent = ref(false)
const crawlerLoading = ref(false)
const crawlerResult = ref(null)
const crawlerError = ref('')
const hotspotQuery = ref('')
const hotspotCategory = ref('AI 工具')
const hotspotLimit = ref(8)
const hotspotLoading = ref(false)
const hotspotResult = ref(null)
const hotspotError = ref('')
const aiRecommendBusy = ref(false)
const aiRecommendRawText = ref('')
const aiRecommendError = ref('')
const composeMessage = ref('')
const composeError = ref(false)
const coverBusy = ref(false)
const coverMessage = ref('')
const coverError = ref(false)
const publishMessage = ref('')
const publishError = ref(false)
const followupMessage = ref('')
const followupError = ref(false)
const activePipelineWorkspace = ref('overview')

const statusMap = { pending: '待处理', running: '进行中', done: '已完成', failed: '失败' }
const nextActionList = computed(() => store.creatorNextActions)
const recentActionLogs = computed(() => store.creatorActionLogs.slice(0, 5))
const materialLibrarySummary = computed(() => store.materialLibrarySummary)
const filteredStructuredMaterials = computed(() => {
  const keyword = materialSearchQuery.value.trim().toLowerCase()
  const minScore = Number(materialFilterMinScore.value) || 0
  const list = store.structuredHotMaterials.filter(item => {
    if (materialFilterCategory.value && item.category !== materialFilterCategory.value) return false
    if (materialFilterPillar.value && item.pillar !== materialFilterPillar.value) return false
    if (materialFilterStatus.value && item.status !== materialFilterStatus.value) return false
    if (minScore && Number(item.valueScore) < minScore) return false
    if (!keyword) return true
    const haystack = [
      item.title,
      item.source,
      item.rawText,
      materialCategoryLabel(item.category),
      pillarLabel(item.pillar),
      materialStatusLabel(item.status),
      ...(item.tags || []),
    ].join(' ').toLowerCase()
    return haystack.includes(keyword)
  })
  return list.slice().sort((a, b) => {
    if (materialSortMode.value === 'recent') {
      return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
    }
    if (materialSortMode.value === 'title') {
      return a.title.localeCompare(b.title, 'zh-CN')
    }
    return (Number(b.valueScore) - Number(a.valueScore)) ||
      new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
  })
})
const structuredMaterialPreview = computed(() => filteredStructuredMaterials.value.slice(0, 12))
const selectedMaterialSet = computed(() => new Set(selectedMaterialIds.value))
const selectedMaterials = computed(() =>
  store.hotMaterials.filter(item => selectedMaterialSet.value.has(item.id))
)
const materialActiveFilterCount = computed(() =>
  [
    materialSearchQuery.value.trim(),
    materialFilterCategory.value,
    materialFilterPillar.value,
    materialFilterStatus.value,
    Number(materialFilterMinScore.value) || 0,
  ].filter(Boolean).length
)
const hasMaterialBatchPatch = computed(() =>
  Boolean(batchMaterialCategory.value || batchMaterialPillar.value || batchMaterialStatus.value || batchMaterialValueScore.value)
)
const weekScheduleView = computed(() => store.publishScheduleWeekView)
const quickPlatformOptions = ['公众号摘要', '视频号口播', '小红书笔记', '朋友圈短文']
const unscheduledPlatformDrafts = computed(() =>
  store.platformDrafts.filter(draft =>
    !store.publishSchedule.some(item => item.sourceDraftPlatform === draft.platform && item.title === draft.title)
  )
)
const quickScheduleSources = computed(() => {
  const composeTitle = store.publishForm.title || store.composeForm.theme || store.activeHotMaterial?.title || ''
  const sources = [
    {
      key: 'compose',
      type: 'compose',
      label: composeTitle ? `当前 Brief：${composeTitle}` : '当前 Brief/正文',
      title: composeTitle,
      platform: quickSchedulePlatform.value,
      body: store.publishForm.content || store.composeForm.notes || store.activeHotMaterial?.rawText || '',
      pillar: store.activeHotMaterial?.pillar || (store.composeForm.contentType === 'commodity-analysis' ? 'commodity-research' : quickSchedulePillar.value),
    },
  ]
  unscheduledPlatformDrafts.value.forEach((draft, index) => {
    sources.push({
      key: `draft-${index}-${draft.platform}`,
      type: 'draft',
      label: `${draft.platform}：${draft.title}`,
      title: draft.title,
      platform: draft.platform,
      body: draft.body,
      pillar: quickSchedulePillar.value,
      draft,
    })
  })
  return sources
})
const selectedQuickScheduleSource = computed(() =>
  quickScheduleSources.value.find(item => item.key === selectedQuickScheduleSourceKey.value) || quickScheduleSources.value[0] || null
)
const weeklyScheduleItems = computed(() => weekScheduleView.value.flatMap(day => day.items))
const weeklyScheduleStats = computed(() => {
  const items = weeklyScheduleItems.value
  const ready = items.filter(item => store.getPublishChecklistProgress(item).done === store.publishCheckItems.length).length
  const published = items.filter(item => item.status === 'published').length
  const needsReview = items.filter(item => item.status === 'published' && !store.getScheduleReviewScore(item).hasMetrics).length
  return { total: items.length, ready, published, needsReview }
})
const weekPrepublishQueue = computed(() =>
  weeklyScheduleItems.value
    .filter(item => item.status !== 'published' && store.getPublishChecklistProgress(item).done < store.publishCheckItems.length)
    .slice(0, 4)
)
const weekReviewQueue = computed(() =>
  weeklyScheduleItems.value
    .filter(item => item.status === 'published' && !store.getScheduleReviewScore(item).hasMetrics)
    .slice(0, 4)
)
const canQuickSchedule = computed(() =>
  Boolean(selectedQuickScheduleSource.value?.title || selectedQuickScheduleSource.value?.body) &&
  Boolean(selectedQuickScheduleDay.value || weekScheduleView.value.length) &&
  Boolean(quickScheduleTime.value)
)
watch(weekScheduleView, days => {
  if (!selectedQuickScheduleDay.value && days.length) {
    selectedQuickScheduleDay.value = days[0].key
  }
}, { immediate: true })
watch(selectedQuickScheduleSource, source => {
  if (!source) return
  if (source.platform) {
    quickSchedulePlatform.value = source.platform
    quickScheduleTime.value = getPlatformDefaultTime(source.platform)
  }
  if (source.pillar) quickSchedulePillar.value = source.pillar
})
const secondTopicPreview = computed(() => store.reviewSecondTopicCandidates.slice(0, 4))
const aiRecommendationPreview = computed(() => store.aiRecommendationDrafts.slice(0, 6))
const pipelineWorkspaceTabs = computed(() => [
  {
    key: 'overview',
    kicker: 'Overview',
    label: '总览',
    title: '一个人用的内容总控台',
    description: '先看下一步动作、今日执行结果和各工作区状态，再进入具体工作台处理。',
    badge: `${nextActionList.value.length} 个动作`,
  },
  {
    key: 'research',
    kicker: 'Research',
    label: '素材研究',
    title: '素材、热点和 AI 推荐集中处理',
    description: '结构化真实来源，筛出高价值素材，再把热点和栏目缺口转成可写选题。',
    badge: `${materialLibrarySummary.value.highValue} 条高价值`,
  },
  {
    key: 'compose',
    kicker: 'Compose',
    label: '创作生产',
    title: '从 Brief 到多平台拆稿',
    description: '选题策划、创作增强器、模板库、生成摘要和批量队列放在同一条生产线上。',
    badge: store.composeForm.theme ? 'Brief 就绪' : `${store.platformDrafts.length} 个拆稿`,
  },
  {
    key: 'schedule',
    kicker: 'Calendar',
    label: '排期发布',
    title: '发布排期和提交发布合并查看',
    description: '用周视图安排平台内容、补齐质检，再把排版发布表单放在同一个节奏里。',
    badge: `${weeklyScheduleStats.value.total} 个计划`,
  },
  {
    key: 'growth',
    kicker: 'Review',
    label: '复盘增长',
    title: '复盘结果自动回流二次选题',
    description: '看发布后表现、复用判断和二次选题候选，让好内容继续长出下一篇。',
    badge: `${secondTopicPreview.value.length} 条候选`,
  },
  {
    key: 'assets',
    kicker: 'Assets',
    label: '资产分发',
    title: '视觉、交付文件和后续策略独立处理',
    description: '封面、社交卡片、可交付文件和后续增强不再挤在主创作页面里。',
    badge: store.coverPreviewSrc ? '封面就绪' : '待视觉',
  },
])
const activePipelineWorkspaceMeta = computed(() =>
  pipelineWorkspaceTabs.value.find(item => item.key === activePipelineWorkspace.value) || pipelineWorkspaceTabs.value[0]
)
const showPipelineRightRail = computed(() =>
  ['overview', 'growth', 'assets'].includes(activePipelineWorkspace.value)
)
const crawlerArticles = computed(() => crawlerResult.value?.articles ?? [])
const crawlerAccounts = computed(() => crawlerResult.value?.accounts ?? [])
const crawlerSelectedAccount = computed(() => crawlerResult.value?.selectedAccount ?? null)
const hotspotItems = computed(() => hotspotResult.value?.items ?? hotspotResult.value?.data?.items ?? [])
const activeWechatLoginTask = computed(() => {
  const task = store.activeTask
  return ['login', 'wechat-login'].includes(task?.kind) && task?.status === 'running' ? task : null
})
const wechatSessionReady = computed(() => store.sessionStatus === '已就绪' && !activeWechatLoginTask.value)
const canRunCrawler = computed(() =>
  Boolean(crawlerKeyword.value.trim()) &&
  !crawlerLoading.value &&
  !store.isRunning &&
  wechatSessionReady.value
)
const crawlButtonText = computed(() => {
  if (activeWechatLoginTask.value) return '等待扫码'
  if (store.isRunning) return '任务运行中'
  if (crawlerLoading.value) return '抓取中...'
  return '抓取热点'
})
const visualAspectOptions = [
  { value: '9:16', label: '9:16 公众号封面' },
  { value: '1:1', label: '1:1 社交卡片' },
  { value: '4:3', label: '4:3 正文插图' },
  { value: '16:9', label: '16:9 视频封面' },
]
const creatorEnhancerIds = [
  'creator-topic-diagnostic',
  'creator-research-draft',
  'creator-humanizer-polish',
  'creator-hook-title-lab',
  'creator-illustration-brief',
  'creator-social-card-pack',
]
const followupEnhancerIds = [
  'creator-share-ppt-outline',
  'creator-html-card-workshop',
  'creator-library-deep-draft',
  'creator-ai-trend-frame',
]
const creatorEnhancerHints = {
  'creator-topic-diagnostic': '借鉴 dbskill 的诊断思路',
  'creator-research-draft': '借鉴 content-research-writer',
  'creator-humanizer-polish': '借鉴 Humanizer-zh',
  'creator-hook-title-lab': '标题、开头、金句一起跑',
  'creator-illustration-brief': '借鉴小黑插图工作流',
  'creator-social-card-pack': '借鉴社交卡片拆稿',
}

const contentTypes = [
  {
    id: 'hot-commentary',
    label: '热点',
    title: '热点快评',
    description: '当天事件、行业趋势、突发议题，快速成稿。',
    themePlaceholder: '例如：今天这个热点为什么值得普通人关注',
    defaults: {
      audience: '公众号读者、短视频财经用户',
      tone: '判断先行、清晰、有传播感',
      length: '900-1300 字',
      angle: '先给一句话观点，再拆事件和影响',
      sourceRequirement: 'latest-news',
      factRequirement: 'source-cited',
      riskLevel: 'medium',
      needsLatestNews: true,
      needsFundamentalFramework: false,
    },
  },
  {
    id: 'ai-explainer',
    label: 'AI',
    title: 'AI 更新解读',
    description: '模型、产品、工具和工作流变化的解释型文章。',
    themePlaceholder: '例如：某个 AI 工具更新后，对运营人有什么用',
    defaults: {
      audience: 'AI 工具用户、运营人、创作者',
      tone: '通俗、具体、重视落地',
      length: '1000-1500 字',
      angle: '解释变化是什么，再讲能怎么用',
      sourceRequirement: 'latest-news',
      factRequirement: 'strict',
      riskLevel: 'low',
      needsLatestNews: true,
      needsFundamentalFramework: false,
    },
  },
  {
    id: 'github-project',
    label: 'Git',
    title: 'GitHub 项目解读',
    description: '开源项目、AI 工具、开发效率项目的上手拆解。',
    themePlaceholder: '例如：这个 GitHub 热门项目解决了什么问题',
    defaults: {
      audience: '开发者、AI 工具爱好者、效率工具用户',
      tone: '实用、克制、有上手路径',
      length: '1000-1600 字',
      angle: '项目是什么、适合谁、怎么快速上手',
      sourceRequirement: 'provided-materials',
      factRequirement: 'source-cited',
      riskLevel: 'low',
      needsLatestNews: false,
      needsFundamentalFramework: false,
    },
  },
  {
    id: 'commodity-analysis',
    label: '期货',
    title: '期货品种解读',
    description: '结合最新消息与基本面框架，生成公众号草稿。',
    themePlaceholder: '例如：纯碱今天为什么波动加大',
    defaults: {
      audience: '财经内容读者、产业客户、交易复盘用户',
      tone: '专业、克制、事实和观点分开',
      length: '1200-1800 字',
      angle: '先给结论，再拆新闻、供需、库存、价格结构和风险',
      sourceRequirement: 'latest-news',
      factRequirement: 'strict',
      riskLevel: 'high',
      needsLatestNews: true,
      needsFundamentalFramework: true,
    },
  },
]

const commodityTimeRanges = [
  { value: 'today', label: '今日' },
  { value: 'last-3-days', label: '近 3 天' },
  { value: 'last-7-days', label: '近 7 天' },
  { value: 'this-week', label: '本周' },
]

const commodityStyles = [
  { value: 'quick', label: '快评' },
  { value: 'deep', label: '深度' },
  { value: 'beginner', label: '小白解释' },
  { value: 'trading-review', label: '交易复盘' },
]

const commodityUseCases = [
  { value: 'wechat-long', label: '公众号长文' },
  { value: 'short-video-script', label: '短视频口播' },
  { value: 'xiaohongshu-note', label: '小红书笔记' },
]

const selectedContentType = computed(() =>
  contentTypes.find(item => item.id === store.composeForm.contentType) ?? contentTypes[0]
)
const isCommodityAnalysis = computed(() => store.composeForm.contentType === 'commodity-analysis')
const canCompose = computed(() =>
  isCommodityAnalysis.value
    ? Boolean(store.composeForm.commodity.trim())
    : Boolean(store.composeForm.theme.trim())
)
const canSplitPlatforms = computed(() =>
  Boolean(store.publishForm.content?.trim() || store.composeForm.theme?.trim() || store.activeHotMaterial?.rawText)
)
const publishSchedulePreview = computed(() => store.publishScheduleSorted.slice(0, 6))
const pillarGapPreview = computed(() => store.contentPillarGaps.slice(0, 5))
const briefChecklist = computed(() => [
  { label: '主题已确定', ready: Boolean(store.composeForm.theme?.trim()) },
  { label: '受众已填写', ready: Boolean(store.composeForm.audience?.trim()) },
  { label: '角度已填写', ready: Boolean(store.composeForm.angle?.trim()) },
  { label: '事实边界已设置', ready: Boolean(store.composeForm.factRequirement || store.composeForm.sourceRequirement) },
  { label: '风险级别已确认', ready: Boolean(store.composeForm.riskLevel) },
])

function pillarLabel(key) {
  return store.contentPillars.find(item => item.key === key)?.label || '市场热点'
}

function materialCategoryLabel(key) {
  return store.materialCategories.find(item => item.key === key)?.label || '热点线索'
}

function materialStatusLabel(key) {
  return store.materialStatusOptions.find(item => item.key === key)?.label || '待筛选'
}

function materialValueLabel(value) {
  return store.materialValueLevels.find(item => item.value === Number(value))?.label || '可成稿'
}

function padDatePart(value) {
  return String(value).padStart(2, '0')
}

function formatScheduleDateInput(value) {
  const date = new Date(value || Date.now())
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`
}

function formatScheduleTimeInput(value) {
  const date = new Date(value || Date.now())
  if (Number.isNaN(date.getTime())) return '19:30'
  return `${padDatePart(date.getHours())}:${padDatePart(date.getMinutes())}`
}

function buildScheduleDateTime(dateKey, time = '19:30', fallback = Date.now()) {
  const [hour = '19', minute = '30'] = String(time || '19:30').split(':')
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))
    ? new Date(`${dateKey}T00:00:00`)
    : new Date(fallback || Date.now())
  date.setHours(Number(hour) || 19, Number(minute) || 0, 0, 0)
  return date.toISOString()
}

function getPlatformDefaultTime(platform) {
  if (platform === '公众号摘要') return '20:30'
  if (platform === '视频号口播') return '12:20'
  if (platform === '小红书笔记') return '21:10'
  if (platform === '朋友圈短文') return '18:40'
  return '19:30'
}

function updateSchedulePlannedDate(item, dateKey) {
  if (!item || !dateKey) return
  store.updatePublishScheduleItem(item.id, {
    plannedFor: buildScheduleDateTime(dateKey, formatScheduleTimeInput(item.plannedFor), item.plannedFor),
  })
}

function updateSchedulePlannedTime(item, time) {
  if (!item || !time) return
  store.updatePublishScheduleItem(item.id, {
    plannedFor: buildScheduleDateTime(formatScheduleDateInput(item.plannedFor), time, item.plannedFor),
  })
}

function moveScheduleItemToDay(item, dayKey) {
  if (!item || !dayKey) return
  store.updatePublishScheduleItem(item.id, {
    plannedFor: buildScheduleDateTime(dayKey, formatScheduleTimeInput(item.plannedFor), item.plannedFor),
  })
  composeMessage.value = `已挪到 ${dayKey}：${item.title}`
  composeError.value = false
}

function toggleSchedulePublished(item) {
  if (!item) return
  const nextStatus = item.status === 'published' ? 'planned' : 'published'
  store.updatePublishScheduleItem(item.id, { status: nextStatus })
  composeMessage.value = nextStatus === 'published' ? `已标记发布：${item.title}` : `已回到待发：${item.title}`
  composeError.value = false
}

function markScheduleChecksDone(item) {
  if (!item) return
  store.publishCheckItems.forEach(check => store.updatePublishScheduleCheck(item.id, check.key, true))
  composeMessage.value = `已完成发布前质检：${item.title}`
  composeError.value = false
}

function quickScheduleSelected() {
  const source = selectedQuickScheduleSource.value
  if (!source || !canQuickSchedule.value) return
  const dayKey = selectedQuickScheduleDay.value || weekScheduleView.value[0]?.key
  const item = store.addPublishScheduleItem({
    platform: source.platform || quickSchedulePlatform.value,
    title: source.title || store.composeForm.theme || '待命名内容',
    body: source.body || '',
    pillar: quickSchedulePillar.value || source.pillar,
    plannedFor: buildScheduleDateTime(dayKey, quickScheduleTime.value),
    sourceDraftPlatform: source.type === 'draft' ? source.platform : '',
  })
  if (!item) return
  composeMessage.value = `已安排：${item.platform} · ${formatTime(item.plannedFor)}`
  composeError.value = false
  selectedQuickScheduleSourceKey.value = 'compose'
}

function scheduleAllUnscheduledDrafts() {
  const days = weekScheduleView.value
  const drafts = unscheduledPlatformDrafts.value.slice()
  if (!days.length || !drafts.length) return
  drafts.forEach((draft, index) => {
    const day = days[index % days.length]
    store.addPublishScheduleItem({
      platform: draft.platform,
      title: draft.title,
      body: draft.body,
      pillar: quickSchedulePillar.value,
      plannedFor: buildScheduleDateTime(day.key, getPlatformDefaultTime(draft.platform)),
      sourceDraftPlatform: draft.platform,
    })
  })
  composeMessage.value = `已把 ${drafts.length} 个未排平台稿铺到本周`
  composeError.value = false
}

function isMaterialSelected(id) {
  return selectedMaterialSet.value.has(id)
}

function toggleMaterialSelection(id) {
  const next = new Set(selectedMaterialIds.value)
  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
  }
  selectedMaterialIds.value = Array.from(next)
}

function selectFilteredMaterials() {
  selectedMaterialIds.value = filteredStructuredMaterials.value.map(item => item.id)
}

function clearMaterialSelection() {
  selectedMaterialIds.value = []
}

function resetMaterialFilters() {
  materialSearchQuery.value = ''
  materialFilterCategory.value = ''
  materialFilterPillar.value = ''
  materialFilterStatus.value = ''
  materialFilterMinScore.value = 0
}

function clearMaterialBatchFields() {
  batchMaterialCategory.value = ''
  batchMaterialPillar.value = ''
  batchMaterialStatus.value = ''
  batchMaterialValueScore.value = ''
}

function buildMaterialBatchPatch() {
  const patch = {}
  if (batchMaterialCategory.value) patch.category = batchMaterialCategory.value
  if (batchMaterialPillar.value) patch.pillar = batchMaterialPillar.value
  if (batchMaterialStatus.value) patch.status = batchMaterialStatus.value
  if (batchMaterialValueScore.value !== '') patch.valueScore = Number(batchMaterialValueScore.value)
  return patch
}

function applyMaterialBatchPatch() {
  const ids = selectedMaterials.value.map(item => item.id)
  const patch = buildMaterialBatchPatch()
  if (!ids.length || !Object.keys(patch).length) return
  const updated = store.updateHotMaterials(ids, patch)
  composeMessage.value = `已整理 ${updated.length} 条素材`
  composeError.value = false
  clearMaterialSelection()
  clearMaterialBatchFields()
}

function archiveSelectedMaterials() {
  const ids = selectedMaterials.value.map(item => item.id)
  if (!ids.length) return
  const updated = store.updateHotMaterials(ids, { status: 'archive' })
  composeMessage.value = `已归档 ${updated.length} 条素材`
  composeError.value = false
  clearMaterialSelection()
  clearMaterialBatchFields()
}

function formatWeekDay(day) {
  return `${day.label} ${day.day}日`
}

function extractJsonArrayFromText(text) {
  const raw = String(text || '').trim()
  if (!raw) return []
  const fenceMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidates = [
    raw,
    fenceMatch?.[1],
    raw.match(/\[[\s\S]*\]/)?.[0],
  ].filter(Boolean)
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate)
      if (Array.isArray(parsed)) return parsed
      if (Array.isArray(parsed?.topics)) return parsed.topics
      if (Array.isArray(parsed?.items)) return parsed.items
    } catch { /* try next */ }
  }
  return []
}

function parseAiRecommendationText(text) {
  const jsonItems = extractJsonArrayFromText(text)
  if (jsonItems.length) return jsonItems
  const lines = String(text || '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
  const items = []
  for (const line of lines) {
    const match = line.match(/^(?:[-*]|\d+[\.、\)])\s*(.+)$/)
    if (!match) continue
    const content = match[1].replace(/\*\*/g, '').trim()
    if (content.length < 6) continue
    const [titlePart, ...rest] = content.split(/[｜|]/).map(part => part.trim()).filter(Boolean)
    items.push({
      title: titlePart.replace(/^标题[:：]/, '').slice(0, 80),
      angle: rest.join('；') || content,
      reason: rest.join('；') || '来自 AI 推荐结果，请人工核验事实后再发布。',
      sourceType: 'AI 推荐',
      valueScore: 4,
    })
    if (items.length >= 8) break
  }
  return items
}

async function readAiTextStream(res) {
  if (!res?.body) return ''
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let output = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed === 'data: [DONE]' || !trimmed.startsWith('data: ')) continue
      try {
        const json = JSON.parse(trimmed.slice(6))
        output += json.text ?? json.content ?? ''
      } catch { /* skip malformed chunks */ }
    }
  }
  return output
}

const packageContentTypeLabel = computed(() => {
  const typeId = store.packageResult.contentType || store.composeForm.contentType
  return contentTypes.find(item => item.id === typeId)?.title || '未记录'
})

const batchStats = computed(() => [
  { label: '待处理', value: store.batchPendingCount },
  { label: '进行中', value: store.batchRunningCount },
  { label: '已完成', value: store.batchDoneCount },
])
const creatorEnhancers = computed(() =>
  creatorEnhancerIds
    .map(id => findStrategyPreset(id))
    .filter(Boolean)
    .map(strategy => ({
      ...strategy,
      hint: creatorEnhancerHints[strategy.id] || '投喂 AI 助手继续处理',
    }))
)
const followupEnhancers = computed(() =>
  followupEnhancerIds
    .map(id => findStrategyPreset(id))
    .filter(Boolean)
)
const followupDraftState = computed(() => {
  const content = store.publishForm.content?.trim() || ''
  const paragraphs = splitDraftParagraphs(content)
  const title = (store.publishForm.title || store.composeForm.theme || store.packageResult.theme || '').trim()
  const digest = (store.publishForm.digest || paragraphs[0] || '').trim()
  const keywordList = normalizeKeywords(store.packageResult.keywords)
  return {
    title,
    content,
    digest,
    paragraphs,
    keywordList,
    ready: Boolean(title || content),
    hasCover: Boolean(getExportCoverSrc(store.coverPreviewSrc)),
  }
})
const followupProductWorkflows = computed(() => {
  const draft = followupDraftState.value
  return [
    {
      key: 'html-card',
      label: '导出 HTML 卡片页',
      detail: draft.ready
        ? `${draft.hasCover ? '已识别封面' : '用内置视觉占位'}，可生成单页分享卡片`
        : '先生成草稿或填写标题后再导出',
      ready: draft.ready,
      actionLabel: '下载 HTML',
    },
    {
      key: 'presentation-outline',
      label: '导出演示大纲',
      detail: draft.ready
        ? `已提取 ${Math.max(draft.paragraphs.length, 1)} 段内容，可生成 PPT 结构和口播稿`
        : '先生成正文，再导出演示结构',
      ready: draft.ready,
      actionLabel: '下载大纲',
    },
    {
      key: 'deep-draft-pack',
      label: '导出深稿资料包',
      detail: draft.ready
        ? `${getResearchSources().length || 0} 条已带入资料，整理采集缺口和证据矩阵`
        : '先生成主题或正文，再整理深稿资料包',
      ready: draft.ready,
      actionLabel: '下载资料包',
    },
    {
      key: 'trend-frame-pack',
      label: '导出热点框架包',
      detail: draft.ready
        ? '生成五段热点分析、平台表达版本和风险提示区'
        : '先生成主题或正文，再导出热点框架',
      ready: draft.ready,
      actionLabel: '下载框架',
    },
  ]
})
const visualChannelPlan = computed(() => {
  const draftLength = store.publishForm.content?.trim().length || 0
  const hasCover = Boolean(store.publishForm.generatedCoverPath || store.coverPreviewSrc)
  const hasPrompt = Boolean(store.gptImagePrompt?.trim())
  return [
    {
      key: 'cover',
      label: '公众号封面',
      detail: hasCover ? '已生成并绑定到发布表单' : hasPrompt ? '提示词已准备，可直接生成' : '等待文章或手写提示词',
      ready: hasCover,
      actionLabel: hasCover ? '重新生成' : '生成',
    },
    {
      key: 'illustration',
      label: '正文配图',
      detail: draftLength >= 600 ? '草稿足够拆 3-5 张正文图' : '先补足正文，再拆配图 brief',
      ready: draftLength >= 600,
      actionLabel: '拆配图',
      strategyId: 'creator-illustration-brief',
    },
    {
      key: 'cards',
      label: '小红书轮播',
      detail: draftLength >= 900 ? '可拆 6-8 张分发卡片' : '长文成型后再拆卡片',
      ready: draftLength >= 900,
      actionLabel: '拆卡片',
      strategyId: 'creator-social-card-pack',
    },
  ]
})
const publishCoverPath = computed(() => {
  const coverPath = String(store.publishForm.generatedCoverPath || '').trim()
  if (coverPath) return coverPath
  const previewSrc = String(store.coverPreviewSrc || '').trim()
  if (!previewSrc || /^(blob|data):/i.test(previewSrc)) return ''
  return previewSrc
})
const publishCoverReady = computed(() => Boolean(publishCoverPath.value))
const publishMissingReason = computed(() => {
  if (!store.publishForm.title.trim()) return '请先填写标题'
  if (!store.publishForm.content.trim()) return '请先填写正文内容'
  if (!publishCoverReady.value) return '请先生成并绑定封面'
  return ''
})
const canPublish = computed(() => !publishMissingReason.value)

function normalizeKeywords(keywords) {
  if (Array.isArray(keywords)) {
    return keywords.map(item => String(item || '').trim()).filter(Boolean)
  }
  if (typeof keywords === 'string') {
    return keywords.split(/[,，、\s]+/).map(item => item.trim()).filter(Boolean)
  }
  return []
}

function stripMarkdown(value = '') {
  return String(value)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[\s>*-]+/gm, '')
    .replace(/[*_`~|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function splitDraftParagraphs(value = '') {
  return String(value)
    .split(/\n{2,}|\r?\n(?=#{1,6}\s)|\r?\n(?=[-*]\s)|\r?\n(?=\d+\.)/)
    .map(stripMarkdown)
    .filter(Boolean)
}

function escapeHtml(value = '') {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  return String(value).replace(/[&<>"']/g, char => entities[char])
}

function uniqueLines(lines) {
  const seen = new Set()
  return lines.filter(line => {
    const key = line.slice(0, 80)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function pickInsightLines(content, limit = 5) {
  const paragraphs = splitDraftParagraphs(content)
  const sentences = stripMarkdown(content)
    .split(/[。！？!?；;]\s*/)
    .map(item => item.trim())
    .filter(item => item.length >= 10)
  return uniqueLines([...paragraphs, ...sentences])
    .map(item => item.length > 110 ? `${item.slice(0, 108)}…` : item)
    .slice(0, limit)
}

function makeExportFilename(title, suffix) {
  const base = String(title || '')
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 42)
    .toLowerCase()
  return `${base || `content-${new Date().toISOString().slice(0, 10)}`}-${suffix}`
}

function getExportCoverSrc(src = '') {
  const value = String(src || '').trim()
  if (!value || value.startsWith('blob:')) return ''
  if (value.startsWith('data:image/') || /^https?:\/\//i.test(value)) return value
  if (typeof window !== 'undefined' && value.startsWith('/')) {
    return `${window.location.origin}${value}`
  }
  return value
}

function getResearchSources() {
  const sources = store.packageResult.researchBrief?.sources
  if (!Array.isArray(sources)) return []
  return sources
    .map((item, index) => ({
      title: String(item?.title || `资料 ${index + 1}`).trim(),
      url: String(item?.url || '').trim(),
      provider: String(item?.provider || item?.source || 'news').trim(),
      publishedAt: String(item?.publishedAt || item?.date || '').trim(),
    }))
    .filter(item => item.title || item.url)
}

function downloadBlob(filename, content, type) {
  if (typeof document === 'undefined') return
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

function buildFollowupExportSource() {
  const draft = followupDraftState.value
  const title = draft.title || '未命名内容'
  const fallbackContent = [store.publishForm.digest, store.composeForm.notes, store.composeForm.angle]
    .filter(Boolean)
    .join('\n')
  const content = draft.content || fallbackContent || title
  const paragraphs = splitDraftParagraphs(content)
  const keywords = draft.keywordList.length
    ? draft.keywordList
    : normalizeKeywords([store.composeForm.commodity, store.composeForm.angle, selectedContentType.value?.title, store.composeForm.audience])
  const insights = pickInsightLines(content, 6)
  return {
    ready: draft.ready,
    title,
    digest: draft.digest || insights[0] || '这是一份由当前发布草稿生成的二次分发产物。',
    author: store.publishForm.author?.trim() || '内容运营团队',
    content,
    paragraphs: paragraphs.length ? paragraphs : [content],
    insights: insights.length ? insights : [title],
    keywords: keywords.slice(0, 6),
    researchSources: getResearchSources(),
    coverSrc: getExportCoverSrc(store.coverPreviewSrc),
    contentType: selectedContentType.value?.title || packageContentTypeLabel.value || '内容草稿',
    audience: store.composeForm.audience || '公众号读者',
    angle: store.composeForm.angle || '核心观点拆解',
    generatedAt: new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date()),
  }
}

function buildHtmlCardPage(source) {
  const keywords = source.keywords.length ? source.keywords : ['内容分发', '观点卡片', '公众号']
  const coverMarkup = source.coverSrc
    ? `<figure class="cover"><img src="${escapeHtml(source.coverSrc)}" alt="${escapeHtml(source.title)} 封面"></figure>`
    : `<div class="cover cover--placeholder"><span>${escapeHtml(source.contentType)}</span><strong>${escapeHtml(source.angle)}</strong><small>可直接作为分享卡片页打开</small></div>`
  const insightItems = source.insights.slice(0, 4).map(item => `<li>${escapeHtml(item)}</li>`).join('')
  const bodyParagraphs = source.paragraphs.slice(0, 6).map(item => `<p>${escapeHtml(item)}</p>`).join('')
  const keywordTags = keywords.map(item => `<span>${escapeHtml(item)}</span>`).join('')

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(source.title)} | 分享卡片</title>
  <style>
    :root {
      color-scheme: light;
      --ink: #152032;
      --muted: #64748b;
      --line: rgba(15, 23, 42, 0.12);
      --teal: #0f766e;
      --gold: #d97706;
      --paper: #fffaf0;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background:
        radial-gradient(circle at 12% 8%, rgba(20, 184, 166, 0.26), transparent 28%),
        radial-gradient(circle at 86% 0%, rgba(245, 158, 11, 0.28), transparent 28%),
        linear-gradient(145deg, #f8fafc, #fff7ed 54%, #ecfeff);
      color: var(--ink);
      font-family: "Noto Serif SC", "Source Han Serif SC", "Microsoft YaHei", serif;
    }
    .page {
      width: min(920px, calc(100vw - 28px));
      margin: 26px auto;
      padding: clamp(22px, 4vw, 42px);
      border: 1px solid rgba(255, 255, 255, 0.74);
      border-radius: 34px;
      background: rgba(255, 255, 255, 0.88);
      box-shadow: 0 30px 80px rgba(15, 23, 42, 0.16);
    }
    .hero {
      display: grid;
      grid-template-columns: minmax(0, 1.05fr) minmax(220px, 0.95fr);
      gap: clamp(18px, 4vw, 34px);
      align-items: stretch;
    }
    .eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 18px;
      padding: 6px 12px;
      border: 1px solid rgba(15, 118, 110, 0.16);
      border-radius: 999px;
      background: rgba(240, 253, 250, 0.9);
      color: var(--teal);
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    h1 {
      margin: 0;
      font-size: clamp(34px, 6vw, 62px);
      line-height: 1.03;
      letter-spacing: -0.06em;
    }
    .digest {
      margin: 20px 0 0;
      color: #334155;
      font-size: clamp(16px, 2.2vw, 20px);
      line-height: 1.72;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 22px;
    }
    .meta span,
    .tags span {
      display: inline-flex;
      padding: 6px 10px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.72);
      color: var(--muted);
      font-size: 12px;
      font-weight: 800;
    }
    .cover {
      min-height: 320px;
      overflow: hidden;
      border: 1px solid rgba(217, 119, 6, 0.2);
      border-radius: 28px;
      background:
        linear-gradient(145deg, rgba(255, 247, 237, 0.96), rgba(204, 251, 241, 0.68)),
        repeating-linear-gradient(135deg, rgba(217, 119, 6, 0.10) 0 10px, transparent 10px 20px);
    }
    .cover img {
      width: 100%;
      height: 100%;
      min-height: 320px;
      object-fit: cover;
      display: block;
    }
    .cover--placeholder {
      display: grid;
      place-content: center;
      gap: 12px;
      padding: 28px;
      text-align: center;
    }
    .cover--placeholder span {
      justify-self: center;
      padding: 5px 12px;
      border-radius: 999px;
      background: rgba(20, 184, 166, 0.13);
      color: var(--teal);
      font-size: 12px;
      font-weight: 950;
    }
    .cover--placeholder strong {
      font-size: clamp(26px, 4vw, 38px);
      line-height: 1.12;
    }
    .cover--placeholder small {
      color: var(--muted);
      font-weight: 800;
    }
    .section {
      margin-top: 30px;
      padding: 24px;
      border: 1px solid var(--line);
      border-radius: 26px;
      background: rgba(255, 255, 255, 0.66);
    }
    .section h2 {
      margin: 0 0 14px;
      color: var(--teal);
      font-size: 18px;
      letter-spacing: 0.08em;
    }
    .insights {
      margin: 0;
      padding-left: 20px;
    }
    .insights li {
      margin: 10px 0;
      line-height: 1.66;
      font-weight: 760;
    }
    .body-copy p {
      margin: 0 0 14px;
      color: #334155;
      font-size: 15px;
      line-height: 1.82;
    }
    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 18px;
    }
    .footer {
      margin-top: 22px;
      color: var(--muted);
      font-size: 12px;
      text-align: right;
    }
    @media (max-width: 720px) {
      .hero { grid-template-columns: 1fr; }
      .cover { min-height: 240px; }
      .page { border-radius: 24px; }
    }
  </style>
</head>
<body>
  <main class="page">
    <section class="hero">
      <div>
        <div class="eyebrow">Creator Card</div>
        <h1>${escapeHtml(source.title)}</h1>
        <p class="digest">${escapeHtml(source.digest)}</p>
        <div class="meta">
          <span>${escapeHtml(source.contentType)}</span>
          <span>${escapeHtml(source.audience)}</span>
          <span>${escapeHtml(source.author)}</span>
        </div>
      </div>
      ${coverMarkup}
    </section>
    <section class="section">
      <h2>核心看点</h2>
      <ol class="insights">${insightItems}</ol>
      <div class="tags">${keywordTags}</div>
    </section>
    <section class="section body-copy">
      <h2>长文摘录</h2>
      ${bodyParagraphs}
    </section>
    <footer class="footer">Generated by 内容运营工作台 · ${escapeHtml(source.generatedAt)}</footer>
  </main>
</body>
</html>`
}

function markdownList(items, fallback = '- 待补充') {
  const list = items.filter(Boolean)
  if (!list.length) return fallback
  return list.map(item => `- ${item}`).join('\n')
}

function buildPresentationOutline(source) {
  const insights = source.insights.slice(0, 5)
  const paragraphOne = source.paragraphs[0] || source.digest
  const paragraphTwo = source.paragraphs[1] || insights[1] || source.digest
  const keywords = source.keywords.length ? source.keywords.join('、') : '内容运营、公众号、二次分发'
  const slideSections = [
    ['01 封面', [`标题：${source.title}`, `副标题：${source.digest}`]],
    ['02 一句话结论', [insights[0] || source.digest, `受众：${source.audience}`]],
    ['03 背景和问题', [paragraphOne, '说明这个议题为什么现在值得被讨论。']],
    ['04 关键变化', [paragraphTwo, '把事实、判断和推断分开放置，避免混在一起。']],
    ['05 影响拆解', [insights[2] || '从用户、平台、行业或交易链路三个角度拆影响。']],
    ['06 可执行建议', [insights[3] || '给出 2-3 个马上可以执行的动作。']],
    ['07 风险和边界', ['标明数据时点、资料来源、观点前提和不确定性。']],
    ['08 收束页', [`用 ${keywords} 做标签，回到开头结论。`]],
  ]
  const slideMarkdown = slideSections
    .map(([title, points]) => `### ${title}\n${points.map(point => `- ${point}`).join('\n')}`)
    .join('\n\n')
  const talkTrack = insights
    .slice(0, 4)
    .map((item, index) => `${index + 1}. ${item}`)
    .join('\n')

  return `# ${source.title}｜分享/PPT 大纲

生成时间：${source.generatedAt}
内容类型：${source.contentType}
目标受众：${source.audience}
建议标签：${keywords}

## 核心主张

${source.digest}

## 8 页结构

${slideMarkdown}

## 3-5 分钟口播稿

${talkTrack}

## 视觉建议

- 封面：保留大标题和一个强视觉锚点，避免在图片里塞正文。
- 正文页：每页只放一个观点，配 1 个数据、流程或对比关系。
- 收束页：放行动清单、风险提示和关注引导。

## 发布前检查

- 事实、推断、观点是否分开。
- 涉及财经、交易或政策内容时，是否补充风险提示。
- 标题、摘要、封面和正文主张是否一致。
- 是否可以继续拆成小红书轮播、朋友圈短卡或公众号封面 brief。
`
}

function buildDeepDraftPack(source) {
  const insights = source.insights.slice(0, 5)
  const sourceLines = source.researchSources.length
    ? source.researchSources.map((item, index) => {
      const provider = item.provider ? `｜${item.provider}` : ''
      const date = item.publishedAt ? `｜${item.publishedAt}` : ''
      const url = item.url ? `｜${item.url}` : ''
      return `${index + 1}. ${item.title}${provider}${date}${url}`
    }).join('\n')
    : '暂无已带入来源。请优先补充原始报道、政策文件、数据表、访谈或行业报告。'
  const evidenceRows = insights.map((item, index) => (
    `| ${index + 1} | ${item} | 待绑定来源 | 待判断 | 需要人工核验 |`
  )).join('\n')
  const sectionPlan = [
    ['开头：提出问题', source.digest],
    ['背景：为什么现在讨论', source.paragraphs[0] || '补充事件背景、时间线和直接触发因素。'],
    ['主体一：事实层', '只放已核验信息、来源链接和时间点。'],
    ['主体二：判断层', insights[1] || '解释这些事实意味着什么，并写明判断前提。'],
    ['主体三：反方视角', '补充不同观点、失败案例或数据反证。'],
    ['结尾：可执行结论', insights[2] || '回到读者最关心的行动建议。'],
  ].map(([title, detail]) => `### ${title}\n\n${detail}`).join('\n\n')

  return `# ${source.title}｜深稿资料包

生成时间：${source.generatedAt}
内容类型：${source.contentType}
目标受众：${source.audience}

## 深稿要回答的核心问题

${source.digest}

## 已带入资料来源

${sourceLines}

## 资料库待补清单

- 原始事实：事件时间线、官方公告、原始发布页、第一手报道。
- 数据证据：关键指标、历史对比、样本范围、数据口径和更新时间。
- 案例材料：至少 2 个正向案例、1 个反向案例或失败样本。
- 专家/用户声音：访谈、评论、社区反馈或从业者观点。
- 反方观点：可能推翻主判断的证据、限制条件和争议点。

## 深稿结构建议

${sectionPlan}

## 证据矩阵

| # | 观点/段落 | 需要绑定的证据 | 事实/推断/观点 | 核验状态 |
|---|---|---|---|---|
${evidenceRows || '| 1 | 待补观点 | 待绑定来源 | 待判断 | 需要人工核验 |'}

## 采集优先级

- P0：补齐直接影响主结论的事实来源，不足时不要写成确定结论。
- P1：补齐数据口径、样本范围和反方材料，让深稿更抗质疑。
- P2：补齐视觉素材、案例截图和可做卡片的金句。

## 写作边界

- 没有来源的内容只能写为“推测/可能/待观察”，不能写成事实。
- 涉及财经、交易、政策或产品能力时，必须标注时间点和适用范围。
- 如果资料不足，优先输出研究问题和采集路线，不要强行拉满结论。
`
}

function buildTrendFramePack(source) {
  const insights = source.insights.slice(0, 5)
  const isAiTopic = /ai|人工智能|模型|工具|智能|大模型/i.test(`${source.title} ${source.contentType} ${source.keywords.join(' ')}`)
  const topicType = isAiTopic ? 'AI/工具/模型热点' : `${source.contentType} 热点`
  const platformVersions = [
    ['公众号', `标题走信息增量：${source.title}。正文先解释发生了什么，再给出边界和行动建议。`],
    ['小红书', `${source.title}：用 5 张卡讲清楚“变化、影响、怎么用、别踩坑、下一步”。`],
    ['朋友圈', `${insights[0] || source.digest} 这类热点值得看，但更重要的是弄清事实边界和可执行动作。`],
  ].map(([platform, copy]) => `- ${platform}：${copy}`).join('\n')
  const fivePartFrame = [
    ['发生了什么', source.paragraphs[0] || source.digest],
    ['为什么重要', insights[1] || '说明它改变了成本、效率、风险、分发或用户行为中的哪一环。'],
    ['影响谁', `主要影响：${source.audience}；次级影响需要继续用资料验证。`],
    ['短期怎么用', insights[2] || '给出 2-3 个马上能尝试的使用场景或运营动作。'],
    ['长期看什么', insights[3] || '观察产品迭代、商业模式、监管、数据质量和用户反馈。'],
  ].map(([title, detail]) => `### ${title}\n\n${detail}`).join('\n\n')

  return `# ${source.title}｜热点框架包

生成时间：${source.generatedAt}
热点类型：${topicType}
目标受众：${source.audience}

## 一句话判断

${source.digest}

## 五段分析框架

${fivePartFrame}

## 平台表达版本

${platformVersions}

## 标题方向

${markdownList([
    `${source.title}，真正值得关注的不是热闹，而是这几个变化`,
    `这件事对${source.audience}有什么用？先看清 5 个边界`,
    `别急着跟风：${source.title}的事实、推断和风险`,
  ])}

## 风险提示区

- 事实滞后：热点变化很快，发布前需要确认最新时间点。
- 样本不足：不要把个别案例写成普遍规律。
- 商业宣传：区分官方宣传、媒体转述、用户实测和独立判断。
- 政策不确定：涉及监管、财经或平台规则时，不做确定性承诺。

## 下一步分发动作

- 先用公众号长文承接完整逻辑。
- 再拆一版小红书轮播，只保留关键判断和避坑提醒。
- 最后用朋友圈短卡做一句话观点和链接引导。
`
}

function exportHtmlCardPage() {
  const source = buildFollowupExportSource()
  if (!source.ready) {
    followupMessage.value = '先生成草稿或填写标题，再导出 HTML 卡片页'
    followupError.value = true
    return
  }
  const html = buildHtmlCardPage(source)
  downloadBlob(makeExportFilename(source.title, 'share-card.html'), html, 'text/html;charset=utf-8')
  followupMessage.value = '已生成 HTML 卡片页，可直接打开预览或转发给同事'
  followupError.value = false
}

function exportPresentationOutline() {
  const source = buildFollowupExportSource()
  if (!source.ready) {
    followupMessage.value = '先生成正文，再导出演示大纲'
    followupError.value = true
    return
  }
  const markdown = buildPresentationOutline(source)
  downloadBlob(makeExportFilename(source.title, 'presentation-outline.md'), markdown, 'text/markdown;charset=utf-8')
  followupMessage.value = '已生成演示大纲 Markdown，包含 8 页结构和口播稿'
  followupError.value = false
}

function exportDeepDraftPack() {
  const source = buildFollowupExportSource()
  if (!source.ready) {
    followupMessage.value = '先生成主题或正文，再导出深稿资料包'
    followupError.value = true
    return
  }
  const markdown = buildDeepDraftPack(source)
  downloadBlob(makeExportFilename(source.title, 'deep-draft-pack.md'), markdown, 'text/markdown;charset=utf-8')
  followupMessage.value = '已生成深稿资料包，包含来源、证据矩阵和采集优先级'
  followupError.value = false
}

function exportTrendFramePack() {
  const source = buildFollowupExportSource()
  if (!source.ready) {
    followupMessage.value = '先生成主题或正文，再导出热点框架包'
    followupError.value = true
    return
  }
  const markdown = buildTrendFramePack(source)
  downloadBlob(makeExportFilename(source.title, 'trend-frame-pack.md'), markdown, 'text/markdown;charset=utf-8')
  followupMessage.value = '已生成热点框架包，包含五段分析和三平台表达版本'
  followupError.value = false
}

function runFollowupProductWorkflow(key) {
  if (key === 'html-card') {
    exportHtmlCardPage()
    return
  }
  if (key === 'presentation-outline') {
    exportPresentationOutline()
    return
  }
  if (key === 'deep-draft-pack') {
    exportDeepDraftPack()
    return
  }
  if (key === 'trend-frame-pack') {
    exportTrendFramePack()
    return
  }
  followupMessage.value = '未知产物工作流'
  followupError.value = true
}

function inferMaterialTitle(text) {
  return text
    .split(/\r?\n/)
    .map(line => line.trim())
    .find(Boolean)
    ?.slice(0, 36) || '未命名热点素材'
}

function addHotMaterial() {
  const rawText = hotMaterialText.value.trim()
  const title = hotMaterialTitle.value.trim() || inferMaterialTitle(rawText)
  const material = store.addHotMaterial({
    title,
    source: hotMaterialSource.value,
    rawText,
    category: hotMaterialCategory.value,
    pillar: hotMaterialPillar.value,
    valueScore: hotMaterialValueScore.value,
  })
  if (!material) {
    composeMessage.value = '请先粘贴素材内容或标题'
    composeError.value = true
    return
  }
  hotMaterialTitle.value = ''
  hotMaterialSource.value = ''
  hotMaterialText.value = ''
  composeMessage.value = '热点素材已加入素材箱'
  composeError.value = false
}

async function runHotspotCrawler() {
  const keyword = crawlerKeyword.value.trim()
  if (!keyword) {
    composeMessage.value = '请先输入公众号名称或关键词'
    composeError.value = true
    return
  }
  if (!wechatSessionReady.value) {
    composeMessage.value = '请先完成公众号登录，再抓取真实热点来源'
    composeError.value = true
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
        accountLimit: 4,
        articleLimit: crawlerArticleLimit.value,
        includeContent: crawlerIncludeContent.value,
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || `HTTP ${res.status}`)
    }
    crawlerResult.value = json.data || null
    composeMessage.value = crawlerArticles.value.length
      ? `已抓取 ${crawlerArticles.value.length} 篇文章，可一键入库`
      : crawlerAccounts.value.length
        ? '已找到匹配账号，但暂未抓到文章'
        : '没有检索到匹配公众号'
    composeError.value = false
  } catch (error) {
    crawlerError.value = error.message || String(error)
    composeMessage.value = `热点抓取失败：${crawlerError.value}`
    composeError.value = true
  } finally {
    crawlerLoading.value = false
    await store.fetchState()
  }
}

function importCrawlerArticles() {
  const imported = store.addWechatArticlesToMaterials(crawlerArticles.value, crawlerSelectedAccount.value)
  composeMessage.value = imported.length
    ? `已入库 ${imported.length} 条公众号热点素材`
    : '没有新增素材，可能已经入库过'
  composeError.value = imported.length === 0
}

async function fetchHotspotSources() {
  const query = hotspotQuery.value.trim() || hotspotCategory.value.trim()
  if (!query) {
    composeMessage.value = '请先输入热点关键词或选择分类'
    composeError.value = true
    return
  }
  hotspotLoading.value = true
  hotspotError.value = ''
  try {
    const params = new URLSearchParams({
      q: query,
      category: hotspotCategory.value,
      limit: String(hotspotLimit.value || 8),
    })
    const res = await authorizedFetch(`/api/new-media/hotspots?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || `HTTP ${res.status}`)
    }
    hotspotResult.value = json.data || json
    composeMessage.value = hotspotItems.value.length
      ? `已聚合 ${hotspotItems.value.length} 条热点源，可一键入库`
      : '热点源暂时没有返回结果'
    composeError.value = hotspotItems.value.length === 0
  } catch (error) {
    hotspotError.value = error.message || String(error)
    composeMessage.value = `热点源聚合失败：${hotspotError.value}`
    composeError.value = true
  } finally {
    hotspotLoading.value = false
  }
}

function importHotspotSources() {
  const imported = store.addHotspotSourcesToMaterials(hotspotItems.value, { category: hotspotCategory.value })
  composeMessage.value = imported.length
    ? `已入库 ${imported.length} 条聚合热点素材`
    : '没有新增热点素材，可能已经入库过'
  composeError.value = imported.length === 0
}

async function copyHotspotAiPrompt() {
  try {
    await navigator.clipboard.writeText(store.hotspotAiRecommendationPrompt)
    composeMessage.value = '已复制热点/AI 推荐提示词'
    composeError.value = false
  } catch {
    composeMessage.value = '复制 AI 推荐提示词失败，请手动选中文本'
    composeError.value = true
  }
}

async function generateAiRecommendations() {
  if (aiRecommendBusy.value) return
  aiRecommendBusy.value = true
  aiRecommendError.value = ''
  aiRecommendRawText.value = ''
  composeMessage.value = '正在生成 AI 推荐草案...'
  composeError.value = false
  try {
    const prompt = [
      store.hotspotAiRecommendationPrompt,
      '',
      '请只输出 JSON 数组，不要输出 Markdown。数组元素字段：',
      '{ "title": "选题标题", "pillar": "market-hotspot|ai-tools|commodity-research|creator-method|community-story", "platform": "公众号摘要|视频号口播|小红书笔记|朋友圈短文", "angle": "切入角度", "reason": "推荐理由", "sourceType": "真实素材|复盘推断|栏目缺口", "factNeeds": ["待核验事实1"], "tags": ["标签"], "valueScore": 1-5 }',
    ].join('\n')
    const res = await openAiExtractStream({
      prompt,
      context: {
        scene: 'investment',
        activePage: 'pipeline',
        pageLabel: '发布流水线',
        strategy: { id: 'creator-ai-trend-frame', label: 'AI 热点推荐入库' },
      },
    })
    const text = await readAiTextStream(res)
    aiRecommendRawText.value = text
    const drafts = parseAiRecommendationText(text)
    store.setAiRecommendationDrafts(drafts.map(item => ({ ...item, rawText: text })))
    composeMessage.value = drafts.length
      ? `已生成 ${drafts.length} 条 AI 推荐草案，可入库或生成 Brief`
      : 'AI 已返回内容，但未解析出结构化候选，可复制原文查看'
    composeError.value = drafts.length === 0
  } catch (error) {
    aiRecommendError.value = error.message || String(error)
    composeMessage.value = `AI 推荐生成失败：${aiRecommendError.value}`
    composeError.value = true
  } finally {
    aiRecommendBusy.value = false
  }
}

function runHotspotAiRecommendation() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('copilot:feed-strategy', {
    detail: {
      strategyId: 'creator-ai-trend-frame',
      contextText: store.hotspotAiRecommendationPrompt,
    },
  }))
  composeMessage.value = '已把素材库、排期和复盘数据发送给 AI 助手'
  composeError.value = false
}

function addAiRecommendationDraft(draft, applyToCompose = false) {
  const material = store.addAiRecommendationToMaterial(draft?.id, { applyToCompose })
  if (!material) {
    composeMessage.value = '推荐草案入库失败，请重新生成或手动添加'
    composeError.value = true
    return
  }
  if (applyToCompose) {
    scrollToComposeStudio()
    composeMessage.value = `已生成 AI 推荐 Brief：${material.title}`
  } else {
    composeMessage.value = `已加入素材库：${material.title}`
  }
  composeError.value = false
}

function applyActiveMaterial() {
  if (!store.activeHotMaterial) return
  selectContentType(contentTypes.find(item => item.id === 'hot-commentary'))
  store.applyHotMaterialToCompose(store.activeHotMaterial)
  composeMessage.value = '已生成选题 Brief，并带入下方选题策划台'
  composeError.value = false
}

function setPipelineWorkspace(key) {
  if (!pipelineWorkspaceTabs.value.some(item => item.key === key)) return
  activePipelineWorkspace.value = key
}

function isPipelineWorkspaceVisible(...keys) {
  return keys.includes(activePipelineWorkspace.value)
}

function scrollToWorkspaceTarget(key, selector) {
  setPipelineWorkspace(key)
  nextTick(() => {
    document.querySelector(selector)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}

function scrollToComposeStudio() {
  scrollToWorkspaceTarget('compose', '#composeStudio')
}

function summarizeForPlatform(content, limit = 90) {
  const cleaned = stripMarkdown(content).replace(/\s+/g, ' ').trim()
  return cleaned.length > limit ? `${cleaned.slice(0, limit)}...` : cleaned
}

function generatePlatformDrafts() {
  const title = store.publishForm.title || store.composeForm.theme || store.activeHotMaterial?.title || '待命名选题'
  const source = store.publishForm.content || store.composeForm.notes || store.activeHotMaterial?.rawText || title
  const summary = summarizeForPlatform(source, 110)
  const angle = store.composeForm.angle || '先给结论，再讲为什么值得关注'
  const keywords = store.packageResult.keywords?.length
    ? store.packageResult.keywords.slice(0, 4)
    : uniqueLines([store.composeForm.commodity, store.composeForm.contentType, store.composeForm.audience]).filter(Boolean)

  store.setPlatformDrafts([
    {
      platform: '公众号摘要',
      title,
      body: `${summary}\n\n角度：${angle}`,
    },
    {
      platform: '视频号口播',
      title: `30 秒讲清：${title}`,
      body: `开场：这件事真正值得看的不是热闹，而是它背后的变化。\n正文：${summary}\n收束：你可以先记住一句话，${angle}。`,
    },
    {
      platform: '小红书笔记',
      title: `${title}｜3 个看点`,
      body: `看点 1：事件本身是什么\n看点 2：它为什么突然被讨论\n看点 3：普通创作者/运营人能怎么用\n\n${keywords.map(item => `#${item}`).join(' ')}`,
    },
    {
      platform: '朋友圈短文',
      title: title.slice(0, 24),
      body: `${summary}\n\n我更关心的是：${angle}。`,
    },
  ])
  composeMessage.value = '已拆成 4 个平台版本，可复制后进入排期'
  composeError.value = false
}

async function copyPlatformDraft(draft) {
  const text = `${draft.title}\n\n${draft.body}`
  try {
    await navigator.clipboard.writeText(text)
    composeMessage.value = `已复制：${draft.platform}`
    composeError.value = false
  } catch {
    composeMessage.value = '复制失败，请手动选中文案'
    composeError.value = true
  }
}

async function copyHandoffText() {
  try {
    await navigator.clipboard.writeText(store.creatorHandoffText)
    composeMessage.value = '今日交接单已复制'
    composeError.value = false
  } catch {
    composeMessage.value = '复制交接单失败，请手动选中文本'
    composeError.value = true
  }
}

function schedulePlatformDraft(draft) {
  const item = store.addPlatformDraftToSchedule(draft)
  if (!item) return
  composeMessage.value = `已加入排期：${item.platform} · ${formatTime(item.plannedFor)}`
  composeError.value = false
}

function scrollToCreatorWorkflow() {
  scrollToWorkspaceTarget('research', '.creator-flow-card')
}

function scrollToPublishSchedule() {
  scrollToWorkspaceTarget('schedule', '.publish-schedule-card')
}

function recordActionResult(action, detail) {
  const fallback = nextActionList.value.find(item => item.key === action.key)
  store.addCreatorActionLog({
    stage: action.stage || fallback?.stage,
    title: action.title || fallback?.title,
    detail: detail || composeMessage.value || action.detail || fallback?.detail,
  })
}

function runNextAction(action) {
  if (!action) return

  if (action.key === 'collect-material') {
    scrollToCreatorWorkflow()
    composeMessage.value = '先把热点、链接或评论区观点放进素材箱'
    composeError.value = false
    recordActionResult(action, '已定位到热点素材箱，等待补充素材')
    return
  }

  if (action.key === 'generate-brief') {
    if (action.payload?.materialId) store.selectHotMaterial(action.payload.materialId)
    applyActiveMaterial()
    recordActionResult(action, '已把当前素材提炼为选题 Brief')
    return
  }

  if (action.key === 'compose-main-draft') {
    scrollToComposeStudio()
    composeMessage.value = 'Brief 已就绪，可以在选题策划台生成主稿'
    composeError.value = false
    recordActionResult(action, '已定位到选题策划台，等待生成主稿')
    return
  }

  if (action.key === 'split-platforms') {
    generatePlatformDrafts()
    recordActionResult(action, '已拆成公众号、视频号、小红书和朋友圈版本')
    return
  }

  if (action.key === 'schedule-drafts') {
    const unscheduled = store.platformDrafts.filter(draft =>
      !store.publishSchedule.some(item => item.sourceDraftPlatform === draft.platform && item.title === draft.title)
    )
    unscheduled.forEach(draft => store.addPlatformDraftToSchedule(draft))
    composeMessage.value = unscheduled.length
      ? `已把 ${unscheduled.length} 个平台稿加入排期`
      : '平台稿已经在排期里了'
    composeError.value = false
    scrollToPublishSchedule()
    recordActionResult(action, composeMessage.value)
    return
  }

  if (action.key === 'prepublish-check' || action.key === 'review-published') {
    scrollToPublishSchedule()
    composeMessage.value = action.key === 'prepublish-check'
      ? '请在排期卡片里补齐发布前检查'
      : '请在发布后复盘区录入阅读、互动和备注'
    composeError.value = false
    recordActionResult(action, '已定位到发布排期卡片，等待人工补齐')
    return
  }

  if (action.key === 'reuse-candidate') {
    const item = store.publishSchedule.find(entry => entry.id === action.payload?.scheduleId)
    backflowScheduleItem(item, true)
    if (item) recordActionResult(action, '已回流为复用 Brief，可继续生成下一轮内容')
    return
  }

  if (action.key === 'fill-pillar-gap') {
    const gap = store.contentPillarGaps.find(item => item.key === action.payload?.pillarKey) || store.contentPillarGaps[0]
    if (!gap) {
      composeMessage.value = '当前内容支柱已经补齐，暂时没有补位动作'
      composeError.value = false
      return
    }
    createPillarGapMaterial(gap, true)
    recordActionResult(action, `已生成${gap.label}补位 Brief`)
    return
  }

  scrollToCreatorWorkflow()
}

function createPillarGapMaterial(gap, applyToCompose = false) {
  const material = store.addPillarGapMaterial(gap.key, 0, { applyToCompose })
  if (!material) {
    composeMessage.value = '生成补位素材失败，请稍后重试'
    composeError.value = true
    return
  }

  if (applyToCompose) {
    scrollToComposeStudio()
    composeMessage.value = `已生成补位 Brief：${material.title}`
  } else {
    composeMessage.value = `已加入素材箱：${material.title}`
  }
  composeError.value = false
}

async function copyScheduleItem(item) {
  const text = `${item.title}\n\n${item.body}`
  try {
    await navigator.clipboard.writeText(text)
    composeMessage.value = `已复制排期内容：${item.platform}`
    composeError.value = false
  } catch {
    composeMessage.value = '复制失败，请手动选中排期内容'
    composeError.value = true
  }
}

function buildPublishPackage(item) {
  const readiness = store.getPublishChecklistProgress(item)
  const checkLines = store.publishCheckItems
    .map(check => `${item.checks?.[check.key] ? '[x]' : '[ ]'} ${check.label}`)
    .join('\n')
  return [
    `【${item.platform} 发布包】`,
    `标题：${item.title}`,
    `计划时间：${formatTime(item.plannedFor)}`,
    `状态：${item.status === 'published' ? '已发布' : '待发布'}`,
    `质检：${readiness.done}/${readiness.total}`,
    '',
    '正文：',
    item.body || '（待补正文）',
    '',
    '发布前检查：',
    checkLines,
    '',
    item.packageNote ? `备注：${item.packageNote}` : '备注：发布前请再次核对平台后台预览效果。',
  ].join('\n')
}

async function copyPublishPackage(item) {
  try {
    await navigator.clipboard.writeText(buildPublishPackage(item))
    composeMessage.value = `已复制发布包：${item.platform} · 质检 ${store.getPublishChecklistProgress(item).done}/${store.publishCheckItems.length}`
    composeError.value = false
  } catch {
    composeMessage.value = '复制发布包失败，请手动选中内容'
    composeError.value = true
  }
}

function buildReviewBrief(item) {
  const score = store.getScheduleReviewScore(item)
  const reuseMap = {
    expand: '扩写成长文/深度稿',
    'short-video': '剪成短视频脚本',
    series: '做成系列选题',
    archive: '归档，不再复用',
  }
  return [
    `【${item.platform} 发布复盘】`,
    `标题：${item.title}`,
    `发布时间：${formatTime(item.plannedFor)}`,
    `阅读：${score.views}`,
    `互动：${score.engagements}`,
    `收藏：${score.saves}`,
    `评论：${score.comments}`,
    `互动率：${score.engagementRate}%`,
    `表现分：${score.score}/100`,
    `复用判断：${reuseMap[item.reuseAction] || '待观察'}`,
    '',
    `复盘备注：${item.reviewNote || '暂未记录'}`,
  ].join('\n')
}

async function copyReviewBrief(item) {
  try {
    await navigator.clipboard.writeText(buildReviewBrief(item))
    composeMessage.value = `已复制复盘：${item.platform}`
    composeError.value = false
  } catch {
    composeMessage.value = '复制复盘失败，请手动选中内容'
    composeError.value = true
  }
}

function backflowScheduleItem(item, applyToCompose = false) {
  const material = store.backflowScheduleItemToMaterial(item, { applyToCompose })
  if (!material) {
    composeMessage.value = '回流失败，请先确认排期内容'
    composeError.value = true
    return
  }
  if (applyToCompose) {
    selectContentType(contentTypes.find(type => type.id === 'hot-commentary'))
    composeMessage.value = '已回流为复用 Brief，可继续生成下一轮内容'
    scrollToComposeStudio()
  } else {
    composeMessage.value = '已回流到热点素材箱'
  }
  composeError.value = false
}

function createSecondTopic(candidate, applyToCompose = false) {
  const material = store.createSecondTopicFromReview(candidate?.scheduleId, { applyToCompose })
  if (!material) {
    composeMessage.value = '生成二次选题失败，请先补充发布复盘数据'
    composeError.value = true
    return
  }
  if (applyToCompose) {
    selectContentType(contentTypes.find(type => type.id === 'hot-commentary'))
    scrollToComposeStudio()
    composeMessage.value = `已生成二次选题 Brief：${material.title}`
  } else {
    composeMessage.value = `已加入二次选题素材：${material.title}`
  }
  composeError.value = false
}

function selectContentType(type) {
  if (!type) return
  store.composeForm.contentType = type.id
  Object.entries(type.defaults || {}).forEach(([key, value]) => {
    store.composeForm[key] = value
  })
  if (type.id === 'commodity-analysis') {
    store.composeForm.commodity ||= ''
    store.composeForm.commodityTimeRange ||= 'today'
    store.composeForm.commodityStyle ||= 'quick'
    store.composeForm.commodityUseCase ||= 'wechat-long'
  }
}

function buildComposeBody(themeOverride) {
  return {
    contentType: store.composeForm.contentType,
    theme: themeOverride || store.composeForm.theme,
    audience: store.composeForm.audience,
    tone: store.composeForm.tone,
    length: store.composeForm.length,
    angle: store.composeForm.angle,
    notes: store.composeForm.notes,
    sourceRequirement: store.composeForm.sourceRequirement,
    factRequirement: store.composeForm.factRequirement,
    riskLevel: store.composeForm.riskLevel,
    needsLatestNews: store.composeForm.needsLatestNews,
    needsFundamentalFramework: store.composeForm.needsFundamentalFramework,
    generateLayoutReady: store.composeForm.generateLayoutReady,
    commodity: store.composeForm.commodity,
    commodityTimeRange: store.composeForm.commodityTimeRange,
    commodityStyle: store.composeForm.commodityStyle,
    commodityUseCase: store.composeForm.commodityUseCase,
    autoGenerateCover: store.composeForm.autoGenerateCover,
    openaiBaseUrl: store.settings.openaiBaseUrl,
    openaiModel: store.settings.openaiModel || 'gpt-5.4',
    imageProvider: 'gpt',
    // Backend keeps this compatibility field while the UI has moved to GPT image naming.
    geminiAspectRatio: store.settings.gptImageAspectRatio,
  }
}

function onContentFile(e) {
  const file = e.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => { store.publishForm.content = reader.result }
  reader.readAsText(file)
}

async function doCompose() {
  composeMessage.value = ''
  composeError.value = false
  if (store.composeForm.autoGenerateCover) {
    store.coverPreviewSrc = ''
    store.publishForm.generatedCoverPath = ''
  }
  composeBusy.value = true
  try {
    const body = buildComposeBody()
    const res = await fetch('/api/compose', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const responseText = await res.text()
    let data = null
    try {
      data = responseText ? JSON.parse(responseText) : {}
    } catch {
      throw new Error(responseText?.slice(0, 300) || '生成接口返回了非 JSON 响应')
    }
    if (!res.ok || !data.ok) {
      throw new Error(data.error || '生成失败')
    }

    const article = data.article || data
    if (article.title) store.publishForm.title = article.title
    if (article.markdown || data.content) store.publishForm.content = article.markdown || data.content
    if (article.digest || data.digest) store.publishForm.digest = article.digest || data.digest
    if (article.coverPrompt || data.geminiPrompt) store.gptImagePrompt = article.coverPrompt || data.geminiPrompt
    if (data.image) applyGeneratedCover(data.image)
    store.packageResult.theme = article.sourceTheme || data.theme || body.theme
    store.packageResult.model = article.model || data.model || ''
    store.packageResult.keywords = article.keywords || data.keywords || []
    store.packageResult.contentType = article.contentType || data.contentType || body.contentType
    store.packageResult.researchBrief = article.researchBrief || data.researchBrief || null
    composeMessage.value = store.packageResult.researchBrief?.sources?.length
      ? `已生成，并带入 ${store.packageResult.researchBrief.sources.length} 条最新资料`
      : '已生成草稿并回填到发布区'
    if (data.image) composeMessage.value += '，封面已绑定'
    else if (data.imageError) composeMessage.value += `，封面待重试：${data.imageError}`
  } catch (err) {
    composeError.value = true
    composeMessage.value = err.message || '生成失败'
  } finally {
    composeBusy.value = false
  }
}

async function copyDraftToClipboard() {
  if (!store.publishForm.content) return
  try {
    await navigator.clipboard.writeText(store.publishForm.content)
    composeMessage.value = '正文 Markdown 已复制'
    composeError.value = false
  } catch {
    composeMessage.value = '复制失败，请手动选中正文'
    composeError.value = true
  }
}

function fillPublishFromPackage() {
  if (!store.publishForm.content) return
  store.publishForm.contentType = 'markdown'
  composeMessage.value = '已作为 Markdown 草稿保留，可继续排版或提交'
  composeError.value = false
}

function buildFallbackCoverPrompt() {
  const title = store.publishForm.title || store.composeForm.theme || store.packageResult.theme
  if (!title?.trim()) return ''
  return [
    `为中文新媒体文章生成一张 ${store.settings.gptImageAspectRatio || '9:16'} 封面图。`,
    `文章标题或主题：${title}`,
    `受众：${store.composeForm.audience || '公众号读者、内容运营用户'}`,
    '画面风格：明亮、克制、有知识感，暖黄色与青绿色点缀，适合财经/AI/运营内容。',
    '不要在图片里生成可读文字，给标题排版留出干净留白。',
  ].join('\n')
}

function applyGeneratedCover(image) {
  if (!image) return
  store.coverPreviewSrc = image.url || ''
  store.publishForm.generatedCoverPath = image.path || image.url || ''
  if (image.prompt && !store.gptImagePrompt) store.gptImagePrompt = image.prompt
}

async function generateCover() {
  const prompt = store.gptImagePrompt?.trim() || buildFallbackCoverPrompt()
  coverMessage.value = ''
  coverError.value = false
  if (!prompt) {
    coverMessage.value = '请先填写主题、标题或封面提示词'
    coverError.value = true
    return
  }
  store.gptImagePrompt = prompt
  coverBusy.value = true
  try {
    const res = await fetch('/api/gpt-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        aspectRatio: store.settings.gptImageAspectRatio || '9:16',
        quality: 'high',
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok || !data.image?.url) {
      throw new Error(data.error || '封面生成失败')
    }
    applyGeneratedCover(data.image)
    coverMessage.value = '封面已生成，并自动绑定到发布表单'
  } catch (err) {
    coverError.value = true
    coverMessage.value = err.message || '封面生成失败'
  } finally {
    coverBusy.value = false
  }
}

function buildCreatorEnhancerContext() {
  const draft = store.publishForm.content?.trim()
  const excerpt = draft?.slice(0, 1800)
  return [
    `内容类型：${selectedContentType.value?.title || store.composeForm.contentType}`,
    `主题：${store.composeForm.theme || store.packageResult.theme || '未填写'}`,
    `期货品种：${store.composeForm.commodity || '无'}`,
    `受众：${store.composeForm.audience || '未填写'}`,
    `语气：${store.composeForm.tone || '未填写'}`,
    `切入角度：${store.composeForm.angle || '未填写'}`,
    `补充备注：${store.composeForm.notes || '无'}`,
    `当前标题：${store.publishForm.title || '无'}`,
    `当前摘要：${store.publishForm.digest || '无'}`,
    `当前草稿片段：${excerpt || '暂无正文，请基于主题和备注先给工作流建议。'}`,
  ].join('\n')
}

function runCreatorEnhancer(tool) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('copilot:feed-strategy', {
    detail: {
      strategyId: tool.id,
      contextText: buildCreatorEnhancerContext(),
    },
  }))
  composeMessage.value = `已打开 AI 助手：${tool.label}`
  composeError.value = false
}

function runVisualStrategy(strategyId) {
  const strategy = findStrategyPreset(strategyId)
  if (!strategy) return
  runCreatorEnhancer(strategy)
}

async function doPublish() {
  publishMessage.value = ''
  publishError.value = false
  if (publishMissingReason.value) {
    publishMessage.value = publishMissingReason.value
    publishError.value = true
    return
  }

  publishBusy.value = true
  try {
    const fd = new FormData()
    Object.entries(store.publishForm).forEach(([k, v]) => {
      if (k !== 'generatedCoverPath') fd.append(k, v ?? '')
    })
    fd.append('generatedCoverPath', publishCoverPath.value)
    const res = await fetch('/api/publish', { method: 'POST', body: fd })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) {
      throw new Error(data.error || '发布任务启动失败')
    }
    publishMessage.value = '发布任务已启动，可在运行追踪中查看进度'
    await Promise.allSettled([store.fetchState(), store.fetchHistory()])
  } catch (err) {
    publishMessage.value = err.message || '发布失败'
    publishError.value = true
  } finally { publishBusy.value = false }
}

function enqueueBatch() {
  const lines = batchThemesText.value.split('\n').map(s => s.trim()).filter(Boolean)
  for (const theme of lines) {
    store.batchQueue.push({
      id: ++store.batchSequence,
      theme,
      status: 'pending',
      message: '',
      contentType: store.composeForm.contentType,
    })
  }
  batchThemesText.value = ''
}

async function runBatch() {
  if (store.batchRunning) return
  store.batchRunning = true
  store.batchStopRequested = false
  for (const item of store.batchQueue) {
    if (item.status !== 'pending') continue
    if (store.batchStopRequested) break
    item.status = 'running'
    try {
      const res = await fetch('/api/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildComposeBody(item.theme)),
      })
      const data = await res.json()
      item.status = res.ok && data.ok ? 'done' : 'failed'
      item.message = data.error || data.article?.title || ''
    } catch (err) {
      item.status = 'failed'
      item.message = err.message
    }
  }
  store.batchRunning = false
}

function stopBatch() { store.batchStopRequested = true }
function clearBatch() { store.batchQueue.splice(0) }

function applyTemplate(tpl) {
  store.activeTemplateId = tpl.id
  if (tpl.id === 'commodity-fundamental-brief') selectContentType(contentTypes.find(item => item.id === 'commodity-analysis'))
  if (tpl.id === 'ai-update-explainer') selectContentType(contentTypes.find(item => item.id === 'ai-explainer'))
  if (tpl.id === 'github-hot-project') selectContentType(contentTypes.find(item => item.id === 'github-project'))
  if (tpl.audience) store.composeForm.audience = tpl.audience
  if (tpl.tone) store.composeForm.tone = tpl.tone
  if (tpl.length) store.composeForm.length = tpl.length
  if (tpl.angle) store.composeForm.angle = tpl.angle
  if (tpl.notes) store.composeForm.notes = tpl.notes
}

function normalizeTimestamp(ts) {
  const text = String(ts || '').trim()
  const pathSafeMatch = text.match(/^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/)
  return pathSafeMatch
    ? `${pathSafeMatch[1]}T${pathSafeMatch[2]}:${pathSafeMatch[3]}:${pathSafeMatch[4]}.${pathSafeMatch[5]}Z`
    : text
}

function formatTime(ts) {
  if (!ts) return '-'
  const date = new Date(normalizeTimestamp(ts))
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function isRunSuccess(run) {
  return run?.status === 'completed' || run?.ok === true
}
</script>

<style scoped>
.pipeline {
  display: grid;
  grid-template-columns: 260px 1fr 300px;
  gap: 16px;
  align-items: start;
}
.pipeline--focus {
  grid-template-columns: 260px minmax(0, 1fr);
}
.pipeline__sidebar { display: flex; flex-direction: column; gap: 16px; }
.pipeline__main   { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.pipeline__right  { display: flex; flex-direction: column; gap: 16px; }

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

.pipeline-focus-map__hero {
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
  min-width: 172px;
  padding: 14px;
  border: 1px solid rgba(245, 158, 11, 0.24);
  border-radius: 22px;
  background:
    radial-gradient(circle at 80% 0%, rgba(245, 158, 11, 0.2), transparent 36%),
    rgba(255, 255, 255, 0.74);
  box-shadow: 0 16px 36px rgba(15, 23, 42, 0.08);
}

.pipeline-focus-map__signal span,
.pipeline-focus-map__signal em {
  display: block;
  color: var(--text-tertiary);
  font-size: 11px;
  font-weight: 900;
  font-style: normal;
}

.pipeline-focus-map__signal strong {
  display: block;
  margin: 4px 0;
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 950;
}

.pipeline-focus-tabs {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}

.pipeline-focus-tabs button {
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

.pipeline-focus-tabs button:hover,
.pipeline-focus-tabs button.is-active {
  transform: translateY(-2px);
  border-color: rgba(245, 158, 11, 0.42);
  background:
    radial-gradient(circle at 12% 0%, rgba(245, 158, 11, 0.18), transparent 40%),
    rgba(255, 255, 255, 0.94);
  box-shadow: 0 18px 36px rgba(245, 158, 11, 0.13);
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

.pipeline-overview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 12px;
  margin-top: 14px;
}

.pipeline-overview-grid article {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 168px;
  padding: 16px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 22px;
  background:
    radial-gradient(circle at 10% 0%, rgba(20, 184, 166, 0.12), transparent 36%),
    rgba(255, 255, 255, 0.76);
  box-shadow: 0 14px 34px rgba(15, 23, 42, 0.06);
  animation: pipelineOverviewRise 0.34s ease both;
}

.pipeline-overview-grid article:nth-child(2) { animation-delay: 0.04s; }
.pipeline-overview-grid article:nth-child(3) { animation-delay: 0.08s; }
.pipeline-overview-grid article:nth-child(4) { animation-delay: 0.12s; }

.pipeline-overview-grid span {
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.pipeline-overview-grid strong {
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 950;
  letter-spacing: -0.03em;
}

.pipeline-overview-grid p {
  flex: 1;
  margin: 0;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.55;
}

.pipeline-overview-grid button {
  width: max-content;
  padding: 7px 12px;
  border: 1px solid rgba(245, 158, 11, 0.34);
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.1);
  color: #b45309;
  font-size: 12px;
  font-weight: 950;
  transition: transform 0.18s ease, background 0.18s ease;
}

.pipeline-overview-grid button:hover {
  transform: translateY(-1px);
  background: rgba(245, 158, 11, 0.17);
}

@keyframes pipelineOverviewRise {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.content-type-grid,
.research-options-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.content-type-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 13px;
  text-align: left;
  border: 1px solid var(--border-subtle);
  border-radius: 18px;
  background: linear-gradient(135deg, rgba(255,255,255,0.88), rgba(255,248,229,0.58));
  color: var(--text-secondary);
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.content-type-card:hover,
.content-type-card--active {
  transform: translateY(-1px);
  border-color: rgba(245, 158, 11, 0.55);
  box-shadow: 0 14px 34px rgba(245, 158, 11, 0.14);
}

.content-type-card span {
  width: max-content;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(6, 182, 212, 0.12);
  color: #0891b2;
  font-size: 11px;
  font-weight: 900;
}

.content-type-card strong {
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 900;
}

.content-type-card small {
  color: var(--text-tertiary);
  font-size: 12px;
  line-height: 1.45;
}

.creator-flow-card {
  overflow: hidden;
  background:
    radial-gradient(circle at 10% 0%, rgba(245, 158, 11, 0.22), transparent 34%),
    radial-gradient(circle at 92% 8%, rgba(20, 184, 166, 0.18), transparent 30%),
    rgba(255, 255, 255, 0.92);
}

.creator-flow-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.creator-flow-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
  gap: 14px;
}

.material-library-card,
.hotspot-ai-card,
.second-topic-card {
  display: grid;
  gap: 14px;
  margin-bottom: 16px;
  padding: 18px;
  border: 1px solid rgba(20, 184, 166, 0.18);
  border-radius: 24px;
  background:
    radial-gradient(circle at 8% 0%, rgba(20, 184, 166, 0.14), transparent 34%),
    linear-gradient(135deg, rgba(255, 255, 255, 0.9), rgba(240, 253, 250, 0.78));
}

.hotspot-ai-card {
  border-color: rgba(245, 158, 11, 0.2);
  background:
    radial-gradient(circle at 9% 0%, rgba(245, 158, 11, 0.18), transparent 34%),
    radial-gradient(circle at 100% 14%, rgba(6, 182, 212, 0.14), transparent 30%),
    linear-gradient(135deg, rgba(255, 251, 235, 0.92), rgba(236, 254, 255, 0.76));
}

.second-topic-card {
  margin-top: 14px;
  margin-bottom: 0;
  border-color: rgba(245, 158, 11, 0.2);
  background:
    radial-gradient(circle at 12% 0%, rgba(245, 158, 11, 0.16), transparent 32%),
    linear-gradient(135deg, rgba(255, 247, 237, 0.9), rgba(255, 255, 255, 0.82));
}

.material-library-card__head,
.hotspot-ai-card__head,
.second-topic-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.material-library-card__head strong,
.hotspot-ai-card__head strong,
.second-topic-card__head strong {
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 950;
}

.material-library-card__head span,
.hotspot-ai-card__head span,
.second-topic-card__head span {
  display: block;
  margin-top: 4px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.45;
}

.material-library-card__head em,
.hotspot-ai-card__head em,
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

.material-library-stats {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}

.material-library-stats article {
  padding: 10px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.76);
}

.material-library-stats article.is-empty {
  opacity: 0.58;
}

.material-library-stats span {
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 900;
}

.material-library-stats strong {
  display: block;
  margin-top: 4px;
  color: var(--text-primary);
  font-size: 20px;
  font-weight: 950;
}

.material-library-tools {
  display: grid;
  grid-template-columns: minmax(180px, 1.4fr) repeat(5, minmax(120px, 1fr));
  gap: 9px;
  align-items: end;
}

.material-library-tools label,
.material-batch-panel label {
  display: grid;
  gap: 5px;
}

.material-library-tools span,
.material-batch-panel span {
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 950;
}

.material-search-field {
  min-width: 0;
}

.material-batch-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px;
  border: 1px solid rgba(20, 184, 166, 0.16);
  border-radius: 18px;
  background:
    radial-gradient(circle at 0% 0%, rgba(20, 184, 166, 0.1), transparent 34%),
    rgba(255, 255, 255, 0.74);
}

.material-batch-bar div {
  min-width: 0;
}

.material-batch-bar strong {
  display: block;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 950;
}

.material-batch-bar span {
  display: block;
  margin-top: 2px;
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 800;
}

.material-batch-bar button,
.material-batch-panel__actions button {
  flex-shrink: 0;
  padding: 7px 10px;
  border: 1px solid rgba(20, 184, 166, 0.2);
  border-radius: 999px;
  background: rgba(240, 253, 250, 0.9);
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.material-batch-bar button:disabled,
.material-batch-panel__actions button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.material-batch-panel {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr)) auto;
  gap: 9px;
  align-items: end;
  padding: 12px;
  border: 1px solid rgba(245, 158, 11, 0.18);
  border-radius: 20px;
  background:
    radial-gradient(circle at 8% 0%, rgba(245, 158, 11, 0.12), transparent 36%),
    rgba(255, 251, 235, 0.76);
}

.material-batch-panel__actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

.material-batch-panel__actions button {
  border-color: rgba(245, 158, 11, 0.24);
  background: rgba(255, 247, 237, 0.94);
  color: #b45309;
}

.structured-material-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

.structured-material-list article {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.78);
  cursor: pointer;
}

.structured-material-list article.is-active {
  border-color: rgba(20, 184, 166, 0.36);
  background: rgba(240, 253, 250, 0.88);
}

.structured-material-list article.is-selected {
  border-color: rgba(245, 158, 11, 0.36);
  box-shadow: 0 14px 28px rgba(245, 158, 11, 0.1);
}

.structured-material-check {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 1px solid rgba(20, 184, 166, 0.18);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.86);
  cursor: pointer;
}

.structured-material-check input {
  width: 14px;
  height: 14px;
  accent-color: #0f766e;
}

.structured-material-list span,
.second-topic-list span {
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.structured-material-list strong,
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

.structured-material-list p,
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

.structured-material-list em {
  padding: 5px 8px;
  border-radius: 999px;
  background: rgba(255, 247, 237, 0.9);
  color: #b45309;
  font-size: 11px;
  font-style: normal;
  font-weight: 950;
}

.hotspot-ai-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.hotspot-ai-grid section {
  display: grid;
  gap: 10px;
  padding: 14px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.76);
}

.hotspot-source-title {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.hotspot-source-title strong {
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 950;
}

.hotspot-source-title span {
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 850;
  line-height: 1.45;
  text-align: right;
}

.hotspot-crawler-row {
  display: grid;
  grid-template-columns: 116px minmax(0, 1fr) auto;
  gap: 8px;
  align-items: end;
}

.hotspot-crawler-row label {
  display: grid;
  gap: 5px;
}

.hotspot-crawler-row label span,
.hotspot-crawler-toggle span {
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 900;
}

.hotspot-crawler-toggle {
  display: flex !important;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border: 1px solid rgba(20, 184, 166, 0.14);
  border-radius: 14px;
  background: rgba(240, 253, 250, 0.66);
}

.hotspot-crawler-toggle input {
  accent-color: #0f766e;
}

.hotspot-crawler-error {
  color: #be123c;
  font-size: 12px;
  font-weight: 850;
}

.hotspot-crawler-results,
.ai-topic-draft-list,
.second-topic-list {
  display: grid;
  gap: 8px;
}

.hotspot-crawler-results article,
.ai-topic-draft-list article,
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

.hotspot-crawler-results strong {
  overflow: hidden;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 950;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hotspot-crawler-results span {
  display: block;
  margin-top: 3px;
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-topic-draft-list span {
  color: #b45309;
  font-size: 11px;
  font-weight: 950;
}

.ai-topic-draft-list strong {
  display: block;
  margin-top: 4px;
  overflow: hidden;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 950;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-topic-draft-list p {
  display: -webkit-box;
  margin-top: 4px;
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.45;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.hotspot-crawler-results button,
.hotspot-ai-actions button,
.ai-topic-draft-actions button,
.ai-topic-clear,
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

.hotspot-ai-prompt strong {
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 950;
}

.hotspot-ai-prompt p {
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.55;
}

.hotspot-ai-actions,
.ai-topic-draft-actions,
.second-topic-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.hotspot-ai-actions button:first-child,
.ai-topic-draft-actions button:last-child,
.second-topic-actions button:last-child {
  border-color: transparent;
  background: linear-gradient(135deg, #14b8a6, #f59e0b);
  color: #fff;
  box-shadow: 0 12px 24px rgba(20, 184, 166, 0.14);
}

.hotspot-ai-actions button:disabled {
  cursor: not-allowed;
  opacity: 0.56;
}

.ai-topic-clear {
  justify-self: end;
  border-color: rgba(245, 158, 11, 0.22);
  background: rgba(255, 247, 237, 0.9);
  color: #b45309;
}

.ai-topic-raw {
  padding: 10px;
  border: 1px dashed rgba(15, 23, 42, 0.12);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.62);
}

.ai-topic-raw summary {
  cursor: pointer;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 900;
}

.ai-topic-raw pre {
  max-height: 220px;
  overflow: auto;
  margin-top: 8px;
  white-space: pre-wrap;
  color: var(--text-primary);
  font-size: 11px;
  line-height: 1.55;
}

.material-structure-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.publish-week-summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.publish-week-summary article {
  padding: 10px;
  border: 1px solid rgba(20, 184, 166, 0.14);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.72);
}

.publish-week-summary span,
.publish-quick-scheduler span {
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 950;
}

.publish-week-summary strong {
  display: block;
  margin-top: 4px;
  color: var(--text-primary);
  font-size: 22px;
  font-weight: 950;
}

.publish-quick-scheduler {
  display: grid;
  grid-template-columns: minmax(190px, 1.4fr) repeat(4, minmax(110px, 1fr)) auto;
  gap: 8px;
  align-items: end;
  padding: 12px;
  border: 1px solid rgba(245, 158, 11, 0.18);
  border-radius: 20px;
  background:
    radial-gradient(circle at 8% 0%, rgba(245, 158, 11, 0.13), transparent 34%),
    rgba(255, 251, 235, 0.78);
}

.publish-quick-scheduler label {
  display: grid;
  gap: 5px;
}

.publish-quick-source {
  min-width: 0;
}

.publish-quick-actions {
  display: flex;
  gap: 7px;
  justify-content: flex-end;
}

.publish-quick-actions button,
.publish-week-item-actions button,
.publish-week-lanes button {
  padding: 7px 10px;
  border: 1px solid rgba(245, 158, 11, 0.24);
  border-radius: 999px;
  background: rgba(255, 247, 237, 0.94);
  color: #b45309;
  font-size: 11px;
  font-weight: 950;
}

.publish-quick-actions button:disabled {
  cursor: not-allowed;
  opacity: 0.52;
}

.publish-week-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 8px;
}

.publish-week-grid article {
  display: grid;
  gap: 8px;
  min-height: 132px;
  padding: 10px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.72);
}

.publish-week-grid article.is-today {
  border-color: rgba(245, 158, 11, 0.36);
  background: rgba(255, 247, 237, 0.86);
}

.publish-week-grid article.is-empty {
  opacity: 0.72;
}

.publish-week-grid header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.publish-week-grid header span {
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.publish-week-grid header strong {
  display: inline-grid;
  place-items: center;
  min-width: 34px;
  height: 24px;
  padding: 0 7px;
  border-radius: 999px;
  background: rgba(20, 184, 166, 0.12);
  color: #0f766e;
  font-size: 12px;
  font-weight: 950;
}

.publish-week-grid p {
  align-self: center;
  color: var(--text-tertiary);
  font-size: 12px;
  font-weight: 850;
  text-align: center;
}

.publish-week-items {
  display: grid;
  gap: 6px;
}

.publish-week-items > div {
  padding: 7px;
  border: 1px solid rgba(20, 184, 166, 0.12);
  border-radius: 12px;
  background: rgba(240, 253, 250, 0.62);
}

.publish-week-items > div.is-published {
  border-color: rgba(16, 185, 129, 0.2);
  background: rgba(236, 253, 245, 0.88);
}

.publish-week-items span {
  color: #0f766e;
  font-size: 10px;
  font-weight: 950;
}

.publish-week-items strong {
  display: -webkit-box;
  margin-top: 3px;
  overflow: hidden;
  color: var(--text-primary);
  font-size: 11px;
  font-weight: 950;
  line-height: 1.3;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.publish-week-item-actions {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 5px;
  margin-top: 6px;
}

.publish-week-item-actions button,
.publish-week-item-actions select {
  min-width: 0;
  padding: 5px 7px;
  border: 1px solid rgba(20, 184, 166, 0.16);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.82);
  color: #0f766e;
  font-size: 10px;
  font-weight: 950;
}

.publish-week-lanes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.publish-week-lanes section {
  display: grid;
  gap: 8px;
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.7);
}

.publish-week-lanes section > div {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.publish-week-lanes section > div strong {
  display: block;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 950;
}

.publish-week-lanes section > div span,
.publish-week-lanes article span {
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 850;
}

.publish-week-lanes article {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 6px 10px;
  align-items: center;
  padding: 9px;
  border: 1px solid rgba(20, 184, 166, 0.1);
  border-radius: 14px;
  background: rgba(240, 253, 250, 0.56);
}

.publish-week-lanes article span {
  grid-column: 1 / -1;
}

.publish-week-lanes article strong {
  overflow: hidden;
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 950;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.creator-flow-panel {
  display: grid;
  gap: 10px;
  padding: 14px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.72);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.66);
}

.creator-flow-panel__title strong {
  display: block;
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 950;
}

.creator-flow-panel__title span {
  display: block;
  margin-top: 3px;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.45;
}

.creator-flow-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.creator-material-list {
  display: grid;
  gap: 8px;
}

.creator-material-list article {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  padding: 10px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.72);
  cursor: pointer;
}

.creator-material-list article.is-active {
  border-color: rgba(20, 184, 166, 0.34);
  background: rgba(240, 253, 250, 0.86);
}

.creator-material-list strong {
  display: block;
  overflow: hidden;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 950;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.creator-material-list span {
  display: block;
  margin-top: 2px;
  overflow: hidden;
  color: var(--text-tertiary);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.creator-material-list button,
.platform-draft-grid button,
.publish-schedule-actions button {
  padding: 5px 9px;
  border: 1px solid rgba(245, 158, 11, 0.26);
  border-radius: 999px;
  background: rgba(255, 247, 237, 0.92);
  color: #b45309;
  font-size: 11px;
  font-weight: 900;
}

.creator-brief-preview {
  min-height: 112px;
  padding: 14px;
  border: 1px solid rgba(245, 158, 11, 0.18);
  border-radius: 18px;
  background: linear-gradient(145deg, rgba(255, 247, 237, 0.86), rgba(236, 254, 255, 0.58));
}

.creator-brief-preview span {
  color: #b45309;
  font-size: 11px;
  font-weight: 950;
}

.creator-brief-preview strong {
  display: block;
  margin-top: 5px;
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 950;
}

.creator-brief-preview p {
  margin-top: 7px;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.creator-brief-checklist {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 7px;
}

.creator-brief-checklist article {
  padding: 8px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.68);
}

.creator-brief-checklist article.is-ready {
  border-color: rgba(16, 185, 129, 0.22);
  background: rgba(236, 253, 245, 0.82);
}

.creator-brief-checklist span {
  color: #0f766e;
  font-size: 10px;
  font-weight: 950;
}

.creator-brief-checklist strong {
  display: block;
  margin-top: 3px;
  color: var(--text-primary);
  font-size: 11px;
  font-weight: 900;
}

.platform-draft-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
}

.platform-draft-grid article {
  display: grid;
  gap: 8px;
  align-content: start;
  min-height: 176px;
  padding: 13px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.76);
}

.platform-draft-grid span {
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.platform-draft-grid strong {
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 950;
}

.platform-draft-grid p {
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-line;
}

.platform-draft-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-self: end;
}

.publish-schedule-card {
  display: grid;
  gap: 12px;
  margin-top: 14px;
  padding: 14px;
  border: 1px solid rgba(20, 184, 166, 0.18);
  border-radius: 22px;
  background:
    linear-gradient(135deg, rgba(240, 253, 250, 0.88), rgba(255, 247, 237, 0.68)),
    rgba(255, 255, 255, 0.72);
}

.publish-schedule-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.publish-schedule-card__head strong {
  display: block;
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 950;
}

.publish-schedule-card__head span {
  display: block;
  margin-top: 3px;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.45;
}

.publish-schedule-card__head em {
  flex-shrink: 0;
  padding: 5px 10px;
  border: 1px solid rgba(20, 184, 166, 0.2);
  border-radius: 999px;
  background: rgba(240, 253, 250, 0.92);
  color: #0f766e;
  font-size: 11px;
  font-style: normal;
  font-weight: 950;
}

.publish-schedule-list {
  display: grid;
  gap: 9px;
}

.publish-schedule-list article {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 268px;
  gap: 12px;
  align-items: start;
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.78);
}

.publish-schedule-list article.is-published {
  border-color: rgba(16, 185, 129, 0.24);
  background: rgba(236, 253, 245, 0.84);
}

.publish-schedule-list span {
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.publish-schedule-list strong {
  display: block;
  margin-top: 4px;
  overflow: hidden;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 950;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.publish-pillar-chip {
  display: inline-flex;
  width: max-content;
  margin-top: 6px;
  padding: 3px 8px;
  border: 1px solid rgba(20, 184, 166, 0.16);
  border-radius: 999px;
  background: rgba(240, 253, 250, 0.76);
  color: #0f766e;
  font-size: 11px;
  font-style: normal;
  font-weight: 950;
}

.publish-schedule-list p {
  display: -webkit-box;
  margin-top: 5px;
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.45;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.publish-check-progress {
  height: 7px;
  overflow: hidden;
  margin-top: 9px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
}

.publish-check-progress i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #f59e0b, #14b8a6);
  transition: width 0.2s ease;
}

.publish-date-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
  margin-top: 9px;
}

.publish-date-row label {
  display: grid;
  gap: 4px;
}

.publish-date-row span {
  color: var(--text-secondary);
  font-size: 10px;
  font-weight: 950;
}

.publish-date-row input,
.publish-date-row select {
  width: 100%;
  min-width: 0;
  padding: 7px 8px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.84);
  color: var(--text-primary);
  font-size: 11px;
  font-weight: 850;
}

.publish-pillar-select {
  width: 100%;
  margin-top: 9px;
  padding: 8px 9px;
  border: 1px solid rgba(20, 184, 166, 0.14);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.82);
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 850;
}

.publish-checklist {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin-top: 9px;
}

.publish-checklist label {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 6px 8px;
  border: 1px solid rgba(20, 184, 166, 0.14);
  border-radius: 999px;
  background: rgba(240, 253, 250, 0.62);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 850;
}

.publish-checklist input {
  width: 13px;
  height: 13px;
  accent-color: #0f766e;
  flex-shrink: 0;
}

.publish-checklist span {
  overflow: hidden;
  color: inherit;
  font-size: inherit;
  font-weight: inherit;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.post-review-panel {
  display: grid;
  gap: 8px;
  margin-top: 10px;
  padding: 10px;
  border: 1px solid rgba(245, 158, 11, 0.16);
  border-radius: 16px;
  background: rgba(255, 247, 237, 0.66);
}

.post-review-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.post-review-panel__head strong {
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 950;
}

.post-review-panel__head span {
  color: #b45309;
  font-size: 11px;
  font-weight: 900;
}

.post-review-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.post-review-metrics label {
  display: grid;
  gap: 4px;
}

.post-review-metrics span {
  color: var(--text-tertiary);
  font-size: 10px;
  font-weight: 900;
}

.post-review-metrics input,
.post-review-note,
.post-review-select {
  width: 100%;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.82);
  color: var(--text-primary);
  font-size: 12px;
}

.post-review-metrics input {
  padding: 6px 7px;
}

.post-review-note {
  min-height: 58px;
  padding: 8px 9px;
  resize: vertical;
}

.post-review-select {
  padding: 7px 9px;
}

.publish-schedule-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}

.compose-switch-row {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  padding: 12px 14px;
  border: 1px solid rgba(6, 182, 212, 0.18);
  border-radius: 18px;
  background: rgba(236, 254, 255, 0.58);
}

.compose-feedback {
  margin-right: auto;
  align-self: center;
  color: #047857;
  font-size: 12px;
  font-weight: 800;
}

.compose-feedback--error {
  color: #be123c;
}

.creator-enhancer {
  overflow: hidden;
  background:
    radial-gradient(circle at 12% 0%, rgba(245, 158, 11, 0.16), transparent 34%),
    radial-gradient(circle at 82% 24%, rgba(6, 182, 212, 0.16), transparent 30%),
    rgba(255, 255, 255, 0.88);
}

.creator-enhancer__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 14px;
}

.creator-enhancer__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.creator-enhancer-card {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 10px;
  min-height: 128px;
  padding: 14px;
  text-align: left;
  border: 1px solid rgba(245, 158, 11, 0.22);
  border-radius: 20px;
  background: linear-gradient(145deg, rgba(255, 255, 255, 0.9), rgba(255, 247, 237, 0.74));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.68);
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.creator-enhancer-card:hover {
  transform: translateY(-2px);
  border-color: rgba(6, 182, 212, 0.42);
  box-shadow: 0 16px 36px rgba(15, 23, 42, 0.1), 0 10px 28px rgba(245, 158, 11, 0.12);
}

.creator-enhancer-card__icon {
  display: inline-grid;
  place-items: center;
  grid-row: span 2;
  width: 38px;
  height: 38px;
  border-radius: 14px;
  background: rgba(6, 182, 212, 0.11);
  color: #0e7490;
  font-size: 11px;
  font-weight: 950;
  letter-spacing: 0.04em;
}

.creator-enhancer-card strong {
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 950;
}

.creator-enhancer-card small {
  grid-column: 1 / -1;
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.45;
}

.creator-enhancer-card em {
  grid-column: 1 / -1;
  color: #b45309;
  font-size: 11px;
  font-style: normal;
  font-weight: 850;
}

.research-brief-box {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--border-subtle);
}

.research-source-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px dashed rgba(148, 163, 184, 0.24);
  font-size: 12px;
}

.research-source-row a {
  min-width: 0;
  overflow: hidden;
  color: var(--text-primary);
  font-weight: 800;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.research-source-row span {
  flex-shrink: 0;
  color: var(--text-tertiary);
}

.pipeline-config-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.pipeline-config-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--border-subtle);
  border-radius: 18px;
  background: linear-gradient(135deg, rgba(255,255,255,0.92), rgba(255,251,242,0.72));
}

.pipeline-config-card span {
  color: var(--text-tertiary);
  font-size: 11px;
  font-weight: 850;
  letter-spacing: 0.08em;
}

.pipeline-config-card strong {
  overflow: hidden;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 900;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pipeline-config-card small {
  color: var(--text-secondary);
  font-size: 12px;
}

.visual-distribution-card {
  overflow: hidden;
  background:
    radial-gradient(circle at 12% 0%, rgba(6, 182, 212, 0.18), transparent 32%),
    radial-gradient(circle at 100% 18%, rgba(245, 158, 11, 0.20), transparent 34%),
    rgba(255, 255, 255, 0.9);
}

.visual-distribution-card__head {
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
  display: grid;
  gap: 7px;
  margin-top: 12px;
}

.visual-actions-row {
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
  display: grid;
  gap: 8px;
  margin-top: 14px;
}

.visual-channel-list article {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  padding: 11px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.74);
}

.visual-channel-list article.is-ready {
  border-color: rgba(16, 185, 129, 0.22);
  background: rgba(236, 253, 245, 0.78);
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
  padding: 5px 9px;
  border: 1px solid rgba(245, 158, 11, 0.28);
  border-radius: 999px;
  background: rgba(255, 247, 237, 0.9);
  color: #b45309;
  font-size: 11px;
  font-weight: 900;
}

.followup-enhancer-card {
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.94), rgba(240, 253, 250, 0.78)),
    repeating-linear-gradient(90deg, rgba(20, 184, 166, 0.07) 0 1px, transparent 1px 18px);
}

.followup-enhancer-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.followup-product-list {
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

/* ── 平板端 (768-1023px) ── */
@media (max-width: 1023px) {
  .pipeline {
    grid-template-columns: 1fr;
  }
  .pipeline--focus {
    grid-template-columns: 1fr;
  }
  .pipeline__sidebar,
  .pipeline__right {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }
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
  .pipeline-overview-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .content-type-grid,
  .research-options-grid,
  .creator-enhancer__grid,
  .creator-flow-grid,
  .platform-draft-grid,
  .structured-material-list,
  .material-library-tools,
  .material-batch-panel,
  .hotspot-ai-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .material-batch-panel__actions {
    grid-column: 1 / -1;
    justify-content: flex-start;
  }
  .material-library-stats,
  .publish-week-summary,
  .publish-quick-scheduler,
  .publish-week-lanes,
  .publish-date-row,
  .publish-week-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .publish-quick-actions {
    grid-column: 1 / -1;
    justify-content: flex-start;
  }
  /* 侧栏内的 GlassCard 横排展示 */
  .pipeline__sidebar > *,
  .pipeline__right > * {
    min-width: 0;
  }
}

/* ── 移动端 (<768px) ── */
@media (max-width: 767px) {
  .pipeline {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  .pipeline--focus {
    grid-template-columns: 1fr;
  }
  .pipeline__sidebar,
  .pipeline__right {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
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
  }
  .pipeline-focus-tabs button {
    flex: 0 0 156px;
    min-height: 82px;
    scroll-snap-align: start;
  }
  .pipeline-overview-grid {
    grid-template-columns: 1fr;
  }
  /* 表单内网格：2列 → 1列 */
  .pipeline__main .grid.grid-cols-2 {
    grid-template-columns: 1fr;
  }
  .pipeline__main .grid.grid-cols-3 {
    grid-template-columns: 1fr;
  }
  .pipeline-config-grid {
    grid-template-columns: 1fr;
  }
  .content-type-grid,
  .research-options-grid,
  .creator-enhancer__grid,
  .creator-flow-grid,
  .creator-brief-checklist,
  .platform-draft-grid,
  .material-library-stats,
  .structured-material-list,
  .material-library-tools,
  .material-batch-panel,
  .publish-week-summary,
  .publish-quick-scheduler,
  .publish-week-lanes,
  .publish-date-row,
  .hotspot-ai-grid,
  .material-structure-row,
  .publish-week-grid {
    grid-template-columns: 1fr;
  }
  .creator-flow-card__head {
    flex-direction: column;
  }
  .visual-actions-row,
  .visual-channel-list article,
  .followup-product-list article,
  .publish-schedule-list article,
  .material-batch-bar,
  .hotspot-crawler-row,
  .hotspot-crawler-results article,
  .ai-topic-draft-list article,
  .second-topic-list article {
    grid-template-columns: 1fr;
  }
  .material-batch-bar {
    align-items: stretch;
    flex-direction: column;
  }
  .material-batch-bar button,
  .material-batch-panel__actions button {
    width: 100%;
  }
  .material-batch-panel__actions {
    grid-column: auto;
    flex-direction: column;
  }
  .publish-quick-actions {
    grid-column: auto;
    flex-direction: column;
  }
  .publish-quick-actions button,
  .publish-week-lanes button {
    width: 100%;
  }
  .publish-week-item-actions {
    grid-template-columns: 1fr;
  }
  .publish-week-lanes section > div,
  .publish-week-lanes article {
    grid-template-columns: 1fr;
  }
  .publish-week-lanes section > div {
    flex-direction: column;
  }
  .creator-enhancer__head {
    flex-direction: column;
  }
  /* 按钮组换行 */
  .pipeline__main .flex.gap-2.flex-wrap {
    gap: 6px;
  }
  /* GlassCard 内边距缩减 */
  .pipeline__main .glass-card,
  .pipeline .glass-card {
    padding: 16px !important;
  }
}
.pillar-gap-card {
  display: grid;
  gap: 14px;
  margin-top: 20px;
  padding: 18px;
  border: 1px solid rgba(20, 184, 166, 0.2);
  border-radius: 24px;
  background:
    radial-gradient(circle at 8% 8%, rgba(20, 184, 166, 0.16), transparent 34%),
    linear-gradient(135deg, rgba(240, 253, 250, 0.9), rgba(255, 251, 235, 0.82));
}

.next-action-card {
  display: grid;
  gap: 14px;
  margin-bottom: 20px;
  padding: 18px;
  border: 1px solid rgba(245, 158, 11, 0.22);
  border-radius: 24px;
  background:
    radial-gradient(circle at 6% 0%, rgba(245, 158, 11, 0.18), transparent 34%),
    linear-gradient(135deg, rgba(255, 251, 235, 0.92), rgba(240, 253, 250, 0.86));
}

.next-action-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.next-action-card__head strong {
  color: #111827;
  font-size: 16px;
  font-weight: 950;
}

.next-action-card__head span {
  display: block;
  margin-top: 4px;
  color: rgba(71, 85, 105, 0.76);
  font-size: 12px;
  font-weight: 800;
}

.next-action-card__head em {
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.82);
  color: #b45309;
  font-size: 12px;
  font-style: normal;
  font-weight: 950;
}

.next-action-list {
  display: grid;
  gap: 10px;
}

.next-action-list article {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  padding: 13px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.86);
}

.next-action-list span {
  min-width: 48px;
  padding: 6px 9px;
  border-radius: 999px;
  background: rgba(20, 184, 166, 0.1);
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
  text-align: center;
}

.next-action-list strong {
  color: #111827;
  font-size: 15px;
  font-weight: 950;
}

.next-action-list p {
  margin-top: 4px;
  color: rgba(71, 85, 105, 0.76);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.5;
}

.next-action-list button {
  padding: 8px 12px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(135deg, #f59e0b, #14b8a6);
  color: #fff;
  font-size: 12px;
  font-weight: 950;
  box-shadow: 0 12px 24px rgba(20, 184, 166, 0.18);
}

.action-log-card {
  display: grid;
  gap: 12px;
  margin-bottom: 20px;
  padding: 16px;
  border: 1px solid rgba(34, 197, 94, 0.18);
  border-radius: 24px;
  background:
    radial-gradient(circle at 8% 0%, rgba(34, 197, 94, 0.14), transparent 32%),
    rgba(240, 253, 244, 0.82);
}

.action-log-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.action-log-card__head strong {
  color: #14532d;
  font-size: 16px;
  font-weight: 950;
}

.action-log-card__head span {
  display: block;
  margin-top: 4px;
  color: rgba(71, 85, 105, 0.76);
  font-size: 12px;
  font-weight: 800;
}

.action-log-card__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.action-log-card__head button {
  padding: 7px 11px;
  border: 1px solid rgba(34, 197, 94, 0.22);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
  color: #15803d;
  font-size: 12px;
  font-weight: 950;
}

.action-log-list {
  display: grid;
  gap: 9px;
}

.action-log-list article {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 11px;
  align-items: center;
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.06);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.78);
}

.action-log-list span {
  padding: 6px 9px;
  border-radius: 999px;
  background: rgba(34, 197, 94, 0.12);
  color: #15803d;
  font-size: 11px;
  font-weight: 950;
}

.action-log-list strong {
  color: #111827;
  font-size: 14px;
  font-weight: 950;
}

.action-log-list p {
  margin-top: 4px;
  color: rgba(71, 85, 105, 0.76);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.45;
}

.action-log-list em {
  color: rgba(71, 85, 105, 0.62);
  font-size: 11px;
  font-style: normal;
  font-weight: 850;
  white-space: nowrap;
}

.pillar-gap-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.pillar-gap-card__head strong {
  color: #111827;
  font-size: 16px;
  font-weight: 950;
}

.pillar-gap-card__head span {
  display: block;
  margin-top: 4px;
  color: rgba(71, 85, 105, 0.76);
  font-size: 12px;
  font-weight: 800;
}

.pillar-gap-card__head em {
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.8);
  color: #0f766e;
  font-size: 12px;
  font-style: normal;
  font-weight: 950;
}

.pillar-gap-list {
  display: grid;
  gap: 10px;
}

.pillar-gap-list article {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 14px;
  align-items: center;
  padding: 14px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.84);
}

.pillar-gap-list span {
  color: #0f766e;
  font-size: 11px;
  font-weight: 950;
}

.pillar-gap-list strong {
  display: block;
  margin-top: 4px;
  color: #111827;
  font-size: 15px;
  font-weight: 950;
}

.pillar-gap-list p {
  margin-top: 5px;
  color: rgba(71, 85, 105, 0.78);
  font-size: 13px;
  font-weight: 800;
  line-height: 1.55;
}

.pillar-gap-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.pillar-gap-actions button {
  padding: 8px 12px;
  border: 1px solid rgba(20, 184, 166, 0.22);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.86);
  color: #0f766e;
  font-size: 12px;
  font-weight: 950;
}

.pillar-gap-actions button:last-child {
  border-color: transparent;
  background: linear-gradient(135deg, #14b8a6, #f59e0b);
  color: #fff;
  box-shadow: 0 12px 24px rgba(20, 184, 166, 0.18);
}

@media (max-width: 760px) {
  .next-action-card__head,
  .action-log-card__head,
  .pillar-gap-card__head,
  .next-action-list article,
  .action-log-list article,
  .pillar-gap-list article {
    grid-template-columns: 1fr;
  }

  .next-action-card__head,
  .action-log-card__head,
  .pillar-gap-card__head {
    align-items: flex-start;
  }

  .next-action-list article,
  .action-log-list article,
  .pillar-gap-list article {
    display: grid;
  }

  .pillar-gap-actions {
    justify-content: flex-start;
  }

  .next-action-list button {
    width: max-content;
  }
}
</style>
