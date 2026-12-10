import { describe, expect, it } from 'vitest';
import {
  IMAR_EXTRACTION_JSON_SCHEMA,
  ImarParseError,
  buildManualPrompt,
  buildZoningPatch,
  parseImarJson,
  type ImarExtraction,
} from '../imar-extractor';

const f = <T>(value: T | null, confidence: 'high' | 'medium' | 'low' = 'high') => ({
  value,
  confidence,
  sourceText: value === null ? null : 'alıntı',
});

function sample(): ImarExtraction {
  return {
    buildingOrder: f('ayrik' as const),
    taks: f(0.35),
    kaks: f(1.4),
    maxFloors: f(4),
    yencokM: f<number>(null, 'low'),
    frontSetbackM: f(5),
    sideSetbackM: f(3),
    rearSetbackM: f(3, 'medium'),
    usage: f('konut' as const),
    planNotes: [
      { text: '%30 emsal harici', overrideKey: 'maxExemptionRatio', value: 0.3, confidence: 'high' },
      { text: 'serbest not', overrideKey: null, value: null, confidence: 'low' },
    ],
    documentInfo: { il: 'Ankara', ilce: null, mahalle: null, ada: '10', parsel: '2' },
  };
}

describe('parseImarJson', () => {
  it('çitsiz JSON parse eder', () => {
    expect(parseImarJson(JSON.stringify(sample())).taks.value).toBe(0.35);
  });
  it('```json çitli ve baş/son metinli yanıtı parse eder', () => {
    const t = `İşte sonuç:\n\`\`\`json\n${JSON.stringify(sample())}\n\`\`\`\nBitti.`;
    expect(parseImarJson(t).kaks.value).toBe(1.4);
  });
  it('eksik alan ImarParseError verir, yol içerir', () => {
    const o: Record<string, unknown> = { ...sample() };
    delete o.taks;
    expect(() => parseImarJson(JSON.stringify(o))).toThrow(ImarParseError);
    expect(() => parseImarJson(JSON.stringify(o))).toThrow(/taks/);
  });
  it('"%35" string değer hata verir', () => {
    const o = { ...sample(), taks: { value: '%35', confidence: 'high', sourceText: 'x' } };
    expect(() => parseImarJson(JSON.stringify(o))).toThrow(ImarParseError);
  });
  it('JSON yoksa / bozuksa ImarParseError', () => {
    expect(() => parseImarJson('merhaba')).toThrow(ImarParseError);
    expect(() => parseImarJson('{ bozuk }')).toThrow(ImarParseError);
  });
});

describe('buildZoningPatch', () => {
  it('yalnızca kabul edilenleri taşır', () => {
    const p = buildZoningPatch(sample(), new Set(['taks', 'frontSetbackM']));
    expect(p.zoning).toEqual({ taks: 0.35 });
    expect(p.specifiedSetbacks).toEqual({ front: 5 });
    expect(p.overrides).toEqual({});
  });
  it('null değerli alan kabul edilse de patch’e girmez', () => {
    const p = buildZoningPatch(sample(), new Set(['yencokM']));
    expect(p.zoning).toEqual({});
  });
  it('plan notu override eşler; eşlenmeyen not girmez', () => {
    const p = buildZoningPatch(sample(), new Set(['planNote:0', 'planNote:1']));
    expect(p.overrides).toEqual({ maxExemptionRatio: 0.3 });
  });
  it('tüm alanlar kabulde zoning dolar', () => {
    const all = new Set(['buildingOrder', 'kaks', 'maxFloors', 'usage', 'sideSetbackM', 'rearSetbackM']);
    const p = buildZoningPatch(sample(), all);
    expect(p.zoning).toEqual({ buildingOrder: 'ayrik', kaks: 1.4, maxFloors: 4, usage: 'konut' });
    expect(p.specifiedSetbacks).toEqual({ side: 3, rear: 3 });
  });
});

describe('IMAR_EXTRACTION_JSON_SCHEMA', () => {
  it('tüm nesnelerde additionalProperties=false ve required tam', () => {
    let count = 0;
    const walk = (n: unknown): void => {
      if (Array.isArray(n)) return n.forEach(walk);
      if (n === null || typeof n !== 'object') return;
      const o = n as Record<string, unknown>;
      if (o.type === 'object') {
        count += 1;
        expect(o.additionalProperties).toBe(false);
        const props = Object.keys((o.properties ?? {}) as object).sort();
        expect([...((o.required as string[] | undefined) ?? [])].sort()).toEqual(props);
      }
      Object.values(o).forEach(walk);
    };
    walk(IMAR_EXTRACTION_JSON_SCHEMA);
    expect(count).toBeGreaterThanOrEqual(12);
  });
});

describe('buildManualPrompt', () => {
  it('şemayı ve JSON talimatını içerir', () => {
    const p = buildManualPrompt();
    expect(p).toContain('Yalnızca şu JSON şemasına uyan tek bir JSON nesnesi döndür:');
    expect(p).toContain('"additionalProperties": false');
    expect(p).toContain('frontSetbackM');
  });
});
