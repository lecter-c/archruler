import { z } from 'zod';
import { EdgeRoleEnum } from './parcel';

export const AuditStepSchema = z.object({
  ruleId: z.string(),
  clause: z.string(),
  description: z.string(),
  formula: z.string(),
  result: z.union([z.number(), z.string()]),
  unit: z.enum(['m', 'm2', 'adet', 'oran']),
  status: z.enum(['pass', 'warning', 'fail']),
  overrideApplied: z.boolean(),
});
export type AuditStep = z.infer<typeof AuditStepSchema>;

export const ComplianceReportSchema = z.object({
  netParcelAreaM2: z.number(),
  appliedSetbacksM: z.object({ front: z.number(), side: z.number(), rear: z.number() }),
  edgeSetbacksM: z.array(
    z.object({
      edgeIndex: z.number().int(),
      role: EdgeRoleEnum,
      setbackM: z.number(),
      source: z.enum(['custom', 'specified', 'default', 'adjacent']),
      overrideApplied: z.boolean(),
    }),
  ),
  buildableEnvelopePolygon: z.array(z.tuple([z.number(), z.number()])),
  envelopeMethod: z.enum(['boolean', 'boolean-retry', 'halfplane-fallback']),
  buildableEnvelopeParts: z.array(z.array(z.tuple([z.number(), z.number()]))),
  buildableEnvelopeAreaM2: z.number(),
  maxTaksAreaM2: z.number().nullable(),
  plannedFootprintM2: z.number(),
  effectiveMaxFootprintM2: z.number(),
  maxEmsalAreaM2: z.number(),
  exemption30CapM2: z.number(),
  poolTotalM2: z.number(),
  usedExemption30M2: z.number(),
  exemption30OverflowToEmsalM2: z.number(),
  balconyOverflowToEmsalM2: z.number(),
  socialFacilityOverflowToEmsalM2: z.number(),
  recessedBalconyToEmsalM2: z.number(),
  nonPoolExemptTotalM2: z.number(),
  totalEmsalConsumedM2: z.number(),
  remainingEmsalM2: z.number(),
  parking: z.object({
    requiredCars: z.number(),
    requiredAreaM2: z.number(),
    providedAreaM2: z.number(),
    status: z.enum(['pass', 'warning']),
  }),
  shelter: z.object({
    required: z.boolean(),
    basis: z.enum(['residential_units', 'non_residential_emsal', 'mixed', 'tourism_beds']),
    unitCount: z.number(),
    emsalM2: z.number(),
    threshold: z.number(),
    persons: z.number(),
    requiredAreaM2: z.number(),
    providedAreaM2: z.number(),
    status: z.enum(['pass', 'warning', 'fail']),
    reason: z.string(),
  }),
  parcelIsConvex: z.boolean(),
  verdict: z.enum(['compliant', 'violation', 'incomplete']),
  missingInputs: z.array(z.string()),
  isCompliant: z.boolean(),
  paiyVersion: z.string(),
  auditTrail: z.array(AuditStepSchema),
});
export type ComplianceReport = z.infer<typeof ComplianceReportSchema>;
