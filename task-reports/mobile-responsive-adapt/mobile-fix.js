/**
 * 移动端适配脚本
 * 内容运营工作台 v1.0
 * 需要在 Vue 应用挂载后执行
 */

(function() {
    'use strict';
    
    const isMobile = () => window.innerWidth <= 768;
    let menuBtn, sidebar, overlay;
    let isInitialized = false;
    
    function initMobileMenu() {
        // 避免重复初始化
        if (isInitialized) return;
        
        // 创建菜单按钮
        const appDiv = document.getElementById('app');
        if (!appDiv) return;
        
        // 检查是否已存在
        menuBtn = document.getElementById('mobileMenuBtn');
        if (!menuBtn) {
            menuBtn = document.createElement('button');
            menuBtn.id = 'mobileMenuBtn';
            menuBtn.className = 'mobile-menu-btn';
            menuBtn.setAttribute('aria-label', '打开菜单');
            menuBtn.innerHTML = '<span class="hamburger-line"></span><span class="hamburger-line"></span><span class="hamburger-line"></span>';
            appDiv.parentNode.insertBefore(menuBtn, appDiv);
        }
        
        // 创建遮罩层
        overlay = document.getElementById('sidebarOverlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'sidebarOverlay';
            overlay.className = 'sidebar-overlay';
            appDiv.parentNode.insertBefore(overlay, appDiv);
        }
        
        // 获取侧边栏
        sidebar = document.querySelector('.app-sidebar');
        if (!sidebar) {
            // 延迟检查
            setTimeout(initMobileMenu, 500);
            return;
        }
        
        // 绑定事件
        menuBtn.addEventListener('click', toggleMenu);
        overlay.addEventListener('click', closeMenu);
        
        // ESC 键关闭
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && sidebar.classList.contains('mobile-open')) {
                closeMenu();
            }
        });
        
        // 窗口调整时处理
        window.addEventListener('resize', handleResize);
        window.addEventListener('orientationchange', handleResize);
        
        // 初始化状态
        handleResize();
        
        isInitialized = true;
        
        // 监听侧边栏菜单项点击
        initSidebarLinks();
    }
    
    function toggleMenu() {
        menuBtn.classList.toggle('active');
        sidebar.classList.toggle('mobile-open');
        overlay.classList.toggle('active');
        document.body.style.overflow = sidebar.classList.contains('mobile-open') ? 'hidden' : '';
    }
    
    function closeMenu() {
        if (menuBtn) menuBtn.classList.remove('active');
        if (sidebar) {
            sidebar.classList.remove('mobile-open', 'is-open', 'active');
        }
        if (overlay) overlay.classList.remove('active');
        document.body.style.overflow = '';
    }
    
    function handleResize() {
        if (window.innerWidth > 768) {
            closeMenu();
            sidebar.style.left = '';
        }
    }
    
    function initSidebarLinks() {
        // 事件委托 - 点击导航项后关闭菜单
        document.addEventListener('click', (e) => {
            const item = e.target.closest('.app-sidebar__item');
            if (item && isMobile()) {
                // 延迟关闭，确保Vue事件先触发
                setTimeout(() => {
                    closeMenu();
                }, 50);
            }
        });
    }
    
    // Vue Router 导航后重新绑定
    function watchVueRouter() {
        if (window.VueRouter) {
            const originalPush = window.VueRouter.prototype.push;
            window.VueRouter.prototype.push = function() {
                originalPush.apply(this, arguments).then(() => {
                    setTimeout(() => {
                        sidebar = document.querySelector('.app-sidebar');
                        if (sidebar) {
                            initSidebarLinks();
                        }
                    }, 100);
                });
                return originalPush.apply(this, arguments);
            };
        }
    }
    
    // DOM 加载完成后初始化
    function ready(fn) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', fn);
        } else {
            fn();
        }
    }
    
    ready(() => {
        // 等待 Vue 应用挂载
        setTimeout(() => {
            initMobileMenu();
            watchVueRouter();
        }, 100);
    });
    
    // 暴露给全局以便调试
    window.__mobileMenu = {
        open: toggleMenu,
        close: closeMenu,
        toggle: toggleMenu,
        isOpen: () => sidebar && sidebar.classList.contains('mobile-open')
    };
})();
