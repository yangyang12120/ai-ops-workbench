# HTTP GET 缓存层

日期：2026-05-22

## 背景

全站 UI 优化计划 P2-2 要求在 `services/http.js` 增加 60s GET-only in-memory cache，避免页面回切时重复请求，同时不引入 SWR / vue-query 等额外依赖。

## 实现

- 在 `wechat-mp-rpa-ui/src/services/http.js` 增加可选 GET 缓存：调用方传 `cache: true` 或 `cacheTtlMs` 才启用，默认 GET 仍保持实时请求。
- cache key 使用 axios 解析后的 URL、排序后的 query string、Authorization token 前 10 位，降低多账号串扰风险。
- 过期缓存采用 stale-while-revalidate：先返回旧值，后台刷新；首个请求未完成时复用同一个 Promise。
- POST / PUT / PATCH / DELETE 成功后按接口前缀失效相关 GET 缓存，失败不清缓存。
- 401 和本地 token 清理时同步清空缓存，避免登录态变化后复用旧数据。
- 在 `wechat-mp-rpa-ui/src/services/resourceApi.js` 为资源列表、详情、统计 GET 接入 60s 缓存，并为 create/update/delete 配置 `/resources` 缓存失效。

## 验证

```powershell
cd E:\npm-global\neirong-yunying\wechat-mp-rpa-ui
npm run build
```

结果：exit 0。Vite 仅提示 `three-vendor` chunk 超过 500 kB，这是既有体积提醒。

## 注意

`resourceApi.js` 当前未被页面或 store 引用，本次接入属于未来调用时自动受益；现有已上线页面仍主要使用 `requestCache.js` 和原生 `fetch`。
