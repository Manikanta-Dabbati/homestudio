import React from 'react';
import {
  Armchair,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Footprints,
  Grid2x2,
  Minus,
  MousePointer2,
  Ruler,
  Square,
  Trees,
} from 'lucide-react';
import { useEditorStore, type ToolId } from '../editor/store';

interface ToolDef {
  id: ToolId;
  label: string;
  shortcut: string;
  icon: React.ReactNode;
}

const TOOLS: ToolDef[] = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: <MousePointer2 size={17} /> },
  { id: 'wall', label: 'Wall', shortcut: 'W', icon: <Minus size={17} /> },
  { id: 'room', label: 'Room', shortcut: 'R', icon: <Square size={17} /> },
  { id: 'door', label: 'Door', shortcut: 'D', icon: <DoorOpen size={17} /> },
  { id: 'window', label: 'Window', shortcut: 'N', icon: <Grid2x2 size={17} /> },
  { id: 'stairs', label: 'Stairs', shortcut: 'S', icon: <Footprints size={17} /> },
  { id: 'furniture', label: 'Furnish', shortcut: 'U', icon: <Armchair size={17} /> },
  { id: 'landscape', label: 'Site', shortcut: 'L', icon: <Trees size={17} /> },
  { id: 'measure', label: 'Measure', shortcut: 'M', icon: <Ruler size={17} /> },
];

export const LeftToolbar: React.FC = () => {
  const activeTool = useEditorStore((s) => s.tool);
  const collapsed = useEditorStore((s) => s.view.toolbarCollapsed);
  const setTool = useEditorStore((s) => s.setTool);
  const updateView = useEditorStore((s) => s.updateView);

  return (
    <aside className={`hs-toolbar${collapsed ? ' collapsed' : ''}`} aria-label="Drawing tools">
      <button
        type="button"
        className="hs-btn-icon"
        aria-label={collapsed ? 'Expand toolbar' : 'Collapse toolbar'}
        title={collapsed ? 'Expand toolbar' : 'Collapse toolbar'}
        onClick={() => updateView({ toolbarCollapsed: !collapsed })}
      >
        {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
      </button>

      {!collapsed &&
        TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            className="hs-tool-btn"
            aria-pressed={activeTool === t.id}
            aria-label={`${t.label} (${t.shortcut})`}
            title={`${t.label} (${t.shortcut})`}
            data-testid={`tool-${t.id}`}
            onClick={() => setTool(t.id)}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
    </aside>
  );
};
