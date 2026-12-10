import { BuildingProgramSchema, type BuildingProgramInput } from '../schemas/program';
import { ZoningRulesSchema, type ZoningRulesInput } from '../schemas/zoning';
import type { AuditStep } from '../schemas/report';
import { PAIY_DEFAULTS as D } from './paiy-defaults';
import { round2 } from './round';

export interface PlanNotesInput {
  zoning: ZoningRulesInput;
  program: BuildingProgramInput;
}

/** Yerel plan notu: konut bölümü minimum brüt alanı. Alan null ise adım üretilmez. */
export function computePlanNotes(input: PlanNotesInput): AuditStep[] {
  const zoning = ZoningRulesSchema.parse(input.zoning);
  const program = BuildingProgramSchema.parse(input.program);
  const ov = zoning.overrides;
  const min = ov.minResidentialUnitGrossM2;
  if (min === null) return [];
  const defaultKonut = zoning.usage === 'konut' || zoning.usage === 'ticaret_konut';
  const violating = program.units.filter(
    (u) => (u.usage ?? (defaultKonut ? 'konut' : 'ticaret')) === 'konut' && u.grossEmsalAreaM2 < min - D.comparisonEpsilon,
  );
  if (violating.length === 0) {
    return [
      {
        ruleId: 'plan-note.min-unit-gross',
        clause: 'Plan Notu (yerel)',
        description: 'Tüm konut bölümleri minimum brüt alan şartını sağlıyor',
        formula: `brüt ≥ ${min}`,
        result: min,
        unit: 'm2',
        status: 'pass',
        overrideApplied: true,
      },
    ];
  }
  return violating.map((u) => ({
    ruleId: `plan-note.min-unit-gross.${u.unitId}`,
    clause: 'Plan Notu (yerel)',
    description: `Konut bölümü ${u.unitId} brüt alanı plan notundaki minimumun altında`,
    formula: `${round2(u.grossEmsalAreaM2)} < ${min}`,
    result: round2(u.grossEmsalAreaM2),
    unit: 'm2',
    status: ov.minResidentialUnitGrossSeverity,
    overrideApplied: true,
  }));
}
