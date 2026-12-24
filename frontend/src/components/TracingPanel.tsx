import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Lock, Ruler, Trash2, Unlock, Upload, X } from 'lucide-react';
import {
  addTracingImageCommand,
  deleteTracingImageCommand,
  updateTracingImageCommand,
} from '../editor/commands/tracing';
import { useEditorStore } from '../editor/store';
import { loadImageAsset } from '../services/assetCache';
import type { ProjectRepository } from '../services/ProjectRepository';

interface TracingPanelProps {
  open: boolean;
  onClose: () => void;
  repo?: ProjectRepository;
  projectId?: string;
}

export const TracingPanel: React.FC<TracingPanelProps> = ({ open, onClose, repo, projectId }) => {
  const scene = useEditorStore((s) => s.scene);
  const view = useEditorStore((s) => s.view);
  const dispatch = useEditorStore((s) => s.dispatch);
  const updateView = useEditorStore((s) => s.updateView);
  const pushToast = useEditorStore((s) => s.pushToast);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const floorTracings = scene.tracingImages.filter((t) => t.floorId === view.activeFloorId);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !repo) return;
    setUploading(true);
    try {
      const asset = await repo.uploadAsset(file, 'IMAGE', projectId);
      const assetRef = `asset:${asset.id}`;
      await loadImageAsset(assetRef);
      dispatch('Import tracing image', (draft) => {
        addTracingImageCommand(draft, {
          floorId: view.activeFloorId,
          assetRef,
          position: { x: 1, y: 1 },
        });
      });
      pushToast('info', `Added tracing image "${asset.filename}".`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to upload tracing image.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tracing reference overlay"
      data-testid="tracing-modal"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(28,27,24,0.45)',
        zIndex: 60,
        display: 'grid',
        placeItems: 'center',
        padding: 16,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 500,
          maxHeight: '85vh',
          background: 'var(--bg-surface)',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--border-default)',
          boxShadow: 'var(--shadow-lg)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div className="hs-inspector-header" style={{ padding: '12px 16px' }}>
          <span style={{ fontSize: 'var(--text-md)' }}>Floor-Plan Tracing Overlay</span>
          <button type="button" className="hs-btn-icon" aria-label="Close tracing panel" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            style={{ display: 'none' }}
            data-testid="tracing-upload-input"
            onChange={handleUpload}
          />
          <button
            type="button"
            className="hs-btn hs-btn-primary"
            disabled={!repo || uploading}
            onClick={() => inputRef.current?.click()}
          >
            <Upload size={14} />
            <span>{uploading ? 'Uploading…' : 'Import Reference Image (PNG/JPG/WebP)'}</span>
          </button>

          {floorTracings.map((t) => (
            <div key={t.id} className="hs-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                  Scale: {(t.metersPerPixel * 1000).toFixed(2)} mm/px
                </span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="hs-btn-icon"
                    title={t.visible ? 'Hide' : 'Show'}
                    aria-label="Toggle visibility"
                    onClick={() =>
                      dispatch('Toggle tracing visibility', (d) =>
                        updateTracingImageCommand(d, { tracingId: t.id, visible: !t.visible }),
                      )
                    }
                  >
                    {t.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                  </button>
                  <button
                    type="button"
                    className="hs-btn-icon"
                    title={t.locked ? 'Unlock' : 'Lock'}
                    aria-label="Toggle lock"
                    onClick={() =>
                      dispatch('Toggle tracing lock', (d) =>
                        updateTracingImageCommand(d, { tracingId: t.id, locked: !t.locked }),
                      )
                    }
                  >
                    {t.locked ? <Lock size={14} /> : <Unlock size={14} />}
                  </button>
                  <button
                    type="button"
                    className="hs-btn-icon"
                    aria-label="Delete tracing image"
                    onClick={() => dispatch('Delete tracing image', (d) => deleteTracingImageCommand(d, t.id))}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <label style={{ fontSize: 'var(--text-xs)' }}>
                Opacity ({Math.round(t.opacity * 100)}%)
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={t.opacity}
                  style={{ width: '100%' }}
                  onChange={(e) =>
                    dispatch('Set tracing opacity', (d) =>
                      updateTracingImageCommand(d, { tracingId: t.id, opacity: Number(e.target.value) }),
                    )
                  }
                />
              </label>

              <div className="hs-field-row">
                <div className="hs-field">
                  <label>Offset X (m)</label>
                  <input
                    type="number"
                    step={0.5}
                    className="hs-input"
                    value={Number(t.position.x.toFixed(2))}
                    onChange={(e) => {
                      const x = Number.parseFloat(e.target.value);
                      if (Number.isFinite(x)) {
                        dispatch('Move tracing image', (d) =>
                          updateTracingImageCommand(d, { tracingId: t.id, position: { x, y: t.position.y } }),
                        );
                      }
                    }}
                  />
                </div>
                <div className="hs-field">
                  <label>Offset Y (m)</label>
                  <input
                    type="number"
                    step={0.5}
                    className="hs-input"
                    value={Number(t.position.y.toFixed(2))}
                    onChange={(e) => {
                      const y = Number.parseFloat(e.target.value);
                      if (Number.isFinite(y)) {
                        dispatch('Move tracing image', (d) =>
                          updateTracingImageCommand(d, { tracingId: t.id, position: { x: t.position.x, y } }),
                        );
                      }
                    }}
                  />
                </div>
              </div>

              <button
                type="button"
                className="hs-btn"
                data-testid={`calibrate-tracing-${t.id}`}
                onClick={() => {
                  updateView({ calibratingTracingId: t.id });
                  onClose();
                  pushToast('info', 'Click two known points on the tracing image in 2D to calibrate scale.');
                }}
              >
                <Ruler size={14} />
                <span>Calibrate Scale (Pick 2 Points)</span>
              </button>
            </div>
          ))}

          {floorTracings.length === 0 && (
            <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
              Upload a blueprint scan or floor-plan photo to trace underneath the active floor, then calibrate it with any known wall measurement.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
