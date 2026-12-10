import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch } from 'react';
import type { MunicipalityPreset } from '../../engine';
import { ArchRulerProjectSchema, type ArchRulerProject } from '../../persistence/project-schema';
import { createProjectStorage } from '../../persistence/project-storage';
import { initialStudioState, toProject, type StudioAction, type StudioState } from './studio-reducer';

const DEBOUNCE_MS = 500;

export type SaveStatus = 'saving' | 'saved' | 'error';

/** localStorage'a dokunulan tek yer. */
function createStore() {
  return createProjectStorage({
    storage: window.localStorage,
    now: () => new Date().toISOString(),
    newId: () => crypto.randomUUID(),
  });
}

export function useAutosave(state: StudioState, dispatch: Dispatch<StudioAction>) {
  const store = useMemo(createStore, []);
  const [status, setStatus] = useState<SaveStatus>('saved');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [errorText, setErrorText] = useState('');
  const [version, setVersion] = useState(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const booted = useRef(false);

  const fail = useCallback(
    (err: unknown) => {
      const text = err instanceof Error ? err.message : 'Kayıt başarısız';
      setStatus('error');
      setErrorText(text);
      dispatch({ type: 'setImportNotice', notice: { kind: 'error', text } });
    },
    [dispatch],
  );

  /** Geçerli projeyi hemen kaydeder; geçersiz girdi varsa kaydetmez (bozuk kayıt listeyi kirletmesin). */
  const flush = useCallback((): boolean => {
    const s = stateRef.current;
    if (s.projectId === '') return true;
    const project = toProject(s, '');
    const check = ArchRulerProjectSchema.safeParse(project);
    if (!check.success) {
      setStatus('error');
      setErrorText('Girdi geçersiz — son geçerli hal kayıtlı kaldı');
      return false;
    }
    try {
      const saved = store.save(project);
      store.setActiveId(saved.id);
      setSavedAt(saved.updatedAt);
      setStatus('saved');
      setVersion((v) => v + 1);
      return true;
    } catch (err) {
      fail(err);
      return false;
    }
  }, [store, fail]);

  const freshProject = useCallback((): ArchRulerProject => {
    const base = initialStudioState();
    return toProject({ ...base, projectId: crypto.randomUUID() }, new Date().toISOString());
  }, []);

  // Açılış: aktif projeyi yükle, yoksa mevcut başlangıç durumundan yeni proje oluştur.
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    const activeId = store.getActiveId();
    const loaded = activeId ? store.load(activeId) : null;
    if (loaded) dispatch({ type: 'loadProject', project: loaded });
    else dispatch({ type: 'newProject', project: toProject({ ...stateRef.current, projectId: crypto.randomUUID() }, new Date().toISOString()) });
  }, [store, dispatch]);

  const { parcel, zoning, program, projectName, notes, appliedPresetId, alternatives, projectId } = state;
  useEffect(() => {
    if (projectId === '') return;
    setStatus('saving');
    const t = window.setTimeout(flush, DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [parcel, zoning, program, projectName, notes, appliedPresetId, alternatives, projectId, flush]);

  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [flush]);

  const run = useCallback(
    (fn: () => void) => {
      try {
        fn();
        setVersion((v) => v + 1);
      } catch (err) {
        fail(err);
      }
    },
    [fail],
  );

  const openProject = useCallback(
    (id: string) => {
      if (id === stateRef.current.projectId || !flush()) return;
      const p = store.load(id);
      if (p) dispatch({ type: 'loadProject', project: p });
    },
    [store, flush, dispatch],
  );

  const newProject = useCallback(() => {
    if (flush()) dispatch({ type: 'newProject', project: freshProject() });
  }, [flush, freshProject, dispatch]);

  const saveAs = useCallback(
    (name: string) =>
      run(() => {
        const saved = store.saveAs(toProject(stateRef.current, ''), name);
        store.setActiveId(saved.id);
        dispatch({ type: 'loadProject', project: saved });
      }),
    [store, run, dispatch],
  );

  const duplicate = useCallback((id: string) => run(() => void store.duplicate(id)), [store, run]);

  const remove = useCallback(
    (id: string) =>
      run(() => {
        store.remove(id);
        if (id !== stateRef.current.projectId) return;
        const next = store.list()[0];
        const p = next ? store.load(next.id) : null;
        dispatch({ type: p ? 'loadProject' : 'newProject', project: p ?? freshProject() });
      }),
    [store, run, dispatch, freshProject],
  );

  /** İçe aktarılan dosya YENİ id ile kaydedilir; mevcut proje ezilmez. */
  const importProject = useCallback(
    (project: ArchRulerProject) => {
      if (!flush()) return;
      run(() => {
        const saved = store.save({ ...project, id: crypto.randomUUID() });
        store.setActiveId(saved.id);
        dispatch({ type: 'loadProject', project: saved });
      });
    },
    [store, flush, run, dispatch],
  );

  const projects = useMemo(() => store.list(), [store, version]);
  const customPresets = useMemo(() => store.listCustomPresets(), [store, version]);
  const saveCustomPreset = useCallback((p: MunicipalityPreset) => run(() => store.saveCustomPreset(p)), [store, run]);

  return {
    status,
    savedAt,
    errorText,
    projects,
    customPresets,
    openProject,
    newProject,
    saveAs,
    duplicate,
    remove,
    importProject,
    saveCustomPreset,
  };
}
