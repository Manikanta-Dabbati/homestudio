---
name: home-editor
description: Implement or repair HomeStudio editor tools, selection, snapping, transforms, clipboard, undo, and redo.
---

# HomeStudio Editor Tools & State

## 1. Inspect First
1. Read `docs/BUILD_STATUS.md`, `docs/CONTROLS.md`, and `docs/ARCHITECTURE.md`.
2. Run `git status` and `git diff --stat`.
3. Inspect `frontend/src/editor/`, `frontend/src/editor-2d/`, and `frontend/src/components/`.

## 2. Scoped Actions
1. Inspect command dispatch, immer patch history (`frontend/src/editor/history.ts`), and drag transaction handling (`store.ts`) to ensure invalid operations fail safely with a toast and preserve the previous valid state.
2. Review 2D interactive tools (`frontend/src/editor-2d/tools/`), snapping priorities (`frontend/src/geometry/snap.ts`), selection/marquee/multi-select, copy/paste/duplicate, and numeric inspector controls (`frontend/src/components/Inspector/`).
3. Review keyboard shortcuts (`frontend/src/editor/shortcuts.ts`) and verify they do not trigger while typing in inputs, textareas, or selects.
4. Confirm undo and redo work seamlessly across both 2D and 3D edits.
5. Add unit tests for commands/history and E2E tests for editor interactions.

## 3. Verification Commands
- In `frontend/`:
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
  - `npm run e2e`

## 4. Update Status
1. Update `docs/CONTROLS.md` if any tool behavior or shortcut changed.
2. Record verification results in `docs/BUILD_STATUS.md`.
