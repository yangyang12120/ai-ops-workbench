# PR Operations Project

This project covers the PR operations side of the single website.

## Runtime Boundary

The website is not split. Login still lets users select the PR Operations scene and enter these pages from the shared shell.

## Owned Areas

- Task board, operation overview, product management, customer management, monitoring schedule, staff/onboarding, SOP, and archive workflows.
- PR operations data under `pr-management`.
- PR operations UI skills and data-shape skills.

## Typical Paths

- `wechat-mp-rpa-ui/src/components/scene-operation/DashboardOperation.vue`
- `wechat-mp-rpa-ui/src/components/scene-operation/PrManagementWorkbench.vue`
- `wechat-mp-rpa-ui/src/components/scene-operation/ScheduleBoard.vue`
- `wechat-mp-rpa-ui/src/components/scene-operation/scheduleUtils.js`
- `wechat-mp-rpa-ui/src/components/scene-operation/SopKanban.vue`
- `wechat-mp-rpa-ui/src/components/scene-operation/SopEngine.vue`
- `pr-management/**`

## Before Push

```powershell
powershell -ExecutionPolicy Bypass -File scripts/stage-project-scope.ps1 -Scope pr-ops
powershell -ExecutionPolicy Bypass -File scripts/check-project-scope.ps1 -Scope pr-ops
```

If a change also touches New Media Operations, split it into a separate commit unless it is a shared shell/API change.
