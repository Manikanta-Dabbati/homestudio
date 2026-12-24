import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { EditorShell } from '../components/EditorShell';
import { ExportModal } from '../components/ExportModal';
import { QuantitiesPanel } from '../components/QuantitiesPanel';
import { TracingPanel } from '../components/TracingPanel';
import { VersionsPanel } from '../components/VersionsPanel';
import { ViewpointsPanel } from '../components/ViewpointsPanel';
import type { Viewport3DHandle } from '../editor-3d/Viewport3D';
import { useEditorStore } from '../editor/store';
import { setActiveAssetRepository } from '../services/assetCache';
import { useAutosave } from '../services/autosave';
import { clearDraftJournal, loadDraftJournal, type DraftJournalEntry } from '../services/draftJournal';
import { useAuth } from './AuthContext';

export const EditorPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { repo } = useAuth();

  const loadScene = useEditorStore((s) => s.loadScene);
  const pushToast = useEditorStore((s) => s.pushToast);

  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pendingRecovery, setPendingRecovery] = useState<DraftJournalEntry | null>(null);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [quantitiesOpen, setQuantitiesOpen] = useState(false);
  const [viewpointsOpen, setViewpointsOpen] = useState(false);
  const [tracingOpen, setTracingOpen] = useState(false);
  const viewportHandleRef = useRef<Viewport3DHandle | null>(null);

  useEffect(() => {
    setActiveAssetRepository(repo);
    return () => setActiveAssetRepository(null);
  }, [repo]);

  const loadProject = useCallback(async () => {
    if (!projectId) return;
    setLoaded(false);
    setLoadError(null);
    try {
      const detail = await repo.getProject(projectId);
      loadScene(detail.scene, {
        id: detail.id,
        revision: detail.revision,
        saveStatus: 'saved',
      });
      const draft = await loadDraftJournal(projectId);
      if (draft) {
        setPendingRecovery(draft);
      } else {
        setPendingRecovery(null);
      }
      setLoaded(true);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Unable to open project.');
    }
  }, [loadScene, projectId, repo]);

  useEffect(() => {
    if (!projectId) return;
    let active = true;
    repo
      .getProject(projectId)
      .then(async (detail) => {
        if (!active) return;
        loadScene(detail.scene, {
          id: detail.id,
          revision: detail.revision,
          saveStatus: 'saved',
        });
        const draft = await loadDraftJournal(projectId);
        if (!active) return;
        setPendingRecovery(draft);
        setLoadError(null);
        setLoaded(true);
      })
      .catch((e) => {
        if (!active) return;
        setLoadError(e instanceof Error ? e.message : 'Unable to open project.');
      });
    return () => {
      active = false;
    };
  }, [loadScene, projectId, repo]);

  const { conflict, clearConflict, saveNow } = useAutosave(
    repo,
    projectId ?? null,
    loaded && pendingRecovery === null,
  );

  const handleRecoverDraft = async () => {
    if (!pendingRecovery || !projectId) return;
    const currentRev = useEditorStore.getState().project.revision;
    loadScene(pendingRecovery.scene, {
      id: projectId,
      revision: currentRev,
      saveStatus: 'idle',
    });
    useEditorStore.setState((s) => ({ project: { ...s.project, dirty: true } }));
    setPendingRecovery(null);
    pushToast('info', 'Recovered unsaved local changes.');
  };

  const handleDiscardDraft = async () => {
    if (!projectId) return;
    await clearDraftJournal(projectId);
    setPendingRecovery(null);
    pushToast('info', 'Discarded unsaved local draft.');
  };

  const handleConflictReload = async () => {
    clearConflict();
    if (projectId) await clearDraftJournal(projectId);
    await loadProject();
  };

  const handleConflictOverwrite = async () => {
    if (!projectId || !conflict) return;
    try {
      await repo.createVersion(projectId, 'Server copy before conflict overwrite');
      useEditorStore.setState((s) => ({
        project: { ...s.project, revision: conflict.currentRevision, dirty: true },
      }));
      clearConflict();
      await saveNow();
      pushToast('info', 'Saved server snapshot and wrote your edits.');
    } catch (e) {
      pushToast('error', e instanceof Error ? e.message : 'Conflict resolution failed.');
    }
  };

  const handleConflictSaveCopy = async () => {
    const currentScene = useEditorStore.getState().scene;
    const created = await repo.createProject(`${currentScene.name} (Recovered Copy)`, currentScene);
    if (projectId) await clearDraftJournal(projectId);
    clearConflict();
    navigate(`/projects/${created.id}`);
  };

  if (loadError) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg-app)' }}>
        <div style={{ background: 'var(--bg-surface)', padding: 24, borderRadius: 10, border: '1px solid var(--border-default)', textAlign: 'center' }}>
          <p style={{ color: 'var(--status-error)' }}>{loadError}</p>
          <button type="button" className="hs-btn hs-btn-primary" onClick={() => navigate('/dashboard')}>
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!loaded || !projectId) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--text-secondary)' }}>
        Opening project…
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Unsaved local recovery banner */}
      {pendingRecovery && (
        <div
          data-testid="recovery-banner"
          role="alert"
          style={{
            background: 'var(--status-warn-soft)',
            color: 'var(--status-warn)',
            borderBottom: '1px solid #f59e0b',
            padding: '8px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            fontSize: 'var(--text-sm)',
            zIndex: 30,
          }}
        >
          <span>
            <strong>Recover unsaved changes:</strong> Local edits from{' '}
            {new Date(pendingRecovery.savedAt).toLocaleTimeString()} were not synced to the server.
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="hs-btn hs-btn-primary"
              data-testid="recover-draft-btn"
              onClick={handleRecoverDraft}
            >
              Recover
            </button>
            <button
              type="button"
              className="hs-btn"
              data-testid="discard-draft-btn"
              onClick={handleDiscardDraft}
            >
              Discard
            </button>
          </div>
        </div>
      )}

      <div style={{ flex: 1, minHeight: 0 }}>
        <EditorShell
          repo={repo}
          projectId={projectId}
          viewportHandleRef={viewportHandleRef}
          onBackToDashboard={() => navigate('/dashboard')}
          onOpenVersions={() => setVersionsOpen(true)}
          onOpenQuantities={() => setQuantitiesOpen(true)}
          onOpenViewpoints={() => setViewpointsOpen(true)}
          onOpenTracing={() => setTracingOpen(true)}
          onOpenExportMenu={() => setExportOpen(true)}
          onRetrySave={() => void saveNow()}
        />
      </div>

      <VersionsPanel
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        repo={repo}
        projectId={projectId}
        onSaveBeforeSnapshot={saveNow}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        repo={repo}
        projectId={projectId}
        viewportHandleRef={viewportHandleRef}
      />

      <QuantitiesPanel open={quantitiesOpen} onClose={() => setQuantitiesOpen(false)} />

      <ViewpointsPanel
        open={viewpointsOpen}
        onClose={() => setViewpointsOpen(false)}
        viewportHandleRef={viewportHandleRef}
      />

      <TracingPanel
        open={tracingOpen}
        onClose={() => setTracingOpen(false)}
        repo={repo}
        projectId={projectId}
      />

      {/* 409 Conflict Resolution Modal */}
      {conflict && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Save conflict"
          data-testid="conflict-modal"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(28,27,24,0.5)',
            zIndex: 70,
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
        >
          <div style={{ background: 'var(--bg-surface)', padding: 22, borderRadius: 10, maxWidth: 460, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>Revision Conflict Detected</h2>
            <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
              A newer version (revision {conflict.currentRevision}) exists on the server. Choose how to proceed without losing work:
            </p>
            <button type="button" className="hs-btn" onClick={handleConflictReload}>
              Reload Server Copy
            </button>
            <button type="button" className="hs-btn hs-btn-primary" onClick={handleConflictOverwrite}>
              Save Server Copy as Version & Overwrite with Mine
            </button>
            <button type="button" className="hs-btn" onClick={handleConflictSaveCopy}>
              Save Mine as a New Project Copy
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
