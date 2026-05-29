---
name: operation-webgl-particle-field
description: Add or review low-power WebGL particle backgrounds for operations, PR, CRM, SOP, and content dashboards. Use when implementing ambient Three.js point fields, mouse-repulsion particles, decorative dashboard hero backgrounds, or when checking that WebGL effects stay out of login pages and heavy form flows.
---

# Operation WebGL Particle Field

Use this skill to add restrained WebGL ambience without making an operations dashboard feel like a game demo.

## Workflow

1. Keep the particle field decorative and non-blocking: set `pointer-events: none`, no required user interaction, and preserve all existing content hierarchy.
2. Prefer `THREE.Points` with `BufferGeometry` over many DOM nodes or many meshes. Keep particle count modest, usually 24-80.
3. Use a deterministic seeded layout so the page feels stable between renders.
4. Add a low-cost interaction only when it helps the dashboard feel alive, such as mouse repulsion with a small radius and damped velocities.
5. Always provide a CSS fallback for `prefers-reduced-motion`, mobile screens, and WebGL initialization failure.
6. Dispose every WebGL object on unmount: animation frame, listeners, resize observer, geometry, material, renderer DOM element, and renderer.
7. Keep WebGL out of login screens and dense CRUD forms unless explicitly requested.

## Implementation Notes

- Use `powerPreference: "low-power"` for ambient backgrounds.
- Cap pixel ratio around `1.5` for large hero panels.
- Use `OrthographicCamera` when the scene is a flat dashboard background.
- Use `AdditiveBlending` sparingly; lower opacity to avoid visual noise.
- Avoid importing Three.js from the main/login entry. Verify it lands in a lazy or vendor chunk.

## Verification

- Run the frontend build.
- Check the login bundle does not contain the particle field CSS class or `three-vendor`.
- Check at least one intended dashboard chunk contains the particle field CSS class.
- Test reduced-motion/mobile fallback visually when possible.
