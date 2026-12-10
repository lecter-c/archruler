import { describe, it, expect } from 'vitest';
import {
  concaveVertexCount,
  isConvexPolygon,
  computeBuildableEnvelope,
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
