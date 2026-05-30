# Skills Index

This repository keeps project-specific and project-adjacent agent skills under `skills/` so future sessions can reuse the same product, UI, data-shape, research, content, and deployment context.

## Project-Specific Skills

| Skill | Purpose |
| --- | --- |
| `xy-new-media-ops` | New Media Operations scene: dashboard, pipeline, material library, media transcribing, crawler, and publishing flow. |
| `xy-pr-ui-ops` | Public-relations and public-opinion operations UI: PR dashboard, staff, customers, schedule, SOP, files, and AI assistant UX. |
| `xy-pr-data-shape` | Backend/frontend data-shape extension pattern for products, customers, staff, schedules, contracts, and follow-up records. |
| `xy-requirement-gap-audit` | Audit original requirement docs against the actual repository and produce gap reports. |
| `xiaoyingying-cloudflare-api-proxy` | xiaoyingying.top Cloudflare Worker/API/login-loop debugging notes. |

## UI And Product Skills

| Skill | Purpose |
| --- | --- |
| `frontend-design` | Distinctive, production-grade frontend design guidance. |
| `frontend-skill` | Distinctive frontend UI implementation guidance. |
| `new-media-ops-ui` | New media dashboard and creator-workbench improvements. |
| `ops-dashboard-ui` | Operations/PR/CRM dashboard layout, compression, and UI hierarchy. |
| `scene-login-ui` | Scene-based login screen redesign. |
| `ui-ux-pro-max` | Broader UI/UX design intelligence and references. Large skill, kept because this project is UI-heavy. |
| `ui-optimize-from-design-system` | Local design-system optimization guidance. |
| `operation-light-3d-ui` | CSS-first light 3D operational dashboard effects. |
| `operation-three-data-vis` | Production-safe Three.js visualizations for operations dashboards. |
| `operation-webgl-particle-field` | Low-power WebGL particle backgrounds for operational scenes. |

## Content And New-Media Skills

| Skill | Purpose |
| --- | --- |
| `content-strategy` | Content strategy planning, topic coverage, and editorial direction. |
| `copywriting` | Conversion-focused copy and messaging. |
| `social-media-scheduler` | Social platform content calendar and scheduling. |
| `social-content-generator` | Social content planning, repurposing, and platform-specific output guidance. |
| `qianniu-content-writing` | Qianniu/trading-community article writing references for finance-style content. |
| `blog-writer` | Long-form article writing patterns and style references. |
| `seo` | SEO audit, keyword, schema, internal-link, and competitor-analysis guidance. |
| `seo-content-writer` | SEO-oriented article structure, title formulas, and content templates. |

## Research And Market Skills

| Skill | Purpose |
| --- | --- |
| `market-research` | Market sizing, competitor analysis, and opportunity validation. |
| `autoglm-websearch` | Local AutoGLM web search wrapper for current news and trend lookup. |
| `autoglm-deepresearch` | Local AutoGLM deep-research workflow for multi-source topic research. |
| `autoglm-open-link` | Local AutoGLM page-reading helper for extracting article/body content. |
| `a-stock-analysis` | A-share real-time market-analysis patterns that can inform finance content workflows. |
| `backtest-expert` | Systematic backtest and strategy-validation discipline for market-related ideas. |
| `quantitative-research` | Quant research validation patterns, sharp edges, and anti-overfit checks. |

## Utility Skills

| Skill | Purpose |
| --- | --- |
| `tokenjuice` | Text/log/code compression utility; includes `tokenjuice.py`. |

## Notes

- Skills were copied from local Codex, agent, and WorkBuddy skill directories after a basic secret scan.
- For this project, start development/design tasks with `task-skill-reuse-loop` when it is available locally, then load only the 1-3 project skills that match the task.
- End significant tasks by deciding whether the completed work should update an existing project skill, a task report, or local self-improving memory.
- AutoGLM skills call a local token broker at `127.0.0.1`; no live token is committed.
- `huashu-design` was intentionally not copied because the local `SKILL.md` content is encoding-corrupted and overly broad for this project.
- Real credentials, API keys, and private keys should never be committed into these skill files.
- If a skill is updated locally and should become project knowledge, copy the updated files here and re-run the repository secret scan before committing.
