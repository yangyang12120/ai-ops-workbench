const quickActions = {
  investment: [
    { key: 'summary', label: '生成总结', icon: 'doc', prompt: '请对以上文件进行全面总结，提取核心内容。' },
    { key: 'viewpoint', label: '提取核心观点', icon: 'idea', prompt: '请从以上文件中提取核心观点和关键论据，以条目形式呈现。' },
    { key: 'compare', label: '对比分析', icon: 'compare', prompt: '请对这些文件进行对比分析，列出相同点和差异点。' },
    { key: 'risk', label: '风险评估', icon: 'shield', prompt: '请分析以上文件中的风险因素，给出风险等级和应对建议。' },
  ],
  operation: [
    { key: 'summary', label: '内容概览', icon: 'doc', prompt: '请概览以上文件的核心内容，提炼适合传播的要点。' },
    { key: 'sop', label: '转为 SOP 流程', icon: 'flow', prompt: '请将以上文件的内容整理为标准操作流程（SOP），以步骤编号形式呈现。' },
    { key: 'copywrite', label: '文案提炼', icon: 'write', prompt: '请从以上文件中提炼适合公众号传播的文案素材，包含标题建议和核心金句。' },
    { key: 'sentiment', label: '舆情分析', icon: 'radar', prompt: '请分析以上文件中涉及的品牌舆情和公众反馈，给出公关策略建议。' },
  ],
}

export const WORKSPACE_PAGES = {
  investment: [
    {
      key: 'dashboard',
      label: '状态总览',
      shortLabel: '总览',
      icon: 'dashboard',
      navGroup: 'overview',
      navGroupLabel: '总览',
      component: 'DashboardView',
      subtitle: '只保留运行状态、素材概览和下一步提示。',
    },
    {
      key: 'pipeline',
      label: '选题写作',
      shortLabel: '写作',
      icon: 'pipeline',
      navGroup: 'actions',
      navGroupLabel: '日常操作',
      component: 'PipelineView',
      subtitle: '生成选题、正文、封面和发布草稿。',
    },
    {
      key: 'wechat-capture',
      label: '公众号抓取',
      shortLabel: '抓取',
      icon: 'wechat-publish',
      navGroup: 'actions',
      navGroupLabel: '日常操作',
      component: 'WechatCaptureView',
      subtitle: '统一扫码登录后抓取公众号账号和文章。',
    },
    {
      key: 'files',
      label: '素材库',
      shortLabel: '素材',
      icon: 'files',
      navGroup: 'actions',
      navGroupLabel: '日常操作',
      component: 'FilesView',
      subtitle: '沉淀个人素材、文档和可复用的内容资产。',
    },
    {
      key: 'media-transcribe',
      label: '媒体转写',
      shortLabel: '转写',
      icon: 'files',
      navGroup: 'actions',
      navGroupLabel: '日常操作',
      component: 'MediaTranscriber',
      subtitle: '批量处理音视频转写、字幕和内容摘录。',
    },
    {
      key: 'wechat-publish',
      label: '公众号排版',
      shortLabel: '排版',
      icon: 'wechat-publish',
      navGroup: 'actions',
      navGroupLabel: '日常操作',
      component: 'WechatPublishView',
      subtitle: '把 Markdown 草稿转为可复制到公众号编辑器的排版 HTML。',
    },
  ],
  operation: [
    {
      key: 'kanban',
      label: '任务看板',
      shortLabel: '任务',
      icon: 'kanban',
      component: 'SopKanban',
      subtitle: '统一承接舆情、客户、监测排班和 SOP 任务推进。',
    },
    {
      key: 'crisis-radar',
      label: '舆情雷达',
      shortLabel: '雷达',
      icon: 'crisis-radar',
      component: 'CrisisRadar',
      subtitle: '同步客户、排班、成员和档案信号，形成舆情风险雷达。',
    },
    {
      key: 'dashboard',
      label: '运营总览',
      shortLabel: '总览',
      icon: 'dashboard',
      component: 'DashboardOperation',
      subtitle: '任务、客户、监测排班和资料缺口的日常总览。',
    },
    {
      key: 'products',
      label: '产品管理',
      shortLabel: '产品',
      icon: 'pr-management',
      component: 'PrManagementWorkbench',
      componentProps: { initialTab: 'products' },
      subtitle: '维护产品信息、负责人、风险点和客户关联。',
    },
    {
      key: 'customers',
      label: '客户管理',
      shortLabel: '客户',
      icon: 'pr-management',
      component: 'PrManagementWorkbench',
      componentProps: { initialTab: 'customers' },
      subtitle: '跟进客户状态、续费意向、沟通记录和产品矩阵。',
    },
    {
      key: 'operations',
      label: '运营工作',
      shortLabel: '运营',
      icon: 'pr-management',
      component: 'PrManagementWorkbench',
      componentProps: { initialTab: 'operations' },
      subtitle: '先维护运营人员、岗位能力、考勤和晋升复盘，为监测排班提供成员池。',
    },
    {
      key: 'monitoring',
      label: '监测排班',
      shortLabel: '排班',
      icon: 'pr-management',
      component: 'PrManagementWorkbench',
      componentProps: { initialTab: 'monitoring' },
      subtitle: '基于运营人员池安排监测排班、风险源、预警规则和应急交接。',
    },
    {
      key: 'doc-editor',
      label: '个人文档库',
      shortLabel: '文档',
      icon: 'doc-editor',
      component: 'DocEditor',
      subtitle: '编写、导入和同步飞书文档，保留工作上下文。',
    },
    {
      key: 'sop-engine',
      label: 'AI 流程引擎',
      shortLabel: 'SOP',
      icon: 'sop-engine',
      component: 'SopEngine',
      subtitle: '把经验、资料和事故复盘沉淀成可执行 SOP。',
    },
    {
      key: 'training-vault',
      label: '档案库',
      shortLabel: '档案',
      icon: 'training-vault',
      component: 'FilesView',
      subtitle: '归档产品、客户、监测和运营资料，方便检索复用。',
    },
  ],
}

export const SCENE_REGISTRY = {
  investment: {
    key: 'investment',
    label: '新媒体运营',
    eyebrow: 'Content Ops',
    accentClass: 'scene-gold',
    sidebarComponents: ['AudioTranscriber', 'ContentAssistant', 'DailyBot'],
    nav: WORKSPACE_PAGES.investment,
    quickActions: quickActions.investment,
  },
  operation: {
    key: 'operation',
    label: '舆情公关运营',
    eyebrow: 'PR Ops',
    accentClass: 'scene-green',
    sidebarComponents: ['CrisisRadar', 'SopEngine', 'TrainingVault'],
    nav: WORKSPACE_PAGES.operation,
    quickActions: quickActions.operation,
  },
}

export const SCENE_OPTIONS = Object.values(SCENE_REGISTRY)

export function getSceneConfig(sceneKey) {
  return SCENE_REGISTRY[sceneKey] ?? SCENE_REGISTRY.investment
}

export function getPageConfig(sceneKey, pageKey) {
  const scene = getSceneConfig(sceneKey)
  return scene.nav.find((page) => page.key === pageKey) ?? scene.nav[0]
}
