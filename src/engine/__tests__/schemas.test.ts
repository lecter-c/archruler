import { describe, it, expect } from 'vitest';
import { ZodError } from 'zod';
import { ParcelSchema, ZoningRulesSchema, BuildingProgramSchema, SourcedNumberSchema } from '../schemas';
import { PAIY_DEFAULTS } from '../rules/paiy-defaults';
import { round2 } from '../rules/round';
import { rectParcel, zoningOf } from './fixtures';

describe('round2', () => {
  it('-0 değerini 0 yapar', () => {
    expect(Object.is(round2(-0), 0)).toBe(true);
    expect(Object.is(round2(-0.001), 0)).toBe(true);
  });
  it('yarım değerleri yukarı yuvarlar (1.005, 2.675)', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(2.675)).toBe(2.68);
  });
  it('normal değerler', () => {
    expect(round2(3.14159)).toBe(3.14);
    expect(round2(5)).toBe(5);
  });
});

describe('ParcelSchema', () => {
  it('kapalı poligonun son noktasını atar', () => {
    const p = rectParcel({ w: 10, d: 10 });
    const closed = { ...p, polygonCoordinates: [...p.polygonCoordinates, [0, 0] as [number, number]] };
    const parsed = ParcelSchema.parse(closed);
    expect(parsed.polygonCoordinates).toHaveLength(4);
  });
  it('normalize sonrası 3 noktadan azsa hata verir', () => {
    const p = rectParcel({ w: 10, d: 10 });
    expect(() =>
      ParcelSchema.parse({
        ...p,
        polygonCoordinates: [
          [0, 0],
          [1, 0],
          [0, 0],
        ],
        edges: [
          { edgeIndex: 0, role: 'front_road' },
          { edgeIndex: 1, role: 'side_neighbor' },
        ],
      }),
    ).toThrow(ZodError);
  });
  it('eksik edge kaydında ZodError', () => {
    const p = rectParcel({ w: 10, d: 10 });
    expect(() => ParcelSchema.parse({ ...p, edges: p.edges.slice(0, 3) })).toThrow(ZodError);
  });
  it('tekrarlı edgeIndex için ZodError', () => {
    const p = rectParcel({ w: 10, d: 10 });
    const edges = p.edges.map((e, i) => (i === 3 ? { ...e, edgeIndex: 0 } : e));
    expect(() => ParcelSchema.parse({ ...p, edges })).toThrow(ZodError);
  });
  it('kapalı poligonda edge sayısı normalize köşe sayısıyla eşleşmeli', () => {
    const p = rectParcel({ w: 10, d: 10 });
    const closed = { ...p, polygonCoordinates: [...p.polygonCoordinates, [0, 0] as [number, number]] };
    const parsed = ParcelSchema.parse(closed);
    expect(parsed.edges).toHaveLength(4);
  });
  it('abandonmentAreaM2 ve coordinateSystem default değerleri', () => {
    const { abandonmentAreaM2: _a, coordinateSystem: _c, ...rest } = rectParcel({ w: 10, d: 10 });
    const parsed = ParcelSchema.parse(rest);
    expect(parsed.abandonmentAreaM2).toBe(0);
    expect(parsed.coordinateSystem).toBe('metric_xy');
  });
});

describe('ZoningRulesSchema', () => {
  it('overrides ve specifiedSetbacksM tamamen verilmediğinde iç default\'lar uygulanır (prefault)', () => {
    const z = ZoningRulesSchema.parse(zoningOf());
    expect(z.overrides).toMatchObject({
      maxExemptionRatio: 0.3,
      balconyNetExemptionRatio: 0.15,
      socialFacilityMaxRatio: 0.05,
      socialFacilityMaxAreaM2: 1000,
      extraSetbackPerFloorAbove4M: 0.5,
      defaultFrontSetbackM: 5,
      defaultSideSetbackM: 3,
      defaultRearSetbackM: 3,
      allowRoofDuplex: true,
      maxCantileverDepthM: 1.5,
    });
    expect(z.specifiedSetbacksM).toEqual({ front: null, side: null, rear: null });
  });
  it('kısmi overrides eksik alanları doldurur', () => {
    const z = ZoningRulesSchema.parse(zoningOf({ overrides: { maxExemptionRatio: 0.2 } }));
    expect(z.overrides.maxExemptionRatio).toBe(0.2);
    expect(z.overrides.defaultFrontSetbackM).toBe(PAIY_DEFAULTS.defaultFrontSetbackM);
  });
  it('maxExemptionRatio üst sınırı aşarsa hata', () => {
    expect(() => ZoningRulesSchema.parse(zoningOf({ overrides: { maxExemptionRatio: 0.31 } }))).toThrow(ZodError);
  });
  it('taks 0 veya >1 reddedilir, null kabul edilir', () => {
    expect(() => ZoningRulesSchema.parse(zoningOf({ taks: 0 }))).toThrow(ZodError);
    expect(() => ZoningRulesSchema.parse(zoningOf({ taks: 1.2 }))).toThrow(ZodError);
    expect(ZoningRulesSchema.parse(zoningOf({ taks: null })).taks).toBeNull();
  });
});

describe('BuildingProgramSchema / SourcedNumberSchema', () => {
  it('havuz ve havuz dışı alanlar default 0', () => {
    const p = BuildingProgramSchema.parse({ plannedFloors: 3, plannedFootprintM2: 0, units: [] });
    expect(p.poolExemptAreasM2).toEqual({
      commonStairsAndElevatorsM2: 0,
      floorHallsM2: 0,
      socialFacilityM2: 0,
      otherPoolExemptM2: 0,
    });
    expect(p.nonPoolExemptAreasM2.basementParkingM2).toBe(0);
  });
  it('unit balkon default değerleri', () => {
    const p = BuildingProgramSchema.parse({
      plannedFloors: 1,
      plannedFootprintM2: 0,
      units: [{ unitId: 'a', floorNumber: 1, netAreaM2: 100, grossEmsalAreaM2: 120 }],
    });
    expect(p.units[0]?.openCantileverBalconyM2).toBe(0);
    expect(p.units[0]?.recessedBalconyM2).toBe(0);
  });
  it('SourcedNumber confirmedByUser default false', () => {
    expect(SourcedNumberSchema.parse({ value: 1, source: 'user_manual' }).confirmedByUser).toBe(false);
  });
});
