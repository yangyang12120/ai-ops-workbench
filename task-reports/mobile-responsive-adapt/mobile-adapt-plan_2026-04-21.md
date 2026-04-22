# 移动端响应式适配方案

**项目路径**: `D:\www\wechat-mp-rpa\frontend\dist`
**创建时间**: 2026-04-21
**目标**: 让网站在手机/iPad 上正常显示

---

## 问题分析

当前网站存在以下移动端兼容问题：

| 问题 | 原因 |
|------|------|
| 侧边栏固定 200px 宽度 | 手机屏幕宽度不足，被挤出屏幕 |
| 内容区 padding-left: 220px | 小屏幕会留白或溢出 |
| 固定头部 56px | 手机上可能被挤压 |
| 按钮/字体过小 | 未针对触屏优化 |
| 无汉堡菜单 | 侧边栏无法收起 |

---

## 适配方案

### 一、修改 HTML 文件

#### 1. `index.html` - 添加移动端优化 meta 标签

```html
<head>
    <meta charset="UTF-8" />
    <!-- 移动端优化 viewport -->
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="format-detection" content="telephone=no" />
    <title>内容运营工作台</title>
    ...
</head>
```

#### 2. 添加汉堡菜单按钮（在 `<div id="app">` 之前）

```html
<!-- 移动端汉堡菜单按钮 -->
<button class="mobile-menu-btn" id="mobileMenuBtn" aria-label="打开菜单">
    <span class="hamburger-line"></span>
    <span class="hamburger-line"></span>
    <span class="hamburger-line"></span>
</button>

<!-- 移动端侧边栏遮罩 -->
<div class="sidebar-overlay" id="sidebarOverlay"></div>

<div id="app"></div>
```

#### 3. `login.html` 同样的修改

---

### 二、新增移动端 CSS 样式

创建 `mobile-fix.css` 文件：

```css
/* ============================================
   移动端响应式适配 - Mobile Responsive Fix
   ============================================ */

/* 基础变量 */
:root {
    --header-height: 56px;
    --sidebar-width: 200px;
    --sidebar-width-mobile: 260px;
}

/* 汉堡菜单按钮 */
.mobile-menu-btn {
    display: none;
    position: fixed;
    top: 12px;
    left: 12px;
    z-index: 9999;
    width: 40px;
    height: 40px;
    padding: 8px;
    background: rgba(10, 10, 15, 0.9);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 10px;
    cursor: pointer;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 4px;
}

.hamburger-line {
    display: block;
    width: 20px;
    height: 2px;
    background: #fff;
    border-radius: 1px;
    transition: all 0.3s ease;
}

.mobile-menu-btn.active .hamburger-line:nth-child(1) {
    transform: translateY(6px) rotate(45deg);
}

.mobile-menu-btn.active .hamburger-line:nth-child(2) {
    opacity: 0;
}

.mobile-menu-btn.active .hamburger-line:nth-child(3) {
    transform: translateY(-6px) rotate(-45deg);
}

/* 侧边栏遮罩 */
.sidebar-overlay {
    display: none;
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.6);
    backdrop-filter: blur(4px);
    z-index: 999;
    opacity: 0;
    transition: opacity 0.3s ease;
}

.sidebar-overlay.active {
    display: block;
    opacity: 1;
}

/* ============================================
   媒体查询断点
   ============================================ */

/* 平板横屏 (768px - 1024px) */
@media (max-width: 1024px) {
    :root {
        --sidebar-width: 180px;
    }
    
    .app-workspace {
        padding-left: 190px !important;
    }
}

/* 平板竖屏 / 大手机 (768px 及以下) */
@media (max-width: 768px) {
    /* 显示汉堡菜单 */
    .mobile-menu-btn {
        display: flex;
    }
    
    /* 隐藏固定侧边栏 */
    .app-sidebar {
        position: fixed !important;
        top: 0 !important;
        left: -100% !important;
        width: var(--sidebar-width-mobile) !important;
        height: 100vh !important;
        padding-top: 70px !important;
        z-index: 1000 !important;
        transition: left 0.3s cubic-bezier(0.4, 0, 0.2, 1) !important;
        box-shadow: 4px 0 20px rgba(0, 0, 0, 0.3) !important;
    }
    
    .app-sidebar.mobile-open {
        left: 0 !important;
    }
    
    /* 调整主内容区 */
    .app-workspace {
        padding: 72px 12px 12px 12px !important;
        max-width: 100% !important;
    }
    
    /* 调整头部 */
    .app-header {
        padding-left: 60px !important;
    }
    
    /* 仪表盘布局 */
    .dashboard__hero {
        padding: 16px !important;
    }
    
    .dashboard__hero-content {
        flex-direction: column !important;
        gap: 16px !important;
    }
    
    .dashboard__greeting {
        font-size: 18px !important;
    }
    
    .dashboard__subtitle {
        font-size: 12px !important;
    }
    
    .dashboard__hero-stats {
        width: 100% !important;
        justify-content: space-between !important;
    }
    
    .dashboard__shortcuts {
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 8px !important;
    }
    
    .dashboard__grid {
        grid-template-columns: 1fr !important;
    }
    
    /* Pipeline 布局 */
    .pipeline {
        grid-template-columns: 1fr !important;
    }
    
    .pipeline__sidebar,
    .pipeline__right {
        display: none !important;
    }
    
    /* AI 面板 */
    .ai-cockpit__panel {
        width: 100% !important;
        max-width: 100vw !important;
    }
    
    /* 文档编辑器 */
    .doc-editor {
        flex-direction: column !important;
    }
    
    .doc-editor__sidebar {
        width: 100% !important;
        min-width: 100% !important;
        max-height: 200px !important;
        border-right: none !important;
        border-bottom: 1px solid rgba(0, 0, 0, 0.08) !important;
    }
    
    .doc-editor__content {
        padding: 16px !important;
    }
    
    /* 看板 */
    .sk__board {
        grid-template-columns: 1fr !important;
        gap: 12px !important;
    }
    
    /* SOP 引擎 */
    .sop-engine__layout {
        grid-template-columns: 1fr !important;
    }
    
    /* 预览面板 */
    .preview-content {
        padding: 60px 20px !important;
    }
    
    .preview-nav {
        width: 36px !important;
        height: 36px !important;
    }
    
    .preview-nav--prev {
        left: 8px !important;
    }
    
    .preview-nav--next {
        right: 8px !important;
    }
}

/* 手机横屏 (480px 及以下) */
@media (max-width: 480px) {
    .app-workspace {
        padding: 68px 8px 8px 8px !important;
    }
    
    .dashboard__shortcuts {
        grid-template-columns: repeat(2, 1fr) !important;
        padding: 12px !important;
    }
    
    .dashboard__shortcut {
        padding: 16px 8px !important;
    }
    
    .pr-dashboard__grid {
        grid-template-columns: 1fr !important;
    }
    
    .ai-mode-tabs {
        overflow-x: auto !important;
    }
    
    .ai-mode-tab {
        min-width: 80px !important;
    }
    
    /* 表格响应式 */
    .ai-cockpit__markdown table {
        font-size: 11px !important;
    }
    
    .ai-cockpit__markdown th,
    .ai-cockpit__markdown td {
        padding: 6px 8px !important;
    }
}

/* 超小屏幕 (360px 及以下) */
@media (max-width: 360px) {
    .dashboard__hero-stats {
        flex-wrap: wrap !important;
        gap: 8px !important;
    }
    
    .dashboard__stat-value {
        font-size: 20px !important;
    }
}

/* ============================================
   移动端通用优化
   ============================================ */

/* 禁止横向滚动 */
body {
    overflow-x: hidden;
    -webkit-overflow-scrolling: touch;
}

/* 优化触摸区域 */
button,
.clickable,
[role="button"] {
    min-height: 44px;
    min-width: 44px;
    touch-action: manipulation;
}

/* 图片自适应 */
img {
    max-width: 100%;
    height: auto;
}

/* 移除输入框缩放 */
input,
textarea,
select {
    font-size: 16px !important;
}

/* 平滑滚动 */
html {
    scroll-behavior: smooth;
}

/* 隐藏不需要的元素 */
@media (max-width: 768px) {
    .app-sidebar__status-row,
    .app-sidebar__version {
        display: none !important;
    }
}
```

---

### 三、添加移动端 JavaScript

创建 `mobile-fix.js` 文件：

```javascript
/**
 * 移动端适配脚本
 * 需要在 Vue 应用挂载后执行
 */

(function() {
    'use strict';
    
    const isMobile = () => window.innerWidth <= 768;
    let menuBtn, sidebar, overlay;
    
    function initMobileMenu() {
        // 创建菜单按钮
        menuBtn = document.getElementById('mobileMenuBtn');
        if (!menuBtn) return;
        
        // 获取侧边栏
        sidebar = document.querySelector('.app-sidebar');
        if (!sidebar) return;
        
        // 创建遮罩层
        overlay = document.getElementById('sidebarOverlay');
        
        // 绑定事件
        menuBtn.addEventListener('click', toggleMenu);
        if (overlay) {
            overlay.addEventListener('click', closeMenu);
        }
        
        // ESC 键关闭
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && sidebar.classList.contains('mobile-open')) {
                closeMenu();
            }
        });
        
        // 窗口调整时处理
        window.addEventListener('resize', handleResize);
        handleResize();
    }
    
    function toggleMenu() {
        menuBtn.classList.toggle('active');
        sidebar.classList.toggle('mobile-open');
        if (overlay) overlay.classList.toggle('active');
        document.body.style.overflow = sidebar.classList.contains('mobile-open') ? 'hidden' : '';
    }
    
    function closeMenu() {
        menuBtn.classList.remove('active');
        sidebar.classList.remove('mobile-open');
        if (overlay) overlay.classList.remove('active');
        document.body.style.overflow = '';
    }
    
    function handleResize() {
        if (window.innerWidth > 768) {
            closeMenu();
            sidebar.style.left = '';
        }
    }
    
    // 监听侧边栏菜单项点击
    function initSidebarLinks() {
        document.addEventListener('click', (e) => {
            const item = e.target.closest('.app-sidebar__item');
            if (item && isMobile()) {
                setTimeout(closeMenu, 100);
            }
        });
    }
    
    // DOM 加载完成后初始化
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            initMobileMenu();
            initSidebarLinks();
        });
    } else {
        initMobileMenu();
        initSidebarLinks();
    }
})();
```

---

## 部署步骤

1. **备份原文件**
   ```bash
   cp dist/index.html dist/index.html.bak
   cp dist/assets/main-Db8vsLp3.css dist/assets/main-Db8vsLp3.css.bak
   ```

2. **修改 HTML 文件**
   - 在 `index.html` 和 `login.html` 的 `<head>` 中更新 viewport meta 标签
   - 在 `<div id="app">` 前添加汉堡菜单按钮代码

3. **添加 CSS 文件**
   - 创建 `dist/assets/mobile-fix.css`
   - 在 HTML 中引入：`</head>` 前添加 `<link rel="stylesheet" href="/assets/mobile-fix.css">`

4. **添加 JS 文件**
   - 创建 `dist/assets/mobile-fix.js`
   - 在 HTML 底部添加：`<script src="/assets/mobile-fix.js"></script></body>`

5. **重新构建（如需要）**
   如果有源码目录，需要在 `frontend/` 源文件中应用这些修改

---

## 测试清单

- [ ] iPhone SE (375px)
- [ ] iPhone 12/13 (390px)
- [ ] iPhone Plus Max (428px)
- [ ] iPad 竖屏 (768px)
- [ ] iPad 横屏 (1024px)
- [ ] Android 手机各尺寸

**重点测试项**：
- [ ] 侧边栏收起/展开动画
- [ ] 遮罩层点击关闭
- [ ] ESC 键关闭
- [ ] 窗口宽度切换时状态保持
- [ ] 所有页面导航功能正常
