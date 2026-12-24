import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, Copy, Download, FolderOpen, Home, LogOut, Plus, Trash2, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { createBlankScene } from '../scene/defaults';
import { createSampleHouseScene } from '../scene/sampleHouse';
import type { UnitSystem } from '../scene/types';
import { renderThumbnailBase64 } from '../services/exportPng';
import { downloadTextFile } from '../services/exportSvg';
import { parseProjectFileText, serializeProjectFile } from '../services/projectFile';
import type { ProjectSummary } from '../services/ProjectRepository';
import { useAuth } from './AuthContext';

export const DashboardPage: React.FC = () => {
  const { user, mode, repo, logout, exitOfflineMode } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [importIssues, setImportIssues] = useState<Array<{ path: string; message: string }>>([]);

  // New project form state
  const newDialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [newName, setNewName] = useState('New Modern Home');
  const [plotWidth, setPlotWidth] = useState(20);
  const [plotDepth, setPlotDepth] = useState(26);
  const [northAngle, setNorthAngle] = useState(0);
  const [units, setUnits] = useState<UnitSystem>('metric');
  const [template, setTemplate] = useState<'blank' | 'sample'>('blank');
  const [creating, setCreating] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await repo.listProjects(tab === 'archived');
      setProjects(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load projects.');
    } finally {
      setLoading(false);
    }
  }, [repo, tab]);

  useEffect(() => {
    let active = true;
    repo
      .listProjects(tab === 'archived')
      .then((list) => {
        if (!active) return;
        setProjects(list);
        setError(null);
        setLoading(false);
      })
      .catch((e) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : 'Failed to load projects.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repo, tab]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const scene =
        template === 'sample'
          ? {
              ...createSampleHouseScene(),
              name: newName.trim() || 'Sample: Two-Story Family House',
              units,
            }
          : createBlankScene({
              name: newName.trim() || 'Untitled Home',
              plotWidth,
              plotDepth,
              northAngleDeg: northAngle,
              units,
            });
      const thumb = await renderThumbnailBase64(scene);
      const created = await repo.createProject(scene.name, scene, thumb);
      newDialogRef.current?.close();
      navigate(`/projects/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project.');
    } finally {
      setCreating(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setImportIssues([]);

    const text = await file.text();
    const res = parseProjectFileText(text);
    if (!res.ok) {
      setError(res.error);
      setImportIssues(res.issues);
      return;
    }

    try {
      const thumb = await renderThumbnailBase64(res.scene);
      const created = await repo.createProject(res.scene.name, res.scene, thumb);

      if (res.assets.length > 0) {
        const idMap = new Map<string, string>();
        for (const a of res.assets) {
          const binStr = atob(a.dataBase64);
          const bytes = new Uint8Array(binStr.length);
          for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
          const assetFile = new File([bytes], a.filename || `asset.${a.kind === 'GLB' ? 'glb' : 'png'}`, {
            type: a.mime || (a.kind === 'GLB' ? 'model/gltf-binary' : 'image/png'),
          });
          const uploaded = await repo.uploadAsset(assetFile, a.kind, created.id);
          idMap.set(a.id, uploaded.id);
        }
        const remappedScene = {
          ...res.scene,
          id: created.id,
          objects: res.scene.objects.map((o) => {
            if (o.catalogId.startsWith('custom:')) {
              const oldId = o.catalogId.slice('custom:'.length);
              const nextId = idMap.get(oldId);
              if (nextId) return { ...o, catalogId: `custom:${nextId}` };
            }
            return o;
          }),
          tracingImages: res.scene.tracingImages.map((t) => {
            if (t.assetRef.startsWith('asset:')) {
              const oldId = t.assetRef.slice('asset:'.length);
              const nextId = idMap.get(oldId);
              if (nextId) return { ...t, assetRef: `asset:${nextId}` };
            }
            return t;
          }),
        };
        await repo.saveScene(created.id, remappedScene, created.revision);
      }

      navigate(`/projects/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import project.');
    }
  };

  const handleRename = async (p: ProjectSummary) => {
    const next = window.prompt('Rename project:', p.name);
    if (!next || !next.trim() || next.trim() === p.name) return;
    await repo.patchProject(p.id, { name: next.trim() });
    await refresh();
  };

  const handleDuplicate = async (p: ProjectSummary) => {
    await repo.duplicateProject(p.id);
    await refresh();
  };

  const handleToggleArchive = async (p: ProjectSummary) => {
    await repo.patchProject(p.id, { archived: !p.archived });
    await refresh();
  };

  const handleDelete = async (p: ProjectSummary) => {
    if (!window.confirm(`Delete "${p.name}" permanently?`)) return;
    await repo.deleteProject(p.id);
    await refresh();
  };

  const handleExportProjectFile = async (p: ProjectSummary) => {
    const detail = await repo.getProject(p.id);
    const json = serializeProjectFile(detail.scene);
    const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
    downloadTextFile(`${slug}.homestudio.json`, json, 'application/json');
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-app)', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
      <header className="hs-topbar" style={{ position: 'sticky', top: 0 }}>
        <div className="hs-topbar-group">
          <span className="hs-brand">
            <Home size={18} color="#2563eb" />
            <span>HomeStudio</span>
          </span>
          <span className="hs-save-chip" data-status={mode === 'local' ? 'offline' : 'saved'}>
            {mode === 'local' ? 'Local Offline Mode' : user?.displayName ?? 'Signed In'}
          </span>
        </div>

        <div className="hs-topbar-group">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.homestudio.json,application/json"
            style={{ display: 'none' }}
            data-testid="import-project-input"
            onChange={handleImportFile}
          />
          <button type="button" className="hs-btn" onClick={() => fileInputRef.current?.click()}>
            <Upload size={14} />
            <span>Import Project</span>
          </button>
          <button
            type="button"
            className="hs-btn hs-btn-primary"
            data-testid="new-project-btn"
            onClick={() => newDialogRef.current?.showModal()}
          >
            <Plus size={14} />
            <span>New Project</span>
          </button>
          {mode === 'local' ? (
            <button type="button" className="hs-btn" onClick={() => { exitOfflineMode(); navigate('/login'); }}>
              Sign In
            </button>
          ) : (
            <button type="button" className="hs-btn" onClick={() => { void logout().then(() => navigate('/login')); }}>
              <LogOut size={14} />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </header>

      <main style={{ maxWidth: 1140, width: '100%', margin: '0 auto', padding: '24px 20px', flex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <h1 style={{ margin: 0, fontSize: 'var(--text-xl)' }}>Your Home Projects</h1>
          <div className="hs-segmented" role="group" aria-label="Project filter">
            <button type="button" aria-pressed={tab === 'active'} onClick={() => setTab('active')}>
              Active
            </button>
            <button type="button" aria-pressed={tab === 'archived'} onClick={() => setTab('archived')}>
              Archived
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            data-testid="dashboard-error"
            style={{
              marginBottom: 16,
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--status-error-soft)',
              color: 'var(--status-error)',
              fontSize: 'var(--text-sm)',
            }}
          >
            <strong>{error}</strong>
            {importIssues.length > 0 && (
              <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                {importIssues.slice(0, 6).map((iss, i) => (
                  <li key={i}>
                    <code>{iss.path}</code>: {iss.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Loading projects…</div>
        ) : projects.length === 0 ? (
          <div
            style={{
              background: 'var(--bg-surface)',
              border: '1px dashed var(--border-strong)',
              borderRadius: 'var(--radius-lg)',
              padding: 40,
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
              {tab === 'active'
                ? 'No projects yet. Start with a blank plot or explore the Two-Story Family House sample.'
                : 'No archived projects.'}
            </p>
            {tab === 'active' && (
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className="hs-btn hs-btn-primary"
                  onClick={() => {
                    setTemplate('sample');
                    setNewName('Sample: Two-Story Family House');
                    newDialogRef.current?.showModal();
                  }}
                >
                  Open Sample House
                </button>
                <button
                  type="button"
                  className="hs-btn"
                  onClick={() => {
                    setTemplate('blank');
                    setNewName('Untitled Home');
                    newDialogRef.current?.showModal();
                  }}
                >
                  Blank Project
                </button>
              </div>
            )}
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: 16,
            }}
          >
            {projects.map((p) => {
              const thumbUrl = repo.getThumbnailUrl(p);
              return (
                <article
                  key={p.id}
                  data-testid={`project-card-${p.id}`}
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-lg)',
                    overflow: 'hidden',
                    boxShadow: 'var(--shadow-sm)',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <button
                    type="button"
                    style={{
                      width: '100%',
                      height: 150,
                      background: 'var(--bg-canvas)',
                      borderBottom: '1px solid var(--border-subtle)',
                      borderRadius: 0,
                      overflow: 'hidden',
                      position: 'relative',
                    }}
                    onClick={() => navigate(`/projects/${p.id}`)}
                  >
                    {thumbUrl ? (
                      <img src={thumbUrl} alt={`${p.name} floor plan preview`} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    ) : (
                      <FolderOpen size={28} color="#94a3b8" />
                    )}
                  </button>

                  <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 'var(--text-md)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.name}
                      </strong>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {p.floorCount} {p.floorCount === 1 ? 'floor' : 'floors'}
                      </span>
                    </div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                      Edited {new Date(p.updatedAt).toLocaleString()} · Rev {p.revision}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                      <button type="button" className="hs-btn hs-btn-primary" onClick={() => navigate(`/projects/${p.id}`)}>
                        Open
                      </button>
                      <button type="button" className="hs-btn" onClick={() => handleRename(p)}>
                        Rename
                      </button>
                      <button
                        type="button"
                        className="hs-btn-icon"
                        title="Duplicate project"
                        aria-label="Duplicate project"
                        data-testid={`dup-project-${p.id}`}
                        onClick={() => handleDuplicate(p)}
                      >
                        <Copy size={14} />
                      </button>
                      <button
                        type="button"
                        className="hs-btn-icon"
                        title={p.archived ? 'Unarchive' : 'Archive'}
                        aria-label={p.archived ? 'Unarchive project' : 'Archive project'}
                        onClick={() => handleToggleArchive(p)}
                      >
                        <Archive size={14} />
                      </button>
                      <button
                        type="button"
                        className="hs-btn-icon"
                        title="Export .homestudio.json"
                        aria-label="Export project file"
                        onClick={() => handleExportProjectFile(p)}
                      >
                        <Download size={14} />
                      </button>
                      <button
                        type="button"
                        className="hs-btn-icon"
                        title="Delete project"
                        aria-label="Delete project"
                        onClick={() => handleDelete(p)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <dialog ref={newDialogRef} className="hs-dialog" aria-label="Create new project">
        <form onSubmit={handleCreate} style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>New Home Project</h2>

          <div className="hs-field">
            <label htmlFor="new-proj-template">Starting Point</label>
            <select
              id="new-proj-template"
              data-testid="new-project-template"
              className="hs-select"
              value={template}
              onChange={(e) => {
                const v = e.target.value as 'blank' | 'sample';
                setTemplate(v);
                if (v === 'sample') setNewName('Sample: Two-Story Family House');
              }}
            >
              <option value="blank">Blank Plot</option>
              <option value="sample">Sample: Two-Story Family House (2 floors, 10 rooms, garden)</option>
            </select>
          </div>

          <div className="hs-field">
            <label htmlFor="new-proj-name">Project Name</label>
            <input
              id="new-proj-name"
              data-testid="new-project-name"
              className="hs-input"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>

          {template === 'blank' && (
            <div className="hs-field-row">
              <div className="hs-field">
                <label htmlFor="new-plot-w">Plot Width (m)</label>
                <input
                  id="new-plot-w"
                  type="number"
                  min={6}
                  max={200}
                  className="hs-input"
                  value={plotWidth}
                  onChange={(e) => setPlotWidth(Number(e.target.value))}
                />
              </div>
              <div className="hs-field">
                <label htmlFor="new-plot-d">Plot Depth (m)</label>
                <input
                  id="new-plot-d"
                  type="number"
                  min={6}
                  max={200}
                  className="hs-input"
                  value={plotDepth}
                  onChange={(e) => setPlotDepth(Number(e.target.value))}
                />
              </div>
            </div>
          )}

          <div className="hs-field-row">
            <div className="hs-field">
              <label htmlFor="new-units">Units</label>
              <select
                id="new-units"
                className="hs-select"
                value={units}
                onChange={(e) => setUnits(e.target.value as UnitSystem)}
              >
                <option value="metric">Metric (meters, m²)</option>
                <option value="imperial">Imperial (feet/inches, ft²)</option>
              </select>
            </div>
            {template === 'blank' && (
              <div className="hs-field">
                <label htmlFor="new-north">North Angle (°)</label>
                <input
                  id="new-north"
                  type="number"
                  min={0}
                  max={359}
                  className="hs-input"
                  value={northAngle}
                  onChange={(e) => setNorthAngle(Number(e.target.value))}
                />
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
            <button type="button" className="hs-btn" onClick={() => newDialogRef.current?.close()}>
              Cancel
            </button>
            <button type="submit" className="hs-btn hs-btn-primary" data-testid="create-project-submit" disabled={creating}>
              {creating ? 'Creating…' : 'Create Project'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
};
