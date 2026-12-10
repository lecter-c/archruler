import { BuildingProgramSchema, type BuildingProgramInput } from '../schemas/program';
import { ZoningRulesSchema, type ZoningRulesInput } from '../schemas/zoning';
import type { AuditStep } from '../schemas/report';
import { PAIY_DEFAULTS as D } from './paiy-defaults';
import { round2 } from './round';

export interface AuxiliaryInput {
  zoning: ZoningRulesInput;
  program: BuildingProgramInput;
  /** exemption-30 çıktısı: emsale konu toplam alan (m²). */
  emsalConsumedM2: number;
}

export interface ParkingResult {
  /** Kesirli toplam talep (yuvarlanmamış). */
  requiredCarsExact: number;
  requiredCars: number;
  requiredAreaM2: number;
  providedAreaM2: number;
  status: 'pass' | 'warning';
}

export interface ShelterResult {
  required: boolean;
  basis: 'residential_units' | 'non_residential_emsal';
  unitCount: number;
  emsalM2: number;
  threshold: number;
  persons: number;
  requiredAreaM2: number;
  providedAreaM2: number;
  status: 'pass' | 'fail';
}

export interface AuxiliaryResult {
  parking: ParkingResult;
  shelter: ShelterResult;
  audit: AuditStep[];
}

const differs = (a: number, b: number): boolean => Math.abs(a - b) > D.comparisonEpsilon;
const arrDiffers = (a: readonly number[], b: readonly number[]): boolean =>
  a.length !== b.length || a.some((v, i) => differs(v, b[i] ?? Number.NaN));

/** Üstten yuvarlama; float gürültüsü için epsilon payı bırakır. */
const ceilEps = (x: number): number => Math.max(0, Math.ceil(x - D.comparisonEpsilon));

const trNum = (n: number): string => String(round2(n)).replace('.', ',');

/** 0.3333 → "1/3", 0.5 → "1/2", 2 → "2"; sadeleşmezse ondalık. */
function fmtCoef(c: number): string {
  if (Math.abs(c - Math.round(c)) < D.comparisonEpsilon) return String(Math.round(c));
  for (let den = 2; den <= 12; den += 1) {
    const num = Math.round(c * den);
    if (num > 0 && Math.abs(c * den - num) < 1e-6) return `${num}/${den}`;
  }
  return trNum(c);
}

export function computeAuxiliary(input: AuxiliaryInput): AuxiliaryResult {
  const zoning = ZoningRulesSchema.parse(input.zoning);
  const program = BuildingProgramSchema.parse(input.program);
  const ov = zoning.overrides;
  const emsal = input.emsalConsumedM2;
  const defaultUsage: 'konut' | 'ticaret' =
    zoning.usage === 'konut' || zoning.usage === 'ticaret_konut' ? 'konut' : 'ticaret';
  const usageOf = (u: { usage?: 'konut' | 'ticaret' | undefined }): 'konut' | 'ticaret' => u.usage ?? defaultUsage;

  // --- Otopark ---
  const limits = ov.parkingBandUpperLimitsM2;
  const coefs = ov.parkingCarsPerUnitByBand;
  const bandCounts: number[] = coefs.map(() => 0);
  let resCars = 0;
  let resUnits = 0;
  let commercialCars = 0;
  const commercialTerms: string[] = [];
  for (const u of program.units) {
    if (usageOf(u) === 'konut') {
      let band = 0;
      for (const lim of limits) if (u.grossEmsalAreaM2 >= lim - D.comparisonEpsilon) band += 1;
      bandCounts[band] = (bandCounts[band] ?? 0) + 1;
      resCars += coefs[band] ?? 0;
      resUnits += 1;
    } else {
      const byArea = ov.parkingCommercialM2PerCar > 0 ? u.grossEmsalAreaM2 / ov.parkingCommercialM2PerCar : 0;
      commercialCars += Math.max(ov.parkingMinCarsPerCommercialUnit, byArea);
      commercialTerms.push(
        `max(${ov.parkingMinCarsPerCommercialUnit}, ${trNum(u.grossEmsalAreaM2)}/${ov.parkingCommercialM2PerCar})`,
      );
    }
  }
  const minPark = ov.minParkingPerResidentialUnit;
  const resFloor = minPark === null ? 0 : resUnits * minPark;
  const carsExact = (minPark === null ? resCars : Math.max(resCars, resFloor)) + commercialCars;
  const cars = ceilEps(carsExact);
  const parkReqArea = cars * ov.parkingAreaPerCarM2;
  const parkProvided = program.nonPoolExemptAreasM2.basementParkingM2;
  const parkShort = parkProvided < parkReqArea - D.comparisonEpsilon;
  const terms: string[] = [];
  const bandTerms: string[] = [];
  bandCounts.forEach((n, i) => {
    if (n > 0) bandTerms.push(`${n}×${fmtCoef(coefs[i] ?? 0)}`);
  });
  const bandSum = bandTerms.length > 0 ? bandTerms.join(' + ') : '0';
  if (minPark !== null) terms.push(`max(${bandSum}, ${resUnits}×${minPark})`);
  else terms.push(...bandTerms);
  terms.push(...commercialTerms);
  const parkingOverridden =
    arrDiffers(limits, D.parkingBandUpperLimitsM2) ||
    arrDiffers(coefs, D.parkingCarsPerUnitByBand) ||
    differs(ov.parkingCommercialM2PerCar, D.parkingCommercialM2PerCar) ||
    differs(ov.parkingMinCarsPerCommercialUnit, D.parkingMinCarsPerCommercialUnit) ||
    minPark !== null;
  const areaOverridden = differs(ov.parkingAreaPerCarM2, D.parkingAreaPerCarM2);

  const audit: AuditStep[] = [
    {
      ruleId: 'parking.demand',
      clause: 'Otopark Yön. m.8 / Ek-1 (Dükkân, Mağaza, Büro)',
      description: 'Bağımsız bölümlerin kesirli otopark talebi toplanır, sonda bir kez yukarı yuvarlanır',
      formula: `${terms.length > 0 ? terms.join(' + ') : '0'} = ${trNum(carsExact)} → ${cars}`,
      result: cars,
      unit: 'adet',
      status: 'pass',
      overrideApplied: parkingOverridden,
    },
    {
      ruleId: 'parking.area',
      clause: 'Otopark Yön. m.8 / Ek-1',
      description: parkShort
        ? `Otopark alanı yetersiz: ${trNum(parkReqArea - parkProvided)} m² (${Math.ceil((parkReqArea - parkProvided) / (ov.parkingAreaPerCarM2 || 1))} araç) eksik`
        : 'Otopark alanı yeterli',
      formula: `${cars} × ${ov.parkingAreaPerCarM2} = ${trNum(parkReqArea)}; sağlanan = ${trNum(parkProvided)}`,
      result: round2(parkReqArea),
      unit: 'm2',
      status: parkShort ? 'warning' : 'pass',
      overrideApplied: areaOverridden,
    },
  ];

  // --- Sığınak ---
  const allResidential = program.units.every((u) => usageOf(u) === 'konut');
  const unitCount = program.units.length;
  const basis: ShelterResult['basis'] = allResidential ? 'residential_units' : 'non_residential_emsal';
  const threshold = allResidential
    ? ov.shelterResidentialUnitThreshold
    : ov.shelterNonResidentialEmsalThresholdM2;
  const required = allResidential
    ? unitCount >= ov.shelterResidentialUnitThreshold - D.comparisonEpsilon
    : emsal >= ov.shelterNonResidentialEmsalThresholdM2 - D.comparisonEpsilon;
  let persons = 0;
  let nonResGross = 0;
  for (const u of program.units) {
    if (usageOf(u) === 'konut') {
      persons +=
        u.roomCount === 1
          ? ov.shelterPersons1Room
          : u.roomCount === 2
            ? ov.shelterPersons2Room
            : ov.shelterPersonsDefault;
    } else {
      nonResGross += u.grossEmsalAreaM2;
    }
  }
  if (nonResGross > 0 && ov.shelterCommercialM2PerPerson > 0) {
    persons += ceilEps(nonResGross / ov.shelterCommercialM2PerPerson);
  }
  const shelterReqArea = required ? Math.max(persons * ov.shelterM2PerPerson, ov.shelterMinAreaM2) : 0;
  const shelterProvided = program.nonPoolExemptAreasM2.civilDefenseShelterM2;
  const shelterShort = required && shelterProvided < shelterReqArea - D.comparisonEpsilon;
  const reqOverridden =
    differs(ov.shelterResidentialUnitThreshold, D.shelterResidentialUnitThreshold) ||
    differs(ov.shelterNonResidentialEmsalThresholdM2, D.shelterNonResidentialEmsalThresholdM2);
  const shelterAreaOverridden =
    differs(ov.shelterPersons1Room, D.shelterPersons1Room) ||
    differs(ov.shelterPersons2Room, D.shelterPersons2Room) ||
    differs(ov.shelterPersonsDefault, D.shelterPersonsDefault) ||
    differs(ov.shelterCommercialM2PerPerson, D.shelterCommercialM2PerPerson) ||
    differs(ov.shelterM2PerPerson, D.shelterM2PerPerson) ||
    differs(ov.shelterMinAreaM2, D.shelterMinAreaM2);

  const reqFormula = allResidential
    ? `konut bağımsız bölüm sayısı ${unitCount} ${required ? '≥' : '<'} ${ov.shelterResidentialUnitThreshold}`
    : `emsale konu alan ${trNum(emsal)} ${required ? '≥' : '<'} ${ov.shelterNonResidentialEmsalThresholdM2}`;
  audit.push(
    {
      ruleId: 'shelter.requirement',
      clause: 'Sığınak Yön. m.7',
      description: required ? 'Sığınak yapılması zorunlu' : 'Sığınak yapılması zorunlu değil (muaf)',
      formula: reqFormula,
      result: required ? 'ZORUNLU' : 'MUAF',
      unit: 'adet',
      status: 'pass',
      overrideApplied: reqOverridden,
    },
    {
      ruleId: 'shelter.area',
      clause: 'Sığınak Yön. m.8',
      description: !required
        ? 'Sığınak muaf, alan koşulu aranmaz'
        : shelterShort
          ? `Sığınak net alanı yetersiz: ${trNum(shelterReqArea - shelterProvided)} m² eksik`
          : 'Sığınak net alanı yeterli',
      formula: required
        ? `max(${persons} × ${ov.shelterM2PerPerson}, ${ov.shelterMinAreaM2}) = ${trNum(shelterReqArea)}; sağlanan = ${trNum(shelterProvided)}`
        : 'muaf: gerekli alan = 0',
      result: round2(shelterReqArea),
      unit: 'm2',
      status: shelterShort ? 'fail' : 'pass',
      overrideApplied: shelterAreaOverridden,
    },
  );

  return {
    parking: {
      requiredCarsExact: carsExact,
      requiredCars: cars,
      requiredAreaM2: parkReqArea,
      providedAreaM2: parkProvided,
      status: parkShort ? 'warning' : 'pass',
    },
    shelter: {
      required,
      basis,
      unitCount,
      emsalM2: emsal,
      threshold,
      persons,
      requiredAreaM2: shelterReqArea,
      providedAreaM2: shelterProvided,
      status: shelterShort ? 'fail' : 'pass',
    },
    audit,
  };
}
