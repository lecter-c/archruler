import { ZoningRulesSchema, type ZoningRulesInput } from '../schemas/zoning';
import { BuildingProgramSchema, type BuildingProgramInput } from '../schemas/program';
import type { AuditStep } from '../schemas/report';
import { PAIY_DEFAULTS as D } from './paiy-defaults';

export interface HeightInput {
  zoning: ZoningRulesInput;
  program: BuildingProgramInput;
}

/** Yençok (azami bina yüksekliği) kontrolü. Yençok yoksa adım üretilmez; yükseklik eksikse uyarı. */
export function computeHeight(input: HeightInput): { audit: AuditStep[] } {
  const zoning = ZoningRulesSchema.parse(input.zoning);
  const program = BuildingProgramSchema.parse(input.program);
  const yencok = zoning.yencokM;
  const planned = program.plannedHeightM;
  if (yencok === null) return { audit: [] };
  if (planned === undefined) {
    return {
      audit: [
        {
          ruleId: 'height.yencok',
          clause: 'PAİY Yençok (imar planı)',
          description: 'Yençok kontrol edilemedi: planlanan yükseklik girilmedi',
          formula: `planlanan yükseklik = ? (Yençok ${yencok})`,
          result: 'kontrol edilemedi',
          unit: 'm',
          status: 'warning',
          overrideApplied: false,
        },
      ],
    };
  }

  const over = planned > yencok + D.comparisonEpsilon;
  return {
    audit: [
      {
        ruleId: 'height.yencok',
        clause: 'PAİY Yençok (imar planı)',
        description: over ? 'Planlanan yükseklik Yençok sınırını aşıyor' : 'Planlanan yükseklik Yençok sınırı içinde',
        formula: `${planned} ${over ? '>' : '≤'} ${yencok}`,
        result: planned,
        unit: 'm',
        status: over ? 'fail' : 'pass',
        overrideApplied: false,
      },
    ],
  };
}
