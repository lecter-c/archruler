import { z } from 'zod';
import { PAIY_DEFAULTS as D } from '../rules/paiy-defaults';

export const BuildingOrderEnum = z.enum(['ayrik', 'bitisik', 'blok', 'ikiz']);
export type BuildingOrder = z.infer<typeof BuildingOrderEnum>;

export const RegulationOverridesSchema = z.object({
  maxExemptionRatio: z.number().min(0).max(D.maxExemptionRatioCap).default(D.maxExemptionRatio),
  balconyNetExemptionRatio: z
    .number()
    .min(0)
    .max(D.balconyNetExemptionRatioCap)
    .default(D.balconyNetExemptionRatio),
  socialFacilityMaxRatio: z.number().min(0).default(D.socialFacilityMaxRatio),
  socialFacilityMaxAreaM2: z.number().min(0).default(D.socialFacilityMaxAreaM2),
  extraSetbackPerFloorAbove4M: z.number().min(0).default(D.extraSetbackPerFloorAbove4M),
  defaultFrontSetbackM: z.number().min(0).default(D.defaultFrontSetbackM),
  defaultSideSetbackM: z.number().min(0).default(D.defaultSideSetbackM),
  defaultRearSetbackM: z.number().min(0).default(D.defaultRearSetbackM),
  allowRoofDuplex: z.boolean().default(D.allowRoofDuplex),
  maxCantileverDepthM: z.number().min(0).default(D.maxCantileverDepthM),
  parkingBandUpperLimitsM2: z
    .array(z.number().min(0))
    .length(3)
    .default([...D.parkingBandUpperLimitsM2]),
  parkingCarsPerUnitByBand: z
    .array(z.number().min(0))
    .length(4)
    .default([...D.parkingCarsPerUnitByBand]),
  parkingCommercialM2PerCar: z.number().min(0).default(D.parkingCommercialM2PerCar),
  parkingMinCarsPerCommercialUnit: z.number().min(0).default(D.parkingMinCarsPerCommercialUnit),
  parkingAreaPerCarM2: z.number().min(0).default(D.parkingAreaPerCarM2),
  shelterResidentialUnitThreshold: z.number().min(0).default(D.shelterResidentialUnitThreshold),
  shelterNonResidentialEmsalThresholdM2: z.number().min(0).default(D.shelterNonResidentialEmsalThresholdM2),
  shelterIndustrialEmsalThresholdM2: z.number().min(0).default(D.shelterIndustrialEmsalThresholdM2),
  shelterBedThreshold: z.number().min(0).default(D.shelterBedThreshold),
  shelterPersonsPerBed: z.number().min(0).default(D.shelterPersonsPerBed),
  maxTaksUnspecified: z.number().gt(0).max(1).default(D.maxTaksUnspecified),
  maxTaksUnspecifiedWithSetbacks: z.number().gt(0).max(1).default(D.maxTaksUnspecifiedWithSetbacks),
  shelterPersons1Room: z.number().min(0).default(D.shelterPersons1Room),
  shelterPersons2Room: z.number().min(0).default(D.shelterPersons2Room),
  shelterPersonsDefault: z.number().min(0).default(D.shelterPersonsDefault),
  shelterCommercialM2PerPerson: z.number().min(0).default(D.shelterCommercialM2PerPerson),
  shelterM2PerPerson: z.number().min(0).default(D.shelterM2PerPerson),
  shelterMinAreaM2: z.number().min(0).default(D.shelterMinAreaM2),
  minParkingPerResidentialUnit: z.number().nonnegative().nullable().default(D.minParkingPerResidentialUnit),
  minResidentialUnitGrossM2: z.number().positive().nullable().default(D.minResidentialUnitGrossM2),
  minResidentialUnitGrossSeverity: z.enum(['fail', 'warning']).default(D.minResidentialUnitGrossSeverity),
  sourceNote: z.string().optional(),
});
export type RegulationOverrides = z.infer<typeof RegulationOverridesSchema>;

const NullableSetback = z.number().min(0).nullable().default(null);

export const ZoningRulesSchema = z.object({
  buildingOrder: BuildingOrderEnum,
  taks: z.number().gt(0).max(1).nullable(),
  kaks: z.number().gt(0),
  maxFloors: z.number().int().min(1),
  yencokM: z.number().nullable(),
  specifiedSetbacksM: z
    .object({
      front: NullableSetback,
      side: NullableSetback,
      rear: NullableSetback,
    })
    .prefault({}),
  usage: z.enum(['konut', 'ticaret', 'ticaret_konut', 'turizm', 'sanayi']),
  overrides: RegulationOverridesSchema.prefault({}),
});
export type ZoningRules = z.infer<typeof ZoningRulesSchema>;
export type ZoningRulesInput = z.input<typeof ZoningRulesSchema>;
