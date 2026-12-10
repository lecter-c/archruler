import type { Dispatch } from 'react';
import type { EdgeRole } from '../../engine';
import NumberField from '../components/NumberField';
import type { StudioAction } from '../state/studio-reducer';
import { CHAIN_MAX_TURN_DEG } from './canvas-constants';
import { formatEdgeRanges } from '../../reports/group-audit';

export interface ToolbarEdge {
  edgeIndex: number;
  lengthM: number;
  role: EdgeRole;
  customSetbackM: number | undefined;
}

interface EdgeToolbarProps {
  /** Seçili kenarlar (sıralı, en az 1). */
  selectedEdges: readonly ToolbarEdge[];
  dispatch: Dispatch<StudioAction>;
  wide: boolean;
  onClose: () => void;
  onChain: () => void;
}

const ROLES: { role: EdgeRole; label: string }[] = [
  { role: 'front_road', label: 'Ön Yol' },
  { role: 'side_neighbor', label: 'Yan Komşu' },
  { role: 'rear_neighbor', label: 'Arka Komşu' },
  { role: 'adjacent_wall', label: 'Bitişik Duvar' },
];

export default function EdgeToolbar({ selectedEdges, dispatch, wide, onClose, onChain }: EdgeToolbarProps) {
  const indices = selectedEdges.map((e) => e.edgeIndex);
  const first = selectedEdges[0];
  if (!first) return null;
  const single = selectedEdges.length === 1;
  const totalM = selectedEdges.reduce((n, e) => n + e.lengthM, 0);
  const commonRole = selectedEdges.every((e) => e.role === first.role) ? first.role : null;
  const commonCustom = selectedEdges.every((e) => e.customSetbackM === first.customSetbackM)
    ? first.customSetbackM
    : undefined;
  const mixedCustom = !selectedEdges.every((e) => e.customSetbackM === first.customSetbackM);
  const allAdjacent = selectedEdges.every((e) => e.role === 'adjacent_wall');
  const anyCustom = selectedEdges.some((e) => e.customSetbackM !== undefined);
  const title = single
    ? `KENAR ${first.edgeIndex} · ${first.lengthM.toFixed(2)} m`
    : `${selectedEdges.length} KENAR · ${formatEdgeRanges(indices)} · Σ ${totalM.toFixed(2)} m`;
  return (
    <div
      className="absolute left-1/2 top-3 z-10 max-w-[calc(100%-24px)] -translate-x-1/2 border border-ink bg-paper"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between border-b border-hair px-2 py-1">
        <span className="font-mono text-[11px] tracking-[0.08em] tabular-nums text-ink">{title}</span>
        <button
          type="button"
          aria-label="Kapat"
          onClick={onClose}
          className="ml-4 h-5 w-5 border border-ink font-mono text-[12px] leading-none text-ink hover:bg-ink hover:text-paper"
        >
          ×
        </button>
      </div>
      <div className={wide ? 'flex' : 'grid grid-cols-2'}>
        {ROLES.map((r, i) => (
          <button
            key={r.role}
            type="button"
            onClick={() => dispatch({ type: 'setEdgesRole', edgeIndices: indices, role: r.role })}
            className={`whitespace-nowrap border-ink px-2 py-1 font-sans text-[11px] ${wide ? (i > 0 ? 'border-l' : '') : `${i % 2 === 1 ? 'border-l' : ''} ${i >= 2 ? 'border-t' : ''}`} ${
              commonRole === r.role ? 'bg-ink text-paper' : 'bg-paper text-ink hover:bg-ink hover:text-paper'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>
      <div className="flex flex-nowrap items-center gap-2 whitespace-nowrap border-t border-hair px-2 py-1">
        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-2">Özel çekme</span>
        {allAdjacent ? (
          <span className="w-24 border border-hair px-1.5 py-1 text-right font-mono text-[11px] text-ink-2">
            0 m — bitişik
          </span>
        ) : (
          <NumberField
            key={indices.join(',')}
            value={mixedCustom ? undefined : commonCustom}
            emptyValue={undefined}
            min={0}
            unit="m"
            label="Özel çekme (m)"
            placeholder={mixedCustom ? 'karışık' : undefined}
            width="w-24"
            onChange={(v) =>
              dispatch({ type: 'setEdgesCustomSetback', edgeIndices: indices, value: v === null ? undefined : v })
            }
          />
        )}
        <button
          type="button"
          disabled={allAdjacent || !anyCustom}
          onClick={() => dispatch({ type: 'setEdgesCustomSetback', edgeIndices: indices, value: undefined })}
          className="border border-ink px-2 py-1 font-mono text-[10px] tracking-[0.08em] text-ink hover:bg-ink hover:text-paper disabled:cursor-not-allowed disabled:border-hair disabled:text-ink-2 disabled:hover:bg-paper disabled:hover:text-ink-2"
        >
          VARSAYILAN
        </button>
      </div>
      <div className="flex flex-nowrap items-center gap-2 whitespace-nowrap border-t border-hair px-2 py-1">
        <button
          type="button"
          onClick={onChain}
          className="border border-ink px-2 py-1 font-mono text-[10px] tracking-[0.08em] text-ink hover:bg-ink hover:text-paper"
        >
          SÜREKLİ CEPHEYİ SEÇ (ZİNCİR)
        </button>
        <span className="font-mono text-[10px] tabular-nums text-ink-2">≤{CHAIN_MAX_TURN_DEG}°</span>
      </div>
    </div>
  );
}
