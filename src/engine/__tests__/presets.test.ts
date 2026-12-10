import { describe, it, expect } from 'vitest';
import { SCENARIO_PRESETS } from '../presets/scenarios';
import { evaluateCompliance } from '../rules/evaluator';

const byId = (id: string) => {
  const p = SCENARIO_PRESETS.find((s) => s.id === id);
  if (!p) throw new Error(`preset yok: ${id}`);
  return p;
};
const evalPreset = (id: string) => evaluateCompliance(byId(id).input);

describe('SCENARIO_PRESETS', () => {
  it('6 preset, id ve etiketler sırasıyla', () => {
    expect(SCENARIO_PRESETS.map((p) => [p.id, p.label])).toEqual([
      ['standard-4', 'Standart 4 Kat'],
      ['eight-floor', '8 Katlı +2m Çekme'],
      ['corner', 'Köşe Parsel'],
      ['abandonment', 'Yola Terkli'],
      ['attached', 'Bitişik Nizam'],
      ['plan-note-20', 'Plan Notu %20 Override'],
    ]);
  });

  it('her preset parse edilir, değerlendirilir, ≥2 bağımsız bölüm ve dolu %30 alanları var', () => {
    for (const p of SCENARIO_PRESETS) {
      expect(p.description.length).toBeGreaterThan(0);
      expect(p.input.program.units.length).toBeGreaterThanOrEqual(2);
      const pool = p.input.program.poolExemptAreasM2;
      expect(pool?.commonStairsAndElevatorsM2 ?? 0).toBeGreaterThan(0);
      expect(pool?.floorHallsM2 ?? 0).toBeGreaterThan(0);
      expect(() => evaluateCompliance(p.input)).not.toThrow();
    }
  });

  it('standard-4 uygun', () => {
    expect(evalPreset('standard-4').isCompliant).toBe(true);
  });

  it('eight-floor: yan/arka çekme 5', () => {
    const r = evalPreset('eight-floor');
    expect(r.appliedSetbacksM.side).toBe(5);
    expect(r.appliedSetbacksM.rear).toBe(5);
    expect(r.edgeSetbacksM.filter((e) => e.role !== 'front_road').every((e) => e.setbackM === 5)).toBe(true);
  });

  it('abandonment: net 850', () => {
    expect(evalPreset('abandonment').netParcelAreaM2).toBe(850);
  });

  it('plan-note-20: cap = maxEmsal × 0.2, override işaretli', () => {
    const r = evalPreset('plan-note-20');
    const cap = r.auditTrail.find((a) => a.ruleId === 'exemption30.cap');
    expect(cap?.overrideApplied).toBe(true);
    expect(r.exemption30CapM2).toBeCloseTo(r.maxEmsalAreaM2 * 0.2, 2);
  });

  it('attached: bitişik kenarlar 0', () => {
    const r = evalPreset('attached');
    const adj = r.edgeSetbacksM.filter((e) => e.role === 'adjacent_wall');
    expect(adj.length).toBe(2);
    expect(adj.every((e) => e.setbackM === 0)).toBe(true);
  });

  it('corner: efektif taban = zarf alanı', () => {
    const r = evalPreset('corner');
    expect(r.effectiveMaxFootprintM2).toBe(r.buildableEnvelopeAreaM2);
  });
});

describe('rapor plannedFootprintM2', () => {
  it('standard-4 raporu preset programındaki planlanan taban alanını taşır', () => {
    const p = byId('standard-4');
    expect(evalPreset('standard-4').plannedFootprintM2).toBe(p.input.program.plannedFootprintM2);
  });
});
