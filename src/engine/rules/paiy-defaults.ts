/**
 * PAİY varsayılan değerleri ve sınırları. Tüm mevzuat sabitleri buradan okunur.
 */
export const PAIY_DEFAULTS = {
  maxExemptionRatio: 0.3,
  maxExemptionRatioCap: 0.3,
  balconyNetExemptionRatio: 0.2,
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
  /** Otopark Yön. Ek-1: konut bölümü brüt alan dilim üst sınırları (m², üst sınır hariç). */
  parkingBandUpperLimitsM2: [80, 120, 180],
  /** Dilim başına araç katsayısı (dilim sayısı = üst sınır sayısı + 1). */
  parkingCarsPerUnitByBand: [1 / 3, 1 / 2, 1, 2],
  parkingCommercialM2PerCar: 50,
  /** Ticari bağımsız bölüm başına asgari araç (Ek-1). */
  parkingMinCarsPerCommercialUnit: 1,
  parkingAreaPerCarM2: 20,
  shelterResidentialUnitThreshold: 10,
  shelterNonResidentialEmsalThresholdM2: 1500,
  shelterIndustrialEmsalThresholdM2: 2000,
  /** Sığınak Yön. m.7/ç: toplam yatak bu sayıya kadar (dahil) muaf. */
  shelterBedThreshold: 50,
  /** Sığınak Yön. m.8: konaklamada kişi = yatak × 1.2. */
  shelterPersonsPerBed: 1.2,
  /** PAİY m.5/6: planda TAKS yoksa azami oranlar. */
  maxTaksUnspecified: 0.4,
  maxTaksUnspecifiedWithSetbacks: 0.6,
  shelterPersons1Room: 2,
  shelterPersons2Room: 3,
  shelterPersonsDefault: 4,
  shelterCommercialM2PerPerson: 20,
  shelterM2PerPerson: 1,
  shelterMinAreaM2: 9,
  /** Yerel plan notu kısıtları; null = kısıt yok. */
  minParkingPerResidentialUnit: null,
  minResidentialUnitGrossM2: null,
  minResidentialUnitGrossSeverity: 'fail',
  /** Float gürültüsü için karşılaştırma toleransı (mevzuat değil, sayısal sabit). */
  comparisonEpsilon: 1e-9,
} as const;

export const PAIY_VERSION = {
  regulation: 'Planlı Alanlar İmar Yönetmeliği',
  abbreviation: 'PAİY',
  officialGazette: 'RG 03.07.2017 / 30113',
  engineRuleSetVersion: '1.1.0',
} as const;
