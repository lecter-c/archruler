import { describe, it, expect } from 'vitest';
import { SCENARIO_PRESETS } from '../../engine';
import { evaluateSafely } from '../state/evaluate-safely';

function preset(id: string) {
  const p = SCENARIO_PRESETS.find((s) => s.id === id);
  if (!p) throw new Error(`preset yok: ${id}`);
  return structuredClone(p.input);
}

describe('evaluateSafely', () => {
  it('geçerli preset → rapor dolu, hata null', () => {
    const r = evaluateSafely(preset('standard-4'));
    expect(r.report).not.toBeNull();
    expect(r.error).toBeNull();
  });

  it('kaks NaN → rapor null, hata dolu (alan yolu ile)', () => {
    const input = preset('standard-4');
    input.zoning.kaks = Number.NaN;
    const r = evaluateSafely(input);
    expect(r.report).toBeNull();
    expect(r.error).not.toBeNull();
    expect(r.error).toContain('kaks');
  });

  it('terk >= tapu → düz Error yakalanır, Türkçe "net" mesajı', () => {
    const input = preset('standard-4');
    input.parcel.abandonmentAreaM2 = input.parcel.grossAreaM2;
    const r = evaluateSafely(input);
    expect(r.report).toBeNull();
    expect(r.error).toMatch(/net/i);
  });

  it('tüm bağımsız bölümler silinince değerlendirme çalışır', () => {
    const input = preset('standard-4');
    input.program.units = [];
    const r = evaluateSafely(input);
    expect(r.error).toBeNull();
    expect(r.report).not.toBeNull();
  });
});
