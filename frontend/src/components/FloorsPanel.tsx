import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { addFloorCommand, deleteFloorCommand, updateFloorCommand } from '../editor/commands/floors';
import { useEditorStore } from '../editor/store';
import { sortFloorsByIndex } from '../scene/coords';
import { NumericLengthInput } from './NumericLengthInput';

export const FloorsPanel: React.FC = () => {
  const scene = useEditorStore((s) => s.scene);
  const activeFloorId = useEditorStore((s) => s.view.activeFloorId);
  const setActiveFloor = useEditorStore((s) => s.setActiveFloor);
  const dispatch = useEditorStore((s) => s.dispatch);

  const [copyOuter, setCopyOuter] = useState(true);

  const floors = sortFloorsByIndex(scene.floors);
  const activeFloor = floors.find((f) => f.id === activeFloorId) ?? floors[0];

  return (
    <div className="hs-section" data-testid="floors-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="hs-section-title">Floors ({floors.length})</div>
        <button
          type="button"
          className="hs-btn"
          data-testid="add-floor-btn"
          onClick={() => {
            let createdId = '';
            const ok = dispatch('Add floor', (draft) => {
              createdId = addFloorCommand(draft, { copyOuterWalls: copyOuter });
            });
            if (ok && createdId) setActiveFloor(createdId);
          }}
        >
          <Plus size={13} />
          <span>Add Floor</span>
        </button>
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
        <input type="checkbox" checked={copyOuter} onChange={(e) => setCopyOuter(e.target.checked)} />
        Copy outer walls from floor below
      </label>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {floors.map((f) => (
          <div
            key={f.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '4px 6px',
              borderRadius: 'var(--radius-sm)',
              background: f.id === activeFloorId ? 'var(--accent-soft)' : 'var(--bg-surface)',
              border: `1px solid ${f.id === activeFloorId ? 'var(--accent)' : 'var(--border-subtle)'}`,
            }}
          >
            <button
              type="button"
              style={{ flex: 1, justifyContent: 'flex-start', fontSize: 'var(--text-sm)', fontWeight: 500 }}
              onClick={() => setActiveFloor(f.id)}
            >
              L{f.index}: {f.name}
            </button>
            {floors.length > 1 && (
              <button
                type="button"
                className="hs-btn-icon"
                aria-label={`Delete ${f.name}`}
                title={`Delete ${f.name}`}
                onClick={() => {
                  let fallbackId = '';
                  const ok = dispatch(`Delete ${f.name}`, (draft) => {
                    fallbackId = deleteFloorCommand(draft, f.id);
                  });
                  if (ok && fallbackId) setActiveFloor(fallbackId);
                }}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        ))}
      </div>

      {activeFloor && (
        <div className="hs-field-row" style={{ marginTop: 4 }}>
          <div className="hs-field">
            <label htmlFor="floor-height-input">Floor Height</label>
            <NumericLengthInput
              id="floor-height-input"
              valueMeters={activeFloor.height}
              units={scene.units}
              onCommit={(h) =>
                dispatch('Change floor height', (draft) => {
                  updateFloorCommand(draft, { floorId: activeFloor.id, height: h });
                })
              }
            />
          </div>
          <div className="hs-field">
            <label htmlFor="floor-slab-input">Slab Thick.</label>
            <NumericLengthInput
              id="floor-slab-input"
              valueMeters={activeFloor.slabThickness}
              units={scene.units}
              onCommit={(st) =>
                dispatch('Change slab thickness', (draft) => {
                  updateFloorCommand(draft, { floorId: activeFloor.id, slabThickness: st });
                })
              }
            />
          </div>
        </div>
      )}
    </div>
  );
};
