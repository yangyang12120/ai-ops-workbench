# 舆情公关模块移动端布局修复报告

**修复日期**: 2026-04-21 18:50
**问题模块**: 舆情公关（scene-operation）
**对比模块**: 新媒体运营（scene-investment，正常）

---

## 问题分析

### 根本原因

舆情公关模块使用了特殊的布局样式，与新媒体运营模块不同：

```css
/* 舆情公关特有的布局设置 */
body.scene-operation .app-workspace {
    padding-left: 200px !important;
}
body.scene-operation .app-workspace > * {
    flex: 1;  /* 导致所有子元素都填满空间 */
}
```

这导致：
1. **内容积压** - `flex: 1` 让所有内容元素强制填满宽度
2. **布局错乱** - 看板、SOP引擎等子页面组件无法正确换行
3. **横向溢出** - 多列布局在窄屏幕上无法正常显示

### 舆情公关模块包含的页面

| 页面 | 英文key |
|------|---------|
| 危机雷达 | crisis-radar |
| 在线文档 | doc-editor |
| SOP 引擎 | sop-engine |
| 任务看板 | kanban |
| 培训文档库 | training-vault |

---

## 修复方案

### 新增文件

`dist/assets/operation-mobile-fix.css` (11KB)

### 修复内容

| 修复项 | 说明 |
|--------|------|
| 侧边栏适配 | 移动端改为全宽滑出菜单 |
| 内容区flex重置 | 移除 `flex: 1` 强制拉伸 |
| 看板布局 | 列式改为单列堆叠 |
| SOP引擎 | 侧边栏和内容区垂直排列 |
| 培训文档库 | 同样垂直布局 |
| 危机雷达 | 网格改为垂直列表 |
| 溢出保护 | 禁止横向溢出 |
| 触摸优化 | 按钮最小44px，输入框font-size: 16px |

---

## 已部署文件清单

```
D:\www\wechat-mp-rpa\frontend\dist\
├── assets/
│   ├── mobile-fix.css           ✅ 通用移动端修复
│   ├── operation-mobile-fix.css ✅ 舆情公关专用修复 (新增)
│   ├── mobile-fix.js            ✅ 移动端交互脚本
│   └── ...其他原始文件...
└── index.html                   ✅ 已引用新CSS
```

---

## 测试方法

1. **获取IP**: `ipconfig | findstr "IPv4"`
2. **手机访问**: `http://<IP>/`
3. **进入舆情公关**: 点击右上角场景切换 → 选择"舆情公关"
4. **测试各页面**:
   - [ ] 危机雷达 - 列表应垂直排列
   - [ ] SOP引擎 - 侧边栏和内容垂直
   - [ ] 任务看板 - 列应堆叠显示
   - [ ] 培训文档库 - 结构正常
   - [ ] 在线文档 - 编辑器全宽

---

## 如需回滚

删除CSS引用即可恢复原始布局：

1. 修改 `dist/index.html`，移除：
   ```html
   <link rel="stylesheet" crossorigin href="/assets/operation-mobile-fix.css">
   ```

2. 或删除文件：
   ```
   del D:\www\wechat-mp-rpa\frontend\dist\assets\operation-mobile-fix.css
   ```
