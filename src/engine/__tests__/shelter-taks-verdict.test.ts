import { describe, it, expect } from 'vitest';
import { computeAuxiliary } from '../rules/auxiliary';
import { computeTaksKaks } from '../rules/taks-kaks';
import { evaluateCompliance } from '../rules/evaluator';
import { ZoningRulesSchema } from '../schemas/zoning';
import type { BuildingProgramInput } from '../schemas/program';
import type { ZoningRulesInput } from '../schemas/zoning';
import { programOf, rectParcel, zoningOf } from './fixtures';

const unit = (id: string, usage?: 'konut' | 'ticaret', gross = 100) => ({
  unitId: id,
  floorNumber: 1,
  netAreaM2: 50,
  grossEmsalAreaM2: gross,
  ...(usage ? { usage } : {}),
});
const many = (n: number, usage?: 'konut' | 'ticaret') => Array.from({ length: n }, (_, i) => unit(`U${i}`, usage));

const aux = (
  usage: ZoningRulesInput['usage'],
  program: Partial<BuildingProgramInput>,
  emsal: number,
  shelter = 0,
) =>
  computeAuxiliary({
    zoning: zoningOf({ usage }),
    program: programOf({ ...program, nonPoolExemptAreasM2: { civilDefenseShelterM2: shelter } }),
    emsalConsumedM2: emsal,
  });
const step = (r: ReturnType<typeof aux>, id: string) => r.audit.find((a) => a.ruleId === id)!;

describe('sığınak: karma yapı', () => {
  it('12 konut + 1 dükkân, emsal 1300 → zorunlu', () => {
    const r = aux('ticaret_konut', { units: [...many(12), unit('T', 'ticaret')] }, 1300).shelter;
    expect(r).toMatchObject({
      required: true,
      basis: 'mixed',
      unitCount: 12,
      threshold: 1500,
      reason: 'konut bağımsız bölüm sayısı 12 ≥ 10; emsale konu alan 1300 < 1500',
    });
  });
  it('9 konut + 1 dükkân: 1499.99 muaf, 1500 zorunlu', () => {
    const units = [...many(9), unit('T', 'ticaret')];
    expect(aux('ticaret_konut', { units }, 1499.99).shelter.required).toBe(false);
    expect(aux('ticaret_konut', { units }, 1500).shelter.required).toBe(true);
  });
});

describe('sığınak: sanayi', () => {
  it('1999.99 muaf, 2000 zorunlu ve teyit notu', () => {
    expect(aux('sanayi', { units: many(1) }, 1999.99).shelter.required).toBe(false);
    const r = aux('sanayi', { units: many(1) }, 2000);
    expect(r.shelter).toMatchObject({ required: true, threshold: 2000, basis: 'non_residential_emsal' });
    expect(step(r, 'shelter.requirement').description).toContain('il idare kurulu');
  });
  it('sanayi imarında açık ticaret bölümü → 1500 eşiği', () => {
    const r = aux('sanayi', { units: many(1, 'ticaret') }, 1500).shelter;
    expect(r).toMatchObject({ required: true, threshold: 1500 });
  });
});

describe('sığınak: konaklama', () => {
  it('50 yatak muaf (emsal 3000), 51 zorunlu ve 62 kişi', () => {
    const ok = aux('turizm', { units: many(2), bedCount: 50 }, 3000).shelter;
    expect(ok).toMatchObject({ required: false, basis: 'tourism_beds', threshold: 50, persons: 60, status: 'pass' });
    const r = aux('turizm', { units: many(2), bedCount: 51 }, 100).shelter;
    expect(r).toMatchObject({ required: true, persons: 62, status: 'fail' });
  });
  it('yatak yok → zorunlu + warning', () => {
    const r = aux('turizm', { units: many(2) }, 100);
    expect(r.shelter).toMatchObject({ required: true, status: 'warning' });
    expect(step(r, 'shelter.requirement').status).toBe('warning');
    expect(step(r, 'shelter.area').status).toBe('warning');
    expect(step(r, 'shelter.area').description).toContain('yatak sayısı');
  });
  it('yatak yok ama başka koşul zorunlu kılıyor ve alan yetersiz → fail', () => {
    const units = [...many(12, 'konut'), unit('O')];
    expect(aux('turizm', { units }, 100, 0).shelter.status).toBe('fail');
    expect(aux('turizm', { units }, 100, 500).shelter.status).toBe('warning');
  });
});

describe('TAKS tanımsız', () => {
  const run = (zoning: Partial<ZoningRulesInput>, custom?: number[], envelope = 400, planned = 100) =>
    computeTaksKaks({
      parcel: rectParcel({ w: 20, d: 25, ...(custom ? { custom } : {}) }),
      zoning: zoningOf({ taks: null, ...zoning }),
      buildableEnvelopeAreaM2: envelope,
      plannedFootprintM2: planned,
    });
  const ratio = (r: ReturnType<typeof run>) => r.audit.find((a) => a.ruleId === 'taks.ratio')!;

  it('ayrık/blok, çekme verilmemiş → 0.4', () => {
    for (const buildingOrder of ['ayrik', 'blok'] as const) {
      const r = run({ buildingOrder });
      expect(r.maxTaksAreaM2).toBeCloseTo(200, 9);
      expect(r.effectiveMaxFootprintM2).toBeCloseTo(200, 9);
      expect(ratio(r).clause).toBe('PAİY Md. 5/6');
      expect(ratio(r).formula).toContain('0.4');
    }
  });
  it('bitişik/ikiz ya da tüm çekmeler verilmiş → 0.6', () => {
    expect(run({ buildingOrder: 'bitisik' }).maxTaksAreaM2).toBeCloseTo(300, 9);
    expect(run({ buildingOrder: 'ikiz' }).maxTaksAreaM2).toBeCloseTo(300, 9);
    expect(run({ specifiedSetbacksM: { front: 5, side: 3, rear: 3 } }).maxTaksAreaM2).toBeCloseTo(300, 9);
    expect(run({}, [5, 3, 3, 3]).maxTaksAreaM2).toBeCloseTo(300, 9);
    expect(run({ specifiedSetbacksM: { front: 5, side: 3, rear: null } }).maxTaksAreaM2).toBeCloseTo(200, 9);
  });
  it('zarf küçükse zarf; taban aşımı fail; override işaretlenir', () => {
    expect(run({}, undefined, 150).effectiveMaxFootprintM2).toBe(150);
    expect(run({}, undefined, 400, 201).audit.find((a) => a.ruleId === 'taks.footprint')?.status).toBe('fail');
    const o = run({ overrides: { maxTaksUnspecified: 0.3 } });
    expect(o.maxTaksAreaM2).toBeCloseTo(150, 9);
    expect(ratio(o).overrideApplied).toBe(true);
    expect(ratio(run({})).overrideApplied).toBe(false);
  });
});

describe('verdict', () => {
  const run = (program: Partial<BuildingProgramInput>, zoning: Partial<ZoningRulesInput> = {}) =>
    evaluateCompliance({
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf({ maxFloors: 4, ...zoning }),
      program: programOf({ plannedFootprintM2: 100, units: many(1), ...program }),
    });

  it('tam veri → compliant', () => {
    expect(run({})).toMatchObject({ verdict: 'compliant', missingInputs: [], isCompliant: true });
  });
  it('boş program / taban 0 / yüksekliksiz yençok → incomplete', () => {
    const r = run({ units: [], plannedFootprintM2: 0 }, { yencokM: 12.5 });
    expect(r.verdict).toBe('incomplete');
    expect(r.isCompliant).toBe(false);
    expect(r.missingInputs).toEqual(['Bağımsız bölümler', 'Planlanan taban alanı', 'Planlanan yükseklik']);
    for (const id of ['program.units', 'program.footprint', 'height.yencok']) {
      expect(r.auditTrail.find((a) => a.ruleId === id)?.status).toBe('warning');
    }
  });
  it('yatak yok → incomplete', () => {
    const r = run({}, { usage: 'turizm' });
    expect(r).toMatchObject({ verdict: 'incomplete', missingInputs: ['Yatak sayısı'] });
  });
  it('fail + eksik → violation', () => {
    const r = run({ plannedFloors: 5, plannedFootprintM2: 0 });
    expect(r).toMatchObject({ verdict: 'violation', isCompliant: false });
    expect(r.missingInputs).toEqual(['Planlanan taban alanı']);
  });
  it("eski override'sız kayıt parse olur", () => {
    const z = ZoningRulesSchema.parse(zoningOf({ overrides: { maxExemptionRatio: 0.2 } }));
    expect(z.overrides).toMatchObject({
      shelterIndustrialEmsalThresholdM2: 2000,
      shelterBedThreshold: 50,
      shelterPersonsPerBed: 1.2,
      maxTaksUnspecified: 0.4,
      maxTaksUnspecifiedWithSetbacks: 0.6,
    });
  });
});
