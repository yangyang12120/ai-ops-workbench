---
name: ui-optimize-from-design-system
description: >
  UI 优化建议工作流：先读取项目设计系统源码（全局 CSS tokens + 已有组件模式），
  再从已有设计语言出发做优化方案。不凭空创造新模式，保持布局结构不变。
  触发场景：用户要求 UI 优化、设计建议、界面改进、视觉提升、样式调整。
agent_created: true
---

# UI 优化 — 从设计系统出发

## 核心原则

1. **先读设计系统，再做设计** — 不凭空创造新 CSS 类或模式
2. **保持布局结构** — 只改内部元素样式，不改网格列数/行数
3. **复用 > 创新** — 项目里有什么就用什么
4. **协调性** — 同一区域内所有面板大小、圆角、间距一致
5. **修改清单必须带源码行号和 CSS 类名引用**

## 工作流

### Step 1: 读取设计系统

读取项目的全局样式文件，提取 design tokens：
- 颜色变量 (--brand, --color-danger, --text-primary, --bg-elevated 等)
- 间距变量 (--space-1~8)
- 圆角变量 (--radius-xs~2xl)
- 阴影变量 (--shadow-sm/md/lg, --elevation-*)
- 字体变量 (--text-xs~3xl, --weight-normal~black)
- 特效类 (.glass-card, .glass-inset, .hover-lift, .card-accent-top, .card-accent-left, .anim-fade-up 等)

### Step 2: 读取参考组件

在同项目中找视觉效果好的组件，提取可复用的 CSS 模式：
- 常见参考：CrisisRadar（危机卡片、时间线）、StatCard（统计卡片）、DashboardOperation（快捷入口）
- 重点记录：等级标签、进度条、时间线、状态圆点等 UI 模式的 CSS 实现

### Step 3: 分析当前问题

列出具体 UI 问题，每条标注：
- 源文件路径 + 行号
- 对应的 CSS 类名
- 问题描述

### Step 4: 设计方案

- 只使用 Step 1 和 Step 2 中提取的 CSS 类和 tokens
- 保持原有布局结构不变
- 同一区域内所有面板视觉一致（大小、圆角、间距）
- Before/After 对比展示
- 方案之间布局结构保持一致（避免一个方案大面板 + 小面板，另一个等宽）

### Step 5: 输出

- 交互式 HTML 文件到桌面
- Tab 切换多个方案
- 具体修改清单（P0/P1/P2 分级，带源码行号）
