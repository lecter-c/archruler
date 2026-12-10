import { describe, it, expect } from 'vitest';
import {
  concaveVertexCount,
  isConvexPolygon,
  computeBuildableEnvelope,
  computeHalfPlaneEnvelope,
  polygonArea,
  polygonSignedArea,
  toLocalMetric,
  type Point,
} from '../rules/geometry';

function bbox(poly: Point[]): { minX: number; maxX: number; minY: number; maxY: number } {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

describe('geometry', () => {
  it('Shoelace alanı: CCW pozitif, CW negatif', () => {
    const ccw: Point[] = [[0, 0], [4, 0], [4, 3], [0, 3]];
    expect(polygonSignedArea(ccw)).toBe(12);
    expect(polygonSignedArea([...ccw].reverse())).toBe(-12);
    expect(polygonArea([...ccw].reverse())).toBe(12);
  });

  it('metric_xy aynen döner', () => {
    const c: Point[] = [[1, 2], [3, 4], [5, 1]];
    expect(toLocalMetric(c, 'metric_xy')).toEqual(c);
  });

  it('wgs84 küçük kare yaklaşık metrik alan (111.32 m x 85.28 m)', () => {
    const lng = 32;
    const lat = 40;
    const h = 0.0005;
    const sq: Point[] = [
      [lng - h, lat - h],
      [lng + h, lat - h],
      [lng + h, lat + h],
      [lng - h, lat + h],
    ];
    const local = toLocalMetric(sq, 'wgs84_lnglat');
    expect(polygonArea(local)).toBeCloseTo(9492.85, 0);
  });

  it('CW ve CCW aynı dikdörtgende aynı zarfı verir', () => {
    // CCW: alt 4, sağ 3, üst 2, sol 1
    const ccw: Point[] = [[0, 0], [20, 0], [20, 10], [0, 10]];
    const rCcw = computeBuildableEnvelope(ccw, [
      { edgeIndex: 0, setbackM: 4 },
      { edgeIndex: 1, setbackM: 3 },
      { edgeIndex: 2, setbackM: 2 },
      { edgeIndex: 3, setbackM: 1 },
    ]);
    // CW: sol(0) 1, üst(1) 2, sağ(2) 3, alt(3) 4
    const cw: Point[] = [[0, 0], [0, 10], [20, 10], [20, 0]];
    const rCw = computeBuildableEnvelope(cw, [
      { edgeIndex: 0, setbackM: 1 },
      { edgeIndex: 1, setbackM: 2 },
      { edgeIndex: 2, setbackM: 3 },
      { edgeIndex: 3, setbackM: 4 },
    ]);
    // x: 1..17 (16), y: 4..8 (4) => 64
    expect(rCcw.areaM2).toBeCloseTo(64, 9);
    expect(rCw.areaM2).toBeCloseTo(64, 9);
    const b1 = bbox(rCcw.polygon);
    const b2 = bbox(rCw.polygon);
    expect(b1.minX).toBeCloseTo(1, 9);
    expect(b1.maxX).toBeCloseTo(17, 9);
    expect(b1.minY).toBeCloseTo(4, 9);
    expect(b1.maxY).toBeCloseTo(8, 9);
    expect(b2.minX).toBeCloseTo(b1.minX, 9);
    expect(b2.maxX).toBeCloseTo(b1.maxX, 9);
    expect(b2.minY).toBeCloseTo(b1.minY, 9);
    expect(b2.maxY).toBeCloseTo(b1.maxY, 9);
  });

  it('yamuk parselde kenar bazlı çekme, köşeler keskin', () => {
    // (0,0),(20,0),(10,10),(0,10); eğik kenar x+y=20. Çekmeler: alt 1, eğik √2, üst 1, sol 1
    // Zarf: x>=1, 1<=y<=9, x+y<=18 => köşeler (1,1),(17,1),(9,9),(1,9); alan (16+8)/2*8 = 96
    const trap: Point[] = [[0, 0], [20, 0], [10, 10], [0, 10]];
    const r = computeBuildableEnvelope(trap, [
      { edgeIndex: 0, setbackM: 1 },
      { edgeIndex: 1, setbackM: Math.SQRT2 },
      { edgeIndex: 2, setbackM: 1 },
      { edgeIndex: 3, setbackM: 1 },
    ]);
    expect(r.polygon).toHaveLength(4);
    expect(r.areaM2).toBeCloseTo(96, 6);
    const expected: Point[] = [[1, 1], [17, 1], [9, 9], [1, 9]];
    for (const e of expected) {
      const found = r.polygon.some((p) => Math.abs(p[0] - e[0]) < 1e-6 && Math.abs(p[1] - e[1]) < 1e-6);
      expect(found).toBe(true);
    }
  });

  it('farklı kenarlara farklı çekme uygulanır', () => {
    const rect: Point[] = [[0, 0], [30, 0], [30, 20], [0, 20]];
    const r = computeBuildableEnvelope(rect, [
      { edgeIndex: 0, setbackM: 5 },
      { edgeIndex: 1, setbackM: 2 },
      { edgeIndex: 2, setbackM: 4 },
      { edgeIndex: 3, setbackM: 0 },
    ]);
    // x: 0..28 (28), y: 5..16 (11) => 308
    expect(r.areaM2).toBeCloseTo(308, 9);
    expect(r.audit[0]?.status).toBe('pass');
  });

  it('çöken zarf boş poligon ve fail audit verir', () => {
    const rect: Point[] = [[0, 0], [6, 0], [6, 30], [0, 30]];
    const r = computeBuildableEnvelope(rect, [
      { edgeIndex: 0, setbackM: 5 },
      { edgeIndex: 1, setbackM: 3 },
      { edgeIndex: 2, setbackM: 3 },
      { edgeIndex: 3, setbackM: 3 },
    ]);
    expect(r.polygon).toEqual([]);
    expect(r.areaM2).toBe(0);
    expect(r.audit[0]?.status).toBe('fail');
    expect(r.audit[0]?.ruleId).toBe('geometry.envelope');
  });

  it('dejenere (uzunluk 0) kenarda hata fırlatır', () => {
    const bad: Point[] = [[0, 0], [0, 0], [5, 0], [5, 5]];
    expect(() =>
      computeBuildableEnvelope(bad, [
        { edgeIndex: 0, setbackM: 0 },
        { edgeIndex: 1, setbackM: 0 },
        { edgeIndex: 2, setbackM: 0 },
        { edgeIndex: 3, setbackM: 0 },
      ]),
    ).toThrow();
  });
});

describe('konvekslik', () => {
  const sq: Point[] = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const L: Point[] = [[0, 0], [20, 0], [20, 10], [10, 10], [10, 20], [0, 20]];

  it('kare CCW ve CW konveks', () => {
    expect(isConvexPolygon(sq)).toBe(true);
    expect(isConvexPolygon([...sq].reverse())).toBe(true);
  });

  it('L-şekli konveks değil, 1 konkav köşe (CCW ve CW)', () => {
    expect(isConvexPolygon(L)).toBe(false);
    expect(concaveVertexCount(L)).toBe(1);
    expect(concaveVertexCount([...L].reverse())).toBe(1);
  });

  it('ara noktası doğrusal kare konveks', () => {
    const p: Point[] = [[0, 0], [5, 0], [10, 0], [10, 10], [0, 10]];
    expect(isConvexPolygon(p)).toBe(true);
    expect(concaveVertexCount(p)).toBe(0);
  });
});

function uniform(d: number, n: number): { edgeIndex: number; setbackM: number }[] {
  return Array.from({ length: n }, (_, i) => ({ edgeIndex: i, setbackM: d }));
}

function convexHull(points: Point[]): Point[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Point, a: Point, b: Point): number =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Point[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Point[] = [];
  for (const p of [...pts].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

describe('computeBuildableEnvelope (boolean fark)', () => {
  it('özellik: 200 konveks çokgende yarı-düzlem yöntemiyle alan farkı <= 0.01 m2', () => {
    let seed = 12345;
    const rnd = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let checked = 0;
    let fallbacks = 0;
    for (let t = 0; t < 200; t++) {
      const k = 5 + Math.floor(rnd() * 8);
      const raw: Point[] = [];
      for (let i = 0; i < k; i++) {
        const ang = rnd() * 2 * Math.PI;
        const rad = 30 + rnd() * 20;
        raw.push([rad * Math.cos(ang), rad * Math.sin(ang)]);
      }
      const hull = convexHull(raw);
      if (hull.length < 3) continue;
      const sb = hull.map((_, i) => ({ edgeIndex: i, setbackM: rnd() < 0.3 ? 0 : rnd() * 6 }));
      const a = computeBuildableEnvelope(hull, sb);
      const b = computeHalfPlaneEnvelope(hull, sb);
      expect(Math.abs(a.areaM2 - b.areaM2)).toBeLessThanOrEqual(0.01);
      if (a.method === 'halfplane-fallback') fallbacks++;
      checked++;
    }
    expect(checked).toBeGreaterThan(150);
    expect(fallbacks).toBe(0);
  });

  it('dikdörtgen ve yamuk eski yöntemle aynı', () => {
    const rect: Point[] = [[0, 0], [20, 0], [20, 30], [0, 30]];
    const sb = [
      { edgeIndex: 0, setbackM: 5 },
      { edgeIndex: 1, setbackM: 3 },
      { edgeIndex: 2, setbackM: 2 },
      { edgeIndex: 3, setbackM: 3 },
    ];
    expect(computeBuildableEnvelope(rect, sb).areaM2).toBeCloseTo(computeHalfPlaneEnvelope(rect, sb).areaM2, 6);
    expect(computeBuildableEnvelope(rect, sb).areaM2).toBeCloseTo(14 * 23, 6);
    const trap: Point[] = [[0, 0], [30, 0], [24, 20], [6, 20]];
    const sb2 = uniform(3, 4);
    expect(Math.abs(computeBuildableEnvelope(trap, sb2).areaM2 - computeHalfPlaneEnvelope(trap, sb2).areaM2)).toBeLessThanOrEqual(0.01);
  });

  it('L-parsel d=3: analitik alan (iç köşede çeyrek daire)', () => {
    // Çekme sonrası keskin L: x 3..17,y 3..7 (14*4=56) + x 3..7,y 7..17 (4*10=40) = 96 (yarı-düzlem sonucu).
    // Gerçek zarfta içbükey köşe (10,10) etrafında r=3 daire kesilir; [7,10]x[7,10] karesi (9 m2)
    // çeyrek daire (9π/4) hariç zarfa geri eklenir: exact = 96 + 9 - 9π/4.
    const L: Point[] = [[0, 0], [20, 0], [20, 10], [10, 10], [10, 20], [0, 20]];
    const exact = 96 + 9 - (9 * Math.PI) / 4;
    const r = computeBuildableEnvelope(L, uniform(3, 6));
    expect(r.areaM2).toBeGreaterThanOrEqual(exact - 0.01);
    expect(r.areaM2).toBeLessThanOrEqual(exact);
    expect(r.areaM2).toBeGreaterThan(computeHalfPlaneEnvelope(L, uniform(3, 6)).areaM2);
    expect(r.parts.length).toBe(1);
  });

  it('dar boyunlu halter parsel iki parçaya bölünür', () => {
    const dumbbell: Point[] = [
      [0, 0], [10, 0], [10, 4], [14, 4], [14, 0], [24, 0],
      [24, 10], [14, 10], [14, 6], [10, 6], [10, 10], [0, 10],
    ];
    const r = computeBuildableEnvelope(dumbbell, uniform(2.5, 12));
    expect(r.parts.length).toBe(2);
    const sum = r.parts.reduce((s, p) => s + polygonArea(p), 0);
    expect(r.areaM2).toBeCloseTo(sum, 6);
    expect(r.areaM2).toBeGreaterThan(50);
    expect(r.areaM2).toBeLessThan(51); // boyun köşelerindeki daire kavisleri kareyi hafif şişirir
    expect(polygonArea(r.polygon)).toBeCloseTo(Math.max(...r.parts.map((p) => polygonArea(p))), 9);
  });

  it('çöken zarf: parts boş, alan 0', () => {
    const sq: Point[] = [[0, 0], [4, 0], [4, 4], [0, 4]];
    const r = computeBuildableEnvelope(sq, uniform(3, 4));
    expect(r.parts).toEqual([]);
    expect(r.polygon).toEqual([]);
    expect(r.areaM2).toBe(0);
    expect(r.audit[0]?.status).toBe('fail');
  });
});
