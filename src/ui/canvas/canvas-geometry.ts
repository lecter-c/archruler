import { PAIY_DEFAULTS, type Point } from '../../engine';

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EdgeLabel {
  edgeIndex: number;
  mid: Point;
  angleDeg: number;
  lengthM: number;
  /** Birim vektör, parselin dışını gösterir (ekran koordinatında). */
  outward: Point;
}

export function computeBBox(points: readonly Point[]): BBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX, minY, maxX, maxY };
}

/** Yerel metrik → ekran: X = x − minX, Y = maxY − y (kuzey yukarı). */
export function toScreen(points: readonly Point[], bbox: BBox): Point[] {
  return points.map((p): Point => [p[0] - bbox.minX, bbox.maxY - p[1]]);
}

export function fitViewBox(bbox: BBox, padRatio: number): ViewBox {
  const bw = bbox.maxX - bbox.minX;
  const bh = bbox.maxY - bbox.minY;
  return {
    x: bbox.minX - bw * padRatio,
    y: bbox.minY - bh * padRatio,
    w: bw * (1 + 2 * padRatio),
    h: bh * (1 + 2 * padRatio),
  };
}

/** Görünür genişliğin ~%20'sine en yakın 1/2/5 × 10ⁿ değeri. */
export function niceScaleLength(visibleWidthM: number): number {
  if (!(visibleWidthM > 0) || !Number.isFinite(visibleWidthM)) return 1;
  const target = visibleWidthM * 0.2;
  const exp = Math.floor(Math.log10(target));
  let best = 1;
  let bestDiff = Infinity;
  for (let e = exp - 1; e <= exp + 1; e++) {
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** e;
      const d = Math.abs(v - target);
      if (d < bestDiff) {
        bestDiff = d;
        best = v;
      }
    }
  }
  // Kayan nokta artıklarını temizle (ör. 0.1*3).
  return Number(best.toPrecision(6));
}

/**
 * Her kenar için etiket konumu. `screenPoly` ekran koordinatındadır (Y ters çevrilmiş);
 * `ccwInLocal` yerel metrik düzlemdeki yönelimdir. Açı okunur yönde (−90..90).
 */
export function edgeLabels(screenPoly: readonly Point[], ccwInLocal: boolean): EdgeLabel[] {
  const n = screenPoly.length;
  const out: EdgeLabel[] = [];
  for (let i = 0; i < n; i++) {
    const a = screenPoly[i];
    const b = screenPoly[(i + 1) % n];
    if (!a || !b) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    // Ekranda Y ters: yerel CCW → ekranda saat yönü → dış normal (−dy, dx).
    const sign = ccwInLocal ? 1 : -1;
    const outward: Point = len > 0 ? [(-dy * sign) / len, (dx * sign) / len] : [0, -1];
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (angle > 90) angle -= 180;
    else if (angle < -90) angle += 180;
    out.push({
      edgeIndex: i,
      mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      angleDeg: angle,
      lengthM: len,
      outward,
    });
  }
  return out;
}

/**
 * Konkav (içbükey) köşe indeksleri: çapraz çarpım işareti poligonun genel yönelimine ters olan köşeler.
 * Motorun `concaveVertexCount` mantığıyla aynı eşik.
 */
export function concaveVertexIndices(points: readonly Point[]): number[] {
  const n = points.length;
  if (n < 4) return [];
  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    if (a && b) area2 += a[0] * b[1] - b[0] * a[1];
  }
  const orientation = Math.sign(area2);
  if (orientation === 0) return [];
  const res: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = points[(i + n - 1) % n];
    const b = points[i];
    const c = points[(i + 1) % n];
    if (!a || !b || !c) continue;
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) <= PAIY_DEFAULTS.comparisonEpsilon) continue;
    if (Math.sign(cross) !== orientation) res.push(i);
  }
  return res;
}

/** Konkav köşelerden kırılma açısı (iç açı − 180°) `minDeg` veya üstü olanlar. */
export function significantConcaveIndices(points: readonly Point[], minDeg: number): number[] {
  const n = points.length;
  return concaveVertexIndices(points).filter((i) => {
    const a = points[(i + n - 1) % n];
    const b = points[i];
    const c = points[(i + 1) % n];
    if (!a || !b || !c) return false;
    const v1x = b[0] - a[0];
    const v1y = b[1] - a[1];
    const v2x = c[0] - b[0];
    const v2y = c[1] - b[1];
    const turn = Math.abs(Math.atan2(v1x * v2y - v1y * v2x, v1x * v2x + v1y * v2y));
    return (turn * 180) / Math.PI >= minDeg;
  });
}

export function signedAreaOf(points: readonly Point[]): number {
  let s = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a && b) s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

function edgeDirection(poly: readonly Point[], i: number): number {
  const a = poly[i];
  const b = poly[(i + 1) % poly.length];
  if (!a || !b) return 0;
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

/** İki ardışık kenar arasındaki işaretsiz kırılma açısı (derece, 0 = düz devam). */
export function turnAngleDeg(poly: readonly Point[], i: number, j: number): number {
  let d = Math.abs(edgeDirection(poly, i) - edgeDirection(poly, j));
  if (d > Math.PI) d = 2 * Math.PI - d;
  return (d * 180) / Math.PI;
}

/**
 * Seed kenarından iki yöne yürüyerek kırılma açısı `maxTurnDeg` veya altında kalan
 * komşuları zincire ekler. Sonuç sıralıdır; tüm halka eklenirse durur.
 */
export function chainEdges(localPoly: readonly Point[], seed: number, maxTurnDeg: number): number[] {
  const n = localPoly.length;
  if (n === 0 || seed < 0 || seed >= n) return [];
  const set = new Set<number>([seed]);
  let cur = seed;
  while (set.size < n) {
    const next = (cur + 1) % n;
    if (set.has(next) || turnAngleDeg(localPoly, cur, next) > maxTurnDeg) break;
    set.add(next);
    cur = next;
  }
  cur = seed;
  while (set.size < n) {
    const prev = (cur + n - 1) % n;
    if (set.has(prev) || turnAngleDeg(localPoly, prev, cur) > maxTurnDeg) break;
    set.add(prev);
    cur = prev;
  }
  return [...set].sort((a, b) => a - b);
}

/** [0,2,3,4,10] → "#0, #2–#4, #10" */
export function formatEdgeRanges(indices: readonly number[]): string {
  return edgeRangeParts(indices).join(', ');
}

export function edgeRangeParts(indices: readonly number[]): string[] {
  const sorted = [...new Set(indices)].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    const start = sorted[i] as number;
    let end = start;
    while (i + 1 < sorted.length && (sorted[i + 1] as number) === end + 1) {
      i += 1;
      end = sorted[i] as number;
    }
    if (end - start >= 2) parts.push(`#${start}–#${end}`);
    else for (let k = start; k <= end; k++) parts.push(`#${k}`);
    i += 1;
  }
  return parts;
}
