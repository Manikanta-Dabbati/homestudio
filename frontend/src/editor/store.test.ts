import { beforeEach, describe, expect, it } from 'vitest';
import { createBlankScene } from '../scene/defaults';
import { addFloorCommand, deleteFloorCommand } from './commands/floors';
import { addOpeningCommand, updateOpeningCommand } from './commands/openings';
import { addRoomPolygonCommand, applyFacadeMaterialCommand, setRoomPropsCommand } from './commands/rooms';
import { addStairCommand } from './commands/stairs';
import {
  addWallCommand,
  joinWallsCommand,
  setWallPropsCommand,
  splitWallCommand,
  translateWallCommand,
} from './commands/walls';
import { createStarterScene, useEditorStore } from './store';

describe('editor store, history, and commands', () => {
  beforeEach(() => {
    useEditorStore.getState().loadScene(createStarterScene());
  });

  it('commits wall edits to history and supports undo and redo', () => {
    const store = useEditorStore.getState();
    const initialWallCount = store.scene.walls.length;
    const floorId = store.scene.floors[0].id;

    const ok = store.dispatch('Add wall', (draft) => {
      addWallCommand(draft, { floorId, start: { x: 1, y: 1 }, end: { x: 3, y: 1 } });
    });
    expect(ok).toBe(true);
    expect(useEditorStore.getState().scene.walls).toHaveLength(initialWallCount + 1);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().scene.walls).toHaveLength(initialWallCount);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().scene.walls).toHaveLength(initialWallCount + 1);
  });

  it('rejects invalid wall commands, shows an error toast, and keeps previous state', () => {
    const store = useEditorStore.getState();
    const before = store.scene;
    const floorId = before.floors[0].id;

    const ok = store.dispatch('Invalid tiny wall', (draft) => {
      addWallCommand(draft, { floorId, start: { x: 1, y: 1 }, end: { x: 1.02, y: 1 } });
    });

    expect(ok).toBe(false);
    expect(useEditorStore.getState().scene).toBe(before);
    expect(useEditorStore.getState().history.past).toHaveLength(0);
    expect(useEditorStore.getState().toasts.some((t) => t.kind === 'error')).toBe(true);
  });

  it('collapses a drag transaction into a single undo entry', () => {
    const store = useEditorStore.getState();
    const wallId = store.scene.walls[0].id;
    const origY = store.scene.walls[0].start.y;

    store.beginTransaction();
    store.previewTransaction((d) => translateWallCommand(d, { wallId, dx: 0, dy: 0.5 }));
    store.previewTransaction((d) => translateWallCommand(d, { wallId, dx: 0, dy: 1.5 }));
    store.commitTransaction('Move wall');

    expect(useEditorStore.getState().scene.walls[0].start.y).toBeCloseTo(origY + 1.5, 6);
    expect(useEditorStore.getState().history.past).toHaveLength(1);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().scene.walls[0].start.y).toBeCloseTo(origY, 6);
  });

  it('updates wall length keeping start fixed', () => {
    const store = useEditorStore.getState();
    const wall = store.scene.walls[0];
    store.dispatch('Set length', (d) => setWallPropsCommand(d, { wallId: wall.id, length: 8 }));
    const updated = useEditorStore.getState().scene.walls[0];
    expect(updated.start).toEqual(wall.start);
    expect(Math.hypot(updated.end.x - updated.start.x, updated.end.y - updated.start.y)).toBeCloseTo(8, 6);
  });

  it('creates a room on closing a loop, keeps its name after a wall move, and cleanly undoes', () => {
    const blank = createBlankScene();
    useEditorStore.getState().loadScene(blank);
    const fid = blank.floors[0].id;

    const ok = useEditorStore.getState().dispatch('Draw 4x5 room', (draft) => {
      addRoomPolygonCommand(draft, {
        floorId: fid,
        polygon: [
          { x: 2, y: 2 },
          { x: 6, y: 2 },
          { x: 6, y: 7 },
          { x: 2, y: 7 },
        ],
      });
    });
    expect(ok).toBe(true);
    expect(useEditorStore.getState().scene.rooms).toHaveLength(1);

    const roomId = useEditorStore.getState().scene.rooms[0].id;
    useEditorStore.getState().dispatch('Rename room', (draft) => {
      setRoomPropsCommand(draft, { roomId, name: 'Studio' });
    });
    expect(useEditorStore.getState().scene.rooms[0].name).toBe('Studio');

    // Move top wall up slightly by moving its connected endpoints
    const topWall = useEditorStore.getState().scene.walls[0];
    useEditorStore.getState().dispatch('Nudge top wall', (draft) => {
      for (const w of draft.walls) {
        if (w.start.y === topWall.start.y) w.start.y -= 0.5;
        if (w.end.y === topWall.start.y) w.end.y -= 0.5;
      }
    });
    expect(useEditorStore.getState().scene.rooms).toHaveLength(1);
    expect(useEditorStore.getState().scene.rooms[0].name).toBe('Studio');

    // Undo nudge, undo rename, undo room creation -> back to 0 rooms and 0 walls
    useEditorStore.getState().undo();
    useEditorStore.getState().undo();
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().scene.rooms).toHaveLength(0);
    expect(useEditorStore.getState().scene.walls).toHaveLength(0);

    // Redo room creation -> room reappears
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().scene.rooms).toHaveLength(1);
  });

  it('rejects collinear overlap on translate, rejects self-intersecting room, and validates openings', () => {
    const store = useEditorStore.getState();
    const fid = store.scene.floors[0].id;

    // Self-intersecting bowtie room rejected
    const badRoom = store.dispatch('Bad room', (d) =>
      addRoomPolygonCommand(d, {
        floorId: fid,
        polygon: [
          { x: 12, y: 2 },
          { x: 16, y: 6 },
          { x: 16, y: 2 },
          { x: 12, y: 6 },
        ],
      }),
    );
    expect(badRoom).toBe(false);

    // Translate wall-north onto wall-south (+5m Y) -> collinear overlap rejected
    const overlap = store.dispatch('Overlap wall', (d) =>
      translateWallCommand(d, { wallId: 'wall-north', dx: 0, dy: 5 }),
    );
    expect(overlap).toBe(false);

    // Door wider than wall rejected
    const wideDoor = store.dispatch('Wide door', (d) =>
      addOpeningCommand(d, { wallId: 'wall-north', type: 'door', offset: 3, width: 7 }),
    );
    expect(wideDoor).toBe(false);

    // Valid door added and then resized too wide rejected cleanly
    let doorId = '';
    const okDoor = store.dispatch('Add door', (d) => {
      doorId = addOpeningCommand(d, { wallId: 'wall-north', type: 'door', offset: 3, width: 0.9 });
    });
    expect(okDoor).toBe(true);
    const badResize = store.dispatch('Resize door too wide', (d) => {
      updateOpeningCommand(d, { openingId: doorId, width: 8 });
    });
    expect(badResize).toBe(false);
    expect(useEditorStore.getState().scene.openings.find((o) => o.id === doorId)?.width).toBeCloseTo(0.9, 5);
  });

  it('splits and joins walls, manages floors and stairs, and applies facade vs interior materials', () => {
    const store = useEditorStore.getState();

    // Split wall-north and join back
    let secondId = '';
    expect(
      store.dispatch('Split', (d) => {
        secondId = splitWallCommand(d, { wallId: 'wall-north', t: 0.5 });
      }),
    ).toBe(true);
    expect(useEditorStore.getState().scene.walls).toHaveLength(5);

    expect(
      useEditorStore.getState().dispatch('Join', (d) => {
        joinWallsCommand(d, { wallIdA: 'wall-north', wallIdB: secondId });
      }),
    ).toBe(true);
    expect(useEditorStore.getState().scene.walls).toHaveLength(4);

    // Apply facade brick -> only exterior side (left) changes, interior (right) stays white
    expect(
      useEditorStore.getState().dispatch('Apply facade', (d) => {
        applyFacadeMaterialCommand(d, { materialId: 'mat-facade-brick' });
      }),
    ).toBe(true);
    const northWall = useEditorStore.getState().scene.walls.find((w) => w.id === 'wall-north')!;
    expect(northWall.leftMaterialId).toBe('mat-facade-brick');
    expect(northWall.rightMaterialId).toBe('mat-paint-white');

    // Add upper floor with outer walls copied + place stairs
    let f1Id = '';
    expect(
      useEditorStore.getState().dispatch('Add upper floor', (d) => {
        f1Id = addFloorCommand(d, { copyOuterWalls: true });
      }),
    ).toBe(true);
    expect(useEditorStore.getState().scene.floors).toHaveLength(2);
    expect(useEditorStore.getState().scene.walls.filter((w) => w.floorId === f1Id)).toHaveLength(4);

    const f0Id = useEditorStore.getState().scene.floors[0].id;
    expect(
      useEditorStore.getState().dispatch('Add stair', (d) => {
        addStairCommand(d, { floorId: f0Id, position: { x: 6, y: 6 } });
      }),
    ).toBe(true);
    expect(useEditorStore.getState().scene.stairs).toHaveLength(1);

    // Deleting upper floor cascades stairs cleanly
    expect(
      useEditorStore.getState().dispatch('Delete upper floor', (d) => {
        deleteFloorCommand(d, f1Id);
      }),
    ).toBe(true);
    expect(useEditorStore.getState().scene.floors).toHaveLength(1);
    expect(useEditorStore.getState().scene.stairs).toHaveLength(0);
  });
});
