import type { ComplianceReport } from '../../engine';
import type { StudioState } from '../state/studio-reducer';

export interface PrintReportProps {
  state: StudioState;
  report: ComplianceReport | null;
}

export default function PrintReport(_props: PrintReportProps) {
  return <div className="font-mono text-[11px]">FÖY — Task 6</div>;
}
