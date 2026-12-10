import type { ComplianceReport } from '../../engine';

export interface CompliancePanelProps {
  report: ComplianceReport | null;
  error: string | null;
  stale: boolean;
}

export default function CompliancePanel({ report, error, stale }: CompliancePanelProps) {
  return (
    <ul className="m-0 list-none p-4 font-mono text-[11px]">
      <li style={{ opacity: stale ? 0.45 : 1 }}>
        isCompliant: {report ? String(report.isCompliant) : '—'}
      </li>
      {error !== null && <li className="whitespace-pre-wrap text-fail">{error}</li>}
    </ul>
  );
}
