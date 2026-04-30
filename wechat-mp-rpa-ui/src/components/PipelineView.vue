<template>
  <div class="pipeline">
    <!-- ═══ 左栏：系统状态 + 配置 ═══ -->
    <aside class="pipeline__sidebar">
      <GlassCard class="!p-5">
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
          <StatusBadge label="浏览器通道" :value="store.browserChannel" sub="RPA & Gemini Web" :status="store.browserChannel !== '-' ? 'ok' : 'idle'" />
          <StatusBadge label="平台会话" :value="store.sessionStatus" :status="store.sessionStatus === '已就绪' ? 'ok' : 'idle'" />
          <StatusBadge label="文字模型" :value="store.openaiStatus" :sub="store.openaiModelBadge" :status="store.openaiStatus === '已配置' ? 'ok' : 'idle'" />
          <StatusBadge label="图片 API" :value="store.geminiStatus" sub="图片接口模式" :status="store.geminiStatus === '已配置' ? 'ok' : 'idle'" />
          <StatusBadge label="Gemini Web" :value="store.geminiWebStatus" sub="会员网页登录态" :status="store.geminiWebStatus === '已登录' ? 'ok' : 'idle'" />
        </div>

        <div class="flex gap-2">
          <button class="btn-ghost flex-1 text-xs py-2" :disabled="loginLoading" @click="doLogin">
            {{ loginLoading ? '连接中…' : '平台登录' }}
          </button>
          <button class="btn-primary flex-1 text-xs py-2" :disabled="geminiLoginLoading" @click="doGeminiLogin">
            {{ geminiLoginLoading ? '连接中…' : 'Gemini 预登录' }}
          </button>
        </div>
      </GlassCard>

      <!-- 通道说明 -->
      <GlassCard class="!p-5">
        <div class="glass-inset p-3 rounded-xl" style="border-color: rgba(240,185,11,0.15);">
          <strong class="text-white text-xs">当前图片通道</strong>
          <p class="text-xs mt-0.5" style="color: rgba(148,163,184,0.7);">{{ store.providerLabel }}</p>
        </div>
      </GlassCard>
    </aside>

    <!-- ═══ 中栏：选题 + 模板 + 批量 + 排版 ═══ -->
    <section class="pipeline__main">
      <!-- 选题策划台 -->
      <GlassCard class="!p-6" id="composeStudio">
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
            <span class="text-sm" style="color: rgba(148,163,184,0.8);">生成文章时同步生成封面</span>
          </label>

          <!-- API 配置 -->
          <div class="grid grid-cols-3 gap-3 pt-3" style="border-top: 1px solid rgba(255,255,255,0.06);">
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
        <GlassCard class="!p-5" id="templateSection">
          <div class="flex items-center justify-between mb-3">
            <div>
              <p class="kicker">Templates</p>
              <h2 class="section-title text-base">选题模板库</h2>
            </div>
            <span class="meta-pill">{{ store.templates.length ? `${store.templates.length} 个` : '加载中' }}</span>
          </div>
          <div class="space-y-2 max-h-60 overflow-y-auto pr-1">
            <article v-for="tpl in store.templates" :key="tpl.id" class="glass-inset p-3 rounded-xl transition-all duration-150 cursor-pointer"
              :style="{ ...store.activeTemplateId === tpl.id && { background: 'rgba(240,185,11,0.1)', borderColor: 'rgba(240,185,11,0.25)' } }"
              @click="applyTemplate(tpl)">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <h3 class="text-sm font-semibold text-white truncate">{{ tpl.name }}</h3>
                  <p class="text-xs mt-0.5 line-clamp-2" style="color: rgba(148,163,184,0.6);">{{ tpl.summary }}</p>
                </div>
                <button class="btn-ghost-sm flex-shrink-0" @click.stop="applyTemplate(tpl)">套用</button>
              </div>
              <div class="flex gap-1.5 mt-2 flex-wrap">
                <span v-for="tag in [tpl.tone, tpl.audience, tpl.length].filter(Boolean)" :key="tag" class="text-[10px] rounded-full px-2 py-0.5" style="background: rgba(240,185,11,0.1); color: #F0B90B; border: 1px solid rgba(240,185,11,0.15);">{{ tag }}</span>
              </div>
            </article>
            <p v-if="!store.templates.length" class="text-xs text-center py-6" style="color: rgba(148,163,184,0.4);">暂无模板</p>
          </div>
        </GlassCard>

        <GlassCard class="!p-5">
          <p class="kicker">Package</p>
          <h2 class="section-title text-base mb-3">生成结果摘要</h2>
          <div class="grid grid-cols-2 gap-2 mb-3">
            <div class="glass-inset p-3 rounded-xl">
              <p class="text-xs mb-1" style="color: rgba(148,163,184,0.5);">主题</p>
              <p class="text-sm font-semibold text-white truncate">{{ store.packageResult.theme || '未记录' }}</p>
            </div>
            <div class="glass-inset p-3 rounded-xl">
              <p class="text-xs mb-1" style="color: rgba(148,163,184,0.5);">模型</p>
              <p class="text-sm font-semibold text-white truncate">{{ store.packageResult.model || '-' }}</p>
            </div>
          </div>
          <div>
            <p class="text-xs mb-2" style="color: rgba(148,163,184,0.5);">关键词</p>
            <div class="flex flex-wrap gap-1.5">
              <span v-for="kw in store.packageResult.keywords" :key="kw" class="text-xs rounded-full px-2.5 py-0.5" style="background: rgba(240,185,11,0.1); color: #F0B90B; border: 1px solid rgba(240,185,11,0.15);">{{ kw }}</span>
              <span v-if="!store.packageResult.keywords.length" class="text-xs" style="color: rgba(148,163,184,0.4);">-</span>
            </div>
          </div>
        </GlassCard>
      </div>

      <!-- 批量队列 -->
      <GlassCard class="!p-6" id="lightOpsKit">
        <div class="light-kit__head">
          <div>
            <p class="kicker">Light Ops Kit</p>
            <h2 class="section-title mb-1">轻量运营工具箱</h2>
            <p class="section-copy">借鉴内容日历和批量运营工具，但只保留秒级可用的小功能，不默认触发重模型任务。</p>
          </div>
          <span class="meta-pill">0 heavy jobs</span>
        </div>

        <div class="light-kit">
          <section class="light-panel light-panel--calendar">
            <div class="light-panel__title">
              <span>内容日历</span>
              <small>本地排期草稿</small>
            </div>
            <div class="calendar-strip">
              <article
                v-for="slot in contentCalendar"
                :key="slot.key"
                class="calendar-slot"
                :class="{ 'calendar-slot--today': slot.isToday }"
              >
                <strong>{{ slot.day }}</strong>
                <span>{{ slot.weekday }}</span>
                <p>{{ slot.action }}</p>
              </article>
            </div>
          </section>

          <section class="light-panel">
            <div class="light-panel__title">
              <span>短视频脚本</span>
              <small>模板化生成</small>
            </div>
            <div class="script-grid">
              <button
                v-for="tpl in scriptTemplates"
                :key="tpl.key"
                class="script-card"
                type="button"
                @click="applyScriptTemplate(tpl)"
              >
                <strong>{{ tpl.title }}</strong>
                <span>{{ tpl.desc }}</span>
              </button>
            </div>
          </section>

          <section class="light-panel">
            <div class="light-panel__title">
              <span>标题模板库</span>
              <small>点击套用</small>
            </div>
            <div class="headline-grid">
              <button
                v-for="tpl in headlineTemplates"
                :key="tpl.key"
                class="headline-chip"
                type="button"
                @click="applyHeadlineTemplate(tpl)"
              >{{ tpl.label }}</button>
            </div>
          </section>

          <section class="light-panel light-panel--checklist">
            <div class="light-panel__title">
              <span>发布检查</span>
              <small>{{ publishChecklistDone }}/{{ publishChecklist.length }} 已完成</small>
            </div>
            <ul class="publish-checklist">
              <li
                v-for="item in publishChecklist"
                :key="item.key"
                :class="{ 'is-done': item.done }"
              >
                <span />
                {{ item.label }}
              </li>
            </ul>
          </section>
        </div>
      </GlassCard>

      <GlassCard class="!p-6" id="batchSection">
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
                <p class="text-xs" style="color: rgba(148,163,184,0.5);">{{ s.label }}</p>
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
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold flex-shrink-0" :class="{ 'bg-yellow-500/10 text-yellow-300': item.status === 'pending', 'bg-emerald-500/10 text-emerald-400': item.status === 'done', 'bg-rose-500/10 text-rose-400': item.status === 'failed', 'bg-amber-500/10 text-amber-400': item.status === 'running' }">{{ statusMap[item.status] || item.status }}</span>
                </div>
                <p v-if="item.message" class="mt-0.5 line-clamp-1" style="color: rgba(148,163,184,0.5);">{{ item.message }}</p>
              </article>
            </div>
          </div>
        </div>
      </GlassCard>

      <!-- 视频/音频转 LRC -->
      <GlassCard class="!p-6" id="lrcStudio">
        <div class="lrc-studio__head">
          <div>
            <p class="kicker">Media Lyrics</p>
            <h2 class="section-title mb-1">视频/音频转 LRC</h2>
            <p class="section-copy">批量文件由前端逐一排队，后端每次只处理一个文件，降低内存和 CPU 峰值。</p>
          </div>
          <span class="meta-pill">{{ lrcStats.done }}/{{ lrcStats.total }} 已完成</span>
        </div>

        <div class="lrc-studio">
          <label
            class="lrc-studio__drop"
            :class="{ 'is-busy': lrcRunning }"
          >
            <input
              ref="lrcFileInput"
              type="file"
              accept="audio/*,video/*"
              multiple
              hidden
              :disabled="lrcRunning"
              @change="onLrcFiles"
            />
            <span class="lrc-studio__mark">LRC</span>
            <strong>{{ lrcQueue.length ? `${lrcQueue.length} 个文件已入队` : '选择音频或视频文件' }}</strong>
            <small>支持多选；视频会在服务端抽离音频后生成时间轴歌词。</small>
          </label>

          <div class="lrc-studio__ops">
            <div class="lrc-studio__stats">
              <article>
                <span>等待</span>
                <strong>{{ lrcStats.pending }}</strong>
              </article>
              <article>
                <span>成功</span>
                <strong>{{ lrcStats.done }}</strong>
              </article>
              <article>
                <span>失败</span>
                <strong>{{ lrcStats.failed }}</strong>
              </article>
            </div>
            <div class="lrc-studio__actions">
              <button class="btn-primary text-xs" :disabled="!lrcQueue.length || lrcRunning" @click="runLrcQueue">
                {{ lrcRunning ? '队列处理中…' : '开始生成 LRC' }}
              </button>
              <button class="btn-secondary text-xs" :disabled="!lrcStats.done" @click="downloadAllLrc('lrc')">下载 LRC</button>
              <button class="btn-secondary text-xs" :disabled="!lrcStats.done" @click="downloadAllLrc('srt')">下载 SRT</button>
              <button class="btn-secondary text-xs" :disabled="!lrcStats.done" @click="downloadAllLrc('vtt')">下载 VTT</button>
              <button class="btn-ghost text-xs" :disabled="lrcRunning && !lrcQueue.length" @click="clearLrcQueue">清空</button>
            </div>
          </div>
        </div>

        <div class="lrc-queue">
          <article v-for="task in lrcQueue" :key="task.id" class="lrc-task">
            <div class="lrc-task__main">
              <span class="lrc-task__type">{{ task.kind }}</span>
              <div class="min-w-0">
                <strong>{{ task.name }}</strong>
                <p>{{ task.message || `${formatBytes(task.size)} · ${task.statusLabel}` }}</p>
              </div>
            </div>
            <div class="lrc-task__side">
              <span class="lrc-task__status" :class="`is-${task.status}`">{{ task.statusLabel }}</span>
              <button class="btn-ghost-sm" :disabled="!task.lrc" @click="downloadLrc(task, 'lrc')">LRC</button>
              <button class="btn-ghost-sm" :disabled="!task.lrc" @click="downloadLrc(task, 'srt')">SRT</button>
              <button class="btn-ghost-sm" :disabled="!task.lrc" @click="downloadLrc(task, 'vtt')">VTT</button>
            </div>
          </article>
          <p v-if="!lrcQueue.length" class="lrc-queue__empty">选择文件后会在这里看到逐个处理的进度。</p>
        </div>
      </GlassCard>

      <!-- 排版发布 -->
      <GlassCard class="!p-6" id="publishStudio">
        <p class="kicker">Publish</p>
        <h2 class="section-title mb-1">排版与发布</h2>
        <p class="section-copy mb-4">标题、摘要、正文统一核对后提交。</p>

        <form @submit.prevent="doPublish" class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <label>
              <span class="field-label">标题 <span style="color: rgba(148,163,184,0.4); font-weight: 400;">（{{ store.publishForm.title.length }} 字）</span></span>
              <input v-model="store.publishForm.title" type="text" class="glass-input" placeholder="生成后自动回填" />
            </label>
            <label>
              <span class="field-label">作者</span>
              <input v-model="store.publishForm.author" type="text" class="glass-input" placeholder="展示作者名" />
            </label>
            <label class="col-span-2">
              <span class="field-label">摘要 <span style="color: rgba(148,163,184,0.4); font-weight: 400;">（{{ store.publishForm.digest.length }} 字）</span></span>
              <textarea v-model="store.publishForm.digest" class="glass-input resize-none h-14" placeholder="文章摘要" />
            </label>
          </div>
          <div class="grid grid-cols-3 gap-3 items-end pt-3" style="border-top: 1px solid rgba(255,255,255,0.06);">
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
              <span class="text-sm" style="color: rgba(148,163,184,0.8);">直接提交</span>
            </label>
          </div>
          <label>
            <span class="field-label">正文内容 <span style="color: rgba(148,163,184,0.4); font-weight: 400;">（{{ store.publishForm.content.length }} 字）</span></span>
            <textarea v-model="store.publishForm.content" class="glass-input resize-none h-40 font-mono text-xs" placeholder="支持直接粘贴正文。" />
          </label>
          <div class="flex justify-end">
            <button type="submit" class="btn-primary px-5" :disabled="publishBusy">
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
    <aside class="pipeline__right">
      <GlassCard class="!p-5" id="opsStudio">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="kicker">Operations</p>
            <h2 class="section-title text-base">运行追踪</h2>
          </div>
          <button class="btn-ghost-sm" @click="store.fetchHistory()">刷新</button>
        </div>

        <div v-if="store.activeTask" class="mb-3 p-3 rounded-xl glass-inset" :style="store.isRunning ? { background: 'rgba(16,185,129,0.06)', borderColor: 'rgba(16,185,129,0.15)' } : undefined">
          <div class="flex items-center gap-2 mb-1">
            <span :class="store.isRunning ? 'status-dot-running' : 'status-dot-idle'" />
            <span class="text-xs font-semibold text-white">{{ store.taskLabelText(store.activeTask) }}</span>
            <span class="meta-pill ml-auto text-[10px]">{{ store.taskStatusLabel(store.activeTask.status) }}</span>
          </div>
          <p class="text-xs" style="color: rgba(148,163,184,0.6);">{{ store.activeTask.message ?? '' }}</p>
        </div>

        <div class="space-y-2 max-h-96 overflow-y-auto pr-1">
          <article v-for="run in store.history" :key="run.id" class="glass-inset p-2.5 rounded-xl text-xs">
            <div class="flex items-start justify-between gap-2 mb-0.5">
              <div>
                <p class="capitalize" style="color: rgba(148,163,184,0.6);">{{ run.kind }}</p>
                <p class="font-semibold text-white">{{ run.title || run.theme || '-' }}</p>
              </div>
              <span class="px-2 py-0.5 rounded-full flex-shrink-0 font-semibold text-[10px]" :class="run.status === 'completed' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'">{{ run.status === 'completed' ? '成功' : '失败' }}</span>
            </div>
            <p style="color: rgba(148,163,184,0.5);">{{ formatTime(run.createdAt) }}</p>
            <p v-if="run.error" class="text-rose-400 mt-0.5 line-clamp-1">{{ run.error }}</p>
            <a v-if="run.screenshotPath" :href="run.screenshotPath" target="_blank" rel="noreferrer" class="text-yellow-400 mt-0.5 inline-block hover:underline">查看截图</a>
          </article>
          <p v-if="!store.history.length" class="text-xs text-center py-6" style="color: rgba(148,163,184,0.4);">暂无记录</p>
        </div>
      </GlassCard>
    </aside>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import GlassCard from './GlassCard.vue'
import StatusBadge from './StatusBadge.vue'
import { useAppStore } from '../stores/app.js'

const store = useAppStore()
const composeBusy = ref(false)
const publishBusy = ref(false)
const loginLoading = ref(false)
const geminiLoginLoading = ref(false)
const batchThemesText = ref('')
const lrcFileInput = ref(null)
const lrcQueue = ref([])
const lrcRunning = ref(false)
let lrcTaskSeq = 0

const scriptTemplates = [
  { key: 'hook', title: '30 秒口播', desc: '开头钩子 + 3 个要点 + 行动引导', intro: '先用一句反常识观点抓住注意力。' },
  { key: 'list', title: '清单型短视频', desc: '教程、避坑、复盘都能用', intro: '把主题拆成 3 到 5 个可执行步骤。' },
  { key: 'story', title: '案例故事', desc: '问题、转折、结果、启发', intro: '从一个具体场景切入，减少空泛表达。' },
]

const statusMap = { pending: '待处理', running: '进行中', done: '已完成', failed: '失败' }

const headlineTemplates = [
  { key: 'why', label: '为什么{主题}正在变重要？', pattern: '为什么{theme}正在变重要？' },
  { key: 'mistakes', label: '{主题}最容易踩的 3 个坑', pattern: '{theme}最容易踩的 3 个坑' },
  { key: 'guide', label: '一篇讲清{主题}怎么做', pattern: '一篇讲清{theme}怎么做' },
  { key: 'compare', label: '{主题}前后变化对比', pattern: '{theme}前后变化对比' },
  { key: 'checklist', label: '{主题}执行清单', pattern: '{theme}执行清单' },
  { key: 'case', label: '从一个案例看懂{主题}', pattern: '从一个案例看懂{theme}' },
]

const batchStats = computed(() => [
  { label: '待处理', value: store.batchPendingCount },
  { label: '进行中', value: store.batchRunningCount },
  { label: '已完成', value: store.batchDoneCount },
])
const lrcStats = computed(() => {
  const total = lrcQueue.value.length
  const pending = lrcQueue.value.filter((item) => item.status === 'pending').length
  const done = lrcQueue.value.filter((item) => item.status === 'done').length
  const failed = lrcQueue.value.filter((item) => item.status === 'failed').length
  return { total, pending, done, failed }
})

const contentCalendar = computed(() => {
  const actions = ['选题定稿', '脚本打磨', '封面制作', '发布复盘', '素材归档']
  const base = new Date()
  return Array.from({ length: 5 }, (_, index) => {
    const date = new Date(base)
    date.setDate(base.getDate() + index)
    return {
      key: date.toISOString().slice(0, 10),
      day: `${date.getMonth() + 1}/${date.getDate()}`,
      weekday: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()],
      action: actions[index % actions.length],
      isToday: index === 0,
    }
  })
})

const publishChecklist = computed(() => [
  { key: 'title', label: '标题已填写', done: Boolean(store.publishForm.title?.trim()) },
  { key: 'digest', label: '摘要已填写', done: Boolean(store.publishForm.digest?.trim()) },
  { key: 'content', label: '正文已准备', done: (store.publishForm.content?.trim()?.length || 0) > 80 },
  { key: 'cover', label: '封面已准备', done: Boolean(store.coverPreviewSrc || store.geminiPrompt?.trim()) },
  { key: 'lrc', label: '字幕/LRC 可选', done: lrcStats.value.done > 0 },
])

const publishChecklistDone = computed(() => publishChecklist.value.filter((item) => item.done).length)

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

function mediaKind(file) {
  if (file.type.startsWith('video/')) return 'VIDEO'
  if (file.type.startsWith('audio/')) return 'AUDIO'
  const ext = file.name.split('.').pop()?.toLowerCase()
  return ['mp4', 'mov', 'mkv', 'avi', 'webm', 'wmv', 'm4v'].includes(ext) ? 'VIDEO' : 'AUDIO'
}

function formatBytes(bytes = 0) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / (1024 ** index)).toFixed(index ? 1 : 0)} ${units[index]}`
}

function lrcBaseName(name = 'media') {
  return (name.replace(/\.[^.]+$/, '') || 'media').replace(/[\\/:*?"<>|]/g, '_')
}

function onLrcFiles(event) {
  const files = Array.from(event.target.files || [])
  event.target.value = ''
  if (!files.length) return
  lrcQueue.value = files.map((file) => ({
    id: ++lrcTaskSeq,
    file,
    name: file.name,
    size: file.size,
    kind: mediaKind(file),
    status: 'pending',
    statusLabel: '等待处理',
    message: '',
    lrc: '',
    segments: [],
    lrcFilename: `${lrcBaseName(file.name)}.lrc`,
  }))
}

async function runLrcQueue() {
  if (lrcRunning.value || !lrcQueue.value.length) return
  lrcRunning.value = true
  for (const task of lrcQueue.value) {
    if (task.status === 'done') continue
    task.status = 'running'
    task.statusLabel = '识别中'
    task.message = task.kind === 'VIDEO' ? '正在抽离音频并生成 LRC' : '正在生成 LRC'
    const formData = new FormData()
    formData.append('file', task.file)
    try {
      const res = await fetch('/api/v1/media/lrc', { method: 'POST', body: formData })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`)
      task.status = 'done'
      task.statusLabel = '已完成'
      task.message = `${data.model || 'AI'} · ${(data.segments || []).length || 1} 段时间轴`
      task.lrc = data.lrc
      task.segments = Array.isArray(data.segments) ? data.segments : []
      task.lrcFilename = data.lrcFilename || `${lrcBaseName(task.name)}.lrc`
    } catch (error) {
      task.status = 'failed'
      task.statusLabel = '失败'
      task.message = error?.message || '生成失败'
    }
  }
  lrcRunning.value = false
}

function downloadBlob(filename, content) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function secondsToSrtTime(value = 0) {
  const totalMs = Math.max(0, Math.round(Number(value || 0) * 1000))
  const ms = totalMs % 1000
  const totalSeconds = Math.floor(totalMs / 1000)
  const seconds = totalSeconds % 60
  const totalMinutes = Math.floor(totalSeconds / 60)
  const minutes = totalMinutes % 60
  const hours = Math.floor(totalMinutes / 60)
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(ms).padStart(3, '0')}`
}

function secondsToVttTime(value = 0) {
  return secondsToSrtTime(value).replace(',', '.')
}

function parseLrcSegments(lrc = '') {
  return String(lrc).split('\n').map((line) => {
    const match = line.match(/^\[(\d{2}):(\d{2}(?:\.\d{1,3})?)\](.*)$/)
    if (!match) return null
    return { start: Number(match[1]) * 60 + Number(match[2]), text: match[3].trim() }
  }).filter(Boolean)
}

function normalizeSegments(task) {
  const source = Array.isArray(task?.segments) && task.segments.length ? task.segments : parseLrcSegments(task?.lrc)
  return source.map((segment, index) => ({
    start: Number(segment.start || 0),
    end: Number(segment.end || segment.start + 3 || (index + 1) * 3),
    text: String(segment.text || '').trim(),
  })).filter((segment) => segment.text)
}

function buildSrt(task) {
  return normalizeSegments(task).map((segment, index) => [
    String(index + 1),
    `${secondsToSrtTime(segment.start)} --> ${secondsToSrtTime(segment.end)}`,
    segment.text,
  ].join('\n')).join('\n\n')
}

function buildVtt(task) {
  const body = normalizeSegments(task).map((segment) => [
    `${secondsToVttTime(segment.start)} --> ${secondsToVttTime(segment.end)}`,
    segment.text,
  ].join('\n')).join('\n\n')
  return `WEBVTT\n\n${body}\n`
}

function taskSubtitleContent(task, format = 'lrc') {
  if (format === 'srt') return buildSrt(task)
  if (format === 'vtt') return buildVtt(task)
  return task?.lrc || ''
}

function taskSubtitleFilename(task, format = 'lrc') {
  return `${lrcBaseName(task?.name || task?.lrcFilename || 'media')}.${format}`
}

function downloadLrc(task, format = 'lrc') {
  if (!task?.lrc) return
  downloadBlob(taskSubtitleFilename(task, format), taskSubtitleContent(task, format))
}

function downloadAllLrc(format = 'lrc') {
  lrcQueue.value.filter((task) => task.lrc).forEach((task, index) => {
    setTimeout(() => downloadLrc(task, format), index * 180)
  })
}

function clearLrcQueue() {
  if (lrcRunning.value) return
  lrcQueue.value = []
  if (lrcFileInput.value) lrcFileInput.value.value = ''
}

function applyTemplate(tpl) {
  store.activeTemplateId = tpl.id
  if (tpl.audience) store.composeForm.audience = tpl.audience
  if (tpl.tone) store.composeForm.tone = tpl.tone
  if (tpl.length) store.composeForm.length = tpl.length
  if (tpl.angle) store.composeForm.angle = tpl.angle
  if (tpl.notes) store.composeForm.notes = tpl.notes
}

function applyScriptTemplate(tpl) {
  const theme = store.composeForm.theme || store.publishForm.title || '当前选题'
  const draft = [
    `# ${theme} - ${tpl.title}`,
    '',
    `开场：${tpl.intro}`,
    '',
    '1. 痛点：用户现在最关心什么？',
    '2. 关键信息：用一句话说清楚核心判断。',
    '3. 操作建议：给出一个马上能做的动作。',
    '4. 结尾：引导收藏、评论或私信领取资料。',
  ].join('\n')
  store.publishForm.content = draft
  if (!store.publishForm.title) store.publishForm.title = `${theme}｜${tpl.title}`
  if (!store.publishForm.digest) store.publishForm.digest = `${tpl.desc}，适合快速生成短视频口播草稿。`
  store.publishForm.contentType = 'markdown'
}

function applyHeadlineTemplate(tpl) {
  const theme = store.composeForm.theme || store.packageResult.theme || '你的主题'
  store.publishForm.title = tpl.pattern.replace('{theme}', theme)
}

function formatTime(ts) {
  if (!ts) return '-'
  try { return new Date(ts).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }
  catch { return ts }
}
</script>

<style scoped>
.pipeline {
  display: grid;
  grid-template-columns: 260px 1fr 300px;
  gap: 16px;
  align-items: start;
}
.pipeline__sidebar { display: flex; flex-direction: column; gap: 16px; }
.pipeline__main   { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.pipeline__right  { display: flex; flex-direction: column; gap: 16px; }

.light-kit__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.light-kit {
  display: grid;
  grid-template-columns: 1.25fr 1fr 0.9fr;
  gap: 12px;
}
.light-panel {
  min-width: 0;
  padding: 14px;
  border: 1px solid rgba(255,255,255,0.07);
  border-radius: 16px;
  background:
    linear-gradient(135deg, rgba(255,255,255,0.055), rgba(255,255,255,0.018)),
    rgba(15,23,42,0.32);
}
.light-panel__title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}
.light-panel__title span {
  color: #fff;
  font-size: 14px;
  font-weight: 800;
}
.light-panel__title small {
  color: rgba(148,163,184,0.58);
  font-size: 11px;
}
.calendar-strip {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}
.calendar-slot {
  min-height: 104px;
  padding: 12px 10px;
  border-radius: 14px;
  background: rgba(255,255,255,0.035);
  border: 1px solid rgba(255,255,255,0.055);
}
.calendar-slot--today {
  background: linear-gradient(180deg, rgba(240,185,11,0.18), rgba(240,185,11,0.05));
  border-color: rgba(240,185,11,0.28);
}
.calendar-slot strong {
  display: block;
  color: #fff;
  font-size: 18px;
  line-height: 1;
}
.calendar-slot span {
  display: block;
  margin-top: 6px;
  color: rgba(148,163,184,0.64);
  font-size: 11px;
}
.calendar-slot p {
  margin-top: 14px;
  color: #F0B90B;
  font-size: 12px;
  font-weight: 800;
}
.script-grid {
  display: grid;
  gap: 8px;
}
.headline-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.headline-chip {
  padding: 7px 10px;
  border: 1px solid rgba(255,255,255,0.07);
  border-radius: 999px;
  color: rgba(226,232,240,0.86);
  background: rgba(255,255,255,0.04);
  font-size: 11px;
  font-weight: 800;
  transition: transform 0.16s ease, border-color 0.16s ease, background 0.16s ease;
}
.headline-chip:hover {
  transform: translateY(-1px);
  color: #111827;
  background: #F0B90B;
  border-color: rgba(240,185,11,0.45);
}
.script-card {
  padding: 12px;
  border: 1px solid rgba(255,255,255,0.07);
  border-radius: 14px;
  background: rgba(255,255,255,0.035);
  text-align: left;
  transition: transform 0.16s ease, border-color 0.16s ease, background 0.16s ease;
}
.script-card:hover {
  transform: translateY(-1px);
  border-color: rgba(240,185,11,0.28);
  background: rgba(240,185,11,0.08);
}
.script-card strong {
  display: block;
  color: #fff;
  font-size: 13px;
}
.script-card span {
  display: block;
  margin-top: 4px;
  color: rgba(148,163,184,0.62);
  font-size: 11px;
}
.publish-checklist {
  display: grid;
  gap: 8px;
}
.publish-checklist li {
  display: flex;
  align-items: center;
  gap: 8px;
  color: rgba(148,163,184,0.72);
  font-size: 12px;
}
.publish-checklist li span {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: rgba(148,163,184,0.22);
  box-shadow: 0 0 0 4px rgba(148,163,184,0.05);
}
.publish-checklist li.is-done {
  color: #c7f9df;
}
.publish-checklist li.is-done span {
  background: #34d399;
  box-shadow: 0 0 0 4px rgba(52,211,153,0.12);
}

.lrc-studio__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.lrc-studio {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(280px, 0.9fr);
  gap: 14px;
}
.lrc-studio__drop {
  min-height: 150px;
  display: grid;
  place-items: center;
  align-content: center;
  gap: 8px;
  padding: 22px;
  border: 1px dashed rgba(240,185,11,0.28);
  border-radius: 8px;
  background:
    linear-gradient(135deg, rgba(240,185,11,0.08), rgba(255,255,255,0.03)),
    rgba(15,23,42,0.38);
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease;
}
.lrc-studio__drop:hover {
  border-color: rgba(240,185,11,0.55);
  background:
    linear-gradient(135deg, rgba(240,185,11,0.12), rgba(255,255,255,0.04)),
    rgba(15,23,42,0.45);
}
.lrc-studio__drop.is-busy {
  cursor: wait;
  opacity: 0.72;
}
.lrc-studio__mark {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 8px;
  color: #111827;
  background: #F0B90B;
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0;
}
.lrc-studio__drop strong {
  color: #fff;
  font-size: 15px;
}
.lrc-studio__drop small {
  max-width: 360px;
  color: rgba(148,163,184,0.72);
  text-align: center;
  font-size: 12px;
  line-height: 1.6;
}
.lrc-studio__ops {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.lrc-studio__stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.lrc-studio__stats article {
  min-height: 70px;
  padding: 12px;
  border-radius: 8px;
  background: rgba(255,255,255,0.04);
  border: 1px solid rgba(255,255,255,0.07);
}
.lrc-studio__stats span {
  display: block;
  color: rgba(148,163,184,0.62);
  font-size: 11px;
}
.lrc-studio__stats strong {
  display: block;
  margin-top: 8px;
  color: #fff;
  font-size: 24px;
  line-height: 1;
}
.lrc-studio__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.lrc-queue {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 14px;
}
.lrc-task {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px;
  border-radius: 8px;
  background: rgba(255,255,255,0.035);
  border: 1px solid rgba(255,255,255,0.06);
}
.lrc-task__main {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
}
.lrc-task__type {
  flex: none;
  width: 48px;
  padding: 4px 0;
  border-radius: 6px;
  color: #F0B90B;
  background: rgba(240,185,11,0.1);
  border: 1px solid rgba(240,185,11,0.18);
  font-size: 10px;
  font-weight: 900;
  text-align: center;
}
.lrc-task strong {
  display: block;
  max-width: 520px;
  overflow: hidden;
  color: #fff;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lrc-task p {
  margin: 2px 0 0;
  color: rgba(148,163,184,0.58);
  font-size: 12px;
}
.lrc-task__side {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}
.lrc-task__status {
  min-width: 62px;
  padding: 4px 8px;
  border-radius: 999px;
  color: rgba(148,163,184,0.8);
  background: rgba(148,163,184,0.1);
  font-size: 11px;
  font-weight: 800;
  text-align: center;
}
.lrc-task__status.is-running {
  color: #F0B90B;
  background: rgba(240,185,11,0.12);
}
.lrc-task__status.is-done {
  color: #34d399;
  background: rgba(52,211,153,0.12);
}
.lrc-task__status.is-failed {
  color: #fb7185;
  background: rgba(251,113,133,0.12);
}
.lrc-queue__empty {
  padding: 18px;
  border-radius: 8px;
  color: rgba(148,163,184,0.5);
  background: rgba(255,255,255,0.03);
  border: 1px solid rgba(255,255,255,0.05);
  text-align: center;
  font-size: 12px;
}

@media (max-width: 1200px) {
  .pipeline { grid-template-columns: 1fr; }
  .pipeline__sidebar, .pipeline__right { display: none; }
  .light-kit { grid-template-columns: 1fr; }
  .lrc-studio { grid-template-columns: 1fr; }
}

@media (max-width: 680px) {
  .lrc-studio__head,
  .light-kit__head,
  .lrc-task {
    align-items: stretch;
    flex-direction: column;
  }
  .calendar-strip {
    grid-template-columns: 1fr;
  }
  .lrc-task__side {
    justify-content: space-between;
  }
  .lrc-studio__stats {
    grid-template-columns: 1fr;
  }
}
</style>
