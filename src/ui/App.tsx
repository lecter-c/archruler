import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ComplianceReport } from '../engine';
import { ParcelImportError, importParcelFile } from '../ingestion/parcel-importer';
import { dxfFileName, exportDxf } from '../reports/dxf-exporter';
import { evaluateSafely } from './state/evaluate-safely';
import { initialStudioState, studioReducer } from './state/studio-reducer';
import TopBar from './layout/TopBar';
import ImportNotice from './layout/ImportNotice';
import InputPanel from './panels/InputPanel';
import CompliancePanel from './panels/CompliancePanel';
import ParcelCanvas from './canvas/ParcelCanvas';
import PrintReport from './print/PrintReport';
import ImarReaderModal from './imar/ImarReaderModal';

function hasFiles(e: DragEvent): boolean {
  return Array.from(e.dataTransfer?.types ?? []).includes('Files');
}

export default function App() {
  const [state, dispatch] = useReducer(studioReducer, undefined, initialStudioState);
  const [dragging, setDragging] = useState(false);
  const [imarOpen, setImarOpen] = useState(false);
  const closeImar = useCallback(() => setImarOpen(false), []);

  const { report, error } = useMemo(
    () => evaluateSafely({ parcel: state.parcel, zoning: state.zoning, program: state.program }),
    [state.parcel, state.zoning, state.program],
  );
  const lastGood = useRef<ComplianceReport | null>(null);
  if (report) lastGood.current = report;
  const shownReport = report ?? lastGood.current;

  const importFile = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      dispatch({ type: 'importParcel', result: importParcelFile(file.name, text) });
    } catch (err) {
      const text =
        err instanceof ParcelImportError || err instanceof Error
          ? err.message
          : 'Dosya içe aktarılamadı';
      dispatch({ type: 'setImportNotice', notice: { kind: 'error', text } });
    }
  }, []);

  const downloadDxf = useCallback(() => {
    if (!shownReport) return;
    try {
      const text = exportDxf({ parcel: state.parcel, zoning: state.zoning, report: shownReport });
      const url = URL.createObjectURL(new Blob([text], { type: 'application/dxf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = dxfFileName(state.parcel);
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      const text = err instanceof Error ? err.message : 'DXF oluşturulamadı';
      dispatch({ type: 'setImportNotice', notice: { kind: 'error', text } });
    }
  }, [shownReport, state.parcel, state.zoning]);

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
          onFile={(f) => void importFile(f)}
          onImar={() => setImarOpen(true)}
          onDxf={downloadDxf}
          canExportDxf={shownReport !== null}
        />
        <ImportNotice
          notice={state.importNotice}
          onClose={() => dispatch({ type: 'setImportNotice', notice: null })}
        />
        <div className="grid min-h-0 grid-cols-[340px_1fr_380px] overflow-hidden">
          <InputPanel state={state} dispatch={dispatch} />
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
            <CompliancePanel report={shownReport} error={error} stale={error !== null} />
          </aside>
        </div>
      </div>

      {imarOpen && <ImarReaderModal zoning={state.zoning} dispatch={dispatch} onClose={closeImar} />}

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-paper/90 print:hidden">
          <div className="border border-ink px-10 py-8 font-mono text-[14px] tracking-[0.1em] text-ink">
            DOSYAYI BIRAKIN — .geojson / .json / .kml
          </div>
        </div>
      )}

      <div className="hidden print:block">
        <PrintReport state={state} report={shownReport} />
      </div>
    </>
  );
}
