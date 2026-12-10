import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCENARIO_PRESETS, evaluateCompliance, type ComplianceReport } from '../../engine';
import { programOf, zoningOf } from '../../engine/__tests__/fixtures';
import { importParcelFile } from '../../ingestion/parcel-importer';
import { dxfFileName, encodeDxfText, exportDxf } from '../dxf-exporter';

interface Group {
  code: number;
  value: string;
}

function groups(dxf: string): Group[] {
  const lines = dxf.split('\r\n');
  if (lines[lines.length - 1] === '') lines.pop();
  const out: Group[] = [];
  for (let i = 0; i < lines.length; i += 2) {
    out.push({ code: Number(lines[i]), value: lines[i + 1] ?? '' });
  }
  return out;
}

interface Entity {
  type: string;
  layer: string;
  groups: Group[];
}

function entities(dxf: string): Entity[] {
  const gs = groups(dxf);
  const start = gs.findIndex((g) => g.code === 2 && g.value === 'ENTITIES');
  const out: Entity[] = [];
  let cur: Entity | null = null;
  for (let i = start + 1; i < gs.length; i++) {
    const g = gs[i]!;
    if (g.code === 0) {
      if (g.value === 'ENDSEC') break;
      cur = { type: g.value, layer: '', groups: [] };
      out.push(cur);
    } else if (cur) {
      if (g.code === 8) cur.layer = g.value;
      cur.groups.push(g);
    }
  }
  return out;
}

function vertices(dxf: string, layer: string): [number, number][] {
  return entities(dxf)
    .filter((e) => e.type === 'VERTEX' && e.layer === layer)
    .map((e) => [
      Number(e.groups.find((g) => g.code === 10)!.value),
      Number(e.groups.find((g) => g.code === 20)!.value),
    ]);
}

function standard() {
  const input = SCENARIO_PRESETS.find((p) => p.id === 'standard-4')!.input;
  const report = evaluateCompliance(input);
  return { input, report, dxf: exportDxf({ parcel: input.parcel, zoning: input.zoning, report }) };
}

describe('encodeDxfText', () => {
  it('ASCII dışı karakterleri \\U+XXXX ile kaçırır', () => {
    expect(encodeDxfText('İlçe ²')).toBe('\\U+0130l\\U+00E7e \\U+00B2');
    expect(encodeDxfText('Ç · ABC 1.5')).toBe('\\U+00C7 \\U+00B7 ABC 1.5');
  });
});

describe('dxfFileName', () => {
  it('ada-parsel adı üretir, boşsa varsayılan', () => {
    expect(dxfFileName({ ada: '6693', parsel: '1' })).toBe('archruler_6693-1.dxf');
    expect(dxfFileName({ ada: 'a/b', parsel: ' 2 ' })).toBe('archruler_a_b-2.dxf');
    expect(dxfFileName({ ada: '', parsel: '' })).toBe('archruler_parsel.dxf');
  });
});

describe('exportDxf (standard-4, 20x30)', () => {
  const { input, report, dxf } = standard();

  it('başlangıç/bitiş ve sürüm', () => {
    expect(dxf.startsWith('0\r\nSECTION')).toBe(true);
    expect(dxf.trimEnd().endsWith('0\r\nEOF')).toBe(true);
    const gs = groups(dxf);
    const i = gs.findIndex((g) => g.value === '$ACADVER');
    expect(gs[i + 1]).toEqual({ code: 1, value: 'AC1009' });
  });

  it('LAYER tablosunda 4 katman, AR_CEKME_ZARFI renk 1', () => {
    const gs = groups(dxf);
    const names: string[] = [];
    const colors = new Map<string, number>();
    for (let i = 0; i < gs.length; i++) {
      if (gs[i]!.code === 0 && gs[i]!.value === 'LAYER') {
        const name = gs[i + 1]!.value;
        names.push(name);
        const color = gs.slice(i + 1, i + 6).find((g) => g.code === 62)!;
        colors.set(name, Number(color.value));
      }
    }
    expect(names).toEqual(['AR_PARSEL', 'AR_CEKME_ZARFI', 'AR_KENAR_OLCU', 'AR_KUNYE']);
    expect(colors.get('AR_CEKME_ZARFI')).toBe(1);
    expect(colors.get('AR_KENAR_OLCU')).toBe(3);
  });

  it('parsel polyline: 4 köşe, (0,0),(20,0),(20,30),(0,30), kapalı', () => {
    expect(vertices(dxf, 'AR_PARSEL')).toEqual([
      [0, 0],
      [20, 0],
      [20, 30],
      [0, 30],
    ]);
    const poly = entities(dxf).find((e) => e.type === 'POLYLINE' && e.layer === 'AR_PARSEL')!;
    expect(poly.groups.find((g) => g.code === 70)!.value).toBe('1');
  });

  it('zarf köşeleri parsel ötelemesiyle tutarlı (ön 5, yan 3)', () => {
    const front = report.edgeSetbacksM.find((e) => e.edgeIndex === 0)!.setbackM;
    const side = report.edgeSetbacksM.find((e) => e.edgeIndex === 3)!.setbackM;
    const v = vertices(dxf, 'AR_CEKME_ZARFI');
    expect(v.some((p) => Math.abs(p[0] - side) < 1e-3 && Math.abs(p[1] - front) < 1e-3)).toBe(true);
  });

  it('her kenar için 2 TEXT; künye katmanı dolu', () => {
    const ents = entities(dxf);
    expect(ents.filter((e) => e.type === 'TEXT' && e.layer === 'AR_KENAR_OLCU')).toHaveLength(8);
    const title = ents.filter((e) => e.type === 'TEXT' && e.layer === 'AR_KUNYE');
    expect(title.length).toBeGreaterThanOrEqual(12);
    expect(dxf).toContain('MEVZUATA UYGUN');
    expect(dxf).toContain('1 birim = 1 m');
  });

  it('yapısal geçerlilik: çift satır, group code tam sayı', () => {
    const lines = dxf.split('\r\n');
    expect(lines.pop()).toBe('');
    expect(lines.length % 2).toBe(0);
    for (let i = 0; i < lines.length; i += 2) expect(lines[i]).toMatch(/^\s*-?\d+$/);
  });

  it('input kullanıldı', () => {
    expect(input.parcel.ada).toBe('1');
  });
});

describe('exportDxf zarf varyasyonları', () => {
  const { input, report } = standard();
  const run = (r: ComplianceReport) => exportDxf({ parcel: input.parcel, zoning: input.zoning, report: r });
  const countPolys = (dxf: string, layer: string) =>
    entities(dxf).filter((e) => e.type === 'POLYLINE' && e.layer === layer).length;

  it('çok parçalı zarf: polyline sayısı = parça sayısı', () => {
    const [a] = report.buildableEnvelopeParts;
    const parts = [a!, a!.map(([x, y]): [number, number] => [x + 1, y]), a!.map(([x, y]): [number, number] => [x + 2, y])];
    expect(countPolys(run({ ...report, buildableEnvelopeParts: parts }), 'AR_CEKME_ZARFI')).toBe(3);
  });

  it('zarf çökmüş: zarf katmanında entity yok', () => {
    const dxf = run({ ...report, buildableEnvelopeParts: [] });
    expect(entities(dxf).filter((e) => e.layer === 'AR_CEKME_ZARFI')).toHaveLength(0);
  });
});

describe('exportDxf Gaziantep WGS84', () => {
  const text = readFileSync(resolve(__dirname, '../../../samples/gaziantep-6693-1.json'), 'utf-8');
  const { parcel } = importParcelFile('gaziantep-6693-1.json', text);
  const zoning = zoningOf({ buildingOrder: 'ayrik', taks: 0.4, kaks: 1.6, maxFloors: 5 });
  const report = evaluateCompliance({ parcel, zoning, program: programOf({ plannedFloors: 5, plannedFootprintM2: 0 }) });
  const dxf = exportDxf({ parcel, zoning, report });

  it('koordinatlar sol-alt (0,0) orijinli, 35 VERTEX', () => {
    const v = vertices(dxf, 'AR_PARSEL');
    expect(v).toHaveLength(35);
    expect(Math.min(...v.map((p) => p[0]))).toBe(0);
    expect(Math.min(...v.map((p) => p[1]))).toBe(0);
    for (const p of vertices(dxf, 'AR_CEKME_ZARFI')) {
      expect(p[0]).toBeGreaterThanOrEqual(-1e-6);
      expect(p[1]).toBeGreaterThanOrEqual(-1e-6);
    }
  });

  it('yapısal geçerlilik', () => {
    const lines = dxf.split('\r\n');
    lines.pop();
    expect(lines.length % 2).toBe(0);
    for (let i = 0; i < lines.length; i += 2) expect(lines[i]).toMatch(/^\s*-?\d+$/);
  });

  it.runIf(Boolean(process.env.WRITE_DXF_SAMPLE))('örnek DXF dosyasını yazar', () => {
    writeFileSync(resolve(__dirname, '../../../samples/gaziantep-6693-1.dxf'), dxf, 'utf-8');
  });
});
