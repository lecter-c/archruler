import polygonClipping from 'polygon-clipping';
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

export interface HalfPlaneEnvelopeResult {
  polygon: Point[];
  areaM2: number;
  audit: AuditStep[];
}

export interface EnvelopeResult {
  /** En büyük parça (geriye uyum). */
  polygon: Point[];
  /** Alana göre azalan sıralı parçalar. */
  parts: Point[][];
  /** Parçaların toplam alanı. */
  areaM2: number;
  method: 'boolean' | 'boolean-retry' | 'halfplane-fallback';
  audit: AuditStep[];
}

/** İçbükey köşelerdeki dairesel güvenlik bölgesinin kenar sayısı. Sayısal sabit, mevzuat değil. */
const ARC_SEGMENTS = 96;
/** Bundan küçük kırıntı parçalar elenir (m²). Sayısal sabit, mevzuat değil. */
const MIN_PART_AREA_M2 = 0.01;
/** polygon-clipping hata verirse kaydırmalı yeniden deneme sayısı ve adımı (m). Sayısal sabit. */
/** Şerit uzantısının bileşen ucunu aşan güvenlik payı (m). Sayısal sabit. */
const EXTENSION_MARGIN_M = 0.001;
const RETRY_SHIFTS = 6;
const RETRY_SHIFT_STEP = 0.3737;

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
export function computeHalfPlaneEnvelope(
  localCoords: readonly Point[],
  edgeSetbacks: readonly EdgeSetbackInput[],
): HalfPlaneEnvelopeResult {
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

function unionAll(polys: polygonClipping.Polygon[]): polygonClipping.MultiPolygon {
  let acc: polygonClipping.MultiPolygon = [];
  for (const poly of polys) acc = acc.length === 0 ? [poly] : polygonClipping.union(acc, [poly]);
  return acc;
}

function circumscribedDisc(center: Point, r: number): Point[] {
  const R = r / Math.cos(Math.PI / ARC_SEGMENTS);
  const out: Point[] = [];
  for (let k = 0; k < ARC_SEGMENTS; k++) {
    const t = (2 * Math.PI * k) / ARC_SEGMENTS;
    out.push([center[0] + R * Math.cos(t), center[1] + R * Math.sin(t)]);
  }
  return out;
}

function booleanEnvelope(
  pts: readonly Point[],
  normals: readonly Point[],
  ds: readonly number[],
  orientation: number,
): polygonClipping.MultiPolygon {
  const n = pts.length;
  const removed: polygonClipping.Polygon[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const nm = normals[i];
    const d = ds[i];
    if (!a || !b || !nm || d === undefined || d <= 0) {
      continue;
    }
    const strip: Point[] = [a, b, [b[0] + nm[0] * d, b[1] + nm[1] * d], [a[0] + nm[0] * d, a[1] + nm[1] * d]];
    removed.push([strip]);
  }

  let minPX = Infinity;
  let minPY = Infinity;
  let maxPX = -Infinity;
  let maxPY = -Infinity;
  for (const p of pts) {
    minPX = Math.min(minPX, p[0]);
    minPY = Math.min(minPY, p[1]);
    maxPX = Math.max(maxPX, p[0]);
    maxPY = Math.max(maxPY, p[1]);
  }
  const extendLen = Math.hypot(maxPX - minPX, maxPY - minPY);
  const parcelRing: Point[] = pts.map((p): Point => [p[0], p[1]]);
  const isConvexVertex: boolean[] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i + n - 1) % n];
    const v = pts[i];
    const next = pts[(i + 1) % n];
    if (!prev || !v || !next) {
      isConvexVertex.push(false);
      continue;
    }
    const cross = (v[0] - prev[0]) * (next[1] - v[1]) - (v[1] - prev[1]) * (next[0] - v[0]);
    isConvexVertex.push(Math.abs(cross) > D.comparisonEpsilon && Math.sign(cross) === orientation);
  }

  // Dışbükey uç köşede şerit, kenar doğrultusunda uzatılır (yarı-düzlem bandı gibi). Uzantı
  // uzunluğu, bandın parselle kesişiminin yalnızca köşeye bitişik bileşeninin kapsadığı kadardır
  // (başka parçalara taşmaz); çıkarılan şekil kırpılmamış dikdörtgendir (kenar çakışması olmasın).
  const addExtension = (v: Point, dir: Point, nm: Point, d: number): void => {
    const far: Point = [v[0] + dir[0] * extendLen, v[1] + dir[1] * extendLen];
    const full: Point[] = [v, far, [far[0] + nm[0] * d, far[1] + nm[1] * d], [v[0] + nm[0] * d, v[1] + nm[1] * d]];
    let reach = 0;
    for (const poly of polygonClipping.intersection([parcelRing], [full])) {
      const outer = poly[0];
      if (!outer || !outer.some((q) => Math.hypot(q[0] - v[0], q[1] - v[1]) <= 1e-6)) continue;
      for (const q of outer) reach = Math.max(reach, (q[0] - v[0]) * dir[0] + (q[1] - v[1]) * dir[1]);
    }
    if (reach <= 0) return;
    const end: Point = [v[0] + dir[0] * (reach + EXTENSION_MARGIN_M), v[1] + dir[1] * (reach + EXTENSION_MARGIN_M)];
    removed.push([[v, end, [end[0] + nm[0] * d, end[1] + nm[1] * d], [v[0] + nm[0] * d, v[1] + nm[1] * d]]]);
  };
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const nm = normals[i];
    const d = ds[i];
    if (!a || !b || !nm || d === undefined || d <= 0) continue;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dir: Point = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    if (isConvexVertex[(i + 1) % n]) addExtension(b, dir, nm, d);
    if (isConvexVertex[i]) addExtension(a, [-dir[0], -dir[1]], nm, d);
  }

  for (let i = 0; i < n; i++) {
    const pi = (i + n - 1) % n;
    const v = pts[i];
    const d0 = ds[pi];
    const d1 = ds[i];
    if (!v || d0 === undefined || d1 === undefined || isConvexVertex[i]) continue;
    const prev = pts[pi];
    const next = pts[(i + 1) % n];
    if (!prev || !next) continue;
    const cross = (v[0] - prev[0]) * (next[1] - v[1]) - (v[1] - prev[1]) * (next[0] - v[0]);
    if (Math.abs(cross) <= D.comparisonEpsilon) continue;
    if (d0 > 0) removed.push([circumscribedDisc(v, d0)]);
    if (d1 > 0) removed.push([circumscribedDisc(v, d1)]);
  }

  if (removed.length === 0) return [[parcelRing]];
  return polygonClipping.difference([parcelRing], unionAll(removed));

}

/**
 * Kenar bazlı boolean-fark yapılaşma zarfı: parsel \ (çekme şeritleri ∪ içbükey köşe daireleri ∪
 * dışbükey köşe şerit uzantıları). Konkav parsellerde yarı-düzlem yöntemi gibi aşırı daralmaz; zarf birden
 * çok parçaya bölünebilir. Kenar i = köşe[i] -> köşe[i+1].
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
  const orientation = ccw ? 1 : -1;

  // Hassasiyet için bbox min'e göre ötele.
  let minX = Infinity;
  let minY = Infinity;
  for (const c of localCoords) {
    if (c[0] < minX) minX = c[0];
    if (c[1] < minY) minY = c[1];
  }
  const pts: Point[] = localCoords.map((c): Point => [c[0] - minX, c[1] - minY]);

  const setbackByEdge = new Map<number, number>();
  for (const s of edgeSetbacks) setbackByEdge.set(s.edgeIndex, s.setbackM);

  const ds: number[] = [];
  const normals: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    if (!a || !b) throw new Error(`Kenar ${i} eksik`);
    const d = setbackByEdge.get(i);
    if (d === undefined) throw new Error(`Kenar ${i} için çekme mesafesi verilmemiş`);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len <= 0) throw new Error(`Kenar ${i} dejenere (uzunluk 0)`);
    ds.push(d);
    normals.push(ccw ? [-dy / len, dx / len] : [dy / len, -dx / len]);
  }

  // polygon-clipping nadiren (neredeyse çakışık kenarlarda) hata verebilir: sabit, belirleyici
  // küçük kaydırmalarla yeniden dene; hepsi başarısız olursa yarı-düzlem sonucuna düş.
  let result: polygonClipping.MultiPolygon | null = null;
  let attempts = 0;
  for (let attempt = 0; attempt < RETRY_SHIFTS && result === null; attempt++) {
    attempts++;
    const sh = attempt * RETRY_SHIFT_STEP;
    try {
      const shifted = pts.map((p): Point => [p[0] + sh, p[1] + sh]);
      const r = booleanEnvelope(shifted, normals, ds, orientation);
      result = r.map((poly) => poly.map((ring) => ring.map((q): Point => [q[0] - sh, q[1] - sh])));
    } catch {
      result = null;
    }
  }
  const method: EnvelopeResult['method'] =
    result === null ? 'halfplane-fallback' : attempts > 1 ? 'boolean-retry' : 'boolean';
  if (result === null) {
    const hp = computeHalfPlaneEnvelope(localCoords, edgeSetbacks);
    result = hp.polygon.length >= 3 ? [[hp.polygon.map((q): Point => [q[0] - minX, q[1] - minY])]] : [];
  }

  const parts: { ring: Point[]; area: number }[] = [];
  for (const poly of result) {
    const outer = poly[0];
    if (!outer) continue;
    const ring = dedupe(outer.map((p): Point => [p[0] + minX, p[1] + minY]));
    if (ring.length < 3) continue;
    let area = polygonArea(ring);
    for (let h = 1; h < poly.length; h++) {
      const hole = poly[h];
      if (hole) area -= polygonArea(hole);
    }
    if (area < Math.max(D.comparisonEpsilon, MIN_PART_AREA_M2)) continue;
    parts.push({ ring, area });
  }
  parts.sort((x, y) => y.area - x.area);

  const areaM2 = parts.reduce((s, p) => s + p.area, 0);
  const ok = parts.length > 0;
  const audit: AuditStep[] = [
    {
      ruleId: 'geometry.envelope',
      clause: 'PAİY Md. 23',
      description: ok
        ? 'Çekme mesafeleri sonrası yapılaşma zarfı hesaplandı'
        : 'Çekme mesafeleri sonrası yapılaşma zarfı kalmıyor',
      formula: ok ? `Σ(xᵢ·yᵢ₊₁ − xᵢ₊₁·yᵢ)/2 = ${round2(areaM2)}` : 'zarf alanı = 0',
      result: round2(areaM2),
      unit: 'm2',
      status: ok ? 'pass' : 'fail',
      overrideApplied: false,
    },
  ];
  if (method === 'halfplane-fallback') {
    audit.push({
      ruleId: 'geometry.envelope-method',
      clause: 'PAİY Md. 23',
      description:
        'Boolean zarf hesabı sayısal olarak kararsız kaldı; yarı-düzlem yöntemine düşüldü (konkav parselde zarf olması gerekenden dar olabilir)',
      formula: `deneme sayısı = ${attempts}`,
      result: attempts,
      unit: 'adet',
      status: 'warning',
      overrideApplied: false,
    });
  }
  const rings = parts.map((p) => p.ring);
  return { polygon: rings[0] ?? [], parts: rings, areaM2: ok ? areaM2 : 0, method, audit };
}
