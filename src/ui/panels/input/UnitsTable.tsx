import type { Dispatch } from 'react';
import type { StudioAction, UnitProgramInput } from '../../state/studio-reducer';
import NumberField from '../../components/NumberField';

interface Props {
  units: readonly UnitProgramInput[];
  dispatch: Dispatch<StudioAction>;
}

const COLS = 'grid grid-cols-[38px_26px_1fr_1fr_1fr_1fr_18px] items-center gap-1';

const HEADS: [string, string][] = [
  ['KOD', 'Birim kodu'],
  ['KAT', 'Kat'],
  ['NET', 'Net alan (m²)'],
  ['EMSAL', 'Emsal brüt alan (m²)'],
  ['AÇIK B.', 'Açık balkon (m²)'],
  ['GÖMME', 'Gömme balkon (m²)'],
];

export default function UnitsTable({ units, dispatch }: Props) {
  const update = (index: number, patch: Partial<UnitProgramInput>) =>
    dispatch({ type: 'updateUnit', index, patch });

  return (
    <div>
      <div className={`${COLS} border-b border-ink pb-0.5 font-mono text-[9px] tracking-[0.06em] text-ink-2`}>
        {HEADS.map(([h, title]) => (
          <span key={h} title={title} className="truncate text-right first:text-left">
            {h}
          </span>
        ))}
        <span />
      </div>
      {units.length === 0 && (
        <div className="border-b border-hair py-2 text-center font-mono text-[10px] text-ink-2">— bölüm yok —</div>
      )}
      {units.map((u, i) => (
        <div key={i} className={`${COLS} border-b border-hair py-0.5`}>
          <input
            type="text"
            aria-label="Birim kodu"
            value={u.unitId}
            onChange={(e) => update(i, { unitId: e.target.value })}
            className="w-full min-w-0 border border-transparent bg-white px-0.5 py-0.5 font-mono text-[11px] text-ink outline-none focus:border-b-2 focus:border-ink"
          />
          <NumberField label="Kat" value={u.floorNumber} emptyValue={undefined} onChange={(v) => update(i, { floorNumber: v ?? Number.NaN })} width="w-full" />
          <NumberField label="Net alan" value={u.netAreaM2} emptyValue={undefined} onChange={(v) => update(i, { netAreaM2: v ?? Number.NaN })} min={0} />
          <NumberField label="Emsal brüt alan" value={u.grossEmsalAreaM2} emptyValue={undefined} onChange={(v) => update(i, { grossEmsalAreaM2: v ?? Number.NaN })} min={0} />
          <NumberField label="Açık balkon" value={u.openCantileverBalconyM2} emptyValue={undefined} onChange={(v) => update(i, { openCantileverBalconyM2: v ?? 0 })} min={0} />
          <NumberField label="Gömme balkon" value={u.recessedBalconyM2} emptyValue={undefined} onChange={(v) => update(i, { recessedBalconyM2: v ?? 0 })} min={0} />
          <button
            type="button"
            aria-label={`${u.unitId} bölümünü sil`}
            onClick={() => dispatch({ type: 'removeUnit', index: i })}
            className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0 font-mono text-[14px] leading-none text-ink hover:bg-ink hover:text-paper"
          >
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => dispatch({ type: 'addUnit' })}
        className="mt-2 w-full cursor-pointer border border-ink bg-paper py-1 font-sans text-[11px] font-medium uppercase tracking-[0.08em] text-ink hover:bg-ink hover:text-paper"
      >
        + Bölüm Ekle
      </button>
    </div>
  );
}
