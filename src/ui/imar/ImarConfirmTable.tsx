import type { ReactNode } from 'react';
import type { ZoningRulesInput } from '../../engine';
import type { Confidence, ImarExtraction } from '../../ingestion/imar-extractor';

export interface FieldRow {
  key: string;
  label: string;
  unit: string;
  read: string | null;
  current: string;
  confidence: Confidence;
  sourceText: string | null;
}

const fmt = (v: number | string | null | undefined, unit: string): string =>
  v === null || v === undefined ? '—' : `${typeof v === 'number' ? String(v).replace('.', ',') : v}${unit ? ` ${unit}` : ''}`;

export function buildRows(ex: ImarExtraction, zoning: ZoningRulesInput): FieldRow[] {
  const sb = zoning.specifiedSetbacksM;
  const mk = (
    key: string,
    label: string,
    unit: string,
    f: { value: number | string | null; confidence: Confidence; sourceText: string | null },
    current: number | string | null | undefined,
  ): FieldRow => ({
    key,
    label,
    unit,
    read: f.value === null ? null : fmt(f.value, unit),
    current: fmt(current, unit),
    confidence: f.confidence,
    sourceText: f.sourceText,
  });
  return [
    mk('buildingOrder', 'YAPI NİZAMI', '', ex.buildingOrder, zoning.buildingOrder),
    mk('taks', 'TAKS', '', ex.taks, zoning.taks),
    mk('kaks', 'KAKS (EMSAL)', '', ex.kaks, zoning.kaks),
    mk('maxFloors', 'AZAMİ KAT', '', ex.maxFloors, zoning.maxFloors),
    mk('yencokM', 'YENÇOK / HMAX', 'm', ex.yencokM, zoning.yencokM),
    mk('frontSetbackM', 'ÖN ÇEKME', 'm', ex.frontSetbackM, sb?.front),
    mk('sideSetbackM', 'YAN ÇEKME', 'm', ex.sideSetbackM, sb?.side),
    mk('rearSetbackM', 'ARKA ÇEKME', 'm', ex.rearSetbackM, sb?.rear),
    mk('usage', 'KULLANIM', '', ex.usage, zoning.usage),
  ];
}

export function defaultAccepted(ex: ImarExtraction): Set<string> {
  const s = new Set<string>();
  for (const r of buildRows(ex, {} as ZoningRulesInput)) {
    if (r.read !== null && r.confidence !== 'low') s.add(r.key);
  }
  ex.planNotes.forEach((n, i) => {
    if (n.overrideKey !== null && n.value !== null && n.confidence !== 'low') s.add(`planNote:${i}`);
  });
  return s;
}

const TH = 'border-b border-ink px-2 py-1.5 text-left text-[10px] font-semibold uppercase tracking-[0.14em] text-ink';

function ConfBadge({ c }: { c: Confidence }) {
  const cls = c === 'high' ? 'border-pass text-pass' : c === 'medium' ? 'border-warn text-warn' : 'border-fail text-fail';
  const txt = c === 'high' ? 'YÜKSEK' : c === 'medium' ? 'ORTA' : 'DÜŞÜK';
  return <span className={`inline-block border px-1.5 font-mono text-[10px] tracking-[0.08em] ${cls}`}>{txt}</span>;
}

function SourceBadge() {
  return <span className="inline-block border border-hair px-1.5 font-mono text-[10px] text-ink-2">imar_pdf_ocr</span>;
}

interface RowShellProps {
  weak: boolean;
  cells: ReactNode;
  sourceText: string | null;
  colSpan: number;
}

function RowShell({ weak, cells, sourceText, colSpan }: RowShellProps) {
  const bg = weak ? 'bg-fail/5' : '';
  const strip = weak ? 'border-l-[3px] border-l-fail' : 'border-l-[3px] border-l-transparent';
  return (
    <>
      <tr className={`${bg} ${strip}`}>{cells}</tr>
      <tr className={`${bg} border-b border-hair`}>
        <td colSpan={colSpan} className={`px-2 pb-1.5 text-[11px] italic text-ink-2 ${strip}`}>
          {sourceText ?? 'Belgede alıntı yok'}
        </td>
      </tr>
    </>
  );
}

interface Props {
  extraction: ImarExtraction;
  zoning: ZoningRulesInput;
  accepted: ReadonlySet<string>;
  onToggle: (key: string) => void;
}

export default function ImarConfirmTable({ extraction, zoning, accepted, onToggle }: Props) {
  const rows = buildRows(extraction, zoning);
  const info = extraction.documentInfo;
  const infoText = [
    info.il,
    info.ilce,
    info.mahalle,
    info.ada ? `Ada ${info.ada}` : null,
    info.parsel ? `Parsel ${info.parsel}` : null,
  ]
    .filter((x): x is string => x !== null && x !== '')
    .join(' / ');

  const check = (key: string, disabled: boolean) => (
    <input
      type="checkbox"
      aria-label={`${key} aktar`}
      checked={accepted.has(key)}
      disabled={disabled}
      onChange={() => onToggle(key)}
      className="h-3.5 w-3.5 cursor-pointer accent-ink"
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="border border-hair px-3 py-2 font-mono text-[11px] text-ink">
        <span className="mr-2 font-sans text-[10px] font-semibold uppercase tracking-[0.14em]">BELGE KÜNYESİ</span>
        {infoText || 'Belgede künye bulunamadı'}
      </div>

      <table className="w-full border-collapse text-[12px]">
        <thead>
          <tr>
            <th className={TH}>ALAN</th>
            <th className={TH}>OKUNAN</th>
            <th className={TH}>MEVCUT</th>
            <th className={TH}>KAYNAK</th>
            <th className={TH}>GÜVEN</th>
            <th className={TH}>AKTAR</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const weak = r.read === null || r.confidence === 'low';
            return (
              <RowShell
                key={r.key}
                weak={weak}
                colSpan={6}
                sourceText={r.sourceText}
                cells={
                  <>
                    <td className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em]">{r.label}</td>
                    <td className="px-2 py-1.5 font-mono tabular-nums">{r.read ?? '—'}</td>
                    <td className="px-2 py-1.5 font-mono tabular-nums text-ink-2">{r.current}</td>
                    <td className="px-2 py-1.5">
                      <SourceBadge />
                    </td>
                    <td className="px-2 py-1.5">
                      <ConfBadge c={r.confidence} />
                    </td>
                    <td className="px-2 py-1.5">{check(r.key, r.read === null)}</td>
                  </>
                }
              />
            );
          })}
        </tbody>
      </table>

      <div>
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em]">PLAN NOTU İSTİSNALARI</div>
        {extraction.planNotes.length === 0 ? (
          <div className="border border-hair px-3 py-2 text-[12px] text-ink-2">Plan notu istisnası bulunamadı.</div>
        ) : (
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr>
                <th className={TH}>NOT</th>
                <th className={TH}>ANAHTAR</th>
                <th className={TH}>DEĞER</th>
                <th className={TH}>GÜVEN</th>
                <th className={TH}>AKTAR</th>
              </tr>
            </thead>
            <tbody>
              {extraction.planNotes.map((n, i) => {
                const mappable = n.overrideKey !== null && n.value !== null;
                const weak = !mappable || n.confidence === 'low';
                const strip = weak ? 'border-l-[3px] border-l-fail bg-fail/5' : 'border-l-[3px] border-l-transparent';
                return (
                  <tr key={i} className={`border-b border-hair ${strip}`}>
                    <td className="px-2 py-1.5 italic text-ink-2">{n.text}</td>
                    <td className="px-2 py-1.5 font-mono text-[11px]">{n.overrideKey ?? '—'}</td>
                    <td className="px-2 py-1.5 font-mono tabular-nums">{n.value === null ? '—' : String(n.value).replace('.', ',')}</td>
                    <td className="px-2 py-1.5">
                      <ConfBadge c={n.confidence} />
                    </td>
                    <td className="px-2 py-1.5">{check(`planNote:${i}`, !mappable)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
