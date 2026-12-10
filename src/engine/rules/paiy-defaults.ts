/**
 * PAİY varsayılan değerleri ve sınırları. Tüm mevzuat sabitleri buradan okunur.
 */
export const PAIY_DEFAULTS = {
  maxExemptionRatio: 0.3,
  maxExemptionRatioCap: 0.3,
  balconyNetExemptionRatio: 0.15,
  balconyNetExemptionRatioCap: 0.3,
  socialFacilityMaxRatio: 0.05,
  socialFacilityMaxAreaM2: 1000,
  extraSetbackPerFloorAbove4M: 0.5,
  defaultFrontSetbackM: 5.0,
  defaultSideSetbackM: 3.0,
  defaultRearSetbackM: 3.0,
  allowRoofDuplex: true,
  maxCantileverDepthM: 1.5,
  floorThresholdForExtraSetback: 4,
  /** Float gürültüsü için karşılaştırma toleransı (mevzuat değil, sayısal sabit). */
  comparisonEpsilon: 1e-9,
} as const;

export const PAIY_VERSION = {
  regulation: 'Planlı Alanlar İmar Yönetmeliği',
  abbreviation: 'PAİY',
  officialGazette: 'RG 03.07.2017 / 30113',
  engineRuleSetVersion: '1.0.0',
} as const;
