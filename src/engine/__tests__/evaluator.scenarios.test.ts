import { describe, it, expect } from 'vitest';
import { evaluateCompliance } from '../rules/evaluator';
import type { ComplianceReport } from '../schemas/report';
import { programOf, rectParcel, zoningOf } from './fixtures';

const audit = (r: ComplianceReport, id: string) => r.auditTrail.find((a) => a.ruleId === id);

describe('evaluateCompliance - zorunlu senaryolar', () => {
  it('1. standart 4 katlı ayrık konut: uygun, fail yok', () => {
    const units = [1, 2, 3, 4].map((f) => ({
      unitId: `U${f}`,
      floorNumber: f,
      netAreaM2: 100,
      grossEmsalAreaM2: 200,
      openCantileverBalconyM2: 10,
    }));
    const r = evaluateCompliance({
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf({ taks: 0.4, kaks: 1.6, maxFloors: 4 }),
      program: programOf({
        plannedFloors: 4,
        plannedFootprintM2: 240,
        units,
        poolExemptAreasM2: { commonStairsAndElevatorsM2: 20, floorHallsM2: 20 },
        nonPoolExemptAreasM2: {
          fireEscapeAndVestibuleM2: 30,
          basementParkingM2: 100,
          civilDefenseShelterM2: 20,
          technicalRoomsAndShaftsM2: 10,
        },
      }),
    });
    expect(r.isCompliant).toBe(true);
    expect(r.auditTrail.filter((a) => a.status === 'fail')).toHaveLength(0);
    expect(r.netParcelAreaM2).toBe(600);
    expect(r.appliedSetbacksM).toEqual({ front: 5, side: 3, rear: 3 });
    expect(r.buildableEnvelopeAreaM2).toBe(308);
    expect(r.maxTaksAreaM2).toBe(240);
    expect(r.effectiveMaxFootprintM2).toBe(240);
    expect(r.maxEmsalAreaM2).toBe(960);
    expect(r.exemption30CapM2).toBe(288);
    expect(r.poolTotalM2).toBe(80);
    expect(r.usedExemption30M2).toBe(80);
    expect(r.exemption30OverflowToEmsalM2).toBe(0);
    expect(r.nonPoolExemptTotalM2).toBe(160);
    expect(r.totalEmsalConsumedM2).toBe(800);
    expect(r.remainingEmsalM2).toBe(160);
  });

  it('2. 8 katlı ayrık: yan/arka 5.0, ön 5.0, ek formülde görünür', () => {
    const units = [1, 2, 3, 4, 5, 6, 7, 8].map((f) => ({
      unitId: `U${f}`,
      floorNumber: f,
      netAreaM2: 150,
      grossEmsalAreaM2: 250,
    }));
    const r = evaluateCompliance({
      parcel: rectParcel({ w: 30, d: 40 }),
      zoning: zoningOf({ taks: 0.6, kaks: 2.0, maxFloors: 8 }),
      program: programOf({
        plannedFloors: 8,
        plannedFootprintM2: 500,
        units,
        poolExemptAreasM2: { commonStairsAndElevatorsM2: 100, floorHallsM2: 100 },
      }),
    });
    expect(r.edgeSetbacksM.map((e) => e.setbackM)).toEqual([5, 5, 5, 5]);
    expect(r.appliedSetbacksM).toEqual({ front: 5, side: 5, rear: 5 });
    expect(audit(r, 'setback.side.edge-1')?.formula).toBe('3 + (8 - 4) × 0.5 = 5');
    expect(audit(r, 'setback.rear.edge-2')?.formula).toBe('3 + (8 - 4) × 0.5 = 5');
    expect(audit(r, 'setback.front.edge-0')?.formula).not.toContain('×');
    expect(r.buildableEnvelopeAreaM2).toBe(600);
    expect(r.maxTaksAreaM2).toBe(720);
    expect(r.effectiveMaxFootprintM2).toBe(600);
    expect(r.maxEmsalAreaM2).toBe(2400);
    expect(r.exemption30CapM2).toBe(720);
    expect(r.totalEmsalConsumedM2).toBe(2000);
    expect(r.isCompliant).toBe(true);
  });

  it('3. köşe parsel: iki ön kenar, zarf TAKS alanından küçük', () => {
    const r = evaluateCompliance({
      parcel: rectParcel({ w: 20, d: 25, roles: ['front_road', 'front_road', 'rear_neighbor', 'side_neighbor'] }),
      zoning: zoningOf({ taks: 0.5, kaks: 1.5, maxFloors: 4 }),
      program: programOf({ plannedFloors: 3, plannedFootprintM2: 200, units: [{ unitId: 'U1', floorNumber: 1, netAreaM2: 80, grossEmsalAreaM2: 100 }] }),
    });
    expect(r.edgeSetbacksM.map((e) => e.setbackM)).toEqual([5, 5, 3, 3]);
    expect(r.buildableEnvelopeAreaM2).toBe(204);
    expect(r.maxTaksAreaM2).toBe(250);
    expect(r.effectiveMaxFootprintM2).toBe(204);
    expect(r.effectiveMaxFootprintM2).toBe(r.buildableEnvelopeAreaM2);
    expect(r.maxEmsalAreaM2).toBe(750);
    expect(r.isCompliant).toBe(true);
  });

  it('4. terkli parsel: net 850, maxTaks ve maxEmsal net alandan', () => {
    const r = evaluateCompliance({
      parcel: rectParcel({ w: 25, d: 40, grossAreaM2: 1000, abandonmentAreaM2: 150 }),
      zoning: zoningOf({ taks: 0.4, kaks: 1.2, maxFloors: 4 }),
      program: programOf({
        plannedFloors: 3,
        plannedFootprintM2: 300,
        units: [{ unitId: 'U1', floorNumber: 1, netAreaM2: 300, grossEmsalAreaM2: 900 }],
      }),
    });
    expect(r.netParcelAreaM2).toBe(850);
    expect(r.maxTaksAreaM2).toBe(340);
    expect(r.maxEmsalAreaM2).toBe(1020);
    expect(r.buildableEnvelopeAreaM2).toBe(608);
    expect(r.effectiveMaxFootprintM2).toBe(340);
    expect(r.exemption30CapM2).toBe(306);
    expect(r.remainingEmsalM2).toBe(120);
    expect(r.isCompliant).toBe(true);
  });

  it('5. %30 havuz aşımı: warning (havuz) + fail (emsal), uygun değil', () => {
    const r = evaluateCompliance({
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf({ taks: 0.4, kaks: 1.0, maxFloors: 4 }),
      program: programOf({
        plannedFloors: 3,
        plannedFootprintM2: 200,
        units: [{ unitId: 'U1', floorNumber: 1, netAreaM2: 400, grossEmsalAreaM2: 590 }],
        poolExemptAreasM2: { commonStairsAndElevatorsM2: 100, floorHallsM2: 100 },
      }),
    });
    expect(r.maxEmsalAreaM2).toBe(600);
    expect(r.exemption30CapM2).toBe(180);
    expect(r.poolTotalM2).toBe(200);
    expect(r.usedExemption30M2).toBe(180);
    expect(r.exemption30OverflowToEmsalM2).toBe(20);
    expect(r.totalEmsalConsumedM2).toBe(610);
    expect(r.remainingEmsalM2).toBe(-10);
    expect(audit(r, 'exemption30.pool')?.status).toBe('warning');
    expect(audit(r, 'kaks.emsal-total')?.status).toBe('fail');
    expect(r.isCompliant).toBe(false);
  });

  it('6. balkon aşımı: 22 m² açık balkon, 100 m² net → 20 havuzda, 2 emsale', () => {
    const r = evaluateCompliance({
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf({ taks: 0.4, kaks: 1.6, maxFloors: 4 }),
      program: programOf({
        plannedFloors: 3,
        plannedFootprintM2: 200,
        units: [{ unitId: 'U1', floorNumber: 1, netAreaM2: 100, grossEmsalAreaM2: 300, openCantileverBalconyM2: 22 }],
      }),
    });
    expect(r.poolTotalM2).toBe(20);
    expect(r.usedExemption30M2).toBe(20);
    expect(r.balconyOverflowToEmsalM2).toBe(2);
    expect(r.totalEmsalConsumedM2).toBe(302);
    expect(r.remainingEmsalM2).toBe(658);
    const w = audit(r, 'exemption30.balcony.unit-U1');
    expect(w?.status).toBe('warning');
    expect(w?.result).toBe(2);
    expect(r.isCompliant).toBe(true);
  });

  const overrideProgram = programOf({
    plannedFloors: 4,
    plannedFootprintM2: 200,
    units: [{ unitId: 'U1', floorNumber: 1, netAreaM2: 100, grossEmsalAreaM2: 300, openCantileverBalconyM2: 5 }],
    poolExemptAreasM2: { commonStairsAndElevatorsM2: 10 },
  });

  it('7a. plan notu override: maxExemptionRatio 0.20 + overrides.defaultFrontSetbackM = 7', () => {
    const r = evaluateCompliance({
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf({
        taks: 0.4,
        kaks: 1.6,
        maxFloors: 4,
        overrides: { maxExemptionRatio: 0.2, defaultFrontSetbackM: 7 },
      }),
      program: overrideProgram,
    });
    expect(r.maxEmsalAreaM2).toBe(960);
    expect(r.exemption30CapM2).toBe(192);
    expect(r.edgeSetbacksM[0]?.setbackM).toBe(7);
    expect(r.buildableEnvelopeAreaM2).toBe(280);
    expect(audit(r, 'setback.front.edge-0')?.overrideApplied).toBe(true);
    expect(audit(r, 'setback.side.edge-1')?.overrideApplied).toBe(false);
    expect(audit(r, 'setback.rear.edge-2')?.overrideApplied).toBe(false);
    expect(audit(r, 'setback.side.edge-3')?.overrideApplied).toBe(false);
    expect(audit(r, 'exemption30.cap')?.overrideApplied).toBe(true);
    expect(audit(r, 'exemption30.pool')?.overrideApplied).toBe(true);
    expect(audit(r, 'exemption30.balcony')?.overrideApplied).toBe(false);
    expect(audit(r, 'exemption30.social-facility')?.overrideApplied).toBe(false);
    expect(audit(r, 'kaks.max-emsal')?.overrideApplied).toBe(false);
  });

  it('7b. plan notu override: maxExemptionRatio 0.20 + specifiedSetbacksM.front = 7', () => {
    const r = evaluateCompliance({
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf({
        taks: 0.4,
        kaks: 1.6,
        maxFloors: 4,
        specifiedSetbacksM: { front: 7, side: null, rear: null },
        overrides: { maxExemptionRatio: 0.2 },
      }),
      program: overrideProgram,
    });
    expect(r.exemption30CapM2).toBe(192);
    expect(r.edgeSetbacksM[0]?.setbackM).toBe(7);
    expect(r.buildableEnvelopeAreaM2).toBe(280);
    expect(audit(r, 'setback.front.edge-0')?.overrideApplied).toBe(true);
    expect(audit(r, 'setback.side.edge-1')?.overrideApplied).toBe(false);
    expect(audit(r, 'setback.rear.edge-2')?.overrideApplied).toBe(false);
    expect(audit(r, 'exemption30.cap')?.overrideApplied).toBe(true);
    expect(audit(r, 'exemption30.balcony')?.overrideApplied).toBe(false);
  });

  it('8. bitişik nizam: yan kenarlar adjacent_wall (0), zarf genişliği parsel genişliği', () => {
    const r = evaluateCompliance({
      parcel: rectParcel({
        w: 15,
        d: 30,
        roles: ['front_road', 'adjacent_wall', 'rear_neighbor', 'adjacent_wall'],
      }),
      zoning: zoningOf({ buildingOrder: 'bitisik', taks: 0.6, kaks: 2.0, maxFloors: 4 }),
      program: programOf({ plannedFloors: 4, plannedFootprintM2: 250, units: [{ unitId: 'U1', floorNumber: 1, netAreaM2: 80, grossEmsalAreaM2: 100 }] }),
    });
    expect(r.edgeSetbacksM.map((e) => e.setbackM)).toEqual([5, 0, 3, 0]);
    const xs = r.buildableEnvelopePolygon.map((p) => p[0]);
    const ys = r.buildableEnvelopePolygon.map((p) => p[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBe(15);
    expect(Math.min(...ys)).toBe(5);
    expect(Math.max(...ys)).toBe(27);
    expect(r.buildableEnvelopeAreaM2).toBe(330);
    expect(r.maxTaksAreaM2).toBe(270);
    expect(r.effectiveMaxFootprintM2).toBe(270);
    expect(r.isCompliant).toBe(true);
  });

  it('9. çöken zarf: dar parsel, zarf 0, polygon [], uygun değil', () => {
    const r = evaluateCompliance({
      parcel: rectParcel({ w: 6, d: 30 }),
      zoning: zoningOf({ taks: 0.4, kaks: 1.6, maxFloors: 4 }),
      program: programOf({ plannedFloors: 4, plannedFootprintM2: 50 }),
    });
    expect(r.buildableEnvelopeAreaM2).toBe(0);
    expect(r.buildableEnvelopePolygon).toEqual([]);
    expect(r.effectiveMaxFootprintM2).toBe(0);
    expect(audit(r, 'geometry.envelope')?.status).toBe('fail');
    expect(r.isCompliant).toBe(false);
  });
});

describe('evaluateCompliance - ek', () => {
  it('maxFloors aşımı isCompliant false yapar', () => {
    const r = evaluateCompliance({
      parcel: rectParcel({ w: 40, d: 40 }),
      zoning: zoningOf({ maxFloors: 4 }),
      program: programOf({ plannedFloors: 5 }),
    });
    expect(audit(r, 'setback.floors-exceed-max')?.status).toBe('fail');
    expect(r.isCompliant).toBe(false);
  });

  it('determinizm: aynı girdi iki kez aynı rapor', () => {
    const input = {
      parcel: rectParcel({ w: 20, d: 30 }),
      zoning: zoningOf(),
      program: programOf({
        plannedFloors: 6,
        units: [{ unitId: 'U1', floorNumber: 1, netAreaM2: 100, grossEmsalAreaM2: 300, openCantileverBalconyM2: 22 }],
      }),
    };
    expect(evaluateCompliance(input)).toEqual(evaluateCompliance(input));
  });

  it('wgs84 parsel değerlendirilebilir', () => {
    const h = 0.0005;
    const r = evaluateCompliance({
      parcel: {
        ...rectParcel({ w: 1, d: 1, grossAreaM2: 9492.85 }),
        coordinateSystem: 'wgs84_lnglat',
        polygonCoordinates: [
          [32 - h, 40 - h],
          [32 + h, 40 - h],
          [32 + h, 40 + h],
          [32 - h, 40 + h],
        ],
      },
      zoning: zoningOf(),
      program: programOf(),
    });
    // 85.28 x 111.32 m, yan 3+3, ön 5 + arka 3: (85.28-6) x (111.32-8) ≈ 8191
    expect(r.buildableEnvelopeAreaM2).toBeCloseTo(8191, -1);
  });
});
