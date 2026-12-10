import {
  MUNICIPALITY_PRESETS,
  TEYIT_UYARISI,
  type AuditStep,
  type ComplianceReport,
  type MunicipalityPreset,
} from '../../../engine';

/** Şablon adı: hazır + özel şablonlardan id ile; bulunamazsa sourceNote. */
export function presetNameOf(
  appliedPresetId: string | null,
  customPresets: readonly MunicipalityPreset[],
  sourceNote: string | undefined,
): string | null {
  if (!appliedPresetId) return null;
  const hit = [...MUNICIPALITY_PRESETS, ...customPresets].find((p) => p.id === appliedPresetId);
  return hit?.name ?? sourceNote ?? null;
}

/** Damga/föy altındaki teyit satırı; şablon adı yoksa yalnız uyarı. */
export function teyitLine(presetName: string | null | undefined): string {
  return presetName ? `Şablon: ${presetName} — ${TEYIT_UYARISI}` : TEYIT_UYARISI;
}

export type StatusLabel = 'PASS' | 'WARN' | 'FAIL';

/** "PAİY Md. 23" → "PAİY m.23"; diğerleri aynen. */
export function shortClause(clause: string): string {
  return clause.replace(/^PAİY Md\.\s*/, 'PAİY m.');
}

export function footprintLimiter(report: ComplianceReport): 'TAKS SINIRI' | 'ÇEKME ZARFI' {
  return report.maxTaksAreaM2 !== null && report.maxTaksAreaM2 <= report.buildableEnvelopeAreaM2
    ? 'TAKS SINIRI'
    : 'ÇEKME ZARFI';
}

const nf = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function fmtM2(n: number): string {
  return `${nf.format(n)} m²`;
}

export function fmtM(n: number): string {
  return `${nf.format(n)} m`;
}

export function statusLabel(s: AuditStep['status']): StatusLabel {
  return s === 'pass' ? 'PASS' : s === 'warning' ? 'WARN' : 'FAIL';
}

/** Denetim adımı sonucu + birim (m2 → m², oran → boş). */
export function fmtAuditResult(step: AuditStep): string {
  const value = typeof step.result === 'number' ? nf.format(step.result) : step.result;
  const unit = step.unit === 'm2' ? ' m²' : step.unit === 'oran' ? '' : ` ${step.unit}`;
  return `${value}${unit}`;
}

export function statusCounts(report: ComplianceReport): { fail: number; warn: number; total: number } {
  let fail = 0;
  let warn = 0;
  for (const s of report.auditTrail) {
    if (s.status === 'fail') fail += 1;
    else if (s.status === 'warning') warn += 1;
  }
  return { fail, warn, total: report.auditTrail.length };
}

export const CONCAVE_NOTE = 'Konkav parsel — zarf boolean fark yöntemiyle hesaplandı';

/** "198,00 / 204,00 m²" */
export function fmtM2Pair(used: number | null, max: number): string {
  const left = used === null ? '—' : nf.format(used);
  return `${left} / ${fmtM2(max)}`;
}
