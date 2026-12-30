import { describe, it, expect } from 'vitest';
import { evaluateCompliance } from '../rules/evaluator';
import { programOf, rectParcel, zoningOf } from './fixtures';

const filled = { plannedFootprintM2: 50, units: [{ unitId: 'U1', floorNumber: 1, netAreaM2: 80, grossEmsalAreaM2: 100 }] };
const find = (r: ReturnType<typeof evaluateCompliance>, id: string) => r.auditTrail.find((a) => a.ruleId === id);

describe('Yençok kontrolü', () => {
  it('yençok geçer', () => {
    const r = evaluateCompliance({
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf({ maxFloors: 4, yencokM: 15.5 }),
      program: programOf({ plannedFloors: 4, plannedHeightM: 15.0, ...filled }),
    });
    const s = find(r, 'height.yencok');
    expect(s?.status).toBe('pass');
    expect(s?.formula).toBe('15 ≤ 15.5');
    expect(s?.clause).toBe('PAİY Yençok (imar planı)');
    expect(s?.unit).toBe('m');
    expect(r.isCompliant).toBe(true);
  });

  it('yençok aşar', () => {
    const r = evaluateCompliance({
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf({ maxFloors: 4, yencokM: 12.5 }),
      program: programOf({ plannedFloors: 4, plannedHeightM: 14.0 }),
    });
    const s = find(r, 'height.yencok');
    expect(s?.status).toBe('fail');
    expect(s?.formula).toBe('14 > 12.5');
    expect(r.isCompliant).toBe(false);
  });

  it('yükseklik yoksa uyarı adımı; yençok yoksa adım yok', () => {
    const a = evaluateCompliance({
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf({ maxFloors: 4, yencokM: 12.5 }),
      program: programOf({ plannedFloors: 4 }),
    });
    const b = evaluateCompliance({
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf({ maxFloors: 4, yencokM: null }),
      program: programOf({ plannedFloors: 4, plannedHeightM: 14 }),
    });
    expect(find(a, 'height.yencok')?.status).toBe('warning');
    expect(find(b, 'height.yencok')).toBeUndefined();
  });
});

describe('Konkav parsel uyarısı', () => {
  const lParcel = () => ({
    ...rectParcel({ w: 20, d: 20 }),
    polygonCoordinates: [
      [0, 0],
      [20, 0],
      [20, 10],
      [10, 10],
      [10, 20],
      [0, 20],
    ] as [number, number][],
    grossAreaM2: 300,
    edges: [0, 1, 2, 3, 4, 5].map((i) => ({ edgeIndex: i, role: 'side_neighbor' as const })),
  });

  it('L-parsel: geometry.convexity warning, parcelIsConvex false, isCompliant etkilenmez', () => {
    const r = evaluateCompliance({
      parcel: lParcel(),
      zoning: zoningOf({ maxFloors: 4 }),
      program: programOf({ plannedFloors: 4, ...filled }),
    });
    const s = find(r, 'geometry.convexity');
    expect(s?.status).toBe('pass');
    expect(s?.clause).toBe('PAİY Md. 23');
    expect(s?.result).toBe(1);
    expect(s?.unit).toBe('adet');
    expect(s?.formula).toBe('konkav köşe sayısı = 1');
    expect(s?.overrideApplied).toBe(false);
    expect(r.parcelIsConvex).toBe(false);
    expect(r.auditTrail.some((a) => a.status === 'fail')).toBe(false);
    expect(r.isCompliant).toBe(true);
  });

  it('dikdörtgen: adım yok, parcelIsConvex true', () => {
    const r = evaluateCompliance({
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf({ maxFloors: 4 }),
      program: programOf({ plannedFloors: 4 }),
    });
    expect(find(r, 'geometry.convexity')).toBeUndefined();
    expect(r.parcelIsConvex).toBe(true);
  });
});
