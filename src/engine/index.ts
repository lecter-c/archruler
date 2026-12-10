export * from './schemas';
export { PAIY_DEFAULTS, PAIY_VERSION } from './rules/paiy-defaults';
export { round2 } from './rules/round';
export { computeSetbacks, type SetbackResult, type EdgeSetback } from './rules/setbacks';
export {
  toLocalMetric,
  polygonSignedArea,
  polygonArea,
  computeBuildableEnvelope,
  type Point,
  type EnvelopeResult,
} from './rules/geometry';
export { computeTaksKaks, type TaksKaksInput, type TaksKaksResult } from './rules/taks-kaks';
export { computeExemption30, type Exemption30Input, type Exemption30Result } from './rules/exemption-30';
export { evaluateCompliance, type EvaluateInput } from './rules/evaluator';
export { computeHeight, type HeightInput } from './rules/height';
export { concaveVertexCount, isConvexPolygon } from './rules/geometry';
export { rectParcel, zoningOf, programOf, STD_ROLES, type Roles } from './presets/builders';
export { SCENARIO_PRESETS, type ScenarioPreset } from './presets/scenarios';
export {
  MUNICIPALITY_PRESETS,
  MunicipalityPresetSchema,
  TEYIT_UYARISI,
  applyMunicipalityPreset,
  type MunicipalityPreset,
} from './presets/municipality-presets';
export { computePlanNotes, type PlanNotesInput } from './rules/plan-notes';
