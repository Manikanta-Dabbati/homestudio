import React from 'react';
import { editTargetMaterialCommand, type MaterialTarget } from '../editor/commands/materials';
import { useEditorStore } from '../editor/store';
import type { MaterialPattern } from '../scene/types';

interface MaterialEditorProps {
  label: string;
  materialId: string;
  target: MaterialTarget;
  onSelectPreset: (matId: string) => void;
}

const PATTERNS: MaterialPattern[] = [
  'none',
  'wood',
  'plank',
  'tile',
  'brick',
  'stone',
  'concrete',
  'fabric',
  'grass',
  'gravel',
  'roof-tile',
];

export const MaterialEditor: React.FC<MaterialEditorProps> = ({ label, materialId, target, onSelectPreset }) => {
  const materials = useEditorStore((s) => s.scene.materials);
  const dispatch = useEditorStore((s) => s.dispatch);
  const mat = materials[materialId];

  if (!mat) return null;

  const updateProp = (patch: Parameters<typeof editTargetMaterialCommand>[2]) => {
    dispatch(`Edit ${label} material`, (draft) => {
      editTargetMaterialCommand(draft, target, patch);
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 4, borderTop: '1px solid var(--border-subtle)' }}>
      <div className="hs-field">
        <label>{label}</label>
        <select
          className="hs-select"
          value={materialId}
          aria-label={label}
          onChange={(e) => onSelectPreset(e.target.value)}
        >
          {Object.values(materials).map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>

      <div className="hs-field-row">
        <div className="hs-field">
          <label>Color</label>
          <input
            type="color"
            value={mat.color}
            aria-label={`${label} color`}
            style={{ width: '100%', height: 26, border: '1px solid var(--border-default)', borderRadius: 4, padding: 1 }}
            onChange={(e) => updateProp({ color: e.target.value })}
          />
        </div>
        <div className="hs-field">
          <label>Pattern</label>
          <select
            className="hs-select"
            value={mat.pattern}
            aria-label={`${label} pattern`}
            onChange={(e) => updateProp({ pattern: e.target.value as MaterialPattern })}
          >
            {PATTERNS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="hs-field-row">
        <label style={{ fontSize: 'var(--text-xs)' }}>
          Rough ({mat.roughness.toFixed(2)})
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={mat.roughness}
            style={{ width: '100%' }}
            onChange={(e) => updateProp({ roughness: Number(e.target.value) })}
          />
        </label>
        <label style={{ fontSize: 'var(--text-xs)' }}>
          Metal ({mat.metalness.toFixed(2)})
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={mat.metalness}
            style={{ width: '100%' }}
            onChange={(e) => updateProp({ metalness: Number(e.target.value) })}
          />
        </label>
      </div>

      <div className="hs-field-row">
        <label style={{ fontSize: 'var(--text-xs)' }}>
          Scale ({mat.textureScale.toFixed(1)}×)
          <input
            type="range"
            min={0.2}
            max={6}
            step={0.1}
            value={mat.textureScale}
            style={{ width: '100%' }}
            onChange={(e) => updateProp({ textureScale: Number(e.target.value) })}
          />
        </label>
        <label style={{ fontSize: 'var(--text-xs)' }}>
          Rot ({Math.round(mat.textureRotationDeg)}°)
          <input
            type="range"
            min={0}
            max={360}
            step={15}
            value={mat.textureRotationDeg}
            style={{ width: '100%' }}
            onChange={(e) => updateProp({ textureRotationDeg: Number(e.target.value) })}
          />
        </label>
      </div>
    </div>
  );
};
