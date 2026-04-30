<template>
  <div class="workspace-a anim-fade-up">
    <!-- ═══ 左栏：系统状态 + 工具 ═══ -->
    <aside class="wsa-sidebar anim-stagger">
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
          <StatusBadge label="浏览器通道" :value="store.browserChannel" sub="公众号 & Gemini Web" :status="store.browserChannel !== '-' ? 'ok' : 'idle'" />
          <StatusBadge label="公众号会话" :value="store.sessionStatus" :status="store.sessionStatus === '已就绪' ? 'ok' : 'idle'" />
          <StatusBadge label="文字模型" :value="store.openaiStatus" :sub="store.openaiModelBadge" :status="store.openaiStatus === '已配置' ? 'ok' : 'idle'" />
          <StatusBadge label="Gemini API" :value="store.geminiStatus" sub="图片接口模式" :status="store.geminiStatus === '已配置' ? 'ok' : 'idle'" />
          <StatusBadge label="Gemini Web" :value="store.geminiWebStatus" sub="会员网页登录态" :status="store.geminiWebStatus === '已登录' ? 'ok' : 'idle'" />
        </div>

        <div class="flex gap-2">
          <button class="btn-ghost flex-1 text-xs py-2" :disabled="loginLoading" @click="doLogin">
            {{ loginLoading ? '连接中…' : '公众号登录' }}
          </button>
          <button class="btn-primary flex-1 text-xs py-2" :disabled="geminiLoginLoading" @click="doGeminiLogin">
            {{ geminiLoginLoading ? '连接中…' : 'Gemini 预登录' }}
          </button>
        </div>
      </GlassCard>

      <!-- 通道说明 -->
      <GlassCard class="!p-5 hover-lift">
            <div class="glass-inset p-3 rounded-xl" style="border-color: var(--brand-glow);">
              <strong class="text-white text-xs">当前图片通道</strong>
              <p class="text-xs mt-0.5 text-secondary">{{ store.providerLabel }}</p>
            </div>
      </GlassCard>
    </aside>

    <!-- ═══ 中栏：发布系统 + 模板 + 批量 + 排版 ═══ -->
    <section class="wsa-main anim-stagger">
      <!-- Hero -->
      <GlassCard class="!p-6 hover-lift card-accent-left card-gradient-overlay">
        <p class="kicker">Editorial Flow</p>
        <h2 class="text-xl font-semibold text-white leading-snug mb-1" style="letter-spacing:-0.02em;">
          从一个主题出发，自动产出标题、正文、提示词和封面。
        </h2>
        <p class="text-sm leading-relaxed text-secondary">
          工作流按「策划 → 生成 → 校对 → 发布」排开，适合高频发文和批量选题。
        </p>
      </GlassCard>

      <!-- 选题策划台 -->
      <GlassCard class="!p-6 hover-lift card-accent-top" id="composeStudio">
        <p class="kicker">Compose</p>
        <h2 class="section-title mb-1">选题策划台</h2>
        <p class="section-copy mb-4">定义主题、受众、语气和角度，固定文本接口。</p>

        <form @submit.prevent="doCompose" class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <label class="col-span-2">
              <span class="field-label">主题</span>
              <input v-model="store.composeForm.theme" type="text" class="glass-input" placeholder="例如：今日期货市场为什么不是全面转空" />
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

          <!-- 自动生成封面开关 -->
          <label class="inline-flex items-center gap-2.5 cursor-pointer select-none group">
            <div class="relative w-9 h-5 rounded-full transition-colors duration-200" :class="store.composeForm.autoGenerateCover ? 'bg-yellow-500' : 'bg-slate-700'" @click="store.composeForm.autoGenerateCover = !store.composeForm.autoGenerateCover">
              <div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200" :class="store.composeForm.autoGenerateCover ? 'translate-x-4' : 'translate-x-0.5'" />
            </div>
            <span class="text-sm text-secondary">生成文章时同步生成封面</span>
          </label>

          <!-- API 配置 -->
          <div class="grid grid-cols-3 gap-3 pt-3" style="border-top: 1px solid var(--border-subtle);">
            <label>
              <span class="field-label">文字接口地址</span>
              <input v-model="store.settings.openaiBaseUrl" type="text" class="glass-input" @change="store.saveSettings()" />
            </label>
            <label>
              <span class="field-label">文字接口 Key</span>
              <input v-model="store.settings.openaiApiKey" type="password" class="glass-input" placeholder="文本模型 Key" @change="store.saveSettings()" />
            </label>
            <label>
              <span class="field-label">文字模型</span>
              <input v-model="store.settings.openaiModel" type="text" class="glass-input" @change="store.saveSettings()" />
            </label>
          </div>

          <div class="flex justify-end">
            <button type="submit" class="btn-primary px-5" :disabled="composeBusy">
              <span v-if="composeBusy" class="flex items-center gap-2">
                <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
                生成中…
              </span>
              <span v-else>生成当前主题</span>
            </button>
          </div>
        </form>
      </GlassCard>

      <!-- 模板库 + 生成摘要 -->
      <div class="grid grid-cols-2 gap-4">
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
              :style="{ ...store.activeTemplateId === tpl.id && { background: 'var(--brand-glow)', borderColor: 'var(--brand-border)' } }"
              @click="applyTemplate(tpl)">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <h3 class="text-sm font-semibold text-white truncate">{{ tpl.name }}</h3>
                  <p class="text-xs mt-0.5 line-clamp-2 text-secondary">{{ tpl.summary }}</p>
                </div>
                <button class="btn-ghost-sm flex-shrink-0" @click.stop="applyTemplate(tpl)">套用</button>
              </div>
              <div class="flex gap-1.5 mt-2 flex-wrap">
                <span v-for="tag in [tpl.tone, tpl.audience, tpl.length].filter(Boolean)" :key="tag" class="text-[11px] rounded-full px-2 py-0.5" style="background: var(--brand-glow); color: var(--brand); border: 1px solid var(--brand-glow);">{{ tag }}</span>
              </div>
            </article>
            <Transition name="fade">
            <p v-if="!store.templates.length" class="text-xs text-center py-6 text-tertiary">暂无模板</p>
            </Transition>
          </div>
        </GlassCard>

        <GlassCard class="!p-5 hover-lift">
          <p class="kicker">Package</p>
          <h2 class="section-title text-base mb-3">生成结果摘要</h2>
          <div class="grid grid-cols-2 gap-2 mb-3">
            <div class="glass-inset p-3 rounded-xl">
              <p class="text-xs mb-1 text-secondary">主题</p>
              <p class="text-sm font-semibold text-white truncate">{{ store.packageResult.theme || '未记录' }}</p>
            </div>
            <div class="glass-inset p-3 rounded-xl">
              <p class="text-xs mb-1 text-secondary">模型</p>
              <p class="text-sm font-semibold text-white truncate">{{ store.packageResult.model || '-' }}</p>
            </div>
          </div>
          <div>
            <p class="text-xs mb-2 text-secondary">关键词</p>
            <div class="flex flex-wrap gap-1.5">
              <span v-for="kw in store.packageResult.keywords" :key="kw" class="text-xs rounded-full px-2.5 py-0.5" style="background: var(--brand-glow); color: var(--brand); border: 1px solid var(--brand-glow);">{{ kw }}</span>
              <span v-if="!store.packageResult.keywords.length" class="text-xs text-tertiary">-</span>
            </div>
          </div>
        </GlassCard>
      </div>

      <!-- 批量队列 -->
      <GlassCard class="!p-6 hover-lift card-accent-top card-accent-warning" id="batchSection">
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
                <p class="text-xs text-secondary">{{ s.label }}</p>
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
                <p v-if="item.message" class="mt-0.5 line-clamp-1 text-secondary">{{ item.message }}</p>
              </article>
            </div>
          </div>
        </div>
      </GlassCard>

      <!-- 排版发布 -->
      <GlassCard class="!p-6 hover-lift card-accent-top card-accent-success" id="publishStudio">
        <p class="kicker">Publish</p>
        <h2 class="section-title mb-1">排版与发布</h2>
        <p class="section-copy mb-4">标题、摘要、正文统一核对后提交。</p>

        <form @submit.prevent="doPublish" class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <label>
              <span class="field-label">标题 <span style="color: var(--text-tertiary); font-weight: 400;">（{{ store.publishForm.title.length }} 字）</span></span>
              <input v-model="store.publishForm.title" type="text" class="glass-input" placeholder="生成后自动回填" />
            </label>
            <label>
              <span class="field-label">作者</span>
              <input v-model="store.publishForm.author" type="text" class="glass-input" placeholder="公众号展示作者名" />
            </label>
            <label class="col-span-2">
              <span class="field-label">摘要 <span style="color: var(--text-tertiary); font-weight: 400;">（{{ store.publishForm.digest.length }} 字）</span></span>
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
            <span class="field-label">正文内容 <span style="color: var(--text-tertiary); font-weight: 400;">（{{ store.publishForm.content.length }} 字）</span></span>
            <textarea v-model="store.publishForm.content" class="glass-input resize-none h-40 font-mono text-xs" placeholder="支持直接粘贴正文。" />
          </label>
          <div class="flex justify-end">
            <button type="submit" class="btn-primary px-5" :disabled="publishBusy">
              <span v-if="publishBusy" class="flex items-center gap-2">
                <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
                提交中…
              </span>
              <span v-else>提交到公众号</span>
            </button>
          </div>
        </form>
      </GlassCard>
    </section>

    <!-- ═══ 右栏：封面引擎 + 运行追踪 ═══ -->
    <aside class="wsa-right anim-stagger">
      <!-- 封面引擎 -->
      <GlassCard class="!p-5 hover-lift card-accent-top card-accent-info" id="coverStudio">
        <p class="kicker">Gemini Cover</p>
        <h2 class="section-title text-base mb-1">封面引擎</h2>
        <p class="section-copy mb-3">提示词、模型和封面预览统一放右侧。</p>

        <div class="flex items-center justify-between mb-3">
          <div class="flex gap-1.5 p-1 rounded-xl glass-inset">
            <button v-for="p in providers" :key="p.value" class="px-3 py-1 rounded-lg text-xs font-semibold transition-all duration-150"
              :class="store.settings.imageProvider === p.value ? 'bg-yellow-500/20 text-yellow-300' : 'text-slate-500 hover:text-slate-300'"
              @click="setProvider(p.value)">{{ p.label }}</button>
          </div>
        </div>

        <!-- 封面预览 -->
        <div class="relative rounded-2xl overflow-hidden mb-3" style="background: linear-gradient(135deg, rgba(120,90,10,0.2) 0%, rgba(30,58,138,0.15) 100%); border: 1px solid var(--border-subtle);" :style="{ aspectRatio: previewRatio }">
          <img v-if="store.coverPreviewSrc" :src="store.coverPreviewSrc" class="w-full h-full object-cover" alt="封面预览" />
          <div v-else class="absolute inset-0 flex flex-col items-center justify-center text-center p-4">
            <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style="background: var(--brand-glow);">
              <svg class="w-5 h-5" style="color: var(--brand-dim);" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
            </div>
            <p class="text-xs font-medium text-secondary">封面预览</p>
          </div>
        </div>

        <label class="mb-3 block">
          <span class="field-label">手动上传封面</span>
          <input type="file" accept="image/*" class="glass-input text-xs" @change="onCoverFile" />
        </label>

        <label class="mb-3 block">
          <span class="field-label">Gemini 提示词</span>
          <textarea v-model="store.geminiPrompt" class="glass-input resize-none h-16 text-xs" placeholder="生成文章后自动回填" />
        </label>

        <div v-if="store.settings.imageProvider === 'api'" class="glass-inset p-3 rounded-xl mb-3 space-y-2">
          <label>
            <span class="field-label">Gemini API Key</span>
            <input v-model="store.settings.geminiApiKey" type="password" class="glass-input" placeholder="Gemini API Key" @change="store.saveSettings()" />
          </label>
          <label>
            <span class="field-label">模型</span>
            <input v-model="store.settings.geminiModel" type="text" class="glass-input" @change="store.saveSettings()" />
          </label>
          <label>
            <span class="field-label">画幅</span>
            <select v-model="store.settings.geminiAspectRatio" class="glass-input" @change="store.saveSettings()">
              <option value="9:16">9:16</option><option value="3:4">3:4</option><option value="1:1">1:1</option><option value="16:9">16:9</option>
            </select>
          </label>
        </div>

        <div v-if="store.settings.imageProvider === 'web'" class="glass-inset p-3 rounded-xl mb-3">
          <StatusBadge label="Web 会话" :value="store.geminiWebSessionLabel" :sub="store.geminiWebSessionStatus" :status="store.geminiWebStatus === '已登录' ? 'ok' : 'idle'" />
        </div>

        <button class="btn-primary w-full text-sm" :disabled="genBusy" @click="generateCover">
          <span v-if="genBusy" class="flex items-center justify-center gap-2">
            <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
            生成中…
          </span>
          <span v-else>Gemini 生成封面</span>
        </button>
      </GlassCard>

      <!-- 文件列表 -->
      <GlassCard class="!p-5 hover-lift" id="filesSection">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">My Files</p>
            <h2 class="section-title text-base">个人库</h2>
          </div>
          <div class="flex items-center gap-2">
            <span v-if="wsStore.hasSelection" class="meta-pill !bg-yellow-500/10 !text-yellow-400 !border-yellow-500/20">
              {{ wsStore.selectedCount }} 已选
            </span>
            <ActionIcon v-if="wsStore.hasSelection" tip="取消全选" size="sm" @click="wsStore.clearSelection()">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </ActionIcon>
            <ActionIcon v-if="wsStore.hasSelection" tip="删除选中" size="sm" variant="danger" @click="wsStore.deleteSelected()">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </ActionIcon>
            <button class="btn-ghost-sm" @click="wsStore.fetchFiles()">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
            </button>
          </div>
        </div>

        <FileListPanel @preview="openFilePreview" />
      </GlassCard>

      <!-- 运行追踪 -->
      <GlassCard class="!p-5 hover-lift card-accent-top card-accent-info" id="opsStudio">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Operations</p>
            <h2 class="section-title text-base">运行追踪</h2>
          </div>
          <button class="btn-ghost-sm" @click="store.fetchHistory()">刷新</button>
        </div>

        <div v-if="store.activeTask" class="mb-3 p-3 rounded-xl glass-inset" :class="store.isRunning ? '' : ''" :style="store.isRunning ? { background: 'rgba(16,185,129,0.06)', borderColor: 'rgba(16,185,129,0.15)' } : undefined">
          <div class="flex items-center gap-2 mb-1">
            <span :class="store.isRunning ? 'status-dot-running' : 'status-dot-idle'" />
            <span class="text-xs font-semibold text-white">{{ store.taskLabelText(store.activeTask) }}</span>
            <span class="meta-pill ml-auto text-[11px]">{{ store.taskStatusLabel(store.activeTask.status) }}</span>
          </div>
          <p class="text-xs text-secondary">{{ store.activeTask.message ?? '' }}</p>
        </div>

        <div class="space-y-2 max-h-56 overflow-y-auto pr-1">
          <article v-for="run in store.history" :key="run.id" class="glass-inset p-2.5 rounded-xl text-xs">
            <div class="flex items-start justify-between gap-2 mb-0.5">
              <div>
                <p class="capitalize text-secondary">{{ run.kind }}</p>
                <p class="font-semibold text-white">{{ run.title || run.theme || '-' }}</p>
              </div>
              <span class="px-2 py-0.5 rounded-full flex-shrink-0 font-semibold text-[11px]" :class="run.status === 'completed' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'">{{ run.status === 'completed' ? '成功' : '失败' }}</span>
            </div>
            <p class="text-secondary">{{ formatTime(run.createdAt) }}</p>
            <p v-if="run.error" class="text-rose-400 mt-0.5 line-clamp-1">{{ run.error }}</p>
            <a v-if="run.screenshotPath" :href="run.screenshotPath" target="_blank" rel="noreferrer" class="text-yellow-400 mt-0.5 inline-block hover:underline">查看截图</a>
          </article>
          <Transition name="fade">
          <p v-if="!store.history.length" class="text-xs text-center py-6 text-tertiary">暂无记录</p>
          </Transition>
        </div>
      </GlassCard>
    </aside>

    <!-- ═══ 全屏预览 ═══ -->
    <ImmersivePreview
      :show="previewOpen"
      :files="previewFiles"
      :current-index="previewIndex"
      @close="previewOpen = false"
    />
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import GlassCard from './ui/GlassCard.vue'
import StatusBadge from './ui/StatusBadge.vue'
import ActionIcon from './ui/ActionIcon.vue'
import ImmersivePreview from './ImmersivePreview.vue'
import FileListPanel from './FileListPanel.vue'
import { useAppStore } from '../stores/app.js'
import { useWorkspaceStore } from '../stores/workspace.js'

const store = useAppStore()
const wsStore = useWorkspaceStore()
const composeBusy = ref(false)
const publishBusy = ref(false)
const genBusy = ref(false)
const loginLoading = ref(false)
const geminiLoginLoading = ref(false)
const batchThemesText = ref('')
const contentFileRef = ref(null)

// 预览状态
const previewOpen = ref(false)
const previewFiles = ref([])
const previewIndex = ref(0)

const statusMap = { pending: '待处理', running: '进行中', done: '已完成', failed: '失败' }
const providers = [
  { value: 'web', label: 'Web 会员' },
  { value: 'api', label: 'API 接口' },
]

const previewRatio = computed(() => {
  const map = { '9:16': '9/16', '3:4': '3/4', '1:1': '1/1', '16:9': '16/9' }
  return map[store.settings.geminiAspectRatio] ?? '9/16'
})

const batchStats = computed(() => [
  { label: '待处理', value: store.batchPendingCount },
  { label: '进行中', value: store.batchRunningCount },
  { label: '已完成', value: store.batchDoneCount },
])

function setProvider(val) { store.settings.imageProvider = val; store.saveSettings() }

function onCoverFile(e) {
  const file = e.target.files?.[0]
  if (!file) return
  if (store.coverObjectUrl) URL.revokeObjectURL(store.coverObjectUrl)
  store.coverObjectUrl = URL.createObjectURL(file)
  store.coverPreviewSrc = store.coverObjectUrl
}

function onContentFile(e) {
  const file = e.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => { store.publishForm.content = reader.result }
  reader.readAsText(file)
}

async function doLogin() {
  loginLoading.value = true
  try { await fetch('/api/wechat-login', { method: 'POST' }) }
  finally { loginLoading.value = false }
}
async function doGeminiLogin() {
  geminiLoginLoading.value = true
  try { await fetch('/api/gemini-web-login', { method: 'POST' }) }
  finally { geminiLoginLoading.value = false }
}

async function doCompose() {
  composeBusy.value = true
  try {
    const body = {
      theme: store.composeForm.theme, audience: store.composeForm.audience,
      tone: store.composeForm.tone, length: store.composeForm.length,
      angle: store.composeForm.angle, notes: store.composeForm.notes,
      autoGenerateCover: store.composeForm.autoGenerateCover,
      openaiBaseUrl: store.settings.openaiBaseUrl, openaiApiKey: store.settings.openaiApiKey,
      openaiModel: store.settings.openaiModel, imageProvider: store.settings.imageProvider,
      geminiApiKey: store.settings.geminiApiKey, geminiModel: store.settings.geminiModel,
      geminiAspectRatio: store.settings.geminiAspectRatio,
    }
    const res = await fetch('/api/compose', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await res.json()
    if (data.ok) {
      if (data.title) store.publishForm.title = data.title
      if (data.content) store.publishForm.content = data.content
      if (data.digest) store.publishForm.digest = data.digest
      if (data.geminiPrompt) store.geminiPrompt = data.geminiPrompt
      if (data.theme) store.packageResult.theme = data.theme
      if (data.model) store.packageResult.model = data.model
      if (data.keywords) store.packageResult.keywords = data.keywords
    }
  } finally { composeBusy.value = false }
}

async function doPublish() {
  publishBusy.value = true
  try {
    const fd = new FormData()
    Object.entries(store.publishForm).forEach(([k, v]) => fd.append(k, v))
    await fetch('/api/publish', { method: 'POST', body: fd })
  } finally { publishBusy.value = false }
}

function enqueueBatch() {
  const lines = batchThemesText.value.split('\n').map(s => s.trim()).filter(Boolean)
  for (const theme of lines) { store.batchQueue.push({ id: ++store.batchSequence, theme, status: 'pending', message: '' }) }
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
      const body = { theme: item.theme, openaiBaseUrl: store.settings.openaiBaseUrl, openaiApiKey: store.settings.openaiApiKey, openaiModel: store.settings.openaiModel, imageProvider: store.settings.imageProvider, geminiApiKey: store.settings.geminiApiKey, geminiModel: store.settings.geminiModel, geminiAspectRatio: store.settings.geminiAspectRatio, autoGenerateCover: store.composeForm.autoGenerateCover }
      const res = await fetch('/api/compose', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json()
      item.status = data.ok ? 'done' : 'failed'
      item.message = data.error || ''
    } catch (err) { item.status = 'failed'; item.message = err.message }
  }
  store.batchRunning = false
}

function stopBatch() { store.batchStopRequested = true }
function clearBatch() { store.batchQueue.splice(0) }

function applyTemplate(tpl) {
  store.activeTemplateId = tpl.id
  if (tpl.audience) store.composeForm.audience = tpl.audience
  if (tpl.tone) store.composeForm.tone = tpl.tone
  if (tpl.length) store.composeForm.length = tpl.length
  if (tpl.angle) store.composeForm.angle = tpl.angle
  if (tpl.notes) store.composeForm.notes = tpl.notes
}

async function generateCover() {
  genBusy.value = true
  try {
    const body = { prompt: store.geminiPrompt, imageProvider: store.settings.imageProvider, geminiApiKey: store.settings.geminiApiKey, geminiModel: store.settings.geminiModel, geminiAspectRatio: store.settings.geminiAspectRatio }
    const res = await fetch('/api/generate-image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await res.json()
    if (data.ok && data.path) { store.coverPreviewSrc = data.path }
  } finally { genBusy.value = false }
}

function formatTime(ts) {
  if (!ts) return '-'
  try { return new Date(ts).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }
  catch { return ts }
}

function openFilePreview(file) {
  const typeMap = { image: 'image', pdf: 'pdf' }
  previewFiles.value = [{ name: file.name, url: file.url, type: typeMap[file.type] || 'other' }]
  previewIndex.value = 0
  previewOpen.value = true
}
</script>

<style scoped>
.workspace-a {
  display: grid;
  grid-template-columns: 260px 1fr 340px;
  gap: 20px;
  align-items: start;
}
.wsa-sidebar { display: flex; flex-direction: column; gap: 16px; }
.wsa-main   { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.wsa-right  { display: flex; flex-direction: column; gap: 16px; }

@media (max-width: 1200px) {
  .workspace-a { grid-template-columns: 1fr; }
  .wsa-sidebar, .wsa-right { display: none; }
}
</style>
