import { describe, it, expect } from 'vitest';
import type { Point } from '../../engine';
import {
  computeBBox,
  concaveVertexIndices,
  edgeLabels,
  fitViewBox,
  niceScaleLength,
  significantConcaveIndices,
  toScreen,
} from '../canvas/canvas-geometry';

function pointInPolygon(p: Point, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (!a || !b) continue;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

function signedArea(poly: readonly Point[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (a && b) s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

/** Düzensiz, yıldız biçimli (basit) 12 köşeli parsel, kısa kenarlı. */
function twelveGon(): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const r = i % 2 === 0 ? 14 : 9 + (i % 3);
    pts.push([100 + r * Math.cos(ang), 200 + r * Math.sin(ang)]);
  }
  return pts;
}

describe('niceScaleLength', () => {
  it('görünür genişliğin ~%20sine en yakın 1/2/5×10^n', () => {
    expect(niceScaleLength(100)).toBe(20);
    expect(niceScaleLength(37)).toBe(5);
    expect(niceScaleLength(4)).toBe(1);
  });
});

describe('computeBBox / fitViewBox / toScreen', () => {
  const rect: Point[] = [
    [10, 5],
    [30, 5],
    [30, 35],
    [10, 35],
  ];

  it('bbox', () => {
    expect(computeBBox(rect)).toEqual({ minX: 10, minY: 5, maxX: 30, maxY: 35 });
  });

  it('fitViewBox pad 0.18 ile 20x30 -> w = 20*1.36', () => {
    const vb = fitViewBox({ minX: 0, minY: 0, maxX: 20, maxY: 30 }, 0.18);
    expect(vb.w).toBeCloseTo(20 * 1.36, 9);
    expect(vb.h).toBeCloseTo(30 * 1.36, 9);
    expect(vb.x).toBeCloseTo(-20 * 0.18, 9);
    expect(vb.y).toBeCloseTo(-30 * 0.18, 9);
  });

  it('toScreen y eksenini ters çevirir', () => {
    const s = toScreen(rect, computeBBox(rect));
    expect(s[0]).toEqual([0, 30]);
    expect(s[2]).toEqual([20, 0]);
  });
});

describe('edgeLabels', () => {
  it('dikdörtgende kenar uzunlukları doğru', () => {
    const rect: Point[] = [
      [0, 0],
      [20, 0],
      [20, 30],
      [0, 30],
    ];
    const screen = toScreen(rect, computeBBox(rect));
    const labels = edgeLabels(screen, true);
    expect(labels.map((l) => l.lengthM)).toEqual([20, 30, 20, 30]);
    expect(labels.map((l) => l.edgeIndex)).toEqual([0, 1, 2, 3]);
  });

  for (const flip of [false, true]) {
    it(`12 köşeli parselde 12 kayıt, açılar -90..90, outward dışarıda (${flip ? 'CW' : 'CCW'})`, () => {
      const local = flip ? twelveGon().reverse() : twelveGon();
      const ccw = signedArea(local) > 0;
      expect(ccw).toBe(!flip);
      const screen = toScreen(local, computeBBox(local));
      const labels = edgeLabels(screen, ccw);
      expect(labels).toHaveLength(12);
      for (const l of labels) {
        expect(l.angleDeg).toBeGreaterThanOrEqual(-90);
        expect(l.angleDeg).toBeLessThanOrEqual(90);
        expect(Math.hypot(l.outward[0], l.outward[1])).toBeCloseTo(1, 9);
        const probe: Point = [l.mid[0] + l.outward[0] * 0.01, l.mid[1] + l.outward[1] * 0.01];
        expect(pointInPolygon(probe, screen)).toBe(false);
        const inner: Point = [l.mid[0] - l.outward[0] * 0.01, l.mid[1] - l.outward[1] * 0.01];
        expect(pointInPolygon(inner, screen)).toBe(true);
      }
    });
  }
});

describe('concaveVertexIndices', () => {
  const L: Point[] = [
    [0, 0],
    [20, 0],
    [20, 10],
    [10, 10],
    [10, 20],
    [0, 20],
  ];

  it('L-parselde yalnızca iç köşe', () => {
    expect(concaveVertexIndices(L)).toEqual([3]);
    expect(concaveVertexIndices([...L].reverse())).toHaveLength(1);
  });

  it('konveks dikdörtgende boş', () => {
    expect(
      concaveVertexIndices([
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ]),
    ).toEqual([]);
  });
});

describe('significantConcaveIndices', () => {
  const L: Point[] = [
    [0, 0],
    [20, 0],
    [20, 10],
    [10, 10],
    [10, 20],
    [0, 20],
  ];

  it('L-parselde keskin iç köşe işaretlenir', () => {
    expect(significantConcaveIndices(L, 10)).toEqual([3]);
  });

  it('5° adımlı içbükey yay yaklaşımında işaret yok', () => {
    const half = (35 * Math.PI) / 180;
    const r = 20 / Math.sin(half);
    const cy = 20 + r * Math.cos(half);
    const poly: Point[] = [
      [0, 0],
      [40, 0],
    ];
    for (let k = 0; k <= 14; k++) {
      const t = half - (k * (5 * Math.PI)) / 180;
      poly.push([20 + r * Math.sin(t), cy - r * Math.cos(t)]);
    }
    expect(concaveVertexIndices(poly).length).toBeGreaterThan(5);
    expect(significantConcaveIndices(poly, 10)).toEqual([]);
  });
});
