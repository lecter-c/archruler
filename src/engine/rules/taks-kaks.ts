import { z } from 'zod';
import { ParcelSchema, type ParcelInput } from '../schemas/parcel';
import { ZoningRulesSchema, type ZoningRulesInput } from '../schemas/zoning';
import type { AuditStep } from '../schemas/report';
import { PAIY_DEFAULTS as D } from './paiy-defaults';
import { round2 } from './round';

export interface TaksKaksInput {
  parcel: ParcelInput;
  zoning: ZoningRulesInput;
  buildableEnvelopeAreaM2: number;
  plannedFootprintM2: number;
}

export interface TaksKaksResult {
  netAreaM2: number;
  maxTaksAreaM2: number | null;
  effectiveMaxFootprintM2: number;
  maxEmsalAreaM2: number;
  audit: AuditStep[];
}

const NonNeg = z.number().min(0);

export function computeTaksKaks(input: TaksKaksInput): TaksKaksResult {
  const parcel = ParcelSchema.parse(input.parcel);
  const zoning = ZoningRulesSchema.parse(input.zoning);
  const envelope = NonNeg.parse(input.buildableEnvelopeAreaM2);
  const planned = NonNeg.parse(input.plannedFootprintM2);

  const net = parcel.grossAreaM2 - parcel.abandonmentAreaM2;
  if (net <= 0) {
    throw new Error(
      `Net parsel alanı pozitif olmalı (brüt ${parcel.grossAreaM2} - terk ${parcel.abandonmentAreaM2} = ${net})`,
    );
  }

  const maxTaks = zoning.taks !== null ? net * zoning.taks : null;
  const effective = maxTaks !== null ? Math.min(maxTaks, envelope) : envelope;
  const maxEmsal = net * zoning.kaks;
  const audit: AuditStep[] = [];

  audit.push({
    ruleId: 'taks.net-area',
    clause: 'PAİY Md. 4',
    description: 'Net parsel alanı (terk edilen alan düşülür)',
    formula: `${parcel.grossAreaM2} - ${parcel.abandonmentAreaM2} = ${round2(net)}`,
    result: round2(net),
    unit: 'm2',
    status: 'pass',
    overrideApplied: false,
  });

  audit.push({
    ruleId: 'taks.ratio',
    clause: 'PAİY Md. 4',
    description:
      maxTaks !== null ? 'TAKS ile izin verilen azami taban alanı' : 'TAKS tanımsız, zarf belirleyici',
    formula: maxTaks !== null && zoning.taks !== null ? `${round2(net)} × ${zoning.taks} = ${round2(maxTaks)}` : 'TAKS = tanımsız',
    result: maxTaks !== null ? round2(maxTaks) : 'TAKS tanımsız, zarf belirleyici',
    unit: 'm2',
    status: 'pass',
    overrideApplied: false,
  });

  const taksBinds = maxTaks !== null && maxTaks <= envelope;
  const overLimit = planned > effective + D.comparisonEpsilon;
  audit.push({
    ruleId: 'taks.footprint',
    clause: 'PAİY Md. 4',
    description: `Azami taban alanı: ${
      maxTaks === null ? 'TAKS tanımsız, yapılaşma zarfı belirleyici' : taksBinds ? 'TAKS sınırı belirleyici' : 'yapılaşma zarfı belirleyici'
    }; planlanan ${round2(planned)} m²${overLimit ? ' sınırı aşıyor' : ' sınır içinde'}`,
    formula:
      maxTaks !== null
        ? `min(${round2(maxTaks)}, ${round2(envelope)}) = ${round2(effective)}`
        : `zarf = ${round2(envelope)}`,
    result: round2(effective),
    unit: 'm2',
    status: overLimit ? 'fail' : 'pass',
    overrideApplied: false,
  });

  audit.push({
    ruleId: 'kaks.max-emsal',
    clause: 'PAİY Md. 5',
    description: 'KAKS ile izin verilen azami emsal alanı',
    formula: `${round2(net)} × ${zoning.kaks} = ${round2(maxEmsal)}`,
    result: round2(maxEmsal),
    unit: 'm2',
    status: 'pass',
    overrideApplied: false,
  });

  return {
    netAreaM2: net,
    maxTaksAreaM2: maxTaks,
    effectiveMaxFootprintM2: effective,
    maxEmsalAreaM2: maxEmsal,
    audit,
  };
}
