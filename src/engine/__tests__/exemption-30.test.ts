import { describe, it, expect } from 'vitest';
import { computeExemption30 } from '../rules/exemption-30';
import { programOf, zoningOf } from './fixtures';

const unit = (over: Record<string, number | string> = {}) => ({
  unitId: 'U1',
  floorNumber: 1,
  netAreaM2: 100,
  grossEmsalAreaM2: 200,
  ...over,
});

describe('computeExemption30', () => {
  it('cap = maxEmsal × oran', () => {
    const r = computeExemption30({ maxEmsalAreaM2: 1000, zoning: zoningOf(), program: programOf() });
    expect(r.exemption30CapM2).toBeCloseTo(300, 9);
  });

  it('sosyal tesis sınırı: oran belirleyici (maxEmsal 400 → 20)', () => {
    const r = computeExemption30({
      maxEmsalAreaM2: 400,
      zoning: zoningOf(),
      program: programOf({ poolExemptAreasM2: { socialFacilityM2: 30 } }),
    });
    expect(r.socialFacilityCapM2).toBeCloseTo(20, 9);
    expect(r.socialFacilityInPoolM2).toBeCloseTo(20, 9);
    expect(r.socialFacilityOverflowToEmsalM2).toBeCloseTo(10, 9);
    expect(r.audit.find((a) => a.ruleId === 'exemption30.social-facility')?.status).toBe('warning');
  });

  it('sosyal tesis sınırı: mutlak üst sınır belirleyici (maxEmsal 40000 → 1000)', () => {
    const r = computeExemption30({
      maxEmsalAreaM2: 40000,
      zoning: zoningOf(),
      program: programOf({ poolExemptAreasM2: { socialFacilityM2: 1200 } }),
    });
    expect(r.socialFacilityCapM2).toBe(1000);
    expect(r.socialFacilityOverflowToEmsalM2).toBeCloseTo(200, 9);
    expect(r.totalEmsalConsumedM2).toBeCloseTo(200, 9);
  });

  it('havuza girmeyen kalemler havuz toplamına eklenmez', () => {
    const r = computeExemption30({
      maxEmsalAreaM2: 1000,
      zoning: zoningOf(),
      program: programOf({
        poolExemptAreasM2: { commonStairsAndElevatorsM2: 10 },
        nonPoolExemptAreasM2: {
          fireEscapeAndVestibuleM2: 5,
          basementParkingM2: 100,
          civilDefenseShelterM2: 20,
          technicalRoomsAndShaftsM2: 15,
        },
      }),
    });
    expect(r.poolTotalM2).toBe(10);
    expect(r.nonPoolExemptTotalM2).toBe(140);
    expect(r.totalEmsalConsumedM2).toBe(0);
    expect(r.audit.find((a) => a.ruleId === 'exemption30.non-pool')?.status).toBe('pass');
  });

  it('balkon aşımı ve girintili balkon emsale eklenir', () => {
    const r = computeExemption30({
      maxEmsalAreaM2: 1000,
      zoning: zoningOf(),
      program: programOf({
        units: [unit({ openCantileverBalconyM2: 22, recessedBalconyM2: 4 })],
      }),
    });
    expect(r.balconyInPoolM2).toBeCloseTo(15, 9);
    expect(r.balconyOverflowToEmsalM2).toBeCloseTo(7, 9);
    expect(r.recessedBalconyToEmsalM2).toBe(4);
    expect(r.totalEmsalConsumedM2).toBeCloseTo(211, 9);
    expect(r.remainingEmsalM2).toBeCloseTo(789, 9);
  });

  it('havuz aşımı emsale eklenir, remaining negatif olabilir', () => {
    const r = computeExemption30({
      maxEmsalAreaM2: 100,
      zoning: zoningOf(),
      program: programOf({
        units: [unit({ grossEmsalAreaM2: 95 })],
        poolExemptAreasM2: { commonStairsAndElevatorsM2: 40 },
      }),
    });
    // cap 30, taşan 10 → consumed 105
    expect(r.usedExemption30M2).toBeCloseTo(30, 9);
    expect(r.exemption30OverflowToEmsalM2).toBeCloseTo(10, 9);
    expect(r.remainingEmsalM2).toBeCloseTo(-5, 9);
    expect(r.audit.find((a) => a.ruleId === 'kaks.emsal-total')?.status).toBe('fail');
  });
});
