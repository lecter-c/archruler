import { z } from 'zod';
import { ParcelSchema, type EdgeRole, type ParcelInput } from '../schemas/parcel';
import { ZoningRulesSchema, type ZoningRulesInput } from '../schemas/zoning';
import type { AuditStep } from '../schemas/report';
import { PAIY_DEFAULTS as D } from './paiy-defaults';
import { round2 } from './round';

export interface EdgeSetback {
  edgeIndex: number;
  role: EdgeRole;
  setbackM: number;
  source: 'custom' | 'specified' | 'default' | 'adjacent';
  overrideApplied: boolean;
}

export interface SetbackResult {
  edgeSetbacks: EdgeSetback[];
  /** Kategori bazında uygulanan değer: ilgili rolün kenarlarındaki en büyük çekme; o rolde kenar yoksa hesaplanmış kategori değeri. */
  appliedSetbacksM: { front: number; side: number; rear: number };
  audit: AuditStep[];
}

const CLAUSE = 'PAİY Md. 23';

const differs = (a: number, b: number): boolean => Math.abs(a - b) > D.comparisonEpsilon;

type BaseSource = 'custom' | 'specified' | 'default';

function pickBase(
  custom: number | undefined,
  specified: number | null,
  overrideDefault: number,
): { value: number; source: BaseSource } {
  if (custom !== undefined) return { value: custom, source: 'custom' };
  if (specified !== null) return { value: specified, source: 'specified' };
  return { value: overrideDefault, source: 'default' };
}

const SOURCE_TEXT: Record<BaseSource, string> = {
  custom: 'kenara özel çekme (customSetbackM)',
  specified: 'plan notundaki çekme (specifiedSetbacksM)',
  default: 'varsayılan çekme',
};

const ROLE_TEXT: Record<'front' | 'side' | 'rear', string> = {
  front: 'Ön bahçe',
  side: 'Yan bahçe',
  rear: 'Arka bahçe',
};

export function computeSetbacks(
  parcelInput: ParcelInput,
  zoningInput: ZoningRulesInput,
  plannedFloorsInput: number,
): SetbackResult {
  const parcel = ParcelSchema.parse(parcelInput);
  const zoning = ZoningRulesSchema.parse(zoningInput);
  const plannedFloors = z.number().int().min(1).parse(plannedFloorsInput);
  const { overrides, specifiedSetbacksM: spec } = zoning;

  const extra =
    Math.max(0, plannedFloors - D.floorThresholdForExtraSetback) * overrides.extraSetbackPerFloorAbove4M;
  const extraOverridden = extra > 0 && differs(overrides.extraSetbackPerFloorAbove4M, D.extraSetbackPerFloorAbove4M);

  const catInfo = {
    front: { specified: spec.front, ovDefault: overrides.defaultFrontSetbackM, paiy: D.defaultFrontSetbackM },
    side: { specified: spec.side, ovDefault: overrides.defaultSideSetbackM, paiy: D.defaultSideSetbackM },
    rear: { specified: spec.rear, ovDefault: overrides.defaultRearSetbackM, paiy: D.defaultRearSetbackM },
  } as const;

  const audit: AuditStep[] = [];
  const edgeSetbacks: EdgeSetback[] = [];
  const sorted = [...parcel.edges].sort((a, b) => a.edgeIndex - b.edgeIndex);

  for (const edge of sorted) {
    const idx = edge.edgeIndex;
    if (edge.role === 'adjacent_wall') {
      edgeSetbacks.push({ edgeIndex: idx, role: edge.role, setbackM: 0, source: 'adjacent', overrideApplied: false });
      audit.push({
        ruleId: `setback.adjacent.edge-${idx}`,
        clause: CLAUSE,
        description: `Kenar ${idx}: komşu duvara bitişik, çekme mesafesi uygulanmaz`,
        formula: 'bitişik duvar = 0',
        result: 0,
        unit: 'm',
        status: 'pass',
        overrideApplied: false,
      });
      continue;
    }

    const cat = edge.role === 'front_road' ? 'front' : edge.role === 'side_neighbor' ? 'side' : 'rear';
    const info = catInfo[cat];
    const base = pickBase(edge.customSetbackM, info.specified, info.ovDefault);
    const addExtra = cat !== 'front';
    const total = addExtra ? base.value + extra : base.value;

    const baseOverridden =
      base.source === 'default' ? differs(info.ovDefault, info.paiy) : differs(base.value, info.paiy);
    const overrideApplied = baseOverridden || (addExtra && extraOverridden);

    let formula: string;
    if (!addExtra) {
      formula = `${base.value} = ${round2(total)}`;
    } else if (plannedFloors > D.floorThresholdForExtraSetback) {
      formula = `${base.value} + (${plannedFloors} - ${D.floorThresholdForExtraSetback}) × ${overrides.extraSetbackPerFloorAbove4M} = ${round2(total)}`;
    } else {
      formula = `${base.value} + 0 = ${round2(total)}`;
    }

    edgeSetbacks.push({ edgeIndex: idx, role: edge.role, setbackM: total, source: base.source, overrideApplied });
    audit.push({
      ruleId: `setback.${cat}.edge-${idx}`,
      clause: CLAUSE,
      description: `Kenar ${idx}: ${ROLE_TEXT[cat]} çekmesi (${SOURCE_TEXT[base.source]}${
        addExtra ? `, ${plannedFloors} kat için kat eki` : ', kat eki uygulanmaz'
      })`,
      formula,
      result: round2(total),
      unit: 'm',
      status: 'pass',
      overrideApplied,
    });
  }

  const applied = {} as { front: number; side: number; rear: number };
  const roleOf = { front: 'front_road', side: 'side_neighbor', rear: 'rear_neighbor' } as const;
  for (const cat of ['front', 'side', 'rear'] as const) {
    const values = edgeSetbacks.filter((e) => e.role === roleOf[cat]).map((e) => e.setbackM);
    if (values.length > 0) {
      applied[cat] = Math.max(...values);
    } else {
      const info = catInfo[cat];
      const base = info.specified ?? info.ovDefault;
      applied[cat] = cat === 'front' ? base : base + extra;
    }
  }

  const exceeds = plannedFloors > zoning.maxFloors;
  audit.push({
    ruleId: 'setback.floors-exceed-max',
    clause: CLAUSE,
    description: exceeds
      ? `Planlanan kat sayısı (${plannedFloors}) izin verilen azami kat sayısını (${zoning.maxFloors}) aşıyor`
      : `Planlanan kat sayısı (${plannedFloors}) azami kat sayısı (${zoning.maxFloors}) içinde`,
    formula: `${plannedFloors} ${exceeds ? '>' : '≤'} ${zoning.maxFloors}`,
    result: plannedFloors,
    unit: 'adet',
    status: exceeds ? 'fail' : 'pass',
    overrideApplied: false,
  });

  return { edgeSetbacks, appliedSetbacksM: applied, audit };
}
