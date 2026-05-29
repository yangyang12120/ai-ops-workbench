# New Media Operations Project

This project covers the new-media side of the single website.

## Runtime Boundary

The website is not split. Login still lets users select the New Media Operations scene and enter these pages from the shared shell.

## Owned Areas

- Topic planning, content workflows, WeChat publishing, and article packaging.
- Hot topics, AI, GitHub project analysis, futures/commodity interpretation, and latest-news-based research flows.
- Media transcription and content material reuse.
- New-media dashboard and publishing pipeline UI.
- New-media strategy skills and research/content writing skills.

## Typical Paths

- `wechat-mp-rpa-ui/src/components/DashboardView.vue`
- `wechat-mp-rpa-ui/src/components/PipelineView.vue`
- `wechat-mp-rpa-ui/src/components/WechatPublishView.vue`
- `wechat-mp-rpa-ui/src/components/scene-operation/MediaTranscriber.vue`
- `backend/openai-article.mjs`
- `backend/topic-templates.mjs`
- `backend/wechat-crawler.mjs`
- `backend/wechat-publisher.mjs`

## Before Push

```powershell
powershell -ExecutionPolicy Bypass -File scripts/stage-project-scope.ps1 -Scope new-media
powershell -ExecutionPolicy Bypass -File scripts/check-project-scope.ps1 -Scope new-media
```

If a change also touches PR Operations, split it into a separate commit unless it is a shared shell/API change.
