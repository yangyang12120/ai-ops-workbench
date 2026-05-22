# 长列表虚拟滚动补齐

日期：2026-05-22

## 背景

全站 UI 优化计划 P2-1 要求为 `FilesView` / `KanbanView` / `TrainingVault` 等数据密集页补齐长列表渲染优化。代码检查发现 `FilesView` 与 `training-vault` 已经共用 `FileListPanel.vue`，并且该面板已接入项目自带的零依赖 `VirtualScroller.vue`。

## 实现

- 复用现有 `VirtualScroller.vue`，没有新增 `vue-virtual-scroller` 依赖，降低包体和集成风险。
- 为 `VirtualScroller.vue` 增加 `contentClass` 可选参数，用于虚拟模式下保持内部卡片间距；默认不影响已有文件列表调用。
- 在 `SopKanban.vue` 的日历视图桶列表和表格视图任务列表接入虚拟滚动。
- 默认看板拖拽列暂不虚拟化，避免拖拽投放、展开卡片和动态高度估算互相影响。
- 补充 `sk__virtual-list` / `sk__virtual-stack` / `sk__table-body` 样式，保持滚动高度、间距和轻量滚动条。

## 验证

```powershell
cd E:\npm-global\neirong-yunying\wechat-mp-rpa-ui
npm run build
```

结果：exit 0。Vite 仅提示 `three-vendor` chunk 超过 500 kB，这是既有体积提醒。

## 注意

`FileListPanel.vue` 已覆盖 `files` 和 `training-vault`，因此本轮没有重复改文件列表。后续如果要虚拟化拖拽看板列，需要单独处理拖拽 placeholder、高度估算和展开卡片状态。
