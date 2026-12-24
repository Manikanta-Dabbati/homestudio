import React, { useCallback, useEffect, useState } from 'react';
import { Copy, GitCompare, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useEditorStore } from '../editor/store';
import { diffScenes, type SceneDiffSummary } from '../scene/diff';
import type { Scene } from '../scene/types';
import { formatArea } from '../scene/units';
import { renderFloorPlanToSvg } from '../services/exportSvg';
import type { ProjectRepository, VersionSummary } from '../services/ProjectRepository';

interface VersionsPanelProps {
  open: boolean;
  onClose: () => void;
  repo: ProjectRepository;
  projectId: string;
  onSaveBeforeSnapshot: () => Promise<void>;
}

export const VersionsPanel: React.FC<VersionsPanelProps> = ({
  open,
  onClose,
  repo,
  projectId,
  onSaveBeforeSnapshot,
}) => {
  const navigate = useNavigate();
  const currentScene = useEditorStore((s) => s.scene);
  const loadScene = useEditorStore((s) => s.loadScene);
  const pushToast = useEditorStore((s) => s.pushToast);

  const [versions, setVersions] = useState<VersionSummary[]>([]);
  const [nameInput, setNameInput] = useState('');
  const [busy, setBusy] = useState(false);

  // Compare state
  const [compareLeft, setCompareLeft] = useState<string>('');
  const [compareRight, setCompareRight] = useState<string>('current');
  const [compareData, setCompareData] = useState<{
    leftSvg: string;
    rightSvg: string;
    diff: SceneDiffSummary;
  } | null>(null);

  const loadList = useCallback(async () => {
    try {
      const list = await repo.listVersions(projectId);
      setVersions(list);
      if (list.length > 0) {
        setCompareLeft((prev) => prev || list[0].id);
      }
    } catch (e) {
      pushToast('error', e instanceof Error ? e.message : 'Failed to load versions.');
    }
  }, [projectId, pushToast, repo]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    repo
      .listVersions(projectId)
      .then((list) => {
        if (!active) return;
        setVersions(list);
        if (list.length > 0) {
          setCompareLeft((prev) => prev || list[0].id);
        }
      })
      .catch((e) => {
        if (!active) return;
        pushToast('error', e instanceof Error ? e.message : 'Failed to load versions.');
      });
    return () => {
      active = false;
    };
  }, [open, projectId, pushToast, repo]);

  if (!open) return null;

  const handleSaveVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = nameInput.trim() || `Version ${versions.length + 1}`;
    setBusy(true);
    try {
      await onSaveBeforeSnapshot();
      await repo.createVersion(projectId, label);
      setNameInput('');
      pushToast('info', `Saved version "${label}".`);
      await loadList();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to save version.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (v: VersionSummary) => {
    setBusy(true);
    try {
      await onSaveBeforeSnapshot();
      const restored = await repo.restoreVersion(projectId, v.id);
      loadScene(restored.scene, { id: restored.id, revision: restored.revision, saveStatus: 'saved' });
      pushToast('info', `Restored "${v.name}" (current state backed up automatically).`);
      await loadList();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async (v: VersionSummary) => {
    setBusy(true);
    try {
      const created = await repo.duplicateVersion(projectId, v.id);
      pushToast('info', `Created alternative project "${created.name}".`);
      onClose();
      navigate(`/projects/${created.id}`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Duplicate failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (v: VersionSummary) => {
    await repo.deleteVersion(projectId, v.id);
    await loadList();
  };

  const runCompare = async () => {
    if (!compareLeft) return;
    setBusy(true);
    try {
      const leftScene: Scene =
        compareLeft === 'current'
          ? currentScene
          : (await repo.getVersion(projectId, compareLeft)).scene;
      const rightScene: Scene =
        compareRight === 'current'
          ? currentScene
          : (await repo.getVersion(projectId, compareRight)).scene;

      const leftFloor = leftScene.floors[0]?.id ?? '';
      const rightFloor = rightScene.floors[0]?.id ?? '';
      const leftSvg = renderFloorPlanToSvg(leftScene, leftFloor, { widthPx: 360, heightPx: 240, showDimensions: false });
      const rightSvg = renderFloorPlanToSvg(rightScene, rightFloor, { widthPx: 360, heightPx: 240, showDimensions: false });
      const diff = diffScenes(leftScene, rightScene);
      setCompareData({ leftSvg, rightSvg, diff });
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Comparison failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Design versions"
      data-testid="versions-modal"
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
          maxWidth: 820,
          maxHeight: '88vh',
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
          <span style={{ fontSize: 'var(--text-md)' }}>Design Versions & Comparison</span>
          <button type="button" className="hs-btn-icon" aria-label="Close versions" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={handleSaveVersion} style={{ display: 'flex', gap: 8 }}>
            <input
              data-testid="version-name-input"
              className="hs-input"
              placeholder="Name this milestone (e.g., Option A — Open Kitchen)"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
            />
            <button type="submit" className="hs-btn hs-btn-primary" data-testid="save-version-btn" disabled={busy}>
              <Save size={14} />
              <span>Save Version</span>
            </button>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {versions.map((v) => (
              <div
                key={v.id}
                data-testid={`version-row-${v.id}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface-subtle)',
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{v.name}</div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    Rev {v.sourceRevision} · {new Date(v.createdAt).toLocaleString()}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="hs-btn"
                    data-testid={`restore-version-${v.id}`}
                    disabled={busy}
                    onClick={() => handleRestore(v)}
                  >
                    <RotateCcw size={13} />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    className="hs-btn"
                    title="Duplicate as new project"
                    disabled={busy}
                    onClick={() => handleDuplicate(v)}
                  >
                    <Copy size={13} />
                    <span>Branch</span>
                  </button>
                  <button
                    type="button"
                    className="hs-btn-icon"
                    aria-label={`Delete version ${v.name}`}
                    onClick={() => handleDelete(v)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
            {versions.length === 0 && (
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                No saved versions yet. Save a named version above to create restore points or compare alternatives.
              </div>
            )}
          </div>

          {versions.length > 0 && (
            <div className="hs-section">
              <div className="hs-section-title">Compare Versions</div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <select className="hs-select" style={{ flex: 1 }} value={compareLeft} onChange={(e) => setCompareLeft(e.target.value)}>
                  {versions.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                  <option value="current">Current Working Design</option>
                </select>
                <span>vs</span>
                <select className="hs-select" style={{ flex: 1 }} value={compareRight} onChange={(e) => setCompareRight(e.target.value)}>
                  <option value="current">Current Working Design</option>
                  {versions.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
                <button type="button" className="hs-btn" data-testid="compare-versions-btn" onClick={runCompare} disabled={busy}>
                  <GitCompare size={14} />
                  <span>Compare</span>
                </button>
              </div>

              {compareData && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <img
                      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(compareData.leftSvg)}`}
                      alt="Left version floor plan"
                      style={{ width: '100%', border: '1px solid var(--border-default)', borderRadius: 6 }}
                    />
                    <img
                      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(compareData.rightSvg)}`}
                      alt="Right version floor plan"
                      style={{ width: '100%', border: '1px solid var(--border-default)', borderRadius: 6 }}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, fontSize: 'var(--text-xs)' }}>
                    <div>Walls: +{compareData.diff.walls.added} / -{compareData.diff.walls.removed} / ~{compareData.diff.walls.changed}</div>
                    <div>Openings: +{compareData.diff.openings.added} / -{compareData.diff.openings.removed}</div>
                    <div>Objects: +{compareData.diff.objects.added} / -{compareData.diff.objects.removed}</div>
                    <div>
                      Area Δ: {compareData.diff.netAreaDelta >= 0 ? '+' : ''}
                      {formatArea(compareData.diff.netAreaDelta, currentScene.units)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
