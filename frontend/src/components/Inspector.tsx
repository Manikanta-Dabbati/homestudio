import React, { useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Copy, Merge, Scissors, Trash2 } from 'lucide-react';
import { getCatalogItem } from '../catalog';
import { updateObjectCommand } from '../editor/commands/objects';
import { updateOpeningCommand } from '../editor/commands/openings';
import { updateRoofCommand } from '../editor/commands/roofs';
import {
  applyFacadeMaterialCommand,
  applyRoomMaterialCommand,
  setRoomPropsCommand,
} from '../editor/commands/rooms';
import { updatePlotCommand, updateSiteAreaCommand } from '../editor/commands/site';
import { updateSlabCommand } from '../editor/commands/slabs';
import { updateStairCommand } from '../editor/commands/stairs';
import {
  joinWallsCommand,
  setWallPropsCommand,
  splitWallCommand,
  translateWallCommand,
} from '../editor/commands/walls';
import { useEditorStore } from '../editor/store';
import { analyzeFloorObjectCollisions } from '../geometry/collisions';
import { resolveFloorRooms } from '../geometry/rooms';
import { computeStairMetrics } from '../geometry/stairs';
import { wallLength } from '../scene/coords';
import type { RidgeAxis, RoofType, SiteAreaKind, StreetSide } from '../scene/types';
import { formatArea, formatLength } from '../scene/units';
import { FloorsPanel } from './FloorsPanel';
import { MaterialEditor } from './MaterialEditor';
import { NumericLengthInput } from './NumericLengthInput';

export const Inspector: React.FC = () => {
  const scene = useEditorStore((s) => s.scene);
  const selection = useEditorStore((s) => s.selection);
  const view = useEditorStore((s) => s.view);
  const updateView = useEditorStore((s) => s.updateView);
  const dispatch = useEditorStore((s) => s.dispatch);
  const setSelection = useEditorStore((s) => s.setSelection);
  const deleteSelection = useEditorStore((s) => s.deleteSelection);
  const duplicateSelection = useEditorStore((s) => s.duplicateSelection);

  const [roomNameDraft, setRoomNameDraft] = useState<string | null>(null);
  const [facadeMatId, setFacadeMatId] = useState('mat-facade-brick');
  const [roomWallMatId, setRoomWallMatId] = useState('mat-paint-sage');

  if (view.inspectorCollapsed) {
    return (
      <aside className="hs-inspector collapsed" aria-label="Properties inspector">
        <button
          type="button"
          className="hs-btn-icon"
          aria-label="Expand inspector"
          title="Expand inspector"
          onClick={() => updateView({ inspectorCollapsed: false })}
        >
          <ChevronLeft size={14} />
        </button>
      </aside>
    );
  }

  const single = selection.length === 1 ? selection[0] : null;
  const selectedWall = single?.type === 'wall' ? scene.walls.find((w) => w.id === single.id) ?? null : null;
  const selectedOpening = single?.type === 'opening' ? scene.openings.find((o) => o.id === single.id) ?? null : null;
  const selectedRoom = single?.type === 'room' ? scene.rooms.find((r) => r.id === single.id) ?? null : null;
  const selectedStair = single?.type === 'stair' ? scene.stairs.find((s) => s.id === single.id) ?? null : null;
  const selectedRoof = single?.type === 'roof' ? scene.roofs.find((r) => r.id === single.id) ?? null : null;
  const selectedObject = single?.type === 'object' ? scene.objects.find((o) => o.id === single.id) ?? null : null;
  const selectedSiteArea = single?.type === 'siteArea' ? scene.siteAreas.find((s) => s.id === single.id) ?? null : null;
  const selectedSlab = single?.type === 'slab' ? scene.slabs.find((s) => s.id === single.id) ?? null : null;

  const selectedWallIds = selection.filter((s) => s.type === 'wall').map((s) => s.id);
  const materialList = Object.values(scene.materials);

  const headerTitle = selectedWall
    ? single?.side
      ? `Wall (${single.side} side)`
      : 'Wall Properties'
    : selectedOpening
      ? `${selectedOpening.type[0].toUpperCase()}${selectedOpening.type.slice(1)} Properties`
      : selectedRoom
        ? 'Room Properties'
        : selectedStair
          ? 'Stair Properties'
          : selectedRoof
            ? 'Roof Properties'
            : selectedObject
              ? selectedObject.name
              : selectedSiteArea
                ? 'Landscape Area'
                : selectedSlab
                  ? `${selectedSlab.kind[0].toUpperCase()}${selectedSlab.kind.slice(1)} Slab`
                  : selection.length > 1
                    ? `${selection.length} Items Selected`
                    : 'Project, Floors & Site';

  return (
    <aside className="hs-inspector" aria-label="Properties inspector" data-testid="inspector">
      <div className="hs-inspector-header">
        <span>{headerTitle}</span>
        <button
          type="button"
          className="hs-btn-icon"
          aria-label="Collapse inspector"
          title="Collapse inspector"
          onClick={() => updateView({ inspectorCollapsed: true })}
        >
          <ChevronRight size={14} />
        </button>
      </div>

      <div className="hs-inspector-body">
        {/* Single Wall Inspector */}
        {selectedWall && (() => {
          const floor = scene.floors.find((f) => f.id === selectedWall.floorId);
          const wallLen = wallLength(selectedWall.start, selectedWall.end);
          const wallH = selectedWall.height ?? floor?.height ?? 3;
          return (
            <>
              <div className="hs-section">
                <div className="hs-section-title">Dimensions ({scene.units})</div>
                <div className="hs-field">
                  <label htmlFor="wall-length-input">Length</label>
                  <NumericLengthInput
                    id="wall-length-input"
                    testId="wall-length-input"
                    valueMeters={wallLen}
                    units={scene.units}
                    onCommit={(m) =>
                      dispatch('Resize wall', (draft) => {
                        setWallPropsCommand(draft, { wallId: selectedWall.id, length: m });
                      })
                    }
                  />
                </div>
                <div className="hs-field-row">
                  <div className="hs-field">
                    <label htmlFor="wall-thickness-input">Thickness</label>
                    <NumericLengthInput
                      id="wall-thickness-input"
                      valueMeters={selectedWall.thickness}
                      units={scene.units}
                      onCommit={(m) =>
                        dispatch('Set wall thickness', (draft) => {
                          setWallPropsCommand(draft, { wallId: selectedWall.id, thickness: m });
                        })
                      }
                    />
                  </div>
                  <div className="hs-field">
                    <label htmlFor="wall-height-input">Height</label>
                    <NumericLengthInput
                      id="wall-height-input"
                      valueMeters={wallH}
                      units={scene.units}
                      onCommit={(m) =>
                        dispatch('Set wall height', (draft) => {
                          setWallPropsCommand(draft, { wallId: selectedWall.id, height: m });
                        })
                      }
                    />
                  </div>
                </div>
                <div className="hs-field-row">
                  <button
                    type="button"
                    className="hs-btn"
                    data-testid="split-wall-btn"
                    onClick={() => {
                      dispatch('Split wall', (draft) => {
                        splitWallCommand(draft, { wallId: selectedWall.id, t: 0.5 });
                      });
                    }}
                  >
                    <Scissors size={13} />
                    <span>Split Wall</span>
                  </button>
                  <button
                    type="button"
                    className="hs-btn"
                    data-testid="nudge-wall-south"
                    onClick={() =>
                      dispatch('Move wall', (draft) => {
                        translateWallCommand(draft, { wallId: selectedWall.id, dx: 0, dy: 1 });
                      })
                    }
                  >
                    Move +1m Y
                  </button>
                </div>
              </div>

              <div className="hs-section">
                <div className="hs-section-title">Wall Finishes</div>
                <MaterialEditor
                  label="Left Side Finish"
                  materialId={selectedWall.leftMaterialId}
                  target={{ kind: 'wall', wallId: selectedWall.id, side: 'left' }}
                  onSelectPreset={(matId) =>
                    dispatch('Change left wall material', (draft) => {
                      setWallPropsCommand(draft, { wallId: selectedWall.id, leftMaterialId: matId });
                    })
                  }
                />
                <MaterialEditor
                  label="Right Side Finish"
                  materialId={selectedWall.rightMaterialId}
                  target={{ kind: 'wall', wallId: selectedWall.id, side: 'right' }}
                  onSelectPreset={(matId) =>
                    dispatch('Change right wall material', (draft) => {
                      setWallPropsCommand(draft, { wallId: selectedWall.id, rightMaterialId: matId });
                    })
                  }
                />
              </div>

              <button type="button" className="hs-btn hs-btn-danger" onClick={deleteSelection}>
                <Trash2 size={14} />
                <span>Delete Wall</span>
              </button>
            </>
          );
        })()}

        {/* Single Object / Furniture Inspector */}
        {selectedObject && (() => {
          const item = getCatalogItem(selectedObject.catalogId);
          const status = analyzeFloorObjectCollisions(scene, selectedObject.floorId).get(selectedObject.id);
          const slotEntries = item
            ? item.slots.map((s) => ({
                slot: s.name,
                label: s.label,
                matId: selectedObject.materialSlots[s.name] ?? s.defaultMaterialId,
              }))
            : Object.entries(selectedObject.materialSlots).map(([slot, matId]) => ({
                slot,
                label: slot,
                matId,
              }));

          return (
            <>
              {status && status.warnings.length > 0 && (
                <div
                  data-testid="object-warnings"
                  style={{
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--status-warn-soft)',
                    color: 'var(--status-warn)',
                    fontSize: 'var(--text-xs)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  {status.warnings.map((w, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 500 }}>
                      <AlertTriangle size={13} />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="hs-section">
                <div className="hs-section-title">Size & Placement ({scene.units})</div>
                <div className="hs-field-row">
                  <div className="hs-field">
                    <label htmlFor="obj-width-input">Width</label>
                    <NumericLengthInput
                      id="obj-width-input"
                      testId="obj-width-input"
                      valueMeters={selectedObject.size.width}
                      units={scene.units}
                      onCommit={(width) =>
                        dispatch('Resize object width', (d) =>
                          updateObjectCommand(d, { objectId: selectedObject.id, size: { width } }),
                        )
                      }
                    />
                  </div>
                  <div className="hs-field">
                    <label htmlFor="obj-depth-input">Depth</label>
                    <NumericLengthInput
                      id="obj-depth-input"
                      testId="obj-depth-input"
                      valueMeters={selectedObject.size.depth}
                      units={scene.units}
                      onCommit={(depth) =>
                        dispatch('Resize object depth', (d) =>
                          updateObjectCommand(d, { objectId: selectedObject.id, size: { depth } }),
                        )
                      }
                    />
                  </div>
                </div>
                <div className="hs-field-row">
                  <div className="hs-field">
                    <label htmlFor="obj-height-input">Height</label>
                    <NumericLengthInput
                      id="obj-height-input"
                      valueMeters={selectedObject.size.height}
                      units={scene.units}
                      onCommit={(height) =>
                        dispatch('Resize object height', (d) =>
                          updateObjectCommand(d, { objectId: selectedObject.id, size: { height } }),
                        )
                      }
                    />
                  </div>
                  <div className="hs-field">
                    <label htmlFor="obj-elev-input">Floor Clear.</label>
                    <NumericLengthInput
                      id="obj-elev-input"
                      valueMeters={selectedObject.elevation}
                      units={scene.units}
                      onCommit={(elevation) =>
                        dispatch('Set object elevation', (d) =>
                          updateObjectCommand(d, { objectId: selectedObject.id, elevation }),
                        )
                      }
                    />
                  </div>
                </div>
                <div className="hs-field">
                  <label htmlFor="obj-rot-input">Rotation (deg)</label>
                  <input
                    id="obj-rot-input"
                    data-testid="obj-rot-input"
                    type="number"
                    className="hs-input"
                    value={Math.round(selectedObject.rotationDeg)}
                    onChange={(e) => {
                      const val = Number.parseFloat(e.target.value);
                      if (Number.isFinite(val)) {
                        dispatch('Rotate object', (d) =>
                          updateObjectCommand(d, { objectId: selectedObject.id, rotationDeg: val }),
                        );
                      }
                    }}
                  />
                </div>
                {status && (
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                    Clearance to nearest wall/object: <strong>{formatLength(status.nearestClearance, scene.units)}</strong>
                  </div>
                )}
              </div>

              {slotEntries.length > 0 && (
                <div className="hs-section">
                  <div className="hs-section-title">Materials</div>
                  {slotEntries.map((s) => (
                    <MaterialEditor
                      key={s.slot}
                      label={s.label}
                      materialId={s.matId}
                      target={{ kind: 'object', objectId: selectedObject.id, slot: s.slot }}
                      onSelectPreset={(materialId) =>
                        dispatch('Change object material', (d) =>
                          updateObjectCommand(d, {
                            objectId: selectedObject.id,
                            materialSlot: { slot: s.slot, materialId },
                          }),
                        )
                      }
                    />
                  ))}
                </div>
              )}

              <div className="hs-field-row">
                <button type="button" className="hs-btn" onClick={duplicateSelection}>
                  <Copy size={14} />
                  <span>Duplicate</span>
                </button>
                <button type="button" className="hs-btn hs-btn-danger" onClick={deleteSelection}>
                  <Trash2 size={14} />
                  <span>Delete</span>
                </button>
              </div>
            </>
          );
        })()}

        {/* Single Site Area Inspector */}
        {selectedSiteArea && (
          <>
            <div className="hs-section">
              <div className="hs-section-title">Site Area</div>
              <div className="hs-field">
                <label htmlFor="site-kind-select">Surface Kind</label>
                <select
                  id="site-kind-select"
                  className="hs-select"
                  value={selectedSiteArea.kind}
                  onChange={(e) =>
                    dispatch('Change site area kind', (d) =>
                      updateSiteAreaCommand(d, {
                        siteAreaId: selectedSiteArea.id,
                        kind: e.target.value as SiteAreaKind,
                      }),
                    )
                  }
                >
                  <option value="lawn">Lawn</option>
                  <option value="driveway">Driveway</option>
                  <option value="path">Path</option>
                  <option value="patio">Patio</option>
                  <option value="garden-bed">Garden Bed</option>
                </select>
              </div>
              <MaterialEditor
                label="Surface Material"
                materialId={selectedSiteArea.materialId}
                target={{ kind: 'siteArea', siteAreaId: selectedSiteArea.id }}
                onSelectPreset={(materialId) =>
                  dispatch('Change site material', (d) =>
                    updateSiteAreaCommand(d, { siteAreaId: selectedSiteArea.id, materialId }),
                  )
                }
              />
            </div>
            <button type="button" className="hs-btn hs-btn-danger" onClick={deleteSelection}>
              <Trash2 size={14} />
              <span>Delete Site Area</span>
            </button>
          </>
        )}

        {/* Single Slab / Balcony Inspector */}
        {selectedSlab && (
          <>
            <div className="hs-section">
              <div className="hs-section-title">{selectedSlab.kind} Slab</div>
              <div className="hs-field">
                <label htmlFor="slab-thick-input">Thickness</label>
                <NumericLengthInput
                  id="slab-thick-input"
                  valueMeters={selectedSlab.thickness}
                  units={scene.units}
                  onCommit={(thickness) =>
                    dispatch('Set slab thickness', (d) => updateSlabCommand(d, { slabId: selectedSlab.id, thickness }))
                  }
                />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--text-xs)' }}>
                <input
                  type="checkbox"
                  checked={selectedSlab.railing !== null}
                  onChange={(e) =>
                    dispatch('Toggle railing', (d) =>
                      updateSlabCommand(d, {
                        slabId: selectedSlab.id,
                        railing: e.target.checked ? { height: 1.05, materialId: 'mat-metal-black' } : null,
                      }),
                    )
                  }
                />
                Include safety railing
              </label>
              <MaterialEditor
                label="Deck Material"
                materialId={selectedSlab.materialId}
                target={{ kind: 'slab', slabId: selectedSlab.id }}
                onSelectPreset={(materialId) =>
                  dispatch('Change slab material', (d) => updateSlabCommand(d, { slabId: selectedSlab.id, materialId }))
                }
              />
            </div>
            <button type="button" className="hs-btn hs-btn-danger" onClick={deleteSelection}>
              <Trash2 size={14} />
              <span>Delete Slab</span>
            </button>
          </>
        )}

        {/* Single Opening Inspector */}
        {selectedOpening && (
          <>
            <div className="hs-section">
              <div className="hs-section-title">Opening Geometry</div>
              <div className="hs-field-row">
                <div className="hs-field">
                  <label htmlFor="opening-width-input">Width</label>
                  <NumericLengthInput
                    id="opening-width-input"
                    testId="opening-width-input"
                    valueMeters={selectedOpening.width}
                    units={scene.units}
                    onCommit={(w) =>
                      dispatch('Resize opening width', (draft) => {
                        updateOpeningCommand(draft, { openingId: selectedOpening.id, width: w });
                      })
                    }
                  />
                </div>
                <div className="hs-field">
                  <label htmlFor="opening-height-input">Height</label>
                  <NumericLengthInput
                    id="opening-height-input"
                    valueMeters={selectedOpening.height}
                    units={scene.units}
                    onCommit={(h) =>
                      dispatch('Resize opening height', (draft) => {
                        updateOpeningCommand(draft, { openingId: selectedOpening.id, height: h });
                      })
                    }
                  />
                </div>
              </div>
              <div className="hs-field-row">
                <div className="hs-field">
                  <label htmlFor="opening-offset-input">Offset</label>
                  <NumericLengthInput
                    id="opening-offset-input"
                    valueMeters={selectedOpening.offset}
                    units={scene.units}
                    onCommit={(off) =>
                      dispatch('Move opening', (draft) => {
                        updateOpeningCommand(draft, { openingId: selectedOpening.id, offset: off });
                      })
                    }
                  />
                </div>
                {selectedOpening.type !== 'door' && selectedOpening.type !== 'gate' && (
                  <div className="hs-field">
                    <label htmlFor="opening-sill-input">Sill Height</label>
                    <NumericLengthInput
                      id="opening-sill-input"
                      valueMeters={selectedOpening.sill}
                      units={scene.units}
                      onCommit={(sill) =>
                        dispatch('Set sill height', (draft) => {
                          updateOpeningCommand(draft, { openingId: selectedOpening.id, sill });
                        })
                      }
                    />
                  </div>
                )}
              </div>

              {(selectedOpening.type === 'door' || selectedOpening.type === 'gate') && (
                <div className="hs-field-row">
                  <div className="hs-field">
                    <label htmlFor="opening-swing">Hinge Side</label>
                    <select
                      id="opening-swing"
                      className="hs-select"
                      value={selectedOpening.swing}
                      onChange={(e) =>
                        dispatch('Flip door hinge', (draft) => {
                          updateOpeningCommand(draft, {
                            openingId: selectedOpening.id,
                            swing: e.target.value as 'left' | 'right',
                          });
                        })
                      }
                    >
                      <option value="left">Left</option>
                      <option value="right">Right</option>
                    </select>
                  </div>
                  <div className="hs-field">
                    <label htmlFor="opening-openside">Swing Direction</label>
                    <select
                      id="opening-openside"
                      className="hs-select"
                      value={selectedOpening.openSide}
                      onChange={(e) =>
                        dispatch('Flip door swing', (draft) => {
                          updateOpeningCommand(draft, {
                            openingId: selectedOpening.id,
                            openSide: e.target.value as 'left' | 'right',
                          });
                        })
                      }
                    >
                      <option value="left">Left Side</option>
                      <option value="right">Right Side</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="hs-section">
              <div className="hs-section-title">Opening Materials</div>
              <MaterialEditor
                label="Frame Material"
                materialId={selectedOpening.frameMaterialId}
                target={{ kind: 'opening', openingId: selectedOpening.id, part: 'frame' }}
                onSelectPreset={(matId) =>
                  dispatch('Change frame material', (draft) => {
                    updateOpeningCommand(draft, { openingId: selectedOpening.id, frameMaterialId: matId });
                  })
                }
              />
              <MaterialEditor
                label={selectedOpening.type === 'window' ? 'Glazing Material' : 'Leaf Material'}
                materialId={selectedOpening.panelMaterialId}
                target={{ kind: 'opening', openingId: selectedOpening.id, part: 'panel' }}
                onSelectPreset={(matId) =>
                  dispatch('Change panel material', (draft) => {
                    updateOpeningCommand(draft, { openingId: selectedOpening.id, panelMaterialId: matId });
                  })
                }
              />
            </div>

            <button type="button" className="hs-btn hs-btn-danger" onClick={deleteSelection}>
              <Trash2 size={14} />
              <span>Delete Opening</span>
            </button>
          </>
        )}

        {/* Single Room Inspector */}
        {selectedRoom && (() => {
          const resolved = resolveFloorRooms(scene, selectedRoom.floorId).rooms.find(
            (r) => r.room.id === selectedRoom.id,
          );
          return (
            <>
              <div className="hs-section">
                <div className="hs-section-title">Room Details</div>
                <div className="hs-field">
                  <label htmlFor="room-name-input">Room Name</label>
                  <input
                    id="room-name-input"
                    data-testid="room-name-input"
                    className="hs-input"
                    value={roomNameDraft ?? selectedRoom.name}
                    onFocus={() => setRoomNameDraft(selectedRoom.name)}
                    onChange={(e) => setRoomNameDraft(e.target.value)}
                    onBlur={() => {
                      if (roomNameDraft !== null) {
                        dispatch('Rename room', (draft) => {
                          setRoomPropsCommand(draft, { roomId: selectedRoom.id, name: roomNameDraft });
                        });
                        setRoomNameDraft(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                  />
                </div>
                {resolved && (
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                    Net Area: <strong data-testid="inspector-room-area">{formatArea(resolved.detected.netArea, scene.units)}</strong>
                  </div>
                )}
              </div>

              <div className="hs-section">
                <div className="hs-section-title">Room Finishes</div>
                <MaterialEditor
                  label="Floor Finish"
                  materialId={selectedRoom.floorMaterialId}
                  target={{ kind: 'room', roomId: selectedRoom.id, surface: 'floor' }}
                  onSelectPreset={(matId) =>
                    dispatch('Set room floor finish', (draft) => {
                      setRoomPropsCommand(draft, { roomId: selectedRoom.id, floorMaterialId: matId });
                    })
                  }
                />
                <MaterialEditor
                  label="Ceiling Finish"
                  materialId={selectedRoom.ceilingMaterialId}
                  target={{ kind: 'room', roomId: selectedRoom.id, surface: 'ceiling' }}
                  onSelectPreset={(matId) =>
                    dispatch('Set room ceiling finish', (draft) => {
                      setRoomPropsCommand(draft, { roomId: selectedRoom.id, ceilingMaterialId: matId });
                    })
                  }
                />
                <div className="hs-field" style={{ paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
                  <label htmlFor="room-wall-apply-select">Room-Wide Interior Wall Paint</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <select
                      id="room-wall-apply-select"
                      data-testid="room-wall-mat-select"
                      className="hs-select"
                      value={roomWallMatId}
                      onChange={(e) => setRoomWallMatId(e.target.value)}
                    >
                      {materialList.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="hs-btn"
                      data-testid="apply-room-walls-btn"
                      onClick={() =>
                        dispatch('Apply room wall finish', (draft) => {
                          applyRoomMaterialCommand(draft, { roomId: selectedRoom.id, wallMaterialId: roomWallMatId });
                        })
                      }
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </div>
            </>
          );
        })()}

        {/* Single Roof Inspector */}
        {selectedRoof && (
          <>
            <div className="hs-section">
              <div className="hs-section-title">Parametric Roof</div>
              <div className="hs-field-row">
                <div className="hs-field">
                  <label htmlFor="roof-type-select">Roof Type</label>
                  <select
                    id="roof-type-select"
                    data-testid="roof-type-select"
                    className="hs-select"
                    value={selectedRoof.type}
                    onChange={(e) =>
                      dispatch('Change roof type', (draft) => {
                        updateRoofCommand(draft, { roofId: selectedRoof.id, type: e.target.value as RoofType });
                      })
                    }
                  >
                    <option value="gable">Gable</option>
                    <option value="hip">Hip</option>
                    <option value="shed">Shed</option>
                    <option value="flat">Flat</option>
                  </select>
                </div>
                <div className="hs-field">
                  <label htmlFor="roof-ridge-select">Ridge Axis</label>
                  <select
                    id="roof-ridge-select"
                    className="hs-select"
                    value={selectedRoof.ridgeAxis}
                    onChange={(e) =>
                      dispatch('Change ridge axis', (draft) => {
                        updateRoofCommand(draft, { roofId: selectedRoof.id, ridgeAxis: e.target.value as RidgeAxis });
                      })
                    }
                  >
                    <option value="auto">Auto</option>
                    <option value="x">East-West (X)</option>
                    <option value="y">North-South (Y)</option>
                  </select>
                </div>
              </div>
              <div className="hs-field-row">
                <div className="hs-field">
                  <label htmlFor="roof-pitch-input">Pitch ({selectedRoof.pitchDeg}°)</label>
                  <input
                    id="roof-pitch-input"
                    type="range"
                    min={0}
                    max={55}
                    value={selectedRoof.pitchDeg}
                    onChange={(e) =>
                      dispatch('Adjust roof pitch', (draft) => {
                        updateRoofCommand(draft, { roofId: selectedRoof.id, pitchDeg: Number(e.target.value) });
                      })
                    }
                  />
                </div>
                <div className="hs-field">
                  <label htmlFor="roof-overhang-input">Overhang</label>
                  <NumericLengthInput
                    id="roof-overhang-input"
                    valueMeters={selectedRoof.overhang}
                    units={scene.units}
                    onCommit={(ov) =>
                      dispatch('Change roof overhang', (draft) => {
                        updateRoofCommand(draft, { roofId: selectedRoof.id, overhang: ov });
                      })
                    }
                  />
                </div>
              </div>
              <MaterialEditor
                label="Roofing Material"
                materialId={selectedRoof.materialId}
                target={{ kind: 'roof', roofId: selectedRoof.id }}
                onSelectPreset={(matId) =>
                  dispatch('Change roof material', (draft) => {
                    updateRoofCommand(draft, { roofId: selectedRoof.id, materialId: matId });
                  })
                }
              />
            </div>
            <button type="button" className="hs-btn hs-btn-danger" onClick={deleteSelection}>
              <Trash2 size={14} />
              <span>Delete Roof</span>
            </button>
          </>
        )}

        {/* Single Stair Inspector */}
        {selectedStair && (() => {
          const fromFloor = scene.floors.find((f) => f.id === selectedStair.floorId);
          const metrics = fromFloor ? computeStairMetrics(selectedStair, fromFloor) : null;
          return (
            <>
              <div className="hs-section">
                <div className="hs-section-title">Stair Dimensions</div>
                <div className="hs-field-row">
                  <div className="hs-field">
                    <label htmlFor="stair-width-input">Width</label>
                    <NumericLengthInput
                      id="stair-width-input"
                      valueMeters={selectedStair.width}
                      units={scene.units}
                      onCommit={(w) =>
                        dispatch('Resize stair width', (draft) => {
                          updateStairCommand(draft, { stairId: selectedStair.id, width: w });
                        })
                      }
                    />
                  </div>
                  <div className="hs-field">
                    <label htmlFor="stair-length-input">Length</label>
                    <NumericLengthInput
                      id="stair-length-input"
                      valueMeters={selectedStair.length}
                      units={scene.units}
                      onCommit={(l) =>
                        dispatch('Resize stair length', (draft) => {
                          updateStairCommand(draft, { stairId: selectedStair.id, length: l });
                        })
                      }
                    />
                  </div>
                </div>
                <div className="hs-field">
                  <label htmlFor="stair-rot-input">Rotation (deg)</label>
                  <input
                    id="stair-rot-input"
                    type="number"
                    className="hs-input"
                    value={Math.round(selectedStair.rotationDeg)}
                    onChange={(e) => {
                      const val = Number.parseFloat(e.target.value);
                      if (Number.isFinite(val)) {
                        dispatch('Rotate stairs', (draft) => {
                          updateStairCommand(draft, { stairId: selectedStair.id, rotationDeg: val });
                        });
                      }
                    }}
                  />
                </div>
                {metrics && (
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                    {metrics.risers} risers · Rise {formatLength(metrics.riserHeight, scene.units)} · Tread{' '}
                    {formatLength(metrics.treadDepth, scene.units)}
                    {metrics.warning && (
                      <div style={{ color: 'var(--status-warn)', marginTop: 4, fontWeight: 500 }}>
                        {metrics.warning}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <button type="button" className="hs-btn hs-btn-danger" onClick={deleteSelection}>
                <Trash2 size={14} />
                <span>Delete Stairs</span>
              </button>
            </>
          );
        })()}

        {/* Multi-selection Inspector */}
        {selection.length > 1 && (
          <div className="hs-section">
            <div className="hs-section-title">Multi-Selection ({selection.length})</div>
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
              Walls: {selectedWallIds.length} · Other: {selection.length - selectedWallIds.length}
            </div>
            {selectedWallIds.length === 2 && (
              <button
                type="button"
                className="hs-btn"
                data-testid="join-walls-btn"
                onClick={() => {
                  let mergedId = '';
                  const ok = dispatch('Join walls', (draft) => {
                    mergedId = joinWallsCommand(draft, {
                      wallIdA: selectedWallIds[0],
                      wallIdB: selectedWallIds[1],
                    });
                  });
                  if (ok && mergedId) setSelection([{ type: 'wall', id: mergedId }]);
                }}
              >
                <Merge size={14} />
                <span>Join Collinear Walls</span>
              </button>
            )}
            <div className="hs-field-row">
              <button type="button" className="hs-btn" onClick={duplicateSelection}>
                <Copy size={14} />
                <span>Duplicate</span>
              </button>
              <button type="button" className="hs-btn hs-btn-danger" onClick={deleteSelection}>
                <Trash2 size={14} />
                <span>Delete All</span>
              </button>
            </div>
          </div>
        )}

        {/* Default Project, Floors, Facade & Plot Panel */}
        {selection.length === 0 && (
          <>
            <FloorsPanel />

            <div className="hs-section">
              <div className="hs-section-title">Exterior Facade</div>
              <div className="hs-field">
                <label htmlFor="facade-mat-select">Apply Finish to Exterior Sides Only</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select
                    id="facade-mat-select"
                    data-testid="facade-mat-select"
                    className="hs-select"
                    value={facadeMatId}
                    onChange={(e) => setFacadeMatId(e.target.value)}
                  >
                    {materialList.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="hs-btn"
                    data-testid="apply-facade-btn"
                    onClick={() =>
                      dispatch('Apply facade finish', (draft) => {
                        applyFacadeMaterialCommand(draft, { materialId: facadeMatId });
                      })
                    }
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>

            <div className="hs-section">
              <div className="hs-section-title">Plot & Terrain</div>
              <div className="hs-field-row">
                <div className="hs-field">
                  <label htmlFor="plot-w-input">Plot Width</label>
                  <NumericLengthInput
                    id="plot-w-input"
                    valueMeters={scene.plot.width}
                    units={scene.units}
                    onCommit={(width) => dispatch('Resize plot', (d) => updatePlotCommand(d, { width }))}
                  />
                </div>
                <div className="hs-field">
                  <label htmlFor="plot-d-input">Plot Depth</label>
                  <NumericLengthInput
                    id="plot-d-input"
                    valueMeters={scene.plot.depth}
                    units={scene.units}
                    onCommit={(depth) => dispatch('Resize plot', (d) => updatePlotCommand(d, { depth }))}
                  />
                </div>
              </div>
              <div className="hs-field-row">
                <div className="hs-field">
                  <label htmlFor="plot-elev-input">Ground Elev.</label>
                  <NumericLengthInput
                    id="plot-elev-input"
                    valueMeters={scene.plot.groundElevation}
                    units={scene.units}
                    onCommit={(groundElevation) =>
                      dispatch('Set ground elevation', (d) => updatePlotCommand(d, { groundElevation }))
                    }
                  />
                </div>
                <div className="hs-field">
                  <label htmlFor="plot-street-select">Street Side</label>
                  <select
                    id="plot-street-select"
                    className="hs-select"
                    value={scene.plot.streetSide}
                    onChange={(e) =>
                      dispatch('Set street side', (d) =>
                        updatePlotCommand(d, { streetSide: e.target.value as StreetSide }),
                      )
                    }
                  >
                    <option value="south">South</option>
                    <option value="north">North</option>
                    <option value="east">East</option>
                    <option value="west">West</option>
                  </select>
                </div>
              </div>
              <MaterialEditor
                label="Terrain Material"
                materialId={scene.plot.terrainMaterialId}
                target={{ kind: 'plot' }}
                onSelectPreset={(terrainMaterialId) =>
                  dispatch('Change terrain material', (d) => updatePlotCommand(d, { terrainMaterialId }))
                }
              />
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
