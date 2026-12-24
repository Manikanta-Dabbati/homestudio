import React, { useEffect, useRef } from 'react';
import { CatalogPanel } from './CatalogPanel';
import { Inspector } from './Inspector';
import { LeftToolbar } from './LeftToolbar';
import { StatusBar } from './StatusBar';
import { Toasts } from './Toasts';
import { TopBar } from './TopBar';
import { PlanCanvas } from '../editor-2d/PlanCanvas';
import { Viewport3D, type Viewport3DHandle } from '../editor-3d/Viewport3D';
import { registerEditorShortcuts } from '../editor/shortcuts';
import { useEditorStore } from '../editor/store';
import { downloadTextFile } from '../services/exportSvg';
import { serializeProjectFile } from '../services/projectFile';
import type { ProjectRepository } from '../services/ProjectRepository';
import { registerTestHookProviders } from '../services/testHooks';

export interface EditorShellProps {
  repo?: ProjectRepository;
  projectId?: string;
  onBackToDashboard?: () => void;
  onOpenVersions?: () => void;
  onOpenQuantities?: () => void;
  onOpenViewpoints?: () => void;
  onOpenTracing?: () => void;
  onOpenExportMenu?: () => void;
  onRetrySave?: () => void;
  viewportHandleRef?: React.MutableRefObject<Viewport3DHandle | null>;
}

export const EditorShell: React.FC<EditorShellProps> = ({
  repo,
  projectId,
  onBackToDashboard,
  onOpenVersions,
  onOpenQuantities,
  onOpenViewpoints,
  onOpenTracing,
  onOpenExportMenu,
  onRetrySave,
  viewportHandleRef,
}) => {
  const mode = useEditorStore((s) => s.view.mode);
  const helpDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    registerTestHookProviders({
      getScene: () => useEditorStore.getState().scene,
      getSelection: () => useEditorStore.getState().selection,
      getSaveStatus: () => useEditorStore.getState().project.saveStatus,
    });
  }, []);

  useEffect(() => {
    return registerEditorShortcuts(() => helpDialogRef.current?.showModal());
  }, []);

  const handleQuickProjectExport = () => {
    const scene = useEditorStore.getState().scene;
    const json = serializeProjectFile(scene);
    const slug = scene.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
    downloadTextFile(`${slug}.homestudio.json`, json, 'application/json');
  };

  return (
    <div className="hs-shell">
      <TopBar
        onBackToDashboard={onBackToDashboard}
        onOpenVersions={onOpenVersions}
        onOpenQuantities={onOpenQuantities}
        onOpenViewpoints={onOpenViewpoints}
        onOpenTracing={onOpenTracing}
        onExportProjectFile={handleQuickProjectExport}
        onOpenExportMenu={onOpenExportMenu}
        onRetrySave={onRetrySave}
        onOpenHelp={() => helpDialogRef.current?.showModal()}
      />

      <main className="hs-workspace">
        <LeftToolbar />
        <CatalogPanel repo={repo} projectId={projectId} />

        <section className="hs-canvas-area" aria-label="Design canvas">
          {(mode === '2d' || mode === 'split') && <PlanCanvas />}
          {(mode === '3d' || mode === 'split') && <Viewport3D viewportHandleRef={viewportHandleRef} />}
        </section>

        <Inspector />
      </main>

      <StatusBar />
      <Toasts />

      <dialog ref={helpDialogRef} className="hs-dialog" aria-label="Keyboard shortcuts">
        <div style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>Keyboard Shortcuts</h2>
            <button type="button" className="hs-btn" onClick={() => helpDialogRef.current?.close()}>
              Close
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 'var(--text-sm)' }}>
            <div><strong>V</strong> — Select</div>
            <div><strong>W</strong> — Wall tool</div>
            <div><strong>R</strong> — Room tool</div>
            <div><strong>D / N</strong> — Door / Window</div>
            <div><strong>S / U / L / M</strong> — Stairs / Furnish / Site / Measure</div>
            <div><strong>2 / 3 / F</strong> — 2D / 3D / Fit to view</div>
            <div><strong>G / P</strong> — Toggle grid / First-person walk</div>
            <div><strong>PageUp / PageDown</strong> — Switch floor</div>
            <div><strong>Ctrl+Z / Ctrl+Shift+Z</strong> — Undo / Redo</div>
            <div><strong>Ctrl+C / V / D / A</strong> — Copy / Paste / Duplicate / All</div>
            <div><strong>Arrows / Shift+Arrows</strong> — Nudge ×1 / ×10</div>
            <div><strong>, / .</strong> — Rotate ∓15°</div>
            <div><strong>Shift+G / R / S</strong> — 3D Move / Rotate / Scale gizmo</div>
            <div><strong>Space + Drag</strong> — Pan 2D plan</div>
            <div><strong>Alt / Shift (hold)</strong> — Bypass snap / 45° lock</div>
            <div><strong>Delete / Esc</strong> — Delete / Cancel</div>
          </div>
        </div>
      </dialog>
    </div>
  );
};
