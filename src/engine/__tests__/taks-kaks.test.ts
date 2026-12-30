import { describe, it, expect } from 'vitest';
import { computeTaksKaks } from '../rules/taks-kaks';
import { rectParcel, zoningOf } from './fixtures';

describe('computeTaksKaks', () => {
  it('net alan, TAKS ve KAKS hesabı (terkli parsel)', () => {
    const r = computeTaksKaks({
      parcel: rectParcel({ w: 25, d: 40, abandonmentAreaM2: 150 }),
      zoning: zoningOf({ taks: 0.4, kaks: 1.2 }),
      buildableEnvelopeAreaM2: 608,
      plannedFootprintM2: 300,
    });
    expect(r.netAreaM2).toBe(850);
    expect(r.maxTaksAreaM2).toBeCloseTo(340, 9);
    expect(r.effectiveMaxFootprintM2).toBeCloseTo(340, 9);
    expect(r.maxEmsalAreaM2).toBeCloseTo(1020, 9);
    expect(r.audit.find((a) => a.ruleId === 'taks.footprint')?.status).toBe('pass');
  });

  it('zarf TAKS alanından küçükse etkin sınır zarf', () => {
    const r = computeTaksKaks({
      parcel: rectParcel({ w: 20, d: 25 }),
      zoning: zoningOf({ taks: 0.5 }),
      buildableEnvelopeAreaM2: 204,
      plannedFootprintM2: 100,
    });
    expect(r.maxTaksAreaM2).toBeCloseTo(250, 9);
    expect(r.effectiveMaxFootprintM2).toBe(204);
    expect(r.audit.find((a) => a.ruleId === 'taks.footprint')?.description).toContain('yapılaşma zarfı belirleyici');
  });

  it('taks null ise ayrık nizam yasal üst sınır 0.4', () => {
    const r = computeTaksKaks({
      parcel: rectParcel({ w: 20, d: 25 }),
      zoning: zoningOf({ taks: null }),
      buildableEnvelopeAreaM2: 300,
      plannedFootprintM2: 100,
    });
    expect(r.maxTaksAreaM2).toBeCloseTo(200, 9);
    expect(r.effectiveMaxFootprintM2).toBeCloseTo(200, 9);
    expect(r.audit.find((a) => a.ruleId === 'taks.ratio')?.result).toBe(200);
  });

  it('planlanan taban alanı sınırı aşarsa fail', () => {
    const r = computeTaksKaks({
      parcel: rectParcel({ w: 20, d: 25 }),
      zoning: zoningOf({ taks: 0.5 }),
      buildableEnvelopeAreaM2: 400,
      plannedFootprintM2: 251,
    });
    expect(r.audit.find((a) => a.ruleId === 'taks.footprint')?.status).toBe('fail');
  });

  it('net alan <= 0 ise hata fırlatır', () => {
    expect(() =>
      computeTaksKaks({
        parcel: rectParcel({ w: 10, d: 10, abandonmentAreaM2: 100 }),
        zoning: zoningOf(),
        buildableEnvelopeAreaM2: 0,
        plannedFootprintM2: 0,
      }),
    ).toThrow();
  });
});
