import type { Dispatch, ReactNode } from 'react';
import type { StudioAction, UnitProgramInput } from '../../state/studio-reducer';
import NumberField from '../../components/NumberField';

interface Props {
  units: readonly UnitProgramInput[];
  dispatch: Dispatch<StudioAction>;
  /** İmar kullanımından türeyen varsayılan bölüm kullanımı (usage tanımsızsa soluk gösterilir). */
  defaultUsage?: UnitUsage | null;
  /** defaultUsage null iken (turizm/sanayi) grup ipucunda gösterilen imar kullanımı. */
  zoningLabel?: string | undefined;
}

type UnitUsage = 'konut' | 'ticaret';
const USAGE_OPTIONS: readonly { value: UnitUsage; label: string }[] = [
  { value: 'konut', label: 'KONUT' },
  { value: 'ticaret', label: 'TİCARET' },
];

const ROW1 = 'grid grid-cols-[minmax(0,1fr)_44px_minmax(0,1fr)_minmax(0,1fr)_18px] items-center gap-1';
const ROW2 = 'mt-1 grid grid-cols-2 items-center gap-1';
const ROW3 = 'mt-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] items-center gap-1';

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-1">
      <span className="shrink-0 font-mono text-[9px] tracking-[0.06em] text-ink-2">{label}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export default function UnitsTable({ units, dispatch, defaultUsage = 'konut', zoningLabel }: Props) {
  const update = (index: number, patch: Partial<UnitProgramInput>) =>
    dispatch({ type: 'updateUnit', index, patch });

  return (
    <div className="min-w-0">
      <div className={`${ROW1} border-b border-ink pb-0.5 font-mono text-[9px] tracking-[0.06em] text-ink-2`}>
        <span title="Birim kodu">KOD</span>
        <span title="Kat" className="text-right">KAT</span>
        <span title="Net alan (m²)" className="text-right">NET</span>
        <span title="Emsal brüt alan (m²)" className="text-right">EMSAL</span>
        <span />
      </div>
      {units.length === 0 && (
        <div className="border-b border-hair py-2 text-center font-mono text-[10px] text-ink-2">— bölüm yok —</div>
      )}
      {units.map((u, i) => (
        <div key={i} className="border-b border-hair py-1">
          <div className={ROW1}>
            <input
              type="text"
              aria-label="Birim kodu"
              value={u.unitId}
              onChange={(e) => update(i, { unitId: e.target.value })}
              className="w-full min-w-0 border border-hair border-b-ink-2 bg-white px-1 py-1 font-mono text-[12px] text-ink outline-none focus:border-ink focus:border-b-2"
            />
            <NumberField label="Kat" value={u.floorNumber} emptyValue={undefined} onChange={(v) => update(i, { floorNumber: v ?? Number.NaN })} />
            <NumberField label="Net alan" value={u.netAreaM2} emptyValue={undefined} onChange={(v) => update(i, { netAreaM2: v ?? Number.NaN })} min={0} />
            <NumberField label="Emsal brüt alan" value={u.grossEmsalAreaM2} emptyValue={undefined} onChange={(v) => update(i, { grossEmsalAreaM2: v ?? Number.NaN })} min={0} />
            <button
              type="button"
              aria-label={`${u.unitId} bölümünü sil`}
              onClick={() => dispatch({ type: 'removeUnit', index: i })}
              className="h-[18px] w-[18px] cursor-pointer border-0 bg-transparent p-0 font-mono text-[14px] leading-none text-ink hover:bg-ink hover:text-paper"
            >
              ×
            </button>
          </div>
          <div className={ROW2}>
            <Labeled label="AÇIK B.">
              <NumberField label="Açık balkon" value={u.openCantileverBalconyM2} emptyValue={undefined} onChange={(v) => update(i, { openCantileverBalconyM2: v ?? 0 })} min={0} />
            </Labeled>
            <Labeled label="GÖMME">
              <NumberField label="Gömme balkon" value={u.recessedBalconyM2} emptyValue={undefined} onChange={(v) => update(i, { recessedBalconyM2: v ?? 0 })} min={0} />
            </Labeled>
          </div>
          <div className={ROW3}>
            <Labeled label="ODA">
              <NumberField label="Oda sayısı" value={u.roomCount} emptyValue={undefined} onChange={(v) => update(i, { roomCount: v ?? undefined })} min={1} />
            </Labeled>
            <Labeled label="KULLANIM">
              <div
                role="group"
                aria-label="Kullanım"
                title={defaultUsage === null ? `Seçilmezse imar kullanımı geçerli: ${zoningLabel}` : undefined}
                className="grid grid-cols-2 border border-ink">
                {USAGE_OPTIONS.map((opt, k) => {
                  const explicit = u.usage === opt.value;
                  const derived = u.usage === undefined && defaultUsage === opt.value;
                  const cls = explicit
                    ? 'bg-ink text-paper'
                    : derived
                      ? 'bg-hair text-ink'
                      : 'bg-paper text-ink-2 hover:bg-ink hover:text-paper';
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={explicit}
                      title={derived ? 'İmar kullanımından türetildi' : undefined}
                      onClick={() => update(i, { usage: explicit ? undefined : opt.value })}
                      className={`cursor-pointer border-0 px-0.5 py-1 font-mono text-[9px] tracking-[0.04em] ${k > 0 ? 'border-l border-ink' : ''} ${cls}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </Labeled>
          </div>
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
