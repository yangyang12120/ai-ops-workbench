# AI 助理交互协议 (Copilot Protocol)

**Owner**: Chameleon  
**Version**: 1.0.0  
**Date**: 2026-04-21  
**Target**: WordBuddy (前端) / Codx (后端)

---

## 1. 核心理念

AI 助理不是一个死板的对话框，而是一个**具备场景感知能力的智能副驾驶**。

三原则：
1. **主动但不打扰** — 进入新场景时主动问好，但绝不遮挡用户正在做的事
2. **感知而非被动** — 根据当前页面内容、文件状态、操作历史，智能推荐下一步
3. **统一而非割裂** — 投资场景和运营场景使用同一套协议，只是"人格"不同

---

## 2. 抽屉弹出规范

### 2.1 动画曲线

| 属性 | 值 | 说明 |
|------|-----|------|
| 入场曲线 | `cubic-bezier(0.16, 1, 0.3, 1)` | 阻尼感 — 先快后慢，模拟币安侧边栏的物理手感 |
| 出场曲线 | `cubic-bezier(0.4, 0, 1, 1)` | 加速离场 — 快速让出空间 |
| 入场时长 | `350ms` | 不急不缓 |
| 出场时长 | `250ms` | 比入场快，减少等待感 |
| 遮罩透明度 | 入场 `0→0.6` / 出场 `0.6→0` | 半透明遮罩，4px 模糊 |
| 遮罩时长 | 与面板同步 | 遮罩渐变跟随面板 |

### 2.2 CSS 实现

```css
/* 入场 */
.copilot-enter-active {
  transition: all 350ms cubic-bezier(0.16, 1, 0.3, 1);
}
.copilot-enter-from .copilot-panel {
  transform: translateX(100%);
  opacity: 0;
}
.copilot-enter-from .copilot-backdrop {
  opacity: 0;
}

/* 出场 */
.copilot-leave-active {
  transition: all 250ms cubic-bezier(0.4, 0, 1, 1);
}
.copilot-leave-to .copilot-panel {
  transform: translateX(100%);
  opacity: 0;
}
.copilot-leave-to .copilot-backdrop {
  opacity: 0;
}
```

### 2.3 阻尼细节

面板到达目标位置时，有 `2px` 的回弹过冲效果：

```css
@keyframes copilot-damping {
  0%   { transform: translateX(100%); }
  65%  { transform: translateX(-2px); }  /* 过冲 2px */
  100% { transform: translateX(0); }
}
```

仅在**首次从关闭→打开**时使用此动画，后续开关使用标准 slide 动画。

---

## 3. 场景开场白逻辑

AI 助理在以下场景切换/进入时，**主动弹出并给出场景化开场白**。

### 3.1 场景 → 开场白映射表

| 场景 | 触发时机 | 开场白 | 动作 |
|------|----------|--------|------|
| **公关模式** (operation/PR_STRATEGY) | 用户切换到运营场景→公关面板 | "👋 是否需要对当前的排班表进行合规性审计？" | 展示「合规审计」快捷按钮 |
| **公关模式** | 检测到危机预警条目 | "⚠️ 检测到 {N} 条新的危机预警，是否需要生成应对预案？" | 展示「生成预案」快捷按钮 |
| **公关模式** | 用户上传了新文件 | "📄 检测到新文件「{filename}」，是否需要我分析其中的舆情风险？" | 展示「分析风险」快捷按钮 |
| **媒体模式** (NEW_MEDIA) | 用户进入媒体工作区 | "🎬 检测到新的音频文件，是否需要开始转写？" | 展示「开始转写」快捷按钮 |
| **媒体模式** | 用户上传视频/音频 | "🎵 已检测到 {N} 个新媒体文件，建议优先处理：{filename}。需要我开始处理吗？" | 展示「立即处理」快捷按钮 |
| **投资模式** (investment) | 用户切换到投资场景 | "📊 今日市场波动较大，是否需要生成投研简报？" | 展示「生成简报」快捷按钮 |
| **投资模式** | 用户选定了文件 | "📈 已选择 {N} 份研报，是否需要提取核心观点并生成摘要？" | 展示「提取摘要」快捷按钮 |
| **通用** | 闲置超过 3 分钟 | "💡 需要我帮忙做什么吗？可以试试左侧的快捷入口。" | 折叠为任务栏模式 |

### 3.2 开场白格式规范

```json
{
  "type": "greeting",
  "scene": "operation | investment | media",
  "trigger": "scene_enter | file_upload | alert_detected | idle_timeout",
  "message": "开场白文案",
  "emoji": "👋 | ⚠️ | 📄 | 🎬 | 📊 | 💡",
  "quickActions": [
    {
      "id": "action_audit",
      "label": "合规审计",
      "icon": "🔍",
      "prompt": "请对当前排班表进行合规性审计，检查是否存在风险点",
      "style": "accent-scene-gold | accent-scene-blue"
    }
  ]
}
```

### 3.3 开场白展示规则

1. **不重复触发**：同一场景同一触发类型，5分钟内只触发一次
2. **不打断流式输出**：如果 AI 正在流式输出，排队等待完成后再展示
3. **可关闭**：用户可点击「知道了」关闭开场白，关闭后不再重复
4. **静默降级**：如果用户在 10s 内没有交互，开场白自动折叠为底部提示条

---

## 4. 交互状态机

### 4.1 AI 助理状态

```
                    ┌──────────────┐
                    │   IDLE       │ ← 初始/关闭状态
                    │  (任务栏模式) │
                    └──────┬───────┘
                           │ 用户点击 / 场景触发
                           ▼
                    ┌──────────────┐
              ┌────▶│   GREETING   │ ← 展示开场白
              │     │  (主动问候)  │
              │     └──────┬───────┘
              │            │ 用户选择快捷动作 / 输入
              │            ▼
              │     ┌──────────────┐
              │     │  THINKING    │ ← 等待首 token
              │     │  (思考中...)  │
              │     └──────┬───────┘
              │            │ 首 token 到达
              │            ▼
              │     ┌──────────────┐
              │     │  STREAMING   │ ← 流式输出中
              │     │  (实时响应)  │
              │     └──────┬───────┘
              │            │ [DONE] / 用户中断
              │            ▼
              │     ┌──────────────┐
              │     │  COMPLETED   │ ← 输出完成
              │     │  (可继续对话) │
              │     └──────┬───────┘
              │            │ 闲置 3min / 用户关闭
              │            ▼
              └─────┌──────────────┐
                    │   IDLE       │
                    │  (任务栏模式) │
                    └──────────────┘
```

### 4.2 状态对应 UI

| 状态 | 面板位置 | 光标 | 快捷动作 | 输入框 |
|------|----------|------|----------|--------|
| IDLE | 底部任务栏 | — | 隐藏 | 禁用 |
| GREETING | 右侧抽屉 420px | 闪烁 | 显示 | 启用 |
| THINKING | 右侧抽屉 | 闪烁 | 隐藏 | 禁用 |
| STREAMING | 右侧抽屉 | 打字机 | 隐藏 | 可中断 |
| COMPLETED | 右侧抽屉 | — | 显示「继续追问」 | 启用 |

---

## 5. 场景感知数据源

AI 助理的"感知"来自以下数据通道：

### 5.1 前端可感知的上下文

```typescript
interface CopilotContext {
  // 当前场景
  scene: 'investment' | 'operation';
  
  // 当前模式
  mode: 'PR_STRATEGY' | 'NEW_MEDIA' | 'FINANCIAL_ANALYSIS';
  
  // 当前页面/路由
  activePage: 'dashboard' | 'pipeline' | 'pr' | 'files' | 'sop' | 'doc-editor' | 'schedule';
  
  // 选中的文件
  selectedFiles: Array<{
    id: string;
    name: string;
    type: 'pdf' | 'docx' | 'xlsx' | 'audio' | 'video' | 'image';
    size: number;
  }>;
  
  // 危机雷达状态（公关模式专属）
  crisisAlerts?: {
    newCount: number;        // 新增预警数
    criticalCount: number;   // 一级预警数
    topCrisis?: {            // 最紧急危机
      id: string;
      title: string;
      level: 'RED' | 'ORANGE' | 'YELLOW';
    };
  };
  
  // 媒体文件状态（新媒体模式专属）
  mediaState?: {
    unprocessedCount: number;  // 未处理文件数
    untranscribedCount: number; // 未转写文件数
    latestFile?: {
      name: string;
      type: 'audio' | 'video';
    };
  };
  
  // 用户操作历史
  recentActions: Array<{
    type: 'upload' | 'select' | 'navigate' | 'scene_switch';
    timestamp: string;
    detail?: string;
  }>;
}
```

### 5.2 后端提供的 AI 接口

```
POST /api/v1/ai/extract:

Request:
{
  "prompt": "用户输入或快捷动作预设 prompt",
  "file_ids": ["file_1", "file_2"],
  "role": "public_opinion_strategist | financial_analyst",
  "context": { ... CopilotContext 的精简版 }
}

Response: SSE (text/event-stream)
data: {"text": "增量文本"}
data: {"text": "增量文本"}
data: [DONE]
```

---

## 6. 快捷动作库

### 6.1 按场景分组的预设动作

#### 公关场景 (PR_STRATEGY)

| 动作 ID | 标签 | 图标 | 预设 Prompt | 样式 |
|---------|------|------|-------------|------|
| `pr_audit` | 合规审计 | 🔍 | "请对当前排班表进行合规性审计，检查是否存在法律风险或流程漏洞" | gold |
| `pr_crisis_plan` | 生成预案 | ⚡ | "基于当前危机预警，生成三级应对预案，包含声明模板和媒体口径" | gold |
| `pr_sentiment` | 情绪概览 | 📊 | "请总结过去24小时的舆情情绪走势，识别关键转折点" | blue |
| `pr_media_monitor` | 媒体监控 | 📡 | "分析当前媒体反馈分布，指出需要重点关注的平台和KOL" | gold |

#### 媒体场景 (NEW_MEDIA)

| 动作 ID | 标签 | 图标 | 预设 Prompt | 样式 |
|---------|------|------|-------------|------|
| `media_transcribe` | 开始转写 | 🎵 | "请将选中的音频/视频文件转写为文字，标注时间戳和说话人" | blue |
| `media_summary` | 内容摘要 | 📝 | "请为选中的媒体文件生成内容摘要，包含关键信息和时间节点" | gold |
| `media_keywords` | 提取关键词 | 🏷️ | "请从选中的媒体内容中提取核心关键词和主题标签" | gold |

#### 投资场景 (FINANCIAL_ANALYSIS)

| 动作 ID | 标签 | 图标 | 预设 Prompt | 样式 |
|---------|------|------|-------------|------|
| `inv_brief` | 投研简报 | 📊 | "请基于选中的研报文件，生成今日投研简报，突出核心观点和风险提示" | gold |
| `inv_extract` | 提取观点 | 💡 | "请从选中的研报中提取核心投资逻辑和关键变量" | gold |
| `inv_compare` | 对比分析 | ⚖️ | "请对比分析选中的多份研报，找出共识与分歧" | blue |

---

## 7. 降级与兜底

| 场景 | 处理 |
|------|------|
| AI 接口超时 (>30s) | 显示"AI 思考时间较长，请稍候..."，30s 后提供「重试」按钮 |
| AI 接口报错 | 显示错误信息 + 「重试」按钮，不展示技术细节 |
| 网络断开 | 面板切换为离线模式，仅保留输入框和历史记录查看 |
| 用户快速切换场景 | 取消当前流式请求，重置为 GREETING 状态，展示新场景开场白 |
| 并发请求 | 同一时间只允许一个流式请求，新请求自动排队 |

---

## 8. 后端对接清单 (Codx 侧)

| 项 | 说明 | 优先级 |
|----|------|--------|
| `/api/v1/ai/extract` 增加 `context` 字段 | 前端传入 CopilotContext 精简版，后端注入 system prompt | P0 |
| 角色自动选择 | 根据 `context.scene` 自动匹配角色，无需前端传 `role` | P0 |
| 开场白接口 `GET /api/v1/ai/greeting` | 传入 scene + context，返回开场白 JSON | P1 |
| 快捷动作预设库 `GET /api/v1/ai/quick-actions` | 按 scene 返回可用快捷动作列表 | P1 |
| 危机预警推送 `SSE /api/v1/ai/alerts` | 实时推送危机预警到前端（Mock 阶段可用定时器模拟） | P2 |

---

_此协议为 Chameleon 牵头制定的交互标准，WordBuddy 按此实现前端，Codx 按此实现后端接口。_
_版本迭代需三方协商，任何单方面修改需标注 `DRAFT` 并经其他方确认。_