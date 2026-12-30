import { ZodError } from 'zod';
import { evaluateCompliance, type ComplianceReport, type EvaluateInput } from '../../engine';

export interface SafeEvaluation {
  report: ComplianceReport | null;
  error: string | null;
}

const FIELD_LABELS: Record<string, string> = {
  kaks: 'KAKS',
  taks: 'TAKS',
  maxFloors: 'Maks. kat',
  yencokM: 'Yençok',
  grossAreaM2: 'Tapu alanı',
  abandonmentAreaM2: 'Yola terk',
  plannedFloors: 'Kat sayısı',
  plannedFootprintM2: 'Planlanan taban alanı',
  plannedHeightM: 'Planlanan yükseklik',
  bedCount: 'Yatak sayısı',
  maxExemptionRatio: '%30 Emsal Harici Oranı',
  balconyNetExemptionRatio: 'Açık Balkon Oranı',
  extraSetbackPerFloorAbove4M: '4 Kat Üstü Artış',
  defaultFrontSetbackM: 'Varsayılan ön çekme',
  defaultSideSetbackM: 'Varsayılan yan çekme',
  defaultRearSetbackM: 'Varsayılan arka çekme',
  socialFacilityMaxRatio: 'Sosyal tesis oranı',
  socialFacilityMaxAreaM2: 'Sosyal tesis azami alan',
  front: 'Ön çekme',
  side: 'Yan çekme',
  rear: 'Arka çekme',
  commonStairsAndElevatorsM2: 'Ortak merdiven / asansör',
  floorHallsM2: 'Kat holleri',
  socialFacilityM2: 'Sosyal tesis',
  otherPoolExemptM2: 'Diğer (%30 havuz)',
  fireEscapeAndVestibuleM2: 'Yangın merdiveni / antre',
  basementParkingM2: 'Bodrum otopark',
  civilDefenseShelterM2: 'Sığınak',
  technicalRoomsAndShaftsM2: 'Teknik oda / şaft',
};

const UNIT_LABELS: Record<string, string> = {
  unitId: 'birim kodu',
  floorNumber: 'kat',
  netAreaM2: 'net alan',
  grossEmsalAreaM2: 'emsal brüt alan',
  openCantileverBalconyM2: 'açık balkon',
  recessedBalconyM2: 'gömme balkon',
};

function pathLabel(path: readonly PropertyKey[]): string {
  const parts = path.map(String);
  const ui = parts.indexOf('units');
  if (ui !== -1 && parts[ui + 1] !== undefined && /^\d+$/.test(parts[ui + 1] ?? '')) {
    const n = Number(parts[ui + 1]) + 1;
    const field = parts[ui + 2];
    return field ? `Bölüm ${n} ${UNIT_LABELS[field] ?? field}` : `Bölüm ${n}`;
  }
  const last = parts[parts.length - 1];
  if (last !== undefined && FIELD_LABELS[last]) return FIELD_LABELS[last];
  return parts.join('.');
}

function issueMessage(issue: ZodError['issues'][number]): string {
  switch (issue.code) {
    case 'invalid_type':
      return issue.expected === 'int' ? 'tam sayı olmalı' : 'geçerli bir sayı girin';
    case 'too_small':
      return issue.inclusive === false
        ? `${String(issue.minimum)} değerinden büyük olmalı`
        : `en az ${String(issue.minimum)} olmalı`;
    case 'too_big':
      return issue.inclusive === false
        ? `${String(issue.maximum)} değerinden küçük olmalı`
        : `en fazla ${String(issue.maximum)} olmalı`;
    default:
      return issue.message;
  }
}

function formatZodError(err: ZodError): string {
  return err.issues
    .map((issue) => {
      const label = pathLabel(issue.path);
      const msg = issueMessage(issue);
      return label ? `${label}: ${msg}` : msg;
    })
    .join('\n');
}

export function evaluateSafely(input: EvaluateInput): SafeEvaluation {
  try {
    return { report: evaluateCompliance(input), error: null };
  } catch (err) {
    if (err instanceof ZodError) return { report: null, error: formatZodError(err) };
    if (err instanceof Error) return { report: null, error: err.message };
    return { report: null, error: 'Bilinmeyen hesaplama hatası' };
  }
}
