import { ParcelSchema, type ParcelInput } from '../schemas/parcel';
import { ZoningRulesSchema, type ZoningRulesInput } from '../schemas/zoning';
import { BuildingProgramSchema, type BuildingProgramInput } from '../schemas/program';
import { ComplianceReportSchema, type AuditStep, type ComplianceReport } from '../schemas/report';
import { PAIY_VERSION } from './paiy-defaults';
import { round2 } from './round';
import { computeSetbacks } from './setbacks';
import { computeBuildableEnvelope, concaveVertexCount, toLocalMetric } from './geometry';
import { computeHeight } from './height';
import { computeTaksKaks } from './taks-kaks';
import { computeExemption30 } from './exemption-30';
import { computeAuxiliary } from './auxiliary';
import { computePlanNotes } from './plan-notes';

export interface EvaluateInput {
  parcel: ParcelInput;
  zoning: ZoningRulesInput;
  program: BuildingProgramInput;
}

export function evaluateCompliance(input: EvaluateInput): ComplianceReport {
  const parcel = ParcelSchema.parse(input.parcel);
  const zoning = ZoningRulesSchema.parse(input.zoning);
  const program = BuildingProgramSchema.parse(input.program);

  const setbacks = computeSetbacks(parcel, zoning, program.plannedFloors);
  const local = toLocalMetric(parcel.polygonCoordinates, parcel.coordinateSystem);
  const envelope = computeBuildableEnvelope(local, setbacks.edgeSetbacks);
  const taks = computeTaksKaks({
    parcel,
    zoning,
    buildableEnvelopeAreaM2: envelope.areaM2,
    plannedFootprintM2: program.plannedFootprintM2,
  });
  const ex = computeExemption30({ maxEmsalAreaM2: taks.maxEmsalAreaM2, zoning, program });

  const aux = computeAuxiliary({ zoning, program, emsalConsumedM2: ex.totalEmsalConsumedM2 });

  const height = computeHeight({ zoning, program });
  const concaveCount = concaveVertexCount(local);
  const convexityAudit: AuditStep[] =
    concaveCount === 0
      ? []
      : [
          {
            ruleId: 'geometry.convexity',
            clause: 'PAİY Md. 23',
            description:
              'Parsel konkav (içbükey): zarf kenar bazlı boolean fark yöntemiyle hesaplandı; içbükey köşelerde dairesel güvenlik bölgesi uygulandı',
            formula: `konkav köşe sayısı = ${concaveCount}`,
            result: concaveCount,
            unit: 'adet',
            status: 'pass',
            overrideApplied: false,
          },
        ];

  const missingInputs: string[] = [];
  const inputAudit: AuditStep[] = [];
  const missing = (ruleId: string, label: string, unit: AuditStep['unit']) => {
    missingInputs.push(label);
    inputAudit.push({
      ruleId,
      clause: 'Girdi eksiksizliği',
      description: `${label} girilmedi; uygunluk sonucu verilemez`,
      formula: `${label} = 0`,
      result: 0,
      unit,
      status: 'warning',
      overrideApplied: false,
    });
  };
  if (program.units.length === 0) missing('program.units', 'Bağımsız bölümler', 'adet');
  if (program.plannedFootprintM2 === 0) missing('program.footprint', 'Planlanan taban alanı', 'm2');
  if (zoning.yencokM !== null && program.plannedHeightM === undefined) missingInputs.push('Planlanan yükseklik');
  if (aux.bedCountMissing) missingInputs.push('Yatak sayısı');

  const auditTrail: AuditStep[] = [
    ...inputAudit,
    ...setbacks.audit,
    ...height.audit,
    ...convexityAudit,
    ...envelope.audit,
    ...taks.audit,
    ...ex.audit,
    ...aux.audit,
    ...computePlanNotes({ zoning, program }),
  ];

  const verdict: ComplianceReport['verdict'] = auditTrail.some((s) => s.status === 'fail')
    ? 'violation'
    : missingInputs.length > 0
      ? 'incomplete'
      : 'compliant';

  return ComplianceReportSchema.parse({
    netParcelAreaM2: round2(taks.netAreaM2),
    appliedSetbacksM: {
      front: round2(setbacks.appliedSetbacksM.front),
      side: round2(setbacks.appliedSetbacksM.side),
      rear: round2(setbacks.appliedSetbacksM.rear),
    },
    edgeSetbacksM: setbacks.edgeSetbacks.map((e) => ({ ...e, setbackM: round2(e.setbackM) })),
    buildableEnvelopePolygon: envelope.polygon.map((p) => [round2(p[0]), round2(p[1])]),
    envelopeMethod: envelope.method,
    buildableEnvelopeParts: envelope.parts.map((part) => part.map((p) => [round2(p[0]), round2(p[1])])),
    buildableEnvelopeAreaM2: round2(envelope.areaM2),
    maxTaksAreaM2: round2(taks.maxTaksAreaM2),
    plannedFootprintM2: round2(program.plannedFootprintM2),
    effectiveMaxFootprintM2: round2(taks.effectiveMaxFootprintM2),
    maxEmsalAreaM2: round2(taks.maxEmsalAreaM2),
    exemption30CapM2: round2(ex.exemption30CapM2),
    poolTotalM2: round2(ex.poolTotalM2),
    usedExemption30M2: round2(ex.usedExemption30M2),
    exemption30OverflowToEmsalM2: round2(ex.exemption30OverflowToEmsalM2),
    balconyOverflowToEmsalM2: round2(ex.balconyOverflowToEmsalM2),
    socialFacilityOverflowToEmsalM2: round2(ex.socialFacilityOverflowToEmsalM2),
    recessedBalconyToEmsalM2: round2(ex.recessedBalconyToEmsalM2),
    nonPoolExemptTotalM2: round2(ex.nonPoolExemptTotalM2),
    totalEmsalConsumedM2: round2(ex.totalEmsalConsumedM2),
    remainingEmsalM2: round2(ex.remainingEmsalM2),
    parking: {
      requiredCars: aux.parking.requiredCars,
      requiredAreaM2: round2(aux.parking.requiredAreaM2),
      providedAreaM2: round2(aux.parking.providedAreaM2),
      status: aux.parking.status,
    },
    shelter: {
      required: aux.shelter.required,
      basis: aux.shelter.basis,
      unitCount: aux.shelter.unitCount,
      emsalM2: round2(aux.shelter.emsalM2),
      threshold: aux.shelter.threshold,
      persons: aux.shelter.persons,
      requiredAreaM2: round2(aux.shelter.requiredAreaM2),
      providedAreaM2: round2(aux.shelter.providedAreaM2),
      status: aux.shelter.status,
      reason: aux.shelter.reason,
    },
    parcelIsConvex: concaveCount === 0,
    verdict,
    missingInputs,
    isCompliant: verdict === 'compliant',
    paiyVersion: `${PAIY_VERSION.abbreviation} ${PAIY_VERSION.engineRuleSetVersion}`,
    auditTrail,
  });
}
