# Global Focus Visible Report

Date: 2026-05-22

## Scope

Completed P3-2 global keyboard focus visibility.

## Changes

- Added a global `:focus-visible` rule in `style.css`.
- The rule uses the active scene brand color and a 2px offset:

```css
:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}
```

- Existing component-specific focus and state-layer rules were left in place. This global rule is a floor, not a replacement for richer component states.

## Verification

```powershell
cd E:\npm-global\neirong-yunying\wechat-mp-rpa-ui
npm run build
```

Result: passed. Browser smoke on `login.html` showed no console errors.

## Notes

Future components should not remove native outlines unless they provide an equal or stronger `:focus-visible` state.
