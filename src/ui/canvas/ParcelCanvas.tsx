import type { Dispatch } from 'react';
import type { ComplianceReport, ParcelInput } from '../../engine';
import type { StudioAction } from '../state/studio-reducer';

export interface ParcelCanvasProps {
  parcel: ParcelInput;
  report: ComplianceReport | null;
  selectedEdge: number | null;
  interactive: boolean;
  resetToken?: number;
  dispatch?: Dispatch<StudioAction>;
}

export default function ParcelCanvas(_props: ParcelCanvasProps) {
  return (
    <div className="flex h-full w-full items-center justify-center font-mono text-[11px] text-ink-2">
      KANVAS — Task 5
    </div>
  );
}
