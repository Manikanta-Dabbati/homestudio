import { useCallback, useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../editor/store';
import { ApiClientError } from './api';
import { clearDraftJournal, saveDraftJournal } from './draftJournal';
import { renderThumbnailBase64 } from './exportPng';
import type { ProjectRepository } from './ProjectRepository';

export interface AutosaveConflict {
  currentRevision: number;
}

export function useAutosave(repo: ProjectRepository, projectId: string | null, enabled: boolean) {
  const scene = useEditorStore((s) => s.scene);
  const dirty = useEditorStore((s) => s.project.dirty);
  const revision = useEditorStore((s) => s.project.revision);
  const setSaveStatus = useEditorStore((s) => s.setSaveStatus);
  const pushToast = useEditorStore((s) => s.pushToast);

  const [conflict, setConflict] = useState<AutosaveConflict | null>(null);
  const lastThumbAtRef = useRef<number>(0);
  const savingRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const performSave = useCallback(async () => {
    if (!projectId || !enabled || savingRef.current) return;
    const state = useEditorStore.getState();
    const currentScene = state.scene;
    const baseRevision = state.project.revision;

    savingRef.current = true;
    setSaveStatus('saving');

    // Write local recovery journal FIRST before attempting network save
    await saveDraftJournal({
      projectId,
      baseRevision,
      scene: currentScene,
      savedAt: new Date().toISOString(),
    });

    try {
      const now = Date.now();
      let thumb: string | undefined;
      if (now - lastThumbAtRef.current > 60_000) {
        thumb = await renderThumbnailBase64(currentScene);
        if (thumb) lastThumbAtRef.current = now;
      }

      const res = await repo.saveScene(projectId, currentScene, baseRevision, thumb);
      await clearDraftJournal(projectId);
      useEditorStore.setState((prev) => ({
        project: {
          ...prev.project,
          revision: res.revision,
          saveStatus: 'saved',
          dirty: prev.scene !== currentScene,
        },
      }));
      setConflict(null);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 409) {
        setSaveStatus('conflict');
        setConflict({ currentRevision: e.currentRevision ?? baseRevision + 1 });
      } else {
        setSaveStatus('failed');
        const msg = e instanceof Error ? e.message : 'Autosave failed.';
        pushToast('error', `Save failed: ${msg}`);
      }
    } finally {
      savingRef.current = false;
    }
  }, [enabled, projectId, pushToast, repo, setSaveStatus]);

  useEffect(() => {
    if (!enabled || !projectId || !dirty) return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      void performSave();
    }, 1500);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [dirty, enabled, performSave, projectId, scene, revision]);

  return {
    conflict,
    clearConflict: () => setConflict(null),
    saveNow: performSave,
  };
}
