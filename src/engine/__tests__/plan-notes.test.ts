import { describe, it, expect } from 'vitest';
import { computeAuxiliary } from '../rules/auxiliary';
import { evaluateCompliance } from '../rules/evaluator';
import { ZoningRulesSchema } from '../schemas/zoning';
import {
  MUNICIPALITY_PRESETS,
  MunicipalityPresetSchema,
  TEYIT_UYARISI,
  applyMunicipalityPreset,
} from '../presets/municipality-presets';
import { PAIY_DEFAULTS } from '../rules/paiy-defaults';
import { programOf, rectParcel, zoningOf } from './fixtures';

const unit = (id: string, g: number, usage?: 'konut' | 'ticaret') => ({
  unitId: id,
  floorNumber: 1,
  netAreaM2: 50,
  grossEmsalAreaM2: g,
  ...(usage ? { usage } : {}),
});
const four70 = Array.from({ length: 4 }, (_, i) => unit(`U${i + 1}`, 70));
const aux = (units: ReturnType<typeof unit>[], overrides: Record<string, unknown> = {}) =>
  computeAuxiliary({ zoning: zoningOf({ overrides }), program: programOf({ units }), emsalConsumedM2: 0 });
const evalWith = (units: ReturnType<typeof unit>[], overrides: Record<string, unknown> = {}) =>
  evaluateCompliance({
    parcel: rectParcel({ w: 30, d: 40 }),
    zoning: zoningOf({ overrides }),
    program: programOf({ units }),
  });
const parkDemand = (r: ReturnType<typeof aux>) => r.audit.find((a) => a.ruleId === 'parking.demand')!;

describe('minParkingPerResidentialUnit', () => {
  it('dilim toplamını min ile bağlar', () => {
    const r = aux(four70, { minParkingPerResidentialUnit: 1 });
    expect(r.parking.requiredCarsExact).toBeCloseTo(4, 9);
    expect(r.parking.requiredCars).toBe(4);
    expect(parkDemand(r).overrideApplied).toBe(true);
    expect(parkDemand(r).formula).toContain('max(');
  });
  it('dilim büyükse değer değişmez', () => {
    const units = [unit('A', 200), unit('B', 200)]; // 2 x 2 = 4 > 2 x 1
    const r = aux(units, { minParkingPerResidentialUnit: 1 });
    expect(r.parking.requiredCars).toBe(4);
  });
  it('null → eski davranış', () => {
    const r = aux(four70);
    expect(r.parking.requiredCars).toBe(2); // 4/3 → 2
    expect(parkDemand(r).overrideApplied).toBe(false);
  });
  it('ticaret talebi ayrı eklenir', () => {
    const r = aux([...four70, unit('T', 80, 'ticaret')], { minParkingPerResidentialUnit: 1 });
    expect(r.parking.requiredCarsExact).toBeCloseTo(4 + 1.6, 9); // 80/50 = 1.6 > 1
  });
});

describe('parkingMinCarsPerCommercialUnit', () => {
  it('alt sınır bağlar: 30 m² ticaret → max(1, 0.6) = 1', () => {
    const r = aux([unit('T', 30, 'ticaret')]);
    expect(r.parking.requiredCarsExact).toBeCloseTo(1, 9);
    expect(parkDemand(r).formula).toContain('max(1, 30/50)');
  });
  it('alt sınır bağlamaz: 130 m² ticaret → max(1, 2.6) = 2.6 → 3', () => {
    const r = aux([unit('T', 130, 'ticaret')]);
    expect(r.parking.requiredCarsExact).toBeCloseTo(2.6, 9);
    expect(r.parking.requiredCars).toBe(3);
    expect(parkDemand(r).formula).toContain('max(1, 130/50)');
    expect(parkDemand(r).overrideApplied).toBe(false);
  });
  it('override: min 2 → 30 m² ticaret 2 araç, overrideApplied true', () => {
    const r = aux([unit('T', 30, 'ticaret')], { parkingMinCarsPerCommercialUnit: 2 });
    expect(r.parking.requiredCars).toBe(2);
    expect(parkDemand(r).overrideApplied).toBe(true);
  });
});

describe('minResidentialUnitGrossM2', () => {
  it('ihlal fail → isCompliant false', () => {
    const rep = evalWith(four70, { minResidentialUnitGrossM2: 80 });
    const steps = rep.auditTrail.filter((s) => s.ruleId.startsWith('plan-note.min-unit-gross.'));
    expect(steps).toHaveLength(4);
    expect(steps[0]).toMatchObject({
      ruleId: 'plan-note.min-unit-gross.U1',
      clause: 'Plan Notu (yerel)',
      unit: 'm2',
      result: 70,
      formula: '70 < 80',
      status: 'fail',
      overrideApplied: true,
    });
    expect(rep.isCompliant).toBe(false);
  });
  it('severity warning → isCompliant etkilenmez', () => {
    const base = evalWith(four70);
    const rep = evalWith(four70, { minResidentialUnitGrossM2: 80, minResidentialUnitGrossSeverity: 'warning' });
    expect(rep.auditTrail.filter((s) => s.ruleId.startsWith('plan-note.') && s.status === 'warning')).toHaveLength(4);
    expect(rep.isCompliant).toBe(base.isCompliant);
  });
  it('ihlal yok → tek pass; null → adım yok', () => {
    const ok = evalWith(four70, { minResidentialUnitGrossM2: 60 });
    const steps = ok.auditTrail.filter((s) => s.ruleId.startsWith('plan-note.'));
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ ruleId: 'plan-note.min-unit-gross', status: 'pass' });
    expect(evalWith(four70).auditTrail.some((s) => s.ruleId.startsWith('plan-note.'))).toBe(false);
  });
});

describe('belediye şablonları', () => {
  it('2 preset Zod-geçerli ve uyarı içerir', () => {
    expect(MUNICIPALITY_PRESETS).toHaveLength(2);
    for (const p of MUNICIPALITY_PRESETS) {
      expect(() => MunicipalityPresetSchema.parse(p)).not.toThrow();
      expect(p.disclaimer).toContain(TEYIT_UYARISI);
    }
  });
  const byId = (id: string) => MUNICIPALITY_PRESETS.find((p) => p.id === id)!;
  it('Şahinbey: 4×70 m² → otopark 4 + 4 min-gross fail', () => {
    const z = applyMunicipalityPreset(zoningOf(), byId('gaziantep-sahinbey-ref'));
    const rep = evaluateCompliance({
      parcel: rectParcel({ w: 30, d: 40 }),
      zoning: z,
      program: programOf({ units: four70 }),
    });
    expect(rep.parking.requiredCars).toBe(4);
    expect(rep.auditTrail.filter((s) => s.ruleId.startsWith('plan-note.min-unit-gross.') && s.status === 'fail')).toHaveLength(4);
  });
  it('preset değişince önceki override kalmaz', () => {
    const kati = applyMunicipalityPreset(zoningOf(), {
      id: 'tmp',
      name: 'Geçici',
      il: '—',
      ilce: '—',
      sourceTitle: '—',
      sourceDate: '—',
      verificationStatus: 'user_custom',
      disclaimer: TEYIT_UYARISI,
      overrides: { maxExemptionRatio: 0.2, defaultFrontSetbackM: 7 },
    });
    expect(ZoningRulesSchema.parse(kati).overrides.maxExemptionRatio).toBe(0.2);
    const back = ZoningRulesSchema.parse(applyMunicipalityPreset(kati, byId('paiy-default')));
    expect(back.overrides.maxExemptionRatio).toBe(PAIY_DEFAULTS.maxExemptionRatio);
    expect(back.overrides.defaultFrontSetbackM).toBe(PAIY_DEFAULTS.defaultFrontSetbackM);
  });
});
