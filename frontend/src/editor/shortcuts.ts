import { sortFloorsByIndex } from '../scene/coords';
import { updateStairCommand } from './commands/stairs';
import { translateWallCommand } from './commands/walls';
import { useEditorStore } from './store';

export function registerEditorShortcuts(onOpenHelp: () => void): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) {
      return;
    }

    const state = useEditorStore.getState();
    const ctrl = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (ctrl && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) state.redo();
      else state.undo();
      return;
    }
    if (ctrl && key === 'y') {
      e.preventDefault();
      state.redo();
      return;
    }
    if (ctrl && key === 'c') {
      e.preventDefault();
      state.copySelection();
      return;
    }
    if (ctrl && key === 'v') {
      e.preventDefault();
      state.pasteClipboard();
      return;
    }
    if (ctrl && key === 'd') {
      e.preventDefault();
      state.duplicateSelection();
      return;
    }
    if (ctrl && key === 'a') {
      e.preventDefault();
      state.selectAllOnActiveFloor();
      return;
    }

    if (e.key === '?' || (e.shiftKey && e.key === '/')) {
      e.preventDefault();
      onOpenHelp();
      return;
    }

    if (e.key === 'Escape') {
      if (state.view.firstPerson) {
        state.updateView({ firstPerson: false });
      } else {
        state.clearSelection();
        state.setTool('select');
      }
      return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (state.selection.length > 0) {
        e.preventDefault();
        state.deleteSelection();
      }
      return;
    }

    if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      const sorted = sortFloorsByIndex(state.scene.floors);
      const curIdx = sorted.findIndex((f) => f.id === state.view.activeFloorId);
      if (curIdx !== -1) {
        const nextIdx = e.key === 'PageUp' ? Math.min(sorted.length - 1, curIdx + 1) : Math.max(0, curIdx - 1);
        state.setActiveFloor(sorted[nextIdx].id);
      }
      return;
    }

    // Arrow key nudging
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && state.selection.length > 0) {
      e.preventDefault();
      const step = state.view.gridStep * (e.shiftKey ? 10 : 1);
      const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
      const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
      state.dispatch('Nudge selection', (draft) => {
        for (const item of state.selection) {
          if (item.type === 'wall') {
            translateWallCommand(draft, { wallId: item.id, dx, dy });
          } else if (item.type === 'stair') {
            const st = draft.stairs.find((s) => s.id === item.id);
            if (st) updateStairCommand(draft, { stairId: st.id, position: { x: st.position.x + dx, y: st.position.y + dy } });
          } else if (item.type === 'object') {
            const obj = draft.objects.find((o) => o.id === item.id);
            if (obj) obj.position = { x: obj.position.x + dx, y: obj.position.y + dy };
          }
        }
      });
      return;
    }

    // Rotate selected stair/objects by +/- 15 degrees with , and .
    if ((e.key === ',' || e.key === '.') && state.selection.length > 0) {
      e.preventDefault();
      const delta = e.key === '.' ? 15 : -15;
      state.dispatch('Rotate selection', (draft) => {
        for (const item of state.selection) {
          if (item.type === 'stair') {
            const st = draft.stairs.find((s) => s.id === item.id);
            if (st) updateStairCommand(draft, { stairId: st.id, rotationDeg: st.rotationDeg + delta });
          } else if (item.type === 'object') {
            const obj = draft.objects.find((o) => o.id === item.id);
            if (obj) obj.rotationDeg = ((obj.rotationDeg + delta) % 360 + 360) % 360;
          }
        }
      });
      return;
    }

    if (ctrl || e.altKey) return;

    // 3D gizmo modes (Shift+G / Shift+R / Shift+S)
    if (e.shiftKey && !state.view.firstPerson) {
      if (key === 'g') {
        e.preventDefault();
        state.updateView({ gizmoMode: 'translate' });
        return;
      }
      if (key === 'r') {
        e.preventDefault();
        state.updateView({ gizmoMode: 'rotate' });
        return;
      }
      if (key === 's') {
        e.preventDefault();
        state.updateView({ gizmoMode: 'scale' });
        return;
      }
    }

    switch (key) {
      case 'p':
        if (state.view.mode !== '2d') {
          state.updateView({ firstPerson: !state.view.firstPerson });
        }
        break;
      case 'v':
        state.setTool('select');
        break;
      case 'w':
        state.setTool('wall');
        break;
      case 'r':
        state.setTool('room');
        break;
      case 'd':
        state.setTool('door');
        break;
      case 'n':
        state.setTool('window');
        break;
      case 's':
        state.setTool('stairs');
        break;
      case 'u':
        state.setTool('furniture');
        break;
      case 'l':
        state.setTool('landscape');
        break;
      case 'm':
        state.setTool('measure');
        break;
      case '2':
        state.setViewMode('2d');
        break;
      case '3':
        state.setViewMode('3d');
        break;
      case 'f':
        state.requestFitToView();
        break;
      case 'g':
        state.updateView({ showGrid: !state.view.showGrid });
        break;
      default:
        break;
    }
  };

  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
