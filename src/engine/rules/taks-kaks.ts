import { z } from 'zod';
import { ParcelSchema, type Parcel, type ParcelInput } from '../schemas/parcel';
import { ZoningRulesSchema, type ZoningRules, type ZoningRulesInput } from '../schemas/zoning';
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
  maxTaksAreaM2: number;
  effectiveMaxFootprintM2: number;
  maxEmsalAreaM2: number;
  audit: AuditStep[];
}

const NonNeg = z.number().min(0);

const SETBACK_KEY = { front_road: 'front', side_neighbor: 'side', rear_neighbor: 'rear' } as const;

/** Planda TAKS yoksa uygulanacak oran ve gerekçesi (PAİY m.5/6). */
function unspecifiedTaks(parcel: Parcel, zoning: ZoningRules): { ratio: number; why: string; overridden: boolean } {
  const ov = zoning.overrides;
  const setbacksGiven = parcel.edges.every(
    (e) =>
      e.role === 'adjacent_wall' ||
      e.customSetbackM !== undefined ||
      zoning.specifiedSetbacksM[SETBACK_KEY[e.role]] !== null,
  );
  const detached = zoning.buildingOrder === 'ayrik' || zoning.buildingOrder === 'blok';
  const high = setbacksGiven || !detached;
  const ratio = high ? ov.maxTaksUnspecifiedWithSetbacks : ov.maxTaksUnspecified;
  return {
    ratio,
    why: setbacksGiven ? 'çekme mesafeleri ve KAKS verilmiş' : detached ? 'ayrık/blok nizam' : 'bitişik/ikiz nizam',
    overridden:
      Math.abs(ratio - (high ? D.maxTaksUnspecifiedWithSetbacks : D.maxTaksUnspecified)) > D.comparisonEpsilon,
  };
}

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

  const fallback = zoning.taks === null ? unspecifiedTaks(parcel, zoning) : null;
  const ratio = zoning.taks ?? fallback!.ratio;
  const maxTaks = net * ratio;
  const effective = Math.min(maxTaks, envelope);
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
    clause: 'PAİY Md. 5/6',
    description: fallback
      ? `TAKS planda tanımsız: ${fallback.why}, en çok ${ratio} uygulandı`
      : 'TAKS ile izin verilen azami taban alanı',
    formula: `${round2(net)} × ${ratio} = ${round2(maxTaks)}`,
    result: round2(maxTaks),
    unit: 'm2',
    status: 'pass',
    overrideApplied: fallback?.overridden ?? false,
  });

  const taksBinds = maxTaks <= envelope;
  const overLimit = planned > effective + D.comparisonEpsilon;
  audit.push({
    ruleId: 'taks.footprint',
    clause: 'PAİY Md. 4',
    description: `Azami taban alanı: ${
      taksBinds ? 'TAKS sınırı belirleyici' : 'yapılaşma zarfı belirleyici'
    }; planlanan ${round2(planned)} m²${overLimit ? ' sınırı aşıyor' : ' sınır içinde'}`,
    formula: `min(${round2(maxTaks)}, ${round2(envelope)}) = ${round2(effective)}`,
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
