import { evaluateCompliance, type ComplianceReport, type EvaluateInput } from '../engine';

export interface ComparisonEntry {
  id: string;
  label: string;
  input: EvaluateInput;
}

export type Tone = 'better' | 'worse' | 'same' | 'none';

export interface ComparisonCell {
  value: number | string | null;
  text: string;
  diff: number | null;
  diffText: string;
  tone: Tone;
}

export interface ComparisonRow {
  key: string;
  label: string;
  unit: 'm' | 'm2' | 'adet' | 'text';
  direction: 'higher-better' | 'lower-better' | 'neutral';
  cells: ComparisonCell[];
}

export interface ComparisonMatrix {
  columns: { id: string; label: string; error?: string }[];
  rows: ComparisonRow[];
}

const nf = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ni = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const ORDER: Record<string, string> = { ayrik: 'Ayrık', bitisik: 'Bitişik', blok: 'Blok', ikiz: 'İkiz' };

interface Def {
  key: string;
  label: string;
  unit: ComparisonRow['unit'];
  direction: ComparisonRow['direction'];
  /** Sayısal satırda birim eki; adet için "araç" vb. */
  suffix?: string;
  get: (r: ComplianceReport, i: EvaluateInput) => number | string;
}

const m2 = (key: string, label: string, direction: Def['direction'], get: Def['get']): Def => ({
  key, label, unit: 'm2', direction, suffix: ' m²', get,
});
const txt = (key: string, label: string, get: Def['get']): Def => ({ key, label, unit: 'text', direction: 'neutral', get });

const STATUS_TEXT = { compliant: 'UYGUN', violation: 'AYKIRI', incomplete: 'EKSİK VERİ' } as const;
const STATUS_TONE = { compliant: 'better', violation: 'worse', incomplete: 'none' } as const;

const DEFS: Def[] = [
  txt('order', 'Nizam', (_r, i) => ORDER[i.zoning.buildingOrder] ?? i.zoning.buildingOrder),
  txt('floors', 'Kat', (_r, i) => String(i.program.plannedFloors)),
  txt('yencok', 'Yençok', (_r, i) => (i.zoning.yencokM == null ? '—' : `${nf.format(i.zoning.yencokM)} m`)),
  txt('setbacks', 'Uygulanan çekmeler ön/yan/arka', (r) => {
    const s = r.appliedSetbacksM;
    return `${nf.format(s.front)} / ${nf.format(s.side)} / ${nf.format(s.rear)} m`;
  }),
  m2('envelope', 'Zarf alanı', 'higher-better', (r) => r.buildableEnvelopeAreaM2),
  m2('maxFootprint', 'Etkin maks. taban', 'higher-better', (r) => r.effectiveMaxFootprintM2),
  m2('plannedFootprint', 'Planlanan taban', 'neutral', (r) => r.plannedFootprintM2),
  m2('maxEmsal', 'Maks. emsal', 'higher-better', (r) => r.maxEmsalAreaM2),
  m2('usedEmsal', 'Kullanılan emsal', 'neutral', (r) => r.totalEmsalConsumedM2),
  m2('remainingEmsal', 'Kalan emsal', 'higher-better', (r) => r.remainingEmsalM2),
  txt('pool30', '%30 havuz kullanılan / tavan', (r) => `${nf.format(r.usedExemption30M2)} / ${nf.format(r.exemption30CapM2)} m²`),
  m2('overflow30', '%30 taşan', 'lower-better', (r) => r.exemption30OverflowToEmsalM2),
  { key: 'unitCount', label: 'Bağımsız bölüm adedi', unit: 'adet', direction: 'neutral', suffix: ' adet', get: (_r, i) => i.program.units.length },
  { key: 'parkingCars', label: 'Zorunlu otopark araç', unit: 'adet', direction: 'lower-better', suffix: ' araç', get: (r) => r.parking.requiredCars },
  m2('parkingArea', 'Zorunlu otopark alan', 'lower-better', (r) => r.parking.requiredAreaM2),
  m2('shelter', 'Zorunlu sığınak', 'lower-better', (r) => r.shelter.requiredAreaM2),
  txt('status', 'Genel durum', (r) => STATUS_TEXT[r.verdict]),
];

const EMPTY: ComparisonCell = { value: null, text: '—', diff: null, diffText: '', tone: 'none' };

function numText(n: number, d: Def): string {
  return `${d.unit === 'adet' ? ni.format(n) : nf.format(n)}${d.suffix ?? ''}`;
}

function diffText(diff: number, d: Def): string {
  if (diff === 0) return '±0';
  return `${diff > 0 ? '+' : '-'}${numText(Math.abs(diff), d)}`;
}

function toneOf(diff: number, dir: Def['direction']): Tone {
  if (dir === 'neutral') return 'none';
  if (diff === 0) return 'same';
  return (diff > 0) === (dir === 'higher-better') ? 'better' : 'worse';
}

export function buildComparison(entries: ComparisonEntry[], baseId: string): ComparisonMatrix {
  const results = entries.map((e) => {
    try {
      return { report: evaluateCompliance(e.input), input: e.input, error: undefined };
    } catch (err) {
      return { report: null, input: e.input, error: err instanceof Error ? err.message : 'Hesaplama hatası' };
    }
  });
  const baseIdx = entries.findIndex((e) => e.id === baseId);
  const base = baseIdx >= 0 ? results[baseIdx] : undefined;

  const columns = entries.map((e, i) => {
    const error = results[i]?.error;
    return error === undefined ? { id: e.id, label: e.label } : { id: e.id, label: e.label, error };
  });

  const rows = DEFS.map((d): ComparisonRow => {
    const baseVal = base?.report ? d.get(base.report, base.input) : null;
    const cells = results.map((res, i): ComparisonCell => {
      if (!res.report) return EMPTY;
      const value = d.get(res.report, res.input);
      if (d.key === 'status') {
        return { value, text: String(value), diff: null, diffText: '', tone: STATUS_TONE[res.report.verdict] };
      }
      if (typeof value === 'string') return { value, text: value, diff: null, diffText: '', tone: 'none' };
      const text = numText(value, d);
      if (i === baseIdx || typeof baseVal !== 'number') return { value, text, diff: null, diffText: '', tone: 'none' };
      const raw = value - baseVal;
      const diff = Math.abs(raw) < 0.005 ? 0 : raw;
      return { value, text, diff, diffText: diffText(diff, d), tone: toneOf(diff, d.direction) };
    });
    return { key: d.key, label: d.label, unit: d.unit, direction: d.direction, cells };
  });

  return { columns, rows };
}
