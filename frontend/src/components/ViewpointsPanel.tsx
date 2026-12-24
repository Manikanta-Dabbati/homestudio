import React, { useEffect, useState } from 'react';
import { Camera, Compass, Pencil, Trash2, X } from 'lucide-react';
import type { Viewport3DHandle } from '../editor-3d/Viewport3D';
import {
  addSavedCameraCommand,
  deleteSavedCameraCommand,
  renameSavedCameraCommand,
} from '../editor/commands/cameras';
import { useEditorStore } from '../editor/store';

interface ViewpointsPanelProps {
  open: boolean;
  onClose: () => void;
  viewportHandleRef?: React.MutableRefObject<Viewport3DHandle | null>;
}

export const ViewpointsPanel: React.FC<ViewpointsPanelProps> = ({ open, onClose, viewportHandleRef }) => {
  const cameras = useEditorStore((s) => s.scene.cameras);
  const dispatch = useEditorStore((s) => s.dispatch);
  const requestCameraJump = useEditorStore((s) => s.requestCameraJump);
  const pushToast = useEditorStore((s) => s.pushToast);

  const [nameInput, setNameInput] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSaveCurrent = (e: React.FormEvent) => {
    e.preventDefault();
    const state = viewportHandleRef?.current?.getCurrentCameraState();
    if (!state) {
      pushToast('warn', 'Switch to Split or 3D view to capture the current 3D camera viewpoint.');
      return;
    }
    const label = nameInput.trim() || `Viewpoint ${cameras.length + 1}`;
    const ok = dispatch('Save camera viewpoint', (draft) => {
      addSavedCameraCommand(draft, {
        name: label,
        position: state.position,
        target: state.target,
        fov: state.fov,
      });
    });
    if (ok) {
      setNameInput('');
      pushToast('info', `Saved viewpoint "${label}".`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Saved 3D viewpoints"
      data-testid="viewpoints-modal"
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
          maxWidth: 480,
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
          <span style={{ fontSize: 'var(--text-md)' }}>Saved 3D Viewpoints ({cameras.length})</span>
          <button type="button" className="hs-btn-icon" aria-label="Close viewpoints" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <form onSubmit={handleSaveCurrent} style={{ display: 'flex', gap: 8 }}>
            <input
              data-testid="viewpoint-name-input"
              className="hs-input"
              placeholder="Name current 3D view (e.g. Street Entry)"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
            />
            <button type="submit" className="hs-btn hs-btn-primary" data-testid="save-viewpoint-btn">
              <Camera size={14} />
              <span>Save</span>
            </button>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {cameras.map((cam) => (
              <div
                key={cam.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface-subtle)',
                  gap: 6,
                }}
              >
                <span style={{ fontWeight: 500, fontSize: 'var(--text-sm)' }}>{cam.name}</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="hs-btn"
                    onClick={() => {
                      requestCameraJump(cam);
                      onClose();
                    }}
                  >
                    <Compass size={13} />
                    <span>Go To</span>
                  </button>
                  <button
                    type="button"
                    className="hs-btn-icon"
                    aria-label={`Rename ${cam.name}`}
                    onClick={() => {
                      const next = window.prompt('Rename viewpoint:', cam.name);
                      if (next && next.trim()) {
                        dispatch('Rename viewpoint', (d) =>
                          renameSavedCameraCommand(d, { cameraId: cam.id, name: next.trim() }),
                        );
                      }
                    }}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className="hs-btn-icon"
                    aria-label={`Delete ${cam.name}`}
                    onClick={() => dispatch('Delete viewpoint', (d) => deleteSavedCameraCommand(d, cam.id))}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
            {cameras.length === 0 && (
              <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                No saved camera viewpoints yet. Orbit to a desired angle in 3D and save it for repeatable comparisons.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
