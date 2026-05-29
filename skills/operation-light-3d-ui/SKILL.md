---
name: operation-light-3d-ui
description: Implement reusable CSS-first light 3D effects for operations and PR dashboards, including tilt cards, ambient glow, breathing highlights, alert ripples, reduced-motion fallback, and build-safe Vue integration without adding Three.js.
---

# Operation Light 3D UI

Use this skill when a business operations, PR, CRM, SOP, or task dashboard needs a polished 3D feeling without the weight and risk of WebGL.

## Workflow

1. Treat this as Phase 2 / Phase 4 before real Three.js.
   - Phase 2: card tilt, hover depth, glare, and press depth.
   - Phase 4: ambient glow, breathing data highlights, and alert ripples.
   - Do not add `three` unless the user explicitly asks for real 3D charts.

2. Preserve function first.
   - Do not change routes, store keys, forms, table structure, drag/drop logic, upload flows, or API calls.
   - Add visual classes to existing cards instead of replacing components.
   - Keep dense forms/tables mostly 2D.

3. Use existing primitives.
   - Prefer `useTiltEffect.js` for pointer-based card tilt.
   - Add `tilt` props to reusable cards only when the card has a `ref` and can mount the composable safely.
   - Use `.tilt-card`, `.breathing-highlight`, and `.alert-ripple` for reusable visual states.
   - Use `.operation-ambient-surface`, `.operation-depth-surface`, and `.operation-alert-surface` as additive classes when a page needs Phase 4 polish without component rewrites.

4. CSS-only atmosphere pattern.
   - `body.scene-operation::before`: slow green/blue radial glow flow.
   - `body.scene-operation::after`: subtle grid drift with `pointer-events: none`.
   - `.breathing-highlight`: data card pulse for running/risk/updated states.
   - `.alert-ripple`: short warning diffusion around risk nodes.

5. Accessibility and performance.
   - Always honor `prefers-reduced-motion: reduce`.
   - Use `pointer-events: none` for pseudo-elements and background layers.
   - Avoid animating layout-heavy properties; prefer opacity, transform, box-shadow on small elements, and background-position for subtle grids.

6. Verify before claiming success.
   - Run `npm run build -- --outDir dist --emptyOutDir`.
   - Run `git diff --check`.
   - Search touched Vue files for obvious mojibake/invalid tags if Chinese text was edited.
   - Commit and push to `master` so Cloudflare Pages auto-deploys.

## Implementation Notes

- In reusable cards, avoid naming collisions between a `tilt` prop and a `tilt` composable instance. Prefer `const tiltEffect = useTiltEffect(...)`.
- If a file contains Chinese text, avoid PowerShell `Set-Content` rewrites unless necessary; prefer `apply_patch` or UTF-8 no-BOM writes.
- Avoid pseudo-element collisions: `.card-accent-top` already uses `::before`, so alert ripples should use `::after`, and ambient/depth classes must not overwrite component-owned `::before` grid or glare layers.
- Ambient overlays should keep `pointer-events: none`; if the overlay sits inside a card, add child z-index guards so text/buttons remain above the glow.
- For visual-only changes, keep classes declarative in templates:
  - `:tilt="true"` for `GlassCard`/supported cards.
  - `breathing-highlight` for important live metrics.
  - `alert-ripple` for warning/risk nodes.

## Anti-Patterns

- Do not create fake 3D data visualizations that imply real analytics if they are only decorative.
- Do not apply tilt globally to every card; lists, editors, and task cards can become tiring.
- Do not let pseudo-elements sit above interactive controls.
- Do not introduce WebGL for small atmosphere effects CSS can handle.
