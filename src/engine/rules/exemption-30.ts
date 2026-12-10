import { z } from 'zod';
import { BuildingProgramSchema, type BuildingProgramInput } from '../schemas/program';
import { ZoningRulesSchema, type ZoningRulesInput } from '../schemas/zoning';
import type { AuditStep } from '../schemas/report';
import { PAIY_DEFAULTS as D } from './paiy-defaults';
import { round2 } from './round';

export interface Exemption30Input {
  maxEmsalAreaM2: number;
  zoning: ZoningRulesInput;
  program: BuildingProgramInput;
}

export interface Exemption30Result {
  exemption30CapM2: number;
  balconyInPoolM2: number;
  balconyOverflowToEmsalM2: number;
  recessedBalconyToEmsalM2: number;
  socialFacilityCapM2: number;
  socialFacilityInPoolM2: number;
  socialFacilityOverflowToEmsalM2: number;
  poolTotalM2: number;
  usedExemption30M2: number;
  exemption30OverflowToEmsalM2: number;
  nonPoolExemptTotalM2: number;
  unitsGrossEmsalM2: number;
  totalEmsalConsumedM2: number;
  remainingEmsalM2: number;
  audit: AuditStep[];
}

const differs = (a: number, b: number): boolean => Math.abs(a - b) > D.comparisonEpsilon;

export function computeExemption30(input: Exemption30Input): Exemption30Result {
  const maxEmsal = z.number().min(0).parse(input.maxEmsalAreaM2);
  const zoning = ZoningRulesSchema.parse(input.zoning);
  const program = BuildingProgramSchema.parse(input.program);
  const ov = zoning.overrides;
  const audit: AuditStep[] = [];

  const ratioOverridden = differs(ov.maxExemptionRatio, D.maxExemptionRatio);
  const balconyOverridden = differs(ov.balconyNetExemptionRatio, D.balconyNetExemptionRatio);
  const socialOverridden =
    differs(ov.socialFacilityMaxRatio, D.socialFacilityMaxRatio) ||
    differs(ov.socialFacilityMaxAreaM2, D.socialFacilityMaxAreaM2);

  // %30 havuz tavanı
  const cap = maxEmsal * ov.maxExemptionRatio;
  audit.push({
    ruleId: 'exemption30.cap',
    clause: 'PAİY Md. 5/8',
    description: 'Emsal harici bırakılabilecek havuz alanı üst sınırı',
    formula: `${round2(maxEmsal)} × ${ov.maxExemptionRatio} = ${round2(cap)}`,
    result: round2(cap),
    unit: 'm2',
    status: 'pass',
    overrideApplied: ratioOverridden,
  });

  // Açık çıkma balkonlar
  let balconyInPool = 0;
  let balconyOverflow = 0;
  let recessed = 0;
  let unitsGross = 0;
  for (const u of program.units) {
    unitsGross += u.grossEmsalAreaM2;
    recessed += u.recessedBalconyM2;
    const limit = u.netAreaM2 * ov.balconyNetExemptionRatio;
    const inPool = Math.min(u.openCantileverBalconyM2, limit);
    const overflow = Math.max(0, u.openCantileverBalconyM2 - limit);
    balconyInPool += inPool;
    balconyOverflow += overflow;
    if (overflow > 0) {
      audit.push({
        ruleId: `exemption30.balcony.unit-${u.unitId}`,
        clause: 'PAİY Md. 5/8',
        description: `Bağımsız bölüm ${u.unitId}: açık çıkma balkon net alanın %${round2(ov.balconyNetExemptionRatio * 100)} sınırını aşıyor, aşan kısım emsale dahil`,
        formula: `max(0, ${u.openCantileverBalconyM2} - ${round2(limit)}) = ${round2(overflow)}`,
        result: round2(overflow),
        unit: 'm2',
        status: 'warning',
        overrideApplied: balconyOverridden,
      });
    }
  }
  audit.push({
    ruleId: 'exemption30.balcony',
    clause: 'PAİY Md. 5/8',
    description: 'Açık çıkma balkonlardan havuza giren toplam alan',
    formula: `Σ min(açık balkon, net × ${ov.balconyNetExemptionRatio}) = ${round2(balconyInPool)}`,
    result: round2(balconyInPool),
    unit: 'm2',
    status: 'pass',
    overrideApplied: balconyOverridden,
  });

  if (recessed > 0) {
    audit.push({
      ruleId: 'exemption30.recessed-balcony',
      clause: 'PAİY Md. 5/8',
      description: 'Girintili (içe çekilmiş) balkonlar doğrudan emsale dahil',
      formula: `Σ girintili balkon = ${round2(recessed)}`,
      result: round2(recessed),
      unit: 'm2',
      status: 'pass',
      overrideApplied: false,
    });
  }

  // Sosyal tesis
  const socialCap = Math.min(maxEmsal * ov.socialFacilityMaxRatio, ov.socialFacilityMaxAreaM2);
  const social = program.poolExemptAreasM2.socialFacilityM2;
  const socialInPool = Math.min(social, socialCap);
  const socialOverflow = Math.max(0, social - socialCap);
  audit.push({
    ruleId: 'exemption30.social-facility',
    clause: 'PAİY Md. 5/8',
    description:
      socialOverflow > 0
        ? 'Sosyal tesis alanı sınırı aşıyor, aşan kısım emsale dahil'
        : 'Sosyal tesis alanı sınır içinde',
    formula: `min(${round2(maxEmsal)} × ${ov.socialFacilityMaxRatio}, ${ov.socialFacilityMaxAreaM2}) = ${round2(socialCap)}; havuza giren = ${round2(socialInPool)}`,
    result: round2(socialInPool),
    unit: 'm2',
    status: socialOverflow > 0 ? 'warning' : 'pass',
    overrideApplied: socialOverridden,
  });

  // Havuz toplamı
  const p = program.poolExemptAreasM2;
  const poolTotal = balconyInPool + p.commonStairsAndElevatorsM2 + p.floorHallsM2 + socialInPool + p.otherPoolExemptM2;
  const used = Math.min(poolTotal, cap);
  const overflow30 = Math.max(0, poolTotal - cap);
  audit.push({
    ruleId: 'exemption30.pool',
    clause: 'PAİY Md. 5/8',
    description:
      overflow30 > 0
        ? 'Havuz toplamı üst sınırı aşıyor, aşan kısım emsale dahil'
        : 'Havuz toplamı üst sınır içinde',
    formula: `min(${round2(poolTotal)}, ${round2(cap)}) = ${round2(used)}; taşan = ${round2(overflow30)}`,
    result: round2(used),
    unit: 'm2',
    status: overflow30 > 0 ? 'warning' : 'pass',
    overrideApplied: ratioOverridden,
  });

  // Havuza girmeyen kalemler
  const np = program.nonPoolExemptAreasM2;
  const nonPoolTotal =
    np.fireEscapeAndVestibuleM2 + np.basementParkingM2 + np.civilDefenseShelterM2 + np.technicalRoomsAndShaftsM2;
  audit.push({
    ruleId: 'exemption30.non-pool',
    clause: 'PAİY Md. 5/8 ve Md. 22',
    description: 'Havuza girmeyen emsal harici alanlar (yangın merdiveni, otopark, sığınak, teknik hacimler)',
    formula: `${np.fireEscapeAndVestibuleM2} + ${np.basementParkingM2} + ${np.civilDefenseShelterM2} + ${np.technicalRoomsAndShaftsM2} = ${round2(nonPoolTotal)}`,
    result: round2(nonPoolTotal),
    unit: 'm2',
    status: 'pass',
    overrideApplied: false,
  });

  // Toplam emsal
  const consumed = unitsGross + recessed + balconyOverflow + socialOverflow + overflow30;
  const remaining = maxEmsal - consumed;
  const over = consumed > maxEmsal + D.comparisonEpsilon;
  audit.push({
    ruleId: 'kaks.emsal-total',
    clause: 'PAİY Md. 5',
    description: over ? 'Toplam emsal azami emsali aşıyor' : 'Toplam emsal azami emsal içinde',
    formula: `${round2(unitsGross)} + ${round2(recessed)} + ${round2(balconyOverflow)} + ${round2(socialOverflow)} + ${round2(overflow30)} = ${round2(consumed)} ${over ? '>' : '≤'} ${round2(maxEmsal)}`,
    result: round2(consumed),
    unit: 'm2',
    status: over ? 'fail' : 'pass',
    overrideApplied: false,
  });

  return {
    exemption30CapM2: cap,
    balconyInPoolM2: balconyInPool,
    balconyOverflowToEmsalM2: balconyOverflow,
    recessedBalconyToEmsalM2: recessed,
    socialFacilityCapM2: socialCap,
    socialFacilityInPoolM2: socialInPool,
    socialFacilityOverflowToEmsalM2: socialOverflow,
    poolTotalM2: poolTotal,
    usedExemption30M2: used,
    exemption30OverflowToEmsalM2: overflow30,
    nonPoolExemptTotalM2: nonPoolTotal,
    unitsGrossEmsalM2: unitsGross,
    totalEmsalConsumedM2: consumed,
    remainingEmsalM2: remaining,
    audit,
  };
}
