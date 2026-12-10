import type { AuditStep } from '../schemas/report';
import { PAIY_DEFAULTS as D } from './paiy-defaults';
import { round2 } from './round';

/** WGS84 ekvator yarıçapı (m). Jeodezik sabit, mevzuat değil. */
const WGS84_RADIUS_M = 6378137;

export type Point = [number, number];

/**
 * Koordinatları yerel metrik düzleme çevirir.
 * wgs84_lnglat: orijin köşelerin aritmetik ortalaması, equirectangular izdüşüm.
 */
export function toLocalMetric(coords: readonly Point[], system: 'metric_xy' | 'wgs84_lnglat'): Point[] {
  if (system === 'metric_xy') return coords.map((c): Point => [c[0], c[1]]);
  if (coords.length === 0) return [];
  let lng0 = 0;
  let lat0 = 0;
  for (const c of coords) {
    lng0 += c[0];
    lat0 += c[1];
  }
  lng0 /= coords.length;
  lat0 /= coords.length;
  const k = (WGS84_RADIUS_M * Math.PI) / 180;
  const cosLat0 = Math.cos((lat0 * Math.PI) / 180);
  return coords.map((c): Point => [(c[0] - lng0) * cosLat0 * k, (c[1] - lat0) * k]);
}

/** Shoelace işaretli alan (CCW pozitif). */
export function polygonSignedArea(poly: readonly Point[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (!a || !b) continue;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

export function polygonArea(poly: readonly Point[]): number {
  return Math.abs(polygonSignedArea(poly));
}

/**
 * Konkav köşe sayısı: çapraz çarpım işareti poligonun genel yönelimine (işaretli alan)
 * ters olan köşeler. |çapraz çarpım| <= comparisonEpsilon doğrusal sayılır, konkav değildir.
 */
export function concaveVertexCount(poly: readonly Point[]): number {
  const n = poly.length;
  if (n < 4) return 0;
  const orientation = Math.sign(polygonSignedArea(poly));
  if (orientation === 0) return 0;
  let count = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[(i + n - 1) % n];
    const b = poly[i];
    const c = poly[(i + 1) % n];
    if (!a || !b || !c) continue;
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) <= D.comparisonEpsilon) continue;
    if (Math.sign(cross) !== orientation) count++;
  }
  return count;
}

export function isConvexPolygon(poly: readonly Point[]): boolean {
  return concaveVertexCount(poly) === 0;
}

export interface EdgeSetbackInput {
  edgeIndex: number;
  setbackM: number;
}

export interface EnvelopeResult {
  polygon: Point[];
  areaM2: number;
  audit: AuditStep[];
}

function clipHalfPlane(poly: Point[], n: Point, a: Point, d: number): Point[] {
  const f = (p: Point): number => n[0] * (p[0] - a[0]) + n[1] * (p[1] - a[1]) - d;
  const out: Point[] = [];
  const eps = D.comparisonEpsilon;
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    if (!cur || !prev) continue;
    const fc = f(cur);
    const fp = f(prev);
    const curIn = fc >= -eps;
    const prevIn = fp >= -eps;
    if (curIn !== prevIn) {
      const t = fp / (fp - fc);
      out.push([prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])]);
    }
    if (curIn) out.push(cur);
  }
  return out;
}

function dedupe(poly: Point[]): Point[] {
  const eps = D.comparisonEpsilon;
  const out: Point[] = [];
  for (const p of poly) {
    const last = out[out.length - 1];
    if (!last || Math.abs(last[0] - p[0]) > eps || Math.abs(last[1] - p[1]) > eps) out.push(p);
  }
  while (out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (first && last && Math.abs(first[0] - last[0]) <= eps && Math.abs(first[1] - last[1]) <= eps) out.pop();
    else break;
  }
  return out;
}

/**
 * Her kenar için iç yarı-düzlem (kenardan setbackM kadar içeride) oluşturup parseli
 * Sutherland-Hodgman ile kırpar. Köşeler yeniden sıralanmaz; kenar i = köşe[i] -> köşe[i+1].
 *
 * BİLİNEN SINIR: Konkav parsellerde yarı-düzlem kesişimi zarfı olması gerekenden fazla
 * daraltabilir (her kenarın sonsuz uzantısı kırpmaya katılır).
 */
export function computeBuildableEnvelope(
  localCoords: readonly Point[],
  edgeSetbacks: readonly EdgeSetbackInput[],
): EnvelopeResult {
  const n = localCoords.length;
  if (n < 3) throw new Error('Poligon en az 3 köşe içermeli');
  const signed = polygonSignedArea(localCoords);
  if (Math.abs(signed) <= D.comparisonEpsilon) throw new Error('Poligon alanı sıfır (dejenere)');
  const ccw = signed > 0;

  const setbackByEdge = new Map<number, number>();
  for (const s of edgeSetbacks) setbackByEdge.set(s.edgeIndex, s.setbackM);

  let poly: Point[] = localCoords.map((c): Point => [c[0], c[1]]);
  for (let i = 0; i < n; i++) {
    const a = localCoords[i];
    const b = localCoords[(i + 1) % n];
    if (!a || !b) continue;
    const d = setbackByEdge.get(i);
    if (d === undefined) throw new Error(`Kenar ${i} için çekme mesafesi verilmemiş`);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len <= 0) throw new Error(`Kenar ${i} dejenere (uzunluk 0)`);
    const nx = ccw ? -dy / len : dy / len;
    const ny = ccw ? dx / len : -dx / len;
    poly = clipHalfPlane(poly, [nx, ny], a, d);
    if (poly.length === 0) break;
  }

  poly = dedupe(poly);
  let area = poly.length >= 3 ? polygonArea(poly) : 0;
  if (poly.length < 3 || area <= D.comparisonEpsilon) {
    poly = [];
    area = 0;
  }

  const ok = area > 0;
  const audit: AuditStep[] = [
    {
      ruleId: 'geometry.envelope',
      clause: 'PAİY Md. 23',
      description: ok
        ? 'Çekme mesafeleri sonrası yapılaşma zarfı hesaplandı'
        : 'Çekme mesafeleri sonrası yapılaşma zarfı kalmıyor',
      formula: ok ? `Σ(xᵢ·yᵢ₊₁ − xᵢ₊₁·yᵢ)/2 = ${round2(area)}` : 'zarf alanı = 0',
      result: round2(area),
      unit: 'm2',
      status: ok ? 'pass' : 'fail',
      overrideApplied: false,
    },
  ];
  return { polygon: poly, areaM2: area, audit };
}
