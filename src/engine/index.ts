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
