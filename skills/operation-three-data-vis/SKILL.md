---
name: operation-three-data-vis
description: Add production-safe Three.js data visualizations to operations, PR, CRM, SOP, or content dashboards. Use when implementing real 3D dashboard charts, force graphs, terrain views, WebGL data layers, or upgrading CSS-only 3D mockups into data-driven Three.js components while preserving business workflows.
---

# Operation Three Data Vis

Use this skill to add real Three.js data visualization to business dashboards without turning the product into a fragile graphics demo.

## Workflow

1. Scope the 3D surface.
   - Put WebGL on dashboard, command-center, monitoring, or executive overview pages.
   - Keep forms, tables, editors, uploads, and drag/drop boards mostly 2D.
   - Treat 3D as an enhancement over existing data, not a replacement for business controls.

2. Add Three.js safely.
   - Prefer component/composable-level imports from `three`, not app entry or router imports.
   - Split `three` into a dedicated build chunk such as `three-vendor`.
   - Do not import Three.js in login pages, routers, stores, or global app entry files.

3. Use a reusable scene wrapper.
   - Create a composable like `useThreeScene(containerRef, setupScene, options)`.
   - Own renderer, camera, resize observer, animation loop, and disposal in one place.
   - Cap pixel ratio to avoid GPU spikes on high-DPI screens.
   - Dispose geometries, materials, textures, and renderer on unmount.

4. Build component-level fallbacks.
   - Every WebGL component needs a DOM fallback for WebGL failure.
   - Respect `prefers-reduced-motion`.
   - Keep useful labels and numbers in normal HTML so the page still communicates if canvas fails.

5. Bind real data.
   - Accept props such as `nodes`, `segments`, `data`, `labels`, or `score`.
   - Watch prop changes and rebuild only the necessary meshes.
   - Avoid hardcoded fake labels unless they are explicit empty-state defaults.

6. Verify.
   - Run `npm run build -- --outDir dist --emptyOutDir`.
   - Confirm `three` appears in a separate lazy chunk, not the login or main entry bundle.
   - Run `git diff --check`.
   - Manually inspect the dashboard if possible.

## Preferred Components

- `CustomerForceGraph`: relationship/risk nodes around a central score.
- `SentimentTerrain`: weekly or time-series 3D bars over a grid terrain.
- `OpsBarField`: 3D distribution columns for risk, task, or workload splits.
- `useThreeScene`: shared renderer/camera/resize/dispose shell.

## Guardrails

- Do not animate layout properties; animate scene transforms only.
- Do not create multiple animation loops for one canvas.
- Do not let a canvas block pointer interaction unless it is intentionally interactive.
- Do not show blank canvas without a readable fallback.
- Do not add WebGL to mobile-only dense workflows unless the user explicitly asks.
