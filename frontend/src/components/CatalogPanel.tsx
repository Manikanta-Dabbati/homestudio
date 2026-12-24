import React, { useMemo, useRef, useState } from 'react';
import { Plus, Search, Upload, X } from 'lucide-react';
import { searchCatalog, type CatalogCategory } from '../catalog';
import { parseAndCacheCustomGlb } from '../editor-3d/customGlbCache';
import { addObjectCommand } from '../editor/commands/objects';
import { useEditorStore } from '../editor/store';
import { resolveFloorRooms } from '../geometry/rooms';
import type { SiteAreaKind } from '../scene/types';
import { formatLength } from '../scene/units';
import { validateGlbBytes } from '../services/glbValidator';
import type { ProjectRepository } from '../services/ProjectRepository';

const INTERIOR_CATS: Array<{ id: CatalogCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'living', label: 'Living' },
  { id: 'bedroom', label: 'Bedroom' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'bathroom', label: 'Bath' },
  { id: 'dining', label: 'Dining' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'decor', label: 'Decor' },
  { id: 'outdoor', label: 'Outdoor' },
];

const SITE_TOOLS: Array<{ id: SiteAreaKind | 'balcony'; label: string }> = [
  { id: 'lawn', label: 'Lawn' },
  { id: 'driveway', label: 'Driveway' },
  { id: 'path', label: 'Path' },
  { id: 'patio', label: 'Patio' },
  { id: 'garden-bed', label: 'Garden Bed' },
  { id: 'balcony', label: 'Balcony' },
];

export const CatalogPanel: React.FC<{ repo?: ProjectRepository; projectId?: string }> = ({ repo, projectId }) => {
  const tool = useEditorStore((s) => s.tool);
  const scene = useEditorStore((s) => s.scene);
  const view = useEditorStore((s) => s.view);
  const updateView = useEditorStore((s) => s.updateView);
  const setTool = useEditorStore((s) => s.setTool);
  const dispatch = useEditorStore((s) => s.dispatch);
  const setSelection = useEditorStore((s) => s.setSelection);
  const pushToast = useEditorStore((s) => s.pushToast);

  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CatalogCategory | 'all'>('all');
  const [importingGlb, setImportingGlb] = useState(false);

  const isLandscape = tool === 'landscape';
  const effectiveCategory: CatalogCategory | 'all' = isLandscape ? 'outdoor' : category;

  const items = useMemo(() => searchCatalog(query, effectiveCategory), [query, effectiveCategory]);

  if (tool !== 'furniture' && tool !== 'landscape') return null;

  const getSmartPosition = (isOutdoor: boolean) => {
    const resolved = resolveFloorRooms(scene, view.activeFloorId).rooms;
    const targetRoom = resolved[0];
    return isOutdoor
      ? { x: Math.min(scene.plot.width - 2, 2.5), y: Math.min(scene.plot.depth - 2, 2.5) }
      : targetRoom
        ? { x: targetRoom.detected.anchor.x, y: targetRoom.detected.anchor.y }
        : { x: scene.plot.width / 2, y: scene.plot.depth / 2 };
  };

  const placeItemSmart = (catalogId: string, isOutdoor: boolean) => {
    const pos = getSmartPosition(isOutdoor);
    let createdId = '';
    const ok = dispatch('Place furniture', (draft) => {
      createdId = addObjectCommand(draft, {
        floorId: view.activeFloorId,
        catalogId,
        position: pos,
      });
    });
    if (ok && createdId) {
      setSelection([{ type: 'object', id: createdId }]);
    }
  };

  const handleImportGlb = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !repo) return;
    setImportingGlb(true);
    try {
      const bytes = await file.arrayBuffer();
      const check = validateGlbBytes(bytes);
      if (!check.valid) {
        pushToast('error', check.error ?? 'Invalid GLB model.');
        return;
      }
      const asset = await repo.uploadAsset(file, 'GLB', projectId);
      const parsed = await parseAndCacheCustomGlb(asset.id, bytes);
      const pos = getSmartPosition(false);
      let createdId = '';
      const ok = dispatch('Place custom GLB model', (draft) => {
        createdId = addObjectCommand(draft, {
          floorId: view.activeFloorId,
          catalogId: `custom:${asset.id}`,
          name: file.name.replace(/\.glb$/i, ''),
          position: pos,
          size: parsed.naturalSize,
        });
      });
      if (ok && createdId) {
        setSelection([{ type: 'object', id: createdId }]);
        pushToast('info', `Imported custom GLB "${file.name}".`);
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Custom GLB import failed.');
    } finally {
      setImportingGlb(false);
    }
  };

  return (
    <aside
      className="hs-catalog-panel"
      data-testid="catalog-panel"
      aria-label={isLandscape ? 'Exterior and landscape catalog' : 'Furniture catalog'}
    >
      <div className="hs-inspector-header">
        <span>{isLandscape ? 'Exterior & Landscape' : 'Furniture Catalog'}</span>
        <button
          type="button"
          className="hs-btn-icon"
          aria-label="Close catalog"
          onClick={() => setTool('select')}
        >
          <X size={14} />
        </button>
      </div>

      {isLandscape && (
        <div style={{ padding: 10, borderBottom: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="hs-section-title">Draw Site Areas & Structures</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {SITE_TOOLS.map((st) => (
              <button
                key={st.id}
                type="button"
                className="hs-status-pill"
                aria-pressed={view.landscapeMode === st.id}
                onClick={() => updateView({ landscapeMode: st.id })}
              >
                {st.label}
              </button>
            ))}
            <button
              type="button"
              className="hs-status-pill"
              onClick={() => {
                updateView({ wallDrawKind: 'boundary' });
                setTool('wall');
              }}
            >
              Boundary Wall
            </button>
            <button type="button" className="hs-status-pill" onClick={() => setTool('door')}>
              Gate (on Wall)
            </button>
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            {view.landscapeMode === 'object'
              ? 'Click the 2D plan to place the selected outdoor item.'
              : `Drag on the 2D plan to draw a ${view.landscapeMode}.`}
          </div>
        </div>
      )}

      <div style={{ padding: 10, borderBottom: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search size={13} style={{ position: 'absolute', left: 8, color: 'var(--text-muted)' }} />
          <input
            data-testid="catalog-search"
            aria-label="Search catalog"
            className="hs-input"
            style={{ paddingLeft: 26 }}
            placeholder="Search furniture & fixtures…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {!isLandscape && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {INTERIOR_CATS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="hs-status-pill"
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
            {repo && (
              <>
                <input
                  ref={glbInputRef}
                  type="file"
                  accept=".glb,model/gltf-binary"
                  style={{ display: 'none' }}
                  data-testid="custom-glb-input"
                  onChange={handleImportGlb}
                />
                <button
                  type="button"
                  className="hs-btn"
                  disabled={importingGlb}
                  onClick={() => glbInputRef.current?.click()}
                >
                  <Upload size={13} />
                  <span>{importingGlb ? 'Importing GLB…' : 'Import Custom GLB (≤15 MB)'}</span>
                </button>
              </>
            )}
          </>
        )}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((item) => {
          const isSelected =
            view.activeCatalogId === item.id && (!isLandscape || view.landscapeMode === 'object');
          return (
            <div
              key={item.id}
              data-testid={`catalog-item-${item.id}`}
              style={{
                border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--border-subtle)'}`,
                background: isSelected ? 'var(--accent-soft)' : 'var(--bg-surface-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '7px 8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
              }}
            >
              <button
                type="button"
                style={{
                  flex: 1,
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 2,
                  textAlign: 'left',
                }}
                onClick={() => {
                  updateView({
                    activeCatalogId: item.id,
                    ...(isLandscape ? { landscapeMode: 'object' } : {}),
                  });
                }}
              >
                <span style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                  {item.name}
                </span>
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  {formatLength(item.defaultSize.width, scene.units)} × {formatLength(item.defaultSize.depth, scene.units)}
                </span>
              </button>
              <button
                type="button"
                className="hs-btn"
                data-testid={`place-${item.id}`}
                title={`Place ${item.name}`}
                onClick={() => placeItemSmart(item.id, item.flags.outdoor)}
              >
                <Plus size={13} />
                <span>Add</span>
              </button>
            </div>
          );
        })}
        {items.length === 0 && (
          <div style={{ padding: 12, fontSize: 'var(--text-sm)', color: 'var(--text-muted)', textAlign: 'center' }}>
            No matching catalog items.
          </div>
        )}
      </div>
    </aside>
  );
};
