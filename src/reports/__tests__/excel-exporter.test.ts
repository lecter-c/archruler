import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { SCENARIO_PRESETS, TEYIT_UYARISI, evaluateCompliance, round2, type EvaluateInput } from '../../engine';
import type { ComparisonEntry } from '../comparison';
import { groupAuditTrail } from '../group-audit';
import { excelFileName, exportExcel } from '../excel-exporter';

const input = (id: string): EvaluateInput => {
  const p = SCENARIO_PRESETS.find((s) => s.id === id);
  if (!p) throw new Error(id);
  return structuredClone(p.input);
};

const SHEETS = ['Özet & Künye', 'Bağımsız Bölümler', 'Denetim İzi', 'Alternatif Kıyaslama'];

async function build(inp: EvaluateInput, alts: string[] = []) {
  const report = evaluateCompliance(inp);
  const activeEntry: ComparisonEntry = { id: '__active', label: 'AKTİF', input: inp };
  const alternatives = alts.map((id, i) => ({ id: `alt${i}`, label: `Alt ${i + 1}`, input: input(id) }));
  const bytes = await exportExcel({ ...inp, report, projectName: 'Deneme', presetName: 'Şablon X', alternatives, activeEntry });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes as unknown as ArrayBuffer);
  return { wb, report };
}

/** A sütunu etiketine göre satırı bulur. */
function rowOf(ws: ExcelJS.Worksheet, label: string): ExcelJS.Row {
  let found: ExcelJS.Row | undefined;
  ws.eachRow((r) => {
    if (r.getCell(1).value === label) found = r;
  });
  if (!found) throw new Error(label);
  return found;
}

const fx = (c: ExcelJS.Cell) => c.value as { formula: string; result: number };

describe('excelFileName', () => {
  it('güvenli ad', () => {
    expect(excelFileName('Proje / 1')).toBe('archruler_Proje_1.xlsx');
    expect(excelFileName('  ')).toBe('archruler_proje.xlsx');
  });
});

describe('exportExcel', () => {
  it('4 sayfa adı birebir', async () => {
    const { wb } = await build(input('standard-4'));
    expect(wb.worksheets.map((w) => w.name)).toEqual(SHEETS);
  });

  it('Sayfa 1: formüller, result tutarlılığı, tanımlı adlar, uyarı', async () => {
    const { wb, report } = await build(input('standard-4'));
    const ws = wb.getWorksheet(SHEETS[0] as string)!;
    expect(ws.getCell('A1').value).toBe(TEYIT_UYARISI);
    expect(ws.getCell('A1').alignment?.wrapText).toBe(true);
    expect(rowOf(ws, 'Nizam').getCell(2).value).toBe('Ayrık');
    const cases: [string, string, number][] = [
      ['Maks. TAKS alanı (m²)', 'NetParsel*TAKS', report.maxTaksAreaM2 as number],
      ['Maks. emsal (m²)', 'NetParsel*KAKS', report.maxEmsalAreaM2],
      ['%30 tavanı (m²)', 'MaksEmsal*Oran', report.exemption30CapM2],
      ['Kalan emsal (m²)', 'MaksEmsal-KullanilanEmsal', report.remainingEmsalM2],
      ['Net parsel (m²)', 'TapuAlani-Terk', report.netParcelAreaM2],
    ];
    for (const [label, formula, expected] of cases) {
      const c = fx(rowOf(ws, label).getCell(2));
      expect(c.formula).toBe(formula);
      expect(round2(c.result)).toBe(round2(expected));
    }
    const names = ['TapuAlani', 'Terk', 'NetParsel', 'TAKS', 'KAKS', 'Oran', 'KullanilanEmsal', 'MaksEmsal'];
    for (const n of names) expect(wb.definedNames.getRanges(n).ranges.length, n).toBeGreaterThan(0);
  });

  it('TAKS null → "tanımsız", formül yok', async () => {
    const inp = input('standard-4');
    inp.zoning = { ...inp.zoning, taks: null };
    const { wb } = await build(inp);
    const c = rowOf(wb.getWorksheet(SHEETS[0] as string)!, 'Maks. TAKS alanı (m²)').getCell(2);
    expect(c.value).toBe('tanımsız');
  });

  it('Sayfa 2: toplam satırı SUM formülleri', async () => {
    const inp = input('standard-4');
    const { wb } = await build(inp);
    const ws = wb.getWorksheet(SHEETS[1] as string)!;
    const total = ws.getRow(ws.rowCount);
    expect(total.getCell(1).value).toBe('TOPLAM');
    const units = inp.program.units;
    const sums = [
      [5, units.reduce((s, u) => s + u.netAreaM2, 0)],
      [6, units.reduce((s, u) => s + u.grossEmsalAreaM2, 0)],
      [7, units.reduce((s, u) => s + (u.openCantileverBalconyM2 ?? 0), 0)],
      [8, units.reduce((s, u) => s + (u.recessedBalconyM2 ?? 0), 0)],
    ] as const;
    for (const [col, expected] of sums) {
      const c = fx(total.getCell(col));
      expect(c.formula).toMatch(/^SUM\(/);
      // exceljs okurken 0 sonucunu undefined döndürüyor (okuyucu quirk'i).
      expect(round2(c.result ?? 0)).toBe(round2(expected));
    }
  });

  it('Sayfa 3: FAIL dolgusu ve satır sayısı', async () => {
    const inp = input('standard-4');
    inp.zoning = { ...inp.zoning, kaks: 0.05 };
    const { wb, report } = await build(inp);
    const ws = wb.getWorksheet(SHEETS[2] as string)!;
    expect(ws.rowCount).toBe(groupAuditTrail(report).length + 1);
    let failRow: ExcelJS.Row | undefined;
    ws.eachRow((r) => {
      if (r.getCell(6).value === 'FAIL') failRow = r;
    });
    expect(failRow).toBeDefined();
    expect((failRow!.getCell(1).fill as ExcelJS.FillPattern).fgColor?.argb).toBe('FFFDE8E8');
  });

  it('Sayfa 4: kıyaslama başlıkları ve boş durum', async () => {
    const { wb } = await build(input('standard-4'), ['eight-floor', 'standard-4']);
    const ws = wb.getWorksheet(SHEETS[3] as string)!;
    expect(ws.getRow(1).values).toEqual([undefined, 'Kriter', 'AKTİF', 'Alt 1', 'Fark (Alt 1)', 'Alt 2', 'Fark (Alt 2)']);
    const { wb: wb0 } = await build(input('standard-4'));
    expect(wb0.getWorksheet(SHEETS[3] as string)!.getCell('A1').value).toBe('Kaydedilmiş alternatif yok.');
  });
});
