import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateCompliance, polygonArea, toLocalMetric } from '../../engine';
import { programOf, zoningOf } from '../../engine/__tests__/fixtures';
import { importParcelFile } from '../parcel-importer';

describe('Gaziantep 6693-1 gerçek TKGM parseli', () => {
  const text = readFileSync(resolve(__dirname, '../../../samples/gaziantep-6693-1.json'), 'utf-8');
  const run = () => {
    const { parcel } = importParcelFile('gaziantep-6693-1.json', text);
    return {
      parcel,
      report: evaluateCompliance({
        parcel,
        zoning: zoningOf({ buildingOrder: 'ayrik', taks: 0.4, kaks: 1.6, maxFloors: 5 }),
        program: programOf({ plannedFloors: 5, plannedFootprintM2: 0 }),
      }),
    };
  };

  it('içe aktarma: 35 kenar, brüt alan 14094.31', () => {
    const { parcel } = importParcelFile('gaziantep-6693-1.json', text);
    expect(parcel.edges).toHaveLength(35);
    expect(parcel.grossAreaM2).toBe(14094.31);
  });

  it('zarf: 0 < alan < parsel alanı, parça var, deterministik, hızlı', () => {
    const t0 = performance.now();
    const { parcel, report } = run();
    const ms = performance.now() - t0;
    const computed = polygonArea(toLocalMetric(parcel.polygonCoordinates, parcel.coordinateSystem));
    expect(report.buildableEnvelopeAreaM2).toBeGreaterThan(0);
    expect(report.buildableEnvelopeAreaM2).toBeLessThan(computed);
    expect(report.envelopeMethod).not.toBe('halfplane-fallback');
    expect(report.buildableEnvelopeParts.length).toBeGreaterThanOrEqual(1);
    expect(run().report).toEqual(report);
    expect(ms).toBeLessThan(250);
    console.log(`GAZIANTEP zarf=${report.buildableEnvelopeAreaM2} parca=${report.buildableEnvelopeParts.length} ms=${ms.toFixed(1)}`);
  });
});
