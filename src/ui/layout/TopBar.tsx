import { useRef, type ChangeEvent, type Dispatch } from 'react';
import { ChevronDown, Download, FileSearch, Printer, Upload } from 'lucide-react';
import { SCENARIO_PRESETS } from '../../engine';
import type { StudioAction } from '../state/studio-reducer';

interface TopBarProps {
  presetId: string | null;
  dispatch: Dispatch<StudioAction>;
  onFile: (file: File) => void;
  onImar: () => void;
  onDxf: () => void;
  canExportDxf: boolean;
}

const BTN =
  'inline-flex h-7 shrink-0 cursor-pointer whitespace-nowrap items-center gap-1.5 border border-ink px-3 font-sans text-[11px] font-medium uppercase tracking-[0.08em]';

export default function TopBar({ presetId, dispatch, onFile, onImar, onDxf, canExportDxf }: TopBarProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onFile(file);
  };

  return (
    <header className="flex h-11 shrink-0 items-center gap-4 overflow-hidden whitespace-nowrap border-b xl:gap-6 border-ink bg-paper px-4">
      <div className="whitespace-nowrap font-mono text-[13px] text-ink">
        <span className="font-bold tracking-[0.06em]">ARCHRULER</span>
        <span className="hidden font-light xl:inline"> // PAİY KONTROL MOTORU</span>
      </div>

      <label className="relative flex items-center">
        <span className="sr-only">Senaryo</span>
        <select
          value={presetId ?? ''}
          onChange={(e) => {
            if (e.target.value) dispatch({ type: 'loadPreset', id: e.target.value });
          }}
          className="h-7 min-w-[150px] cursor-pointer xl:min-w-[210px] appearance-none border border-ink bg-white py-0 pl-2 pr-7 font-sans text-[12px] text-ink outline-none focus:border-b-2"
        >
          <option value="" disabled>
            — Özel —
          </option>
          {SCENARIO_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <ChevronDown size={14} strokeWidth={1.5} className="pointer-events-none absolute right-2 text-ink" />
      </label>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <input ref={fileRef} type="file" accept=".geojson,.json,.kml" onChange={onPick} className="hidden" />
        <button
          type="button"
          onClick={onImar}
          title="İmar belgesi oku"
          aria-label="İmar belgesi oku"
          className={`${BTN} bg-paper text-ink hover:bg-ink hover:text-paper`}
        >
          <FileSearch size={14} strokeWidth={1.5} />
          <span className="hidden lg:inline 2xl:hidden">İMAR OKU</span>
          <span className="hidden 2xl:inline">İMAR BELGESİ OKU</span>        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          title="TKGM GeoJSON/KML yükle"
          aria-label="TKGM GeoJSON/KML yükle"
          className={`${BTN} bg-paper text-ink hover:bg-ink hover:text-paper`}
        >
          <Upload size={14} strokeWidth={1.5} />
          <span className="hidden lg:inline 2xl:hidden">TKGM YÜKLE</span>
          <span className="hidden 2xl:inline">TKGM GeoJSON/KML Yükle</span>        </button>
        <button
          type="button"
          onClick={onDxf}
          title="DXF indir (AutoCAD)"
          aria-label="DXF indir (AutoCAD)"
          disabled={!canExportDxf}
          className={`${BTN} bg-paper text-ink hover:bg-ink hover:text-paper disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-paper disabled:hover:text-ink`}
        >
          <Download size={14} strokeWidth={1.5} />
          <span className="hidden lg:inline 2xl:hidden">DXF</span>
          <span className="hidden 2xl:inline">DXF İNDİR (AUTOCAD)</span>        </button>
        <button
          type="button"
          onClick={() => window.print()}
          title="Ön kontrol föyü yazdır (A4)"
          aria-label="Ön kontrol föyü yazdır (A4)"
          className={`${BTN} bg-ink text-paper hover:bg-paper hover:text-ink`}
        >
          <Printer size={14} strokeWidth={1.5} />
          <span className="hidden lg:inline 2xl:hidden">YAZDIR (A4)</span>
          <span className="hidden 2xl:inline">Ön Kontrol Föyü Yazdır (A4)</span>        </button>
      </div>
    </header>
  );
}
