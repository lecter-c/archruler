import { ParcelSchema, round2, toLocalMetric, type ComplianceReport, type ParcelInput, type ZoningRulesInput } from '../engine';

type Pt = [number, number];

export interface DxfExportInput {
  parcel: ParcelInput;
  zoning: ZoningRulesInput;
  report: ComplianceReport;
}

const EOL = '\r\n';
const LAYER_PARCEL = 'AR_PARSEL';
const LAYER_ENVELOPE = 'AR_CEKME_ZARFI';
const LAYER_EDGE = 'AR_KENAR_OLCU';
const LAYER_TITLE = 'AR_KUNYE';

/** TEXT/DXF yerleşim sabitleri (m); mevzuat değil. */
const LENGTH_TEXT_HEIGHT = 0.6;
const LENGTH_TEXT_OFFSET = 0.5;
const SETBACK_TEXT_HEIGHT = 0.45;
const SETBACK_TEXT_OFFSET = 1.3;
const TITLE_GAP_M = 3;
const TITLE_TOP_TEXT_HEIGHT = 0.5;
const TITLE_LINE_STEP = 0.9;
/** Toplu kenar etiketi sabitleri (çizim sabiti, mevzuat değil). */
export const DXF_GROUP_MAX_TURN_DEG = 25;
export const DXF_GROUP_SHORT_EDGE_M = 8;
const GROUP_TEXT_HEIGHT = 0.6;
const GROUP_TEXT_OFFSET = 1.0;

const ROLE_LABEL = {
  front_road: 'ÖN',
  side_neighbor: 'YAN',
  rear_neighbor: 'ARKA',
  adjacent_wall: 'BİT',
} as const;

/** ASCII dışı karakterleri AutoCAD `\U+XXXX` kaçışına çevirir. */
export function encodeDxfText(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code >= 32 && code < 127) out += s[i];
    else out += `\\U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
  }
  return out;
}

/** İndirme dosya adı: archruler_<ada>-<parsel>.dxf. */
export function dxfFileName(parcel: { ada: string; parsel: string }): string {
  const safe = (v: string): string => v.trim().replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  const ada = safe(parcel.ada);
  const parsel = safe(parcel.parsel);
  if (!ada && !parsel) return 'archruler_parsel.dxf';
  return `archruler_${ada}-${parsel}.dxf`;
}

/** Dönüş açısını (−90, 90] aralığına getirir (okunur yön). */
function readableAngle(dx: number, dy: number): number {
  let a = ((((Math.atan2(dy, dx) * 180) / Math.PI) % 360) + 360) % 360;
  if (a > 90 && a <= 270) a -= 180;
  else if (a > 270) a -= 360;
  return a;
}

function num(n: number): string {
  const s = n.toFixed(4);
  return s === '-0.0000' ? '0.0000' : s;
}

function f2(n: number): string {
  const s = n.toFixed(2);
  return s === '-0.00' ? '0.00' : s;
}

class Writer {
  private readonly lines: string[] = [];
  add(code: number, value: string | number): void {
    this.lines.push(String(code), typeof value === 'number' ? num(value) : value);
  }
  int(code: number, value: number): void {
    this.lines.push(String(code), String(value));
  }
  text(): string {
    return this.lines.join(EOL) + EOL;
  }
}

function polyline(w: Writer, layer: string, ring: readonly Pt[]): void {
  w.add(0, 'POLYLINE');
  w.add(8, layer);
  w.int(66, 1);
  w.add(10, 0);
  w.add(20, 0);
  w.add(30, 0);
  w.int(70, 1);
  for (const p of ring) {
    w.add(0, 'VERTEX');
    w.add(8, layer);
    w.add(10, p[0]);
    w.add(20, p[1]);
    w.add(30, 0);
  }
  w.add(0, 'SEQEND');
  w.add(8, layer);
}

interface TextOpts {
  layer: string;
  at: Pt;
  height: number;
  value: string;
  angleDeg?: number;
  centered?: boolean;
}

function textEntity(w: Writer, o: TextOpts): void {
  w.add(0, 'TEXT');
  w.add(8, o.layer);
  w.add(10, o.at[0]);
  w.add(20, o.at[1]);
  w.add(30, 0);
  w.add(40, o.height);
  w.add(1, encodeDxfText(o.value));
  if (o.angleDeg !== undefined && o.angleDeg !== 0) w.add(50, num(o.angleDeg));
  if (o.centered) {
    w.int(72, 1);
    w.add(11, o.at[0]);
    w.add(21, o.at[1]);
    w.add(31, 0);
    w.int(73, 2);
  }
}

function layerRow(w: Writer, name: string, color: number): void {
  w.add(0, 'LAYER');
  w.add(2, name);
  w.int(70, 0);
  w.int(62, color);
  w.add(6, 'CONTINUOUS');
}

export function exportDxf(input: DxfExportInput): string {
  const parcel = ParcelSchema.parse(input.parcel);
  const { report, zoning } = input;

  const local = toLocalMetric(parcel.polygonCoordinates, parcel.coordinateSystem);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of local) {
    minX = Math.min(minX, c[0]);
    minY = Math.min(minY, c[1]);
    maxX = Math.max(maxX, c[0]);
    maxY = Math.max(maxY, c[1]);
  }
  const shift = (p: readonly [number, number]): Pt => [p[0] - minX, p[1] - minY];
  const ring = local.map(shift);
  const parts = report.buildableEnvelopeParts.map((part) => part.map(shift));
  const width = maxX - minX;
  const height = maxY - minY;

  const ents = new Writer();
  const extent: Pt[] = [...ring];
  for (const part of parts) extent.push(...part);

  polyline(ents, LAYER_PARCEL, ring);
  for (const part of parts) polyline(ents, LAYER_ENVELOPE, part);

  // Kenar ölçü yazıları (ardışık aynı kurallı kenarlar toplu etiketlenir)
  const ccw = ring.reduce((s, a, i) => {
    const b = ring[(i + 1) % ring.length] as Pt;
    return s + (a[0] * b[1] - b[0] * a[1]);
  }, 0) > 0;
  const n = ring.length;
  const edgeLen = (i: number): number => {
    const a = ring[i] as Pt;
    const b = ring[(i + 1) % n] as Pt;
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  };
  const edgeInfo = (i: number): { role: keyof typeof ROLE_LABEL; setback: number } => {
    const sb = report.edgeSetbacksM.find((e) => e.edgeIndex === i);
    return {
      role: sb?.role ?? parcel.edges.find((e) => e.edgeIndex === i)?.role ?? 'side_neighbor',
      setback: sb?.setbackM ?? 0,
    };
  };
  // i. kenar ile (i+1). kenar aynı gruba girer mi
  const linked = (i: number): boolean => {
    const j = (i + 1) % n;
    const ei = edgeInfo(i);
    const ej = edgeInfo(j);
    if (ei.role !== ej.role || round2(ei.setback) !== round2(ej.setback)) return false;
    const li = edgeLen(i);
    const lj = edgeLen(j);
    if (li <= 0 || lj <= 0) return false;
    if (Math.min(li, lj) < DXF_GROUP_SHORT_EDGE_M) return true;
    const a = ring[i] as Pt;
    const b = ring[j] as Pt;
    const c = ring[(j + 1) % n] as Pt;
    const d1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const d2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    let turn = Math.abs(d2 - d1);
    if (turn > Math.PI) turn = 2 * Math.PI - turn;
    return (turn * 180) / Math.PI <= DXF_GROUP_MAX_TURN_DEG;
  };
  const links: boolean[] = Array.from({ length: n }, (_, i) => linked(i));
  const edgeGroups: number[][] = [];
  if (links.every(Boolean)) {
    edgeGroups.push(Array.from({ length: n }, (_, i) => i));
  } else {
    for (let s0 = 0; s0 < n; s0++) {
      if (links[(s0 + n - 1) % n]) continue;
      const chain = [s0];
      let k = s0;
      while (links[k] && chain.length < n) {
        k = (k + 1) % n;
        chain.push(k);
      }
      edgeGroups.push(chain);
    }
  }

  for (const chain of edgeGroups) {
    const first = chain[0] as number;
    const { role, setback } = edgeInfo(first);
    if (chain.length === 1) {
      const a = ring[first] as Pt;
      const b = ring[(first + 1) % n] as Pt;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len <= 0) continue;
      const nx = ccw ? dy / len : -dy / len;
      const ny = ccw ? -dx / len : dx / len;
      const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const angle = readableAngle(dx, dy);
      const p1: Pt = [mid[0] + nx * LENGTH_TEXT_OFFSET, mid[1] + ny * LENGTH_TEXT_OFFSET];
      const p2: Pt = [mid[0] + nx * SETBACK_TEXT_OFFSET, mid[1] + ny * SETBACK_TEXT_OFFSET];
      extent.push(p1, p2);
      textEntity(ents, { layer: LAYER_EDGE, at: p1, height: LENGTH_TEXT_HEIGHT, value: `${f2(len)} m`, angleDeg: angle, centered: true });
      textEntity(ents, {
        layer: LAYER_EDGE,
        at: p2,
        height: SETBACK_TEXT_HEIGHT,
        value: `Ç ${f2(setback)} m | ${ROLE_LABEL[role]}`,
        angleDeg: angle,
        centered: true,
      });
      continue;
    }
    const total = chain.reduce((s, e) => s + edgeLen(e), 0);
    let remain = total / 2;
    for (let c = 0; c < chain.length; c++) {
      const e = chain[c] as number;
      const len = edgeLen(e);
      if (remain > len && c < chain.length - 1) {
        remain -= len;
        continue;
      }
      const a = ring[e] as Pt;
      const b = ring[(e + 1) % n] as Pt;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const t = len > 0 ? Math.min(remain, len) / len : 0;
      const nx = len > 0 ? (ccw ? dy / len : -dy / len) : 0;
      const ny = len > 0 ? (ccw ? -dx / len : dx / len) : 0;
      const at: Pt = [a[0] + dx * t + nx * GROUP_TEXT_OFFSET, a[1] + dy * t + ny * GROUP_TEXT_OFFSET];
      extent.push(at);
      textEntity(ents, {
        layer: LAYER_EDGE,
        at,
        height: GROUP_TEXT_HEIGHT,
        value: `${chain.length} KENAR | L=${f2(total)}m | C=${f2(setback)}m`,
        angleDeg: readableAngle(dx, dy),
        centered: true,
      });
      break;
    }
  }

  // Künye
  const sh = report.shelter;
  const taksText = zoning.taks === null || zoning.taks === undefined ? '-' : f2(zoning.taks);
  const titleLines = [
    'ARCHRULER // PAİY ÖN KONTROL',
    `İl/İlçe/Mahalle: ${parcel.il} / ${parcel.ilce} / ${parcel.mahalle}`,
    `Ada ${parcel.ada} Parsel ${parcel.parsel}`,
    `Net Parsel: ${f2(report.netParcelAreaM2)} m²`,
    `TAKS: ${taksText} | KAKS: ${f2(zoning.kaks)}`,
    `Etkin Taban: ${f2(report.effectiveMaxFootprintM2)} m²`,
    `Maks. Emsal: ${f2(report.maxEmsalAreaM2)} m² | Kullanılan: ${f2(report.totalEmsalConsumedM2)} m²`,
    `Zarf: ${f2(report.buildableEnvelopeAreaM2)} m² (${parts.length} parça)`,
    `Otopark: ${report.parking.requiredCars} araç / ${f2(report.parking.requiredAreaM2)} m² (sağlanan ${f2(report.parking.providedAreaM2)} m²)`,
    `Sığınak: ${
      sh.required
        ? `${sh.persons} kişi, gerekli ${f2(sh.requiredAreaM2)} m², sağlanan ${f2(sh.providedAreaM2)} m²`
        : 'muaf'
    }`,
    'Ölçek: 1 birim = 1 m',
    `Durum: ${report.isCompliant ? 'MEVZUATA UYGUN' : 'AYKIRILIK TESPİT EDİLDİ'}`,
  ];
  const titleX = width + TITLE_GAP_M;
  titleLines.forEach((line, i) => {
    const at: Pt = [titleX, height - i * TITLE_LINE_STEP];
    extent.push(at);
    textEntity(ents, { layer: LAYER_TITLE, at, height: TITLE_TOP_TEXT_HEIGHT, value: line });
  });

  let exMinX = Infinity;
  let exMinY = Infinity;
  let exMaxX = -Infinity;
  let exMaxY = -Infinity;
  for (const p of extent) {
    exMinX = Math.min(exMinX, p[0]);
    exMinY = Math.min(exMinY, p[1]);
    exMaxX = Math.max(exMaxX, p[0]);
    exMaxY = Math.max(exMaxY, p[1]);
  }

  const w = new Writer();
  // HEADER
  w.add(0, 'SECTION');
  w.add(2, 'HEADER');
  w.add(9, '$ACADVER');
  w.add(1, 'AC1009');
  w.add(9, '$DWGCODEPAGE');
  w.add(3, 'ANSI_1254');
  w.add(9, '$INSBASE');
  w.add(10, 0);
  w.add(20, 0);
  w.add(30, 0);
  w.add(9, '$EXTMIN');
  w.add(10, exMinX);
  w.add(20, exMinY);
  w.add(30, 0);
  w.add(9, '$EXTMAX');
  w.add(10, exMaxX);
  w.add(20, exMaxY);
  w.add(30, 0);
  w.add(9, '$LUNITS');
  w.int(70, 2);
  w.add(9, '$LUPREC');
  w.int(70, 2);
  w.add(0, 'ENDSEC');

  // TABLES
  w.add(0, 'SECTION');
  w.add(2, 'TABLES');
  w.add(0, 'TABLE');
  w.add(2, 'LTYPE');
  w.int(70, 1);
  w.add(0, 'LTYPE');
  w.add(2, 'CONTINUOUS');
  w.int(70, 0);
  w.add(3, 'Solid line');
  w.int(72, 65);
  w.int(73, 0);
  w.add(40, 0);
  w.add(0, 'ENDTAB');
  w.add(0, 'TABLE');
  w.add(2, 'LAYER');
  w.int(70, 4);
  layerRow(w, LAYER_PARCEL, 7);
  layerRow(w, LAYER_ENVELOPE, 1);
  layerRow(w, LAYER_EDGE, 3);
  layerRow(w, LAYER_TITLE, 7);
  w.add(0, 'ENDTAB');
  w.add(0, 'TABLE');
  w.add(2, 'STYLE');
  w.int(70, 1);
  w.add(0, 'STYLE');
  w.add(2, 'STANDARD');
  w.int(70, 0);
  w.add(40, 0);
  w.add(41, 1);
  w.add(50, 0);
  w.int(71, 0);
  w.add(42, 2.5);
  w.add(3, 'arial.ttf');
  w.add(4, '');
  w.add(0, 'ENDTAB');
  w.add(0, 'ENDSEC');

  // ENTITIES
  w.add(0, 'SECTION');
  w.add(2, 'ENTITIES');
  const head = w.text();
  const tail = new Writer();
  tail.add(0, 'ENDSEC');
  tail.add(0, 'EOF');
  return head + ents.text() + tail.text();
}
