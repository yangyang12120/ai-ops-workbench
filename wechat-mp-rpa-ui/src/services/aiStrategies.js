const PAGE_LABELS = {
  dashboard: '态势总览',
  kanban: '任务看板',
  products: '产品管理',
  customers: '客户管理',
  operations: '运营工作',
  monitoring: '监测排班',
  'doc-editor': '个人文档库',
  'sop-engine': 'AI 流程引擎',
  'training-vault': '档案库',
  pipeline: '发布流水线',
  files: '个人库',
  'media-transcribe': '媒体转写',
}

const SCENE_LABELS = {
  investment: '新媒体运营',
  operation: '舆情公关',
}

const SHARED_OPERATION_STRATEGIES = [
  {
    id: 'operation-risk-brief',
    icon: 'RISK',
    label: '风险研判',
    desc: '快速识别风险等级、触发原因和处置优先级',
    pages: ['dashboard', 'kanban', 'monitoring', 'training-vault'],
    pushKanban: false,
    prompt: [
      '请按当前板块生成一份风险研判：',
      '1. 先给风险等级和一句话结论',
      '2. 列出3-5个触发信号或证据',
      '3. 判断影响对象：客户、产品、平台、人员或流程',
      '4. 给出立即动作、观察动作和升级条件',
      '输出要适合运营负责人快速决策。',
    ].join('\n'),
  },
  {
    id: 'operation-action-plan',
    icon: 'TASK',
    label: '行动方案',
    desc: '拆成负责人、优先级、截止时间清晰的任务',
    pages: ['dashboard', 'kanban', 'products', 'customers', 'operations', 'monitoring', 'training-vault'],
    pushKanban: true,
    prompt: [
      '请把当前需求拆解成可执行行动方案：',
      '- 按紧急/高/中/低优先级排列',
      '- 每项包含：任务描述、负责人角色、截止建议、验收标准',
      '- 标出依赖关系和需要补充的数据',
      '- 输出5-8个核心任务',
      '格式：序号. [优先级] 任务描述 | 负责人 | 截止建议 | 验收标准',
    ].join('\n'),
  },
  {
    id: 'operation-sop-generate',
    icon: 'SOP',
    label: '生成 SOP',
    desc: '沉淀为可复用流程、检查点和异常处理',
    pages: ['kanban', 'products', 'customers', 'operations', 'monitoring', 'doc-editor', 'sop-engine', 'training-vault'],
    pushKanban: true,
    prompt: [
      '请把当前内容沉淀为一份标准 SOP：',
      '1. 适用场景',
      '2. 输入资料',
      '3. 流程步骤',
      '4. 责任人',
      '5. 输出物',
      '6. 检查点',
      '7. 风险处理',
      '请尽量使用当前板块术语，不要泛泛而谈。',
    ].join('\n'),
  },
]

const SHARED_INVESTMENT_STRATEGIES = [
  {
    id: 'content-material-brief',
    icon: 'ASSET',
    label: '素材转选题',
    desc: '把资料转成可发布主题、素材清单和执行顺序',
    pages: ['dashboard', 'pipeline', 'files', 'media-transcribe'],
    pushKanban: true,
    prompt: [
      '请面向新媒体运营把当前资料转成可执行内容方案：',
      '1. 资料核心价值和目标受众',
      '2. 可发布选题、标题方向和平台建议',
      '3. 需要补充的素材、数据或图片',
      '4. 发布前检查项和复盘指标',
      '5. 可拆进任务看板的执行动作。',
    ].join('\n'),
  },
  {
    id: 'content-review-loop',
    icon: 'REVIEW',
    label: '复盘优化',
    desc: '围绕表现指标、内容问题和下一步改进生成建议',
    pages: ['dashboard', 'pipeline', 'files'],
    pushKanban: false,
    prompt: [
      '请面向新媒体运营生成复盘优化建议：',
      '1. 先判断内容目标是否清晰',
      '2. 预测或归纳阅读、互动、转化相关问题',
      '3. 给出标题、结构、表达、素材的优化动作',
      '4. 输出下一轮发布实验建议。',
    ].join('\n'),
  },
  {
    id: 'content-structure-remix',
    icon: 'STRUCT',
    label: '文章结构借鉴',
    desc: '拆解参考文章的结构节奏，转成原创选题、大纲和发布检查项',
    pages: ['dashboard', 'pipeline', 'files'],
    pushKanban: false,
    prompt: [
      '请面向新媒体运营做一份“参考文章结构借鉴”方案：',
      '1. 先抽象参考文章的结构地图：开头钩子、问题链、论证顺序、案例/数据位置、转折点和结尾引导',
      '2. 只借鉴结构和节奏，不复制原文、标题、金句、案例表述或连续句式',
      '3. 基于当前主题生成3个原创选题方向，每个方向给出标题、目标读者、核心观点和素材需求',
      '4. 输出一版原创公众号大纲，标注每一段要解决的问题和需要补充的事实',
      '5. 列出版权/事实核验提醒，明确哪些内容必须重新采写或改用自有素材。',
    ].join('\n'),
  },
]

const CREATOR_SKILL_STRATEGIES = [
  {
    id: 'creator-topic-diagnostic',
    scene: 'investment',
    page: 'pipeline',
    icon: 'DIAG',
    label: '选题诊断',
    desc: '按内容价值、受众、传播钩子和素材缺口给选题体检',
    pushKanban: false,
    prompt: [
      '请作为中文新媒体选题诊断器，诊断当前选题或草稿：',
      '1. 先给出一句话结论：值得写 / 需要收窄 / 暂缓',
      '2. 按“受众明确度、痛点强度、信息增量、传播钩子、素材充分度、平台适配”逐项打分，每项 1-5 分',
      '3. 找出最弱的 3 个环节，并给出可直接修改的标题、切入角度和素材补充建议',
      '4. 输出 3 个更适合公众号/小红书/朋友圈的改写选题',
      '5. 明确哪些判断是推断，哪些需要用户补充事实或数据。',
    ].join('\n'),
  },
  {
    id: 'creator-research-draft',
    scene: 'investment',
    page: 'pipeline',
    icon: 'RESE',
    label: '研究写作',
    desc: '把主题拆成资料清单、提纲、引用位和初稿生产路径',
    pushKanban: false,
    prompt: [
      '请按“研究到初稿”的工作流处理当前主题：',
      '1. 定义文章要回答的核心问题和目标读者',
      '2. 列出必须收集的资料清单：事实、数据、案例、观点、反方材料',
      '3. 生成一版公众号长文提纲，每一节标注需要的证据和引用位',
      '4. 写出开头 3 段示例，要求先抛问题、再给判断、再说明文章结构',
      '5. 给出事实核验清单，避免把推断写成事实。',
    ].join('\n'),
  },
  {
    id: 'creator-humanizer-polish',
    scene: 'investment',
    page: 'pipeline',
    icon: 'HUMN',
    label: '真人化润色',
    desc: '去掉 AI 腔、空话、模板感和过度排比',
    pushKanban: false,
    prompt: [
      '请对当前草稿做中文真人化润色，不要改变事实含义：',
      '1. 标出明显的 AI 腔、空话、套话、过度排比、三段式机械结构',
      '2. 把抽象表达改成更具体、更像真人编辑写出的句子',
      '3. 保留必要的专业判断，但减少“首先/其次/最后”等模板痕迹',
      '4. 输出“问题清单”和“润色后版本”两部分',
      '5. 如果原文事实不足，只做表达优化，不虚构数据或案例。',
    ].join('\n'),
  },
  {
    id: 'creator-hook-title-lab',
    scene: 'investment',
    page: 'pipeline',
    icon: 'HOOK',
    label: '标题 Hook',
    desc: '生成标题、开头钩子、金句和平台化表达',
    pushKanban: false,
    prompt: [
      '请为当前主题或草稿做标题与 Hook 实验：',
      '1. 输出 10 个公众号标题，分为信息增量型、冲突型、清单型、观点型、实用型',
      '2. 输出 5 个小红书标题，控制口语感，但不要夸张承诺',
      '3. 写 5 个开头钩子，每个不超过 80 字',
      '4. 提炼 5 句可做海报/卡片的金句',
      '5. 给每个标题标注适合平台、风险点和推荐指数。',
    ].join('\n'),
  },
  {
    id: 'creator-illustration-brief',
    scene: 'investment',
    page: 'pipeline',
    icon: 'SHOT',
    label: '正文配图',
    desc: '把观点、流程和隐喻转成插图需求与提示词',
    pushKanban: false,
    prompt: [
      '请从当前文章中提炼正文配图方案：',
      '1. 找出 3-5 个最适合配图的段落或观点',
      '2. 每张图给出：图名、要表达的观点、画面隐喻、构图元素、文字标签',
      '3. 生成适合中文文章正文插图的 AI 绘图提示词，风格要求温暖、克制、知识型、轻叙事',
      '4. 标注哪些图适合公众号正文，哪些适合小红书卡片',
      '5. 不要直接复述原文，要把抽象观点视觉化。',
    ].join('\n'),
  },
  {
    id: 'creator-social-card-pack',
    scene: 'investment',
    page: 'pipeline',
    icon: 'CARD',
    label: '小红书卡片',
    desc: '把长文拆成小红书轮播、公众号封面和分享卡结构',
    pushKanban: false,
    prompt: [
      '请把当前文章拆成一组可分发视觉卡片：',
      '1. 输出 6-8 张小红书轮播卡片，每张包含标题、主文案、辅助说明和视觉建议',
      '2. 输出 1 张公众号封面方案：主标题、副标题、画面元素、留白区域',
      '3. 输出 1 张朋友圈分享图方案：一句话观点、金句、署名/栏目位',
      '4. 标注每张卡片对应原文哪一段，避免断章取义',
      '5. 给出最终发布顺序和封面优先级。',
    ].join('\n'),
  },
]

export const AI_STRATEGY_PRESETS = [
  {
    id: 'kanban-priority-cleanup',
    scene: 'operation',
    page: 'kanban',
    icon: 'BOARD',
    label: '任务优先级梳理',
    desc: '把零散需求转成看板可执行卡片',
    pushKanban: true,
    prompt: [
      '请面向任务看板整理当前需求：',
      '1. 识别所有待办事项',
      '2. 合并重复任务，拆开过大的任务',
      '3. 给出优先级、负责人角色、截止建议',
      '4. 标出阻塞点和需要同步的人',
      '输出格式必须适合推送到任务看板。',
    ].join('\n'),
  },
  {
    id: 'product-risk-matrix',
    scene: 'operation',
    page: 'products',
    icon: 'PROD',
    label: '产品风险矩阵',
    desc: '围绕产品、负责人、客户关联和风险点生成方案',
    pushKanban: true,
    prompt: [
      '请面向产品管理生成产品风险矩阵：',
      '1. 产品现状与核心风险',
      '2. 关联客户与影响范围',
      '3. 负责人和协同角色',
      '4. 风险等级、处置动作、复盘指标',
      '5. 需要进入任务看板的跟进项',
      '请用表格输出。',
    ].join('\n'),
  },
  {
    id: 'customer-followup-plan',
    scene: 'operation',
    page: 'customers',
    icon: 'CRM',
    label: '客户跟进策略',
    desc: '识别客户状态、续费意向、沟通动作和产品机会',
    pushKanban: true,
    prompt: [
      '请面向客户管理生成客户跟进策略：',
      '1. 判断客户当前状态和关系温度',
      '2. 提炼续费、风险、投诉、增购或沉默信号',
      '3. 给出下一次沟通目标、话术重点和材料准备',
      '4. 输出客户-产品关联机会',
      '5. 拆出需要进入任务看板的跟进动作。',
    ].join('\n'),
  },
  {
    id: 'operations-staff-plan',
    scene: 'operation',
    page: 'operations',
    icon: 'OPS',
    label: '运营人员策略',
    desc: '围绕成员池、岗位能力、考勤和成长方向给建议',
    pushKanban: true,
    prompt: [
      '请面向运营工作生成人员与执行策略：',
      '1. 识别人员能力、岗位匹配和当前负载',
      '2. 判断排班、考勤、交接或成长风险',
      '3. 给出人员调配建议和培训/复盘动作',
      '4. 标出需要负责人确认的事项',
      '5. 输出可执行任务清单。',
    ].join('\n'),
  },
  {
    id: 'sentiment-monitor-specialist-playbook',
    scene: 'operation',
    page: '*',
    pages: ['operations', 'monitoring'],
    icon: 'WATCH',
    label: '舆情监测专员策略',
    desc: '围绕监测专员岗位生成日常清单、客户响应、风险预警、复盘和成长建议',
    pushKanban: true,
    prompt: [
      '请基于“舆情监测专员”岗位生成可执行策略，岗位背景如下：',
      '岗位名称：舆情监测专员；所属部门：运营部；直接上级：侯英。',
      '核心职责：实时监测涉客户风险信息并群内预警；及时群内响应客户需求；积极响应并落实上级交办工作。',
      '绩效/薪资影响因素：重大失误或个人决策失误导致团队损失；客户需求响应速度；问题解决速度及能力。',
      '晋升路径：监测专员 → 监测分析师 → 策略运营 → 客户运营。',
      '请输出：',
      '1. 每日监测清单和班次交接重点',
      '2. 客户需求响应建议和群内同步话术',
      '3. 风险预警模板，包含触发条件、影响范围、负责人和下一步动作',
      '4. 问题复盘框架，区分重大失误、响应延迟和解决能力提升',
      '5. 个人成长与晋升建议，并拆成可推送到任务看板的行动项。',
    ].join('\n'),
  },
  {
    id: 'monitoring-schedule-guard',
    scene: 'operation',
    page: 'monitoring',
    icon: 'WATCH',
    label: '监测排班策略',
    desc: '检查排班覆盖、风险源、规则预警和交接闭环',
    pushKanban: true,
    prompt: [
      '请面向监测排班生成策略建议：',
      '1. 检查班次覆盖、人员负载和空档',
      '2. 识别风险源、预警规则和应急交接问题',
      '3. 给出节假日/特殊日期的排班建议',
      '4. 输出需要同步到任务看板的提醒或整改项',
      '请强调人力安全边界，不要自动覆盖原排班。',
    ].join('\n'),
  },
  {
    id: 'archive-intel-reuse',
    scene: 'operation',
    page: 'training-vault',
    icon: 'ARCH',
    label: '档案复用策略',
    desc: '把档案资料转成摘要、标签、复用场景和行动建议',
    pushKanban: false,
    prompt: [
      '请面向档案库生成资料复用策略：',
      '1. 概括资料用途和业务对象',
      '2. 提取标签、关键词、适用板块',
      '3. 标出可复用为客户话术、产品说明、排班规则或 SOP 的内容',
      '4. 给出后续归档、补充和检索建议。',
    ].join('\n'),
  },
  {
    id: 'doc-to-brief',
    scene: 'operation',
    page: 'doc-editor',
    icon: 'DOC',
    label: '文档转方案',
    desc: '把文档快速转成执行版、汇报版和风险版',
    pushKanban: false,
    prompt: [
      '请面向个人文档库把当前资料转成三版方案：',
      '1. 执行版：任务、负责人、时间节点',
      '2. 汇报版：背景、结论、关键依据',
      '3. 风险版：风险点、触发条件、预案',
      '最后给出还缺哪些资料。',
    ].join('\n'),
  },
  {
    id: 'sop-quality-review',
    scene: 'operation',
    page: 'sop-engine',
    icon: 'FLOW',
    label: 'SOP 质检',
    desc: '检查流程是否可执行、可交接、可验收',
    pushKanban: true,
    prompt: [
      '请面向 AI 流程引擎检查当前 SOP 或流程方案：',
      '1. 是否有清晰输入、输出和责任人',
      '2. 是否存在步骤缺口或审批断点',
      '3. 是否具备异常处理和复盘机制',
      '4. 给出改写后的精简 SOP',
      '5. 拆出需要补充到任务看板的整改项。',
    ].join('\n'),
  },
  ...CREATOR_SKILL_STRATEGIES,
  {
    id: 'content-topic-plan',
    scene: 'investment',
    page: 'pipeline',
    icon: 'POST',
    label: '选题策划',
    desc: '生成标题、角度、平台和执行顺序',
    pushKanban: true,
    prompt: [
      '请面向新媒体发布流水线生成内容策划：',
      '1. 目标受众和核心主题',
      '2. 3-5个可发布选题',
      '3. 每个选题的标题、平台、内容结构、素材需求',
      '4. 本周执行顺序和复盘指标。',
    ].join('\n'),
  },
  {
    id: 'content-copy-polish',
    scene: 'investment',
    page: 'dashboard',
    icon: 'COPY',
    label: '文案提炼',
    desc: '提炼标题、钩子、金句和发布口径',
    pushKanban: false,
    prompt: [
      '请面向新媒体运营提炼发布文案：',
      '1. 5个标题备选',
      '2. 3个开头钩子',
      '3. 正文分段大纲',
      '4. 可直接使用的金句',
      '5. 结尾互动引导。',
    ].join('\n'),
  },
  {
    id: 'media-transcribe-reuse',
    scene: 'investment',
    page: 'media-transcribe',
    icon: 'MEDIA',
    label: '转写复用',
    desc: '把音视频转写内容整理成摘要、切片和发布素材',
    pushKanban: false,
    prompt: [
      '请面向媒体转写结果生成复用方案：',
      '1. 内容摘要和关键时间点',
      '2. 可剪辑短视频片段',
      '3. 可改写为公众号/视频号/朋友圈的素材',
      '4. 需要人工核对的事实和表达。',
    ].join('\n'),
  },
  ...SHARED_INVESTMENT_STRATEGIES.map((strategy) => ({
    ...strategy,
    scene: 'investment',
    page: '*',
  })),
  ...SHARED_OPERATION_STRATEGIES.map((strategy) => ({
    ...strategy,
    scene: 'operation',
    page: '*',
  })),
]

export function getPageLabel(pageKey = '') {
  return PAGE_LABELS[pageKey] || pageKey || '当前板块'
}

export function getSceneLabel(sceneKey = '') {
  return SCENE_LABELS[sceneKey] || sceneKey || '当前场景'
}

export function getStrategiesForContext(sceneKey, pageKey) {
  const exact = AI_STRATEGY_PRESETS.filter((item) => item.scene === sceneKey && item.page === pageKey)
  const shared = AI_STRATEGY_PRESETS.filter((item) => (
    item.scene === sceneKey
    && item.page === '*'
    && (!Array.isArray(item.pages) || item.pages.includes(pageKey))
  ))
  const sceneFallback = AI_STRATEGY_PRESETS.filter((item) => item.scene === sceneKey && item.page === '*').slice(0, 2)
  const merged = [...exact, ...shared, ...sceneFallback]
  return Array.from(new Map(merged.map((item) => [item.id, item])).values()).slice(0, 6)
}

export function findStrategyPreset(strategyId) {
  return AI_STRATEGY_PRESETS.find((item) => item.id === strategyId) || null
}

export function buildStrategyContext(strategy, { scene, page, selectedFiles = [] } = {}) {
  if (!strategy) return null
  return {
    id: strategy.id,
    label: strategy.label,
    scene,
    sceneLabel: getSceneLabel(scene),
    page,
    pageLabel: getPageLabel(page),
    pushKanban: Boolean(strategy.pushKanban),
    outputBias: strategy.desc,
    selectedFileNames: selectedFiles.map((file) => file.name).filter(Boolean).slice(0, 8),
  }
}
