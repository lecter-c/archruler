import { describe, it, expect } from 'vitest';
import { computeAuxiliary } from '../rules/auxiliary';
import { evaluateCompliance } from '../rules/evaluator';
import { SCENARIO_PRESETS } from '../presets/scenarios';
import { programOf, zoningOf } from './fixtures';

type UnitOver = { grossEmsalAreaM2?: number; roomCount?: number; usage?: 'konut' | 'ticaret' };
const unit = (id: string, o: UnitOver = {}) => ({
  unitId: id,
  floorNumber: 1,
  netAreaM2: 50,
  grossEmsalAreaM2: 100,
  ...o,
});
const many = (n: number, o: UnitOver = {}) => Array.from({ length: n }, (_, i) => unit(`U${i + 1}`, o));
const aux = (
  units: ReturnType<typeof unit>[],
  opts: { emsal?: number; parking?: number; shelter?: number; zoning?: Parameters<typeof zoningOf>[0] } = {},
) =>
  computeAuxiliary({
    zoning: zoningOf(opts.zoning),
    program: programOf({
      units,
      nonPoolExemptAreasM2: { basementParkingM2: opts.parking ?? 0, civilDefenseShelterM2: opts.shelter ?? 0 },
    }),
    emsalConsumedM2: opts.emsal ?? 0,
  });
const find = (r: ReturnType<typeof aux>, id: string) => r.audit.find((a) => a.ruleId === id);

describe('otopark dilim sınırları', () => {
  const cars = (g: number) => aux([unit('A', { grossEmsalAreaM2: g })]).parking;
  it('katsayılar', () => {
    expect(cars(79.99).requiredCarsExact).toBeCloseTo(1 / 3, 9);
    expect(cars(80).requiredCarsExact).toBeCloseTo(1 / 2, 9);
    expect(cars(119.99).requiredCarsExact).toBeCloseTo(1 / 2, 9);
    expect(cars(120).requiredCarsExact).toBeCloseTo(1, 9);
    expect(cars(179.99).requiredCarsExact).toBeCloseTo(1, 9);
    expect(cars(180).requiredCarsExact).toBeCloseTo(2, 9);
  });
});

describe('otopark talep', () => {
  it('kesirler toplanır, tek yuvarlama: 4×70 + 2×100 → 3 araç, 60 m²', () => {
    const units = [...many(4, { grossEmsalAreaM2: 70 }), ...many(2, { grossEmsalAreaM2: 100 }).map((u, i) => ({ ...u, unitId: `V${i}` }))];
    const r = aux(units);
    expect(r.parking.requiredCarsExact).toBeCloseTo(4 / 3 + 1, 9);
    expect(r.parking.requiredCars).toBe(3);
    expect(r.parking.requiredAreaM2).toBeCloseTo(60, 9);
  });

  it('ticaret 130 m² → 2.6 → 3 araç; karma örnek', () => {
    expect(aux([unit('T', { grossEmsalAreaM2: 130, usage: 'ticaret' })]).parking.requiredCars).toBe(3);
    const mixed = aux([
      ...many(4, { grossEmsalAreaM2: 70 }),
      unit('K2', { grossEmsalAreaM2: 100 }),
      unit('K3', { grossEmsalAreaM2: 100 }),
      unit('T', { grossEmsalAreaM2: 120, usage: 'ticaret' }),
    ]);
    expect(mixed.parking.requiredCarsExact).toBeCloseTo(4 / 3 + 1 + 2.4, 9);
    expect(mixed.parking.requiredCars).toBe(5);
    expect(find(mixed, 'parking.demand')?.formula).toContain('→ 5');
  });

  it('eksik → warning, isCompliant etkilenmez; yeterli → pass', () => {
    const low = aux(many(3, { grossEmsalAreaM2: 200 }), { parking: 100 });
    expect(low.parking.status).toBe('warning');
    expect(find(low, 'parking.area')?.status).toBe('warning');
    const ok = aux(many(3, { grossEmsalAreaM2: 200 }), { parking: 120 });
    expect(ok.parking.status).toBe('pass');
    expect(find(ok, 'parking.area')?.status).toBe('pass');

    const base = SCENARIO_PRESETS.find((p) => p.id === 'standard-4')!.input;
    const rep = evaluateCompliance({
      ...base,
      program: { ...base.program, nonPoolExemptAreasM2: { ...base.program.nonPoolExemptAreasM2, basementParkingM2: 1 } },
    });
    expect(rep.parking.status).toBe('warning');
    expect(rep.isCompliant).toBe(true);
  });
});

describe('sığınak', () => {
  it('9 konut bölümü muaf, 10 zorunlu', () => {
    const nine = aux(many(9), { shelter: 0 });
    expect(nine.shelter.required).toBe(false);
    expect(nine.shelter.status).toBe('pass');
    expect(nine.shelter.requiredAreaM2).toBe(0);
    expect(find(nine, 'shelter.requirement')?.clause).toBe('Sığınak Yön. m.7');
    const ten = aux(many(10), { shelter: 100 });
    expect(ten.shelter.required).toBe(true);
  });

  it('rapor gerekçe alanları: basis, unitCount, emsalM2, threshold', () => {
    const nine = aux(many(9));
    expect(nine.shelter).toMatchObject({ basis: 'residential_units', unitCount: 9, threshold: 10, required: false });
    const t = aux([unit('T', { grossEmsalAreaM2: 100, usage: 'ticaret' })], { emsal: 1499.99 });
    expect(t.shelter).toMatchObject({ basis: 'non_residential_emsal', emsalM2: 1499.99, threshold: 1500, required: false });
    const base = SCENARIO_PRESETS[0]!.input;
    const rep = evaluateCompliance(base);
    expect(rep.shelter).toMatchObject({ basis: 'residential_units', unitCount: 4, threshold: 10 });
  });

  it('kişi sayısı roomCount 1/2/3/undefined → 2/3/4/4', () => {
    const p = (rc?: number) => aux([unit('A', { roomCount: rc })]).shelter.persons;
    // bölüm sayısı < 10 olsa da kişi sayısı hesaplanır
    expect([p(1), p(2), p(3), p(undefined)]).toEqual([2, 3, 4, 4]);
  });

  it('10 bölüm (5×1 oda, 5×tanımsız) = 30 kişi → 30 m²; yetersiz → fail, isCompliant false', () => {
    const units = [
      ...many(5, { roomCount: 1 }),
      ...many(5).map((u, i) => ({ ...u, unitId: `X${i}` })),
    ];
    const r = aux(units, { shelter: 20 });
    expect(r.shelter.persons).toBe(30);
    expect(r.shelter.requiredAreaM2).toBeCloseTo(30, 9);
    expect(r.shelter.status).toBe('fail');
    expect(find(r, 'shelter.area')?.status).toBe('fail');
    expect(aux(units, { shelter: 30 }).shelter.status).toBe('pass');

    const base = SCENARIO_PRESETS.find((s) => s.id === 'standard-4')!.input;
    const rep = evaluateCompliance({
      ...base,
      program: {
        ...base.program,
        units: Array.from({ length: 10 }, (_, i) => ({ ...unit(`U${i}`), grossEmsalAreaM2: 10 })),
        nonPoolExemptAreasM2: { ...base.program.nonPoolExemptAreasM2, civilDefenseShelterM2: 20 },
      },
    });
    expect(rep.shelter.status).toBe('fail');
    expect(rep.isCompliant).toBe(false);
  });

  it('minimum 9 m²', () => {
    const r = aux([unit('T', { grossEmsalAreaM2: 100, usage: 'ticaret' })], { emsal: 1500 });
    expect(r.shelter.required).toBe(true);
    expect(r.shelter.persons).toBe(5);
    expect(r.shelter.requiredAreaM2).toBe(9);
  });

  it('ticaret: emsal 1499.99 muaf, 1500 zorunlu; kişi = ceil(ticaret/20)', () => {
    const units = [unit('T', { grossEmsalAreaM2: 1500, usage: 'ticaret' })];
    expect(aux(units, { emsal: 1499.99 }).shelter.required).toBe(false);
    const r = aux(units, { emsal: 1500 });
    expect(r.shelter.required).toBe(true);
    expect(r.shelter.persons).toBe(75);
    expect(r.shelter.requiredAreaM2).toBe(75);
  });

  it('imar kullanımı ticaret ise usage tanımsız bölüm ticaret sayılır', () => {
    const r = aux([unit('A', { grossEmsalAreaM2: 130 })], { zoning: { usage: 'ticaret' } });
    expect(r.parking.requiredCars).toBe(3);
  });
});

describe('override', () => {
  it('parkingAreaPerCarM2: 25 → alan değişir, overrideApplied true', () => {
    const units = many(3, { grossEmsalAreaM2: 200 });
    const def = aux(units);
    const ov = aux(units, { zoning: { overrides: { parkingAreaPerCarM2: 25 } } });
    expect(def.parking.requiredAreaM2).toBe(120);
    expect(ov.parking.requiredAreaM2).toBe(150);
    expect(find(ov, 'parking.area')?.overrideApplied).toBe(true);
    expect(find(def, 'parking.area')?.overrideApplied).toBe(false);
  });
});

describe('rapor entegrasyonu', () => {
  it('tüm preset raporlarında parking/shelter alanları ve 4 yeni audit adımı var, standard-4 uygun', () => {
    for (const p of SCENARIO_PRESETS) {
      const r = evaluateCompliance(p.input);
      for (const id of ['parking.demand', 'parking.area', 'shelter.requirement', 'shelter.area']) {
        expect(r.auditTrail.some((a) => a.ruleId === id)).toBe(true);
      }
      expect(r.parking.providedAreaM2).toBe(p.input.program.nonPoolExemptAreasM2?.basementParkingM2 ?? 0);
    }
    expect(evaluateCompliance(SCENARIO_PRESETS[0]!.input).isCompliant).toBe(true);
  });
});
