import type { Dispatch } from 'react';
import type { BuildingOrder, ZoningRulesInput } from '../../../engine';
import type { StudioAction } from '../../state/studio-reducer';
import Section from '../../components/Section';
import Row from '../../components/Row';
import NumberField from '../../components/NumberField';

interface Props {
  zoning: ZoningRulesInput;
  dispatch: Dispatch<StudioAction>;
}

const ORDERS: { id: BuildingOrder; label: string }[] = [
  { id: 'ayrik', label: 'Ayrık' },
  { id: 'bitisik', label: 'Bitişik' },
  { id: 'blok', label: 'Blok' },
  { id: 'ikiz', label: 'İkiz' },
];

const USAGES: { id: ZoningRulesInput['usage']; label: string }[] = [
  { id: 'konut', label: 'Konut' },
  { id: 'ticaret', label: 'Ticaret' },
  { id: 'ticaret_konut', label: 'Ticaret+Konut' },
  { id: 'turizm', label: 'Turizm' },
  { id: 'sanayi', label: 'Sanayi' },
];

export default function ZoningSection({ zoning, dispatch }: Props) {
  const set = (patch: Partial<ZoningRulesInput>) => dispatch({ type: 'setZoning', patch });
  const sb = zoning.specifiedSetbacksM;

  return (
    <Section code="02" title="İmar Durumu">
      <div className="mb-1.5 text-[11.5px] text-ink-2">Yapı nizamı</div>
      <div className="mb-2 grid grid-cols-4 border border-ink" role="radiogroup" aria-label="Yapı nizamı">
        {ORDERS.map((o, i) => {
          const active = zoning.buildingOrder === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => set({ buildingOrder: o.id })}
              className={`cursor-pointer border-0 py-1 font-sans text-[11px] uppercase tracking-[0.06em] ${
                i > 0 ? 'border-l border-l-ink' : ''
              } ${active ? 'bg-ink text-paper' : 'bg-white text-ink hover:bg-hair'}`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      <Row label="Kullanım">
        <select
          aria-label="Kullanım"
          value={zoning.usage}
          onChange={(e) => set({ usage: e.target.value as ZoningRulesInput['usage'] })}
          className="h-7 w-[110px] cursor-pointer border border-ink bg-white px-1 font-sans text-[12px] text-ink outline-none focus:border-b-2"
        >
          {USAGES.map((u) => (
            <option key={u.id} value={u.id}>
              {u.label}
            </option>
          ))}
        </select>
      </Row>
      <Row label="TAKS (boş = plan vermiyor)">
        <NumberField
          label="TAKS"
          value={zoning.taks}
          emptyValue={null}
          onChange={(v) => set({ taks: v ?? null })}
          unit="oran"
          width="w-[110px]"
        />
      </Row>
      <Row label="KAKS (emsal)">
        <NumberField
          label="KAKS"
          value={zoning.kaks}
          emptyValue={undefined}
          onChange={(v) => set({ kaks: v ?? Number.NaN })}
          unit="oran"
          width="w-[110px]"
        />
      </Row>
      <Row label="Maks. kat">
        <NumberField
          label="Maksimum kat"
          value={zoning.maxFloors}
          emptyValue={undefined}
          onChange={(v) => set({ maxFloors: v ?? Number.NaN })}
          unit="kat"
          width="w-[110px]"
        />
      </Row>
      <Row label="Yençok (boş = yok)">
        <NumberField
          label="Yençok"
          value={zoning.yencokM}
          emptyValue={null}
          onChange={(v) => set({ yencokM: v ?? null })}
          unit="m"
          width="w-[110px]"
        />
      </Row>
      <div className="mt-2 border-t border-hair pt-1.5 text-[10px] uppercase tracking-[0.14em] text-ink-2">
        Özel çekme (boş = varsayılan)
      </div>
      {(
        [
          ['front', 'Ön'],
          ['side', 'Yan'],
          ['rear', 'Arka'],
        ] as const
      ).map(([key, label]) => (
        <Row key={key} label={`${label} çekme`}>
          <NumberField
            label={`${label} çekme`}
            value={sb?.[key]}
            emptyValue={null}
            onChange={(v) => dispatch({ type: 'setSpecifiedSetback', key, value: v ?? null })}
            unit="m"
            min={0}
            width="w-[110px]"
          />
        </Row>
      ))}
    </Section>
  );
}
