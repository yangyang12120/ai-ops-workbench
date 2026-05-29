---
name: scene-login-ui
description: Redesign scene-based login screens for multi-workspace web apps. Use when login page UI must stay visually consistent with the selected product scene, remain minimal, preserve authentication behavior, and avoid deployment/cache confusion.
---

# Scene Login UI

Use this skill when a login page lets users choose a workspace, scene, module, or product area before signing in.

## Workflow

1. Preserve authentication behavior first.
   - Keep existing username/password validation, remember-me storage, selected-scene persistence, API endpoints, redirect behavior, and session checks.
   - Do not change auth payload names unless the backend contract is checked.

2. Match the destination scene.
   - Inspect the page users see after login for the selected scene.
   - Mirror only the durable visual language: dominant colors, background mood, spacing, border radius, and key vocabulary.
   - Avoid adding features to the login page that do not exist inside the product.

3. Reduce before decorating.
   - Keep login content to brand, scene selector, one short scene promise, fields, remember-me, submit, and error state.
   - Avoid feature lists, stacked helper bars, oversized tab cards, and duplicate explanations.
   - Use a compact segmented control for scene selection unless the product truly needs large cards.
   - If adding a "forgot password" or help entry, keep it as a lightweight support hint unless the backend already has a real reset flow.

4. Make deployment changes visible.
   - Include one small but obvious marker when verifying, such as a changed scene subtitle or visible layout simplification.
   - After deploying, check the live `login.html` asset hashes and the live JS/CSS for markers.
   - If `login.html` redirects, verify the real login route too, such as `/login`, before concluding the deployment is stale.

5. Verify.
   - Run the frontend build.
   - Confirm login JS does not import heavy application chunks such as document editors.
   - Check active tab contrast and mobile one-column layout.
   - Push to the deployment branch if Cloudflare Pages or similar auto-deploy is used.

## Anti-Patterns

- Do not make the login page a dashboard.
- Do not use the same visual treatment for all scenes if the destination scenes differ.
- Do not leave active segmented text low-contrast over a colored slider.
- Do not claim UI changes are live until the public HTML references the new hashed login asset.
