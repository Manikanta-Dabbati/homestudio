import React from 'react';
import { useEditorStore } from '../editor/store';
import { sortFloorsByIndex } from '../scene/coords';
import { formatLength } from '../scene/units';

export const StatusBar: React.FC = () => {
  const scene = useEditorStore((s) => s.scene);
  const view = useEditorStore((s) => s.view);
  const setUnits = useEditorStore((s) => s.setUnits);
  const setActiveFloor = useEditorStore((s) => s.setActiveFloor);
  const updateView = useEditorStore((s) => s.updateView);

  const floors = sortFloorsByIndex(scene.floors);
  const zoomPercent = Math.round((view.zoom / 42) * 100);

  return (
    <footer className="hs-statusbar" aria-label="Editor status bar">
      <div className="hs-statusbar-group">
        <span className="hs-status-coords">
          {view.cursorPlan
            ? `X ${formatLength(view.cursorPlan.x, scene.units)}  Y ${formatLength(view.cursorPlan.y, scene.units)}`
            : 'Move cursor over plan'}
        </span>
        <button
          type="button"
          className="hs-status-pill"
          aria-label="Toggle unit system"
          onClick={() => setUnits(scene.units === 'metric' ? 'imperial' : 'metric')}
        >
          {scene.units === 'metric' ? 'Metric (m)' : 'Imperial (ft/in)'}
        </button>
        <span>Zoom {zoomPercent}%</span>
      </div>

      <div className="hs-statusbar-group">
        <label htmlFor="active-floor-select">Floor:</label>
        <select
          id="active-floor-select"
          className="hs-select"
          style={{ height: 22, width: 'auto', fontSize: 'var(--text-xs)' }}
          value={view.activeFloorId}
          onChange={(e) => setActiveFloor(e.target.value)}
        >
          {floors.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="hs-status-pill"
          aria-pressed={view.showGrid}
          onClick={() => updateView({ showGrid: !view.showGrid })}
        >
          Grid
        </button>
        <button
          type="button"
          className="hs-status-pill"
          aria-pressed={view.snapEnabled}
          onClick={() => updateView({ snapEnabled: !view.snapEnabled })}
        >
          Snap
        </button>
      </div>
    </footer>
  );
};
