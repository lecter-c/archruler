import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ComplianceReport } from '../engine';
import { ParcelImportError, importParcelFile } from '../ingestion/parcel-importer';
import { dxfFileName, exportDxf } from '../reports/dxf-exporter';
import { evaluateSafely } from './state/evaluate-safely';
import { initialStudioState, studioReducer, toProject, type StudioState } from './state/studio-reducer';
import { useAutosave } from './state/use-autosave';
import { isProjectFileText, parseProjectFile, serializeProject } from '../persistence/project-schema';
import TopBar, { type MenuEntry } from './layout/TopBar';
import ProjectsDrawer from './projects/ProjectsDrawer';
import ImportNotice from './layout/ImportNotice';
import InputPanel from './panels/InputPanel';
import CompliancePanel from './panels/CompliancePanel';
import ParcelCanvas from './canvas/ParcelCanvas';
import PrintReport from './print/PrintReport';
import ImarReaderModal from './imar/ImarReaderModal';
import CompareModal from './compare/CompareModal';
import { presetNameOf } from './panels/compliance/format';

function download(text: BlobPart, mime: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const USAGE_LABEL: Record<StudioState['zoning']['usage'], string> = {
  konut: 'Konut',
  ticaret: 'Ticaret',
  ticaret_konut: 'Ticaret+Konut',
  turizm: 'Turizm',
  sanayi: 'Sanayi',
};

function hasFiles(e: DragEvent): boolean {
  return Array.from(e.dataTransfer?.types ?? []).includes('Files');
}

export default function App() {
  const [state, dispatch] = useReducer(studioReducer, undefined, initialStudioState);
  const [dragging, setDragging] = useState(false);
  const [imarOpen, setImarOpen] = useState(false);
  const closeImar = useCallback(() => setImarOpen(false), []);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const [excelBusy, setExcelBusy] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const closeCompare = useCallback(() => setCompareOpen(false), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const auto = useAutosave(state, dispatch);
  const { importProject } = auto;

  const { report, error } = useMemo(
    () => evaluateSafely({ parcel: state.parcel, zoning: state.zoning, program: state.program }),
    [state.parcel, state.zoning, state.program],
  );
  const lastGood = useRef<ComplianceReport | null>(null);
  if (report) lastGood.current = report;
  const shownReport = report ?? lastGood.current;

  const presetName = presetNameOf(state.appliedPresetId, auto.customPresets, state.zoning.overrides?.sourceNote);
  const activeInput = useMemo(
    () => ({ parcel: state.parcel, zoning: state.zoning, program: state.program }),
    [state.parcel, state.zoning, state.program],
  );

  const importFile = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      if (isProjectFileText(text)) {
        const project = parseProjectFile(text);
        importProject(project);
        dispatch({ type: 'setImportNotice', notice: { kind: 'ok', text: `Proje içe aktarıldı: ${project.name}` } });
        return;
      }
      dispatch({ type: 'importParcel', result: importParcelFile(file.name, text) });
    } catch (err) {
      const text =
        err instanceof ParcelImportError || err instanceof Error
          ? err.message
          : 'Dosya içe aktarılamadı';
      dispatch({ type: 'setImportNotice', notice: { kind: 'error', text } });
    }
  }, [importProject]);

  const downloadDxf = useCallback(() => {
    if (!shownReport) return;
    try {
      const text = exportDxf({ parcel: state.parcel, zoning: state.zoning, report: shownReport });
      download(text, 'application/dxf', dxfFileName(state.parcel));
    } catch (err) {
      const text = err instanceof Error ? err.message : 'DXF oluşturulamadı';
      dispatch({ type: 'setImportNotice', notice: { kind: 'error', text } });
    }
  }, [shownReport, state.parcel, state.zoning]);

  const downloadExcel = useCallback(async () => {
    if (!shownReport || excelBusy) return;
    setExcelBusy(true);
    try {
      const { exportExcel, excelFileName } = await import('../reports/excel-exporter');
      const activeEntry = { id: '__active', label: 'AKTİF TASARIM', input: activeInput };
      const alternatives = state.alternatives.map((a) => ({
        id: a.id,
        label: a.label,
        input: { parcel: a.parcel, zoning: a.zoning, program: a.program },
      }));
      const bytes = await exportExcel({ ...activeInput, report: shownReport, projectName: state.projectName, presetName, alternatives, activeEntry });
      download(new Uint8Array(bytes), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', excelFileName(state.projectName));
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Excel oluşturulamadı';
      dispatch({ type: 'setImportNotice', notice: { kind: 'error', text } });
    } finally {
      setExcelBusy(false);
    }
  }, [shownReport, excelBusy, activeInput, state.alternatives, state.projectName, presetName]);

  const downloadProject = useCallback(() => {
    const safe = state.projectName.replace(/[^\p{L}\p{N}._-]+/gu, '_') || 'proje';
    download(serializeProject(toProject(state, new Date().toISOString())), 'application/json', `${safe}.archruler.json`);
  }, [state]);

  const openPicker = () => fileRef.current?.click();
  const importItems: MenuEntry[] = [
    { label: 'TKGM GeoJSON/KML', onSelect: openPicker },
    { label: 'İmar Belgesi Oku', onSelect: () => setImarOpen(true) },
    { label: 'Proje Dosyası (.archruler.json)', onSelect: openPicker },
  ];
  const exportItems: MenuEntry[] = [
    { label: 'DXF (AutoCAD)', onSelect: downloadDxf, disabled: shownReport === null },
    {
      label: excelBusy ? 'HAZIRLANIYOR…' : 'Excel Ruhsat Metrajı (.xlsx)',
      onSelect: () => void downloadExcel(),
      disabled: shownReport === null || excelBusy,
    },
    { label: 'Proje Dosyası (.archruler.json)', onSelect: downloadProject },
    { label: 'Ön Kontrol Föyü (A4)', onSelect: () => window.print() },
  ];

  useEffect(() => {
    let depth = 0;
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth += 1;
      setDragging(true);
    };
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const file = e.dataTransfer?.files[0];
      if (file) void importFile(file);
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [importFile]);

  return (
    <>
      <div className="grid h-screen grid-rows-[auto_auto_1fr] bg-paper text-ink print:hidden">
        <TopBar
          presetId={state.presetId}
          dispatch={dispatch}
          projectName={state.projectName}
          onRename={(name) => dispatch({ type: 'renameProject', name })}
          onProjects={() => setDrawerOpen(true)}
          saveStatus={auto.status}
          savedAt={auto.savedAt}
          saveError={auto.errorText}
          importItems={importItems}
          exportItems={exportItems}
          alternativeCount={state.alternatives.length}
          suggestedLabel={`${state.program.plannedFloors} Kat ${USAGE_LABEL[state.zoning.usage]}`}
          onFreeze={(label) =>
            dispatch({ type: 'freezeAlternative', label, id: crypto.randomUUID(), createdAt: new Date().toISOString() })
          }
          onCompare={() => setCompareOpen(true)}
        />
        <input
          ref={fileRef}
          type="file"
          accept=".geojson,.json,.kml"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void importFile(f);
          }}
        />
        <ImportNotice
          notice={state.importNotice}
          onClose={() => dispatch({ type: 'setImportNotice', notice: null })}
        />
        <div className="grid min-h-0 grid-cols-[340px_1fr_380px] overflow-hidden">
          <InputPanel
            state={state}
            dispatch={dispatch}
            customPresets={auto.customPresets}
            onSaveCustomPreset={auto.saveCustomPreset}
          />
          <main className="relative min-h-0 min-w-0 overflow-hidden">
            <ParcelCanvas
              parcel={state.parcel}
              report={shownReport}
              selectedEdges={state.selectedEdges}
              interactive
              resetToken={state.viewResetToken}
              dispatch={dispatch}
            />
          </main>
          <aside className="min-h-0 overflow-y-auto border-l border-ink">
            <CompliancePanel
              report={shownReport}
              error={error}
              stale={error !== null}
              presetName={presetName}
            />
          </aside>
        </div>
      </div>

      <ProjectsDrawer
        open={drawerOpen}
        onClose={closeDrawer}
        projects={auto.projects}
        activeId={state.projectId}
        notes={state.notes}
        onNotes={(notes) => dispatch({ type: 'setNotes', notes })}
        onOpen={auto.openProject}
        onNew={auto.newProject}
        onSaveAs={auto.saveAs}
        onDuplicate={auto.duplicate}
        onRemove={auto.remove}
      />

      {imarOpen && <ImarReaderModal zoning={state.zoning} dispatch={dispatch} onClose={closeImar} />}

      {compareOpen && (
        <CompareModal
          active={activeInput}
          alternatives={state.alternatives}
          onLoad={(id) => dispatch({ type: 'loadAlternative', id })}
          onRemove={(id) => dispatch({ type: 'removeAlternative', id })}
          onClose={closeCompare}
        />
      )}

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-paper/90 print:hidden">
          <div className="border border-ink px-10 py-8 font-mono text-[14px] tracking-[0.1em] text-ink">
            DOSYAYI BIRAKIN — .geojson / .json / .kml
          </div>
        </div>
      )}

      <div className="hidden print:block">
        <PrintReport state={state} report={shownReport} presetName={presetName} />
      </div>
    </>
  );
}
