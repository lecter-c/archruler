import { describe, expect, it } from 'vitest';
import { SCENARIO_PRESETS, evaluateCompliance, type EvaluateInput } from '../../engine';
import { buildComparison } from '../comparison';
import { encodeDxfText, exportDxf } from '../dxf-exporter';

const incomplete = (): EvaluateInput => {
  const inp = structuredClone(SCENARIO_PRESETS.find((s) => s.id === 'standard-4')!.input);
  inp.program.units = [];
  return inp;
};

describe('eksik veri çıktıları', () => {
  it('kıyaslama durum metni EKSİK VERİ', () => {
    const m = buildComparison([{ id: 'a', label: 'A', input: incomplete() }], 'a');
    expect(m.rows.find((r) => r.key === 'status')?.cells[0]).toMatchObject({ text: 'EKSİK VERİ', tone: 'none' });
  });
  it('DXF sığınak satırı: yatak yoksa kişi/alan yazılmaz', () => {
    const inp = structuredClone(SCENARIO_PRESETS.find((s) => s.id === 'standard-4')!.input);
    inp.zoning.usage = 'turizm';
    const dxf = exportDxf({ parcel: inp.parcel, zoning: inp.zoning, report: evaluateCompliance(inp) });
    expect(dxf).toContain(encodeDxfText('Sığınak: yatak sayısı girilmeli'));
    expect(dxf).not.toContain(encodeDxfText('kişi, gerekli'));
  });
  it('DXF durum satırı', () => {
    const inp = incomplete();
    const dxf = exportDxf({ parcel: inp.parcel, zoning: inp.zoning, report: evaluateCompliance(inp) });
    expect(dxf).toContain(encodeDxfText('Durum: EKSİK VERİ - SONUÇ VERİLEMEZ'));
    expect(dxf).not.toContain('MEVZUATA UYGUN');
  });
});
