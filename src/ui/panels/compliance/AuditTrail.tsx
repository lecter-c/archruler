import { useState } from 'react';
import type { AuditStep } from '../../../engine';
import { fmtAuditResult, shortClause, statusLabel } from './format';

interface Props {
  steps: readonly AuditStep[];
}

const TONE: Record<AuditStep['status'], { text: string; bg: string; strip: string }> = {
  pass: { text: 'text-pass', bg: 'bg-pass', strip: 'border-l-[3px] border-l-transparent' },
  warning: { text: 'text-warn', bg: 'bg-warn', strip: 'border-l-[3px] border-l-warn' },
  fail: { text: 'text-fail', bg: 'bg-fail', strip: 'border-l-[3px] border-l-fail' },
};

export default function AuditTrail({ steps }: Props) {
  const [onlyIssues, setOnlyIssues] = useState(false);
  const shown = onlyIssues ? steps.filter((s) => s.status !== 'pass') : steps;
  const toggle = (active: boolean) =>
    `cursor-pointer border border-ink px-2 py-0.5 font-mono text-[10px] tracking-[0.08em] ${
      active ? 'bg-ink text-paper' : 'bg-transparent text-ink'
    }`;
  return (
    <section data-testid="audit-trail">
      <div className="flex items-center justify-between gap-2 border-b border-hair px-4 py-2.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">Denetim izi</span>
        <div className="flex gap-1">
          <button type="button" className={toggle(!onlyIssues)} aria-pressed={!onlyIssues} onClick={() => setOnlyIssues(false)}>
            TÜMÜ
          </button>
          <button type="button" className={toggle(onlyIssues)} aria-pressed={onlyIssues} onClick={() => setOnlyIssues(true)}>
            AYKIRI + UYARI
          </button>
        </div>
      </div>
      <ul className="m-0 list-none p-0">
        {shown.map((s, i) => {
          const tone = TONE[s.status];
          return (
            <li key={`${s.ruleId}-${i}`} className={`border-b border-hair px-3 py-2 ${tone.strip}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-ink-2">{shortClause(s.clause)}</span>
                <span className="flex items-center gap-1.5">
                  {s.overrideApplied && (
                    <span className="border border-ink px-1 font-mono text-[9px] leading-[14px] text-ink">OVERRIDE</span>
                  )}
                  <span className={`flex items-center gap-1 font-mono text-[10px] ${tone.text}`}>
                    <span className={`inline-block h-2 w-2 ${tone.bg}`} />
                    {statusLabel(s.status)}
                  </span>
                </span>
              </div>
              <div className="mt-0.5 text-[12px] leading-snug text-ink">{s.description}</div>
              <div className="mt-1 flex items-baseline justify-between gap-3">
                <span className="min-w-0 break-words font-mono text-[11px] text-ink-2">{s.formula}</span>
                <span className="shrink-0 font-mono text-[12px] tabular-nums text-ink">{fmtAuditResult(s)}</span>
              </div>
            </li>
          );
        })}
        {shown.length === 0 && (
          <li className="px-4 py-3 font-mono text-[11px] text-ink-2">Aykırılık veya uyarı yok.</li>
        )}
      </ul>
    </section>
  );
}
