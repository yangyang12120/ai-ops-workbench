---
name: xy-new-media-ops
description: Use when designing, implementing, or reviewing the New Media Operations scene in neirong-yunying, including DashboardView, article generation, material library widgets, media transcribing, publishing flow, and the native WeChat official-account article crawler.
---

# XY New Media Operations Skill

Use this skill for the New Media Operations scene in the `neirong-yunying` repository. It covers the creator dashboard, article workflow, material stats, publishing calendar, media transcription entry points, and the native public-account article crawler.

## Source Context

Inspect source files before making changes. Do not patch built assets as source of truth.

- `wechat-mp-rpa-ui/src/components/DashboardView.vue`
- `wechat-mp-rpa-ui/src/components/PipelineView.vue`
- `wechat-mp-rpa-ui/src/components/FilesView.vue`
- `wechat-mp-rpa-ui/src/components/scene-operation/MediaTranscriber.vue`
- `wechat-mp-rpa-ui/src/stores/app.js`
- `wechat-mp-rpa-ui/src/stores/workspace.js`
- `backend/server.mjs`
- `backend/wechat-crawler.mjs`
- `backend/wechat-publisher.mjs`

## Product Intent

The new-media scene should feel like a practical creator workbench: fast to scan, warm, energetic, and operational. The homepage should immediately answer what can be created, what assets are available, what needs work, and what publishing action should happen next.

Do not turn it into a marketing landing page. The first screen is a tool surface for repeated daily work.

## Navigation Contract

- Preserve existing page keys such as `dashboard`, `pipeline`, `files`, `cover`, `shared`, and `media-transcribe`.
- Do not add sidebar entries unless the route/component is already wired in `App.vue` and `workspace.js`.
- Prefer enhancing existing pages before creating new pages.
- Keep cross-scene behavior separate from PR/public-opinion operation components.

## Dashboard Rules

- Use existing store data first: `store.composeForm`, `store.publishForm`, `store.packageResult`, `store.batchQueue`, `store.history`, and `ws.files`.
- Good modules include: content starter cards, title templates, material statistics, publishing slots, subtitle status, AI-readiness estimates, and article capture.
- Keep the creative visual language: light surfaces, warm yellow/gold accents, teal/cyan support colors, and clear operational panels.
- Avoid dark command-center styling in the new-media scene.
- Keep forms dense and readable. Do not over-decorate input-heavy tools.
- Loading, empty, error, success, and disabled states must be visible for every network action.

## Native WeChat Article Crawler

The crawler must be a first-party feature, not an embedded third-party website.

Current backend contract:

- `POST /api/login`: starts WeChat public-account login using the persistent browser profile.
- `POST /api/wechat-login`: compatibility alias for old frontend callers.
- `GET /api/state`: returns `wechatSession` and `wechatProfileReady`.
- `POST /api/v1/wechat/crawl`: searches official accounts and pulls recent article metadata.

Crawler request shape:

```json
{
  "keyword": "target official account name",
  "selectedFakeid": "optional fakeid from a previous search",
  "accountLimit": 6,
  "articleLimit": 10,
  "includeContent": false
}
```

Crawler response data:

```json
{
  "accounts": [],
  "selectedFakeid": "",
  "selectedAccount": null,
  "articles": [],
  "export": {
    "fileName": "",
    "url": ""
  }
}
```

Implementation notes:

- Reuse `launchWechatContext` and the existing profile directory from `backend/browser.mjs` and `backend/server.mjs`.
- Reuse login validation from `ensureLoggedIn` in `backend/wechat-publisher.mjs`.
- Use the WeChat backend endpoints through the logged-in browser session, not a public scraping endpoint.
- Export JSON under the generated workspace so it is available via `/generated/...`.
- Treat `includeContent` as optional and slower. Metadata list retrieval should stay usable without body extraction.
- If the user is not logged into WeChat, return a clear error and let the UI offer the login action.

## UI Pattern For Article Capture

Place the crawler inside `DashboardView.vue` as a real tool panel:

- Login button.
- Keyword input.
- Account limit and article limit controls.
- Optional body-text extraction checkbox.
- Matching account strip.
- Result summary.
- Article list with title, publish time, digest, optional body preview, and external article link.
- JSON export button when an export exists.

Do not use an iframe for this workflow. Do not link users to third-party authorization services as the primary action.

## AI And Heuristic Labels

- If a widget is heuristic, label the outcome as an estimate or readiness check in copy close to the widget.
- Do not claim model-backed AI detection unless a real API endpoint is wired.
- Avoid turning advisory text into blocking warnings unless the data is authoritative.

## Verification

Run verification from the repository clone whenever possible:

- Backend: `npm.cmd run check` from `backend`.
- Frontend: `npm.cmd install` if dependencies are missing, then `npm.cmd run build` from `wechat-mp-rpa-ui`.
- For crawler changes, test the unauthenticated path at minimum. It should return a clear WeChat-session error after app auth succeeds.
- Confirm `git status --short` contains only intended source changes before committing.

## Anti-Patterns

- Do not sync local runtime output, generated frontend dist assets, logs, sessions, or temporary curl/build files.
- Do not overwrite the GitHub clone with a separate runtime copy if the files have diverged.
- Do not mix PR/public-opinion green command-center patterns into the new-media creator dashboard.
- Do not add fake crawler results just to make the UI look populated.
- Do not hide the required WeChat login state from the user.
