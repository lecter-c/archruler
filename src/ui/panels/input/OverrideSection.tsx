import type { Dispatch } from 'react';
import { PAIY_DEFAULTS, type ZoningRulesInput } from '../../../engine';
import type { StudioAction } from '../../state/studio-reducer';
import Section from '../../components/Section';
import Row from '../../components/Row';
import NumberField from '../../components/NumberField';

type NumericKey =
  | 'maxExemptionRatio'
  | 'balconyNetExemptionRatio'
  | 'extraSetbackPerFloorAbove4M'
  | 'defaultFrontSetbackM'
  | 'defaultSideSetbackM'
  | 'defaultRearSetbackM'
  | 'socialFacilityMaxRatio'
  | 'socialFacilityMaxAreaM2';

interface Def {
  key: NumericKey;
  label: string;
  unit: string;
  min: number;
  max?: number;
  /** Tanımlıysa slider gösterilir. */
  slider?: { max: number; step: number };
}

const DEFS: Def[] = [
  { key: 'maxExemptionRatio', label: '%30 Emsal Harici Oranı', unit: 'oran', min: 0, max: 0.3, slider: { max: 0.3, step: 0.01 } },
  { key: 'balconyNetExemptionRatio', label: 'Açık Balkon Oranı', unit: 'oran', min: 0, max: 0.3, slider: { max: 0.3, step: 0.01 } },
  { key: 'extraSetbackPerFloorAbove4M', label: '4 Kat Üstü Artış', unit: 'm', min: 0, slider: { max: 2, step: 0.1 } },
  { key: 'defaultFrontSetbackM', label: 'Varsayılan ön çekme', unit: 'm', min: 0, slider: { max: 15, step: 0.5 } },
  { key: 'defaultSideSetbackM', label: 'Varsayılan yan çekme', unit: 'm', min: 0, slider: { max: 15, step: 0.5 } },
  { key: 'defaultRearSetbackM', label: 'Varsayılan arka çekme', unit: 'm', min: 0, slider: { max: 15, step: 0.5 } },
  { key: 'socialFacilityMaxRatio', label: 'Sosyal tesis oranı', unit: 'oran', min: 0, slider: { max: 0.3, step: 0.01 } },
  { key: 'socialFacilityMaxAreaM2', label: 'Sosyal tesis azami alan', unit: 'm²', min: 0 },
];

interface Props {
  zoning: ZoningRulesInput;
  dispatch: Dispatch<StudioAction>;
}

export default function OverrideSection({ zoning, dispatch }: Props) {
  const activeCount = DEFS.filter((d) => (zoning.overrides?.[d.key] ?? PAIY_DEFAULTS[d.key]) !== PAIY_DEFAULTS[d.key]).length;
  return (
    <Section
      code="03"
      title="Plan Notu Override"
      collapsible
      defaultOpen={false}
      badge={activeCount > 0 ? (
        <span className="bg-ink px-1.5 py-px font-mono text-[9px] uppercase tracking-[0.1em] text-paper">
          {activeCount} OVERRIDE
        </span>
      ) : null}
    >
      {DEFS.map((d) => {
        const def = PAIY_DEFAULTS[d.key];
        const current = zoning.overrides?.[d.key] ?? def;
        const changed = current !== def;
        return (
          <div key={d.key} className="py-0.5">
            <Row
              label={d.label}
              aside={
                changed ? (
                  <span className="shrink-0 bg-ink px-1 py-px font-sans text-[10px] font-medium uppercase leading-none tracking-[0.06em] text-white">
                    Override
                  </span>
                ) : null
              }
            >
              {changed && (
                <button
                  type="button"
                  title={`Varsayılana dön (${String(def).replace('.', ',')})`}
                  aria-label={`${d.label}: varsayılana dön`}
                  onClick={() => dispatch({ type: 'setOverride', key: d.key, value: undefined })}
                  className="h-5 w-5 cursor-pointer border border-ink bg-paper p-0 font-mono text-[12px] leading-none text-ink hover:bg-ink hover:text-paper"
                >
                  ↺
                </button>
              )}
              <NumberField
                label={d.label}
                value={current}
                emptyValue={undefined}
                onChange={(v) => dispatch({ type: 'setOverride', key: d.key, value: v ?? undefined })}
                unit={d.unit}
                min={d.min}
                max={d.max}
                width="w-[96px]"
              />
            </Row>
            {d.slider && (
              <input
                type="range"
                aria-label={`${d.label} kaydırıcı`}
                min={d.min}
                max={d.slider.max}
                step={d.slider.step}
                value={Math.min(Math.max(current, d.min), d.slider.max)}
                onChange={(e) => dispatch({ type: 'setOverride', key: d.key, value: Number(e.target.value) })}
                className="block h-3 w-full cursor-pointer accent-ink"
              />
            )}
          </div>
        );
      })}
    </Section>
  );
}
