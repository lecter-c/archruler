import type { AuditStep, ComplianceReport } from '../engine';

/** [0,2,3,4,10] → "#0, #2–#4, #10" */
export function formatEdgeRanges(indices: readonly number[]): string {
  return edgeRangeParts(indices).join(', ');
}

export function edgeRangeParts(indices: readonly number[]): string[] {
  const sorted = [...new Set(indices)].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    const start = sorted[i] as number;
    let end = start;
    while (i + 1 < sorted.length && (sorted[i + 1] as number) === end + 1) {
      i += 1;
      end = sorted[i] as number;
    }
    if (end - start >= 2) parts.push(`#${start}–#${end}`);
    else for (let k = start; k <= end; k++) parts.push(`#${k}`);
    i += 1;
  }
  return parts;
}

export type AuditRow =
  | { kind: 'single'; step: AuditStep }
  | {
      kind: 'edgeGroup';
      clause: string;
      label: string;
      edgeIndices: number[];
      setbackM: number;
      status: AuditStep['status'];
      overrideApplied: boolean;
      formula: string;
      unit: 'm';
    };

const EDGE_RULE = /^setback\.(front|side|rear|adjacent)\.edge-(\d+)$/;
const GROUP_LABEL: Record<string, string> = {
  front: 'Ön bahçe çekmesi',
  side: 'Yan bahçe çekmesi',
  rear: 'Arka bahçe çekmesi',
  adjacent: 'Bitişik duvar, çekme yok',
};
const MAX_RANGE_PARTS = 8;

const round2 = (n: number): number => Math.round(n * 100) / 100;

interface Bucket {
  cat: string;
  steps: { step: AuditStep; edgeIndex: number }[];
}

function groupLabel(cat: string, edgeIndices: number[]): string {
  const base = GROUP_LABEL[cat] ?? cat;
  const parts = edgeRangeParts(edgeIndices);
  const detail =
    parts.length > MAX_RANGE_PARTS
      ? `${edgeIndices.length} kenar`
      : `${edgeIndices.length} kenar: ${formatEdgeRanges(edgeIndices)}`;
  return `${base} (${detail})`;
}

export function groupAuditTrail(report: ComplianceReport): AuditRow[] {
  const sourceOf = new Map(report.edgeSetbacksM.map((e) => [e.edgeIndex, e.source]));
  const rows: (AuditRow | Bucket)[] = [];
  const buckets = new Map<string, Bucket>();

  for (const step of report.auditTrail) {
    const m = EDGE_RULE.exec(step.ruleId);
    if (!m || m[1] === undefined || m[2] === undefined) {
      rows.push({ kind: 'single', step });
      continue;
    }
    const cat = m[1];
    const edgeIndex = Number(m[2]);
    const source = sourceOf.get(edgeIndex);
    if (source === 'custom' || step.status === 'fail') {
      rows.push({ kind: 'single', step });
      continue;
    }
    const setback = typeof step.result === 'number' ? round2(step.result) : step.result;
    const key = [cat, setback, step.status, step.overrideApplied, source ?? ''].join('|');
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { cat, steps: [] };
      buckets.set(key, bucket);
      rows.push(bucket);
    }
    bucket.steps.push({ step, edgeIndex });
  }

  return rows.map((r): AuditRow => {
    if ('kind' in r) return r;
    const first = r.steps[0];
    if (!first) throw new Error('boş denetim grubu');
    if (r.steps.length === 1) return { kind: 'single', step: first.step };
    const edgeIndices = r.steps.map((s) => s.edgeIndex).sort((a, b) => a - b);
    return {
      kind: 'edgeGroup',
      clause: first.step.clause,
      label: groupLabel(r.cat, edgeIndices),
      edgeIndices,
      setbackM: typeof first.step.result === 'number' ? first.step.result : 0,
      status: first.step.status,
      overrideApplied: first.step.overrideApplied,
      formula: first.step.formula,
      unit: 'm',
    };
  });
}
