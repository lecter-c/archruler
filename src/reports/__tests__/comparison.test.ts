import { describe, expect, it } from 'vitest';
import { SCENARIO_PRESETS, evaluateCompliance, type EvaluateInput } from '../../engine';
import { buildComparison, type ComparisonEntry } from '../comparison';

const input = (id: string): EvaluateInput => {
  const p = SCENARIO_PRESETS.find((s) => s.id === id);
  if (!p) throw new Error(id);
  return structuredClone(p.input);
};
const entries = (): ComparisonEntry[] => [
  { id: 'a', label: '4 Kat', input: input('standard-4') },
  { id: 'b', label: '8 Kat', input: input('eight-floor') },
];
const row = (m: ReturnType<typeof buildComparison>, key: string) => {
  const r = m.rows.find((x) => x.key === key);
  if (!r) throw new Error(key);
  return r;
};
const signed = (n: number, unit: string) => (n === 0 ? '±0' : `${n > 0 ? '+' : '-'}${Math.abs(n)} ${unit}`);

describe('buildComparison', () => {
  const ra = evaluateCompliance(input('standard-4'));
  const rb = evaluateCompliance(input('eight-floor'));

  it('sütun sırası ve satır anahtarları', () => {
    const m = buildComparison(entries(), 'a');
    expect(m.columns.map((c) => c.id)).toEqual(['a', 'b']);
    expect(m.rows.map((r) => r.key)).toEqual([
      'order', 'floors', 'yencok', 'setbacks', 'envelope', 'maxFootprint', 'plannedFootprint',
      'maxEmsal', 'usedEmsal', 'remainingEmsal', 'pool30', 'overflow30', 'unitCount',
      'parkingCars', 'parkingArea', 'shelter', 'status',
    ]);
    expect(row(m, 'setbacks').cells[0]?.text).toMatch(/^\d+,\d{2} \/ \d+,\d{2} \/ \d+,\d{2} m$/);
  });

  it('baz sütununda diff null; emsal farkı ve işareti', () => {
    const m = buildComparison(entries(), 'a');
    const r = row(m, 'maxEmsal');
    expect(r.cells[0]?.diff).toBeNull();
    expect(r.cells[0]?.diffText).toBe('');
    expect(r.cells[1]?.diff).toBeCloseTo(rb.maxEmsalAreaM2 - ra.maxEmsalAreaM2, 6);
    expect(r.cells[1]?.diffText.startsWith('+')).toBe(true);
    expect(r.cells[1]?.diffText.endsWith(' m²')).toBe(true);
    expect(r.cells[1]?.diffText).toContain(',');
  });

  it('otopark araç farkı biçimi ve tone yönleri', () => {
    const m = buildComparison(entries(), 'a');
    const d = rb.parking.requiredCars - ra.parking.requiredCars;
    const pc = row(m, 'parkingCars').cells[1];
    expect(pc?.diffText).toBe(signed(d, 'araç'));
    expect(pc?.tone).toBe(d > 0 ? 'worse' : d < 0 ? 'better' : 'same');
    expect(row(m, 'envelope').cells[1]?.tone).toBe('better');
    expect(row(m, 'plannedFootprint').cells[1]?.tone).toBe('none');
    const rev = buildComparison(entries(), 'b');
    expect(row(rev, 'parkingCars').cells[0]?.diffText).toBe(signed(-d, 'araç'));
    expect(row(rev, 'envelope').cells[0]?.tone).toBe('worse');
  });

  it('aynı değer → same, ±0', () => {
    const m = buildComparison([...entries(), { id: 'c', label: 'kopya', input: input('standard-4') }], 'a');
    const c = row(m, 'maxEmsal').cells[2];
    expect(c?.diffText).toBe('±0');
    expect(c?.tone).toBe('same');
  });

  it('genel durum tone', () => {
    const m = buildComparison(entries(), 'a');
    const r = row(m, 'status');
    expect(r.cells[0]?.text).toBe(ra.isCompliant ? 'UYGUN' : 'AYKIRI');
    expect(r.cells[0]?.tone).toBe(ra.isCompliant ? 'better' : 'worse');
  });

  it('hatalı entry → error, çökmez', () => {
    const bad = input('standard-4');
    bad.zoning = { ...bad.zoning, kaks: Number.NaN };
    const m = buildComparison([...entries(), { id: 'x', label: 'Bozuk', input: bad }], 'a');
    expect(m.columns[2]?.error).toBeTruthy();
    expect(row(m, 'maxEmsal').cells[2]?.value).toBeNull();
    expect(row(m, 'maxEmsal').cells[2]?.diff).toBeNull();
    expect(m.columns[0]?.error).toBeUndefined();
  });

  it('baz değişince diff değişir', () => {
    const a = row(buildComparison(entries(), 'a'), 'maxEmsal');
    const b = row(buildComparison(entries(), 'b'), 'maxEmsal');
    expect(a.cells[0]?.diff).toBeNull();
    expect(b.cells[1]?.diff).toBeNull();
    expect((a.cells[1]?.diff ?? 0) + (b.cells[0]?.diff ?? 0)).toBeCloseTo(0, 6);
  });
});
