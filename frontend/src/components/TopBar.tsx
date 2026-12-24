import React, { useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  Camera,
  Download,
  HelpCircle,
  History,
  Home,
  Image as ImageIcon,
  Redo2,
  RefreshCw,
  Undo2,
} from 'lucide-react';
import { useEditorStore, type ViewMode } from '../editor/store';

export interface TopBarProps {
  onBackToDashboard?: () => void;
  onOpenVersions?: () => void;
  onOpenQuantities?: () => void;
  onOpenViewpoints?: () => void;
  onOpenTracing?: () => void;
  onExportProjectFile?: () => void;
  onOpenExportMenu?: () => void;
  onRetrySave?: () => void;
  onOpenHelp?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onBackToDashboard,
  onOpenVersions,
  onOpenQuantities,
  onOpenViewpoints,
  onOpenTracing,
  onExportProjectFile,
  onOpenExportMenu,
  onRetrySave,
  onOpenHelp,
}) => {
  const projectName = useEditorStore((s) => s.scene.name);
  const saveStatus = useEditorStore((s) => s.project.saveStatus);
  const dirty = useEditorStore((s) => s.project.dirty);
  const canUndo = useEditorStore((s) => s.history.past.length > 0);
  const canRedo = useEditorStore((s) => s.history.future.length > 0);
  const mode = useEditorStore((s) => s.view.mode);
  const setProjectName = useEditorStore((s) => s.setProjectName);
  const setViewMode = useEditorStore((s) => s.setViewMode);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);

  const [nameDraft, setNameDraft] = useState<string | null>(null);

  const statusLabel =
    saveStatus === 'saving'
      ? 'Saving…'
      : saveStatus === 'saved'
        ? dirty
          ? 'Unsaved edits'
          : 'Saved'
        : saveStatus === 'failed'
          ? 'Save failed'
          : saveStatus === 'conflict'
            ? 'Conflict'
            : saveStatus === 'offline'
              ? 'Local mode'
              : 'Ready';

  const commitName = () => {
    if (nameDraft !== null) {
      setProjectName(nameDraft);
      setNameDraft(null);
    }
  };

  return (
    <header className="hs-topbar" aria-label="Editor top bar">
      <div className="hs-topbar-group">
        {onBackToDashboard ? (
          <button
            type="button"
            className="hs-brand"
            data-testid="back-dashboard-btn"
            title="Back to Projects Dashboard"
            onClick={onBackToDashboard}
          >
            <ArrowLeft size={15} />
            <Home size={16} aria-hidden="true" />
            <span>HomeStudio</span>
          </button>
        ) : (
          <span className="hs-brand">
            <Home size={16} aria-hidden="true" />
            <span>HomeStudio</span>
          </span>
        )}
        <input
          className="hs-project-name"
          aria-label="Project name"
          data-testid="editor-project-name"
          value={nameDraft ?? projectName}
          onFocus={() => setNameDraft(projectName)}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitName();
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              setNameDraft(null);
              e.currentTarget.blur();
            }
          }}
        />
        <span className="hs-save-chip" data-status={saveStatus} data-testid="save-status">
          {statusLabel}
        </span>
        {saveStatus === 'failed' && onRetrySave && (
          <button
            type="button"
            className="hs-btn"
            data-testid="retry-save-btn"
            onClick={onRetrySave}
          >
            <RefreshCw size={12} />
            <span>Retry</span>
          </button>
        )}
      </div>

      <div className="hs-topbar-group">
        <button
          type="button"
          className="hs-btn-icon"
          aria-label="Undo (Ctrl+Z)"
          title="Undo (Ctrl+Z)"
          disabled={!canUndo}
          onClick={undo}
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          className="hs-btn-icon"
          aria-label="Redo (Ctrl+Shift+Z)"
          title="Redo (Ctrl+Shift+Z)"
          disabled={!canRedo}
          onClick={redo}
        >
          <Redo2 size={16} />
        </button>

        <div className="hs-segmented" role="group" aria-label="Viewport mode">
          {(['2d', 'split', '3d'] as ViewMode[]).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              data-testid={`mode-${m}`}
              onClick={() => setViewMode(m)}
            >
              {m === '2d' ? '2D' : m === 'split' ? 'Split' : '3D'}
            </button>
          ))}
        </div>
      </div>

      <div className="hs-topbar-group">
        {onOpenTracing && (
          <button
            type="button"
            className="hs-btn"
            data-testid="open-tracing-btn"
            title="Floor-plan tracing reference overlay"
            onClick={onOpenTracing}
          >
            <ImageIcon size={14} />
            <span className="hs-btn-label-desktop">Trace</span>
          </button>
        )}
        {onOpenViewpoints && (
          <button
            type="button"
            className="hs-btn"
            data-testid="open-viewpoints-btn"
            title="Saved 3D camera viewpoints"
            onClick={onOpenViewpoints}
          >
            <Camera size={14} />
            <span className="hs-btn-label-desktop">Views</span>
          </button>
        )}
        {onOpenQuantities && (
          <button
            type="button"
            className="hs-btn"
            data-testid="open-quantities-btn"
            title="Areas, material quantities, and local cost estimate"
            onClick={onOpenQuantities}
          >
            <Calculator size={14} />
            <span className="hs-btn-label-desktop">Quantities</span>
          </button>
        )}
        <button
          type="button"
          className="hs-btn"
          data-testid="open-versions-btn"
          disabled={!onOpenVersions}
          onClick={onOpenVersions}
        >
          <History size={14} />
          <span className="hs-btn-label-desktop">Versions</span>
        </button>
        <button
          type="button"
          className="hs-btn"
          data-testid="open-export-btn"
          onClick={onOpenExportMenu ?? onExportProjectFile}
        >
          <Download size={14} />
          <span className="hs-btn-label-desktop">Export</span>
        </button>
        <button
          type="button"
          className="hs-btn-icon"
          aria-label="Keyboard shortcuts (?)"
          title="Keyboard shortcuts (?)"
          onClick={onOpenHelp}
        >
          <HelpCircle size={16} />
        </button>
      </div>
    </header>
  );
};
