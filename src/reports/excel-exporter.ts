import type ExcelJS from 'exceljs';
import {
  BuildingProgramSchema,
  ParcelSchema,
  TEYIT_UYARISI,
  ZoningRulesSchema,
  type BuildingProgramInput,
  type ComplianceReport,
  type ParcelInput,
  type ZoningRulesInput,
} from '../engine';
import { buildComparison, type ComparisonEntry, type Tone } from './comparison';
import { groupAuditTrail } from './group-audit';

export interface ExcelExportInput {
  parcel: ParcelInput;
  zoning: ZoningRulesInput;
  program: BuildingProgramInput;
  report: ComplianceReport;
  projectName: string;
  presetName: string | null;
  alternatives: ComparisonEntry[];
  activeEntry: ComparisonEntry;
}

export const EXCEL_SHEETS = ['Özet & Künye', 'Bağımsız Bölümler', 'Denetim İzi', 'Alternatif Kıyaslama'] as const;

const NUM = '#,##0.00';
const RATIO = '0.00';
const INT = '0';
const MIN_W = 10;
const MAX_W = 60;

const fill = (argb: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const THIN: Partial<ExcelJS.Borders> = {
  top: { style: 'thin' },
  left: { style: 'thin' },
  bottom: { style: 'thin' },
  right: { style: 'thin' },
};
const TONE_COLOR: Record<Tone, string | null> = { better: 'FF1B5E20', worse: 'FFC62828', same: null, none: null };
const USAGE_LABEL = { konut: 'Konut', ticaret: 'Ticaret', ticaret_konut: 'Ticaret+Konut', turizm: 'Turizm', sanayi: 'Sanayi' } as const;
const ORDER_LABEL = { ayrik: 'Ayrık', bitisik: 'Bitişik', blok: 'Blok', ikiz: 'İkiz' } as const;
const STATUS = { pass: 'PASS', warning: 'WARN', fail: 'FAIL' } as const;
const STATUS_FILL = { pass: null, warning: 'FFFFF4E0', fail: 'FFFDE8E8' } as const;

/** İndirme dosya adı: archruler_<ad>.xlsx. */
export function excelFileName(projectName: string): string {
  const safe = projectName.trim().replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^_+|_+$/g, '');
  return `archruler_${safe || 'proje'}.xlsx`;
}

function headerRow(row: ExcelJS.Row): void {
  row.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = fill('FF111111');
    c.border = THIN;
  });
}

/** Kenarlık, içerik genişliği (min 10, max 60) ve ilk satır dondurma. */
function finish(ws: ExcelJS.Worksheet, skipRows: number[] = []): void {
  const widths: number[] = [];
  ws.eachRow((row, r) => {
    row.eachCell((c, col) => {
      c.border = THIN;
      if (skipRows.includes(r)) return;
      const v = c.value;
      const t = v !== null && typeof v === 'object' && 'result' in v ? String(v.result ?? '') : String(v ?? '');
      widths[col - 1] = Math.max(widths[col - 1] ?? 0, t.length + 2);
    });
  });
  widths.forEach((w, i) => {
    ws.getColumn(i + 1).width = Math.min(MAX_W, Math.max(MIN_W, w));
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

function summarySheet(wb: ExcelJS.Workbook, input: ExcelExportInput): void {
  const parcel = ParcelSchema.parse(input.parcel);
  const zoning = ZoningRulesSchema.parse(input.zoning);
  const { report: r } = input;
  const ws = wb.addWorksheet(EXCEL_SHEETS[0]);
  const sheetRef = `'${EXCEL_SHEETS[0]}'`;

  ws.addRow([TEYIT_UYARISI]);
  ws.mergeCells('A1:C1');
  const warn = ws.getCell('A1');
  warn.font = { italic: true };
  warn.fill = fill('FFFFF4E0');
  warn.alignment = { wrapText: true, vertical: 'middle' };
  ws.getRow(1).height = 36;

  const section = (title: string): void => headerRow(ws.addRow([title, 'Değer', 'Birim']));
  /** Satır ekler; `name` verilirse hücreye tanımlı ad bağlar. */
  const put = (label: string, value: ExcelJS.CellValue, unit = '', fmt?: string, name?: string): void => {
    const row = ws.addRow([label, value, unit]);
    const c = row.getCell(2);
    if (fmt) c.numFmt = fmt;
    if (name) wb.definedNames.add(`${sheetRef}!$B$${row.number}`, name);
  };
  const calc = (formula: string, result: number): ExcelJS.CellFormulaValue => ({ formula, result });

  section('KÜNYE');
  put('İl', parcel.il);
  put('İlçe', parcel.ilce);
  put('Mahalle', parcel.mahalle);
  put('Ada', parcel.ada);
  put('Parsel', parcel.parsel);
  put('Proje adı', input.projectName);
  put('Şablon adı', input.presetName ?? '—');

  section('İMAR');
  put('Nizam', ORDER_LABEL[zoning.buildingOrder]);
  put('TAKS', zoning.taks ?? 'tanımsız', '', RATIO, zoning.taks === null ? undefined : 'TAKS');
  put('KAKS', zoning.kaks, '', RATIO, 'KAKS');
  put('Maks. kat', zoning.maxFloors, 'adet', INT);
  put('Yençok', zoning.yencokM ?? '—', zoning.yencokM === null ? '' : 'm', NUM);
  put('%30 oranı', zoning.overrides.maxExemptionRatio, '', RATIO, 'Oran');
  put('Kullanım', USAGE_LABEL[zoning.usage]);

  section('HESAP');
  put('Tapu alanı (m²)', parcel.grossAreaM2, 'm²', NUM, 'TapuAlani');
  put('Terk (m²)', parcel.abandonmentAreaM2, 'm²', NUM, 'Terk');
  put('Net parsel (m²)', calc('TapuAlani-Terk', r.netParcelAreaM2), 'm²', NUM, 'NetParsel');
  put(
    'Maks. TAKS alanı (m²)',
    zoning.taks === null || r.maxTaksAreaM2 === null ? 'tanımsız' : calc('NetParsel*TAKS', r.maxTaksAreaM2),
    'm²',
    NUM,
  );
  put('Maks. emsal (m²)', calc('NetParsel*KAKS', r.maxEmsalAreaM2), 'm²', NUM, 'MaksEmsal');
  put('%30 tavanı (m²)', calc('MaksEmsal*Oran', r.exemption30CapM2), 'm²', NUM);
  put('Kullanılan emsal (m²)', r.totalEmsalConsumedM2, 'm²', NUM, 'KullanilanEmsal');
  put('Kalan emsal (m²)', calc('MaksEmsal-KullanilanEmsal', r.remainingEmsalM2), 'm²', NUM);
  put('Zarf alanı (m²)', r.buildableEnvelopeAreaM2, 'm²', NUM);
  put('Etkin maks. taban (m²)', r.effectiveMaxFootprintM2, 'm²', NUM);
  put('Planlanan taban (m²)', r.plannedFootprintM2, 'm²', NUM);
  put('%30 kullanılan (m²)', r.usedExemption30M2, 'm²', NUM);
  put('%30 taşan (m²)', r.exemption30OverflowToEmsalM2, 'm²', NUM);
  put('%30 dışı toplam (m²)', r.nonPoolExemptTotalM2, 'm²', NUM);

  section('OTOPARK / SIĞINAK');
  put('Otopark gerekli araç', r.parking.requiredCars, 'adet', INT);
  put('Otopark gerekli (m²)', r.parking.requiredAreaM2, 'm²', NUM);
  put('Otopark sağlanan (m²)', r.parking.providedAreaM2, 'm²', NUM);
  put('Otopark durum', STATUS[r.parking.status]);
  put('Sığınak gerekli mi', r.shelter.required ? 'EVET' : 'HAYIR');
  put('Sığınak kişi', r.shelter.persons, 'kişi', INT);
  put('Sığınak gerekli (m²)', r.shelter.requiredAreaM2, 'm²', NUM);
  put('Sığınak sağlanan (m²)', r.shelter.providedAreaM2, 'm²', NUM);
  put('Sığınak durum', STATUS[r.shelter.status]);

  section('GENEL DURUM');
  put('Genel durum', r.isCompliant ? 'MEVZUATA UYGUN' : 'AYKIRILIK TESPİT EDİLDİ');
  finish(ws, [1]);
}

function unitsSheet(wb: ExcelJS.Workbook, input: ExcelExportInput): void {
  const zoning = ZoningRulesSchema.parse(input.zoning);
  const program = BuildingProgramSchema.parse(input.program);
  const ws = wb.addWorksheet(EXCEL_SHEETS[1]);
  headerRow(
    ws.addRow(['ID', 'Kat', 'Kullanım', 'Oda Sayısı', 'Net Alan (m²)', 'Emsal Brüt (m²)', 'Açık Balkon (m²)', 'Gömme Balkon (m²)']),
  );
  for (const u of program.units) {
    const row = ws.addRow([
      u.unitId,
      u.floorNumber,
      USAGE_LABEL[u.usage ?? zoning.usage],
      u.roomCount ?? '',
      u.netAreaM2,
      u.grossEmsalAreaM2,
      u.openCantileverBalconyM2,
      u.recessedBalconyM2,
    ]);
    for (let c = 5; c <= 8; c++) row.getCell(c).numFmt = NUM;
  }
  const last = ws.rowCount;
  const total = ws.addRow(['TOPLAM']);
  const cols = ['E', 'F', 'G', 'H'] as const;
  const keys = ['netAreaM2', 'grossEmsalAreaM2', 'openCantileverBalconyM2', 'recessedBalconyM2'] as const;
  cols.forEach((col, i) => {
    const key = keys[i] as (typeof keys)[number];
    const cell = total.getCell(5 + i);
    cell.value = { formula: `SUM(${col}2:${col}${last})`, result: program.units.reduce((s, u) => s + u[key], 0) };
    cell.numFmt = NUM;
  });
  total.font = { bold: true };
  finish(ws);
}

function auditSheet(wb: ExcelJS.Workbook, report: ComplianceReport): void {
  const ws = wb.addWorksheet(EXCEL_SHEETS[2]);
  headerRow(ws.addRow(['Madde', 'Açıklama', 'Formül', 'Sonuç', 'Birim', 'Durum', 'Override']));
  for (const g of groupAuditTrail(report)) {
    const s =
      g.kind === 'single'
        ? g.step
        : { clause: g.clause, description: g.label, formula: g.formula, result: g.setbackM, unit: g.unit, status: g.status, overrideApplied: g.overrideApplied };
    const row = ws.addRow([
      s.clause,
      s.description,
      s.formula,
      s.result,
      s.unit === 'm2' ? 'm²' : s.unit === 'oran' ? '' : s.unit,
      STATUS[s.status],
      s.overrideApplied ? 'EVET' : '',
    ]);
    if (typeof s.result === 'number') row.getCell(4).numFmt = s.unit === 'adet' ? INT : s.unit === 'oran' ? RATIO : NUM;
    const bg = STATUS_FILL[s.status];
    if (bg) row.eachCell({ includeEmpty: true }, (c) => (c.fill = fill(bg)));
  }
  finish(ws);
}

function comparisonSheet(wb: ExcelJS.Workbook, input: ExcelExportInput): void {
  const ws = wb.addWorksheet(EXCEL_SHEETS[3]);
  if (input.alternatives.length === 0) {
    ws.addRow(['Kaydedilmiş alternatif yok.']);
    finish(ws);
    return;
  }
  const m = buildComparison([input.activeEntry, ...input.alternatives], input.activeEntry.id);
  headerRow(ws.addRow(['Kriter', ...m.columns.flatMap((c, i) => (i === 0 ? [c.label] : [c.label, `Fark (${c.label})`]))]));
  for (const r of m.rows) {
    const row = ws.addRow([r.label]);
    r.cells.forEach((cell, i) => {
      const valueCol = i === 0 ? 2 : 1 + 2 * i;
      const vc = row.getCell(valueCol);
      vc.value = typeof cell.value === 'number' ? cell.value : cell.text;
      if (typeof cell.value === 'number') vc.numFmt = r.unit === 'adet' ? INT : NUM;
      const color = TONE_COLOR[cell.tone];
      if (!color) return;
      // Durum satırında ton değerin kendisinde, sayısal satırlarda fark hücresinde.
      const target = i > 0 && cell.diffText ? row.getCell(valueCol + 1) : vc;
      target.font = { color: { argb: color } };
    });
    r.cells.forEach((cell, i) => {
      if (i > 0 && cell.diffText) row.getCell(1 + 2 * i + 1).value = cell.diffText;
    });
  }
  finish(ws);
}

export async function exportExcel(input: ExcelExportInput): Promise<Uint8Array> {
  const { Workbook } = (await import('exceljs')).default;
  const wb = new Workbook();
  wb.creator = 'ArchRuler';
  summarySheet(wb, input);
  unitsSheet(wb, input);
  auditSheet(wb, input.report);
  comparisonSheet(wb, input);
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
