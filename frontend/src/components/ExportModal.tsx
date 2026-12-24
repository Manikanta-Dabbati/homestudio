import React, { useEffect, useState } from 'react';
import { Box, Camera, Download, FileCode2, FileJson, Image as ImageIcon, X } from 'lucide-react';
import { captureViewportPng } from '../editor-3d/capture';
import { downloadBinaryFile, exportHouseRootToGlb } from '../editor-3d/exportGlb';
import type { Viewport3DHandle } from '../editor-3d/Viewport3D';
import { useEditorStore } from '../editor/store';
import { sortFloorsByIndex } from '../scene/coords';
import { renderFloorPlanToPngBlob } from '../services/exportPng';
import { downloadTextFile, renderFloorPlanToSvg } from '../services/exportSvg';
import { serializeProjectFile, type ProjectFileAsset } from '../services/projectFile';
import type { ProjectRepository } from '../services/ProjectRepository';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  repo?: ProjectRepository;
  projectId?: string;
  viewportHandleRef?: React.MutableRefObject<Viewport3DHandle | null>;
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  repo,
  projectId,
  viewportHandleRef,
}) => {
  const scene = useEditorStore((s) => s.scene);
  const view = useEditorStore((s) => s.view);
  const setViewMode = useEditorStore((s) => s.setViewMode);
  const pushToast = useEditorStore((s) => s.pushToast);

  const floors = sortFloorsByIndex(scene.floors);
  const [selectedFloorId, setSelectedFloorId] = useState<string>('');
  const [pngScale, setPngScale] = useState<1 | 2 | 4>(2);
  const [capturePreset, setCapturePreset] = useState<'720p' | '1080p' | '4k' | 'custom'>('1080p');
  const [customW, setCustomW] = useState(1920);
  const [customH, setCustomH] = useState(1080);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const floorId = selectedFloorId && scene.floors.some((f) => f.id === selectedFloorId)
    ? selectedFloorId
    : view.activeFloorId;
  const slug = scene.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'homestudio-project';

  const ensureViewportMounted = async (): Promise<Viewport3DHandle> => {
    if (viewportHandleRef?.current?.getRootGroup()) {
      return viewportHandleRef.current;
    }
    if (view.mode === '2d') {
      setViewMode('split');
    }
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => window.requestAnimationFrame(r));
      if (viewportHandleRef?.current?.getRootGroup()) {
        return viewportHandleRef.current;
      }
    }
    throw new Error('3D viewport could not be initialized for export.');
  };

  const handleExportSvg = () => {
    const svg = renderFloorPlanToSvg(scene, floorId, { widthPx: 1400, heightPx: 1000, showDimensions: true });
    downloadTextFile(`${slug}-floorplan.svg`, svg, 'image/svg+xml;charset=utf-8');
    pushToast('info', 'Exported 2D floor plan as SVG.');
  };

  const handleExportPng = async () => {
    setBusy('png');
    try {
      const w = 1200 * pngScale;
      const h = 900 * pngScale;
      const blob = await renderFloorPlanToPngBlob(scene, floorId, w, h, true);
      downloadBinaryFile(`${slug}-floorplan-${pngScale}x.png`, blob, 'image/png');
      pushToast('info', `Exported 2D floor plan PNG (${w}×${h}).`);
    } catch (e) {
      pushToast('error', e instanceof Error ? e.message : 'PNG export failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleExportGlb = async () => {
    setBusy('glb');
    try {
      const handle = await ensureViewportMounted();
      const root = handle.getRootGroup();
      if (!root) throw new Error('3D house root group not ready.');
      const glbBuffer = await exportHouseRootToGlb(root);
      downloadBinaryFile(`${slug}.glb`, glbBuffer, 'model/gltf-binary');
      pushToast('info', 'Exported 3D scene as GLB with materials.');
    } catch (e) {
      pushToast('error', e instanceof Error ? e.message : 'GLB export failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleCapture3D = async () => {
    setBusy('capture');
    try {
      const handle = await ensureViewportMounted();
      const dims =
        capturePreset === '720p'
          ? [1280, 720]
          : capturePreset === '1080p'
            ? [1920, 1080]
            : capturePreset === '4k'
              ? [3840, 2160]
              : [Math.min(4096, Math.max(320, customW)), Math.min(4096, Math.max(240, customH))];
      const blob = await captureViewportPng(handle, dims[0], dims[1]);
      downloadBinaryFile(`${slug}-3d-${dims[0]}x${dims[1]}.png`, blob, 'image/png');
      pushToast('info', `Captured 3D view (${dims[0]}×${dims[1]}).`);
    } catch (e) {
      pushToast('error', e instanceof Error ? e.message : '3D capture failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleExportProjectFile = async () => {
    setBusy('project');
    try {
      const embeddedAssets: ProjectFileAsset[] = [];
      if (repo && projectId) {
        try {
          const list = await repo.listAssets(projectId);
          for (const a of list) {
            const bytes = await repo.getAssetBytes(a.id);
            embeddedAssets.push({
              id: a.id,
              kind: a.kind,
              filename: a.filename,
              mime: a.contentType,
              dataBase64: arrayBufferToBase64(bytes),
            });
          }
        } catch {
          // Export scene even if asset listing fails
        }
      }
      const json = serializeProjectFile(scene, embeddedAssets);
      downloadTextFile(`${slug}.homestudio.json`, json, 'application/json');
      pushToast('info', 'Exported HomeStudio project file.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export design"
      data-testid="export-modal"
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
          maxWidth: 560,
          maxHeight: '90vh',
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
          <span style={{ fontSize: 'var(--text-md)' }}>Export & Capture</span>
          <button type="button" className="hs-btn-icon" aria-label="Close export modal" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* 2D Floor Plan Export */}
          <div className="hs-section">
            <div className="hs-section-title">2D Floor Plan (SVG & PNG)</div>
            <div className="hs-field-row">
              <div className="hs-field">
                <label htmlFor="exp-floor-select">Floor</label>
                <select
                  id="exp-floor-select"
                  className="hs-select"
                  value={floorId}
                  onChange={(e) => setSelectedFloorId(e.target.value)}
                >
                  {floors.map((f) => (
                    <option key={f.id} value={f.id}>
                      L{f.index}: {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="hs-field">
                <label htmlFor="exp-png-scale">PNG Scale</label>
                <select
                  id="exp-png-scale"
                  className="hs-select"
                  value={pngScale}
                  onChange={(e) => setPngScale(Number(e.target.value) as 1 | 2 | 4)}
                >
                  <option value={1}>1× (1200×900)</option>
                  <option value={2}>2× (2400×1800)</option>
                  <option value={4}>4× (4800×3600)</option>
                </select>
              </div>
            </div>
            <div className="hs-field-row">
              <button type="button" className="hs-btn" data-testid="export-svg-btn" onClick={handleExportSvg}>
                <FileCode2 size={14} />
                <span>Download SVG</span>
              </button>
              <button
                type="button"
                className="hs-btn"
                data-testid="export-png-btn"
                disabled={busy !== null}
                onClick={handleExportPng}
              >
                <ImageIcon size={14} />
                <span>{busy === 'png' ? 'Rendering…' : 'Download PNG'}</span>
              </button>
            </div>
          </div>

          {/* 3D GLB Export */}
          <div className="hs-section">
            <div className="hs-section-title">3D Model (Binary GLB)</div>
            <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
              Exports the complete 3D house geometry (walls, openings, slabs, roofs, stairs, furniture, and landscaping) with embedded PBR materials.
            </p>
            <button
              type="button"
              className="hs-btn hs-btn-primary"
              data-testid="export-glb-btn"
              disabled={busy !== null}
              onClick={handleExportGlb}
            >
              <Box size={14} />
              <span>{busy === 'glb' ? 'Exporting GLB…' : 'Export 3D Scene (.glb)'}</span>
            </button>
          </div>

          {/* 3D Capture */}
          <div className="hs-section">
            <div className="hs-section-title">Capture 3D View</div>
            <div className="hs-field">
              <label htmlFor="exp-cap-preset">Resolution</label>
              <select
                id="exp-cap-preset"
                className="hs-select"
                value={capturePreset}
                onChange={(e) => setCapturePreset(e.target.value as '720p' | '1080p' | '4k' | 'custom')}
              >
                <option value="720p">HD — 1280 × 720</option>
                <option value="1080p">Full HD — 1920 × 1080</option>
                <option value="4k">4K UHD — 3840 × 2160</option>
                <option value="custom">Custom (up to 4096)</option>
              </select>
            </div>
            {capturePreset === 'custom' && (
              <div className="hs-field-row">
                <div className="hs-field">
                  <label htmlFor="exp-cap-w">Width (px)</label>
                  <input
                    id="exp-cap-w"
                    type="number"
                    min={320}
                    max={4096}
                    className="hs-input"
                    value={customW}
                    onChange={(e) => setCustomW(Number(e.target.value))}
                  />
                </div>
                <div className="hs-field">
                  <label htmlFor="exp-cap-h">Height (px)</label>
                  <input
                    id="exp-cap-h"
                    type="number"
                    min={240}
                    max={4096}
                    className="hs-input"
                    value={customH}
                    onChange={(e) => setCustomH(Number(e.target.value))}
                  />
                </div>
              </div>
            )}
            <button
              type="button"
              className="hs-btn"
              data-testid="capture-3d-btn"
              disabled={busy !== null}
              onClick={handleCapture3D}
            >
              <Camera size={14} />
              <span>{busy === 'capture' ? 'Capturing…' : 'Capture 3D PNG'}</span>
            </button>
          </div>

          {/* HomeStudio Project File */}
          <div className="hs-section">
            <div className="hs-section-title">Portable Project File</div>
            <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
              Exports a self-contained <code>.homestudio.json</code> archive that can be re-imported into HomeStudio.
            </p>
            <button
              type="button"
              className="hs-btn"
              data-testid="export-project-file-btn"
              disabled={busy !== null}
              onClick={handleExportProjectFile}
            >
              <FileJson size={14} />
              <Download size={14} />
              <span>{busy === 'project' ? 'Packing…' : 'Export .homestudio.json'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
