import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateCompliance, toLocalMetric, type ParcelInput } from '../../engine';
import { programOf, zoningOf } from '../../engine/__tests__/fixtures';
import { importParcelFile } from '../../ingestion/parcel-importer';
import { chainEdges, formatEdgeRanges } from '../canvas/canvas-geometry';
import { CHAIN_MAX_TURN_DEG } from '../canvas/canvas-constants';
import { groupAuditTrail } from '../panels/compliance/group-audit';

const text = readFileSync(resolve(__dirname, '../../../samples/gaziantep-6693-1.json'), 'utf-8');
const { parcel } = importParcelFile('gaziantep-6693-1.json', text);

const run = (p: ParcelInput) =>
  evaluateCompliance({
    parcel: p,
    zoning: zoningOf({ buildingOrder: 'ayrik', taks: 0.4, kaks: 1.6, maxFloors: 5 }),
    program: programOf({ plannedFloors: 5, plannedFootprintM2: 0 }),
  });

const isSetback = (ruleId: string) => /^setback\.(front|side|rear|adjacent)\.edge-/.test(ruleId);

describe('formatEdgeRanges', () => {
  it('aralıkları özetler', () => {
    expect(formatEdgeRanges([0, 2, 3, 4, 10])).toBe('#0, #2–#4, #10');
    expect(formatEdgeRanges([4, 2, 3, 3])).toBe('#2–#4');
  });
});

describe('chainEdges', () => {
  it('dikdörtgende yalnız seed', () => {
    const rect: [number, number][] = [[0, 0], [10, 0], [10, 5], [0, 5]];
    expect(chainEdges(rect, 1, CHAIN_MAX_TURN_DEG)).toEqual([1]);
  });

  it('12-gen: 30° sapma → seed; eşik 31 → tüm halka', () => {
    const poly: [number, number][] = Array.from({ length: 12 }, (_, k) => [
      Math.cos((k * 2 * Math.PI) / 12) * 10,
      Math.sin((k * 2 * Math.PI) / 12) * 10,
    ]);
    expect(chainEdges(poly, 4, 25)).toEqual([4]);
    expect(chainEdges(poly, 4, 31)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('Gaziantep: kavisli bölümde >= 5 kenar, keskin köşede durur', () => {
    const local = toLocalMetric(parcel.polygonCoordinates, parcel.coordinateSystem);
    const chain = chainEdges(local, 8, CHAIN_MAX_TURN_DEG);
    expect(chain.length).toBeGreaterThanOrEqual(5);
    expect(chain.length).toBeLessThan(local.length);
  });
});

describe('groupAuditTrail (Gaziantep, 35 kenar)', () => {
  it('varsayılan kenarlar ≤ 4 setback satırına iner', () => {
    const report = run(parcel);
    const rows = groupAuditTrail(report);
    const sb = rows.filter((r) => (r.kind === 'single' ? isSetback(r.step.ruleId) : true));
    expect(sb.length).toBeLessThanOrEqual(4);
    const covered = rows.reduce(
      (n, r) => n + (r.kind === 'edgeGroup' ? r.edgeIndices.length : isSetback(r.step.ruleId) ? 1 : 0),
      0,
    );
    expect(covered).toBe(35);
  });

  it('özel çekmeli kenar ayrı satır, sıra korunur', () => {
    const edges = parcel.edges.map((e) => (e.edgeIndex === 5 ? { ...e, customSetbackM: 7 } : e));
    const report = run({ ...parcel, edges });
    const rows = groupAuditTrail(report);
    const single = rows.find((r) => r.kind === 'single' && r.step.ruleId.endsWith('.edge-5'));
    expect(single).toBeDefined();
    const nonSetbackOrder = rows.filter((r) => r.kind === 'single' && !isSetback(r.step.ruleId)).map((r) => (r.kind === 'single' ? r.step.ruleId : ''));
    expect(nonSetbackOrder).toEqual(report.auditTrail.filter((s) => !isSetback(s.ruleId)).map((s) => s.ruleId));
    const firstSb = rows.findIndex((r) => (r.kind === 'single' ? isSetback(r.step.ruleId) : true));
    expect(firstSb).toBe(report.auditTrail.findIndex((s) => isSetback(s.ruleId)));
  });

  it('fail kenar ayrı satır', () => {
    const report = run(parcel);
    const target = report.auditTrail.find((s) => s.ruleId === 'setback.side.edge-3' || isSetback(s.ruleId));
    expect(target).toBeDefined();
    const failed = {
      ...report,
      auditTrail: report.auditTrail.map((s) => (s === target ? { ...s, status: 'fail' as const } : s)),
    };
    const rows = groupAuditTrail(failed);
    expect(rows.some((r) => r.kind === 'single' && r.step.ruleId === target!.ruleId)).toBe(true);
  });
});
