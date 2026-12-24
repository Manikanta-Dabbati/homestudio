---
name: home-visual
description: Open the running HomeStudio app in a browser at desktop (1440x900) and mobile (390x844), exercise the editor, and fix visual or interaction defects.
---

# HomeStudio Live Browser & Visual Inspection

## 1. Inspect First
1. Read `docs/BUILD_STATUS.md` and `docs/CONTROLS.md`.
2. Run `git status` and `git diff --stat`.
3. Inspect `frontend/src/styles/tokens.css`, `global.css`, `components/`, `editor-2d/`, and `editor-3d/`.

## 2. Scoped Actions
1. Start the local backend (`dev` or `e2e` profile) and frontend dev/preview server if not already running.
2. Open the running app in a live browser (using `/browser` or the browser subagent, one at a time) at desktop (`1440x900`) and mobile (`390x844`).
3. Exercise core workflows: dashboard/project open, drawing walls/rooms, placing openings/furniture, switching 2D/Split/3D, inspector edits, undo/redo, panels collapse, and responsive bottom drawer.
4. Check for console errors, failed network requests, overlapping controls, unreadable text, missing focus rings, and 2D/3D visual sync defects.
5. Fix any visual, layout, or interaction issues found in `frontend/src/` and re-verify in the browser.

## 3. Verification Commands
- In `frontend/`:
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
  - `npm run e2e`

## 4. Update Status
1. Document verified viewports, fixed issues, and test results in `docs/BUILD_STATUS.md`.
