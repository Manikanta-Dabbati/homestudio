import React, { useEffect, useMemo } from 'react';
import { Download, X } from 'lucide-react';
import { useEditorStore } from '../editor/store';
import { computeProjectQuantities, quantitiesToCsv } from '../geometry/quantities';
import { formatArea } from '../scene/units';
import { downloadTextFile } from '../services/exportSvg';

interface QuantitiesPanelProps {
  open: boolean;
  onClose: () => void;
}

const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR'];

export const QuantitiesPanel: React.FC<QuantitiesPanelProps> = ({ open, onClose }) => {
  const scene = useEditorStore((s) => s.scene);
  const dispatch = useEditorStore((s) => s.dispatch);

  const report = useMemo(() => (open ? computeProjectQuantities(scene) : null), [open, scene]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !report) return null;

  const updateUnitCost = (materialId: string, raw: string) => {
    const trimmed = raw.trim();
    const val = trimmed === '' ? null : Number.parseFloat(trimmed);
    if (val !== null && (!Number.isFinite(val) || val < 0)) return;
    dispatch('Update local material cost', (draft) => {
      if (draft.materials[materialId]) {
        draft.materials[materialId].unitCost = val;
      }
    });
  };

  const handleDownloadCsv = () => {
    const csv = quantitiesToCsv(report, scene.name);
    const slug = scene.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
    downloadTextFile(`${slug}-quantities.csv`, csv, 'text/csv;charset=utf-8');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Areas, quantities, and material cost estimate"
      data-testid="quantities-modal"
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
          maxWidth: 860,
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
          <span style={{ fontSize: 'var(--text-md)' }}>Areas, Quantities & Local Cost Estimate</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <select
              aria-label="Currency"
              className="hs-select"
              style={{ width: 'auto', height: 28 }}
              value={scene.currency}
              onChange={(e) =>
                dispatch('Change currency', (d) => {
                  d.currency = e.target.value;
                })
              }
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button type="button" className="hs-btn" data-testid="download-csv-btn" onClick={handleDownloadCsv}>
              <Download size={14} />
              <span>CSV</span>
            </button>
            <button type="button" className="hs-btn-icon" aria-label="Close quantities" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        <div style={{ padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            data-testid="estimate-disclaimer"
            style={{
              padding: '8px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--status-warn-soft)',
              color: 'var(--status-warn)',
              fontSize: 'var(--text-xs)',
              fontWeight: 600,
            }}
          >
            {report.estimateDisclaimer}
          </div>

          {/* High-level KPI strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
            <div className="hs-section">
              <div className="hs-section-title">Net Floor Area</div>
              <strong style={{ fontSize: 'var(--text-lg)' }}>
                {formatArea(report.totalNetFloorAreaSqm, scene.units)}
              </strong>
            </div>
            <div className="hs-section">
              <div className="hs-section-title">Gross Slab Area</div>
              <strong style={{ fontSize: 'var(--text-lg)' }}>
                {formatArea(report.totalGrossSlabAreaSqm, scene.units)}
              </strong>
            </div>
            <div className="hs-section">
              <div className="hs-section-title">Roof Surface</div>
              <strong style={{ fontSize: 'var(--text-lg)' }}>
                {formatArea(report.totalRoofAreaSqm, scene.units)}
              </strong>
            </div>
            <div className="hs-section">
              <div className="hs-section-title">Est. Materials ({report.currency})</div>
              <strong style={{ fontSize: 'var(--text-lg)', color: 'var(--accent)' }}>
                {report.totalEstimatedCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
            </div>
          </div>

          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
            Counts: {report.counts.walls} walls · {report.counts.doors} doors · {report.counts.windows} windows ·{' '}
            {report.counts.gates} gates · {report.counts.stairs} stairs · {report.counts.objects} furniture/landscape items ·{' '}
            {report.totalConcreteVolumeM3.toFixed(2)} m³ slab concrete
          </div>

          {/* Rooms table */}
          <div className="hs-section">
            <div className="hs-section-title">Rooms ({report.rooms.length})</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-sm)' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-default)' }}>
                  <th style={{ padding: '4px 6px' }}>Room</th>
                  <th style={{ padding: '4px 6px' }}>Floor</th>
                  <th style={{ padding: '4px 6px', textAlign: 'right' }}>Net Area</th>
                </tr>
              </thead>
              <tbody>
                {report.rooms.map((r) => (
                  <tr key={r.roomId} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '4px 6px', fontWeight: 500 }}>{r.roomName}</td>
                    <td style={{ padding: '4px 6px', color: 'var(--text-secondary)' }}>{r.floorName}</td>
                    <td style={{ padding: '4px 6px', textAlign: 'right' }}>
                      {formatArea(r.netAreaSqm, scene.units)}
                    </td>
                  </tr>
                ))}
                {report.rooms.length === 0 && (
                  <tr>
                    <td colSpan={3} style={{ padding: 8, color: 'var(--text-muted)' }}>
                      No closed rooms detected yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Material Quantities & Editable Local Unit Costs */}
          <div className="hs-section">
            <div className="hs-section-title">Material Takeoff & Optional Local Unit Costs</div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-sm)' }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-default)' }}>
                    <th style={{ padding: '4px 6px' }}>Material</th>
                    <th style={{ padding: '4px 6px' }}>Usage</th>
                    <th style={{ padding: '4px 6px', textAlign: 'right' }}>Quantity</th>
                    <th style={{ padding: '4px 6px', textAlign: 'right' }}>Unit Cost ({report.currency})</th>
                    <th style={{ padding: '4px 6px', textAlign: 'right' }}>Est. Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {report.materialLines.map((line, i) => (
                    <tr key={`${line.materialId}-${line.usage}-${i}`} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '5px 6px' }}>
                        <div style={{ fontWeight: 500 }}>{line.materialName}</div>
                        {line.note && (
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                            {line.note}
                            {line.paintLitres !== null ? ` · ~${line.paintLitres} L` : ''}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '5px 6px', color: 'var(--text-secondary)' }}>{line.usage}</td>
                      <td style={{ padding: '5px 6px', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                        {line.quantity.toFixed(2)} {line.unit}
                      </td>
                      <td style={{ padding: '5px 6px', textAlign: 'right' }}>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          aria-label={`Unit cost for ${line.materialName}`}
                          className="hs-input"
                          style={{ width: 82, textAlign: 'right', display: 'inline-block' }}
                          defaultValue={line.unitCost ?? ''}
                          onBlur={(e) => updateUnitCost(line.materialId, e.target.value)}
                        />
                      </td>
                      <td style={{ padding: '5px 6px', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                        {line.estimatedCost !== null
                          ? `${line.estimatedCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
