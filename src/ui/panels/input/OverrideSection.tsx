import { useState, type Dispatch } from 'react';
import {
  MUNICIPALITY_PRESETS,
  MunicipalityPresetSchema,
  PAIY_DEFAULTS,
  TEYIT_UYARISI,
  type MunicipalityPreset,
  type ParcelInput,
  type ZoningRulesInput,
} from '../../../engine';
import { isPresetModified, type StudioAction } from '../../state/studio-reducer';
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
  | 'socialFacilityMaxAreaM2'
  | 'minParkingPerResidentialUnit'
  | 'minResidentialUnitGrossM2';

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
  { key: 'minParkingPerResidentialUnit', label: 'Min. otopark / konut', unit: 'araç', min: 0 },
  { key: 'minResidentialUnitGrossM2', label: 'Min. daire brütü', unit: 'm²', min: 1 },
];

interface Props {
  zoning: ZoningRulesInput;
  parcel: ParcelInput;
  appliedPresetId: string | null;
  customPresets: MunicipalityPreset[];
  onSaveCustomPreset: (preset: MunicipalityPreset) => void;
  dispatch: Dispatch<StudioAction>;
}

const MINI_BTN =
  'h-6 cursor-pointer border border-ink bg-paper px-2 font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-ink hover:bg-ink hover:text-paper';

function MunicipalityPicker({ zoning, parcel, appliedPresetId, customPresets, onSaveCustomPreset, dispatch }: Props) {
  const [naming, setNaming] = useState<string | null>(null);
  const all = [...MUNICIPALITY_PRESETS, ...customPresets];
  const applied = all.find((p) => p.id === appliedPresetId) ?? null;
  const modified = applied !== null && isPresetModified(zoning, applied);

  const saveCustom = (name: string) => {
    const r = MunicipalityPresetSchema.safeParse({
      id: `custom-${crypto.randomUUID()}`,
      name,
      il: parcel.il,
      ilce: parcel.ilce,
      sourceTitle: 'Kullanıcı tanımlı şablon',
      sourceDate: new Date().toISOString().slice(0, 10),
      verificationStatus: 'user_custom',
      disclaimer: TEYIT_UYARISI,
      overrides: zoning.overrides ?? {},
    });
    if (!r.success) return;
    onSaveCustomPreset(r.data);
    dispatch({ type: 'applyMunicipalityPreset', preset: r.data });
    setNaming(null);
  };

  const opt = (p: MunicipalityPreset) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  );

  return (
    <div className="mb-2 border-b border-hair pb-2">
      <label className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
        Belediye Şablonu
        <select
          value={appliedPresetId ?? ''}
          onChange={(e) => {
            const p = all.find((x) => x.id === e.target.value);
            if (p) dispatch({ type: 'applyMunicipalityPreset', preset: p });
          }}
          className="mt-1 block h-7 w-full cursor-pointer border border-ink bg-white px-1.5 font-sans text-[12px] normal-case tracking-normal text-ink outline-none focus:border-b-2"
        >
          <option value="" disabled>
            — Şablon seçin —
          </option>
          <optgroup label="Hazır Şablonlar">{MUNICIPALITY_PRESETS.map(opt)}</optgroup>
          {customPresets.length > 0 && <optgroup label="Özel Şablonlar">{customPresets.map(opt)}</optgroup>}
        </select>
      </label>

      {applied && (
        <div className="mt-1.5 text-[11px] leading-snug text-ink-2">
          <div className="mb-1 flex items-center gap-1.5">
            <span className="border border-ink px-1.5 py-px font-mono text-[9px] uppercase tracking-[0.1em] text-ink">
              {applied.verificationStatus === 'user_custom' ? 'ÖZEL' : 'BÖLGESEL REFERANS'}
            </span>
            {modified && (
              <span className="bg-ink px-1.5 py-px font-mono text-[9px] uppercase tracking-[0.1em] text-paper">DEĞİŞTİRİLDİ</span>
            )}
          </div>
          <div>{applied.sourceTitle}</div>
          <div className="font-mono text-[10px] tabular-nums">
            {applied.il} / {applied.ilce} · {applied.sourceDate}
          </div>
          {applied.sourceUrl && (
            <a href={applied.sourceUrl} target="_blank" rel="noreferrer noopener" className="break-all text-ink underline">
              {applied.sourceUrl}
            </a>
          )}
        </div>
      )}

      <p className="my-1.5 text-[11px] leading-snug text-ink-2">{TEYIT_UYARISI}</p>

      {naming === null ? (
        <button type="button" className={MINI_BTN} onClick={() => setNaming('')}>
          ÖZEL BELEDİYE ŞABLONU OLARAK KAYDET
        </button>
      ) : (
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (naming.trim()) saveCustom(naming.trim());
          }}
        >
          <input
            autoFocus
            aria-label="Şablon adı"
            value={naming}
            onChange={(e) => setNaming(e.target.value)}
            className="min-w-0 flex-1 border border-ink bg-white px-1.5 py-0.5 font-mono text-[12px] text-ink outline-none"
          />
          <button type="submit" className={MINI_BTN}>KAYDET</button>
          <button type="button" className={MINI_BTN} onClick={() => setNaming(null)}>VAZGEÇ</button>
        </form>
      )}
    </div>
  );
}

export default function OverrideSection(props: Props) {
  const { zoning, dispatch } = props;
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
      <MunicipalityPicker {...props} />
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
                  title={`Varsayılana dön (${def === null ? 'boş' : String(def).replace('.', ',')})`}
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
                value={Math.min(Math.max(current ?? d.min, d.min), d.slider.max)}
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
